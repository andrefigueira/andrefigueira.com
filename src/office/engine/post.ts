import { BufferAttribute, BufferGeometry, HalfFloatType, Mesh, OrthographicCamera, PerspectiveCamera, Scene, ShaderMaterial, Vector2, WebGLRenderTarget, WebGLRenderer } from "three";
import { downFrag, finalFrag, fsVert, upFrag } from "./shaders";

const LEVELS = 6;

export class Post {
  exposure = { value: 2 };
  fade = { value: 0 };
  white = { value: 0 };
  shake = { value: 0 };
  private rt!: WebGLRenderTarget;
  private down: WebGLRenderTarget[] = [];
  private up: WebGLRenderTarget[] = [];
  private tri: Mesh<BufferGeometry, ShaderMaterial>;
  private sc = new Scene();
  private cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mDown = this.mat(downFrag, { tMap: { value: null }, uTexel: { value: new Vector2() }, uFirst: { value: 0 } });
  private mUp = this.mat(upFrag, { tMap: { value: null }, tAdd: { value: null }, uTexel: { value: new Vector2() }, uMix: { value: 0.9 } });
  private mFinal = this.mat(finalFrag, { tMap: { value: null }, tBloom: { value: null }, uTime: { value: 0 }, uExposure: this.exposure, uFade: this.fade, uWhite: this.white, uShake: this.shake, uGrain: { value: 0.05 }, uRes: { value: new Vector2() } });

  constructor(private r: WebGLRenderer) {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.tri = new Mesh(g, this.mDown);
    this.tri.frustumCulled = false;
    this.sc.add(this.tri);
  }
  private mat(fragmentShader: string, uniforms: ShaderMaterial["uniforms"]) { return new ShaderMaterial({ vertexShader: fsVert, fragmentShader, uniforms, depthTest: false, depthWrite: false }); }

  size(w: number, h: number) {
    [this.rt, ...this.down, ...this.up].forEach((t) => t?.dispose());
    const o = { type: HalfFloatType, depthBuffer: false };
    this.rt = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: 4 });
    this.down = []; this.up = [];
    for (let i = 1; i <= LEVELS; i++) {
      const a = Math.max(2, w >> i), b = Math.max(2, h >> i);
      this.down.push(new WebGLRenderTarget(a, b, o));
      if (i < LEVELS) this.up.push(new WebGLRenderTarget(a, b, o));
    }
    this.mFinal.uniforms.uRes.value.set(w, h);
  }
  private pass(m: ShaderMaterial, to: WebGLRenderTarget | null) { this.tri.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }

  render(scene: Scene, cam: PerspectiveCamera, time: number) {
    const r = this.r;
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, cam);
    let src = this.rt;
    this.down.forEach((t, i) => {
      this.mDown.uniforms.tMap.value = src.texture; this.mDown.uniforms.uTexel.value.set(1 / src.width, 1 / src.height); this.mDown.uniforms.uFirst.value = i ? 0 : 1;
      this.pass(this.mDown, t); src = t;
    });
    for (let i = LEVELS - 2; i >= 0; i--) {
      this.mUp.uniforms.tMap.value = src.texture; this.mUp.uniforms.tAdd.value = this.down[i].texture; this.mUp.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      this.pass(this.mUp, this.up[i]); src = this.up[i];
    }
    this.mFinal.uniforms.tMap.value = this.rt.texture; this.mFinal.uniforms.tBloom.value = src.texture; this.mFinal.uniforms.uTime.value = time % 100;
    this.pass(this.mFinal, null);
  }
  dispose() { [this.rt, ...this.down, ...this.up].forEach((t) => t?.dispose()); }
}
