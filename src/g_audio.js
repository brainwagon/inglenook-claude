// ===========================================================================
//  Procedural audio (WebAudio, no samples)
// ===========================================================================
const AUDIO = {
  ctx: null, master: null, vol: 0.7, muted: false, noiseBuf: null, ambient: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    this.ctx = new C();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.vol;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(this.ctx.destination);
    // reverb-ish: short feedback delay for "outdoor yard" ambience
    this.verb = this.ctx.createConvolver();
    this.verb.buffer = this._impulse(1.6, 3.0);
    const vg = this.ctx.createGain(); vg.gain.value = 0.22;
    this.verb.connect(vg); vg.connect(this.master);
    const len = this.ctx.sampleRate * 2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._startAmbient();
  },
  _impulse(sec, decay) {
    const ctx = this.ctx, len = ctx.sampleRate * sec, b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  },
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = this.muted ? 0 : v; },
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : this.vol; },
  _out(node, wet = 0.3) {
    node.connect(this.master);
    if (wet > 0) { const g = this.ctx.createGain(); g.gain.value = wet; node.connect(g); g.connect(this.verb); }
  },
  _noise(dur, t0) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    s.start(t0, Math.random() * 1.5, dur + 0.05);
    return s;
  },
  chuff(strength = 1, pan = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = this._noise(0.4, t);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500 + Math.random() * 300; bp.Q.value = 0.7;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32 * strength, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18 + 0.12 * strength);
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    n.connect(bp); bp.connect(lp); lp.connect(g); g.connect(p); this._out(p, 0.35);
    // body thump
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.25 * strength, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(og); og.connect(p); o.start(t); o.stop(t + 0.15);
  },
  clank(strength = 1, pan = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    const g = ctx.createGain(); g.gain.value = 0.5 * Math.min(1.6, strength);
    g.connect(p); this._out(p, 0.45);
    const freqs = [312, 587, 941, 1430, 2120];
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine';
      o.frequency.value = f * (0.96 + Math.random() * 0.08);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.35 / (i + 1), t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.25 + 0.5 / (i + 1));
      o.connect(og); og.connect(g); o.start(t); o.stop(t + 1);
    });
    const n = this._noise(0.08, t);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0.6, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    n.connect(hp); hp.connect(ng); ng.connect(g);
    // second clank a moment later (buffers rebound)
    if (strength > 0.5) setTimeout(() => this.clank(strength * 0.35, pan), 70 + Math.random() * 60);
  },
  thud(strength = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.6 * strength, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g); this._out(g, 0.3); o.start(t); o.stop(t + 0.35);
    this.clank(strength * 0.7);
  },
  lever() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = this._noise(0.25, t);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    n.connect(lp); lp.connect(g); this._out(g, 0.3);
    setTimeout(() => this.clank(0.45), 180);
  },
  tick(pan = 0, v = 0.15) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = this._noise(0.04, t);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 3;
    const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    n.connect(bp); bp.connect(g); g.connect(p); this._out(p, 0.1);
  },
  whistle(dur = 0.9) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.06);
    g.gain.setValueAtTime(0.22, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);
    this._out(g, 0.6);
    for (const [f, a] of [[740, 1], [932, 0.7], [1110, 0.45], [1480, 0.15]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const vib = ctx.createOscillator(); vib.frequency.value = 5.5; const vg = ctx.createGain(); vg.gain.value = f * 0.004;
      vib.connect(vg); vg.connect(o.frequency); vib.start(t); vib.stop(t + dur + 0.4);
      const og = ctx.createGain(); og.gain.value = a * 0.3;
      o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.4);
    }
    const n = this._noise(dur + 0.3, t);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 2;
    const ng = ctx.createGain(); ng.gain.value = 0.25;
    n.connect(bp); bp.connect(ng); ng.connect(g);
  },
  hiss(dur = 1.2, v = 0.18) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = this._noise(dur, t);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(hp); hp.connect(g); this._out(g, 0.3);
  },
  ui(f = 660) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); this._out(g, 0); o.start(t); o.stop(t + 0.13);
  },
  fanfare() {
    if (!this.ctx) return;
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => setTimeout(() => {
      const ctx = this.ctx, t = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g); this._out(g, 0.5); o.start(t); o.stop(t + 0.65);
    }, i * 130));
  },
  _startAmbient() {
    const ctx = this.ctx;
    // wind bed
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    const g = ctx.createGain(); g.gain.value = 0.035;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 0.02;
    lfo.connect(lg); lg.connect(g.gain); lfo.start();
    n.connect(lp); lp.connect(g); g.connect(this.master); n.start();
    this.ambient = g;
    const bird = () => {
      if (!this.ctx) return;
      const night = (window.GAME && GAME.tod === 'night');
      const t = ctx.currentTime;
      if (!night) {
        const chirps = 2 + (Math.random() * 4 | 0), base = 2600 + Math.random() * 1800;
        for (let i = 0; i < chirps; i++) {
          const o = ctx.createOscillator(); o.type = 'sine';
          const st = t + i * (0.09 + Math.random() * 0.05);
          o.frequency.setValueAtTime(base, st); o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.5), st + 0.05);
          const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, st); og.gain.exponentialRampToValueAtTime(0.03, st + 0.01); og.gain.exponentialRampToValueAtTime(0.0001, st + 0.07);
          const p = ctx.createStereoPanner(); p.pan.value = Math.random() * 2 - 1;
          o.connect(og); og.connect(p); this._out(p, 0.6); o.start(st); o.stop(st + 0.08);
        }
      } else {
        // crickets
        for (let i = 0; i < 6; i++) {
          const st = t + i * 0.05;
          const o = ctx.createOscillator(); o.frequency.value = 4400;
          const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, st); og.gain.exponentialRampToValueAtTime(0.012, st + 0.01); og.gain.exponentialRampToValueAtTime(0.0001, st + 0.035);
          o.connect(og); this._out(og, 0.3); o.start(st); o.stop(st + 0.04);
        }
      }
      setTimeout(bird, 1500 + Math.random() * 5000);
    };
    setTimeout(bird, 2000);
  },
};
