// Last step after bake.py. Makes the room quick to open:
//   room.bin    the same geometry, rearranged so gzip gets much further (nothing is lost)
//   small.bin   a small copy of every texture in one file, enough to turn the lamp on
// The full textures stay where they are and replace the small ones as they arrive.
// Run: node tools/room/pack.mjs   (does nothing to a room.bin that is already packed)
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gunzipSync, gzipSync } from "node:zlib";

const run = promisify(execFile);
const room = fileURLToPath(new URL("../../public/room/", import.meta.url));
const data = JSON.parse(readFileSync(`${room}room.json`, "utf8"));
const kb = (n) => `${Math.round(n / 1024)} KB`;

// ------------------------------------------------------------------ geometry
if (!data.packed) {
  const before = readFileSync(`${room}room.bin`), raw = gunzipSync(before);
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), out = [];
  /** Difference from the vertex before, folded so small steps are small numbers, then split into low and high bytes. */
  const stream = (src, comps, stride, n) => {
    const bits = src.BYTES_PER_ELEMENT * 8, mask = 2 ** bits - 1;
    for (let c = 0; c < comps; c++) {
      const lo = Buffer.alloc(n), hi = bits === 16 ? Buffer.alloc(n) : null;
      for (let i = 0, prev = 0; i < n; i++) {
        const x = src[i * stride + c], d = (x - prev) & mask, s = d > mask >> 1 ? d - mask - 1 : d, z = ((s << 1) ^ (s >> 31)) & mask;
        lo[i] = z & 255; if (hi) hi[i] = z >> 8;
        prev = x;
      }
      out.push(lo); if (hi) out.push(hi);
    }
  };
  for (const m of data.meshes) {
    if (m.wide) throw new Error(`${m.mat}: 32-bit indices need adding to the packer first`);
    stream(new Uint16Array(buf, m.p, m.nv * 4), 3, 4, m.nv);
    stream(new Uint8Array(buf, m.n, m.nv * 4), 3, 4, m.nv);
    stream(new Uint16Array(buf, m.a, m.nv * 2), 2, 2, m.nv);
    if (m.b !== undefined) stream(new Uint16Array(buf, m.b, m.nv * 2), 2, 2, m.nv);
    if (m.c !== undefined) stream(new Uint8Array(buf, m.c, m.nv * 4), 4, 4, m.nv);
    // most triangles use the newest vertex or one just before it, so count back from there
    const idx = new Uint16Array(buf, m.i, m.ni), lo = Buffer.alloc(m.ni), hi = Buffer.alloc(m.ni);
    for (let i = 0, top = 0; i < m.ni; i++) { const w = (top - idx[i]) & 0xffff; lo[i] = w & 255; hi[i] = w >> 8; if (idx[i] === top) top++; }
    out.push(lo, hi);
    delete m.p; delete m.n; delete m.a; delete m.i; delete m.wide;
    if (m.b !== undefined) m.b = 1;
    if (m.c !== undefined) m.c = 1;
  }
  const after = gzipSync(Buffer.concat(out), { level: 9 });
  writeFileSync(`${room}room.bin`, after);
  data.packed = 1;
  console.log(`room.bin ${kb(before.length)} to ${kb(after.length)}`);
}

// ------------------------------------------------------------------ small textures
const size = (n) => /^(shell|props)_/.test(n) ? [512, 70] : /^(papers|decals)$/.test(n) ? [768, 60] : n.endsWith("_n") ? [128, 60] : n.startsWith("poster_") ? [192, 60] : [256, 60];
const names = readdirSync(room).filter((f) => f.endsWith(".webp") && !f.startsWith("still")).map((f) => f.slice(0, -5)).sort();
const dir = mkdtempSync(join(tmpdir(), "room-"));
await Promise.all(names.map((n) => { const [w, q] = size(n); return run("cwebp", ["-quiet", "-q", `${q}`, "-m", "6", "-resize", `${w}`, "0", `${room}${n}.webp`, "-o", join(dir, n)]); }));
data.small = {};
let at = 0;
const parts = names.map((n) => { const b = readFileSync(join(dir, n)); data.small[n] = [at, b.length]; at += b.length; return b; });
rmSync(dir, { recursive: true });
writeFileSync(`${room}small.bin`, Buffer.concat(parts));
writeFileSync(`${room}room.json`, JSON.stringify(data));
console.log(`small.bin ${names.length} textures, ${kb(at)}`);
