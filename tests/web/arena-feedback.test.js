import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateBattle } from '../../app/server/services/battle-engine.js';
import { breakdown, fxFor, taggedEffects } from '../../web/src/home-field/duel/feedback.js';

test('[Req 6-L] ARENA-3 a retaliating block follows its tag even when sides swap',()=>{
  const item=(artifactId,x,width=1,height=1)=>({artifactId,x,y:0,width,height});
  const thalla={mushroomId:'thalla',loadout:{items:[item('burning_cap',0,2,2),item('reliquary_biostasis_seal',2)]}};
  const lomie={mushroomId:'lomie',loadout:{items:[item('void_cocoon_spore',0,1,2),item('bark_plate',1)]}};
  for(const [actor,target] of [['left','right'],['right','left']]){
    const {events}=simulateBattle({[actor]:thalla,[target]:lomie},'seed-0');
    const hit=events[2];
    const tags=taggedEffects(hit,'en');
    assert.equal(hit.actorSide,actor);
    assert.deepEqual(fxFor(hit,actor,tags),['freeze']);
    assert.deepEqual(fxFor(hit,target,tags),['contact','guard','burn','biostasis']);
    assert.equal(tags.find(tag=>tag.id==='freeze').owner,target);
    assert.deepEqual(fxFor(events.find(e=>e.type==='skip'),actor,tags),[]);
  }
});

test('[Req 6-K/L, 13-G] one visual per effect, individual items in the log, no damage flash at zero',()=>{
  const tag={id:'freeze',trigger:'block',sourceArtifactId:'ice',targetSide:'left'};
  const item={artifactId:'ice',value:2};
  const row={type:'action',actorSide:'left',targetSide:'right',damage:0,blockedDamage:4,replayIndex:1,
    artifactAttribution:{armor:[item,item,item]},effectTags:[tag,tag,{...tag,trigger:'miss'},{...tag,sourceArtifactId:null},null]};
  const effects=taggedEffects(row,'en');
  assert.equal(effects.length,2);
  assert.deepEqual(fxFor(row,'left',effects),['freeze']);
  assert.deepEqual(fxFor(row,'right',effects),['guard']);
  const log=breakdown(row,()=>({name:{en:'Ice'}}),'en');
  assert.deepEqual(log.items.map(item => item.stat),Array(3).fill('Armor +2'));
  assert.deepEqual(log.items.map(item => item.tag?.label), ['Freeze','Freeze',undefined]);
  assert.ok(log.items.every(item => item.owner === 'right'));
  const onlyTrigger=breakdown({...row,artifactAttribution:null,effectTags:[tag]},()=>null,'en');
  assert.equal(onlyTrigger.items[0].name,'ice');
  assert.equal(onlyTrigger.items[0].tag.targetSide,'left');
  assert.deepEqual(taggedEffects({...row,effectTags:undefined},'en'),[]);
});
