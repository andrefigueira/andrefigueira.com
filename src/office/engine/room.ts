import {
  BufferAttribute, BufferGeometry, DoubleSide, Group, IUniform, LinearFilter, Mesh, NoColorSpace, RepeatWrapping, SRGBColorSpace,
  Matrix4, Scene, ShaderMaterial, Sphere, Texture, Vector3, Vector4,
} from "three";
import { asset, gunzip, picture, Unpack } from "./assets";
import { roomFrag, roomVert } from "./shaders";

type MeshInfo = {
  mat: string; kind: "lm" | "vc" | "probe" | "live"; atlas: string; mover: string; nv: number; ni: number;
  lo: number[]; ex: number[]; ulo: number[]; uex: number[]; b?: 1; c?: 1;
};
type MatInfo = { map?: string; color: number[]; rough?: number; metal?: number; emis?: number };
export type Box = [number[], number[]];
export type RoomData = {
  meshes: MeshInfo[]; mats: Record<string, MatInfo>; anchors: Record<string, Box>; ranges: number[]; curve?: number; lights: number[][];
  probes: { x: number[]; y: number[]; z: number[]; v: number[][] };
  /** Where each small texture sits in small.bin: start, length. */
  small: Record<string, [number, number]>;
};
export type Uniforms = Record<string, IUniform>;

const NORMALS: Record<string, number> = { block: 0.9, floor: 0.55, ceiling: 0.9, wood: 0.5, metal: 0.45, cork: 1 };
// what gets its full detail first: the light, then whatever is biggest from the chair
const FIRST = ["shell_", "props_", "block", "wood", "papers", "cork", "poster_alone", "i_typewriter", "i_lamp", "ceiling", "floor"];
const rank = (n: string) => { const i = FIRST.findIndex((f) => n.startsWith(f)); return i < 0 ? FIRST.length : i; };

export class Room {
  data!: RoomData;
  movers = new Map<string, Group>();
  meshes = new Map<string, Mesh<BufferGeometry, ShaderMaterial>[]>();
  live = new Map<string, Mesh<BufferGeometry, ShaderMaterial>>();
  private tex = new Map<string, Texture>();
  private gone = false;

  constructor(private scene: Scene, readonly shared: Uniforms, private aniso: number) {}

  private texture(name: string, colour: boolean, wrap: boolean) {
    const k = name;
    let t = this.tex.get(k);
    if (t) return t;
    t = new Texture();
    t.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
    if (wrap) t.wrapS = t.wrapT = RepeatWrapping;
    t.anisotropy = this.aniso;
    this.tex.set(k, t);
    return t;
  }
  readonly failed: string[] = [];

  /** Everything needed to turn the lamp on: the shapes, and a small copy of every texture. */
  async load(progress: (v: number) => void) {
    const parts = [[0, 1_860_000], [0, 340_000]];
    const report = (i: number) => (got: number, of: number) => { parts[i] = [got, of]; progress((parts[0][0] + parts[1][0]) / (parts[0][1] + parts[1][1])); };
    const [json, shapes, small] = await Promise.all([asset("room.json"), asset("room.bin", report(0)).then(gunzip), asset("small.bin", report(1))]);
    const d = (this.data = JSON.parse(new TextDecoder().decode(json)) as RoomData);
    const atlas = (a: string) => [0, 1, 2, 3].map((g) => {
      const t = this.texture(`${a}_${g}`, false, false);
      t.generateMipmaps = false; t.minFilter = LinearFilter;
      return t;
    });
    const atlases: Record<string, Texture[]> = { shell: atlas("shell"), props: atlas("props") }, from = new Unpack(shapes);
    for (const m of d.meshes) this.add(m, from, atlases);
    if (from.left) throw new Error("room.bin and room.json don't match");
    await Promise.all([...this.tex].map(async ([name, t]) => {
      const at = d.small[name];
      if (!at) throw new Error(`${name} isn't in small.bin`);
      t.image = await picture(small.slice(at[0], at[0] + at[1]));
      t.needsUpdate = true;
    }));
  }

  /** Swaps the small textures for the real ones, a couple of frames apart so nothing stutters. */
  async sharpen() {
    const queue = [...this.tex.keys()].sort((a, b) => rank(a) - rank(b));
    let turn: Promise<unknown> = Promise.resolve();
    const lane = async () => {
      for (let name = queue.shift(); name && !this.gone; name = queue.shift()) {
        const n = name;
        try {
          const im = await picture(await asset(`${n}.webp`));
          await (turn = turn.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
          if (this.gone) return;
          const t = this.tex.get(n)!;
          t.dispose(); // the new picture is a different size, so it needs a new place on the card
          t.image = im; t.needsUpdate = true;
        } catch { this.failed.push(n); } // the small one stays up
      }
    };
    await Promise.all([lane(), lane(), lane(), lane()]);
  }
  dispose() { this.gone = true; this.tex.forEach((t) => t.dispose()); }

  material(info: MatInfo, defines: Record<string, string>, extra: Uniforms = {}) {
    const u: Uniforms = {
      ...this.shared,
      uLo: { value: new Vector3() }, uEx: { value: new Vector3(1, 1, 1) }, uUlo: { value: [0, 0] }, uUex: { value: [1, 1] },
      uColor: { value: new Vector3(...info.color) }, uRough: { value: info.rough ?? 0.5 }, uMetal: { value: info.metal ?? 0 },
      uEmis: { value: new Vector3().setScalar(info.emis ?? 0) }, uEmisY: { value: -9 }, ...extra,
    };
    return new ShaderMaterial({ vertexShader: roomVert, fragmentShader: roomFrag, uniforms: u, defines, side: DoubleSide });
  }

  private add(m: MeshInfo, from: Unpack, atlases: Record<string, Texture[]>) {
    const g = new BufferGeometry();
    // same order as pack.mjs writes them
    g.setAttribute("position", new BufferAttribute(from.values(new Uint16Array(m.nv * 4), 3, 4, m.nv), 4, true));
    g.setAttribute("normal", new BufferAttribute(new Int8Array(from.values(new Uint8Array(m.nv * 4), 3, 4, m.nv).buffer), 4, true));
    g.setAttribute("a", new BufferAttribute(from.values(new Uint16Array(m.nv * 2), 2, 2, m.nv), 2, true));
    if (m.b) g.setAttribute("b", new BufferAttribute(from.values(new Uint16Array(m.nv * 2), 2, 2, m.nv), 2, true));
    if (m.c) g.setAttribute("c", new BufferAttribute(from.values(new Uint8Array(m.nv * 4), 4, 4, m.nv), 4, true));
    g.setIndex(new BufferAttribute(from.triangles(m.ni), 1));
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
