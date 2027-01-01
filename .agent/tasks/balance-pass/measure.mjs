// Node 22.15+. Single process. No changes to the installed engine or game.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
const trials = Number(process.env.TRIALS ?? 64);
assert(Number.isInteger(trials) && trials > 0);
const prefix = process.env.PREFIX ?? '';
const spreadLongBattles = process.env.SPREAD === '1';
const api = await import('@microwavedev/backpack-game-core/modules/battle');
const { simulateBattle } = await import('../../../app/server/services/battle-engine.js');
const { artifacts, mushrooms, getStarterPreset } = await import('../../../app/server/game-data.js');
const { createRng } = await import('../../../app/server/lib/utils.js');
const { createBotGhostSnapshot } = await import('../../../app/server/services/bot-loadout.js');
const { validateLoadoutItems } = await import('../../../app/server/services/loadout-utils.js');
const heroes = mushrooms.map(m => m.id);
const shop = artifacts.filter(a => a.family !== 'bag' && !a.starterOnly);
const report = { trials, prefix, spreadLongBattles, rejected: 0, phases: {}, items: {} };
const starterBag = { artifactId: 'starter_bag', x: 0, y: 0, width: 3, height: 3, active: true, sortOrder: 0 };
function snapshot(id, items, cost) {
  assert.equal(validateLoadoutItems(items, cost).totalCoins, cost);
  return { playerId: id, mushroomId: id, loadout: { items } };
}
function build(id, seed, cost) {
  if (cost === 2) return snapshot(id, [starterBag, ...getStarterPreset(id).map((x,i)=>({...x,sortOrder:i+1}))], cost);
  for (let i=0; i<40; i++) {
    const items = createBotGhostSnapshot(seed+'-'+i, id, cost-2).loadout.items;
    if (validateLoadoutItems(items, cost).totalCoins === cost) return snapshot(id, items, cost);
    report.rejected++;
  }
  throw Error(seed);
}
const ms = i => 600 / (i>=120 ? 4 : i>=90 ? 3 : i>=45 ? 2 : 1);
function replay(pair, seed, base) {
  const rng = createRng('schedule-'+seed);
  const schedule = api.createReactionSchedule(rng);
  const draw = createRng('cards-'+seed);
  const reactions = [];
  let previous = null, history = {}, battle = base;
  while (reactions.length < 4) {
    const events = battle.events;
    const window = api.selectPeriodicReaction(events, schedule.slice(reactions.length), previous, history, draw, {spreadLongBattles});
    if (!window) break;
    const {eventIndex, kind} = window;
    history = window.history;
    const e = events[eventIndex];
    assert.equal(e.type,'action');
    assert.equal(kind,e.actorSide==='left' ? 'attack' : 'dodge');
    if(previous == null) assert(e.step>=2 && e.step<=4);
    else assert(e.step>=events[previous].step+schedule[reactions.length]);
    if (previous != null) {
      let gap = 0;
      for(let j=previous;j<eventIndex;j++) gap+=ms(j);
      assert(gap>=6000);
    }
    const before = e.damage;
    const amount = 1;
    const after = before + (kind==='attack'?amount:-amount);
    reactions.push({ eventIndex, kind, before, after });
    const input = { reactions: reactions.map(({eventIndex,kind})=>({eventIndex,kind})) };
    battle = simulateBattle(pair,seed,input);
    const hit = battle.events[eventIndex];
    assert.equal(hit.reaction?.kind, kind);
    assert.equal(hit.damage, after);
    assert.equal(hit.blockedDamage,e.blockedDamage);
    for(const r of reactions) assert.equal(battle.events[r.eventIndex].damage,r.after);
    if (seed.endsWith('-0')) assert.deepEqual(battle.events.slice(0,eventIndex),events.slice(0,eventIndex));
    previous = eventIndex;
  }
  return { battle, reactions };
}
const score = battle => battle.winnerSide==='left'?1:battle.winnerSide==='right'?0:.5;
function add(o,key,n=1) { o[key]=(o[key]??0)+n; }
function quantiles(xs) {
  xs.sort((a,b)=>a-b);
  return [.1,.5,.9,.99,1].map(q=>xs[Math.ceil(xs.length*q)-1]??null);
}
function observe(s, base, one) {
  add(s,'n'); add(s,'wins',score(base)); add(s,'ties',+!base.winnerSide);
  add(s,'long',+(base.finalStep>=30));
  add(s,'cap',+(base.endReason==='step_cap'));
  (s.lengths??=[]).push(base.finalStep);
  let skips=0, low=0, hits=0, blocks=0;
  for (const e of base.events) {
    if(e.type==='skip') skips++;
    if(e.type!=='action') continue;
    hits++;
    low+=+(e.damage===1);
    blocks+=+(e.blockedDamage>0);
    add(s,'blocked',e.blockedDamage);
    add(s,'damage',e.damage);
    add(s,e.actorSide+'Hits');
    add(s,e.actorSide+'Damage',e.damage);
  }
  (s.skippedTurns??=[]).push(skips);
  (s.minHits??=[]).push(low);
  add(s,'hits',hits); add(s,'oneDamage',low); add(s,'skips',skips); add(s,'mitigatedHits',blocks);
  add(s,'anySkip',+(skips>0)); add(s,'majorityOne',+(low>hits/2));
  for (const [mode,run] of Object.entries({one})) {
    if (!run) continue;
    const m=s[mode]??={windows:[0,0,0,0,0], first:[], lengths:[]};
    const {battle,reactions}=run;
    m.windows[reactions.length]++;
    const long = battle.finalStep>=30;
    add(m,'long',+long);
    if(reactions.length===4) {
      const fourth = battle.events[reactions[3].eventIndex].step;
      (m.fourth??=[]).push(fourth);
      const tail = battle.finalStep-fourth;
      add(m,'tailOver10',+(tail>10));
      add(m,'longFour',+long);
      add(m,'longTailOver10',+(long && tail>10));
    }
    m.lengths.push(battle.finalStep);
    if(reactions.length) m.first.push(battle.events[reactions[0].eventIndex].step);
    for(const r of reactions) {
      add(m,r.kind);
      add(m,'zero',+(r.after===0));
    }
    add(m,'wins',score(battle));
    add(m,'gain',+(score(battle)>score(base)));
    add(m,'loss',+(score(battle)<score(base)));
  }
}
function summarize(s) {
  s.skippedTurns=quantiles(s.skippedTurns);
  s.minHits=quantiles(s.minHits);
  for(const x of [s,s.one].filter(Boolean)) {
    x.lengths=quantiles(x.lengths);
    if(x.first) x.first=quantiles(x.first);
    if(x.fourth) x.fourth=quantiles(x.fourth);
  }
}
for(const cost of [2,20,42]) {
  const p=report.phases[cost]={all:{},heroes:{},td:{},matrix:{},shared:{}};
  for(let i=0;i<trials;i++) {
    const gear=build(heroes[i%7], prefix+'shared-'+cost+'-'+i, cost).loadout;
    for(const a of heroes) {
      for(const b of heroes) {
        const seed=prefix+[cost,a,b,i].join('-');
        const pair={left:build(a,seed+'L',cost),right:build(b,seed+'R',cost)};
        pair.left.playerId='L'; pair.right.playerId='R';
        const base=simulateBattle(pair,seed);
        if(!i) assert.deepEqual(base,simulateBattle(pair,seed,undefined));
        const one=replay(pair,seed,base);
        observe(p.all,base,one);
        observe(p.heroes[a]??={},base,one);
        if(a==='thalla' && b==='dalamar') observe(p.td,base,one);
        add(p.matrix[a]??={},b,score(base));
        const common={left:{...pair.left,loadout:gear},right:{...pair.right,loadout:gear}};
        add(p.shared[a]??={},b,score(simulateBattle(common,prefix+'shared-'+cost+'-'+i)));
      }
    }
  }
  for(const s of [p.all,p.td,...Object.values(p.heroes)]) summarize(s);
  console.error(cost,p.all.wins,p.all.one.wins);
}
// Same 7 extra coins for each side. Controlled armor and control substitutions.
function stressBuild(id, mix) {
  const items = build(id,'',2).loadout.items;
  for(const [i,code] of [...mix].entries()) {
    const artifactId = {A:'bark_plate',S:'shock_puff',D:'spore_needle'}[code];
    items.push({artifactId,x:(i+2)%3,y:Math.floor((i+2)/3),width:1,height:1,sortOrder:i+3});
  }
  return snapshot(id,items,9);
}
report.stress={};
for(const a of ['AAAASSS','AAAAAAA','DDDDSSS','DDDDDDD']) {
  for(const b of ['AAAASSS','DDDDSSS']) {
    const s=report.stress[a+'/'+b]={};
    const pair={left:stressBuild('thalla',a),right:stressBuild('dalamar',b)};
    for(let i=0;i<trials*4;i++) {
      const seed=prefix+'stress-'+i;
      const base=simulateBattle(pair,seed);
      observe(s,base,replay(pair,seed,base));
    }
    summarize(s);
  }
}
// Within each price all candidates occupy the same free corner on the same board.
for(const price of [1,2,3]) {
  const pool=shop.filter(a=>a.price===price);
  for(const a of pool) report.items[a.id]={price,n:0,wins:0,skips:0,low:0,hits:0};
  for(let i=0;i<Math.ceil(trials/16);i++) for(const a of heroes) for(const b of heroes) {
    const seed=prefix+['swap',price,a,b,i].join('-');
    const start=build(a,seed,2).loadout.items;
    const right=build(b,seed,2+price);
    right.playerId='R';
    for(const item of pool) {
      const left=snapshot(a,[...start,{artifactId:item.id,x:0,y:1,width:item.width,height:item.height,sortOrder:3}],2+price);
      left.playerId='L';
      const battle=simulateBattle({left,right},seed);
      const s=report.items[item.id];
      add(s,'n'); add(s,'wins',score(battle));
      for(const e of battle.events) {
        if(e.type==='skip' && e.actorSide==='right') add(s,'skips');
        if(e.type==='action' && e.actorSide==='right') {
          add(s,'hits'); add(s,'low',+(e.damage===1));
        }
      }
    }
  }
}
assert.equal(Object.keys(report.items).length,shop.length);
// Leave a 2x2 corner. Fill all other cells with ordinary one-coin gear,
// then fill any unused cells in the corner for smaller footprints.
const fillers=shop.filter(x=>x.price===1 && x.width===1 && x.height===1 && !x.characterItem && !x.fusionOnly);
report.full={};
for(const item of shop) {
  const s=report.full[item.id]={price:item.price,n:0,wins:0};
  for(let i=0;i<Math.ceil(trials/16);i++) for(const a of heroes) for(const b of heroes) {
    const seed=prefix+['full',item.price,item.width,item.height,a,b,i].join('-');
    const rng=createRng(seed);
    const items=build(a,seed,2).loadout.items;
    items.push({artifactId:item.id,x:0,y:1,width:item.width,height:item.height,sortOrder:3});
    for(let j=2;j<9;j++) {
      const x=j%3,y=Math.floor(j/3);
      if(x<item.width && y>=1 && y<=item.height) continue;
      items.push({artifactId:fillers[Math.floor(rng()*fillers.length)].id,x,y,width:1,height:1,sortOrder:items.length});
    }
    const cost=9-item.width*item.height+item.price;
    const left=snapshot(a,items,cost), right=build(b,seed,cost);
    left.playerId='L'; right.playerId='R';
    add(s,'n'); add(s,'wins',score(simulateBattle({left,right},seed)));
  }
}
writeFileSync(new URL(process.argv[2]??'sample.json',import.meta.url),JSON.stringify(report)+'\n');
