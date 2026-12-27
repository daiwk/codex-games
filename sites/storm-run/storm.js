import {clamp,starts} from './track.js';
import {hurt} from './combat.js';

// A hazard occupies one side of the road. The same footprint drives the
// warning, the visual effects, driver decisions and the single damage pulse.
const types={
  bolt:{label:'雷击区',reason:'雷击',radius:2.65,damage:14,drag:.8,push:2.4},
  vortex:{label:'风暴',reason:'卷入风暴',radius:2.88,damage:11,drag:.86,push:6.2},
  rocks:{label:'飞石',reason:'飞石',radius:2.48,damage:9,drag:.9,push:3.3}
};
const patterns=[
  [[555,3.25,'rocks'],[1280,-1.75,'bolt'],[2270,3.34,'rocks'],[3025,-3.35,'rocks'],[3515,1.85,'bolt'],[4510,-3.22,'rocks']],
  [[555,-1.7,'vortex'],[1270,3.32,'rocks'],[1765,-3.28,'vortex'],[2260,1.74,'vortex'],[3020,-3.23,'rocks'],[4005,3.32,'vortex'],[4990,-3.2,'bolt']],
  [[555,-3.25,'bolt'],[1270,3.3,'vortex'],[1765,-1.8,'vortex'],[2265,3.26,'bolt'],[3010,-3.22,'vortex'],[3510,1.84,'bolt'],[4005,3.22,'vortex'],[5005,-3.28,'vortex']],
  [[555,1.75,'bolt'],[1275,-3.25,'bolt'],[1765,3.25,'rocks'],[2270,-1.8,'bolt'],[3025,3.25,'vortex'],[3500,-3.2,'bolt'],[4010,-1.86,'bolt'],[4510,3.24,'vortex'],[5005,-3.25,'bolt']]
];
const routes=patterns.map((cells,i)=>cells.map(([s,x,kind])=>({
  s:s+starts[i],x,kind,...types[kind],hint:x>0?'← 靠左':'靠右 →'
})));
const tour=routes.flat();
export const hazardsFor=stage=>stage===4?tour:routes[stage];

export function evadeStorm(bot,g,i,line,blocked) {
  const h=hazardsFor(g.stage)[bot.stormIndex??0];
  if(!h||h.s-bot.s>95+g.difficulty*12||Math.abs(line-h.x)>h.radius+.4)return line;
  if((i*7+h.s)%10>3+2.5*g.difficulty)return line;
  const safe=-Math.sign(h.x)*3.3;
  if(!blocked(safe))return safe;
  return Math.abs(h.x)>h.radius+.2&&!blocked(0)?0:line;
}

export function stormStep(g,field,dt) {
  const route=hazardsFor(g.stage);
  for(const car of field) {
    if(car.wrecked||car.s>=g.end)continue;
    car.stormIndex??=0;
    car.stormHits??=0;
    car.stormDodges??=0;
    while(route[car.stormIndex]?.s<car.s-3)car.stormIndex++;
    const h=route[car.stormIndex];
    if(!h)continue;
    const gap=h.s-car.s, dx=car.x-h.x;
    if(gap>1.4) {
      // A short gust tugs at the wheels on the edge of a funnel.
      if(h.kind==='vortex'&&gap<55&&Math.abs(dx)<4)
        car.side-=dx*(1-gap/55)*clamp(car.speed/18)*dt*2;
      continue;
    }
    car.stormIndex++;
    if(Math.abs(dx)>h.radius) {
      car.stormDodges++;
      continue;
    }
    car.stormHits++;
    car.speed*=h.drag;
    car.side=clamp(car.side-Math.sign(h.x)*h.push,-13,13);
    car.bonus=0;
    car.boost=false;
    if(car===g) {
      g.burstTime=0;
      g.damage=1;
    }
    hurt(car,Math.round(h.damage*[.8,1,1.12][g.difficulty]),h.reason);
  }
  const next=route[g.stormIndex??0];
  if(!g.wrecked&&next&&next.s-g.s<=185) {
    if(g.hazard?.s!==next.s){
      const {label,hint,kind,s,x,radius}=next;
      g.hazard={label,hint,kind,s,x,radius};
    }
    g.hazard.distance=Math.max(0,Math.round(next.s-g.s));
    g.hazard.threat=Math.abs(g.x-next.x)<=next.radius;
  } else g.hazard=null;
}
