import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CubeCamera, Euler, Group, HalfFloatType, LinearMipmapLinearFilter, Matrix4, Mesh, NoToneMapping,
  PerspectiveCamera, PlaneGeometry, Points, Quaternion, Raycaster, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLCubeRenderTarget, WebGLRenderer, CylinderGeometry, Float32BufferAttribute, Texture, Frustum,
} from "three";
import { books, boxes, caseById, channels, discoveries, inDrawer, pins, slides } from "../content";
import { store, Action, Panel, Spot } from "../store";
import { Sound } from "./audio";
import { Post } from "./post";
import { Room, Uniforms } from "./room";
import { Carousel, CODE, clockFace, doorSign, inks, nookNote, tabLabel, Television, Terminal } from "./screens";
import { walkPose } from "./walker";
import { beamFrag, beamVert, clockFrag, crtFrag, doorFrag, dustFrag, dustVert, inkFrag, packedVert, panelFrag, uvVert, windowFrag } from "./shaders";

type Hot = { id: string; label: string; scope: string; lo: Vector3; hi: Vector3; off?: () => Vector3 | null; when?: () => boolean; run: (p: Vector3) => void; quiet?: boolean; twin?: boolean };
type Pose = { p: Vector3; q: Quaternion; fov: number };
type Inset = { right?: number; bottom?: number };
type Fly = { o: Mesh; v: Vector3; spin: Vector3; stuck: boolean; dead: boolean; hit?: Vector3 };

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const damp = (a: number, b: number, k: number, dt: number) => mix(a, b, 1 - Math.exp(-k * dt));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const SEAT = V(0, 1.36, 1.0);
const CEIL = 2.62;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

export class Office {
  readonly sound = new Sound();
  readonly tv = new Television();
  readonly term: Terminal;
  readonly slides = new Carousel();
  readonly reduced: boolean;
  /** A file to hand over as soon as there is light to read it by. */
  waiting: string | null = null;

  private r: WebGLRenderer;
  private scene = new Scene();
  private cam = new PerspectiveCamera(50, 1, 0.05, 20);
  private post: Post;
  private room!: Room;
  private hots: Hot[] = [];
  private raf = 0;
  private t = 0;
  private last = 0;
  private dead = false;
  private hidden = false;
  private abort = new AbortController();
  private waits: { at: number; f: () => void }[] = [];

  // looking around
  private yaw = 0; private pitch = -0.03; private yawT = 0; private pitchT = -0.03; private vYaw = 0;
  private ptr = new Vector2(0, 0); private ptrS = new Vector2(0, 0);
  private drag: { x: number; y: number; yaw: number; pitch: number; moved: boolean; id: number; t: number } | null = null;
  private from: Pose = { p: SEAT.clone(), q: new Quaternion(), fov: 50 };
  private pose: Pose | null = null;
  private poseMake: (() => Pose) | null = null;
  private flight = 1; private flightT = 1.25;
  private cur: Pose = { p: SEAT.clone(), q: new Quaternion(), fov: 50 };
  private hot: Hot | null = null; private hotAmt = 0;
  private ray = new Raycaster();

  // light
  private sw = { over: false, lamp: false, proj: false, tv: false };
  private lv = { over: 0, lamp: 0, proj: 0, tv: 0 };
  private flicker = { until: 0, seed: 0 };
  private brown = 1; private beam = 0; private dim = 1;
  private cube!: [WebGLCubeRenderTarget, WebGLCubeRenderTarget]; private cubeCam!: [CubeCamera, CubeCamera]; private cubeI = 0;
  private sig = [9, 9, 9, 9, 9, 9]; private sigAt = -9;
  private u: Uniforms;
  private liveU: Record<string, Uniforms> = {};
  private beams: Mesh<BoxGeometry, ShaderMaterial>[] = [];
  private inkMesh: Mesh[] = [];
  private dust!: Points<BufferGeometry, ShaderMaterial>;

  // moving things
  private open = new Map<string, { v: number; to: number }>();
  private poster = { down: false, v: 0 };
  private slideI = -1; private carA = 0; private carT = 0;
  private cord: Matrix4 | null = null;
  private knobA = 0; private knobT = 0;
  private flies: Fly[] = [];
  private stuck = 0; private seeds = 0; private inkFor = 0; private doorFor = 0; private phoneLine = "idle";
  private torchDir = V(0, 0, -1);
  private fig = { spot: 0, at: 0, seen: 0, moved: false };
  private ghost = { on: false, v: 0, next: 26, seen: 0 };
  private walk = { on: false, t: 0, next: 9, right: true, scale: 1.08, coat: true, land: 0 }; private car = { v: 0, next: 5 };
  private clock = { off: 0, spin: 0, target: 0, base: 0 };
  private ufoSpin = 0.15; private ufoA = 0;
  private finale = 0;
  private dpr: number; private slow = 0; private frames = 0; private crawl = 0;
  private lastSec = -1;

  constructor(private canvas: HTMLCanvasElement, private fonts: { type: string; pen: string; label: string }) {
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.r = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", alpha: false });
    this.r.toneMapping = NoToneMapping;
    this.r.autoClear = false;
    this.r.setClearColor(0x000000, 1);
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.post = new Post(this.r);
    this.term = new Terminal({
      open: (id) => this.later(0.7, () => this.openCase(id)),
      found: (id) => { this.find(id); this.later(2.6, () => this.sound.sting()); },
      act: (w) => { if (w === "lights") this.toggleOver(); else if (w === "tv") this.powerTv(!this.sw.tv); else if (w === "radio") this.sound.setRadio(!this.sound.radio); else this.powerProj(!this.sw.proj); return true; },
      sound: () => this.sound.pcKey(),
      exit: () => this.later(0.8, () => this.back()),
    });
    const v3 = () => ({ value: V(0, 0, 0) });
    this.u = {
      uW: { value: [0, 0, 0, 0].map(() => V(0, 0, 0)) }, uL: { value: [0, 0, 0, 0].map(() => V(0, 0, 0)) }, uRange: { value: [1, 1, 1, 1] }, uCurve: { value: 3 }, uSize: { value: [0.7, 0.05, 0.12, 1.1] },
      uGlowP: { value: [V(0, 0, 0), V(0, 0, 0)] }, uGlowN: { value: [V(0, 0, 1), V(0, 0, 1)] }, uGlowC: { value: [V(0, 0, 0), V(0, 0, 0)] },
      tEnv: { value: null }, uEnv: { value: 0 }, uRoomLo: { value: V(-2.72, -0.02, -2.24) }, uRoomHi: { value: V(2.72, 2.64, 2.12) },
      uTorchP: v3(), uTorchD: v3(), uTorch: { value: 0 }, uHotLo: v3(), uHotHi: v3(), uHot: { value: 0 },
      tSlide: { value: this.slides.tex }, uProj: { value: 0 }, uTime: { value: 0 },
    };
  }

  // ================================================================ boot
  async boot() {
    this.room = new Room(this.scene, this.u, Math.min(8, this.r.capabilities.getMaxAnisotropy()));
    await this.room.load((p) => store.set({ progress: p }));
    if (this.dead) return;
    const d = this.room.data;
    this.u.uRange.value = d.ranges; this.u.uCurve.value = d.curve ?? 2;
    d.lights.forEach((l, i) => (this.u.uL.value[i] as Vector3).set(l[0], l[1], l[2]));
    this.screensUp();
    this.extras();
    this.hotspots();
    this.listen();
    this.resize();
    this.cur = this.seat(); this.from = this.cur;
    this.r.compile(this.scene, this.cam);
    this.sound.load();
    void this.room.sharpen().then(() => { if (!this.dead) this.slides.preload(); });
    store.set({ phase: "dark", progress: 1 });
    this.publish();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private box(name: string) { const b = this.room.data.anchors[name]; return { lo: V(b[0][0], b[0][1], b[0][2]), hi: V(b[1][0], b[1][1], b[1][2]) }; }
  private mid(name: string) { const b = this.box(name); return b.lo.add(b.hi).multiplyScalar(0.5); }

  private liveMat(mover: string, frag: string, u: Uniforms) {
    const m = this.room.live.get(mover);
    if (!m) return;
    const old = m.material.uniforms;
    this.liveU[mover] = u;
    const mat = new ShaderMaterial({ vertexShader: packedVert, fragmentShader: frag, uniforms: { ...u, uLo: old.uLo, uEx: old.uEx, uUlo: old.uUlo, uUex: old.uUex, tEnv: this.u.tEnv, uTime: this.u.uTime }, side: 2 });
    m.material.dispose();
    m.material = mat;
  }
  private screensUp() {
    const val = <T,>(value: T) => ({ value });
    this.liveMat("tvscreen", crtFrag, { tMap: val(this.tv.tex), uOn: val(0), uStatic: val(0), uLines: val(210), uGain: val(2.1), uTint: val(V(1, 1, 1.06)) });
    this.liveMat("pcscreen", crtFrag, { tMap: val(this.term.tex), uOn: val(0), uStatic: val(0), uLines: val(240), uGain: val(1.5), uTint: val(V(0.9, 1, 0.92)) });
    ["panel0", "panel1"].forEach((n) => this.liveMat(n, panelFrag, { uTint: val(V(1, 0.955, 0.86)), uOn: val(0) }));
    this.liveMat("window", windowFrag, { uCar: val(0), uWalk: val(new Vector4()), uLegA: val([new Vector4(), new Vector4()]), uLegB: val([new Vector4(), new Vector4()]), uFlip: val(0), uBeam: val(0), uRain: val(1) });
    this.liveMat("doorglass", doorFrag, { tMap: val(doorSign(this.fonts.label)), uFigure: val(0), uHall: val(0.16), uFx: val(0) });
    this.liveMat("clock", clockFrag, { tMap: val(clockFace(this.fonts.label)), uHands: val(V(0, 0, 0)), uLight: val(V(0, 0, 0)) });
    // where the two screens sit, for the light they throw
    (this.u.uGlowP.value[0] as Vector3).copy(this.mid("tvscreen")); (this.u.uGlowN.value[0] as Vector3).set(-0.497, 0, 0.868);
    (this.u.uGlowP.value[1] as Vector3).copy(this.mid("pcscreen")); (this.u.uGlowN.value[1] as Vector3).set(-0.06, 0, 0.998);
  }

  private extras() {
    const { room, scene, fonts } = this;
    const mk = () => new WebGLCubeRenderTarget(128, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
    this.cube = [mk(), mk()];
    this.cubeCam = this.cube.map((c) => { const q = new CubeCamera(0.05, 12, c); q.position.set(0, 1.2, 0); scene.add(q); return q; }) as [CubeCamera, CubeCamera];
    this.u.tEnv.value = this.cube[1].texture;

    room.pivot("poster", 1.15, 1.7, -2.197);
    room.pivot("tvknob", ...(this.mid("tvknob").toArray() as [number, number, number]));
    const car = this.mid("projector"); room.pivot("carousel", car.x - 0.03, car.y, car.z);
    const f = this.box("figurine"); room.pivot("figurine", (f.lo.x + f.hi.x) / 2, f.lo.y, (f.lo.z + f.hi.z) / 2);
    const uf = this.mid("ufo"); room.pivot("ufo", uf.x, uf.y, uf.z);
    const h = this.mid("phone"); room.pivot("handset", h.x, h.y, h.z);

    const lb = this.box("lamp");
    room.meshes.get("img:lamp")?.forEach((m) => { m.material.uniforms.uEmisY.value = lb.lo.y + (lb.hi.y - lb.lo.y) * 0.66; });
    // folder tabs, printed at runtime from the same list the plain page uses
    for (let i = 0; i < 8; i++) inDrawer(i).forEach((c, k) => {
      const a = room.data.anchors[`folder${i}_${k}`];
      if (!a) return;
      const n = inDrawer(i).length, x = (a[0][0] + a[1][0]) / 2 + (n > 1 ? [-0.115, 0, 0.115, -0.06][k] : 0);
      const at = V(x, a[1][1] - 0.0145, a[1][2] - 0.0005);
      const m = room.card(0.112, 0.0305, tabLabel(c.title, c.no, fonts.type), at);
      m.rotation.x = 0.12; m.position.z += -0.024;
      m.material.uniforms.uProbe.value = room.probe(at.clone().add(V(0, 0.15, 0.4)));
      room.movers.get(`drawer${i}`)!.add(m);
    });
    // the curly cord hangs between the case and wherever the handset is
    room.meshes.get("cord")?.forEach((m) => { this.cord = m.material.uniforms.uCord.value as Matrix4; });
    // behind the poster
    const note = room.card(0.2, 0.15, nookNote(fonts.pen), V(1.15, 1.682, -2.1968));
    note.rotation.z = 0.05; room.dim(note.material.uniforms.uProbe.value as Vector4, 0.38);
    room.movers.get("torch")!.children.forEach((c) => { const u = (c as Mesh<BufferGeometry, ShaderMaterial>).material.uniforms.uProbe; if (u) room.dim(u.value as Vector4, 0.25); });
    scene.add(note);

    // light in the air
    const pl = this.mid("projector"), apex = V(pl.x + 0.2, pl.y - 0.02, pl.z);
    const add = (o: Uniforms, lo: Vector3, hi: Vector3) => {
      const m = new Mesh(new BoxGeometry(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z), new ShaderMaterial({
        vertexShader: beamVert, fragmentShader: beamFrag, side: BackSide, transparent: true, blending: AdditiveBlending, depthWrite: false,
        uniforms: { ...o, uLo: { value: lo }, uHi: { value: hi }, uTime: this.u.uTime },
      }));
      m.position.copy(lo).add(hi).multiplyScalar(0.5); m.renderOrder = 5; m.visible = false;
      scene.add(m); this.beams.push(m);
    };
    const O = V(2.64, 0.98, -0.98), U = V(0, 0, 1.6), W = V(0, 1.2, 0);
    add({ uApex: { value: apex }, uO: { value: O }, uU: { value: U }, uV: { value: W }, uTint: { value: V(1, 0.95, 0.86) }, uAmt: { value: 0 }, uSlide: { value: 1 }, uFrom: { value: 0.02 }, uReach: { value: 1 }, tMap: { value: this.slides.tex } }, V(apex.x, 0.9, -1.0), V(2.64, 2.2, 0.64));
    add({ uApex: { value: V(-2.35, 4.15, -4.1) }, uO: { value: V(-2.42, 1.98, -2.35) }, uU: { value: V(1.24, 0, 0) }, uV: { value: V(0, 0.44, 0) }, uTint: { value: V(0.5, 0.68, 1) }, uAmt: { value: 0 }, uSlide: { value: 0 }, uFrom: { value: 1 }, uReach: { value: 4 }, tMap: { value: this.slides.tex } }, V(-2.66, 0.02, -2.3), V(1.6, 2.6, 1.6));

    const n = 420, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos.set([mix(-2.4, 2.5, Math.random()), mix(0.5, 2.4, Math.random()), mix(-1.9, 0.7, Math.random())], i * 3); seed[i] = Math.random(); }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("seed", new BufferAttribute(seed, 1));
    this.dust = new Points(g, new ShaderMaterial({ vertexShader: dustVert, fragmentShader: dustFrag, transparent: true, blending: AdditiveBlending, depthWrite: false, uniforms: { uTime: this.u.uTime, uPx: { value: 1000 }, uLamp: { value: this.u.uL.value[1] }, uApex: { value: apex }, uO: { value: O }, uU: { value: U }, uV: { value: W }, uLampOn: { value: 0 }, uProj: this.u.uProj } }));
    this.dust.frustumCulled = false; this.dust.renderOrder = 6;
    scene.add(this.dust);

    // invisible ink
    const ink = inks(fonts.pen);
    const put = (t: Texture, w: number, hh: number, p: Vector3, e: Euler, parent?: Group) => {
      const m = new Mesh(new PlaneGeometry(w, hh), new ShaderMaterial({ vertexShader: uvVert, fragmentShader: inkFrag, uniforms: { tMap: { value: t }, uTorchP: this.u.uTorchP, uTorchD: this.u.uTorchD, uTorch: this.u.uTorch, uTime: this.u.uTime }, transparent: true, blending: AdditiveBlending, depthWrite: false }));
      m.position.copy(p); m.rotation.copy(e); m.renderOrder = 4; m.visible = false;
      (parent ?? scene).add(m); this.inkMesh.push(m);
    };
    const P = Math.PI;
    put(ink.table, 0.56, 0.832, V(1.15, 1.7, -2.1985), new Euler());
    put(ink.door, 0.3, 0.3, V(2.655, 0.72, 1.36), new Euler(0, -P / 2, 0.18));
    const d7 = this.box("drawer7");
    put(ink.drawer, 0.3, 0.176, V((d7.lo.x + d7.hi.x) / 2 - 0.05, d7.lo.y + 0.10, d7.hi.z - 0.030), new Euler(0, 0, 0.03), room.movers.get("drawer7"));
    put(ink.believe, 0.36, 0.36, V(2.12, 1.545, -2.18), new Euler(0, 0, -0.05));
    put(ink.steps, 0.42, 1.68, V(1.15, 0.004, 0.62), new Euler(-P / 2, 0, 1.05));
    put(ink.stars, 1.7, 1.7, V(-0.75, CEIL - 0.012, -0.35), new Euler(P / 2, 0, 0));
  }

  // ================================================================ things you can touch
  private hs(id: string, label: string, scope: string, box: string | { lo: Vector3; hi: Vector3 }, run: (p: Vector3) => void, o: Partial<Hot> = {}) {
    const b = typeof box === "string" ? this.box(box) : box;
    this.hots.push({ id, label, scope, lo: b.lo.addScalar(-0.004), hi: b.hi.addScalar(0.004), run, ...o });
  }
  private hotspots() {
    const drawers = ["Unexplained", "Games", "Tools", "Things that talk", "Day jobs", "Clients", "Research", "Locked drawer"];
    const R = "room";
    this.hs("lamp", "Desk lamp", R, "lamp", () => this.toggleLamp());
    for (let i = 0; i < 8; i++) {
      const off = () => V(0, 0, (this.open.get(`drawer${i}`)?.v ?? 0) * 0.4);
      this.hs(`drawer${i}`, i < 7 ? `${drawers[i]} files` : drawers[7], R, `drawer${i}`, () => (this.focus === `drawer${i}` ? this.back() : i === 7 && !this.isOpen7() ? this.lookLock() : this.openDrawer(i)), { off });
      inDrawer(i).forEach((c, k) => { if (this.room.data.anchors[`folder${i}_${k}`]) this.hs(`case-${c.id}`, c.title, `drawer${i}`, `folder${i}_${k}`, () => this.showCase(c.id), { off }); });
    }
    const f7 = this.box("folder7_0");
    this.hs("letter", "Something with your name on it", "drawer7", f7, () => this.panel({ type: "letter" }), { off: () => V(0, 0, 0.4) });
    this.hs("radio", "Radio", R, "radio", () => { this.sound.setRadio(!this.sound.radio); store.toast(this.sound.radio ? "It only gets one station." : "Quiet again."); });
    this.hs("board", "Corkboard", R, "board", () => this.goBoard());
    Object.entries(pins).forEach(([k, p]) => { if (this.room.data.anchors[`pin_${k}`]) this.hs(`pin-${k}`, p.title, "board", `pin_${k}`, () => this.goPin(k)); });
    this.hs("poster", "Poster", R, { lo: V(0.86, 1.25, -2.2), hi: V(1.45, 2.15, -2.17) }, () => this.togglePoster(), { off: () => (this.poster.down ? V(0.03, -1.22, 0.05) : null) });
    this.hs("nook", "Hole in the wall", R, { lo: V(0.98, 1.56, -2.2), hi: V(1.32, 1.8, -2.17) }, () => this.goNook(), { when: () => this.poster.down });
    this.hs("believe", "Poster", R, "believe", () => this.look("believe", () => this.fit(this.mid("believe"), V(-0.1, 0, 1), 0.5, 0.72, { bottom: 0.16 }), { type: "caption", title: "Believe", text: "Broadly, yes. Case by case." }));
    this.hs("clock", "Clock", R, "clock", () => this.touchClock());
    this.hs("window", "Window", R, "window", () => { this.startWalk(); store.toast("Ankles. It's always ankles."); });
    this.hs("ufo", "Model saucer", R, "ufo", () => { this.ufoSpin = 9; this.sound.sweep(1.4); store.toast("It's on a string. I checked."); });
    this.hs("typewriter", "Typewriter", R, "typewriter", () => this.goTypewriter());
    this.hs("mug", "Mug", R, "mug", () => store.toast(["Cold.", "Still cold.", "That's Tuesday's."][this.count("mug") % 3]));
    this.hs("seeds", "Sunflower seeds", R, "seeds", () => this.eat());
    this.hs("pencils", "Tin of pencils", R, "pencils", () => this.goCeiling());
    this.hs("ceiling", "Ceiling", "ceiling", { lo: V(-2.4, CEIL - 0.02, -1.95), hi: V(2.4, CEIL + 0.02, 0.6) }, (p) => this.throwPencil(p), { quiet: true });
    this.hs("pc", "Computer", R, "pc", () => this.goPc());
    this.hs("memo", "Memo", R, "memo", () => this.look("memo", () => this.fit(this.mid("memo"), V(0, 1, 0.5), 0.26, 0.31, {}), null));
    this.hs("legal", "Loose ends", R, "legal", () => this.look("legal", () => this.fit(this.mid("legal"), V(0, 1, 0.5), 0.26, 0.31, {}), null));
    this.hs("file", "Research file", R, { lo: V(-0.68, 0.752, -1.5), hi: V(-0.41, 0.775, -1.15) }, () => { this.look("file", () => this.fit(V(-0.545, 0.77, -1.33), V(0, 1, 0.55), 0.4, 0.42, this.sheet()), null); this.showCase("isc"); });
    this.hs("phone", "Telephone", R, "phone", () => this.goPhone());
    KEYS.forEach((k, i) => this.hs(`key-${k}`, k, "phone", `key${i}`, () => this.dial(k), { quiet: true }));
    this.hs("rolodex", "Rolodex", R, "rolodex", () => this.look("rolodex", () => this.fit(this.mid("rolodex"), V(-0.2, 0.9, 1), 0.34, 0.3, this.sheet(0.42)), { type: "contact" }));
    this.hs("deskdrawer", "Desk drawer", R, "deskdrawer", () => (this.focus === "deskdrawer" ? this.back() : this.openDesk()), { off: () => V(0, 0, (this.open.get("deskdrawer")?.v ?? 0) * 0.4) });
    this.hs("torch", "Torch", "deskdrawer", "torch", () => this.takeTorch(), { off: () => V(0, 0, 0.4), when: () => !store.get().hasTorch });
    this.hs("tv", "Television", R, "tv", () => this.goTv());
    this.hs("tvknob", "Channel dial", "tv", "tvknob", () => this.nextChannel());
    this.hs("tvglass", "Channel dial", "tv", "tvscreen", () => this.nextChannel(), { quiet: true });
    this.hs("projector", "Slide projector", R, "projector", () => { if (!this.sw.proj) { this.powerProj(true); this.later(0.8, () => this.goScreen()); } else this.powerProj(false); });
    this.hs("screen", "Projector screen", R, "screen", () => (this.focus === "screen" ? this.nextSlide() : (this.powerProj(true), this.goScreen())));
    this.hs("photos", "Photographs", R, "photos", () => this.look("photos", () => this.fit(V(-2.69, 1.585, -1.09), V(1, 0, 0.1), 0.62, 0.5, { bottom: 0.18 }), { type: "caption", title: "The wall of maybe", text: "One farm, one pyramid, one moon. Two of these came out of my own games. I've stopped telling people which." }));
    this.hs("books", "Bookshelf", R, "books", () => this.goBooks());
    this.hs("node", "Do not open", R, { lo: V(-2.7, 1.6, 0.88), hi: V(-2.4, 1.82, 1.16) }, () => { this.sound.rumble(0.5, 0.2); this.later(1.2, () => this.sound.rumble(0, 0.6)); store.toast("node_modules. It shifted when you touched it."); });
    this.hs("figurine", "Figurine", R, "figurine", () => this.touchFigurine(), { off: () => { const p = this.figPos(), b = this.box("figurine"); return p.sub(V((b.lo.x + b.hi.x) / 2, b.lo.y, (b.lo.z + b.hi.z) / 2)); } });
    this.hs("switch", "Light switch", R, "switch", () => this.toggleOver());
    this.hs("door", "Door", R, "door", () => this.tryDoor());
    this.hs("urn", "Coffee urn", R, "urn", () => store.toast("Installed 2003. Never cleaned. Load bearing."));
    this.evidence();
    this.hs("calendar", "Calendar", R, { lo: V(-2.7, 1.57, -0.33), hi: V(-2.67, 1.87, -0.07) }, () => this.look("calendar", () => this.fit(V(-2.696, 1.72, -0.2), V(1, 0, 0), 0.34, 0.36, { bottom: 0.16 }), { type: "caption", title: "December", text: "I crossed out the 13th. I don't remember why, and nothing in my diary helps." }));
    this.hs("area", "Poster", R, { lo: V(1.07, 1.24, 2.06), hi: V(1.63, 2.08, 2.1) }, () => this.look("area", () => this.fit(V(1.35, 1.66, 2.09), V(0, 0, -1), 0.62, 0.92, { bottom: 0.16 }), { type: "caption", title: "Area 51", text: "Souvenir. The gift shop is very normal and I was only in it for six hours." }));
    this.hs("bin", "Bin", R, { lo: V(-1.39, 0, -1.65), hi: V(-1.09, 0.3, -1.35) }, () => { this.sound.paper(); store.toast(["First drafts.", "More first drafts.", "The second draft is in here too."][this.count("bin") % 3]); });
    this.hs("valve", "Red valve", R, { lo: V(2.54, 1.36, -2.08), hi: V(2.66, 1.48, -1.98) }, () => { this.sound.handle(); store.toast("It turns. Nothing happens in here, so something must happen somewhere else."); });
    this.hs("spares", "Box of slides", R, { lo: V(-2.37, 0.23, -0.35), hi: V(-2.07, 0.35, -0.01) }, () => store.toast("Spare slides. All blank when I hold them up to the light."));
    this.hs("vcr", "Video recorder", R, "vcr", () => store.toast("12:00. 12:00. 12:00."));
  }
  /** Every cardboard box in the room. Same places as room.py puts them, and the labels go round in the same order. */
  private evidence() {
    const at: { which: number; c: Vector3; n: Vector3 }[] = [], back = V(0, 0, -1);
    let k = 0;
    [0.12, 0.7, 1.28].forEach((y, i) => { for (let j = 0; j < 5; j++) if (!(i === 1 && j === 3) && !(i === 2 && j === 1)) at.push({ which: k++ % 3, c: V(-1.51 + j * 0.43, y + 0.148, 1.86), n: back }); });
    at.push({ which: 1, c: V(2.3, 0.135, 0.42), n: V(-1, 0, 0) }, { which: 2, c: V(2.32, 0.407, 0.4), n: V(-1, 0, 0) }, { which: 0, c: V(-2.44, this.box("cabinet0").hi.y + 0.115, -1.9), n: V(0, 0, 1) });
    // the tidiest one to walk up to comes first, so that's where the index and the keyboard go
    at.sort((a, b) => Math.abs(a.c.y - 1.43) - Math.abs(b.c.y - 1.43));
    const seen = new Set<number>();
    at.forEach(({ which, c, n }, i) => {
      const b = boxes[which], twin = seen.has(which), half = V(0.19, 0.135, 0.19);
      seen.add(which);
      this.hs(twin ? `box-${b.id}-${i}` : `box-${b.id}`, `Evidence: ${b.label[0].toLowerCase()}${b.label.slice(1)}`, "room", { lo: c.clone().sub(half), hi: c.clone().add(half) }, () => {
        this.sound.paper();
        this.look(`box-${i}`, () => this.fit(c.clone().addScaledVector(n, 0.18), n.clone().add(V(0, 0.18, 0)), 0.5, 0.42, this.sheet()), { type: "box", id: b.id });
      }, { twin });
    });
  }
  openBox(id: string) { this.use(`box-${id}`); }
  private counts = new Map<string, number>();
  private count(k: string) { const n = this.counts.get(k) ?? 0; this.counts.set(k, n + 1); return n; }

  private get focus() { return store.get().focus; }
  private active() {
    const f = this.focus;
    return this.hots.filter((h) => (h.scope === "room" ? !this.finale : h.scope === f) && (!h.when || h.when()) && !(h.id === "letter" && !this.isOpen7()));
  }
  private publish() {
    const f = this.focus;
    const list: Spot[] = this.active().filter((h) => !h.twin && (f ? h.scope === f : h.scope === "room")).map((h) => ({ id: h.id, label: h.label }));
    store.set({ spots: list });
  }
  private pick(nx: number, ny: number): { h: Hot; p: Vector3 } | null {
    this.ray.setFromCamera(new Vector2(nx, ny), this.cam);
    const { origin: o, direction: d } = this.ray.ray, f = this.focus;
    let best: { h: Hot; p: Vector3 } | null = null, bt = 1e9;
    for (const h of this.active()) {
      const off = h.off?.() ?? null;
      let t0 = 0, t1 = 1e9;
      for (const a of ["x", "y", "z"] as const) {
        const lo = h.lo[a] + (off ? off[a] : 0), hi = h.hi[a] + (off ? off[a] : 0), i = 1 / d[a];
        const p = (lo - o[a]) * i, q = (hi - o[a]) * i;
        t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
      }
      if (t1 < t0) continue;
      const vol = (h.hi.x - h.lo.x) * (h.hi.y - h.lo.y) * (h.hi.z - h.lo.z);
      // boxes overlap where things stand close together, so the one aimed at nearer its middle wins
      const c = h.lo.clone().add(h.hi).multiplyScalar(0.5); if (off) c.add(off);
      const miss = Math.min(1, this.ray.ray.distanceToPoint(c) / (h.hi.distanceTo(h.lo) * 0.5));
      const t = t0 + Math.min(vol, 0.4) * 0.25 + miss * 0.3 - (h.scope === f && f ? 0.35 : 0);
      if (t < bt) { bt = t; best = { h, p: o.clone().addScaledVector(d, t0) }; }
    }
    return best;
  }
  /** Used by the nav, the keyboard list and links between files. */
  use(id: string) { const h = this.hots.find((x) => x.id === id); if (h) h.run(h.lo.clone().add(h.hi).multiplyScalar(0.5)); }
  point(id: string | null) {
    const h = id ? this.hots.find((x) => x.id === id) ?? null : null;
    this.setHot(h);
    if (h && !this.focus) {
      const c = h.lo.clone().add(h.hi).multiplyScalar(0.5).sub(SEAT);
      this.yawT = this.near(Math.atan2(-c.x, -c.z)); this.pitchT = clamp(Math.atan2(c.y, Math.hypot(c.x, c.z)), -0.6, 0.5);
    }
  }
  private near(y: number) { while (y - this.yawT > Math.PI) y -= Math.PI * 2; while (y - this.yawT < -Math.PI) y += Math.PI * 2; return y; }
  private setHot(h: Hot | null) {
    if (h === this.hot) return;
    this.hot = h;
    store.set({ hover: h && !h.quiet ? h.label : null });
    this.canvas.style.cursor = h ? "pointer" : this.focus ? "default" : "grab";
  }

  // ================================================================ camera
  private seat(): Pose {
    const a = this.cam.aspect, fov = a > 1.2 ? 51 : clamp(51 + (1.2 - a) * 34, 51, 74);
    return { p: this.roll(this.yaw), q: new Quaternion().setFromEuler(new Euler(this.pitch, this.yaw, 0, "YXZ")), fov };
  }
  /** The chair rolls as you turn, so nothing ends up against your nose. */
  private roll(yaw: number) { return V(Math.sin(yaw) * 0.62, SEAT.y, SEAT.z - (1 - Math.cos(yaw)) * 0.42); }
  private sheet(w = 0.5): Inset { return this.cam.aspect > 1.15 ? { right: w } : { bottom: 0.55 }; }
  private fit(c: Vector3, n: Vector3, w: number, h: number, ins: Inset, pad = 1.12): Pose {
    const a = this.cam.aspect, fov = a > 1 ? 42 : 56, t = Math.tan((fov * Math.PI) / 360);
    const fx = 1 - (ins.right ?? 0), fy = 1 - (ins.bottom ?? 0);
    const d = Math.max(h / (2 * t * fy), w / (2 * t * a * fx)) * pad;
    n = n.clone().normalize();
    const q = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(n, V(0, 0, 0), Math.abs(n.y) > 0.98 ? V(0, 0, -1) : V(0, 1, 0)));
    const p = c.clone().addScaledVector(n, d)
      .add(V(1, 0, 0).applyQuaternion(q).multiplyScalar(d * t * a * (ins.right ?? 0)))
      .add(V(0, 1, 0).applyQuaternion(q).multiplyScalar(-d * t * (ins.bottom ?? 0)));
    p.set(clamp(p.x, -2.5, 2.55), clamp(p.y, 0.25, 2.5), clamp(p.z, -2.0, 1.95));
    return { p, q, fov };
  }
  private look(id: string, make: () => Pose, panel: Panel) {
    if (this.focus !== id) this.tidy(id);
    this.poseMake = make;
    this.pose = make();
    this.fly();
    store.set({ focus: id, panel: null });
    if (store.get().toast?.startsWith("Drag")) store.set({ toast: null });
    this.setHot(null);
    this.publish();
    if (panel) this.later(this.reduced ? 0.15 : 0.55, () => { if (this.focus === id) store.set({ panel }); });
  }
  private fly(t = 1.25) { this.from = { p: this.cur.p.clone(), q: this.cur.q.clone(), fov: this.cur.fov }; this.flight = 0; this.flightT = this.reduced ? 0.01 : t; }
  private panel(p: Panel) { store.set({ panel: p }); }
  /** Close whatever the last place left open. */
  private tidy(next: string | null) {
    for (const [k, o] of this.open) if (o.to && k !== next) { o.to = 0; this.sound.drawer(false); }
    if (this.focus === "phone" && next !== "phone") { this.sound.putDown(); this.phoneLine = "idle"; store.set({ dialled: "" }); }
  }
  back() {
    const s = store.get();
    if (s.busy) return;
    if (s.panel?.type === "notebook" || (s.panel?.type === "case" && s.focus?.startsWith("drawer"))) { this.sound.paper(); this.panel(null); return; }
    if (s.focus?.startsWith("pin-")) { this.goBoard(); return; }
    if (!s.focus) { this.panel(null); return; }
    this.tidy(null);
    this.pose = this.poseMake = null;
    this.fly(1.05);
    store.set({ focus: null, panel: null });
    this.publish();
  }

  // ================================================================ places
  private isOpen7() { return store.get().found.includes("drawer"); }
  private openDrawer(i: number) {
    const k = `drawer${i}`, b = this.box(k);
    const c = V((b.lo.x + b.hi.x) / 2, b.hi.y - 0.02, b.hi.z + 0.16);
    const o = this.open.get(k) ?? { v: 0, to: 0 };
    if (!o.to) this.sound.drawer(true);
    o.to = 1; this.open.set(k, o);
    this.look(k, () => this.fit(c, V(0.28, 1.0, 0.92), 0.52, 0.46, ["case", "letter"].includes(store.get().panel?.type ?? "") ? this.sheet() : {}), null);
    o.to = 1;
  }
  private showCase(id: string) {
    this.sound.paper();
    const f = this.focus;
    this.panel({ type: "case", id });
    if (f?.startsWith("drawer") && this.poseMake) { this.pose = this.poseMake(); this.fly(0.9); }
  }
  openCase(id: string) {
    const c = caseById(id);
    if (!c) return;
    if (this.focus === `drawer${c.drawer}`) { this.showCase(id); return; }
    this.openDrawer(c.drawer);
    this.later(this.reduced ? 0.1 : 0.95, () => { if (this.focus === `drawer${c.drawer}`) this.showCase(id); });
  }
  private lookLock() {
    this.sound.locked();
    this.look("lock", () => this.fit(V(-1.8, 0.2, -1.49), V(0.15, 0.5, 1), 0.34, 0.24, this.cam.aspect > 1.15 ? { right: 0.3 } : { bottom: 0.42 }), { type: "lock" });
  }
  tryCode(code: string) {
    if (code !== CODE) { this.sound.locked(); return false; }
    this.sound.unlock();
    this.runFinale();
    return true;
  }
  goBoard() { this.look("board", () => this.fit(V(-0.17, 1.71, -2.18), V(0, 0, 1), 1.72, 1.08, {}, 1.04), null); }
  private goPin(k: string) {
    const p = pins[k], b = this.box(`pin_${k}`), c = b.lo.clone().add(b.hi).multiplyScalar(0.5), w = Math.max(b.hi.x - b.lo.x, 0.2) * 1.5, h = Math.max(b.hi.y - b.lo.y, 0.16) * 1.35;
    this.sound.paper();
    const actions: Action[] = p.caseId ? [{ label: "Open the file", run: () => this.openCase(p.caseId!) }] : [];
    if (k === "stickycall") actions.push({ label: "Go to the phone", run: () => this.goPhone() });
    if (k === "stickytv") actions.push({ label: "Go to the television", run: () => this.goTv() });
    if (this.focus?.startsWith("pin-") || this.focus === "board") this.poseMake = null;
    this.look(`pin-${k}`, () => this.fit(c, V(0.06, 0.02, 1), w, h, { bottom: this.cam.aspect > 1 ? 0.2 : 0.36 }), { type: "caption", title: p.title, text: p.text, actions });
  }
  private togglePoster() {
    const p = this.poster;
    p.down = !p.down;
    if (p.down) {
      this.sound.fall();
      this.later(0.9, () => { this.find("poster"); if (this.poster.down && !store.get().busy) this.goNook(); });
    } else { this.sound.paper(); store.toast("Back up. It never stays up."); if (this.focus === "nook") this.back(); }
    this.publish();
  }
  private goNook() {
    const tor = store.get().hasTorch;
    this.look("nook", () => this.fit(V(1.15, 1.7, -2.2), V(-0.02, 0, 1), 0.62, 0.9, { bottom: 0.14 }), { type: "caption", title: "Somebody took a block out", text: tor ? "The wall around it looks freshly wiped. Try the torch." : "There's a note inside.", actions: tor ? [] : [{ label: "Check the desk drawer", run: () => this.openDesk() }] });
  }
  private openDesk() {
    const b = this.box("deskdrawer"), o = this.open.get("deskdrawer") ?? { v: 0, to: 0 };
    if (!o.to) this.sound.drawer(true);
    o.to = 1; this.open.set("deskdrawer", o);
    this.look("deskdrawer", () => this.fit(V((b.lo.x + b.hi.x) / 2, b.hi.y - 0.06, b.hi.z + 0.17), V(0, 1, 0.62), 0.52, 0.42, {}), null);
    o.to = 1;
  }
  private takeTorch() {
    this.sound.click();
    store.set({ hasTorch: true });
    this.find("torch");
    this.later(0.5, () => { this.back(); this.setTorch(true); store.toast("Ultraviolet. Move it over the walls.", 4200); });
  }
  setTorch(v: boolean) {
    if (!store.get().hasTorch) return;
    this.sound.lamp();
    store.set({ torch: v });
    if (v && (this.sw.over || this.sw.lamp)) { this.sw.over = false; this.sw.lamp = false; this.sound.overhead(false); this.sound.breaker(); }
    if (!v && !this.sw.over) { this.sw.lamp = true; this.later(0.5, () => { if (!store.get().torch) this.toggleOver(true); }); }
    this.inkMesh.forEach((m) => { m.visible = v; });
    if (!v) this.publish();
  }
  private touchClock() {
    if (this.clock.spin) return;
    this.look("clock", () => this.fit(this.mid("clock"), V(0, 0, 1), 0.42, 0.42, {}, 1.2), null);
    this.later(0.9, () => { this.clock.spin = 1; this.clock.base = this.clockSecs(); this.sound.sweep(2.4); });
    this.later(3.2, () => { this.glitch(0.9); this.sound.sting(); this.find("clock"); store.toast("10:13. It does that."); });
    this.later(6.4, () => { this.clock.spin = 0; if (this.focus === "clock") this.back(); });
  }
  goTypewriter() { this.look("typewriter", () => this.fit(this.mid("typewriter").add(V(0, 0.05, 0)), V(0.10, 0.80, 1), 0.46, 0.36, this.cam.aspect > 1.15 ? { right: 0.42 } : { bottom: 0.6 }), { type: "typewriter" }); }
  private goPc() {
    this.look("pc", () => this.fit(this.mid("pcscreen"), V(-0.06, 0.05, 1), 0.36, 0.3, matchMedia("(pointer: coarse)").matches ? { bottom: 0.45 } : {}), null);
    if (!this.count("pc")) this.sound.beep(740, 0.1);
  }
  goPhone() {
    this.look("phone", () => this.fit(this.mid("phone").add(V(0, -0.03, 0.02)), V(-0.25, 1, 0.85), 0.3, 0.27, this.cam.aspect > 1.15 ? { right: 0.3 } : { bottom: 0.3 }), { type: "phone" });
    this.phoneLine = "tone";
    this.sound.lift();
    this.later(1.0, () => { if (this.focus === "phone" && this.phoneLine === "tone") this.sound.dialTone(); });
  }
  dial(k: string) {
    if (this.phoneLine === "busy") return;
    if (this.phoneLine === "tone") { this.sound.hangup(); this.phoneLine = "dialling"; }
    this.sound.dtmf(k);
    const m = this.room.movers.get(`key${KEYS.indexOf(k)}`);
    if (m) { m.position.y = -0.0035; this.later(0.12, () => { m.position.y = 0; }); }
    const d = (store.get().dialled + k).slice(-13);
    store.set({ dialled: d });
    const done = (line: string, text: string, t: number) => { this.phoneLine = "busy"; this.later(t, () => { if (this.focus !== "phone") return; store.set({ dialled: "" }); this.phoneLine = "tone"; this.sound.dialTone(); }); if (text) this.later(0.6, () => store.toast(text, 4200)); return line; };
    if (d.replace(/\D/g, "").endsWith("02079460113")) {
      this.phoneLine = "busy";
      this.sound.ringBack(0.9); this.sound.ringBack(3.9);
      this.later(6.6, () => { if (this.focus !== "phone") return; this.sound.answer(); this.glitch(0.5); });
      this.later(9.4, () => { if (this.focus !== "phone") return; this.find("call"); this.term.print("", "* INCOMING, LINE 1", "* you rang.", "* we are fond of the number 2003.", "* look at the drawer. look at the door.", ""); this.sound.beep(980, 0.2); });
      this.later(14, () => { if (this.focus !== "phone") return; this.sound.hangup(); store.set({ dialled: "" }); store.toast("Something printed on the computer.", 4600); this.back(); });
    } else if (d.endsWith("999") && d.length === 3) done("", "They've asked you not to ring about the light again.", 3.4);
    else if (d === "123") done("", `At the third stroke it will be ${new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/London" })}, roughly.`, 3.4);
    else if (d.length === 11 && !d.startsWith("0207946")) { this.phoneLine = "busy"; this.later(0.4, () => this.sound.unobtainable()); this.later(0.6, () => store.toast("The number you have dialled is above ground.")); this.later(3.2, () => { store.set({ dialled: "" }); this.sound.hangup(); this.phoneLine = "tone"; if (this.focus === "phone") this.sound.dialTone(); }); }
  }
  goTv() {
    if (!this.sw.tv) this.powerTv(true);
    this.look("tv", () => this.fit(this.mid("tvscreen").add(V(0.03, 0, 0)), V(-0.497, 0.04, 0.868), 0.68, 0.5, { bottom: this.cam.aspect > 1 ? 0.14 : 0.3 }), this.tvPanel());
  }
  private tvPanel(): Panel {
    const c = channels[this.tv.index], a: Action[] = [{ label: "Next channel", run: () => this.nextChannel() }];
    if (c.caseId) a.push({ label: "Open the file", run: () => this.openCase(c.caseId!) });
    a.push({ label: "Turn it off", run: () => { this.powerTv(false); this.back(); } });
    return { type: "caption", title: c.name ? `Channel ${c.no}: ${c.name[0]}${c.name.slice(1).toLowerCase()}` : `Channel ${c.no}`, text: c.text, actions: a, key: `tv${c.no}` };
  }
  nextChannel() {
    if (!this.sw.tv) this.powerTv(true);
    this.sound.channel();
    const was = channels[this.tv.index].no;
    this.tv.tune(this.tv.index + 1, this.t);
    // the dial has a number every thirty degrees, so turn to the one that is showing
    this.knobT -= (((channels[this.tv.index].no - was + 12) % 12) * Math.PI) / 6;
    if (this.focus === "tv") this.panel(this.tvPanel());
    const odd = channels[this.tv.index].no === 13;
    this.sound.hiss(odd ? 0.03 : 0.0035);
    if (odd) { this.sound.sting(); this.later(1.6, () => { if (channels[this.tv.index].no === 13) this.find("ch13"); }); }
  }
  private powerTv(v: boolean) { this.sw.tv = v; this.tv.power(v, this.t); this.sound.tvOn(v); this.sound.hiss(v ? 0.0035 : 0); }
  private goScreen() {
    this.look("screen", () => this.fit(V(2.65, 1.56, -0.18), V(-1, 0, 0.02), 1.72, 1.3, { bottom: this.cam.aspect > 1 ? 0.12 : 0.24 }), this.slidePanel());
    if (this.slideI < 0) this.later(1.1, () => { if (this.sw.proj && this.slideI < 0) this.nextSlide(); });
  }
  goSlides() { this.powerProj(true); this.goScreen(); }
  private slidePanel(): Panel {
    const s = slides[this.slideI], a: Action[] = [{ label: this.slideI === 7 ? "Next slide?" : "Next slide", run: () => this.nextSlide() }];
    if (s?.caseId) a.push({ label: "Open the file", run: () => this.openCase(s.caseId!) });
    a.push({ label: "Turn it off", run: () => { this.powerProj(false); this.back(); } });
    return s ? { type: "caption", title: s.title || "Slide 9", text: s.text, actions: a, key: `s${this.slideI}` } : { type: "caption", title: "Slides", text: "Eight of them, loaded this morning.", actions: a, key: "s" };
  }
  nextSlide() {
    const n = (this.slideI + 1) % slides.length;
    this.slideI = n;
    this.sound.slide(); this.carT -= (Math.PI * 2) / 40;
    this.slides.black();
    this.later(0.3, () => {
      if (this.slideI !== n) return;
      this.slides.show(n);
      if (n === 8) { this.sound.sting(); this.glitch(0.35); this.find("ninth"); }
    });
    if (this.focus === "screen") this.panel(this.slidePanel());
  }
  private powerProj(v: boolean) {
    if (this.sw.proj === v) return;
    this.sw.proj = v;
    this.sound.projector(v);
    if (v) { if (this.slideI < 0) this.slides.blank(); if (this.sw.over) { this.sw.over = false; this.sound.overhead(false); } }
    else if (!this.sw.over && !store.get().torch) this.later(0.4, () => { if (!this.sw.proj && !store.get().torch) this.toggleOver(true); });
  }
  private goBooks() {
    const [t, q] = books[this.count("books") % books.length];
    this.look("books", () => this.fit(V(-2.5, 1.12, 1.36), V(1, 0.05, 0), 1.0, 1.25, { bottom: 0.16 }), { type: "caption", title: t, text: q, actions: [{ label: "Another one", run: () => { const [a, b] = books[this.count("books") % books.length]; this.sound.paper(); const p = store.get().panel; if (p?.type === "caption") this.panel({ ...p, title: a, text: b, key: a }); } }] });
  }
  goIndex() { this.look("index", () => this.fit(V(-2.18, 0.74, -1.53), V(0.35, 0.18, 1), 1.0, 1.4, this.sheet()), { type: "index" }); this.sound.paper(); }
  goContact() { this.use("rolodex"); }
  goResearch() { this.use("file"); }
  goSeat(yaw: number, pitch = -0.03) { this.yawT = this.near(yaw); this.pitchT = pitch; if (this.focus) this.back(); }
  notebook() { this.sound.paper(); this.panel(store.get().panel?.type === "notebook" ? null : { type: "notebook" }); }

  // ================================================================ small mischief
  private eat() {
    this.sound.crunch();
    this.seeds++;
    if (this.seeds === 7) this.find("seeds");
    else store.toast(["Salted.", "One more won't hurt.", "You could stop.", "You won't stop.", "Shells go in the ashtray.", "Six."][Math.min(this.seeds - 1, 5)]);
  }
  private goCeiling() {
    this.look("ceiling", () => { const p = V(-0.05, 1.1, 0.35), q = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(p, V(-0.02, 2.5, -1.15), V(0, 1, 0))); return { p, q, fov: this.cam.aspect > 1 ? 58 : 72 }; }, { type: "caption", title: "Ceiling tiles", text: "Soft ones. Aim anywhere.", actions: [{ label: "Throw a pencil", run: () => this.throwPencil(V(mix(-0.8, 0.8, Math.random()), CEIL, mix(-1.6, -0.5, Math.random()))) }] });
  }
  private throwPencil(to: Vector3) {
    this.sound.throwPencil();
    const g = new CylinderGeometry(0.0042, 0.0042, 0.17, 6), n = g.attributes.position.count;
    g.setAttribute("a", new BufferAttribute(new Float32Array(n * 2), 2));
    const at = V(0.14, 1.0, -0.1);
    const o = new Mesh(g, this.room.material({ color: [0.72, 0.42, 0.035], rough: 0.45 }, { PROBE: "1" }, { uProbe: { value: this.room.probe(V(0, 2.2, -0.9)) } }));
    const tip = new Mesh(new CylinderGeometry(0.0006, 0.0042, 0.02, 6).setAttribute("a", new BufferAttribute(new Float32Array(200), 2)), this.room.material({ color: [0.55, 0.4, 0.25], rough: 0.8 }, { PROBE: "1" }, { uProbe: { value: this.room.probe(V(0, 2.2, -0.9)) } }));
    tip.position.y = 0.095; o.add(tip);
    o.position.copy(at);
    const T = 0.42;
    to.y = CEIL - 0.06;
    const v = to.clone().sub(at).divideScalar(T); v.y += 0.5 * 9.8 * T;
    this.scene.add(o);
    this.flies.push({ o, v, spin: V(0, 0, 0), stuck: false, dead: false, hit: to });
    if (this.flies.length > 40) { const f = this.flies.shift()!; this.scene.remove(f.o); }
  }
  private figSpots = [V(-2.53, 0.833, 1.02), V(1.85, 1.082, -1.72), V(-0.53, 0.762, -1.90), V(-1.32, 1.982, -2.30), V(2.2, 0.55, 0.42), V(-2.02, 0.873, -0.42)];
  private figDim = [0.42, 0.56, 0.36, 0.25, 0.49, 0.49];
  private figPos() { return this.figSpots[this.fig.spot].clone(); }
  private touchFigurine() {
    if (this.fig.moved && this.fig.spot !== 0) { this.find("figurine"); this.sound.sting(); store.toast("It was on the shelf a minute ago."); this.fig.at = this.t; }
    else store.toast("Plastic. Probably. Leave it where it is.");
    this.fig.seen = this.t;
  }
  private tryDoor() {
    this.sound.handle();
    this.look("door", () => this.fit(V(2.68, 1.3, 1.36), V(-1, 0, -0.12), 1.0, 1.65, { bottom: 0.14 }), { type: "caption", title: "The door", text: "Locked from the outside. The glass is worth watching, though." });
    if (!this.ghost.on) this.ghost.next = Math.min(this.ghost.next, this.t + 5);
  }
  private toggleLamp() { this.sw.lamp = !this.sw.lamp; this.sound.lamp(); }
  private toggleOver(v = !this.sw.over) { this.sw.over = v; this.sound.breaker(); if (v) { this.flicker.until = this.t + (this.reduced ? 0 : 1.3); this.flicker.seed = Math.random() * 99; for (const q of [0.15, 0.4, 0.8]) this.later(q, () => this.sound.flick()); } this.later(v ? 1.0 : 0, () => this.sound.overhead(this.sw.over)); }
  private glitch(d: number) { if (!this.reduced) { this.flicker.until = this.t + d; this.flicker.seed = Math.random() * 99; } this.sound.flick(); this.later(0.12, () => this.sound.flick()); this.later(d * 0.7, () => this.sound.flick()); }
  private find(id: string) {
    if (!store.find(id)) return;
    const d = discoveries.find((x) => x.id === id);
    this.sound.found();
    const n = store.get().found.length;
    store.toast(`${d?.title}. Noted. ${n} of ${discoveries.length}.`, 4200);
  }
  found(id: string) { this.find(id); }

  /** First click. Browsers need it before they'll play sound, so it doubles as the lamp switch. */
  wake() {
    if (store.get().phase !== "dark") return;
    this.sound.on = store.get().sound;
    this.sound.start();
    this.sw.lamp = true; this.sound.lamp();
    store.set({ phase: "room" });
    this.later(0.9, () => this.toggleOver(true));
    this.later(2.6, () => { this.lv.tv = 0; this.powerTv(true); });
    const touch = matchMedia("(pointer: coarse)").matches;
    const file = this.waiting;
    if (file) this.later(this.reduced ? 0.4 : 2, () => { if (!this.focus && !store.get().panel) this.openCase(file); });
    this.later(3.6, () => { if (!this.focus) store.toast(touch ? "Drag to look around. Tap anything." : "Drag to look around. Click anything.", 5200); });
    this.fig.at = this.t + 14; this.ghost.next = this.t + 38;
    this.publish();
  }

  // ================================================================ the ending
  private runFinale() {
    store.set({ busy: true, panel: null });
    this.finale = this.t;
    const s = this.sound, calm = this.reduced;
    this.later(0.7, () => { this.pose = this.seatLook(-0.05, 0.1); this.poseMake = null; this.fly(1.6); store.set({ focus: "finale" }); });
    this.later(1.6, () => { if (!this.sw.tv) this.powerTv(true); this.tv.override = "static"; s.hiss(0.06); this.glitch(2.2); s.rumble(0.35, 1.5); if (s.radio) s.setRadio(false); });
    this.later(2.4, () => this.term.print("", "* THEY SAW THE LOCK OPEN", "* do not look at the window", ""));
    this.later(3.6, () => { this.sw.over = false; s.overhead(false); s.breaker(); this.pose = this.seatLook(0.62, 0.16); this.fly(2.4); });
    this.later(4.2, () => { this.beam = 0.001; s.sweep(6.5); s.rumble(1.1, 2.2); this.sw.lamp = false; });
    this.later(5.4, () => this.dropPencils());
    this.later(8.2, () => { this.pose = this.seatLook(0.35, 0.05); this.fly(2.0); });
    this.later(10.4, () => { s.slam(); s.duck(0, 0.01); s.rumble(0, 0.05); s.hiss(0); this.post.white.value = calm ? 0 : 1; this.beam = 0; this.dim = 0; this.sw.over = this.sw.lamp = this.sw.proj = false; this.sw.tv = false; this.tv.power(false, this.t); this.tv.override = null; this.term.on = false; });
    this.later(10.75, () => { this.post.white.value = 0; });
    // nine minutes go missing in here
    this.later(13.4, () => {
      this.clock.off += 9 * 60; this.dim = 1; this.term.on = true; this.term.clear(); this.term.print("BASEMENT/OS 4.1", "Clock error: 9 minutes unaccounted for.", "");
      s.duck(1, 1.5); s.pcStart(); this.later(5.2, () => s.beep(700, 0.1)); this.sw.lamp = true; s.lamp();
      this.open.set("drawer7", { v: 1, to: 1 });
      this.finale = 0;
      store.find("drawer");
      store.set({ busy: false, focus: null });
      this.openDrawer(7);
    });
    this.later(14.8, () => this.toggleOver(true));
    this.later(16.0, () => { store.toast("The clock moved nine minutes. You didn't.", 4600); s.found(); });
    this.later(17.2, () => { if (this.focus === "drawer7") { s.paper(); this.panel({ type: "letter" }); this.pose = this.poseMake?.() ?? this.pose; this.fly(0.9); } });
  }
  private seatLook(yaw: number, pitch: number): Pose { const s = this.seat(); return { ...s, q: new Quaternion().setFromEuler(new Euler(pitch, yaw, 0, "YXZ")) }; }
  private dropPencils() { this.flies.filter((f) => f.stuck).forEach((f, i) => this.later(i * 0.09, () => { f.stuck = false; f.hit = undefined; f.v.set(0, 0, 0); f.spin.set(Math.random() * 9, 0, Math.random() * 9); })); if (this.poster.down === false) { this.later(0.8, () => { this.poster.down = true; this.sound.fall(); }); } }

  // ================================================================ input
  private listen() {
    const c = this.canvas, o = { signal: this.abort.signal };
    const ndc = (e: PointerEvent) => { const b = c.getBoundingClientRect(); return new Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); };
    c.addEventListener("pointerdown", (e) => {
      if (store.get().phase === "dark") { this.wake(); return; }
      this.ptr.copy(ndc(e));
      this.drag = { x: e.clientX, y: e.clientY, yaw: this.yawT, pitch: this.pitchT, moved: false, id: e.pointerId, t: performance.now() };
      this.vYaw = 0;
    }, o);
    addEventListener("pointermove", (e) => {
      if (e.target === c || this.drag) this.ptr.copy(ndc(e));
      const d = this.drag;
      if (d && e.pointerId === d.id) {
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) > (e.pointerType === "touch" ? 10 : 5)) { d.moved = true; if (!this.focus) c.setPointerCapture?.(e.pointerId); }
        if (d.moved && !this.focus) {
          const k = ((this.cur.fov * Math.PI) / 180 / c.clientHeight) * 1.25, y = d.yaw + dx * k;
          this.vYaw = y - this.yawT; this.yawT = y; this.pitchT = clamp(d.pitch + dy * k, -0.75, 0.72);
          c.style.cursor = "grabbing";
        }
      } else if (e.pointerType !== "touch" && e.target === c && store.get().phase === "room") this.setHot(this.pick(this.ptr.x, this.ptr.y)?.h ?? null);
    }, o);
    addEventListener("pointerup", (e) => {
      const d = this.drag;
      if (!d || e.pointerId !== d.id) return;
      this.drag = null;
      c.style.cursor = this.focus ? "default" : "grab";
      if (d.moved) { if (!this.focus && !this.reduced) this.yawT += clamp(this.vYaw * 7, -0.5, 0.5); return; }
      if (store.get().busy || store.get().phase !== "room") return;
      const h = this.pick(this.ptr.x, this.ptr.y);
      if (h) h.h.run(h.p); else if (this.focus) this.back(); else if (store.get().panel) this.panel(null);
    }, o);
    addEventListener("pointercancel", () => { this.drag = null; }, o);
    c.addEventListener("pointerleave", () => this.setHot(null), o);
    addEventListener("keydown", (e) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") { if (store.get().phase === "room") { e.preventDefault(); this.back(); } return; }
      if (/^(INPUT|TEXTAREA)$/.test(el.tagName)) return;
      const btn = !!el.closest?.("button,a");
      if (store.get().phase === "dark") { if (e.key === "Enter" || e.key === " ") { if (!btn) { e.preventDefault(); this.wake(); } } return; }
      if (this.focus === "pc") { if (e.key.length === 1 || ["Enter", "Backspace", "ArrowUp", "ArrowDown"].includes(e.key)) { if (btn && (e.key === "Enter" || e.key === " ")) return; e.preventDefault(); this.term.key(e); } return; }
      if (this.focus === "phone" && KEYS.includes(e.key)) { e.preventDefault(); this.dial(e.key); return; }
      if (store.get().panel) return;
      if (!this.focus) {
        const s = 0.22;
        if (e.key === "ArrowLeft") this.yawT += s; else if (e.key === "ArrowRight") this.yawT -= s; else if (e.key === "ArrowUp") this.pitchT = clamp(this.pitchT + s * 0.6, -0.75, 0.72); else if (e.key === "ArrowDown") this.pitchT = clamp(this.pitchT - s * 0.6, -0.75, 0.72);
        else if (e.key.toLowerCase() === "f") this.setTorch(!store.get().torch); else return;
        e.preventDefault();
      } else if (e.key === " " || e.key === "ArrowRight") {
        if (btn) return;
        if (this.focus === "tv") this.nextChannel(); else if (this.focus === "screen") this.nextSlide(); else return;
        e.preventDefault();
      }
    }, o);
    addEventListener("resize", () => this.resize(), o);
    document.addEventListener("visibilitychange", () => { this.hidden = document.hidden; this.sound.pause(this.hidden); if (!this.hidden && !this.dead) { this.last = performance.now(); cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.frame); } }, o);
    c.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(this.raf); store.set({ phase: "failed" }); }, o);
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false);
    this.post.size(Math.floor(w * this.dpr), Math.floor(h * this.dpr));
    this.cam.aspect = w / h;
    this.dust.material.uniforms.uPx.value = h * this.dpr * 1.1;
    if (this.poseMake) this.pose = this.poseMake();
  }
  private later(s: number, f: () => void) { this.waits.push({ at: this.t + s, f }); }

  // ================================================================ frame
  private frame = (now: number) => {
    if (this.dead || this.hidden) return;
    this.raf = requestAnimationFrame(this.frame);
    const raw = (now - this.last) / 1000, dt = Math.min(raw, 0.05);
    this.last = now; this.t += dt; this.frames++;
    // half a second a frame before the lamp is even on: this machine can't draw the room, so read it instead
    this.crawl = raw > 0.5 ? this.crawl + 1 : 0;
    if (this.crawl > 5 && store.get().phase === "dark" && !location.search.includes("office")) { cancelAnimationFrame(this.raf); store.set({ phase: "failed" }); return; }
    // drop resolution once if the machine is struggling
    this.slow = damp(this.slow, raw, 1.2, dt);
    if (this.frames > 150 && this.slow > 0.026 && this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.35); this.frames = 0; this.slow = 0.016; this.resize(); }
    const due = this.waits.filter((w) => w.at <= this.t);
    if (due.length) { this.waits = this.waits.filter((w) => w.at > this.t); due.forEach((w) => w.f()); }
    this.step(dt);
    this.lights(dt);
    this.camera(dt);
    this.reflections();
    this.post.render(this.scene, this.cam, this.t);
  };

  private camera(dt: number) {
    const k = this.reduced ? 40 : 9;
    this.yaw = damp(this.yaw, this.yawT, k, dt); this.pitch = damp(this.pitch, this.pitchT, k, dt);
    this.ptrS.lerp(this.ptr, 1 - Math.exp(-3.5 * dt));
    this.flight = Math.min(1, this.flight + dt / this.flightT);
    const to = this.pose ?? this.seat(), e = ease(this.flight);
    this.cur.p.lerpVectors(this.from.p, to.p, e); this.cur.q.slerpQuaternions(this.from.q, to.q, e); this.cur.fov = mix(this.from.fov, to.fov, e);
    const c = this.cam, par = this.reduced ? 0 : 1;
    c.position.copy(this.cur.p); c.quaternion.copy(this.cur.q);
    const s = this.pose ? 0.35 : 1, breathe = Math.sin(this.t * 0.9) * 0.004;
    const sx = V(1, 0, 0).applyQuaternion(c.quaternion);
    c.position.addScaledVector(sx, this.ptrS.x * 0.055 * s * par); c.position.y += (this.ptrS.y * 0.035 * s + breathe * s) * par;
    c.quaternion.multiply(new Quaternion().setFromEuler(new Euler(this.ptrS.y * 0.028 * s * par, -this.ptrS.x * 0.045 * s * par, 0)));
    if (this.beam > 0.02 && !this.reduced) { const q = this.beam * 0.004; c.position.x += (Math.random() - 0.5) * q; c.position.y += (Math.random() - 0.5) * q; }
    if (Math.abs(c.fov - this.cur.fov) > 0.01 || this.frames < 3) c.fov = this.cur.fov;
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    { const f = c.getWorldDirection(V(0, 0, 0)); this.sound.listen(c.position.x, c.position.y, c.position.z, f.x, f.y, f.z); }
    // torch in your right hand
    this.ray.setFromCamera(this.ptrS, c);
    this.torchDir.lerp(this.ray.ray.direction, 1 - Math.exp(-14 * dt)).normalize();
    this.u.uTorchP.value.copy(c.position).addScaledVector(sx, 0.16).add(V(0, -0.14, 0));
    const aim = c.position.clone().addScaledVector(this.torchDir, 2.6).sub(this.u.uTorchP.value).normalize();
    this.u.uTorchD.value.copy(aim);
  }

  private lights(dt: number) {
    const { sw, lv, t } = this, f = (a: number, b: number, up: number, dn: number) => damp(a, b, b > a ? up : dn, dt);
    lv.lamp = f(lv.lamp, sw.lamp ? 1 : 0, 26, 12); lv.over = f(lv.over, sw.over ? 1 : 0, 40, 14); lv.proj = f(lv.proj, sw.proj ? 1 : 0, 5, 9); lv.tv = f(lv.tv, sw.tv ? 1 : 0, 2.6, 7);
    let fl = 1;
    if (t < this.flicker.until) { const n = Math.sin((t + this.flicker.seed) * 47) * Math.sin((t + this.flicker.seed) * 31 + 2); fl = n > 0.1 ? 1 : n > -0.25 ? 0.35 : 0.06; }
    const bad = Math.sin(t * 0.7) > 0.93 && Math.sin(t * 53) > 0.2 && !this.reduced ? 0.45 : 1;
    this.brown = damp(this.brown, this.beam > 0 ? 0.25 : 1, 1.5, dt);
    const over = lv.over * fl * this.brown * this.dim, lamp = lv.lamp * (fl < 1 ? 0.55 + 0.45 * fl : 1) * this.brown * this.dim;
    if (this.beam > 0) this.beam = Math.min(1, this.beam + dt / 5.6);
    const bm = this.beam ? Math.pow(this.beam, 2.2) : 0;
    this.car.v = this.car.v ? (this.car.v > 1.05 ? 0 : this.car.v + dt * 0.22) : t > this.car.next ? (this.sound.car(true), 0.001) : 0;
    if (this.car.v > 1.03) this.car.next = t + 9 + Math.random() * 16;
    if (this.walk.on) this.stepWalk(dt); else if (t > this.walk.next) this.startWalk();
    const lights = Math.exp(-Math.pow((this.car.v - 0.5) * 4.2, 2)) * (this.car.v ? 1 : 0);
    const W = this.u.uW.value as Vector3[];
    W[0].set(1, 0.955, 0.86).multiplyScalar(0.46 * over * (0.94 + 0.06 * bad));
    W[1].set(1, 0.66, 0.34).multiplyScalar(1.5 * lamp);
    W[2].set(0.45, 0.62, 1).multiplyScalar((0.42 + 0.02 * Math.sin(t * 1.3)) * (this.dim * 0.7 + 0.3)).add(V(1, 0.93, 0.8).multiplyScalar(lights * 0.9)).add(V(0.86, 0.94, 1).multiplyScalar(bm * 26));
    const a = this.slides.avg;
    W[3].set(a[0], a[1], a[2]).multiplyScalar(1.5 * lv.proj * this.dim);
    this.u.uProj.value = lv.proj * 0.95 * this.dim;
    (this.u.uGlowC.value[0] as Vector3).set(...this.tv.avg).multiplyScalar(0.62 * lv.tv);
    const pc = this.term.on ? 1 : 0;
    (this.u.uGlowC.value[1] as Vector3).set(0.16, 0.62, 0.3).multiplyScalar(0.028 * pc);
    const L = this.liveU;
    L.tvscreen.uOn.value = lv.tv; L.tvscreen.uStatic.value = this.tv.static;
    L.pcscreen.uOn.value = damp(L.pcscreen.uOn.value as number, pc, 4, dt); L.pcscreen.uStatic.value = this.finale && this.t - this.finale > 2 ? 0.25 : 0;
    L.panel0.uOn.value = over * 2.6; L.panel1.uOn.value = over * 1.9 * bad;
    L.window.uCar.value = this.car.v; L.window.uBeam.value = bm * 3;
    L.doorglass.uHall.value = 0.11 * (this.dim * 0.8 + 0.2);
    L.clock.uLight.value.set(0.004, 0.005, 0.008).addScaledVector(W[0], 0.30).addScaledVector(W[1], 0.05).addScaledVector(W[3], 0.06).add(V(...this.tv.avg).multiplyScalar(0.05 * lv.tv));
    // little lights: the disk one chatters while the computer thinks, the recorder has never been set
    const glow = (k: string, v: number) => this.room.meshes.get(k)?.forEach((m) => (m.material.uniforms.uEmis.value as Vector3).setScalar(v));
    glow("led_green", 0.35 + 1.1 * pc); glow("led_amber", pc * (Math.sin(t * 31) * Math.sin(t * 7.3) + Math.sin(t * 1.9) > 0.75 ? 1.9 : 0.12)); glow("led_red", 1.1);
    glow("vfd", t % 1 < 0.56 ? 1.5 : 0.04);
    this.room.live.get("lens")?.material.uniforms.uEmis.value.set(30, 28, 24).multiplyScalar(lv.proj * 4);
    this.room.meshes.get("img:lamp")?.forEach((m) => m.material.uniforms.uEmis.value.set(0.15, 0.26, 0.10).multiplyScalar(lamp));
    this.beams[0].visible = lv.proj > 0.01; this.beams[0].material.uniforms.uAmt.value = lv.proj * (this.focus === "screen" ? 0.018 : 0.06) * this.dim;
    const shaft = 0.10 + lights * 0.10 + bm * 5;
    this.beams[1].material.uniforms.uAmt.value = shaft * (over > 0.5 ? 0.35 : 1); this.beams[1].visible = true;
    (this.beams[1].material.uniforms.uTint.value as Vector3).set(mix(0.5, 0.9, bm), mix(0.68, 0.96, bm), 1);
    this.dust.material.uniforms.uLampOn.value = lamp;
    const tor = store.get().torch ? 1 : 0;
    this.u.uTorch.value = damp(this.u.uTorch.value as number, tor * (over > 0.3 ? 0.4 : 1), 12, dt);
    // eyes adjust
    const level = 0.5 * over + 0.22 * lamp + 0.12 * lv.proj + bm;
    const want = store.get().phase === "dark" ? 3.2 : clamp(3.7 - level * 2.0, 1.0, 3.7);
    this.post.exposure.value = damp(this.post.exposure.value, want, 1.6, dt);
    this.post.fade.value = damp(this.post.fade.value, 1, 1.4, dt);
    this.post.shake.value = damp(this.post.shake.value, this.finale && this.beam > 0.3 && !this.reduced ? 1 : 0, 3, dt);
  }

  private reflections() {
    const W = this.u.uW.value as Vector3[], s = [W[0].y, W[1].y, W[2].y, W[3].y, this.lv.tv, this.poster.v];
    const change = Math.max(...s.map((v, i) => Math.abs(v - this.sig[i]) / (0.08 + this.sig[i])));
    if (change < 0.12 || this.t - this.sigAt < 0.22) return;
    this.sig = s; this.sigAt = this.t;
    const i = this.cubeI, cc = this.cubeCam[i], env = this.u.uEnv.value, dust = this.dust.visible, vis = this.beams.map((b) => b.visible);
    this.u.uEnv.value = 0; this.dust.visible = false; this.beams.forEach((b) => { b.visible = false; });
    const hot = this.u.uHot.value; this.u.uHot.value = 0;
    this.r.autoClear = true; cc.update(this.r, this.scene); this.r.autoClear = false;
    this.u.uHot.value = hot; this.u.uEnv.value = env || 0.85; this.dust.visible = dust; this.beams.forEach((b, k) => { b.visible = vis[k]; });
    this.u.tEnv.value = this.cube[i].texture;
    this.cubeI = 1 - i;
  }

  private clockSecs() { const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(new Date()); const g = (k: string) => Number(p.find((x) => x.type === k)?.value ?? 0); return g("hour") * 3600 + g("minute") * 60 + g("second"); }
  private clockNow = 0;

  private step(dt: number) {
    const { t, room } = this;
    this.u.uTime.value = t;
    this.tv.update(t); this.term.update(t);
    for (const [k, o] of this.open) {
      o.v = this.reduced ? o.to : damp(o.v, o.to, 7.5, dt);
      room.movers.get(k)!.position.z = o.v * 0.4;
    }
    const tor = room.movers.get("torch")!; tor.visible = !store.get().hasTorch; tor.position.z = (this.open.get("deskdrawer")?.v ?? 0) * 0.4;
    // hover glow
    this.hotAmt = damp(this.hotAmt, this.hot && !this.hot.quiet ? 1 : 0, 14, dt);
    if (this.hot) { const o = this.hot.off?.() ?? null; this.u.uHotLo.value.copy(this.hot.lo).addScalar(-0.004); this.u.uHotHi.value.copy(this.hot.hi).addScalar(0.004); if (o) { this.u.uHotLo.value.add(o); this.u.uHotHi.value.add(o); } }
    this.u.uHot.value = this.hotAmt;
    // poster
    const p = this.poster; p.v = p.down ? Math.min(1, p.v + dt / 0.62) : damp(p.v, 0, 6, dt);
    const g = room.movers.get("poster")!, q = p.v * p.v, land = p.v >= 1 ? 1 : 0;
    g.position.set(1.15 + 0.03 * p.v, 1.7 - 1.24 * q, -2.197 + 0.09 * p.v); g.rotation.set(land ? -0.07 : -0.07 * p.v, 0, Math.sin(p.v * Math.PI) * 0.22 - 0.03 * p.v);
    // projector and television knobs
    this.carA = damp(this.carA, this.carT, 12, dt); room.movers.get("carousel")!.rotation.y = this.carA;
    this.knobA = damp(this.knobA, this.knobT, 16, dt);
    room.movers.get("tvknob")!.quaternion.setFromAxisAngle(V(-0.497, 0, 0.868), this.knobA);
    // telephone
    const h = room.movers.get("handset")!, lift = this.focus === "phone" ? 1 : 0;
    h.position.y = damp(h.position.y, this.mid("phone").y + lift * 0.16, 6, dt); h.position.x = damp(h.position.x, this.mid("phone").x - lift * 0.12, 6, dt); h.rotation.z = damp(h.rotation.z, lift * 0.5, 6, dt);
    if (this.cord) { const m = this.mid("phone"); h.updateMatrix(); this.cord.copy(h.matrix).multiply(new Matrix4().makeTranslation(-m.x, -m.y, -m.z)); }
    // saucer
    this.ufoSpin = damp(this.ufoSpin, 0.15 + this.beam * 14, 0.7, dt); this.ufoA += this.ufoSpin * dt;
    const uf = room.movers.get("ufo")!; uf.rotation.set(Math.sin(t * 0.8) * 0.03, this.ufoA, Math.cos(t * 0.63) * 0.035);
    // clock
    const secs = this.clockSecs();
    if (secs !== this.lastSec) { this.lastSec = secs; if (this.focus === "clock" || (!this.focus && !this.sound.radio)) this.sound.tick(); }
    let show = secs + this.clock.off;
    if (this.clock.spin) { this.clock.spin += dt; const e = ease(clamp((this.clock.spin - 1) / 2.3, 0, 1)); show = mix(this.clock.base + this.clock.off, 10 * 3600 + 13 * 60 + 43200 * 2, e); this.clockNow = show; }
    else this.clockNow = Math.abs(this.clockNow - show) > 3 ? damp(this.clockNow, show, 5, dt) : show;
    const c = this.clockNow, P2 = Math.PI * 2;
    this.liveU.clock.uHands.value.set((c / 43200) * P2, (c / 3600) * P2, (Math.floor(c) / 60) * P2);
    // pencils in flight
    for (const f of this.flies) {
      if (f.stuck || f.dead) continue;
      f.v.y -= 9.8 * dt; f.o.position.addScaledVector(f.v, dt);
      if (f.hit) {
        f.o.quaternion.setFromUnitVectors(V(0, 1, 0), f.v.clone().normalize());
        if (f.v.y < 0.9 || f.o.position.y >= CEIL - 0.07) {
          f.o.position.y = CEIL - 0.078; f.o.position.x = f.hit.x; f.o.position.z = f.hit.z;
          const hole = f.hit.x > -1.5 && f.hit.x < -0.9 && f.hit.z < -0.9 && f.hit.z > -1.5;
          if (hole) { f.dead = true; f.o.visible = false; store.toast("It went through the gap. It didn't come down."); }
          else if (Math.random() < 0.8) { f.stuck = true; f.o.rotation.set((Math.random() - 0.5) * 0.7, 0, (Math.random() - 0.5) * 0.7); this.sound.thunk(); this.stuck++; if (this.stuck === 5) this.find("pencils"); }
          else { this.sound.thunk(); f.hit = undefined; f.v.set((Math.random() - 0.5) * 0.6, -0.3, 0.2); f.spin.set(5, 0, 7); }
        }
      } else {
        f.o.rotation.x += f.spin.x * dt; f.o.rotation.z += f.spin.z * dt;
        const floor = Math.abs(f.o.position.x) < 0.95 && f.o.position.z < -1.2 && f.o.position.z > -2 ? 0.768 : 0.008;
        if (f.o.position.y < floor) { f.o.position.y = floor; f.dead = true; f.o.rotation.set(Math.PI / 2, 0, Math.random() * 3); this.sound.clatter(); }
      }
    }
    this.haunt(dt);
  }

  /** Somebody goes by outside. Not the same somebody every time. */
  private startWalk() {
    if (this.walk.on) return;
    Object.assign(this.walk, { on: true, t: Math.random() * 0.5, right: Math.random() < 0.5, scale: 1.0 + Math.random() * 0.16, coat: Math.random() < 0.6, land: -1 });
  }
  private stepWalk(dt: number) {
    const w = this.walk, U = this.liveU.window, S = w.scale, kerb = 0.235;
    w.t += dt * (this.reduced ? 0.6 : 1);
    const p = walkPose(w.t), start = -0.75, X = (x: number) => start + x * S, Y = (y: number) => kerb + y * S;
    if (X(p.x) > 3.65) { w.on = false; w.next = this.t + 16 + Math.random() * 24; (U.uWalk.value as Vector4).set(0, 1, 0, 0); return; }
    p.legs.forEach((l, i) => {
      (U.uLegA.value as Vector4[])[i].set(X(l.hip[0]), Y(l.hip[1]), X(l.knee[0]), Y(l.knee[1]));
      (U.uLegB.value as Vector4[])[i].set(X(l.ankle[0]), Y(l.ankle[1]), l.pitch, l.toe);
    });
    (U.uWalk.value as Vector4).set(X(p.x), S, w.coat ? 1 : 0, 1);
    U.uFlip.value = w.right ? 0 : 1;
    if (p.land !== w.land) {
      const x = X(p.x) + 0.3, across = (w.right ? x : 2.82 - x) / 2.82;
      if (w.land >= 0) this.sound.step(-2.42 + across * 1.24, across > -0.1 && across < 1.1 ? 1 : 0.55);
      w.land = p.land;
    }
  }

  private haunt(dt: number) {
    const s = store.get(), { t } = this;
    if (s.phase !== "room") return;
    const fr = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse));
    // it only moves when you can't see where it was or where it's going
    const m = this.room.movers.get("figurine")!, here = this.figPos();
    const sees = (p: Vector3) => fr.containsPoint(p) || fr.containsPoint(p.clone().add(V(0, 0.26, 0)));
    if (!this.finale && t > this.fig.at && !sees(here)) {
      const next = 1 + Math.floor(Math.random() * (this.figSpots.length - 1));
      if (next !== this.fig.spot && !sees(this.figSpots[next])) { this.fig.spot = next; this.fig.moved = true; this.fig.at = t + 22 + Math.random() * 20; }
      else this.fig.at = t + 1.5;
    }
    const fp = this.figPos();
    if (m.position.distanceToSquared(fp) > 1e-6 || this.frames % 20 === 0) {
      m.position.copy(fp);
      if (!sees(fp) || this.fig.spot) m.rotation.y = Math.atan2(-(this.cam.position.x - fp.x), -(this.cam.position.z - fp.z));
      m.children.forEach((c) => { const u = (c as Mesh<BufferGeometry, ShaderMaterial>).material.uniforms; if (u.uProbe) this.room.dim((u.uProbe.value as Vector4).copy(this.room.probe(fp.clone().add(V(0, 0.15, 0)))), this.figDim[this.fig.spot]); });
    }
    // somebody in the corridor
    const door = V(2.68, 1.55, 1.36), on = fr.containsPoint(door), gh = this.ghost, U = this.liveU.doorglass;
    if (!gh.on && t > gh.next && !this.finale) {
      if (!on || this.focus === "door") { gh.on = true; gh.seen = 0; if (!on && Math.random() < 0.7) this.sound.knock(); } else gh.next = t + 3;
    }
    if (gh.on && on) {
      const d = door.clone().sub(this.cam.position).normalize().dot(this.cam.getWorldDirection(V(0, 0, 0)));
      if (d > 0.86) gh.seen += dt;
      if (gh.seen > 1.9) { gh.on = false; gh.next = t + 45 + Math.random() * 50; this.find("door"); this.sound.sting(); }
    }
    gh.v = damp(gh.v, gh.on ? 1 : 0, gh.on ? 1.1 : 3.2, dt);
    U.uFigure.value = gh.v; U.uFx.value = gh.on ? Math.sin(t * 0.4) * 0.012 : damp(U.uFx.value as number, 0.5, 1.8, dt);
    // reading the wall
    if (s.torch && this.poster.down) {
      const to = V(1.15, 1.62, -2.2).sub(this.u.uTorchP.value).normalize();
      this.inkFor = to.dot(this.u.uTorchD.value) > 0.975 ? this.inkFor + dt : 0;
      if (this.inkFor > 0.9) this.find("ink");
    }
  }

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.abort.abort();
    this.sound.stop();
    this.room?.dispose();
    this.post.dispose();
    this.cube?.forEach((c) => c.dispose());
    this.scene.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); (m.material as ShaderMaterial | undefined)?.dispose?.(); });
    this.r.dispose();
  }
  /** For tests and screenshots. */
  debug() { return { t: this.t, calls: this.r.info.render.calls, tris: this.r.info.render.triangles, dpr: this.dpr, frame: this.slow, failed: this.room?.failed }; }
}
