// Somebody walking past the window. The feet lead: each one lands heel first, lies flat while the
// body passes over it, rolls off the toe and swings through. The knees are worked out from there,
// so a planted foot never slides.

type P = [number, number];
const STRIDE = 1.34, CYCLE = 1.1, STANCE = 0.62;            // metres, seconds, share of the cycle on the ground
const THIGH = 0.425, SHANK = 0.425, ANKLE = 0.095, HEEL = 0.06, BALL = 0.135;
const rad = Math.PI / 180;
const smooth = (t: number) => t * t * (3 - 2 * t);
const rise = (a: number, b: number, t: number) => smooth(Math.min(1, Math.max(0, (t - a) / (b - a))));
const turn = (x: number, y: number, a: number): P => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/** Ankle position and foot pitch (toe up is positive) while the foot is down, measured from where it lies flat. */
function down(f: number): { a: P; pitch: number } {
  if (f < 0.09) { const pitch = 20 * rad * (1 - rise(0, 0.09, f)), [x, y] = turn(HEEL, ANKLE, pitch); return { a: [x - HEEL, y], pitch }; }
  const pitch = -56 * rad * Math.pow(Math.max(0, (f - 0.33) / (STANCE - 0.33)), 1.7), [x, y] = turn(-BALL, ANKLE, pitch);
  return { a: [x + BALL, y], pitch };
}

function foot(f: number): { a: P; pitch: number } {
  if (f <= STANCE) return down(f);
  const t = (f - STANCE) / (1 - STANCE), s = down(STANCE), e = down(0), h = 0.004;
  const v0 = (i: 0 | 1) => ((s.a[i] - down(STANCE - h).a[i]) / h) * (1 - STANCE), v1 = (i: 0 | 1) => ((down(h).a[i] - e.a[i]) / h) * (1 - STANCE);
  const cubic = (p: number, m: number, q: number, n: number) => { const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * q + (t3 - t2) * n; };
  const x = cubic(s.a[0], v0(0) * 1.1, e.a[0] + STRIDE, v1(0) * 0.2);
  const y = cubic(s.a[1], v0(1) * 0.42, e.a[1], v1(1) * 0.1) + 0.052 * Math.sin(Math.PI * t) * (1 - t) - 0.018 * Math.sin(Math.PI * t) * t;
  return { a: [x, y], pitch: (-56 - 7 * Math.sin(Math.min(1, t / 0.25) * Math.PI) + 76 * rise(0.04, 0.80, t)) * rad };
}

export type Pose = { x: number; legs: { hip: P; knee: P; ankle: P; pitch: number; toe: number }[]; land: number };

/** Where every joint is, `s` seconds into the walk. Ground is y = 0 and the walk goes towards +x. */
export function walkPose(s: number): Pose {
  const c = s / CYCLE, x = c * STRIDE;
  const legs = [0, 0.5].map((off) => {
    const n = Math.floor(c + off), f = c + off - n;
    const at = (n - off) * STRIDE + 0.315;                  // where this foot lies flat
    const { a, pitch } = foot(f), ankle: P = [at + a[0], a[1]];
    // shoes bend at the ball: the toes stay on the ground until the very end of the push
    const swing = Math.max(0, (f - STANCE) / (1 - STANCE)), toe = pitch < 0 ? pitch * rise(0, 0.3, swing) : pitch;
    if (swing) {
      const ball = ankle[1] + turn(BALL, -ANKLE, pitch)[1], low = Math.min(ball, ball + turn(0.07, 0, toe)[1], ankle[1] + turn(-HEEL, -ANKLE, pitch)[1]), need = 0.016 * Math.sin(Math.PI * swing);
      ankle[1] += Math.max(0, need - low);
    }
    const hip: P = [x + (off ? -0.01 : 0.01), 0.918 - 0.017 * Math.cos((c * 2 - 0.12) * Math.PI * 2)];
    const dx = ankle[0] - hip[0], dy = ankle[1] - hip[1], d = Math.min(Math.hypot(dx, dy), THIGH + SHANK - 0.002);
    const k = Math.acos((THIGH * THIGH + d * d - SHANK * SHANK) / (2 * THIGH * d)), to = Math.atan2(dy, dx) + k;
    return { hip, knee: [hip[0] + Math.cos(to) * THIGH, hip[1] + Math.sin(to) * THIGH] as P, ankle, pitch, toe };
  });
  return { x, legs, land: Math.floor(c * 2) };
}
