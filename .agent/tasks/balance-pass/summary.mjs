import {readFileSync} from 'node:fs';
for(const file of process.argv.slice(2)){
 const b=JSON.parse(readFileSync(new URL(file+'.json',import.meta.url)));
 console.log(file);
 for(const [cost,p] of Object.entries(b.phases)){
 const x=p.all,o=x.one,pc=(a,b)=>+(100*a/b).toFixed(1);
 console.log(cost,x.wins,x.lengths,x.long,x.cap,pc(x.oneDamage,x.hits),pc(x.skips,x.skips+x.hits),x.skippedTurns,x.majorityOne,o.wins,o.windows,o.long,o.longFour,o.tailOver10,o.longTailOver10,o.fourth)
 console.log(Object.keys(p.heroes).map(h=>[p.heroes[h].wins,Object.values(p.shared[h]).reduce((a,b)=>a+b),p.heroes[h].one.wins].map(x=>pc(x,b.trials*7)).join('/')).join(' '))
 }
 for(let i of ['haste_wisp','thornhide_scale','living_bark_latch','static_spore_sac','corven_echo_of_ash','opening_bell_spore','pressure_bloom_bulwark','porcelain_rotlight_lantern','sporeblade'])console.log(i,b.items[i].wins,b.full[i].wins)
}
