import {
  BufferAttribute, BufferGeometry, DoubleSide, Group, IUniform, LinearFilter, Mesh, NoColorSpace, RepeatWrapping, SRGBColorSpace,
  Matrix4, Scene, ShaderMaterial, Sphere, Texture, TextureLoader, Vector3, Vector4,
} from "three";
import { roomFrag, roomVert } from "./shaders";

type MeshInfo = {
  mat: string; kind: "lm" | "vc" | "probe" | "live"; atlas: string; mover: string; nv: number; ni: number; wide: boolean;
  lo: number[]; ex: number[]; ulo: number[]; uex: number[]; p: number; n: number; a: number; b?: number; c?: number; i: number;
};
type MatInfo = { map?: string; color: number[]; rough?: number; metal?: number; emis?: number };
export type Box = [number[], number[]];
export type RoomData = {
  meshes: MeshInfo[]; mats: Record<string, MatInfo>; anchors: Record<string, Box>; ranges: number[]; curve?: number; lights: number[][];
  probes: { x: number[]; y: number[]; z: number[]; v: number[][] };
};
export type Uniforms = Record<string, IUniform>;

const BASE = "/room/";
const NORMALS: Record<string, number> = { block: 0.9, floor: 0.55, ceiling: 0.9, wood: 0.5, metal: 0.45, cork: 1 };

async function fetchBytes(url: string, onBytes: (n: number) => void) {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`${url} ${r.status}`);
  const rd = r.body.getReader(), parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value); n += value.length; onBytes(n);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

export class Room {
  data!: RoomData;
  movers = new Map<string, Group>();
  meshes = new Map<string, Mesh<BufferGeometry, ShaderMaterial>[]>();
  live = new Map<string, Mesh<BufferGeometry, ShaderMaterial>>();
  private tex = new Map<string, Texture>();
  private loader = new TextureLoader();

  constructor(private scene: Scene, readonly shared: Uniforms, private aniso: number) {}

  private texture(name: string, colour: boolean, wrap: boolean) {
    const k = name;
    let t = this.tex.get(k);
    if (t) return t;
    t = this.loader.load(`${BASE}${name}.webp`, undefined, undefined, () => this.failed.push(name));
    t.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
    if (wrap) t.wrapS = t.wrapT = RepeatWrapping;
    t.anisotropy = this.aniso;
    this.tex.set(k, t);
    return t;
  }
  readonly failed: string[] = [];

  async load(progress: (v: number) => void) {
    const mgr = this.loader.manager;
    let bytes = 0, tex = 0;
    const report = () => progress(Math.min(1, (bytes / 2_600_000) * 0.55 + tex * 0.45));
    const [json, packed] = await Promise.all([
      fetch(`${BASE}room.json`).then((r) => { if (!r.ok) throw new Error("room.json"); return r.json() as Promise<RoomData>; }),
      fetchBytes(`${BASE}room.bin`, (n) => { bytes = n; report(); }),
    ]);
    this.data = json;
    let buf: ArrayBuffer = packed.buffer;
    if (packed[0] === 0x1f && packed[1] === 0x8b) {
      buf = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    }
    const done = new Promise<void>((res) => {
      mgr.onProgress = (_u, l, t) => { tex = l / Math.max(t, 30); report(); };
      mgr.onLoad = () => res();
    });
    const atlas = (a: string) => [0, 1, 2, 3].map((g) => {
      const t = this.texture(`${a}_${g}`, false, false);
      t.generateMipmaps = false; t.minFilter = LinearFilter;
      return t;
    });
    const atlases: Record<string, Texture[]> = { shell: atlas("shell"), props: atlas("props") };
    for (const m of json.meshes) this.add(m, buf, atlases);
    await done;
  }

  material(info: MatInfo, defines: Record<string, string>, extra: Uniforms = {}) {
    const u: Uniforms = {
      ...this.shared,
      uLo: { value: new Vector3() }, uEx: { value: new Vector3(1, 1, 1) }, uUlo: { value: [0, 0] }, uUex: { value: [1, 1] },
      uColor: { value: new Vector3(...info.color) }, uRough: { value: info.rough ?? 0.5 }, uMetal: { value: info.metal ?? 0 },
      uEmis: { value: new Vector3().setScalar(info.emis ?? 0) }, uEmisY: { value: -9 }, ...extra,
    };
    return new ShaderMaterial({ vertexShader: roomVert, fragmentShader: roomFrag, uniforms: u, defines, side: DoubleSide });
  }

  private add(m: MeshInfo, buf: ArrayBuffer, atlases: Record<string, Texture[]>) {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Uint16Array(buf, m.p, m.nv * 4), 4, true));
    g.setAttribute("normal", new BufferAttribute(new Int8Array(buf, m.n, m.nv * 4), 4, true));
    g.setAttribute("a", new BufferAttribute(new Uint16Array(buf, m.a, m.nv * 2), 2, true));
    if (m.b !== undefined) g.setAttribute("b", new BufferAttribute(new Uint16Array(buf, m.b, m.nv * 2), 2, true));
    if (m.c !== undefined) g.setAttribute("c", new BufferAttribute(new Uint8Array(buf, m.c, m.nv * 4), 4, true));
    g.setIndex(new BufferAttribute(m.wide ? new Uint32Array(buf, m.i, m.ni) : new Uint16Array(buf, m.i, m.ni), 1));
    const lo = new Vector3(...m.lo), ex = new Vector3(...m.ex);
    g.boundingSphere = new Sphere(lo.clone().addScaledVector(ex, 0.5), ex.length() / 2);

    const img = m.mat.startsWith("img:") ? m.mat.slice(4) : null;
    const info: MatInfo = img ? { map: `i_${img}`, color: [1, 1, 1], rough: img === "mug" ? 0.25 : 0.42 } : this.data.mats[m.mat];
    const d: Record<string, string> = {}, x: Uniforms = {};
    if (m.kind === "lm") {
      d.LIGHTMAP = "1";
      atlases[m.atlas].forEach((t, i) => { x[`tL${i}`] = { value: t }; });
    }
    if (m.kind === "probe") { d.PROBE = "1"; x.uProbe = { value: this.probe(lo.clone().addScaledVector(ex, 0.5)) }; }
    if (info.map) {
      d.MAP = "1";
      x.tMap = { value: this.texture(info.map, true, !!NORMALS[info.map] || info.map === "card") };
      if (NORMALS[info.map]) { d.NMAP = "1"; x.tN = { value: this.texture(`${info.map}_n`, false, true) }; x.uBump = { value: NORMALS[info.map] }; }
    }
    if (m.mat === "cord") { d.CORD = "1"; x.uCord = { value: new Matrix4() }; }
    if (m.mat === "s_screen") { d.SLIDE = "1"; x.tSlide = this.shared.tSlide; x.uProj = this.shared.uProj; }
    const mat = this.material(info, d, x);
    mat.uniforms.uLo.value.copy(lo); mat.uniforms.uEx.value.copy(ex);
    mat.uniforms.uUlo.value = m.ulo; mat.uniforms.uUex.value = m.uex;
    const mesh = new Mesh(g, mat);
    mesh.matrixAutoUpdate = false;
    if (m.mover) {
      let grp = this.movers.get(m.mover);
      if (!grp) { grp = new Group(); this.movers.set(m.mover, grp); this.scene.add(grp); }
      grp.add(mesh);
      if (m.mat.startsWith("s_")) this.live.set(m.mover, mesh);
    } else this.scene.add(mesh);
    const key = m.mover || m.mat;
    this.meshes.set(key, [...(this.meshes.get(key) ?? []), mesh]);
  }

  /** Turn a mover about a point instead of the origin. */
  pivot(name: string, x: number, y: number, z: number) {
    const g = this.movers.get(name)!;
    g.children.forEach((c) => { c.position.set(-x, -y, -z); c.updateMatrix(); });
    g.position.set(x, y, z);
    return g;
  }

  /** Scale stored light by s, whatever curve it is stored on. */
  dim(v: Vector4, s: number) { return v.multiplyScalar(s ** (1 / (this.data.curve ?? 2))); }
  probe(p: Vector3) {
    const { x, y, z, v } = this.data.probes, out = new Vector4();
    const cell = (a: number[], q: number): [number, number] => {
      const dir = a[a.length - 1] > a[0] ? 1 : -1;
      let i = 0;
      while (i < a.length - 2 && (q - a[i + 1]) * dir > 0) i++;
      return [i, Math.min(1, Math.max(0, (q - a[i]) / (a[i + 1] - a[i])))];
    };
    const [i, fx] = cell(x, p.x), [k, fy] = cell(y, p.y), [j, fz] = cell(z, p.z);
    for (let a = 0; a < 8; a++) {
      const dx = a & 1, dy = (a >> 1) & 1, dz = a >> 2;
      const w = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * (dz ? fz : 1 - fz);
      const q = v[(k + dy) * z.length * x.length + (j + dz) * x.length + i + dx];
      out.x += q[0] * w; out.y += q[1] * w; out.z += q[2] * w; out.w += q[3] * w;
    }
    const r = this.data.ranges, e = 1 / (this.data.curve ?? 2);
    return new Vector4((out.x / r[0]) ** e, (out.y / r[1]) ** e, (out.z / r[2]) ** e, (out.w / r[3]) ** e);
  }

  /** A small card lit like everything else, for things made at runtime. */
  card(w: number, h: number, map: Texture | null, at: Vector3, info: Partial<MatInfo> = {}) {
    const g = new BufferGeometry(), x = w / 2, y = h / 2;
    g.setAttribute("position", new BufferAttribute(new Float32Array([-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0]), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
    g.setAttribute("a", new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const mat = this.material({ color: [1, 1, 1], rough: 0.85, ...info }, map ? { PROBE: "1", MAP: "1" } : { PROBE: "1" }, { uProbe: { value: this.probe(at) }, ...(map ? { tMap: { value: map } } : {}) });
    const m = new Mesh(g, mat);
    m.position.copy(at);
    return m;
  }
}
