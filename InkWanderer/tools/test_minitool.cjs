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
const context = vm.createContext({window:win,document:{createElement:()=>({getContext:()=>draw}),getElementById:()=>el,addEventListener:win.addEventListener},
    requestAnimationFrame:fn=>{loop=fn;},Image:class {set src(name) {this.onload();}}});
vm.runInContext(load('traces.js'),context);
const source = load('game.js').replace('boot();\n})();','window.game=()=>({hero,actors,mode,boss,round,pause,cds,buttons,unit,tone,viewX,viewZ,lakeX,lakeZ,point,stick,bamboo,culms,slow});boot();\n})();');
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
    assert.equal(win.game().bamboo,false);
    button('grove');frames(2);
    assert.ok(win.game().bamboo && win.game().mode==='ready');
    assert.equal(win.game().culms.length,4);
    key('b');frames(1);assert.equal(win.game().bamboo,false);
    const x=win.game().hero.x;
    touch('touchstart',1,60,770); touch('touchmove',1,116,770);
    button('ride'); frames(18); touch('touchend',1,116,770);
    assert.ok(win.game().hero.x>x && win.game().hero.ride);
    button('pause');frames(3);assert.ok(win.game().pause);
    const frozen=win.game().hero.x;
    button('grove');frames(3);
    assert.ok(win.game().pause&&win.game().bamboo&&win.game().hero.ride);
    assert.equal(win.game().hero.x,frozen);
    button('pause');frames(3);button('dash');frames(29);
    key('b');frames(1);assert.equal(win.game().bamboo,false);
    assert.equal(win.game().culms.length,4);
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
    // Measure both axes with actual event keys and no direct position edits.
    // A strongly clamped camera can also hide movement even if the map grows.
    const meters={};
    for(const keyName of ['a','d','w','s']){
        key('r');frames(2);
        key('v');frames(2);
        handlers.keydown({key:keyName,preventDefault(){}});
        for(let j=0;j<230;j++){
            frames(1);
            const {hero,lakeX,lakeZ,point}=win.game();
            assert.ok(Math.hypot(hero.x/lakeX,hero.z/lakeZ)<=1.00001,'lake bounds');
            const xy=point(hero);
            assert.ok(xy[0]>90&&xy[0]<762&&xy[1]>50&&xy[1]<323,'visible rider');
        }
        handlers.keyup({key:keyName});
        const {hero,viewX,viewZ}=win.game();
        const horizontal=keyName==='a'||keyName==='d';
        meters[keyName]=horizontal?hero.x:hero.z;
        assert.ok(Math.abs(horizontal?viewX:viewZ)>14,'camera follows');
    }
    assert.ok(meters.d-meters.a>45&&meters.s-meters.w>37,'full map traversal');
    key('r');frames(1);
    win.innerWidth=393;win.innerHeight=852;handlers.resize();frames(1);
    const before=win.game().hero.z;
    touch('touchstart',3,237,399);touch('touchend',3,237,399);frames(16);
    assert.ok(win.game().hero.z<before-.45,'tap-to-move');
    const middle=win.game().hero.z;
    touch('touchstart',4,81,755);touch('touchmove',4,81,820);frames(10);
    touch('touchcancel',4,81,820);frames(1);
    assert.ok(!win.game().stick&&win.game().hero.z>middle+.3,'cancel movement');
    key('r');frames(1);button('hit');frames(4);button('step');frames(1);
    assert.equal(win.game().hero.action,'step','dodge during early attack');
    key('b');frames(1);assert.equal(win.game().bamboo,true);
    for(let i=0;i<125;i++){ms+=50;loop(ms);}
    assert.ok(win.game().slow>=20,'fallback grove rendering');
    console.log('PASS grove switch, keyboard and pause, stamp reuse, quality fallback');
    console.log('PASS riding bounds and camera',meters,'tap travel, cancel, buffered dodge');
    console.log('PASS offline logic: touch + stick, mount, pause, dash, dive, duel, win, boon, defeat, restart, rotate');
});
