// Fetches the room's files and keeps them. The server sends no caching rule, so without this
// a second visit asks about every file again. The version is a hash of public/room, worked out
// at build time (next.config.ts), so a changed room is a new address and never mixes with an old one.
const V = process.env.NEXT_PUBLIC_ROOM ?? "";
const NAME = `room-${V}`;

let opened: Promise<Cache | null> | null = null;
function shelf() {
  return (opened ??= (async () => {
    if (!V || !("caches" in window)) return null;
    for (const k of await caches.keys()) if (k.startsWith("room-") && k !== NAME) await caches.delete(k);
    return caches.open(NAME);
  })().catch(() => null)); // private windows and full disks just go to the network
}

/** The bytes of a file under /room/. onBytes hears how much has arrived and how much is coming. */
export async function asset(name: string, onBytes?: (got: number, of: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const url = `/room/${name}${V && `?v=${V}`}`, kept = await shelf();
  const hit = await kept?.match(url).catch(() => undefined);
  const r = hit ?? (await fetch(url));
  if (!r.ok || !r.body) throw new Error(`${url} ${r.status}`);
  const of = Number(r.headers.get("content-length")) || 0, rd = r.body.getReader(), parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value); n += value.length; onBytes?.(n, Math.max(of, n));
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  if (kept && !hit) void kept.put(url, new Response(out, { headers: { "content-length": String(n) } })).catch(() => {});
  return out;
}

export async function picture(bytes: Uint8Array<ArrayBuffer>) {
  const src = URL.createObjectURL(new Blob([bytes], { type: "image/webp" })), im = new Image();
  im.src = src;
  try { await im.decode(); } finally { URL.revokeObjectURL(src); }
  return im;
}

export async function gunzip(bytes: Uint8Array<ArrayBuffer>) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

/** Undoes tools/room/pack.mjs: reads one stream after another from the front of the file. */
export class Unpack {
  private at = 0;
  constructor(private src: Uint8Array) {}
  private take(n: number) { const s = this.src.subarray(this.at, this.at + n); this.at += n; return s; }

  values<T extends Uint16Array | Uint8Array>(out: T, comps: number, stride: number, n: number): T {
    const wide = out.BYTES_PER_ELEMENT === 2;
    for (let c = 0; c < comps; c++) {
      const lo = this.take(n), hi = wide ? this.take(n) : null;
      // typed arrays wrap round by themselves, which is exactly what the packer relies on
      for (let i = 0, prev = 0; i < n; i++) { const z = hi ? lo[i] | (hi[i] << 8) : lo[i]; prev += (z >> 1) ^ -(z & 1); out[i * stride + c] = prev; }
    }
    return out;
  }
  triangles(n: number) {
    const out = new Uint16Array(n), lo = this.take(n), hi = this.take(n);
    for (let i = 0, top = 0; i < n; i++) { out[i] = top - (lo[i] | (hi[i] << 8)); if (out[i] === top) top++; }
    return out;
  }
  get left() { return this.src.length - this.at; }
}
