import { CanvasTexture, LinearFilter, SRGBColorSpace } from "three";
import { cases, caseById, channels, contact, slides } from "../content";

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d", { willReadFrequently: false })!] as const;
};
export const texture = (c: HTMLCanvasElement, mips = false) => {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  if (!mips) { t.generateMipmaps = false; t.minFilter = LinearFilter; }
  return t;
};
const loadImage = (src: string) => new Promise<HTMLImageElement | null>((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

function cover(g: CanvasRenderingContext2D, im: CanvasImageSource, iw: number, ih: number, w: number, h: number, zoom = 1, px = 0.5, py = 0.5) {
  const s = Math.max(w / iw, h / ih) * zoom;
  g.drawImage(im, (w - iw * s) * px, (h - ih * s) * py, iw * s, ih * s);
}

// ------------------------------------------------------------------ alphabet
// Ten marks standing for the digits 0 to 9, as strokes in a unit box.
const G: number[][][] = [
  [[.5, .1, .9, .5, .5, .9, .1, .5, .5, .1]],
  [[.5, .05, .5, .95], [.2, .3, .8, .3]],
  [[.1, .2, .9, .2], [.5, .2, .5, .9], [.25, .9, .75, .9]],
  [[.1, .9, .5, .1, .9, .9], [.5, .55, .5, .95]],
  [[.1, .1, .9, .9], [.9, .1, .1, .9]],
  [[.1, .1, .1, .9, .9, .9], [.45, .1, .45, .5, .9, .5]],
  [[.5, .1, .5, .5, .1, .9], [.5, .5, .9, .9]],
  [[.1, .5, .9, .5], [.3, .1, .3, .5], [.7, .5, .7, .9]],
  [[.1, .1, .9, .1, .1, .9, .9, .9]],
  [[.15, .15, .85, .15, .85, .85, .15, .85, .15, .15], [.5, .5, .52, .5]],
];
export function glyph(g: CanvasRenderingContext2D, n: number, x: number, y: number, s: number) {
  g.beginPath();
  for (const l of G[n]) for (let i = 0; i < l.length; i += 2) g[i ? "lineTo" : "moveTo"](x + l[i] * s, y + l[i + 1] * s);
  g.stroke();
}
export const CODE = "2003";

// ------------------------------------------------------------------ television
export class Television {
  readonly el: HTMLCanvasElement;
  readonly tex: CanvasTexture;
  on = false;
  index = 0;
  avg: [number, number, number] = [0, 0, 0];
  static = 0;
  override: null | "static" | "count" = null;
  private g: CanvasRenderingContext2D;
  private small: CanvasRenderingContext2D;
  private stills = new Map<string, HTMLImageElement | null>();
  private videos = new Map<string, HTMLVideoElement>();
  private since = 0;
  private last = 0;
  private lastAvg = 0;

  constructor() {
    [this.el, this.g] = canvas(512, 384);
    const s = document.createElement("canvas");
    s.width = s.height = 2;
    this.small = s.getContext("2d", { willReadFrequently: true })!;
    this.tex = texture(this.el);
  }
  get channel() { return channels[this.index]; }
  private video(src: string) {
    let v = this.videos.get(src);
    if (!v) {
      v = document.createElement("video");
      v.src = src; v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto";
      this.videos.set(src, v);
    }
    return v;
  }
  tune(i: number, now: number) {
    this.index = (i + channels.length) % channels.length;
    this.since = now;
    this.static = 1;
    this.videos.forEach((v) => v.pause());
    if (this.on && this.channel.video) void this.video(this.channel.video).play().catch(() => {});
    this.channel.still?.forEach((s) => { if (!this.stills.has(s)) { this.stills.set(s, null); void loadImage(s).then((im) => this.stills.set(s, im)); } });
  }
  power(v: boolean, now: number) { this.on = v; if (v) this.tune(this.index, now); else this.videos.forEach((x) => x.pause()); }

  update(now: number) {
    if (!this.on || now - this.last < 1 / 26) return;
    this.last = now;
    const g = this.g, W = 512, H = 384, t = now - this.since, ch = this.channel;
    const odd = ch.no === 13;
    this.static = this.override === "static" ? 0.95 : Math.max(odd ? 0.30 + 0.16 * Math.sin(now * 3.1) * Math.sin(now * 7.7) : 0.003, 1 - t * 2.4);
    g.fillStyle = "#050607"; g.fillRect(0, 0, W, H);
    if (ch.video) {
      const v = this.video(ch.video);
      if (v.readyState >= 2) cover(g, v, v.videoWidth, v.videoHeight, W, H, 1.03);
    } else if (ch.still) {
      const each = 6, k = Math.floor(t / each) % ch.still.length, f = (t % each) / each, im = this.stills.get(ch.still[k]);
      if (im) { g.globalAlpha = Math.min(1, f * 8, (1 - f) * 8); cover(g, im, im.width, im.height, W, H, 1.06 + f * 0.12, 0.5 + f * 0.1, 0.5); g.globalAlpha = 1; }
    } else if (ch.no === 9) {
      // closedown card
      const bars = ["#b9b7ae", "#b5b035", "#32a7a5", "#39a13d", "#a23b9e", "#a3302b", "#2f3aa0"];
      bars.forEach((c, i) => { g.fillStyle = c; g.fillRect((i * W) / 7, 0, W / 7 + 1, H * 0.66); });
      g.fillStyle = "#101112"; g.fillRect(0, H * 0.66, W, H);
      g.fillStyle = "#e8e4d6"; g.font = "700 24px var(--f-label), Arial Narrow, sans-serif"; g.textAlign = "center";
      g.fillText("BASEMENT TELEVISION", W / 2, H * 0.80); g.font = "18px monospace";
      g.fillText("Goodnight. Please check the drawer.", W / 2, H * 0.89);
    } else if (odd) {
      g.strokeStyle = "#cfe8dd"; g.lineWidth = 9; g.lineJoin = "round"; g.lineCap = "round";
      const j = () => (Math.random() - 0.5) * (Math.random() < 0.1 ? 26 : 2);
      [...CODE].forEach((d, i) => { if (Math.sin(now * 2.3 + i * 1.9) > -0.72) glyph(g, +d, 62 + i * 102 + j(), 146 + j(), 74); });
    }
    if (t < 3.2 && !odd) {
      g.font = "700 34px monospace"; g.textAlign = "left"; g.fillStyle = "#7dff8a"; g.shadowColor = "#000"; g.shadowBlur = 6;
      g.fillText(`CH ${String(ch.no).padStart(2, "0")}`, 34, 58); g.shadowBlur = 0;
    }
    this.tex.needsUpdate = true;
    if (now - this.lastAvg > 0.11) {
      this.lastAvg = now;
      this.small.drawImage(this.el, 0, 0, 2, 2);
      const d = this.small.getImageData(0, 0, 2, 2).data;
      const lin = (o: number) => { let s = 0; for (let i = 0; i < 4; i++) s += Math.pow(d[i * 4 + o] / 255, 2.2); return s / 4; };
      const k = this.static, n = 0.22 + Math.random() * 0.10;
      this.avg = [lin(0) * (1 - k) + n * k, lin(1) * (1 - k) + n * k, lin(2) * (1 - k) + n * 1.05 * k];
    }
  }
}

// ------------------------------------------------------------------ computer
type TermHooks = { open: (id: string) => void; found: (id: string) => void; act: (what: string) => boolean; sound: () => void; exit: () => void };
const COLS = 46, ROWS = 17;

export class Terminal {
  readonly el: HTMLCanvasElement;
  readonly tex: CanvasTexture;
  on = true;
  lines: string[] = [];
  input = "";
  private g: CanvasRenderingContext2D;
  private queue: string[] = [];
  private dirty = true;
  private blink = 0;
  private typed = 0;
  private hist: string[] = [];
  private hi = -1;

  constructor(private h: TermHooks) {
    [this.el, this.g] = canvas(640, 480);
    this.tex = texture(this.el);
    this.lines = ["BASEMENT/OS 4.1", "640K free. Nobody has ever needed more.", "", "You have access you did not ask for.", "Type HELP and press return.", ""];
  }
  print(...s: string[]) {
    for (const l of s) {
      if (l.length <= COLS) { this.queue.push(l); continue; }
      let row = "";
      for (const w of l.split(" ")) { if ((row + " " + w).trim().length > COLS) { this.queue.push(row); row = w; } else row = (row + " " + w).trim(); }
      if (row) this.queue.push(row);
    }
  }
  clear() { this.lines = []; this.queue = []; this.dirty = true; }
  key(e: { key: string }) {
    const k = e.key;
    if (k === "Enter") { const c = this.input.trim(); this.lines.push("> " + this.input); this.input = ""; if (c) { this.hist.unshift(c); this.hi = -1; } this.run(c); }
    else if (k === "Backspace") this.input = this.input.slice(0, -1);
    else if (k === "ArrowUp") { this.hi = Math.min(this.hi + 1, this.hist.length - 1); this.input = this.hist[this.hi] ?? ""; }
    else if (k === "ArrowDown") { this.hi = Math.max(this.hi - 1, -1); this.input = this.hist[this.hi] ?? ""; }
    else if (k.length === 1 && this.input.length < COLS - 4) this.input += k;
    else return;
    this.h.sound();
    this.dirty = true;
  }
  type(text: string) { this.input = text.slice(0, COLS - 4); this.dirty = true; }

  run(raw: string) {
    const [cmd = "", ...rest] = raw.toLowerCase().split(/\s+/), arg = rest.join(" ");
    const p = (...s: string[]) => this.print(...s);
    const find = (q: string) => caseById(q) ?? cases.find((c) => c.title.toLowerCase().replace(/[^a-z0-9]/g, "").includes(q.replace(/[^a-z0-9]/g, "")) && q.length > 1);
    switch (cmd) {
      case "": break;
      case "help": case "?":
        p("LS        list the files", "OPEN x    open a case, e.g. OPEN KUMITE", "CAT x     read a file", "WHOAMI    good question", "CONTACT   how to reach me", "LIGHTS    TV    RADIO    DATE    CLEAR    EXIT", "", "Some commands are missing from this list."); break;
      case "ls": case "dir": {
        const all = /-\w*a/.test(arg) || arg === "/a";
        p(...["README.TXT", "RESUME.TXT", "CASES/", "FEELINGS.ZIP  (corrupt)"], ...(all ? [".visitors.log", ".nothing"] : []));
        if (arg.includes("cases")) p(...cases.map((c) => "  " + c.id));
        break;
      }
      case "cases": p(...cases.map((c) => c.id.padEnd(13) + c.title.slice(0, 32))); break;
      case "cd": p(arg.includes("cases") ? "You're in. Try OPEN and a name." : "There is only one room down here."); if (arg.includes("cases")) p(cases.map((c) => c.id).join("  ")); break;
      case "open": case "run": { const c = find(arg); if (c) { p(`Pulling file ${c.no}...`); this.h.open(c.id); } else p("No such case. Try CASES."); break; }
      case "cat": case "type": case "more": case "less":
        if (/visitors/.test(arg)) {
          const t = new Date(); const z = (n: number) => String(n).padStart(2, "0"); const hm = (d: number) => { const q = new Date(t.getTime() - d * 60000); return `${z(q.getHours())}:${z(q.getMinutes())}`; };
          p("TIME   NAME        WHERE", `${hm(3121)}  a.figueira  chair`, `${hm(187)}  a.figueira  chair`, `${hm(184)}  unknown     doorway`, `${hm(96)}  unknown     beside chair`, `${hm(1)}  you         chair`, `${hm(0)}  unknown     behind you`);
          this.h.found("log");
        } else if (/nothing/.test(arg)) p("");
        else if (/readme/.test(arg)) p("Everything in this room opens, turns on or falls off. If it looks like it does something, it does.", "", "The bottom drawer on the right is locked for a reason. I forget the reason.");
        else if (/resume|cv/.test(arg)) p("2026 now   Head of Engineering, FootBalance", "2016 2026  Principal Engineer, Eagle Eye", "2014 2016  Watchshop", "2012 2014  Whistl, Holla@Me, MintTwist", "2006 now   My own studio, Voidmode", "2003       First paid work");
        else if (/feelings/.test(arg)) p("Archive is corrupt.");
        else p("File not found.");
        break;
      case "whoami": p("You're sitting in André Figueira's chair, using his computer.", "He is Head of Engineering at FootBalance, and he makes games and tools at night.", "", "The bigger question is who you are."); break;
      case "contact": case "mail": case "email": p(...contact.map((c) => c.label.padEnd(10) + c.value), "", "Or use the typewriter. It works."); break;
      case "date": case "time": p(new Date().toString().slice(0, 24), "(the wall clock may disagree)"); break;
      case "clear": case "cls": this.clear(); break;
      case "exit": case "quit": case "logout": p("Fine."); this.h.exit(); break;
      case "lights": case "tv": case "radio": case "projector": p(this.h.act(cmd) ? "Done." : "Nothing happened."); break;
      case "sudo": p("You are not in the sudoers file. This incident has already been reported."); break;
      case "rm": p("I keep backups. Nice try."); break;
      case "vim": case "vi": p("You'd never get out."); break;
      case "emacs": p("There isn't enough basement."); break;
      case "hack": p("ACCESS GRANTED", "(it was already granted)"); break;
      case "hello": case "hi": case "hey": p("Hello. Keep your voice down."); break;
      case "dave": p("Dave is on air. Dave is always on air."); this.h.open("kumite"); break;
      case "unlock": case "2003": p("Wrong machine. Try the padlock."); break;
      case "xyzzy": p("A hollow voice says \"please use the door\"."); break;
      default: { const c = find(cmd); if (c && cmd.length > 2) { p(`Pulling file ${c.no}...`); this.h.open(c.id); } else p(`${cmd.slice(0, 20)}: never heard of it. Try HELP.`); }
    }
    p("");
  }
  update(now: number) {
    if (this.queue.length && now - this.typed > 0.035) { this.typed = now; this.lines.push(this.queue.shift()!); if (this.lines.length > 200) this.lines.shift(); this.dirty = true; }
    const b = Math.floor(now * 2) % 2;
    if (b !== this.blink) { this.blink = b; this.dirty = true; }
    if (!this.dirty) return;
    this.dirty = false;
    const g = this.g;
    g.fillStyle = "#04120a"; g.fillRect(0, 0, 640, 480);
    if (this.on) {
      g.font = "21px 'Courier New', monospace"; g.textBaseline = "top"; g.fillStyle = "#7dffa6"; g.shadowColor = "#2bff77"; g.shadowBlur = 7;
      const rows = [...this.lines, ...(this.queue.length ? [] : ["> " + this.input + (b ? "\u2588" : "")])].slice(-ROWS);
      rows.forEach((l, i) => g.fillText(l, 34, 26 + i * 25));
      g.shadowBlur = 0;
    }
    this.tex.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ slides, signs, notes
export class Carousel {
  readonly tex: CanvasTexture;
  index = -1;
  avg: [number, number, number] = [0.5, 0.5, 0.5];
  private g: CanvasRenderingContext2D;
  private small: CanvasRenderingContext2D;
  private img = new Map<string, HTMLImageElement | null>();
  constructor() {
    const [c, g] = canvas(1024, 768);
    this.g = g;
    this.tex = texture(c, true);
    const s = document.createElement("canvas"); s.width = s.height = 1;
    this.small = s.getContext("2d", { willReadFrequently: true })!;
    this.blank();
  }
  preload() { slides.forEach((s) => { if (s.src && !this.img.has(s.src)) { this.img.set(s.src, null); void loadImage(s.src).then((im) => { this.img.set(s.src!, im); if (slides[this.index] === s) this.draw(); }); } }); }
  blank() { this.g.fillStyle = "#fff6e2"; this.g.fillRect(0, 0, 1024, 768); this.avg = [1, 0.93, 0.8]; this.tex.needsUpdate = true; }
  black() { this.g.fillStyle = "#000"; this.g.fillRect(0, 0, 1024, 768); this.avg = [0.01, 0.01, 0.01]; this.tex.needsUpdate = true; }
  show(i: number) { this.index = i; this.draw(); }
  private draw() {
    const s = slides[this.index], g = this.g, W = 1024, H = 768, im = s.src ? this.img.get(s.src) : null;
    g.fillStyle = "#0b0a09"; g.fillRect(0, 0, W, H);
    const h = s.title ? H - 156 : H;
    if (im) { g.save(); g.beginPath(); g.rect(0, 0, W, h); g.clip(); cover(g, im, im.width, im.height, W, h, 1.01); g.restore(); }
    // old stock, slightly warm
    g.globalCompositeOperation = "overlay"; g.fillStyle = "rgba(196,120,52,.20)"; g.fillRect(0, 0, W, h); g.globalCompositeOperation = "source-over";
    if (s.title) {
      g.fillStyle = "#efe6cf"; g.fillRect(0, h, W, H - h); g.fillStyle = "#1b1814"; g.textBaseline = "alphabetic";
      g.font = "700 46px 'Courier New', monospace"; g.fillText(s.title, 44, h + 58); g.font = "30px 'Courier New', monospace"; g.fillStyle = "#4a4235"; g.fillText(s.text, 44, h + 102);
      g.textAlign = "right"; g.fillStyle = "#9c1c14"; g.font = "700 40px 'Courier New', monospace"; g.fillText(`${this.index + 1}/8`, W - 40, h + 58); g.textAlign = "left";
    }
    g.fillStyle = "rgba(20,12,4,.55)";
    for (let i = 0; i < 26; i++) { const r = Math.sin(i * 91.7 + this.index * 13.3) * 43758.5, a = r - Math.floor(r), q = Math.sin(i * 17.1 + this.index * 7.7) * 9371.3, b = q - Math.floor(q); g.beginPath(); g.arc(a * W, b * H, 0.8 + 2.4 * a * b, 0, 7); g.fill(); }
    this.small.drawImage(g.canvas, 0, 0, 1, 1);
    const d = this.small.getImageData(0, 0, 1, 1).data;
    this.avg = [0, 1, 2].map((o) => Math.pow(d[o] / 255, 2.0) * 1.3 + 0.015) as [number, number, number];
    this.tex.needsUpdate = true;
  }
}

export function doorSign(font: string) {
  const [c, g] = canvas(512, 700);
  g.fillStyle = "#000"; g.fillRect(0, 0, 512, 700);
  // painted on the corridor side, so it reads backwards from in here
  g.translate(512, 0); g.scale(-1, 1);
  g.fillStyle = "#fff"; g.textAlign = "center";
  g.font = `700 74px ${font}`; g.fillText("A. FIGUEIRA", 256, 250);
  g.font = `400 34px ${font}`; g.fillText("UNEXPLAINED SOFTWARE", 256, 306);
  g.fillRect(150, 338, 212, 3); g.font = `400 27px ${font}`; g.fillText("PLEASE KNOCK", 256, 384);
  return texture(c, true);
}
export function clockFace(font: string) {
  const [c, g] = canvas(512, 512);
  g.fillStyle = "#e9e3d0"; g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#17140f"; g.textAlign = "center"; g.textBaseline = "middle";
  for (let i = 0; i < 60; i++) { g.save(); g.translate(256, 256); g.rotate((i / 60) * Math.PI * 2); g.fillRect(i % 5 ? -1.5 : -4, -238, i % 5 ? 3 : 8, i % 5 ? 14 : 26); g.restore(); }
  g.font = `700 52px ${font}`;
  for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillText(String(i), 256 + Math.sin(a) * 178, 258 - Math.cos(a) * 178); }
  g.font = `400 20px ${font}`; g.fillText("GUILDFORD", 256, 340);
  return texture(c, true);
}
export function tabLabel(text: string, sub: string, font: string) {
  const [c, g] = canvas(384, 104);
  g.fillStyle = "#efe7d0"; g.fillRect(0, 0, 384, 104); g.fillStyle = "#a3271d"; g.fillRect(0, 0, 384, 12);
  g.fillStyle = "#1a1712"; g.textAlign = "center"; g.textBaseline = "middle";
  let s = 40; do { g.font = `700 ${s}px ${font}`; s -= 2; } while (g.measureText(text).width > 350 && s > 14);
  g.fillText(text, 192, 50); g.font = `400 21px ${font}`; g.fillStyle = "#6b5f49"; g.fillText(sub, 192, 86);
  return texture(c, true);
}
export function nookNote(font: string) {
  const [c, g] = canvas(384, 288);
  g.fillStyle = "#e2d9bf"; g.fillRect(0, 0, 384, 288); g.fillStyle = "#232a4d"; g.font = `50px ${font}`; g.textBaseline = "top";
  ["found it, then.", "torch is in the desk.", "top drawer, right.", "kill the lights first."].forEach((l, i) => g.fillText(l, 22, 24 + i * 60));
  return texture(c, true);
}

/** Invisible ink. White on black, drawn additively where the torch lands. */
export function inks(pen: string) {
  const make = (w: number, h: number, f: (g: CanvasRenderingContext2D) => void) => { const [c, g] = canvas(w, h); g.fillStyle = "#000"; g.fillRect(0, 0, w, h); g.strokeStyle = g.fillStyle = "#fff"; g.lineCap = g.lineJoin = "round"; f(g); return texture(c, true); };
  return {
    table: make(700, 1040, (g) => {
      g.lineWidth = 7; g.font = `96px ${pen}`; g.textBaseline = "middle";
      const at = (i: number): [number, number] => [i % 2 ? 390 : 40, (i < 4 ? 40 : 400) + Math.floor(i / 2) * 130];
      for (let i = 0; i < 10; i++) { const [x, y] = at(i); glyph(g, i, x, y, 92); g.fillText(`= ${i}`, x + 122, y + 50); }
    }),
    door: make(512, 512, (g) => {
      g.lineWidth = 40; const palm = [250, 330];
      g.beginPath(); g.ellipse(palm[0], palm[1], 76, 92, 0, 0, 7); g.fill();
      [[-70, -150], [-26, -190], [26, -188], [72, -146]].forEach(([x, y]) => { g.beginPath(); g.moveTo(palm[0] + x * 0.8, palm[1] - 60); g.lineTo(palm[0] + x, palm[1] + y); g.stroke(); });
    }),
    drawer: make(512, 300, (g) => { g.font = `92px ${pen}`; g.textBaseline = "top"; g.fillText("what year", 90, 40); g.fillText("did it start?", 60, 130); }),
    believe: make(512, 512, (g) => { g.font = `120px ${pen}`; g.textAlign = "center"; g.fillText("(selectively)", 256, 250); }),
    steps: make(256, 1024, (g) => {
      for (let i = 0; i < 6; i++) { const x = i % 2 ? 168 : 88, y = 90 + i * 165; g.beginPath(); g.ellipse(x, y + 34, 21, 40, 0, 0, 7); g.fill(); g.lineWidth = 17; [-24, 0, 24].forEach((d) => { g.beginPath(); g.moveTo(x + d * 0.5, y); g.lineTo(x + d * 1.25, y - 46 + Math.abs(d) * 0.4); g.stroke(); }); }
    }),
    stars: make(1024, 1024, (g) => {
      const s: [number, number, number][] = [[180, 700, 9], [300, 560, 7], [420, 610, 12], [520, 430, 8], [650, 470, 7], [760, 300, 14], [860, 360, 6], [560, 720, 7], [240, 300, 6], [880, 760, 8]];
      s.forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); g.lineWidth = 2.5; g.beginPath(); s.slice(0, 7).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      g.lineWidth = 5; g.beginPath(); g.arc(760, 300, 40, 0, 7); g.stroke(); g.font = `80px ${pen}`; g.fillText("home?", 800, 240);
    }),
  };
}
