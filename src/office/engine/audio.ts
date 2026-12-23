// The office's sounds. Hits and loops are recordings (tools/room/sounds makes and cuts them),
// placed where they belong in the room so they move as you turn. Tones, the radio, static and
// everything uncanny are still made here from oscillators and noise.

import { asset } from "./assets";

type Ctx = AudioContext;
type At = [number, number, number];
type Bank = { mark: number; fx: Record<string, [number, number][]>; beds: Record<string, [number, number][]> };
const DTMF: Record<string, [number, number]> = {
  "1": [697, 1209], "2": [697, 1336], "3": [697, 1477], "4": [770, 1209], "5": [770, 1336], "6": [770, 1477],
  "7": [852, 1209], "8": [852, 1336], "9": [852, 1477], "*": [941, 1209], "0": [941, 1336], "#": [941, 1477],
};
// metres, in the room's own axes
const AT = {
  window: [-1.8, 2.2, -2.2], lights: [0, 2.6, -0.9], vent: [-1.2, 2.75, -1.2], lamp: [-0.72, 1.05, -1.75], tw: [-0.36, 0.9, -1.5], pc: [0.2, 1.0, -1.7], keys: [0.22, 0.8, -1.33],
  phone: [0.8, 0.88, -1.67], tv: [1.93, 0.86, -1.6], proj: [-2.2, 1.0, -0.18], cabinet: [-2.2, 0.8, -1.4], desk: [0, 0.8, -1.4], door: [2.7, 1.2, 1.36], clock: [1.7, 2.06, -2.2],
  chair: [0, 0.5, 0.9], upstairs: [0.8, 3.6, 2.2], outside: [-2.4, 3.2, -4.5], wall: [1.15, 1.7, -2.2], ceiling: [0, 2.6, -0.6],
} satisfies Record<string, At>;
type Place = keyof typeof AT;

export class Sound {
  ctx: Ctx | null = null;
  on = true;
  private master!: GainNode;
  private verb!: ConvolverNode;
  private noiseBuf!: AudioBuffer;
  private raw: Promise<[Bank, ArrayBuffer, ArrayBuffer] | null> | null = null;
  private bank: Bank | null = null;
  private fx: { buf: AudioBuffer; off: number } | null = null;
  private last: Record<string, number> = {};
  private beds: Partial<Record<"rain" | "vent" | "lights" | "projfan" | "pcfan", GainNode>> = {};
  private want: Record<string, number> = { rain: 0.05, vent: 0, lights: 0, projfan: 0, pcfan: 0 }; // close to silence: the room is for the music and the things you touch
  private held = 1;
  private tvHiss!: GainNode;
  private crt!: GainNode;
  private rumbleG!: GainNode;
  private line: OscillatorNode[] = [];
  private lineG: GainNode | null = null;
  private radioTimer = 0;
  private roomTimer = 0;
  private radioG: GainNode | null = null;
  radio = false;

  /** Fetch the recordings early; they can only be decoded once somebody has clicked. */
  load() {
    const get = (f: string) => asset(`audio/${f}`);
    this.raw ??= Promise.all([get("audio.json").then((b) => JSON.parse(new TextDecoder().decode(b)) as Bank), get("fx.mp3").then((b) => b.buffer), get("beds.mp3").then((b) => b.buffer)]).catch(() => null);
  }

  /** Must be called from a click or key press. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    this.master.gain.value = this.on ? 0.9 : 0;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 4;
    this.master.connect(comp).connect(c.destination);
    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // a small block-walled room: a few early slaps, then a short tail that loses its top first
    const ir = c.createBuffer(2, Math.floor(c.sampleRate * 0.7), c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const q = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < q.length; i++) { const t = i / q.length; lp += ((Math.random() * 2 - 1) - lp) * (0.75 - 0.6 * t); q[i] = lp * Math.exp(-6.5 * t) * (t < 0.012 ? 0 : 1); }
      [0.0071, 0.0113, 0.0149, 0.0207, 0.0291].forEach((t, k) => { q[Math.floor((t + ch * 0.0013) * c.sampleRate)] += (k % 2 ? -1 : 1) * (0.75 - k * 0.11); });
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    const wet = c.createGain();
    wet.gain.value = 0.3;
    this.verb.connect(wet).connect(this.master);

    this.tvHiss = this.bed([["highpass", 1400, 0.5], ["lowpass", 6500, 0.4]], 0, "tv");
    this.rumbleG = this.bed([["lowpass", 62, 1.2]], 0);
    // the whine only young people hear
    this.crt = c.createGain();
    this.crt.gain.value = 0;
    const w = c.createOscillator();
    w.frequency.value = 9800;
    w.connect(this.crt).connect(this.spot("tv"));
    w.start();
    this.load();
    void this.raw!.then((r) => r && this.unpack(...r));
    this.roomTimer = window.setTimeout(this.settle, 17000);
  }

  private async unpack(bank: Bank, fx: ArrayBuffer, beds: ArrayBuffer) {
    const c = this.ctx!;
    try {
      const [a, b] = await Promise.all([c.decodeAudioData(fx), c.decodeAudioData(beds)]);
      // decoders disagree about the silence at the start of an MP3, so find the marker and count from there
      const shift = (q: AudioBuffer) => { const x = q.getChannelData(0), n = Math.min(x.length, q.sampleRate * 0.28); let i = 0; while (i < n && Math.abs(x[i]) < 0.3) i++; return i < n ? i / q.sampleRate - bank.mark : 0; };
      this.bank = bank;
      this.fx = { buf: a, off: shift(a) };
      const off = shift(b);
      const run = (key: keyof Sound["beds"], src: string, at: Place, rate = 1) => {
        const s = c.createBufferSource(), g = c.createGain(), [t, d] = bank.beds[src][0];
        s.buffer = b; s.loop = true; s.loopStart = t + off; s.loopEnd = t + off + d; s.playbackRate.value = rate;
        g.gain.value = 0;
        s.connect(g).connect(this.spot(at));
        s.start(0, t + off + Math.random() * d * 0.8);
        this.beds[key] = g;
      };
      run("rain", "rain", "window"); run("vent", "vent", "vent"); run("lights", "lights", "lights"); run("projfan", "projfan", "proj"); run("pcfan", "projfan", "pc", 0.62);
      this.mix(1.2);
    } catch { /* the room is only quieter without them */ }
  }
  private mix(t = 0.15) { for (const [k, g] of Object.entries(this.beds)) this.ramp(g, this.want[k] * this.held, t); }

  setOn(v: boolean) {
    this.on = v;
    if (this.ctx) this.master.gain.setTargetAtTime(v ? 0.9 : 0, this.ctx.currentTime, 0.08);
  }
  pause(hidden: boolean) {
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend(); else void this.ctx.resume();
  }
  stop() { window.clearTimeout(this.roomTimer); this.setRadio(false); void this.ctx?.close(); }

  /** Called every frame with where you are and which way you're facing. */
  listen(x: number, y: number, z: number, fx: number, fy: number, fz: number) {
    const l = this.ctx?.listener;
    if (!l) return;
    if (l.positionX) {
      l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z;
      l.forwardX.value = fx; l.forwardY.value = fy; l.forwardZ.value = fz;
    } else { l.setPosition(x, y, z); l.setOrientation(fx, fy, fz, 0, 1, 0); }
  }
  private spot(at: Place | At): PannerNode {
    const [x, y, z] = typeof at === "string" ? AT[at] : at;
    const p = this.ctx!.createPanner();
    p.panningModel = "equalpower"; p.distanceModel = "inverse"; p.refDistance = 1.6; p.rolloffFactor = 0.8;
    if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z);
    p.connect(this.master);
    return p;
  }

  /** Play a recording: a different take each time, at a slightly different speed. */
  private hit(name: string, at: Place | At, g = 0.6, o: { t?: number; rate?: number; vary?: number; wet?: number; take?: number; to?: At; low?: number } = {}) {
    const c = this.ctx, v = this.bank?.fx[name];
    if (!c || !this.fx || !v) return;
    let k = o.take ?? Math.floor(Math.random() * v.length);
    if (o.take === undefined && v.length > 1 && k === this.last[name]) k = (k + 1) % v.length;
    this.last[name] = k;
    const [t, d] = v[k % v.length], when = c.currentTime + (o.t ?? 0), rate = (o.rate ?? 1) * (1 + (Math.random() - 0.5) * (o.vary ?? 0.05));
    const s = c.createBufferSource(), n = c.createGain(), p = this.spot(at);
    s.buffer = this.fx.buf; s.playbackRate.value = rate;
    n.gain.value = g * (0.92 + Math.random() * 0.16);
    let out: AudioNode = s;
    if (o.low) { const b = c.createBiquadFilter(); b.type = "lowpass"; b.frequency.value = o.low; b.Q.value = 0.4; out = out.connect(b); }
    out.connect(n).connect(p);
    if (o.wet !== 0) { const w = c.createGain(); w.gain.value = o.wet ?? 0.5; n.connect(w).connect(this.verb); w.gain.value *= 0.6; }
    if (o.to && p.positionX) [p.positionX, p.positionY, p.positionZ].forEach((q, i) => { q.setValueAtTime(q.value, when); q.linearRampToValueAtTime(o.to![i], when + d / rate); });
    s.start(when, Math.max(0, t + this.fx.off), d);
    s.onended = () => { p.disconnect(); n.disconnect(); };
  }

  /** Now and then the building does something by itself. */
  private settle = () => {
    if (this.held > 0.5 && this.ctx?.state === "running") {
      const r = Math.random();
      if (r < 0.42) this.hit("building", "upstairs", 0.2, { vary: 0.1, wet: 0.9 });
      else if (r < 0.74) this.hit("thunder", "outside", 0.3, { vary: 0.16, wet: 0.3 });
      else this.hit("chair", "chair", 0.16, { vary: 0.12 });
    }
    this.roomTimer = window.setTimeout(this.settle, 26000 + Math.random() * 38000);
  };

  private bed(filters: [BiquadFilterType, number, number][], gain: number, at?: Place) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    let n: AudioNode = s;
    for (const [type, f, q] of filters) {
      const b = c.createBiquadFilter();
      b.type = type; b.frequency.value = f; b.Q.value = q;
      n = n.connect(b);
    }
    const g = c.createGain();
    g.gain.value = gain;
    n.connect(g).connect(at ? this.spot(at) : this.master);
    s.start(0, Math.random() * 2);
    return g;
  }
  private ramp(g: GainNode | undefined, v: number, t = 0.15) {
    if (this.ctx && g) g.gain.setTargetAtTime(v, this.ctx.currentTime, t);
  }

  private burst(o: { f: number; q?: number; type?: BiquadFilterType; g: number; t?: number; dur: number; to?: number; wet?: number; pan?: number }) {
    const c = this.ctx;
    if (!c) return;
    const at = c.currentTime + (o.t ?? 0);
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    s.buffer = this.noiseBuf;
    b.type = o.type ?? "bandpass"; b.Q.value = o.q ?? 1;
    b.frequency.setValueAtTime(o.f, at);
    if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, at + o.dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(o.g, at + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, at + o.dur);
    p.pan.value = o.pan ?? 0;
    s.connect(b).connect(g).connect(p);
    p.connect(this.master);
    if (o.wet !== 0) p.connect(this.verb);
    s.start(at, Math.random()); s.stop(at + o.dur + 0.05);
  }
  private tone(o: { f: number; g: number; t?: number; dur: number; to?: number; type?: OscillatorType; a?: number; wet?: number }) {
    const c = this.ctx;
    if (!c) return;
    const at = c.currentTime + (o.t ?? 0);
    const s = c.createOscillator(), g = c.createGain();
    s.type = o.type ?? "sine";
    s.frequency.setValueAtTime(o.f, at);
    if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, at + o.dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(o.g, at + (o.a ?? 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, at + o.dur);
    s.connect(g); g.connect(this.master);
    if (o.wet !== 0) g.connect(this.verb);
    s.start(at); s.stop(at + o.dur + 0.05);
  }

  // ---- things you touch
  click() { this.hit("switch", "desk", 0.3); }
  lamp() { this.hit("switch", "lamp", 0.5, { take: 1 }); }
  tick() { this.hit("tick", "clock", 0.045, { vary: 0.02, wet: 0.8 }); }
  breaker() { this.hit("breaker", "lights", 0.75, { vary: 0.03 }); }
  flick() {
    this.hit("switch", "lights", 0.12, { rate: 1.7, vary: 0.4 });
    const g = this.beds.lights, c = this.ctx;
    if (g && c) { g.gain.cancelScheduledValues(c.currentTime); g.gain.setValueAtTime(this.want.lights * 6 * this.held, c.currentTime); g.gain.setTargetAtTime(this.want.lights * this.held, c.currentTime + 0.05, 0.05); }
  }
  drawer(open: boolean) { this.hit(open ? "open" : "shut", "cabinet", open ? 0.62 : 0.55, { vary: 0.08 }); }
  locked() { this.hit("rattle", "cabinet", 0.6); }
  unlock() { this.hit("lockopen", "cabinet", 0.75, { vary: 0 }); }
  dial() { this.hit("lockdial", "cabinet", 0.4); }
  paper() { this.hit("paper", "desk", 0.33, { vary: 0.12 }); }
  fall() { this.hit("paper", "wall", 0.55); this.hit("paper", [1.2, 0.5, -2.1], 0.7, { t: 0.5, rate: 0.8 }); }
  key() { this.hit("type", "tw", 0.62, { vary: 0.07 }); }
  bell() { this.hit("return", "tw", 0.6, { vary: 0 }); }
  pcKey() { this.hit("pckey", "keys", 0.38, { vary: 0.06, wet: 0.25 }); }
  pcStart() { this.hit("pcstart", "pc", 0.45, { vary: 0 }); }
  beep(f = 880, d = 0.12) { this.tone({ f, g: 0.03, dur: d, type: "square", wet: 0.3 }); }
  slide() { this.hit("slide", "proj", 0.7); }
  channel() { this.hit("dial", "tv", 0.72); this.burst({ f: 5000, q: 0.5, g: 0.05, dur: 0.2, t: 0.06, pan: 0.4 }); }
  tvOn(v: boolean) { this.hit(v ? "tvon" : "switch", "tv", v ? 0.8 : 0.4, { vary: 0 }); this.ramp(this.crt, v ? 0.0012 : 0, 0.3); if (!v) this.ramp(this.tvHiss, 0); }
  hiss(v: number) { this.ramp(this.tvHiss, v * 1.6, 0.05); }
  projector(v: boolean) { this.hit("switch", "proj", 0.5); this.want.projfan = v ? 0.1 : 0; this.mix(0.5); }
  overhead(v: boolean) { this.want.lights = v ? 0.015 : 0; this.mix(0.05); }
  throwPencil() { this.burst({ f: 900, to: 2600, q: 1.2, g: 0.06, dur: 0.16 }); }
  thunk() { this.hit("pencil", "ceiling", 0.5, { rate: 0.7, low: 1800 }); }
  clatter() { this.hit("pencil", [0, 0.05, -1], 0.55, { vary: 0.14 }); }
  crunch() { this.hit("seed", [0, 1.25, 0.9], 0.34, { wet: 0.2 }); }
  knock() { this.hit("knock", "door", 0.85, { vary: 0.04, wet: 0.9 }); }
  handle() { this.hit("handle", "door", 0.8); }
  creak() { this.hit("chair", "chair", 0.2, { vary: 0.12 }); }
  /** One footfall on the pavement above, at x metres along the window. */
  step(x: number, g = 1) { this.hit("step", [x, 2.3, -2.6], 0.34 * g, { vary: 0.08, wet: 0.35 }); }
  car(right: boolean) { const a: At = [-5.5, 2.6, -5], b: At = [2.5, 2.6, -5]; this.hit("car", right ? a : b, 0.22, { t: 0.95, vary: 0.1, wet: 0.2, to: right ? b : a }); }
  sting() { [110, 116.5, 164.8].forEach((f, i) => this.tone({ f, g: 0.09, dur: 2.6, a: 0.7, t: i * 0.04, type: "triangle" })); }
  found() { this.tone({ f: 659, g: 0.05, dur: 0.7, a: 0.01 }); this.tone({ f: 988, g: 0.045, dur: 1.1, t: 0.12, a: 0.01 }); }
  rumble(v: number, t = 1.2) { this.ramp(this.rumbleG, v, t); }
  /** Pull the whole room's background down, or let it back up. */
  duck(v: number, t = 0.05) { this.held = v; this.mix(t); }
  sweep(dur: number) { this.tone({ f: 46, to: 330, g: 0.16, dur, a: dur * 0.7, type: "sawtooth" }); this.tone({ f: 47, to: 336, g: 0.14, dur, a: dur * 0.7, type: "sawtooth" }); }
  slam() { this.tone({ f: 90, to: 24, g: 0.9, dur: 0.9 }); this.hit("breaker", "lights", 1.1, { rate: 0.6 }); }

  // ---- telephone
  lift() { this.hit("lift", "phone", 0.6, { vary: 0 }); }
  putDown() { this.hangup(); this.hit("hang", "phone", 0.6, { vary: 0 }); }
  dtmf(k: string) { this.hit("button", "phone", 0.3); const p = DTMF[k]; if (p) p.forEach((f) => this.tone({ f, g: 0.05, dur: 0.16, wet: 0, a: 0.004 })); }
  private steady(freqs: number[], g: number) {
    this.hangup();
    const c = this.ctx;
    if (!c) return;
    this.lineG = c.createGain();
    this.lineG.gain.value = g;
    this.lineG.connect(this.master);
    this.line = freqs.map((f) => { const o = c.createOscillator(); o.frequency.value = f; o.connect(this.lineG!); o.start(); return o; });
  }
  dialTone() { this.steady([350, 440], 0.03); }
  hangup() { this.line.forEach((o) => o.stop()); this.line = []; this.lineG?.disconnect(); this.lineG = null; }
  ringBack(t = 0) { [0, 0.6].forEach((q) => [400, 450].forEach((f) => { const c = this.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(); const at = c.currentTime + t + q; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.03, at + 0.02); g.gain.setValueAtTime(0.03, at + 0.38); g.gain.linearRampToValueAtTime(0, at + 0.4); o.frequency.value = f; o.connect(g).connect(this.master); o.start(at); o.stop(at + 0.45); })); }
  unobtainable() { this.steady([400], 0.03); }
  answer() {
    this.burst({ f: 1500, q: 3, g: 0.12, dur: 0.05, wet: 0 });
    this.burst({ f: 1700, q: 0.4, g: 0.05, dur: 5, wet: 0 });
    // three slow breaths, then five notes that belong to nobody
    [0.7, 2.0, 3.3].forEach((t) => this.burst({ f: 420, to: 260, q: 1.5, g: 0.09, dur: 1.0, t, wet: 0 }));
    [587, 554, 740, 370, 494].forEach((f, i) => this.tone({ f, g: 0.06, dur: 0.5, t: 4.7 + i * 0.42, type: "triangle" }));
  }

  // ---- radio: a slow tune that keeps rewriting itself
  setRadio(v: boolean) {
    this.radio = v;
    window.clearInterval(this.radioTimer);
    const c = this.ctx;
    if (!c) return;
    if (this.radioG) { this.radioG.gain.setTargetAtTime(0, c.currentTime, 0.2); this.radioG = null; }
    this.hit("switch", [-2.3, 1.1, 0.4], 0.45);
    if (!v) return;
    const out = c.createGain(), bp = c.createBiquadFilter(), dl = c.createDelay(1), fb = c.createGain();
    bp.type = "bandpass"; bp.frequency.value = 1250; bp.Q.value = 0.55;
    out.gain.value = 0.0001; out.gain.setTargetAtTime(0.5, c.currentTime, 0.6);
    dl.delayTime.value = 0.42; fb.gain.value = 0.36;
    out.connect(bp).connect(this.master); bp.connect(this.verb); out.connect(dl).connect(fb).connect(dl); dl.connect(bp);
    this.radioG = out;
    const chords = [[45, 52, 57, 60, 64], [41, 48, 57, 60, 65], [38, 50, 57, 62, 65], [40, 52, 56, 59, 64]];
    let step = 0;
    const note = (n: number, t: number, d: number, g: number, type: OscillatorType) => {
      const o = c.createOscillator(), v2 = c.createGain(), f = 440 * Math.pow(2, (n - 69) / 12);
      o.type = type; o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.004);
      v2.gain.setValueAtTime(0.0001, t); v2.gain.exponentialRampToValueAtTime(g, t + 0.03); v2.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(v2).connect(out); o.start(t); o.stop(t + d + 0.05);
    };
    const tick = () => {
      const t = c.currentTime + 0.06, ch = chords[Math.floor(step / 16) % 4], i = step % 16;
      if (i === 0) ch.slice(0, 3).forEach((n) => note(n, t, 4.6, 0.09, "triangle"));
      if (i % 2 === 0) note(ch[2 + ((step * 5) >> 1) % 3] + 12, t, 0.9, 0.07, "triangle");
      if (step > 24 && (i === 3 || i === 7 || i === 10) && Math.random() < 0.75) note(ch[1 + Math.floor(Math.random() * 4)] + 24, t, 1.7, 0.05, "sine");
      if (i % 8 === 4) this.burst({ f: 3000, q: 0.5, g: 0.012, dur: 0.12, t: 0.06, pan: -0.5 });
      step++;
    };
    tick();
    this.radioTimer = window.setInterval(tick, 310);
  }
}
