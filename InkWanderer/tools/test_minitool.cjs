// Logic-only regression in a simulated offline event loop. Does not exercise
// the RedNote container, WebView graphics, device APIs, physical input or FPS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const load = name => fs.readFileSync(path.join(__dirname,'../minitool',name),'utf8');
const handlers = {};
const win = {innerWidth:393,innerHeight:852,devicePixelRatio:3,getComputedStyle:()=>({}),
    addEventListener:(k,f)=>{handlers[k]=f;}};
const draw = new Proxy({}, {get:()=>()=>{}});
const el = {getContext:()=>draw, style:{}, addEventListener:win.addEventListener};
let loop = null, ms=0;
const context = vm.createContext({window:win,document:{getElementById:()=>el,addEventListener:win.addEventListener},
    requestAnimationFrame:fn=>{loop=fn;},Image:class {set src(name) {this.onload();}}});
vm.runInContext(load('traces.js'),context);
const source = load('game.js').replace('boot();\n})();','window.game=()=>({hero,actors,mode,boss,round,pause,cds,buttons,unit,tone});boot();\n})();');
vm.runInContext(source,context);
function frames(n){for(let i=0;i<n;i++){ms+=1000/60; loop(ms);}}
function touch(k,id,x,y){handlers[k]({changedTouches:[{identifier:id,clientX:x,clientY:y}]});}
function button(id){
    const b=win.game().buttons.find(v=>v.id===id);
    assert.ok(b,'button '+id);
    touch('touchstart',5,b.x,b.y);
    touch('touchend',5,b.x,b.y);
}
function key(key){handlers.keydown({key,preventDefault(){}});handlers.keyup({key});}
setImmediate(()=>{
    frames(2);assert.equal(win.game().actors.length,4);
    const x=win.game().hero.x;
    touch('touchstart',1,60,770); touch('touchmove',1,116,770);
    button('ride'); frames(18); touch('touchend',1,116,770);
    assert.ok(win.game().hero.x>x && win.game().hero.ride);
    button('pause');frames(3);assert.ok(win.game().pause);
    button('pause');frames(3);button('dash');frames(29);
    assert.ok(win.game().cds.dash>0);
    key('r');frames(1);button('boss');frames(2);assert.ok(win.game().boss);
    button('fall');frames(60);assert.ok(win.game().cds.fall>0);
    key('r');key('t');frames(1);
    handlers.keydown({key:'j',preventDefault(){}});
    for(let i=0;i<1700 && win.game().mode!=='reward';i++){
        if(i%347===68)key('e');
        if(i%263===10)key('f');
        if(i%166===97)key('q');
        frames(1);
    }
    assert.equal(win.game().mode,'reward');
    button('1');frames(3);
    assert.equal(win.game().round,2);assert.equal(win.game().actors.length,2);
    frames(1800);assert.equal(win.game().mode,'lost');
    button('reset');frames(2);assert.equal(win.game().mode,'ready');
    win.innerWidth=852;win.innerHeight=393;handlers.resize();frames(1);
    assert.ok(win.game().buttons.every(b=>b.x>0&&b.x<852&&b.y>0&&b.y<393));
    console.log('PASS offline logic: touch + stick, mount, pause, dash, dive, duel, win, boon, defeat, restart, rotate');
});
