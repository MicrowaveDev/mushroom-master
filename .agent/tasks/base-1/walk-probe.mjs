// Diagnostic for BASE-1. Bound the number of calls so a stalled update cannot hang Node.
import {fieldCamera} from '../../../web/src/home-field/camera.js';
import {createWalk} from '../../../web/src/home-field/navigation/walk.js';
import map from '../../../app/shared/home-field/home-field-map.json' with {type:'json'};

const area={x:14,y:60,width:362,height:643};
const view=fieldCamera(390,844,area,map);
const tap={x:195,y:512};
const destination=view.invert(tap);
function run(delta){
  const walk=createWalk(map,()=> 'thalla',()=>{});
  walk.move(destination);
  for(let tick=1;tick<=100 && walk.target;tick++){
    let calls=0;
    const tail=[];
    const limit=new Error('walkBand call budget exceeded');
    try {
      walk.update(delta,{
        walkBand(y,dy){
          if(++calls>100) throw limit;
          if(calls>96) tail.push({y,dy});
          return view.walkBand(y,dy);
        }
      });
    } catch(error) {
      if(error!==limit) throw error;
      return {delta,tick,stalled:true,tail};
    }
  }
  return {delta,stalled:!!walk.target,foot:walk.foot};
}
console.log(JSON.stringify({area,tap,spawn:view.project(map.spawn),destination,
  samples:[8,8.001,8.002,8.333,16.667].map(run)},null,2));
