// Exhaust pressure from two banks of a V8, or six evenly firing straight-six
// cylinders. Each loop spans many two-revolution cycles so combustion has
// small variations without a click, even when pitch changes during a shift.
function exhaust(context, inlineSix) {
  const shots = inlineSix ? 6 : 8;
  const rate = inlineSix ? 134 : 160;
  const length = Math.round(context.sampleRate * 24 * shots / rate);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  const period = length / (shots * 24);
  const bank = [1, -1, -1, 1, -1, 1, 1, -1];
  for (let i = 0; i < shots * 24; i++) {
    const side = inlineSix ? 0 : bank[i % shots];
    const start = Math.round(period * (i + .13 + side * .085 + .055 * Math.random()));
    const pressure = (.77 + Math.random() * .23) * (1 + side * .21);
    let air = 0;
    for (let j = 0; j < period * 3; j++) {
      const t = j / period;
      air = .74 * air + .26 * (Math.random() * 2 - 1);
      const attack = 1 - Math.exp(-t * 48);
      const thump = Math.cos(5.7 * t) * Math.exp(-t * 1.95);
      const crack = Math.sin((inlineSix ? 17 : 12) * t) * Math.exp(-t * 4.5);
      // One exhaust path is longer, giving the high-rev engine a lower growl.
      const growl = side * .48 * Math.sin(3.3 * t) * Math.exp(-t * 1.74);
      data[(start + j) % length] += pressure * attack *
        (thump + growl + (inlineSix ? .72 : .45) * crack + air * Math.exp(-t * 2.8));
    }
  }
  return buffer;
}

// Band sweep (Hz), resonance, tail duration, low-end transient and optional
// second crack. Each car uses the same noise source as the road and exhaust.
const weapons = [
  [2100,420,1.2,.15,315,0],   // GT
  [4100,610,6,.19,395,.047],  // R
  [5300,1950,3,.11,280,.024], // RS
  [6200,235,2,.09,430,.068],  // X
  [1150,3800,5,.19,265,.074], // Viper
  [1420,150,.9,.31,220,0],    // Ember
  [3600,120,13,.36,510,0],    // Nova
  [620,2450,2,.29,335,.092],  // Tide
  [5250,690,1.1,.12,345,.04], // Onyx
  [2600,5900,6,.12,475,.079]  // Rose
];

export class Sound {
  unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio || this.unavailable) return;
    try {
      if (!this.ctx) this.setup(new Audio());
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {
      // Browsers with audio disabled can still run the driving simulation.
      this.unavailable = true;
      this.ctx?.close().catch(() => {});
      this.ctx = null;
    }
  }

  setup(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const lowCut = ctx.createBiquadFilter();
    lowCut.type = 'highpass';
    lowCut.frequency.value = 26;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 7;
    compressor.ratio.value = 6;
    this.master.connect(lowCut).connect(compressor).connect(ctx.destination);
    this.preview = ctx.createGain();
    this.preview.gain.value = 0;
    this.preview.connect(lowCut);

    this.noise = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = this.noise.getChannelData(channel);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    this.engines = [false, true].map(inlineSix =>
      this.voice('lowpass', 450, .65, exhaust(ctx, inlineSix)));
    this.intake = this.voice('bandpass', 320, 1.2);
    this.wind = this.voice('lowpass', 440, .6);
    this.road = this.voice('bandpass', 900, .7);
    this.rubber = this.voice('bandpass', 1200, 9);
    this.slip = this.voice('bandpass', 630, 5);
    this.rain = this.voice('bandpass', 4100, .6);
    this.gusts = this.voice('lowpass', 210, .7);
    this.jet = this.voice('bandpass', 1180, .65);
    this.rumble = this.voice('lowpass', 245, .8);
    this.sirens = [this.siren(), this.siren()];
    this.lastHit = this.lastShift = this.lastThunder = -Infinity;
    this.transients = new Set();
    this.lastCue = {};
  }

  siren() {
    const source = this.ctx.createOscillator();
    source.type = 'triangle';
    const volume = this.ctx.createGain();
    volume.gain.value = 0;
    source.connect(volume);
    const panner = this.ctx.createStereoPanner?.();
    if (panner) volume.connect(panner).connect(this.master);
    else volume.connect(this.master);
    source.start();
    return {gain: volume.gain, hz: source.frequency, pan: panner?.pan};
  }

  pursuit(g, now) {
    // Two spatial voices cover the nearest cruisers. Extra units never
    // increase the total level. The player speed arrives in km/h, AI in m/s.
    const nearby = [];
    for (const car of g.patrol ?? []) {
      if (!car.active) continue;
      const longitudinal = car.s - g.s, lateral = car.x - g.x;
      const d = Math.hypot(longitudinal, lateral);
      if (d < 235) nearby.push({car, longitudinal, lateral, d});
    }
    nearby.sort((a,b) => a.d - b.d);
    this.sirens.forEach(({gain,hz,pan},i) => {
      if (!nearby[i]) {
        gain.setTargetAtTime(0, now, .085);
        return;
      }
      const {car, longitudinal, lateral, d} = nearby[i];
      const presence = (1 - d / 235) / (1 + d / 57);
      const approach = (g.speed / 3.6 - car.speed) * longitudinal / Math.max(6, d);
      const doppler = 1 + Math.max(-.13, Math.min(.13, approach / 343));
      const sweep = i ? 950 + 310*Math.sin(now*8.7) : 980 + 380*Math.sin(now*2.7);
      hz.setTargetAtTime(sweep*doppler, now, .036);
      gain.setTargetAtTime((i ? .043 : .071)*presence, now, .076);
      pan?.setTargetAtTime(.78*lateral/Math.max(5,d), now, .064);
    });
  }

  voice(type, frequency, q, buffer = this.noise, delay = 0, bus = this.master) {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const volume = this.ctx.createGain();
    volume.gain.value = 0;
    source.connect(filter).connect(volume).connect(bus);
    source.start(this.ctx.currentTime + delay, Math.random() * buffer.duration);
    return { source, gain: volume.gain, hz: filter.frequency };
  }

  burst(type, hz, q, level, attack, decay, delay = 0, endHz = 0, bus = this.master) {
    const { source, gain, hz: frequency } = this.voice(type, hz, q, this.noise, delay, bus);
    const start = this.ctx.currentTime + delay;
    if (endHz) {
      frequency.setValueAtTime(hz, start);
      frequency.exponentialRampToValueAtTime(endHz, start + attack + decay * .45);
    }
    gain.setValueAtTime(0, start);
    gain.linearRampToValueAtTime(level, start + attack);
    gain.exponentialRampToValueAtTime(.0001, start + attack + decay);
    this.transients.add(source);
    source.onended = () => this.transients.delete(source);
    source.stop(start + attack + decay + .01);
  }

  shot(car, bus = this.master) {
    const [start, end, q, decay, bass, echo] = weapons[car] ?? weapons[0];
    const level = .44 + .08*Math.sqrt(q);
    this.burst('bandpass', start, q, level, .002, decay, 0, end, bus);
    this.burst('lowpass', bass, 3.1, .82, .005, .12 + decay*.5, 0, 108, bus);
    if (echo) this.burst('bandpass', start*.84, q, level*.62, .002, decay*.72, echo, end, bus);
  }

  previewShot(car) {
    if (!this.ctx) return;
    // The engine mix stays muted in the garage, including on first unlock.
    this.preview.gain.setValueAtTime(.52, this.ctx.currentTime);
    this.shot(car, this.preview);
  }

  stopCues() {
    // Include delayed sounds such as thunder and the rear axle impact.
    for (const source of this.transients) source.stop(this.ctx.currentTime + .012);
    for (const {gain} of this.sirens) gain.setTargetAtTime(0, this.ctx.currentTime, .01);
    this.transients.clear();
    this.lastCue = {};
    this.counters = null;
  }

  raceCues(g, now) {
    const {shotsFired, hits, taken, bonuses, bumps, elapsed, opponents = []} = g;
    const {scans = 0, burst = 0, burstTime = 0, escapes = 0} = g;
    const prev = this.counters;
    // Save scalar copies: the simulation mutates the same opponent objects.
    const rivals = opponents.map(o => o.shotsFired);
    this.counters = {shotsFired, hits, taken, bonuses, bumps, elapsed, rivals,
      scans, burst, burstTime, escapes, driftScore:g.driftScore, stormHits:g.stormHits,
      incident:g.weather?.active?.id, finale:g.finale?.kind, age:g.finale?.age||0};
    if (!prev) return;

    // A slow frame can contain several physics steps. Play one fresh cue per
    // type, never queue a backlog of old sounds for the next frame.
    const ready = (key, interval) => {
      if (now - (this.lastCue[key] ?? -Infinity) < interval) return false;
      this.lastCue[key] = now;
      return true;
    };
    if (g.driftScore > (prev.driftScore||0)) {
      this.burst('bandpass', 1350, 1.8, .39, .015, .25, 0, 340);
      this.burst('lowpass', 330, 2, .86, .031, .27, .048, 78);
    }
    const incident = g.weather?.active;
    if (incident && incident.id !== prev.incident && incident.age < incident.delay) {
      if (incident.kind === 'rocks') {
        // Splintering stone just before the boulders enter the lane.
        for (const delay of [0,.09,.24]) {
          this.burst('bandpass', 1850, 1.7, .39, .004, .21, delay, 490);
          this.burst('lowpass', 370, 2.5, .85, .003, .27, delay, 120);
        }
      } else if (incident.kind === 'bolt') {
        this.burst('bandpass', 970, 6, .41, .11, .39, 0, 4100);
        this.burst('bandpass', 6200, .83, .14, .12, .6);
      } else this.burst('lowpass', 170, 2.6, .77, .23, .86, 0, 810);
    }
    if (g.stormHits > (prev.stormHits||0)) {
      this.hit();
      if(g.harm==='雷击')this.burst('bandpass', 4200, 1.8, .52, .004, .33, 0, 420);
    }
    if(g.finale?.kind==='wreck'){
      if(!prev.finale)this.hit();
      for(const bounce of [1.24,1.92,2.32])if(g.finale.age>=bounce&&prev.age<bounce){
        this.hit();
        this.burst('bandpass', 2320, .82, .65/bounce, .01, .47, 0, 520);
      }
    }
    if(g.finale?.kind==='podium'&&!prev.finale){
      // Air cannons on both shoulders, followed by falling foil.
      for(const delay of [.03,.88]){
        this.burst('lowpass', 450, 2.3, 1.2, .008, .31, delay, 67);
        this.burst('bandpass', 3800, .94, .29, .06, .72, delay, 940);
      }
    }
    if (shotsFired > prev.shotsFired && ready('fire', .071)) {
      this.shot(g.car);
    }
    let nearest = 95, shooter = 0;
    for (let i = 0; i < rivals.length; i++) {
      const gap = Math.abs(opponents[i].s - g.s);
      if (rivals[i] > prev.rivals[i] && gap < nearest) {
        nearest = gap;
        shooter = opponents[i].car;
      }
    }
    if (nearest < 95 && ready('rival', .14)) {
      const presence = 1 - nearest / 95;
      const [start, end, q, decay] = weapons[shooter] ?? weapons[0];
      this.burst('bandpass', start*(.3 + presence*.42), Math.min(q,3), .25*presence, .005, decay, 0, end*.6);
    }
    if (hits > prev.hits && ready('hit', .083)) {
      this.burst('bandpass', 3250, 6, .32, .002, .105);
      this.burst('bandpass', 2130, 17, .44, .003, .24, .016, 1740);
    }
    if (taken > prev.taken && ready('damage', .16)) {
      this.burst('lowpass', 300, 4, 1.2, .005, .39, 0, 86);
      this.burst('bandpass', 830, .86, .51, .002, .3, .009, 480);
      this.burst('bandpass', 1390, 5, .29, .002, .21, .055);
    }
    if (bonuses > prev.bonuses && ready('bonus', .22)) {
      this.burst('bandpass', 430, 4.2, .47, .115, .34, 0, 2900);
      this.burst('bandpass', 1240, 12, .43, .086, .33, .065, 4000);
    }
    if (bumps > prev.bumps && ready('strip', .18)) {
      const axleDelay = Math.min(.15, 2.8 * 3.6 / Math.max(1, g.speed));
      this.burst('lowpass', 162, 3.6, 1, .005, .17);
      this.burst('lowpass', 127, 3.8, 1.04, .004, .21, axleDelay);
      this.burst('bandpass', 560, .93, .32, .006, .16, axleDelay);
    }
    if (scans > prev.scans && ready('shutter', .22)) {
      this.burst('bandpass', 3450, 1.6, .34, .001, .062);
      this.burst('bandpass', 1150, .8, .45, .002, .103, .042);
      this.burst('bandpass', 2500, 2.2, .28, .001, .075, .081);
    }
    if (burst >= 1 && prev.burst < 1 && ready('charged', .45)) {
      this.burst('bandpass', 720, 9, .43, .069, .23, 0, 2670);
      this.burst('bandpass', 3140, 18, .38, .004, .31, .104);
    }
    if (burstTime > 0 && prev.burstTime <= 0 && ready('release', .29)) {
      this.burst('lowpass', 340, 3, 1.42, .014, .66, 0, 64);
      this.burst('bandpass', 2910, 1.05, .45, .019, .59, .009, 440);
    }
    if (escapes > prev.escapes && ready('clear', .44)) {
      // Dispatch radio cuts out with a short squelch and a falling chirp.
      this.burst('bandpass', 1840, 1.55, .22, .006, .21);
      this.burst('bandpass', 2340, 21, .54, .028, .29, .059, 920);
      this.burst('bandpass', 770, 1, .19, .003, .072, .223);
    }
  }

  hit() {
    if (!this.audible || this.ctx.currentTime - this.lastHit < .21) return;
    this.lastHit = this.ctx.currentTime;
    this.burst('lowpass', 190, 5, 1.65, .004, .47);
    this.burst('bandpass', 1650, .65, .51, .003, .26);
    this.burst('bandpass', 480, 2, .41, .005, .34, .065);
  }

  thunder(close = false) {
    if (close && this.audible) {
      this.lastThunder = this.ctx.currentTime;
      this.burst('bandpass', 1700, .95, .75, .003, .33, 0, 170);
      this.burst('lowpass', 320, 2.8, 1.15, .006, 1.48, .04, 88);
      return;
    }
    if (!this.audible || this.ctx.currentTime - this.lastThunder < 1.5) return;
    this.lastThunder = this.ctx.currentTime;
    // The lightning bolt lands about 400 m ahead.
    this.burst('lowpass', 420, 1.1, .87, .048, 1.8, 1.07);
    this.burst('lowpass', 135, 3.2, 1.75, .14, 4.7, 1.11);
    this.burst('lowpass', 91, 4, 1.5, .34, 3.9, 1.49 + Math.random() * .6);
  }

  update(g) {
    if (!this.ctx) return;
    const {speed, throttle, brake, skid, boost, rain, storm, car, active, muted, rpm} = g;
    const now = this.ctx.currentTime;
    if (muted && this.preview.gain.value) this.preview.gain.setValueAtTime(0, now);
    const audible = active && !muted && this.ctx.state === 'running';
    const restart = g.elapsed < this.counters?.elapsed;
    if (audible !== this.audible || restart) {
      if (!audible || restart) this.stopCues();
      this.master.gain.setTargetAtTime(audible ? .60 : 0, now, .023);
      this.audible = audible;
      this.peakRpm = rpm;
    }
    if (!audible) return;
    this.raceCues(g, now);
    this.pursuit(g, now);

    const mix = (voice, volume, hz, fade = .055) => {
      voice.gain.setTargetAtTime(volume, now, fade);
      if (hz !== undefined) voice.hz.setTargetAtTime(hz, now, fade);
    };
    const v = Math.min(1, Math.abs(speed) / 270);
    const load = boost ? 1 : throttle && !brake ? .83 : .08;
    const idle = 1 + (.015 * Math.sin(now * 19) + .012 * Math.sin(now * 8)) * (1 - rpm);
    // A short torque cut and wastegate puff as the transmission shifts up.
    if (throttle && speed > 28 && this.peakRpm - rpm > .13 && now - this.lastShift > .35) {
      this.lastShift = now;
      this.peakRpm = rpm;
      this.burst('lowpass', 165, 2, .83, .006, .28);
      this.burst('bandpass', 2050, 1.2, .15, .016, .43, .023);
    }
    this.peakRpm = Math.max(rpm, this.peakRpm - .95 * (now - (this.lastUpdate ?? now)));
    this.lastUpdate = now;
    const torque = now - this.lastShift < .078 ? .38 : 1;
    const inlineSix = car === 1 || car === 2 || car === 4 || car === 7 || car === 9;
    const engine = this.engines[inlineSix ? 1 : 0];
    const pitch = [1,1.1,.96,1.14,1.04,.89,1.09,1.16,.93,1.21][car] ?? 1;
    const rate = (inlineSix ? .41 + rpm * 3.18 : .37 + rpm * 2.91) * pitch;
    engine.source.playbackRate.setTargetAtTime(rate * idle, now, .045);
    mix(this.engines[inlineSix ? 0 : 1], 0);
    mix(engine, (.15 + .13 * load + .068 * rpm) * torque,
        (inlineSix ? 270 : 360) + (inlineSix ? 2100 : 1860) * load * (.35 + .65 * rpm), .028);
    mix(this.intake, (.065 + .2 * load) * (.5 + rpm), 210 + 530 * rpm);
    mix(this.wind, .22 * v * v, 230 + 410 * v);
    mix(this.road, Math.sqrt(v) * (.053 + .09 * rain) + .077 * skid, 710 + v * 580);
    const slip = skid * Math.min(1, v * 9) * (1 - .55 * rain);
    const jitter = 1 + .06 * Math.sin(now * 29) + .024 * Math.sin(now * 46);
    mix(this.rubber, .46 * slip, (1110 + 520 * v) * jitter);
    mix(this.slip, .52 * slip, (540 + 290 * v) / jitter);
    mix(this.rain, .091 * rain, 3150 + v * 1600, .25);
    mix(this.gusts, storm * (.47 + .08 * Math.sin(now * 3.7)), 170 + 79 * Math.sin(now), .24);
    const releasing = g.burstTime > 0;
    mix(this.jet, releasing ? .23 : boost ? .16 : 0, 820 + v * 1100, .077);
    mix(this.rumble, releasing ? .86 : boost ? .68 : 0);
  }
}
