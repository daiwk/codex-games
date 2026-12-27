// Cockpit audio. Distant impacts and salvos are relayed as short directional
// cues, while our own weapons and engines are heard through the airframe.
const spacing = {
  click:.04, launch:.45, fire:.078, special:.48, missile:.32, detonate:.066,
  ability:.115, enemyFire:.105, hit:.082,
  forecast:.4, weather:.4, phase:.3, split:.085, damage:.18, kill:.055, boost:.28, roll:.3, wave:.7, pickup:.18, win:1, lose:1
};

// Ignition and flight are heard through the cockpit. Pairs peel off to
// opposite sides, the agile missile swerves and the corkscrew changes bearing.
function missileLaunch(cue,kind,side) {
  const heavy=kind==='cluster' || kind==='torpedo';
  const rail=kind==='twin' ? 0 : side*.39;
  cue('bandpass',heavy ? 1340 : 2630,515,heavy ? .27 : .18,.113,0,.002,rail);
  cue('lowpass',heavy ? 335 : 502,79,heavy ? .79 : .5,heavy ? .49 : .27,0,.004,rail);
  switch(kind) {
    case 'twin':
      for(const s of [-1,1]) {
        const d=s<0 ? .23 : .267;
        cue('lowpass',345,114,.42,.41,d,.009,s*.32);
        cue('bandpass',760,2780+s*320,.205,.56,d,.05,s*.22,s*.87);
        cue('triangle',118+s*7,372+s*22,.035,.52,d,.028,s*.33,s*.86);
      }
      break;
    case 'viper':
      cue('bandpass',850,3450,.23,.46,.219,.028,rail,-side*.66);
      cue('triangle',353,1135,.044,.25,.226,.049,side*.47,-side*.71);
      cue('bandpass',3280,610,.2,.35,.352,.034,-side*.81,side*.81);
      cue('sine',806,244,.035,.31,.375,.042,-side*.64,side*.72);
      break;
    case 'torpedo':
      cue('sine',153,42,.14,.62,.012,.01);
      cue('lowpass',111,440,.54,.86,.046,.123,0,0,.14);
      cue('bandpass',435,1180,.23,1.07,.045,.105,-.1,.22,.18);
      cue('triangle',88,236,.054,.84,.07,.078);
      break;
    case 'sabre':
      // Coil charging lasts until the sabot releases at 400 ms.
      cue('sine',138,1370,.045,.51,0,.36);
      cue('bandpass',315,3640,.119,.53,0,.35);
      cue('bandpass',4350,780,.29,.27,.4,.001,-.13,.36);
      cue('triangle',1510,124,.075,.21,.4,.001);
      cue('lowpass',515,71,.81,.56,.404,.005);
      break;
    case 'volt':
      cue('triangle',128,623,.067,.39,.02,.027);
      cue('bandpass',970,3410,.154,.5,.04,.081,.5,-.52);
      for(let i=0;i<4;i++)cue('bandpass',3900-i*388,1010,.168,.127,.207+i*.053,.001,i%2 ? .53 : -.53);
      break;
    case 'warp':
      cue('sine',99,486,.068,.55,.004,.422);
      cue('bandpass',442,2580,.186,.56,.002,.424,.7,0);
      cue('lowpass',258,56,.64,.41,.48,.004);
      cue('triangle',840,138,.047,.35,.495,.011,-.52,.29);
      break;
    case 'cluster':
      cue('sine',140,59,.11,.38);
      cue('bandpass',487,1850,.237,.63,.025,.054);
      for(let i=0;i<3;i++)cue('bandpass',2100+i*440,540,.176,.25,.52+i*.037,.003,0,(i-1)*.84);
      break;
    case 'helix':
      cue('lowpass',250,126,.41,.69,.03,.015);
      for(let i=0;i<4;i++) {
        const s=i%2 ? 1 : -1;
        cue('bandpass',799,2120,.147,.265,i*.12,.038,s*.74,-s*.74);
        cue('sine',246+69*s,558-80*s,.037,.262,i*.12,.041,s*.77,-s*.77);
      }
      break;
    case 'razor':
      cue('bandpass',575,3590,.24,.37,.006,.081,-.83,.66);
      cue('triangle',243,1370,.046,.28,0,.061,-.72,.74);
      cue('bandpass',4030,725,.15,.379,.16,.018,.8,-.57);
      break;
    default:
      cue('bandpass',620,3100,.29,.72,.025,.075,-.55,.11);
  }
}

function missileImpact(cue,kind,pan) {
  // Repeated hits from a single salvo share a reduced bass budget.
  const salvo=kind==='swarm' || kind==='barrage' || kind==='cluster';
  const heavy=kind==='torpedo' || kind==='sabre';
  const duration=heavy ? .81 : salvo ? .3 : .48;
  cue('lowpass',heavy ? 482 : 555,79,salvo ? .37 : heavy ? .75 : .56,duration,0,.005,pan);
  cue('bandpass',1740,296,salvo ? .13 : .21,duration*.63,0,.002,pan);
  if(!salvo)cue('sine',144,45,heavy ? .115 : .079,duration*.83,.004,.008,pan);
  switch(kind) {
    case 'twin':
      cue('lowpass',374,112,.43,.39,.049,.008,-pan*.45);
      break;
    case 'viper':
      cue('bandpass',3130,750,.21,.126,.016,.001,pan);
      break;
    case 'torpedo':
      cue('lowpass',298,51,.72,1.04,.062,.055,pan*.45);
      cue('bandpass',870,287,.21,.76,.103,.022,pan,-pan*.52);
      break;
    case 'sabre':
      cue('triangle',1125,192,.053,.23,.006,.002,pan);
      cue('bandpass',3470,553,.245,.48,.014,.003,pan,-pan*.62);
      break;
    case 'volt':
      for(let i=0;i<3;i++)cue('bandpass',4060-i*773,658,.215,.116,.013+i*.046,.001,pan*(i%2?-1:1));
      cue('triangle',940,133,.051,.24,.01,.003,pan,-pan);
      break;
    case 'warp':
      cue('bandpass',484,2350,.169,.34,.012,.069,pan,-pan);
      cue('sine',267,60,.073,.45,.084,.019,-pan);
      break;
    case 'cluster':
      cue('bandpass',1840,615,.13,.152,.028,.003,-pan);
      break;
    case 'helix':
      cue('triangle',871,182,.044,.33,0,.008,pan,-pan);
      break;
    case 'razor':
      cue('bandpass',4130,1180,.216,.22,.011,.009,pan,-pan);
      cue('sine',412,1210,.029,.19,.018,.02,-pan);
      break;
    case 'barrage':
      cue('lowpass',268,67,.36,.52,.064,.015,pan);
      break;
  }
}

// These accents follow simulation events so changes of target, time spent
// paused and the last pulse of a sustained field all match the picture.
function abilityImpact(cue,kind,index,pan) {
  switch(kind) {
    case 'inferno':
      cue('lowpass',445,72,.66,.74,.01,.019,pan);
      cue('bandpass',945,320,.21,.63,.013,.055,pan,pan*.41);
      cue('bandpass',2910,773,.14,.265,.075,.006,index%2 ? .47 : -.47);
      break;
    case 'orbital':
      cue('bandpass',4390,371,.297,.27,0,.001,pan);
      cue('triangle',1310,135,.071,.31,.004,.002,pan);
      cue('sine',192,42,.138,.61,.012,.011,pan);
      cue('lowpass',514,92,.79,.68,.019,.012,pan);
      // Sweep begins just before each following strike, not after impact.
      if(index<2)cue('bandpass',432,3320,.11,.38,.158,.303,pan*.37);
      break;
    case 'emp':
      cue('bandpass',2500,370,.26,.57,.022,.014);
      cue('sine',222,42,.115,.93,.026,.013);
      for(const side of [-1,1])cue('bandpass',517,3670,.136,1.14,.061,.127,0,.94*side);
      cue('triangle',238,95,.03,1.54,.197,.044);
      break;
    case 'vortex':
      if(index===0) {
        // The audible cone contracts for 1.8 seconds before implosion.
        for(const side of [-1,1])cue('bandpass',230,1310,.085,1.85,0,1.63,side*.94,pan);
        cue('sine',64,176,.062,1.89,0,1.69);
        cue('triangle',91,182,.037,1.89,0,1.68);
      } else {
        cue('lowpass',410,56,.9,1.17,.011,.019,pan);
        cue('sine',198,37,.159,.78,.012,.006,pan);
        cue('bandpass',2860,281,.28,.85,.009,.023,pan);
        cue('lowpass',233,74,.52,.86,.162,.061);
      }
      break;
    case 'cross': {
      const side=index%2 ? 1 : -1;
      cue('bandpass',1260,4160,.255,.194,0,.026,side*.87,-side*.87);
      cue('triangle',930,259,.052,.216,.026,.003,-side*.51);
      cue('lowpass',537,131,.51,.31,.036,.004,-side*.63);
      if(index===3)cue('sine',142,45,.11,.51,.041,.01);
      break;
    }
  }
}

export class Sound {
  constructor() {
    this.muted = false;
    this.last = new Map();
    this.cues = new Set();
    this.abilities = new Set();
    this.barrel = 1;
  }

  unlock() {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context || this.unavailable) return;
    try {
      if (!this.ctx) this.setup(new Context());
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {
      // The simulation also works on devices where Web Audio is disabled.
      this.unavailable = true;
      this.ctx?.close().catch(() => {});
      this.ctx = null;
    }
  }

  setup(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : .64;
    const lowCut = ctx.createBiquadFilter();
    lowCut.type = 'highpass';
    lowCut.frequency.value = 29;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -13;
    limiter.knee.value = 8;
    limiter.ratio.value = 9;
    limiter.attack.value = .003;
    limiter.release.value = .16;
    // Keep headroom when a full salvo, an enemy explosion and weather all
    // coincide. The soft knee only touches transients above the normal mix.
    const safety=ctx.createWaveShaper();
    const curve=new Float32Array(2049);
    for(let i=0;i<curve.length;i++){
      const x=i/1024-1, peak=Math.abs(x);
      curve[i]=peak<.61 ? x : Math.sign(x)*(.61+.29*Math.tanh((peak-.61)/.29));
    }
    safety.curve=curve;
    this.master.connect(lowCut).connect(limiter).connect(safety).connect(ctx.destination);

    this.noise = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
    for (let c=0; c<2; c++) {
      const a = this.noise.getChannelData(c);
      for (let i=0; i<a.length; i++) a[i] = Math.random()*2 - 1;
    }

    // The turbine's low, resonant vibration is separate from the higher
    // coolant hiss, so boost changes both the timbre and the apparent thrust.
    this.drive = ['lowpass', 'bandpass', 'sine'].map((type,i) => {
      const v = this.voice(type, [2,1.2,0][i]);
      v.gain.value = 0;
      v.hz.value = [154,620,83][i];
      if (v.source.buffer) v.source.start(ctx.currentTime, i*.63);
      else v.source.start(ctx.currentTime);
      return v;
    });
  }

  mute(muted) {
    this.muted = !!muted;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : .64, now, .008);
    if (this.muted) {
      // Also cancel delayed secondary detonations, so turning sound back on
      // doesn't replay the tail of a battle from a previous sortie.
      for (const source of this.cues) source.stop(now+.035);
      this.cues.clear();
      this.abilities.clear();
    }
  }

  stopSalvo(t) {
    for(const {source,gain} of this.abilities){
      if(gain.cancelAndHoldAtTime)gain.cancelAndHoldAtTime(t);
      else gain.cancelScheduledValues(t);
      gain.setTargetAtTime(0,t,.004);
      source.stop(t+.023);
    }
    this.abilities.clear();
  }

  voice(type, q, pan=0, endPan=pan, start=0, duration=0) {
    const ctx = this.ctx;
    const volume = ctx.createGain();
    let source, hz;
    if (type==='sine' || type==='triangle') {
      source = ctx.createOscillator();
      source.type = type;
      source.connect(volume);
      hz = source.frequency;
    } else {
      source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q;
      source.connect(filter).connect(volume);
      hz = filter.frequency;
    }
    if ((pan || endPan) && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(pan, start);
      if (pan!==endPan) panner.pan.linearRampToValueAtTime(endPan,start+duration);
      volume.connect(panner).connect(this.master);
    } else volume.connect(this.master);
    return {source, gain:volume.gain, hz};
  }

  update(active, speed=0, boosting=false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (!active && !this.active) return;
    this.active = active;
    if (!active) {
      // A charged beam or missile salvo can span several frames. Don't
      // continue the scheduled shots while the simulation is paused.
      this.stopSalvo(t);
    }
    const thrust = Math.max(0, Math.min(1, (speed-45)/62));
    const load = boosting ? 1 : 0;
    const mix = (v, gain, hz) => {
      v.gain.setTargetAtTime(active ? gain : 0, t, active ? .085 : .02);
      v.hz.setTargetAtTime(hz, t, .085);
    };
    mix(this.drive[0], .19+.10*thrust, 138+132*thrust);
    mix(this.drive[1], .026+.04*load, 565+480*thrust);
    mix(this.drive[2], .012+.009*load, 77+41*thrust+.7*Math.sin(t*3.1));
  }

  play({type, kind, x=0, value=0, weapon, index=0, side=1}) {
    if (!this.ctx || this.muted || !(type in spacing)) return;
    // Prefer the launch, warnings and destructive hits over individual chips
    // of shrapnel when several overlapping salvos land on the same frame.
    if (this.cues.size>=48 && (type==='hit' || type==='enemyFire' || type==='split')) return;
    if (this.cues.size>=60 && (type==='detonate' || type==='fire')) return;
    const now = this.ctx.currentTime;
    // A pair of laser impacts often arrives in the same frame. Suppress
    // duplicate transients without masking the heavier missile detonation.
    // Named missiles and special attacks already send an impact event.
    // Preserve their short contact sound but don't double the sub-bass.
    const direct = type==='hit' && value>=100 && (!weapon || weapon==='missile');
    const key = direct ? 'blast' : type;
    const gap = type==='fire' && kind==='rapid' ? .04 : spacing[type];
    if (now-(this.last.get(key) ?? -Infinity) < gap) return;
    this.last.set(key,now);
    const pan = Math.max(-.8,Math.min(.8,x/39));
    const jitter = .95 + Math.random()*.1;
    const salvo = type==='missile' || type==='ability' || type==='special'
      || type==='forecast' || type==='weather';
    const crowded=this.cues.size>36;
    const trim=type==='hit' && crowded ? .44 : crowded ? .77 : 1;

    // Each layer has a frequency sweep, short attack and a curved release.
    // For filtered noise the sweep controls the centre or cutoff frequency.
    const cue = (shape, from, to, level, length, delay=0, attack=.003, side=0, end=side, hold=0) => {
      const start = now+delay;
      const q = shape==='lowpass' ? 2.1 : 1.35;
      const voice = this.voice(shape,q,side,end,start,length*.65);
      const {source,hz,gain}=voice;
      level*=trim;
      hz.setValueAtTime(from,start);
      hz.exponentialRampToValueAtTime(to,start+length*.65);
      gain.setValueAtTime(0,start);
      gain.linearRampToValueAtTime(level,start+attack);
      if (hold) gain.linearRampToValueAtTime(level*.72,start+attack+hold);
      gain.exponentialRampToValueAtTime(.0001,start+length);
      this.cues.add(source);
      if (salvo) this.abilities.add(voice);
      source.onended = () => {
        this.cues.delete(source);
        if(salvo)this.abilities.delete(voice);
      };
      if (source.buffer) source.start(start, Math.random()*this.noise.duration);
      else source.start(start);
      source.stop(start+length+.012);
    };

    switch (type) {
      case 'click':
        cue('bandpass',3200,1240,.15,.064);
        cue('sine',1260,865,.037,.076);
        break;
      case 'launch':
        this.last.clear();
        this.last.set('launch',now);
        this.barrel = 1;
        this.stopSalvo(now);
        cue('lowpass',140,490,.54,1.35,0,.18);
        cue('bandpass',300,2100,.21,1.05,.025,.19);
        cue('triangle',86,354,.061,1.16,.03,.16);
        break;
      case 'fire':
        if (kind==='rapid') {
          // Interleave the breech clack and short report on opposite sides.
          const side = .4*this.barrel;
          this.barrel = -this.barrel;
          cue('bandpass',1620*jitter,530,.18,.076,0,.001,side);
          cue('lowpass',455,124,.33,.108,0,.002,side);
          cue('bandpass',3580,2020,.074,.046,.024,.001,-side);
        } else if (kind==='scatter') {
          cue('sine',155,52,.15,.32);
          cue('lowpass',515,140,.62,.41);
          cue('bandpass',2850,470,.28,.28,0,.002,-.4);
          cue('bandpass',2480,530,.24,.24,.013,.003,.4);
          cue('bandpass',1260,670,.19,.105,.193);
        } else if (kind==='rail') {
          // Very fast magnetic snap followed by the structural recoil.
          cue('bandpass',4210,930,.29,.205,0,.001);
          cue('triangle',1900,156,.084,.27,0,.001);
          cue('sine',240,39,.195,.54,.009,.004);
          cue('lowpass',425,71,.94,.76,.016,.013);
          cue('bandpass',1520,310,.22,.63,.047,.024,.64,-.79);
        } else if (kind==='arc') {
          cue('triangle',890*jitter,117,.071,.21);
          cue('lowpass',418,127,.36,.24);
          for (let i=0;i<4;i++) {
            const side = i%2 ? -.54 : .54;
            cue('bandpass',2410+Math.random()*1810,482,.21,.09,i*.027,.001,side);
          }
        } else if (kind==='plasma') {
          cue('sine',354,58,.146,.56,0,.014);
          cue('triangle',316,96,.085,.53,0,.011,.29,-.34);
          cue('bandpass',462,2240,.24,.42,0,.047);
          cue('lowpass',326,119,.48,.53,.057,.021);
        } else {
          cue('bandpass',2500*jitter,670,.19,.13);
          cue('sine',705*jitter,134,.075,.145,0,.002,-.32);
          cue('triangle',610*jitter,109,.061,.158,.009,.003,.32);
          cue('lowpass',390,153,.31,.17);
        }
        break;
      case 'special':
        if (kind==='beam') {
          // Match the 350 ms capacitor wind-up and 1.25 s beam discharge.
          cue('sine',113,975,.066,.48,0,.315);
          cue('bandpass',416,4020,.135,.52,0,.305);
          cue('lowpass',493,97,.82,.69,.35,.012);
          cue('triangle',234,145,.051,1.42,.35,.024,-.35,.22,1.12);
          cue('sine',238,152,.047,1.39,.35,.031,.35,-.22,1.12);
          cue('bandpass',1720,625,.143,1.47,.35,.016,0,0,1.13);
        } else if (kind==='storm') {
          for (let i=0;i<3;i++) {
            const side = i%2 ? -.72 : .72, delay=i*.26;
            cue('bandpass',3290,390,.34,.34,delay,.002,side,-side);
            cue('triangle',640-i*68,76,.083,.38,delay,.004,-side);
            cue('lowpass',355,74,.72,.78,delay+.02,.032,side*.42);
            cue('bandpass',4350,930,.18,.129,delay+.064,.002,-side);
          }
        } else if (kind==='swarm') {
          for (let i=0;i<4;i++) {
            const delay=i*.12;
            cue('lowpass',430,91,.56,.35,delay);
            cue('bandpass',580,2720,.21,.56,delay,.036,-.18,-.88);
            cue('bandpass',690,3060,.21,.52,delay+.016,.034,.18,.88);
          }
        } else if (kind==='inferno') {
          cue('sine',217,66,.11,.54,0,.016);
          cue('bandpass',1090,315,.128,2.18,.028,.107,-.23,.23,1.46);
          cue('lowpass',174,283,.26,2.21,.026,.167,0,0,1.41);
        } else if (kind==='orbital') {
          cue('bandpass',1560,3820,.127,.23,.003,.02,-.62,.55);
          cue('sine',740,162,.046,.21,0,.004);
        } else if (kind==='emp') {
          cue('triangle',1270,183,.072,.38,0,.005);
          cue('lowpass',342,89,.76,.59,.008,.006);
        } else if (kind==='vortex') {
          cue('lowpass',181,480,.37,.47,0,.013);
          cue('triangle',432,93,.051,.62,0,.037,.66,-.66);
        } else if (kind==='barrage') {
          for(let i=0;i<3;i++){
            const delay=.45*i, side=i%2 ? 1 : -1;
            cue('lowpass',351,59,.64,.59,delay,.009);
            cue('bandpass',1370,436,.22,.24,delay,.003,-side*.5);
            cue('bandpass',640,1910,.2,.66,delay+.04,.072,-side*.82,side*.74);
            cue('triangle',93,316,.041,.51,delay+.031,.033,side*.13,-side*.7);
          }
        } else if (kind==='cross') {
          cue('sine',275,1360,.038,.178,.001,.027,-.65,.67);
          cue('bandpass',3200,913,.127,.23,.004,.013,.67,-.66);
        }
        break;
      case 'ability':
        abilityImpact(cue,kind,index,pan);
        break;
      case 'missile':
        missileLaunch(cue,kind,side);
        break;
      case 'detonate':
        missileImpact(cue,kind,pan);
        break;
      case 'enemyFire':
        cue('bandpass',1640,630,.14,.28,0,.011,pan);
        cue('triangle',kind==='boss'?227:395,790,.036,.29,0,.013,pan);
        if (kind==='boss') cue('lowpass',320,90,.71,.61);
        break;
      case 'hit':
        if (direct) {
          cue('lowpass',460,100,.77,.65,0,.004,pan);
          cue('sine',110,48,.13,.44,0,.008,pan);
        }
        cue('bandpass',2790*jitter,930,.13,.118,0,.002,pan);
        cue('triangle',1270*jitter,472,.029,.104,0,.002,pan);
        break;
      case 'kill': {
        const mass = kind==='boss' ? 2.1 : kind==='heavy' ? 1.33 : 1;
        cue('bandpass',1700,225,.35,.48*mass,0,.003,pan);
        cue('lowpass',460,78,.97,.92*mass,.02,.022,pan);
        cue('sine',129,39,.18,.67*mass,.02,.015,pan);
        cue('lowpass',300,89,.63,.68*mass,.105,.042,pan);
        if (kind==='boss') {
          cue('bandpass',930,280,.31,.91,.26,.013,-.53);
          cue('lowpass',405,67,.98,1.51,.37,.035,.43);
        }
        break;
      }
      case 'forecast':
        for(const delay of [0,.19])cue('triangle',930,657,.095,.158,delay);
        if(kind==='lightning')cue('bandpass',420,1980,.15,1.72,0,.62);
        if(kind==='sand')cue('lowpass',224,910,.27,1.84,0,.64,-.67,.46);
        if(kind==='ice')cue('bandpass',880,4240,.14,1.75,0,.48,.62,-.66);
        break;
      case 'weather':
        if(kind==='lightning'){
          cue('bandpass',3800,450,.48,.18,0,.002,pan);
          cue('lowpass',554,69,1.63,1.28,.036,.01,pan);
          cue('lowpass',230,47,.93,1.48,.16,.12,-.44,.54);
        }else if(kind==='sand'){
          cue('lowpass',832,137,.86,1.9,0,.13,-.8,.75);
          cue('bandpass',1440,528,.21,1.77,0,.14,-.8,.75);
        }else{
          for(let i=0;i<6;i++)cue('bandpass',4300-i*315,860,.26,.39,i*.112,.003,.75-i*.26);
          cue('lowpass',555,131,.75,.77);
        }
        break;
      case 'phase':
        cue('triangle',196,57,.08,.72);
        cue('lowpass',380,146,.83,1.12,.03,.06);
        break;
      case 'split':
        cue('lowpass',715,134,.52,.27,0,.003,pan);
        break;
      case 'damage':
        cue('lowpass',510,105,.92,.45);
        cue('sine',174,48,.18,.44);
        cue('bandpass',940,350,.41,.38,.012);
        if (kind==='rock') cue('bandpass',2680,815,.39,.34,.024);
        else cue('triangle',294,105,.093,.37,.022);
        break;
      case 'boost':
        cue('lowpass',265,93,.73,.66,0,.014);
        cue('bandpass',1750,365,.31,.83,0,.055);
        break;
      case 'roll': {
        const dir = Math.sign(value);
        cue('bandpass',525,2180,.24,.59,0,.17,-.84*dir,.84*dir);
        cue('lowpass',390,85,.63,.57,.05,.1,-.52*dir,.52*dir);
        break;
      }
      case 'pickup':
        cue('sine',560,1650,.069,.42,0,.044);
        cue('bandpass',840,3540,.17,.45,0,.083);
        break;
      case 'wave':
        if (value>1) {
          cue('bandpass',1050,2300,.15,.27);
          cue('sine',value===4?213:820,437,.056,.51,.035,.036);
        }
        break;
      case 'win':
        cue('bandpass',350,2250,.15,.89,.32,.16);
        cue('sine',640,1330,.065,.81,.45,.11);
        break;
      case 'lose':
        cue('lowpass',480,90,.92,1.48,.06,.061);
        cue('triangle',273,36,.11,1.15,.16,.08);
        break;
    }
  }
}
