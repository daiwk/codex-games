import {clamp, mix} from './track.js';

// The handbrake breaks rear grip. While the rear slides, countersteering
// stabilises the car without snapping the tail instantly to the other side.
export function driftStep(g,input,dt) {
  if(g.drifting===undefined) Object.assign(g,{
    drifting:false,driftSide:0,slide:0,driftGrace:0,driftScore:0,driftBest:0,
    driftChain:0,driftWindow:0,driftReward:0,driftLast:0,driftKick:0
  });
  g.driftWindow=Math.max(0,g.driftWindow-dt);
  g.driftReward=Math.max(0,g.driftReward-dt);
  g.driftKick=Math.max(0,g.driftKick-dt);
  const steering=Number(input.has('right'))-Number(input.has('left'));
  const fast=g.speed>15 && !g.brake;
  const clean=!g.wrecked&&!g.bump&&!(g.hurt>.38)&&!g.damage;
  const holding=input.has('drift')&&fast&&clean;
  if(!g.drifting&&holding&&steering&&Math.abs(g.steer)>.18) {
    g.drifting=true;
    g.driftChain=g.driftWindow?Math.min(3,g.driftChain+1):1;
    g.driftGrace=.32;
    g.slide=0;
  }
  if(g.drifting) {
    const counter=steering*g.driftSide<-.12;
    g.driftGrace=steering||Math.abs(g.side)>2.1?.32:Math.max(0,g.driftGrace-dt);
    if(holding&&g.driftGrace>0) {
      g.driftSide=mix(g.driftSide,steering||Math.sign(g.side)*.6,1-Math.exp(-dt*(counter?3.8:7)));
      // Reduce sideways travel under opposite lock. Steering still controls
      // the path. Holding the handbrake on its own cannot farm the reward.
      if(counter)g.side*=Math.exp(-dt*4.2);
      if(Math.abs(g.side)>.8||counter){
        const distance=g.speed*dt;
        g.slide+=distance;g.driftMetres+=distance;
        if(g.pursuit&&!g.burstTime)g.burst=clamp(g.burst+dt*.32);
      }
      g.skid=Math.max(g.skid,Math.abs(g.driftSide)*.95);
      return;
    }
    g.drifting=false;
    if(clean&&fast&&g.slide>=12&&!input.has('drift')) {
      const strength=clamp(g.slide/50,.25,1);
      g.driftLast=Math.round(g.slide*10)*g.driftChain;
      g.driftScore+=g.driftLast;g.driftBest=Math.max(g.driftBest,g.slide);
      g.driftWindow=2.8;g.driftReward=1.35;g.driftKick=.45+strength*.45;
      g.charge=clamp(g.charge+.05+.15*strength);
      g.speed=Math.min(Math.max(g.speed,79),g.speed+3+5*strength);
      if(g.pursuit&&!g.burstTime)g.burst=clamp(g.burst+strength*.08*g.driftChain);
    } else {
      g.driftChain=g.driftReward=g.driftWindow=0;
    }
    g.slide=0;
  }
  g.driftSide*=Math.exp(-dt*9);
}
