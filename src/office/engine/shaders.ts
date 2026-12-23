// The room is lit by four baked light groups. Each lightmap holds one light in white,
// and the shader tints and weights them live, so every switch in the room really works.

export const COMMON = /* glsl */ `
#define PI 3.14159265
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
`;

export const roomVert = /* glsl */ `
attribute vec2 a; attribute vec2 b; attribute vec4 c;
uniform vec3 uLo, uEx; uniform vec2 uUlo, uUex;
varying vec3 vW, vN; varying vec2 vUv, vLm; varying vec4 vC;
#ifdef CORD
uniform mat4 uCord;
#endif
void main(){
  vec4 w = modelMatrix * vec4(position * uEx + uLo, 1.);
#ifdef CORD
  // one end is fixed to the telephone, the other goes with the handset
  float t = a.x * uUex.x + uUlo.x; w = mix(w, uCord * w, t * t * (3. - 2. * t));
#endif
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vUv = a * uUex + uUlo; vLm = b; vC = c;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const roomFrag = /* glsl */ `
${COMMON}
varying vec3 vW, vN; varying vec2 vUv, vLm; varying vec4 vC;
uniform vec3 uColor; uniform float uRough, uMetal;
uniform vec3 uW[4], uL[4]; uniform float uRange[4], uSize[4], uCurve;
uniform vec3 uGlowP[2], uGlowN[2], uGlowC[2];
uniform samplerCube tEnv; uniform float uEnv;
uniform vec3 uRoomLo, uRoomHi;
uniform vec3 uTorchP, uTorchD; uniform float uTorch;
uniform vec3 uHotLo, uHotHi; uniform float uHot;
#ifdef LIGHTMAP
uniform sampler2D tL0, tL1, tL2, tL3;
#endif
#ifdef PROBE
uniform vec4 uProbe;
#endif
#ifdef MAP
uniform sampler2D tMap;
#endif
#ifdef NMAP
uniform sampler2D tN; uniform float uBump;
#endif
#ifdef SLIDE
uniform sampler2D tSlide; uniform float uProj;
#endif
uniform vec3 uEmis; uniform float uEmisY;

vec3 perturb(vec3 N, vec3 t){
  vec3 q0 = dFdx(vW), q1 = dFdy(vW); vec2 s0 = dFdx(vUv), s1 = dFdy(vUv);
  vec3 a1 = cross(q1, N), a0 = cross(N, q0);
  vec3 T = a1 * s0.x + a0 * s1.x, B = a1 * s0.y + a0 * s1.y;
  float d = max(dot(T,T), dot(B,B)); float k = d == 0. ? 0. : inversesqrt(d);
  return normalize(T * (t.x * k) + B * (t.y * k) + N * t.z);
}

void main(){
  vec3 Ng = normalize(vN); vec3 V = normalize(cameraPosition - vW);
  if (dot(Ng, V) < 0.) Ng = -Ng;
  vec3 N = Ng, alb = uColor;
  float rough = uRough;
#ifdef MAP
  vec3 tx = texture2D(tMap, vUv).rgb; alb *= tx;
  rough = clamp(rough + (.5 - dot(tx, vec3(.33))) * .12, .06, 1.);
#endif
#ifdef NMAP
  vec3 t = texture2D(tN, vUv).xyz * 2. - 1.; t.xy *= uBump; N = perturb(Ng, t);
#endif
  vec3 irr[4];
#ifdef LIGHTMAP
  irr[0] = texture2D(tL0, vLm).rgb; irr[1] = texture2D(tL1, vLm).rgb; irr[2] = texture2D(tL2, vLm).rgb; irr[3] = texture2D(tL3, vLm).rgb;
#else
  #ifdef PROBE
  vec4 q = uProbe;
  #else
  vec4 q = vC;
  #endif
  irr[0] = vec3(q.x); irr[1] = vec3(q.y); irr[2] = vec3(q.z); irr[3] = vec3(q.w);
#endif
  vec3 diff = vec3(0.), spec = vec3(0.), F0 = mix(vec3(.04), alb, uMetal);
  float a0 = max(rough * rough, .012), NV = max(dot(N, V), .06);
  for (int i = 0; i < 4; i++) {
    vec3 E = pow(max(irr[i], 0.), vec3(uCurve)) * uRange[i] * uW[i];
    vec3 l = uL[i] - vW; float d = length(l); l /= d;
    float nl = dot(N, l);
#ifdef PROBE
    float rel = .55 + .75 * max(nl, 0.);
#else
    float rel = clamp((max(nl, 0.) + .32) / (max(dot(Ng, l), 0.) + .32), .35, 1.9);
#endif
    diff += E * rel;
    vec3 h = normalize(l + V); float nh = max(dot(N, h), 0.);
    float aw = clamp(a0 + uSize[i] / (3. * d), 0., 1.), a2 = aw * aw;
    float dd = nh * nh * (a2 - 1.) + 1.;
    float D = a2 / (PI * dd * dd) * (a0 / aw) * (a0 / aw);
    vec3 F = F0 + (1. - F0) * pow(1. - max(dot(h, V), 0.), 5.);
    spec += E * PI * D * F * smoothstep(-.05, .15, nl) * .25 / mix(NV * max(nl, .1), 1., .5);
  }
  // the television and the monitor light whatever is in front of them
  for (int i = 0; i < 2; i++) {
    vec3 l = uGlowP[i] - vW; float d2 = dot(l, l); l /= sqrt(d2);
    float f = max(dot(-l, uGlowN[i]), 0.) / (d2 + .06);
    vec3 e = uGlowC[i] * f;
    diff += e * max(dot(N, l) * .85 + .15, 0.);
    vec3 h = normalize(l + V); float nh = max(dot(N, h), 0.); float a2 = pow(a0 + .12, 2.); float dd = nh*nh*(a2-1.)+1.;
    spec += e * F0 * a2 / (dd * dd) * step(0., dot(Ng, l)) * .6;
  }
  vec3 col = alb * (1. - uMetal) * diff + spec;

  if (uEnv > 0.) {
    vec3 R = reflect(-V, N);
    vec3 ta = (uRoomHi - vW) / R, tb = (uRoomLo - vW) / R, tm = max(ta, tb);
    vec3 hit = vW + R * min(min(tm.x, tm.y), tm.z) - vec3(0., 1.2, 0.);
    vec3 F = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - NV, 5.);
    float occ = clamp(dot(diff, vec3(.33)) * 5. + .12, 0., 1.);
    col += textureLod(tEnv, hit, sqrt(rough) * 6.).rgb * F * occ * uEnv;
  }
#ifdef SLIDE
  vec3 s = texture2D(tSlide, vUv).rgb;
  vec2 e = smoothstep(vec2(0.), vec2(.012), vUv - .03) * smoothstep(vec2(0.), vec2(.012), .97 - vUv);
  float hot = 1. - .45 * dot(vUv - .5, vUv - .5) * 2.;
  col += (s * 1.15 + .012) * e.x * e.y * hot * uProj;
#endif
  if (uTorch > 0.) {
    vec3 l = vW - uTorchP; float d = length(l); l /= d;
    float c = dot(l, uTorchD), spot = smoothstep(.945, .992, c) + .35 * smoothstep(.992, .998, c);
    float nl = max(dot(N, -l), 0.) * .8 + .2;
    float lum = dot(alb, vec3(.33)), white = smoothstep(.35, .8, lum);
    vec3 v = alb * vec3(.20, .06, 1.0) * 1.1 + white * vec3(.10, .22, .95) * .9;
    col += v * spot * nl * uTorch / (.55 + d * d * .32);
  }
  col += uEmis * alb * smoothstep(uEmisY, uEmisY + .03, vW.y);
  if (uHot > 0.) {
    vec3 i0 = step(uHotLo, vW) * step(vW, uHotHi);
    col += i0.x * i0.y * i0.z * uHot * (alb * .10 + col * .55 + .012 * pow(1. - NV, 2.));
  }
  gl_FragColor = vec4(col, 1.);
}`;

export const uvVert = /* glsl */ `
varying vec2 vUv; varying vec3 vW, vN;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;

// same, for meshes that come out of room.bin
export const packedVert = /* glsl */ `
attribute vec2 a; uniform vec3 uLo, uEx; uniform vec2 uUlo, uUex; varying vec2 vUv; varying vec3 vW, vN;
void main(){ vUv = a * uUex + uUlo; vec4 w = modelMatrix * vec4(position * uEx + uLo, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;

export const crtFrag = /* glsl */ `
${COMMON}
varying vec2 vUv; varying vec3 vW, vN;
uniform sampler2D tMap; uniform samplerCube tEnv;
uniform float uTime, uOn, uStatic, uLines, uGain; uniform vec3 uTint;
void main(){
  vec2 p = vUv * 2. - 1.; p *= 1. + dot(p.yx, p.yx) * vec2(.018, .028);
  vec2 u = p * .5 + .5;
  // switching on and off squeezes the picture to a line
  float open = smoothstep(.0, .85, uOn);
  u.y = (u.y - .5) / max(open, .004) + .5;
  float inb = step(0., u.x) * step(u.x, 1.) * step(0., u.y) * step(u.y, 1.);
  float roll = fract(uTime * .11), band = smoothstep(.0, .03, u.y - roll) * smoothstep(.16, .03, u.y - roll);
  float tear = (noise(vec2(u.y * 40., uTime * 9.)) - .5) * (.03 * uStatic + .0018) + band * .004;
  vec3 c = vec3(texture2D(tMap, u + vec2(tear + .0016, 0.)).r, texture2D(tMap, u + vec2(tear, 0.)).g, texture2D(tMap, u + vec2(tear - .0016, 0.)).b);
  float n = hash(floor(u * vec2(320., 240.)) + floor(uTime * 30.));
  c = mix(c, vec3(n * n), uStatic) + (n - .5) * (.008 + .06 * uStatic) * uOn;
  float line = .72 + .28 * sin(u.y * uLines * PI * 2.);
  c *= line * (1. + band * .12) * uTint;
  float vig = 1. - .55 * dot(p, p) * .5;
  c = max(c, 0.) * vig * inb * uGain * min(uOn * 1.4, 1.);
  c += uTint * (1. - open) * step(.02, uOn) * inb * 3.;
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
  vec3 R = reflect(-V, N);
  float f = .035 + .5 * pow(1. - max(dot(N, V), 0.), 4.);
  c += textureLod(tEnv, R, 1.6).rgb * f + vec3(.0006);
  gl_FragColor = vec4(c, 1.);
}`;

export const panelFrag = /* glsl */ `
varying vec2 vUv; uniform vec3 uTint; uniform float uOn;
void main(){
  vec2 g = abs(fract(vUv * vec2(29., 59.)) - .5); float prism = .82 + .36 * max(g.x, g.y);
  float tubes = .72 + .5 * exp(-pow((vUv.x - .28) * 8., 2.)) + .5 * exp(-pow((vUv.x - .72) * 8., 2.));
  vec2 e = smoothstep(vec2(0.), vec2(.04, .02), vUv) * smoothstep(vec2(0.), vec2(.04, .02), 1. - vUv);
  gl_FragColor = vec4((uTint * uOn * tubes + .018) * prism * mix(.35, 1., e.x * e.y), 1.);
}`;

export const windowFrag = /* glsl */ `
${COMMON}
varying vec2 vUv; varying vec3 vW, vN;
uniform float uTime, uCar, uBeam, uRain, uFlip;
uniform vec4 uLegA[2], uLegB[2]; uniform vec4 uWalk;   // hip, knee / ankle, pitch, toe / x, scale, coat, on
float disc(vec2 p, vec2 c, float r, float s){ return smoothstep(r + s, r - s, length(p - c)); }
float cap(vec2 p, vec2 a, vec2 b, float r){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)) - r; }
#define KERB .235
vec2 rot(vec2 p, float a){ float s = sin(a), c = cos(a); return vec2(c * p.x + s * p.y, c * p.y - s * p.x); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
// a limb that is thicker at one end
float limb(vec2 p, vec2 a, vec2 b, float ra, float rb){
  vec2 pa = p - a, ba = b - a; float t = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * t) - mix(ra, rb, t); }
float slab(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
// distance to the figure, and 1 where it is leather
vec2 person(vec2 p){
  float S = uWalk.y, cloth = 9., shoe = 9.;
  for (int i = 0; i < 2; i++) {
    vec2 hip = uLegA[i].xy, knee = uLegA[i].zw, ank = uLegB[i].xy; float a = uLegB[i].z, toe = uLegB[i].w;
    vec2 sh = normalize(ank - knee), hem = ank - sh * .012 * S;
    // the leg fills the cloth in front of the shin and hangs behind the calf
    float t = limb(p, hip, knee, .092 * S, .068 * S);
    t = smin(t, limb(p, knee, mix(knee, hem, .45) - vec2(sh.y, -sh.x) * -.012 * S, .067 * S, .066 * S), .05 * S);
    t = smin(t, limb(p, mix(knee, hem, .4), hem, .064 * S, .060 * S), .05 * S);
    vec2 h = rot(p - hem, atan(sh.y, sh.x) + 1.5707963);
    t = max(t, -(h.y + .030 * S + h.x * .16));               // cut straight across at the turn-up, longer at the heel
    cloth = min(cloth, t);
    vec2 q = rot(p - ank, a) / S, b = rot(p - ank - S * vec2(cos(a) * .135 + sin(a) * .095, sin(a) * .135 - cos(a) * .095), toe) / S;
    float s = limb(q, vec2(-.020, -.045), vec2(.118, -.066), .043, .026);
    s = smin(s, limb(q, vec2(-.004, .02), vec2(-.012, -.04), .040, .044), .03);
    s = min(s, slab(q - vec2(.040, -.088), vec2(.100, .0075), .004));
    s = min(s, slab(q - vec2(-.034, -.080), vec2(.030, .0150), .004));
    s = smin(s, limb(b, vec2(-.022, .030), vec2(.046, .024), .027, .020), .03);
    s = min(s, slab(b - vec2(.030, .007), vec2(.040, .0070), .004));
    shoe = min(shoe, s * S);
  }
  if (uWalk.z > .5) {
    // a raincoat, its hem pushed about by whichever knee is forward
    float y = KERB + .56 * S, k0 = min(uLegA[0].z, uLegA[1].z), k1 = max(uLegA[0].z, uLegA[1].z), u = clamp((p.y - y) / (.5 * S), 0., 1.);
    float x0 = mix(min(k0 - .10 * S, uWalk.x - .17 * S), uWalk.x - .15 * S, u), x1 = mix(max(k1 + .085 * S, uWalk.x + .14 * S), uWalk.x + .13 * S, u);
    float hemy = y + (p.x - uWalk.x) * .10 + sin(p.x * 30. / S) * .006;
    cloth = min(cloth, max(max(x0 - p.x, p.x - x1), hemy - p.y));
  }
  return vec2(min(cloth, shoe), step(shoe, cloth));
}
vec3 street(vec2 p){
  // you're below ground, so this is ankle height
  vec3 c = mix(vec3(.020, .026, .038), vec3(.010, .014, .026), p.y);
  float g = .30;
  float w = p.y < g ? 1. : 0.;
  vec2 q = vec2(p.x + (w * (noise(vec2(p.x * 20., p.y * 60.) + uTime * .3) - .5) * .06), w > .5 ? 2. * g - p.y : p.y);
  vec3 l = vec3(0.);
  l += vec3(1., .55, .20) * disc(q, vec2(.62, .74), .085, .03) * .9;
  l += vec3(1., .60, .28) * disc(q, vec2(1.35, .66), .055, .02) * .55;
  l += vec3(.35, .55, 1.) * disc(q, vec2(2.12, .60), .075, .03) * .35;
  l += vec3(1., .16, .10) * disc(q, vec2(2.42, .52), .035, .015) * .7;
  l += vec3(.4, .9, .6) * disc(q, vec2(.18, .58), .03, .012) * .35;
  l += vec3(1., .70, .40) * exp(-length((q - vec2(.62, .74)) * vec2(1., 1.6)) * 3.) * .10;
  float cx = uCar * 4.4 - .8;
  l += vec3(1., .95, .82) * (disc(q, vec2(cx, .50), .06, .035) + disc(q, vec2(cx + .34, .50), .06, .035)) * 2.4 * step(.001, uCar);
  l += vec3(.9, .85, .75) * exp(-length((q - vec2(cx + .17, .48)) * vec2(.8, 2.)) * 3.5) * .5 * step(.001, uCar);
  c += l * mix(1., .28 * (.6 + .8 * noise(vec2(p.x * 7., p.y * 45.))), w);
  // somebody walking past, lit from behind by the street
  if (uWalk.w > .5 && abs(mix(p.x, 2.82 - p.x, uFlip) - uWalk.x) < 1.15 * uWalk.y) {
    vec2 lamp = vec2(mix(.62, 2.20, uFlip), .80); p.x = mix(p.x, 2.82 - p.x, uFlip);
    float below = step(p.y, KERB);
    vec2 o = below > .5 ? vec2(p.x + (noise(vec2(p.x * 24., p.y * 70.) + uTime * .3) - .5) * .05, 2. * KERB - p.y) : p;
    vec2 e = vec2(.004, 0.);
    vec2 m = person(o);
    vec2 n = vec2(person(o + e.xy).x, person(o + e.yx).x) - m.x; n /= max(length(n), 1e-4);
    float a = 1. - smoothstep(-.004, .005, m.x), depth = clamp(-m.x / .05, 0., 1.), edge = exp(-depth * 5.);
    vec2 toL = lamp - o; float near = 1. / (1. + dot(toL, toL) * 2.2);
    vec3 cloth = mix(vec3(.0075, .009, .013), vec3(.010, .0085, .008), m.y);
    // folds in the trousers, a shine on the shoes
    cloth *= .75 + .5 * noise(o * vec2(38., 9.) + vec2(uWalk.x * -38., 0.));
    cloth += vec3(1., .58, .26) * max(dot(n, normalize(toL)), 0.) * edge * near * mix(.10, .20, m.y);
    cloth += vec3(.35, .5, .9) * max(n.x * .8 + n.y * .3, 0.) * edge * mix(.018, .05, m.y);
    float car = exp(-pow((mix(o.x, 2.82 - o.x, uFlip) - (uCar * 4.4 - .63)) * .9, 2.)) * step(.001, uCar);
    cloth += vec3(1., .93, .8) * edge * car * .25;
    c = mix(c, below > .5 ? cloth * .5 + c * .35 : cloth, a * (below > .5 ? smoothstep(.20, .0, KERB - p.y) * .85 : 1.));
    // where the weight is, the wet stone goes dark
    if (below > .5) for (int i = 0; i < 2; i++) c *= 1. - .6 * exp(-pow((p.x - uLegB[i].x - .05) / .15, 2.) - (KERB - p.y) * 26.) * (1. - smoothstep(0., .16, uLegB[i].y - KERB - .1 * uWalk.y));
    p.x = mix(p.x, 2.82 - p.x, uFlip);
  }
  c += vec3(.85, .93, 1.) * uBeam * (1.5 + exp(-abs(p.x - 1.4) * 1.5) * 4.);
  return c;
}
void main(){
  vec2 p = vUv * vec2(2.82, 1.);
  vec2 off = vec2(0.); float hi = 0.;
  // resting drops
  for (int k = 0; k < 2; k++) {
    float sc = k == 0 ? 17. : 34.; vec2 gp = p * sc, id = floor(gp), f = fract(gp) - .5;
    float r = hash(id + float(k) * 7.); float t = fract(r * 9. + uTime * (.02 + r * .05));
    vec2 o = (vec2(hash(id + 3.), hash(id + 9.)) - .5) * .55; float rad = (.10 + .22 * r) * smoothstep(0., .1, t) * (1. - smoothstep(.75, 1., t));
    float d = length(f - o); float m = smoothstep(rad, rad * .55, d) * step(.35, r);
    off += (f - o) * m * (k == 0 ? -.42 : -.22); hi += m * smoothstep(.35, 0., length(f - o - vec2(-.06, .08))) * .02;
  }
  // running drops
  vec2 gp = vec2(p.x * 11., p.y * 1.4 + uTime * .16); float cid = floor(gp.x);
  gp.y += hash(vec2(cid, 1.)) * 7.; vec2 id = vec2(cid, floor(gp.y)), f = fract(gp) - .5;
  float r = hash(id); float x = (r - .5) * .6 + sin(p.y * 18. + r * 9.) * .06;
  float y = -sin(uTime * (.5 + r) + sin(uTime * (.5 + r) + sin(uTime * (.5 + r)) * .5)) * .42;
  vec2 dv = (f - vec2(x, y)) / vec2(1., 8.) * vec2(1., 1.); float head = smoothstep(.13, .06, length(vec2(f.x - x, (f.y - y) * .9 * 8. / 11. * 2.)));
  float trail = smoothstep(.07, .03, abs(f.x - x)) * smoothstep(y, y + .5, f.y) * step(y, f.y) * .5;
  off += (vec2(f.x - x, (f.y - y))) * head * -.6 * step(.25, r) + vec2(f.x - x, 0.) * trail * -.25;
  vec3 c = street(p + off * uRain);
  c = c * .86 + hi + .0016;
  c *= .72 + .28 * smoothstep(0., .08, vUv.x) * smoothstep(1., .92, vUv.x);
  gl_FragColor = vec4(c, 1.);
}`;

export const doorFrag = /* glsl */ `
${COMMON}
varying vec2 vUv; varying vec3 vW, vN;
uniform sampler2D tMap; uniform samplerCube tEnv; uniform float uTime, uFigure, uHall, uFx;
void main(){
  float letter = texture2D(tMap, vUv).r;
  vec2 rip = vec2(noise(vUv * vec2(120., 165.)), noise(vUv * vec2(120., 165.) + 40.)) - .5;
  vec2 p = (vUv + rip * .035 - vec2(.5 + uFx, 0.)) * vec2(.72, 1.);
  float glow = .16 + 1.1 * exp(-length((vUv - vec2(.70, .92)) * vec2(1.1, .9)) * 2.6);
  // a tall shape, further away than it looks
  float body = smoothstep(.20, .11, abs(p.x) - .03 * smoothstep(.5, .2, p.y)) * smoothstep(.62, .50, p.y);
  float neck = smoothstep(.07, .035, abs(p.x)) * smoothstep(.72, .60, p.y);
  float head = smoothstep(.135, .075, length((p - vec2(0., .74)) * vec2(1.15, .82)));
  float fig = clamp(max(max(body, neck), head), 0., 1.) * uFigure;
  vec3 c = vec3(.62, .56, .40) * glow * uHall * (1. - fig * .93);
  c *= .94 + rip.x * .22; c *= 1. - letter * .88;
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.) N = -N; N = normalize(N + vec3(0., rip * .25));
  c += textureLod(tEnv, reflect(-V, N), 3.2).rgb * (.05 + .4 * pow(1. - max(dot(N, V), 0.), 4.));
  gl_FragColor = vec4(c, 1.);
}`;

export const clockFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform vec3 uHands, uLight; uniform float uTime;
float hand(vec2 p, float a, float len, float w, float tail){ vec2 d = vec2(sin(a), cos(a)); float t = dot(p, d); float s = abs(p.x * d.y - p.y * d.x); return smoothstep(w, w - .008, s) * step(-tail, t) * step(t, len); }
void main(){
  vec2 p = vUv * 2. - 1.; vec3 c = texture2D(tMap, vUv).rgb;
  float sh = max(hand(p + vec2(-.015, .02), uHands.x, .5, .045, .1), hand(p + vec2(-.015, .02), uHands.y, .74, .032, .1));
  c *= 1. - .35 * sh;
  c = mix(c, vec3(.03), max(hand(p, uHands.x, .5, .038, .1), hand(p, uHands.y, .76, .026, .1)));
  c = mix(c, vec3(.55, .03, .02), max(hand(p, uHands.z, .82, .012, .2), smoothstep(.05, .042, length(p))));
  gl_FragColor = vec4(c * uLight, 1.);
}`;

// light in the air: a cone from an apex through a rectangle, marched against slow smoke
export const beamVert = /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const beamFrag = /* glsl */ `
${COMMON}
varying vec3 vW; uniform vec3 uApex, uO, uU, uV, uTint, uLo, uHi; uniform float uAmt, uTime, uSlide, uFrom, uReach; uniform sampler2D tMap;
void main(){
  vec3 ro = cameraPosition, rd = normalize(vW - ro);
  vec3 ta = (uLo - ro) / rd, tb = (uHi - ro) / rd, mn = min(ta, tb), mx = max(ta, tb);
  float t0 = max(max(max(mn.x, mn.y), mn.z), 0.), t1 = min(min(mx.x, mx.y), mx.z);
  if (t1 <= t0) discard;
  vec3 n = normalize(cross(uU, uV)); float pd = dot(uO - uApex, n);
  const int S = 28; float dt = (t1 - t0) / float(S), j = hash(gl_FragCoord.xy + fract(uTime) * 61.); vec3 acc = vec3(0.);
  for (int i = 0; i < S; i++) {
    vec3 p = ro + rd * (t0 + (float(i) + j) * dt), d = p - uApex; float k = dot(d, n) / pd;
    if (k < uFrom || k > uReach) continue;
    vec3 h = uApex + d / k - uO; vec2 u = vec2(dot(h, uU) / dot(uU, uU), dot(h, uV) / dot(uV, uV));
    if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) continue;
    vec3 c = uSlide > .5 ? textureLod(tMap, u, 4.).rgb + .04 : vec3(smoothstep(.42, .30, abs(fract(u.x * 7.) - .5)));
    vec2 e = smoothstep(vec2(0.), vec2(.05), u) * smoothstep(vec2(0.), vec2(.05), 1. - u);
    float s = .45 + .9 * noise(p.xy * 3.1 + vec2(uTime * .05, p.z * 2.)) * noise(p.zy * 5. - uTime * .04);
    acc += c * e.x * e.y * s * dt / max(k, .22) * (uSlide > .5 ? 1. : 1. / (1. + (k - 1.) * 2.));
  }
  gl_FragColor = vec4(acc * uTint * uAmt, 1.);
}`;

export const dustVert = /* glsl */ `
attribute float seed; uniform float uTime, uPx; uniform vec3 uLamp, uApex, uO, uU, uV; uniform float uLampOn, uProj; varying float vA;
void main(){
  vec3 p = position; float t = uTime * .06;
  p += vec3(sin(t * 1.7 + seed * 40.), sin(t + seed * 90.) * .8, cos(t * 1.3 + seed * 70.)) * .22;
  vec3 n = normalize(cross(uU, uV)); vec3 d = p - uApex; float k = dot(d, n) / dot(uO - uApex, n); vec3 h = uApex + d / max(k, .01) - uO;
  vec2 u = vec2(dot(h, uU) / dot(uU, uU), dot(h, uV) / dot(uV, uV)); vec2 e = step(vec2(0.), u) * step(u, vec2(1.));
  float beam = e.x * e.y * step(.1, k) * step(k, 1.) * uProj;
  float lamp = uLampOn * smoothstep(.75, .1, distance(p, uLamp));
  vA = (beam * .55 + lamp * .5) * (.4 + .6 * fract(seed * 13.7));
  vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPx * (.0016 + .0018 * seed) / -v.z, 1., 6.);
}`;
export const dustFrag = /* glsl */ `varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .93, .82) * vA * smoothstep(.5, .1, d), 1.); }`;

export const inkFrag = /* glsl */ `
varying vec2 vUv; varying vec3 vW, vN; uniform sampler2D tMap; uniform vec3 uTorchP, uTorchD; uniform float uTorch, uTime;
void main(){
  vec3 l = vW - uTorchP; float d = length(l); float s = smoothstep(.95, .985, dot(l / d, uTorchD)) * uTorch;
  float k = texture2D(tMap, vUv).r; if (k * s < .004) discard;
  gl_FragColor = vec4(vec3(.25, 1.15, .75) * k * s * 1.9 / (.7 + d * d * .25), 1.);
}`;

export const fsVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
export const downFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uFirst;
vec3 s(vec2 o){ vec3 c = min(texture2D(tMap, vUv + o * uTexel).rgb, vec3(24.)); if (uFirst > .5) { float l = max(max(c.r, c.g), c.b); c *= smoothstep(.55, 1.7, l); } return c; }
void main(){ gl_FragColor = vec4(s(vec2(0.)) * .25 + (s(vec2(-1.)) + s(vec2(1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.))) * .1875, 1.); }`;
export const upFrag = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap, tAdd; uniform vec2 uTexel; uniform float uMix;
void main(){ vec3 c = vec3(0.); vec2 t = uTexel * 1.1;
  c += texture2D(tMap, vUv + vec2(-1., -1.) * t).rgb + texture2D(tMap, vUv + vec2(1., -1.) * t).rgb + texture2D(tMap, vUv + vec2(-1., 1.) * t).rgb + texture2D(tMap, vUv + vec2(1., 1.) * t).rgb;
  c += 2. * (texture2D(tMap, vUv + vec2(-1., 0.) * t).rgb + texture2D(tMap, vUv + vec2(1., 0.) * t).rgb + texture2D(tMap, vUv + vec2(0., 1.) * t).rgb + texture2D(tMap, vUv + vec2(0., -1.) * t).rgb);
  c += 4. * texture2D(tMap, vUv).rgb;
  gl_FragColor = vec4(texture2D(tAdd, vUv).rgb + c / 16. * uMix, 1.); }`;
export const finalFrag = /* glsl */ `
${COMMON}
varying vec2 vUv; uniform sampler2D tMap, tBloom; uniform float uTime, uExposure, uFade, uWhite, uGrain, uShake; uniform vec2 uRes;
vec3 agx(vec3 v){
  const mat3 A = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104);
  v = clamp((log2(max(A * v, 1e-10)) + 12.47393) / 16.5, 0., 1.);
  vec3 x2 = v * v, x4 = x2 * x2;
  v = 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + .4298 * x2 + .1191 * v - .00232;
  float l = dot(v, vec3(.2126, .7152, .0722));
  v = pow(max(v, 0.), vec3(1.14)); v = l + (v - l) * 1.18;
  const mat3 B = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116);
  return clamp(B * v, 0., 1.);
}
void main(){
  vec2 u = vUv; u.x += uShake * (noise(vec2(u.y * 30., uTime * 30.)) - .5) * .012;
  vec3 c = texture2D(tMap, u).rgb + texture2D(tBloom, u).rgb * .11;
  vec2 q = vUv - .5; c *= 1. - dot(q, q) * .62;
  c = agx(c * uExposure);
  c = mix(c, c * vec3(.97, 1.0, 1.02) + vec3(.0, .003, .006), .6);
  vec2 gp = floor(gl_FragCoord.xy); float g = fract(52.9829189 * fract(dot(gp + floor(uTime * 24.) * vec2(5.588, 7.233), vec2(.06711056, .00583715)))) - .5; g = (g + hash(gp * .731 + fract(uTime * 3.1) * 61.) - .5) * .5;
  c += g * uGrain * (1. - .6 * dot(c, vec3(.33)));
  c = mix(c, vec3(.96, .98, 1.), uWhite) * uFade;
  gl_FragColor = vec4(c, 1.);
}`;
