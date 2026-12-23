"""Second half of room.py: unwrap, bake four light groups, write the site's files.

public/room/room.json + room.bin (gzip)   geometry
public/room/<atlas>_<group>.webp          lightmaps, stored as cbrt(value / max)
Then pack.mjs rearranges room.bin and writes small.bin.
"""
import subprocess, time
from concurrent.futures import ThreadPoolExecutor

SAMPLES = int(ARGS[1]) if len(ARGS) > 1 else 256
SIZE = int(ARGS[2]) if len(ARGS) > 2 else 2048
GROUPS = 4
T0 = time.time()
os.makedirs(PUBLIC, exist_ok=True)


def say(*a):
    print("BAKE", f"{time.time() - T0:5.0f}s", *a, flush=True)


# small things carry their light in vertices, which keeps the lightmap for surfaces that need it
SMALL = ("vx_", "ro_c", "pencil", "car_s", "str", "pin_", "bar", "seed", "clamp", "pj_v", "ant", "cartw", "knob", "valve", "ufo_w", "drawer7_shk", "cartl", "leg_", "tvs_k")
for o in ALL:
    if o["kind"] == "lm":
        ext = max(max(v.co[i] for v in o.data.vertices) - min(v.co[i] for v in o.data.vertices) for i in range(3))
        if (o.name.startswith(SMALL) or ext < 0.07) and not o.name.startswith(("stick", "b_", "drawer")) :
            o["kind"] = "vc"

# screens, glass and light panels are drawn live on the site
for o in ALL:
    if o.data.materials[0].name in ("s_window", "s_tv", "s_pc", "s_door", "s_panel"):
        o["kind"] = "live"

# light probes: tiny spheres whose average brightness lights the things that move
GX, GY, GZ = np.linspace(-2.4, 2.4, 9), np.linspace(-1.8, 1.9, 7), np.array([0.35, 0.95, 1.55, 2.2])
probes = []
for z in GZ:
    for y in GY:
        for x in GX:
            bm = bmesh.new()
            bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.012)
            bm.transform(Matrix.Translation((x, y, z)))
            me = bpy.data.meshes.new("probe")
            bm.to_mesh(me); bm.free()
            o = link("probe", me)
            me.materials.append(mat("ceiling"))
            me.uv_layers.new(name="uv")
            o.visible_shadow = o.visible_diffuse = False
            probes.append(o)

# ---------------------------------------------------------------- unwrap
exec(open(os.path.join(HERE, "unwrap.py")).read())
for atlas in ("shell", "props"):
    n, seen, density = unwrap([o for o in ALL if o["kind"] == "lm" and o["atlas"] == atlas], SIZE)
    say("unwrapped", atlas, n, "charts,", seen, "in view, at", round(density), "px per metre")
if ARGS[0] == "unwrap":
    sys.exit(0)

# ---------------------------------------------------------------- targets
images = {a: bpy.data.images.new(f"lm_{a}", SIZE, SIZE, alpha=False, float_buffer=True) for a in ("shell", "props")}
nodes = {}
for m in bpy.data.materials:
    m.use_nodes = True
    nodes[m.name] = m.node_tree.nodes.new("ShaderNodeTexImage")
    # the lightmap must not see the material's own metalness, or metal bakes black
    b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if b:
        for l in list(b.inputs["Metallic"].links):
            m.node_tree.links.remove(l)
        b.inputs["Metallic"].default_value = 0


def target(img):
    for n, node in nodes.items():
        node.image = img
        t = bpy.data.materials[n].node_tree
        for x in t.nodes:
            x.select = False
        node.select = True
        t.nodes.active = node


def select(obs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def group_on(g):
    for k, ls in LG.items():
        for l in ls:
            l.hide_render = k != g


def bake(obs, to="IMAGE_TEXTURES"):
    select(obs)
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, target=to, use_clear=False, margin=4, margin_type="EXTEND")


def joined(name, obs):
    """One object holding copies of many. Blender re-syncs the scene per baked object,
    so baking five hundred small ones takes a hundred times longer than baking one."""
    bm = bmesh.new()
    slots, start = {}, 0
    for o in obs:
        bm.from_mesh(o.data)
        bm.faces.ensure_lookup_table()
        m = o.data.materials[0]
        i = slots.setdefault(m.name, len(slots))
        for f in bm.faces[start:]:
            f.material_index = i
        start = len(bm.faces)
    me = bpy.data.meshes.new(name)
    for m in slots:
        me.materials.append(bpy.data.materials[m])
    bm.to_mesh(me)
    bm.free()
    if "lm" in me.uv_layers:
        me.uv_layers.active = me.uv_layers["lm"]
    return link(name, me)


scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = False
INNER = ("_b", "_l", "_r", "_k")


def is_inner(o):
    m = o.get("mover", "")
    if o.name.endswith("_frontbar"):
        return False
    return (m.startswith("drawer") and o.name.endswith(INNER)) or o.name in ("ddb", "ddl", "ddr", "ddk", "dd_page")


def row_of(o):
    m = o.get("mover", "")
    return 0 if m == "deskdrawer" else int(m[6:]) % 4 if m.startswith("drawer") else None


lms = [o for o in ALL if o["kind"] == "lm"]
vc = [o for o in ALL if o["kind"] == "vc"]
J_shell = joined("J_shell", [o for o in lms if o["atlas"] == "shell"])
J_static = joined("J_static", [o for o in lms if o["atlas"] == "props" and row_of(o) is None])
J_front = [joined(f"J_front{r}", [o for o in lms if row_of(o) == r and not is_inner(o)]) for r in range(4)]
J_inner = [joined(f"J_inner{r}", [o for o in lms if row_of(o) == r and is_inner(o)]) for r in range(4)]
J_vc = joined("J_vc", vc)
J_probe = joined("J_probe", probes)
J_probe.visible_shadow = J_probe.visible_diffuse = False
J_noshadow = [o for o in vc if o.name.startswith("lamp")]
for o in ALL + probes:
    o.hide_render = True
if J_noshadow:
    # the lamp's own mesh would swallow its bulb, so it is lit apart from the rest and casts nothing
    J_vc.hide_render = False
out = {a: [] for a in images}
vcol, pcol = [], []


def colours(o, g):
    ca = o.data.color_attributes.new(f"g{g}", "FLOAT_COLOR", "POINT")
    o.data.color_attributes.active_color = ca
    bake([o], "VERTEX_COLORS")
    q = np.empty(len(o.data.vertices) * 4, np.float32)
    o.data.color_attributes[f"g{g}"].data.foreach_get("color", q)
    return q.reshape(-1, 4)[:, :3].mean(1)


for g in range(GROUPS):
    group_on(g)
    for a, img in images.items():
        img.pixels.foreach_set(np.zeros(SIZE * SIZE * 4, np.float32))
        target(img)
        if a == "shell":
            bake([J_shell])
        else:
            bake([J_static] + J_front)
            for r in range(4):
                # drawer insides are lit with that row pulled open
                for o in (J_front[r], J_inner[r]):
                    o.location.y = -0.40
                bpy.context.view_layer.update()
                bake([J_inner[r]])
                for o in (J_front[r], J_inner[r]):
                    o.location.y = 0
            bpy.context.view_layer.update()
        px = np.empty(SIZE * SIZE * 4, np.float32)
        img.pixels.foreach_get(px)
        out[a].append(px.reshape(SIZE, SIZE, 4)[:, :, :3].copy())
        say("group", g, a, "mean", round(float(out[a][-1].mean()), 4), "p99.8", round(float(np.percentile(out[a][-1], 99.8)), 3))
    vcol.append(colours(J_vc, g))
    pcol.append(colours(J_probe, g))
    say("group", g, "vertices")
off = 0
for o in vc:
    n = len(o.data.vertices)
    o["voff"] = off
    off += n


# ---------------------------------------------------------------- lightmaps to webp
def denoise(a):
    """Edge-aware clean-up: a 5x5 bilateral on the square root, which is how it is seen."""
    s = np.sqrt(np.maximum(a, 0))
    lum = s.mean(2)
    acc, wt = np.zeros_like(s), np.zeros(lum.shape, np.float32)
    sig = 0.045 + 0.06 * lum
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            q = np.roll(s, (dy, dx), (0, 1))
            w = np.exp(-(dx * dx + dy * dy) / 4.0 - ((q.mean(2) - lum) / sig) ** 2)
            w = np.where(q.sum(2) > 0, w, 0)
            acc += q * w[..., None]
            wt += w
    return np.where(wt[..., None] > 0, acc / np.maximum(wt, 1e-6)[..., None], s)


np.savez(f"{BUILD}/light_raw.npz", **{f"{a}_{g}": out[a][g].astype(np.float16) for a in out for g in range(GROUPS)})
ranges = []
for g in range(GROUPS):
    allv = np.concatenate([out[a][g].reshape(-1, 3).max(1) for a in out])
    top = float(np.percentile(allv[allv > 0], 99.9))
    ranges.append(top)


def lightmap(a, g):
    s = np.clip(denoise(out[a][g]) ** 2 / ranges[g], 0, 1) ** (1 / 3)
    return (np.flipud(s) * 255 + np.random.default_rng(1).uniform(0, 1, s.shape)).clip(0, 255).astype(np.uint8)


def encode(job):
    a, g = job
    png = f"{BUILD}/{a}_{g}.png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{SIZE}x{SIZE}", "-i", "-", png], input=lightmap(a, g).tobytes(), check=True)
    subprocess.run(["cwebp", "-quiet", "-q", "88", "-m", "6", "-sharp_yuv", png, "-o", f"{PUBLIC}/{a}_{g}.webp"], check=True)


with ThreadPoolExecutor(4) as pool:
    list(pool.map(encode, [(a, g) for a in out for g in range(GROUPS)]))
say("ranges", [round(r, 3) for r in ranges])

# ---------------------------------------------------------------- geometry
def yup(v):
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)


def arrays(o):
    me = tris(o.data)
    nl, nt = len(me.loops), len(me.loop_triangles)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    vi = np.empty(nl, np.int32); me.loops.foreach_get("vertex_index", vi)
    no = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get("vector", no); no = no.reshape(-1, 3)
    uv0 = np.empty(nl * 2, np.float32); me.uv_layers[0].data.foreach_get("uv", uv0); uv0 = uv0.reshape(-1, 2)
    uv1 = np.zeros((nl, 2), np.float32)
    if o["kind"] == "lm":
        t = np.empty(nl * 2, np.float32); me.uv_layers["lm"].data.foreach_get("uv", t); uv1 = t.reshape(-1, 2)
    c = np.zeros((nl, 4), np.float32)
    if o["kind"] == "vc":
        for g in range(GROUPS):
            q = vcol[g][o["voff"]:o["voff"] + len(me.vertices)]
            c[:, g] = np.cbrt(np.clip(q / ranges[g], 0, 1))[vi]
    ti = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get("loops", ti)
    return yup(co[vi]), yup(no), uv0, uv1, c, ti


def matkey(o):
    m = o.data.materials[0]
    return "img:" + m["img"] if m and m.get("img") else m.name


bins = {}
for o in ALL:
    bins.setdefault((matkey(o), o["kind"], o["atlas"] if o["kind"] == "lm" else "", o.get("mover", "")), []).append(o)
blob, meshes = bytearray(), []
for (mk, kind, atlas, mover), obs in sorted(bins.items()):
    P, N, A, B, C, I, base = [], [], [], [], [], [], 0
    for o in obs:
        p, n, a, b, c, t = arrays(o)
        P.append(p); N.append(n); A.append(a); B.append(b); C.append(c); I.append(t + base); base += len(p)
    P, N, A, B, C, I = map(np.concatenate, (P, N, A, B, C, I))
    lo_, hi_ = P.min(0), P.max(0)
    ex = np.maximum(hi_ - lo_, 1e-5)
    ulo, uhi = A.min(0), A.max(0)
    uex = np.maximum(uhi - ulo, 1e-6)
    qp = np.round((P - lo_) / ex * 65535).astype(np.uint16)
    qn = np.round(np.clip(N, -1, 1) * 127).astype(np.int8)
    qa = np.round((A - ulo) / uex * 65535).astype(np.uint16)
    qb = np.round(np.clip(B, 0, 1) * 65535).astype(np.uint16)
    qc = np.round(C * 255).astype(np.uint8)
    rows = np.concatenate([qp.view(np.uint8).reshape(len(P), -1), qn.view(np.uint8), qa.view(np.uint8).reshape(len(P), -1), qb.view(np.uint8).reshape(len(P), -1), qc], 1)
    _, first, inv = np.unique(rows, axis=0, return_index=True, return_inverse=True)
    # keep first-seen order so gzip sees coherent data
    order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order))
    first, idx = first[order], rank[inv.reshape(-1)][I]
    nv = len(first)
    e = dict(mat=mk, kind=kind, atlas=atlas, mover=mover, nv=nv, ni=len(idx), lo=lo_.round(5).tolist(), ex=ex.round(5).tolist(), ulo=ulo.round(5).tolist(), uex=uex.round(5).tolist())
    def put(key, arr):
        while len(blob) % 4:
            blob.append(0)
        e[key] = len(blob)
        blob.extend(arr.tobytes())
    put("p", np.concatenate([qp[first], np.zeros((nv, 1), np.uint16)], 1))
    put("n", np.concatenate([qn[first], np.zeros((nv, 1), np.int8)], 1))
    put("a", qa[first])
    if kind == "lm":
        put("b", qb[first])
    if kind == "vc":
        put("c", qc[first])
    e["wide"] = nv > 65535
    put("i", idx.astype(np.uint32 if nv > 65535 else np.uint16))
    meshes.append(e)
with open(f"{PUBLIC}/room.bin", "wb") as f:
    f.write(gzip.compress(bytes(blob), 9))

per = len(probes[0].data.vertices)
pr = [[round(float(pcol[g][i * per:(i + 1) * per].mean()), 4) for g in range(GROUPS)] for i in range(len(probes))]


def ybox(b):
    (x0, y0, z0_), (x1, y1, z1) = b
    return [[round(x0, 4), round(z0_, 4), round(-y1, 4)], [round(x1, 4), round(z1, 4), round(-y0, 4)]]


mats = {k: {kk: (list(vv) if isinstance(vv, tuple) else vv) for kk, vv in v.items()} for k, v in MATS.items()}
json.dump(dict(meshes=meshes, mats=mats, anchors={k: ybox(v) for k, v in ANCHORS.items()}, ranges=[round(r, 4) for r in ranges], curve=3,
               lights=[[round(p[0], 3), round(p[2], 3), round(-p[1], 3)] for p in LIGHT_POS],
               probes=dict(x=GX.round(3).tolist(), y=GZ.round(3).tolist(), z=(-GY).round(3).tolist(), v=pr)),
          open(f"{PUBLIC}/room.json", "w"), separators=(",", ":"))

# ---------------------------------------------------------------- colour textures
jobs = []


def webp(src, dst, size, q=82):
    jobs.append((src, dst, size, q))


def run_webp(job):
    src, dst, size, q = job
    tmp = f"{BUILD}/_{os.path.basename(dst)}.png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vf", f"scale={size}", tmp], check=True)
    subprocess.run(["cwebp", "-quiet", "-q", str(q), "-m", "6", "-sharp_yuv", tmp, "-o", dst], check=True)


for k in ("block", "floor", "ceiling", "wood", "cork", "metal", "card"):
    webp(f"{BUILD}/{k}.png", f"{PUBLIC}/{k}.webp", "1024:1024", 78)
for k in ("block", "floor", "ceiling", "wood", "metal", "cork"):
    webp(f"{BUILD}/{k}_n.png", f"{PUBLIC}/{k}_n.webp", "1024:1024" if k in ("block", "floor") else "512:512", 84)
webp(f"{BUILD}/papers.png", f"{PUBLIC}/papers.webp", "2048:2048", 86)
webp(f"{BUILD}/decals.png", f"{PUBLIC}/decals.webp", "2048:2048", 86)
webp(f"{BUILD}/phone_print.png", f"{PUBLIC}/phone_print.webp", "512:512", 86)
webp(IMAGES["poster_alone"], f"{PUBLIC}/poster_alone.webp", "768:-2", 82)
webp(IMAGES["poster_area"], f"{PUBLIC}/poster_area.webp", "512:-2", 82)
webp(IMAGES["poster_believe"], f"{PUBLIC}/poster_believe.webp", "512:-2", 82)
done = set()
for o in ALL:
    m = o.data.materials[0]
    if m and m.get("img") and m["img"] not in done:
        done.add(m["img"])
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        n = b.inputs["Base Color"]
        img = None
        stack = [n.links[0].from_node] if n.links else []
        while stack:
            q = stack.pop()
            if q.type == "TEX_IMAGE":
                img = q.image; break
            stack += [l.from_node for i in q.inputs for l in i.links]
        if img:
            p = f"{BUILD}/i_{m['img']}.png"
            img.file_format = "PNG"
            img.save(filepath=p)
            webp(p, f"{PUBLIC}/i_{m['img']}.webp", "1024:1024" if m["img"] in ("typewriter", "radio", "ufo") else "512:512", 80)
        else:
            say("no colour map for", m["img"])
with ThreadPoolExecutor(5) as pool:
    list(pool.map(run_webp, jobs))
say("done", len(meshes), "draws,", len(blob) // 1024, "KB raw,", os.path.getsize(f"{PUBLIC}/room.bin") // 1024, "KB gzip")
subprocess.run(["node", os.path.join(HERE, "pack.mjs")], check=True)   # smaller room.bin, small.bin for the first view
