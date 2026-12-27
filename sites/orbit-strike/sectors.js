// The threat volume is sampled at the player's flight plane. Warnings and
// impact checks share these exact coordinates, even when the camera banks.
export const sectors = [
  { name:'近地拦截', zone:'地球低轨道', squad:'赤翼截击群', boss:'苍穹号', bossClass:'指挥舰',
    kind:'lightning', weather:'电离雷暴', r:9.5, warning:2.2, duration:.55, interval:8.8,
    damage:32, pierce:.38, color:0x54c9ff, tip:'离开落雷圈，或在放电时翻滚' },
  { name:'赤星突围', zone:'火星碎石带', squad:'赤砂矿卫队', boss:'熔炉号', bossClass:'战列舰',
    kind:'sand', weather:'赤砂风暴', r:9, warning:2.35, duration:1.7, interval:9.2,
    damage:16, pierce:.35, color:0xff873d, tip:'向左或向右脱离沙墙，避开持续侵蚀' },
  { name:'星环要塞', zone:'星环防卫区', squad:'棱镜机群', boss:'虚空之瞳', bossClass:'环形母舰',
    kind:'ice', weather:'冰晶洪流', r:6.5, warning:2, duration:.92, interval:8.1,
    damage:34, pierce:.45, color:0x9aeaff, tip:'爬升或下潜，避开横贯航道的冰带' }
];

export function exposed(h, p) {
  if(h.kind==='sand') return Math.abs(p.x-h.x) < h.r;
  if(h.kind==='ice') return Math.abs(p.y-h.y) < h.r;
  return Math.hypot(p.x-h.x,p.y-h.y) < h.r;
}

// Pick the shortest escape that stays inside the playable corridor.
export function escapeHint(h,p) {
  if(h.kind==='ice')return (p.y>=h.y && h.y+h.r<16 || h.y-h.r<=-16)?'↑ 爬升':'↓ 下潜';
  return (p.x>=h.x && h.x+h.r<27 || h.x-h.r<=-27)?'→ 右移':'← 左移';
}

export function advanceWeather(g, dt) {
  const spec=sectors[g.stage], p=g.player;
  if(!g.enemies.length && g.wave===g.waves) {
    g.hazards.length=0;
    return;
  }
  g.hazardTimer-=dt;
  if(g.hazardTimer<=1e-8 && g.enemies.length && !g.hazards.length) {
    const {kind,r,warning,duration}=spec;
    // The target never follows the ship after the tell starts.
    const h={kind,r,x:p.x,y:p.y,z:0,warning,duration,eta:warning,impacts:0,inside:true};
    g.hazards.push(h);
    g.hazardTimer=spec.interval*(g.wave===g.waves?.82:1);
    g.emit('forecast',{...h,type:kind});
    return;
  }
  const h=g.hazards[0];
  if(!h)return;
  h.eta-=dt;
  h.inside=exposed(h,p);
  if(h.eta>1e-8)return;
  if(Math.abs(h.eta)<1e-8)h.eta=0;
  if(!h.impacts)g.emit('weather',{...h,type:h.kind});
  // Sand abrades in three gusts. Lightning and the ice front each have
  // one impact, followed by a harmless decay of their visual trails.
  if(!h.impacts || (h.kind==='sand' && h.impacts<3 && -h.eta+1e-8>=h.impacts*.62)){
    h.impacts++;
    if(h.inside && !p.rollTime){
      h.hits=(h.hits||0)+1;
      h.hitX=p.x; h.hitY=p.y;
      g.damage(Math.round(spec.damage*g.level.damage),h.kind,spec.pierce);
      if(h.kind==='lightning'){
        p.energy=Math.max(0,p.energy-24);
        if(!p.energy)p.depleted=true;
        p.energyDelay=1.2;
      }
    }else if(!h.hits && (h.kind!=='sand'||h.impacts===3)){
      g.emit('evade',{...h,type:h.kind});
    }
  }
  if(-h.eta>=h.duration)g.hazards.length=0;
}
