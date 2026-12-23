"""Builds, bakes and exports the basement office.

    Blender -b --factory-startup -P room.py -- preview out.png     quick look
    Blender -b --factory-startup -P room.py -- bake [samples]      light groups and export

Z is up and the desk faces the back wall at +Y while building. The export swaps
to three.js axes. Light is baked in four groups so the site can switch each one:
0 ceiling panels, 1 desk lamp, 2 window, 3 projector screen.
"""
import bpy, bmesh, gzip, json, math, os, sys
import numpy as np
from mathutils import Matrix, Vector, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, "build")
PUBLIC = os.path.abspath(os.path.join(HERE, "../../public/room"))
CODE = os.environ.get("CODE_DIR", os.path.expanduser("~/Code"))
MODELS = f"{CODE}/taken-unreal/threejs/public/models"
TAKEN_TEX = f"{CODE}/taken-unreal/threejs/public/textures"
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["preview", "/tmp/room.png"]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
papers = json.load(open(f"{BUILD}/papers.json"))

# ---------------------------------------------------------------- materials
# name: map, metres per repeat, tint (linear), roughness, metalness
MATS = {
    "wall_hi": dict(map="block", tile=1.6, color=(0.74, 0.69, 0.57), rough=0.62),
    "wall_lo": dict(map="block", tile=1.6, color=(0.205, 0.265, 0.235), rough=0.42),
    "stripe": dict(color=(0.05, 0.06, 0.055), rough=0.4),
    "floor": dict(map="floor", tile=1.22, color=(1, 1, 1), rough=0.32),
    "ceiling": dict(map="ceiling", tile=0.6, color=(0.86, 0.84, 0.78), rough=0.95),
    "tbar": dict(color=(0.62, 0.61, 0.57), rough=0.5),
    "wood": dict(map="wood", tile=1.0, color=(1, 1, 1), rough=0.36),
    "wood_dark": dict(map="wood", tile=0.8, color=(0.42, 0.36, 0.33), rough=0.45),
    "olive": dict(map="metal", tile=0.9, color=(0.215, 0.24, 0.165), rough=0.44),
    "grey": dict(map="metal", tile=0.9, color=(0.30, 0.315, 0.295), rough=0.46),
    "steel": dict(map="metal", tile=0.6, color=(0.42, 0.42, 0.41), rough=0.36, metal=0.7),
    "chrome": dict(color=(0.60, 0.59, 0.56), rough=0.22, metal=1.0),
    "brass": dict(color=(0.52, 0.36, 0.15), rough=0.3, metal=1.0),
    "black": dict(color=(0.018, 0.018, 0.019), rough=0.42),
    "charcoal": dict(color=(0.055, 0.054, 0.052), rough=0.55),
    "beige": dict(color=(0.55, 0.50, 0.39), rough=0.55),
    "beige_dk": dict(color=(0.34, 0.31, 0.25), rough=0.55),
    "rubber": dict(color=(0.03, 0.03, 0.03), rough=0.8),
    "cork": dict(map="cork", tile=0.5, color=(1, 1, 1), rough=0.95),
    "card": dict(map="card", tile=0.4, color=(0.50, 0.37, 0.24), rough=0.9),
    "pipe": dict(map="metal", tile=0.7, color=(0.52, 0.49, 0.41), rough=0.5),
    "red": dict(color=(0.36, 0.022, 0.016), rough=0.42),
    "string": dict(color=(0.42, 0.012, 0.012), rough=0.9),
    "pencil": dict(color=(0.72, 0.42, 0.035), rough=0.45),
    "papers_edge": dict(color=(0.72, 0.69, 0.60), rough=0.9),
    "manila": dict(map="card", tile=0.4, color=(0.70, 0.55, 0.33), rough=0.85),
    "void": dict(color=(0.006, 0.006, 0.007), rough=1),
    "papers": dict(map="papers", atlas=True, color=(1, 1, 1), rough=0.8),
    "poster_alone": dict(map="poster_alone", atlas=True, color=(1, 1, 1), rough=0.6),
    "poster_believe": dict(map="poster_believe", atlas=True, color=(1, 1, 1), rough=0.45),
    "poster_area": dict(map="poster_area", atlas=True, color=(1, 1, 1), rough=0.6),
    "tw": dict(color=(0.115, 0.185, 0.175), rough=0.34),
    "tv_wood": dict(map="wood", tile=0.8, color=(0.78, 0.55, 0.42), rough=0.28),
    "decals": dict(map="decals", atlas=True, color=(1, 1, 1), rough=0.42),
    "vfd": dict(map="decals", atlas=True, color=(1, 1, 1), rough=0.3, emis=1.6),
    "phone_shell": dict(color=(0.013, 0.013, 0.014), rough=0.24),
    "phone_plate": dict(color=(0.030, 0.029, 0.028), rough=0.62),
    "phone_print": dict(map="phone_print", atlas=True, color=(1, 1, 1), rough=0.40),
    "cord": dict(color=(0.016, 0.016, 0.017), rough=0.46),
    "led_red": dict(color=(0.60, 0.030, 0.015), rough=0.25, emis=1.4),
    "led_green": dict(color=(0.050, 0.55, 0.09), rough=0.25, emis=1.4),
    "led_amber": dict(color=(0.65, 0.26, 0.015), rough=0.25, emis=1.4),
    "enamel": dict(color=(0.055, 0.12, 0.17), rough=0.16),
    "seeds": dict(color=(0.20, 0.165, 0.12), rough=0.6),
    # drawn live on the site
    "s_tv": dict(color=(0.02, 0.022, 0.02), rough=0.12, live=True),
    "s_pc": dict(color=(0.02, 0.022, 0.02), rough=0.12, live=True),
    "s_screen": dict(color=(0.80, 0.80, 0.78), rough=0.9, live=True),
    "s_window": dict(color=(0.02, 0.02, 0.03), rough=0.1, live=True),
    "s_door": dict(color=(0.5, 0.5, 0.45), rough=0.5, live=True),
    "s_panel": dict(color=(0.9, 0.9, 0.88), rough=0.7, live=True),
    "s_clock": dict(color=(0.8, 0.78, 0.7), rough=0.5, live=True),
    "s_lens": dict(color=(0.05, 0.05, 0.06), rough=0.1, live=True),
}
IMAGES = {k: f"{BUILD}/{k}.png" for k in ("block", "floor", "ceiling", "wood", "cork", "metal", "card", "papers", "decals", "phone_print")}
IMAGES |= {"poster_area": f"{TAKEN_TEX}/hf_poster_area51.webp", "poster_alone": f"{TAKEN_TEX}/hf_poster_notalone.webp", "poster_believe": f"{TAKEN_TEX}/hf_poster_believe.webp"}


def mat(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    d = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = d.get("rough", 0.5)
    b.inputs["Metallic"].default_value = d.get("metal", 0)
    if d.get("map"):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(IMAGES[d["map"]], check_existing=True)
        mx = nt.nodes.new("ShaderNodeVectorMath")
        mx.operation = "MULTIPLY"
        mx.inputs[1].default_value = d["color"]
        nt.links.new(t.outputs["Color"], mx.inputs[0])
        nt.links.new(mx.outputs[0], b.inputs["Base Color"])
    else:
        b.inputs["Base Color"].default_value = (*d["color"], 1)
    return m


# ---------------------------------------------------------------- geometry helpers
ALL = []          # every mesh that gets exported
ANCHORS = {}      # named boxes the site uses for clicks and cameras


def reg(o, kind="lm", atlas="props", mover=None, group=None):
    o["kind"], o["atlas"] = kind, atlas
    if mover:
        o["mover"] = mover
    if group:
        o["group"] = group
    ALL.append(o)
    return o


def link(name, me):
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o


def box_uv(o):
    """Project UV0 from the dominant axis in metres, so tiling textures keep one real scale."""
    me = o.data
    if not me.uv_layers:
        me.uv_layers.new(name="uv")
    uv = me.uv_layers[0].data
    mname = me.materials[0].name if me.materials else ""
    tile = MATS.get(mname, {}).get("tile", 1.0)
    for p in me.polygons:
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            u, v = ((c.y, c.z) if ax == 0 else (c.x, c.z) if ax == 1 else (c.x, c.y))
            uv[li].uv = (u / tile, v / tile)


def finish(o, material, bevel=0.0, seg=2, smooth=True, uv=True):
    o.data.materials.append(mat(material))
    if bevel:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=bevel, segments=seg, profile=0.6, affect="EDGES", clamp_overlap=True)
        bm.to_mesh(o.data)
        bm.free()
    if smooth:
        o.data.shade_smooth()
        o.data.set_sharp_from_angle(angle=math.radians(42))
    if uv:
        box_uv(o)
    return o


def box(name, size, loc, material, bevel=0.003, seg=1, **k):
    sx, sy, sz = (s / 2 for s in size)
    v = [(x * sx, y * sy, z * sz) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me = bpy.data.meshes.new(name)
    me.from_pydata([(a + loc[0], b + loc[1], c + loc[2]) for a, b, c in v], [], f)
    me.update()
    return reg(finish(link(name, me), material, bevel, seg), **k)


def quad(name, pts, material, uv=None, **k):
    me = bpy.data.meshes.new(name)
    me.from_pydata([Vector(p) for p in pts], [], [(0, 1, 2, 3)])
    me.update()
    o = finish(link(name, me), material, smooth=False)
    if uv:
        for i, t in enumerate(uv):
            o.data.uv_layers[0].data[i].uv = t
    return reg(o, **k)


def cyl(name, r, h, loc, material, axis="Z", seg=24, r2=None, bevel=0.0, **k):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if axis == "X":
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
    elif axis == "Y":
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(-math.pi / 2, 3, "X"))
    bmesh.ops.translate(bm, verts=bm.verts, vec=loc)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return reg(finish(link(name, me), material, bevel), **k)


def tube(name, pts, r, material, seg=8, **k):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = "3D", r, max(0, seg // 4 - 1)
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts):
        p.co = (*q, 1)
    tmp = link(name + "_c", cu)
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    me.materials.clear()
    return reg(finish(link(name, me), material), **k)


def paper(name, item, matrix, curl=0.004, material="papers", size=None, seg=6, scale=1.0, **k):
    """A sheet from the atlas with a slight curl, lying in the matrix's XY plane."""
    if material == "papers":
        r, S = papers["rects"][item], papers["size"]
        w, h = r["cm"][0] / 100 * scale, r["cm"][1] / 100 * scale
        u0, u1, v0, v1 = r["x"] / S, (r["x"] + r["w"]) / S, 1 - (r["y"] + r["h"]) / S, 1 - r["y"] / S
    else:
        (w, h), (u0, u1, v0, v1) = size, (0, 1, 0, 1)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("uv")
    n = seg
    rng = np.random.default_rng(abs(hash(name)) % 9999 if False else sum(map(ord, name)))
    a, b, c = rng.uniform(-1, 1, 3)
    vs = [[None] * (n + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        for j in range(n + 1):
            s, t = i / n - 0.5, j / n - 0.5
            z = curl * (1.6 * (s * s * 4) * (0.6 + 0.4 * a) * (0.5 - t) + 1.2 * (0.5 - t) ** 2 * (0.7 + 0.3 * b) + 0.5 * c * s * t)
            vs[i][j] = bm.verts.new((s * w, t * h, max(0, z) + 0.0008))
    for i in range(n):
        for j in range(n):
            f = bm.faces.new((vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1]))
            for l, (p, q) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                l[uvl].uv = (u0 + (u1 - u0) * p / n, v0 + (v1 - v0) * q / n)
    bm.transform(matrix)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = finish(link(name, me), material, uv=False)
    return reg(o, **k)


def place(o, loc=(0, 0, 0), rz=0.0, scale=1.0, pivot=(0, 0, 0)):
    """Rotate, scale and move a mesh, baking the transform into its vertices."""
    m = Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Scale(scale, 4) @ Matrix.Translation(-Vector(pivot))
    for x in (o if isinstance(o, (list, tuple)) else [o]):
        x.data.transform(m)
        x.data.update()
    return o


def anchor(name, objs=None, lo=None, hi=None, pad=0.0):
    if objs:
        pts = [x.matrix_world @ v.co for x in objs for v in x.data.vertices]
        lo = [min(p[i] for p in pts) - pad for i in range(3)]
        hi = [max(p[i] for p in pts) + pad for i in range(3)]
    ANCHORS[name] = (list(lo), list(hi))


def on_wall(x, z, y, ang=0.0):       # sheet on the back wall, facing the room (-Y)
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Rotation(ang, 4, "Z")


def on_left(y, z, x, ang=0.0):       # sheet on the left wall, facing +X
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Rotation(ang, 4, "Z")


def on_desk(x, y, z, ang=0.0):
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(ang, 4, "Z")


def imported(path, name, height=None, width=None, loc=(0, 0, 0), rz=0.0, **k):
    """Bring in one of the TAKEN props, sit it on loc, and bake light into its vertices."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    ms = [o for o in new if o.type == "MESH"]
    out = []
    for i, o in enumerate(ms):
        o.data.transform(o.matrix_world)
        o.parent = None
        o.matrix_world = Matrix()
        out.append(o)
    for o in new:
        if o not in ms:
            bpy.data.objects.remove(o)
    pts = np.array([v.co[:] for o in out for v in o.data.vertices])
    lo, hi = pts.min(0), pts.max(0)
    s = height / (hi[2] - lo[2]) if height else width / (hi[0] - lo[0]) if width else 1
    place(out, loc, rz, s, ((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
    for i, o in enumerate(out):
        o.name = name if len(out) == 1 else f"{name}_{i}"
        for m in o.data.materials:
            if m and not m.get("img"):
                m["img"] = name
        reg(o, kind="vc", **k)
    return out


# ---------------------------------------------------------------- the room
W0, W1, D0, D1, H = -2.7, 2.7, -2.1, 2.2, 2.62
BAND = 1.12
WX0, WX1, WZ0, WZ1 = -2.42, -1.18, 1.98, 2.42   # window opening
sh = dict(atlas="shell")

quad("floor", [(W0, D0, 0), (W1, D0, 0), (W1, D1, 0), (W0, D1, 0)], "floor", **sh)

# ceiling: one quad per tile run so the missing tile can be left out
HOLE = (-1.5, 0.9)
for i in range(9):
    for j in range(8):
        x, y = W0 + i * 0.6, D0 + j * 0.6
        y1 = min(y + 0.6, D1)
        if abs(x - HOLE[0]) < 0.01 and abs(y - HOLE[1]) < 0.01:
            continue
        if abs(x + 0.3) < 0.01 and 0.2 < y < 1.4 or abs(x - 0.9) < 0.01 and -1.6 < y < -0.4:
            continue
        o = quad(f"ceil_{i}_{j}", [(x, y1, H), (x + 0.6, y1, H), (x + 0.6, y, H), (x, y, H)], "ceiling", **sh)
        rot = (i * 7 + j * 3) % 4
        uv = [(0, 1), (1, 1), (1, 0), (0, 0)]
        for q in range(4):
            u, v = uv[(q + rot) % 4]
            o.data.uv_layers[0].data[q].uv = (u, v * (y1 - y) / 0.6)
for i in range(1, 9):
    box(f"tbx{i}", (0.024, D1 - D0, 0.012), (W0 + i * 0.6, (D0 + D1) / 2, H - 0.004), "tbar", 0, **sh)
for j in range(1, 8):
    box(f"tby{j}", (W1 - W0, 0.024, 0.012), (0, D0 + j * 0.6, H - 0.005), "tbar", 0, **sh)
hx, hy = HOLE
box("hole", (0.6, 0.6, 0.01), (hx + 0.3, hy + 0.3, H + 0.35), "void", 0, **sh)
for s, (cx, cy, sx, sy) in enumerate([(hx, hy + 0.3, 0.01, 0.6), (hx + 0.6, hy + 0.3, 0.01, 0.6), (hx + 0.3, hy, 0.6, 0.01), (hx + 0.3, hy + 0.6, 0.6, 0.01)]):
    box(f"hole{s}", (sx, sy, 0.36), (cx, cy, H + 0.18), "void", 0, **sh)
PANELS = [(0.0, 0.9), (1.2, -0.9)]
for i, (x, y) in enumerate(PANELS):
    quad(f"panel{i}", [(x - 0.29, y + 0.59, H - 0.006), (x + 0.29, y + 0.59, H - 0.006), (x + 0.29, y - 0.59, H - 0.006), (x - 0.29, y - 0.59, H - 0.006)],
         "s_panel", uv=[(0, 1), (1, 1), (1, 0), (0, 0)], mover=f"panel{i}", **sh)


def wall(name, a, b, z0, z1, m):
    """Vertical quad from a to b (xy), wound to face the room."""
    quad(name, [(*a, z0), (*b, z0), (*b, z1), (*a, z1)], m, **sh)


for tag, a, b in (("left", (W0, D0), (W0, D1)), ("right", (W1, D1), (W1, D0)), ("front", (W1, D0), (W0, D0))):
    wall(f"{tag}_lo", a, b, 0, BAND, "wall_lo")
    wall(f"{tag}_hi", a, b, BAND, H, "wall_hi")
wall("back_lo", (W0, D1), (W1, D1), 0, BAND, "wall_lo")
wall("back_a", (W0, D1), (WX0, D1), BAND, H, "wall_hi")
wall("back_b", (WX0, D1), (WX1, D1), BAND, WZ0, "wall_hi")
wall("back_c", (WX0, D1), (WX1, D1), WZ1, H, "wall_hi")
wall("back_d", (WX1, D1), (W1, D1), BAND, H, "wall_hi")
for o in [x for x in ALL if x.name.split("_")[0] in ("left", "right", "front", "back")]:
    # quads are built facing inwards; flip any that are not
    n = o.data.polygons[0].normal
    c = o.data.polygons[0].center
    if n.dot(Vector((0, 0, c.z)) - c) < 0:
        o.data.flip_normals()
for n, sx, sy, x, y in (("l", 0.012, D1 - D0, W0, 0.05), ("r", 0.012, D1 - D0, W1, 0.05), ("b", W1 - W0, 0.012, 0, D1), ("f", W1 - W0, 0.012, 0, D0)):
    box(f"stripe_{n}", (sx, sy, 0.035), (x, y, BAND), "stripe", 0.002, **sh)
    box(f"skirt_{n}", (sx * 1.6 if sx < 1 else sx, sy * 1.6 if sy < 1 else sy, 0.10), (x, y, 0.05), "rubber", 0.003, **sh)

# street-level window, recessed, with bars
RY = D1 + 0.30
cx, cz = (WX0 + WX1) / 2, (WZ0 + WZ1) / 2
quad("sill", [(WX0, D1, WZ0), (WX1, D1, WZ0), (WX1, RY, WZ0), (WX0, RY, WZ0)], "wall_hi", **sh)
quad("lintel", [(WX0, RY, WZ1), (WX1, RY, WZ1), (WX1, D1, WZ1), (WX0, D1, WZ1)], "wall_hi", **sh)
quad("jamb0", [(WX0, D1, WZ0), (WX0, RY, WZ0), (WX0, RY, WZ1), (WX0, D1, WZ1)], "wall_hi", **sh)
quad("jamb1", [(WX1, RY, WZ0), (WX1, D1, WZ0), (WX1, D1, WZ1), (WX1, RY, WZ1)], "wall_hi", **sh)
pane = quad("window", [(WX0, RY - 0.02, WZ0), (WX1, RY - 0.02, WZ0), (WX1, RY - 0.02, WZ1), (WX0, RY - 0.02, WZ1)], "s_window", uv=[(0, 0), (1, 0), (1, 1), (0, 1)], mover="window")
for x in (WX0 + 0.02, cx, WX1 - 0.02):
    box(f"mull{x:.2f}", (0.035, 0.04, WZ1 - WZ0), (x, RY - 0.05, cz), "charcoal", 0.004)
for z in (WZ0 + 0.018, WZ1 - 0.018):
    box(f"rail{z:.2f}", (WX1 - WX0, 0.04, 0.035), (cx, RY - 0.05, z), "charcoal", 0.004)
for i in range(7):
    cyl(f"bar{i}", 0.008, WZ1 - WZ0, (WX0 + 0.12 + i * (WX1 - WX0 - 0.24) / 6, D1 + 0.09, cz), "charcoal", seg=8)
anchor("window", lo=(WX0, D1 - 0.02, WZ0), hi=(WX1, RY, WZ1))

# pipes
for i, (z, r) in enumerate(((2.50, 0.034), (2.40, 0.022))):
    cyl(f"pipe{i}", r, W1 + 1.06, ((W1 - 1.06) / 2, 2.13, z), "pipe", "X", 14)
    for x in (-0.6, 0.75, 2.0):
        cyl(f"clamp{i}{x}", r + 0.007, 0.03, (x, 2.13, z), "steel", "X", 14)
cyl("pipe_v", 0.034, 2.5, (2.6, 2.10, 1.25), "pipe", seg=14)
cyl("pipe_e", 0.05, 0.07, (2.6, 2.10, 2.47), "pipe", seg=14)
cyl("valve", 0.055, 0.014, (2.6, 2.03, 1.42), "red", "Y", 16, bevel=0.004)
cyl("valve_s", 0.012, 0.08, (2.6, 2.06, 1.42), "steel", "Y", 8)

# ---------------------------------------------------------------- filing cabinets
CABW, CABD, CABH = 0.455, 0.66, 1.33
DH = (CABH - 0.09) / 4
CAB = [(-2.42, 1.86), (-1.935, 1.86)]
FOLDERS = [3, 3, 4, 2, 3, 2, 1, 1]
for c, (x, y) in enumerate(CAB):
    fy = y - CABD / 2
    parts = [
        box(f"cab{c}_l", (0.012, CABD, CABH), (x - CABW / 2 + 0.006, y, CABH / 2), "olive", 0.003),
        box(f"cab{c}_r", (0.012, CABD, CABH), (x + CABW / 2 - 0.006, y, CABH / 2), "olive", 0.003),
        box(f"cab{c}_t", (CABW, CABD, 0.03), (x, y, CABH - 0.015), "olive", 0.004),
        box(f"cab{c}_b", (CABW, CABD, 0.05), (x, y, 0.025), "olive", 0.004),
        box(f"cab{c}_k", (CABW, 0.012, CABH), (x, y + CABD / 2 - 0.006, CABH / 2), "olive", 0.002),
    ]
    for r in range(1, 4):
        parts.append(box(f"cab{c}_s{r}", (CABW - 0.02, 0.02, 0.012), (x, fy + 0.02, 0.05 + r * DH), "olive", 0.002))
    anchor(f"cabinet{c}", parts)
    for r in range(4):
        idx = c * 4 + r
        z = 0.05 + (3 - r + 0.5) * DH
        g = f"drawer{idx}"
        dw, dd, dz = CABW - 0.032, CABD - 0.05, DH - 0.014
        ps = [
            box(g + "_f", (dw, 0.022, dz), (x, fy + 0.004, z), "olive", 0.005, 2, mover=g),
            box(g + "_b", (dw - 0.03, dd, 0.008), (x, fy + dd / 2, z - dz / 2 + 0.02), "steel", 0, mover=g),
            box(g + "_l", (0.008, dd, dz * 0.62), (x - dw / 2 + 0.02, fy + dd / 2, z - dz * 0.12), "steel", 0, mover=g),
            box(g + "_r", (0.008, dd, dz * 0.62), (x + dw / 2 - 0.02, fy + dd / 2, z - dz * 0.12), "steel", 0, mover=g),
            box(g + "_k", (dw - 0.03, 0.008, dz * 0.62), (x, fy + dd, z - dz * 0.12), "steel", 0, mover=g),
            box(g + "_h", (0.11, 0.022, 0.016), (x, fy - 0.026, z - 0.058), "chrome", 0.006, 2, mover=g),
            box(g + "_h1", (0.012, 0.03, 0.016), (x - 0.048, fy - 0.016, z - 0.058), "chrome", 0.003, mover=g),
            box(g + "_h2", (0.012, 0.03, 0.016), (x + 0.048, fy - 0.016, z - 0.058), "chrome", 0.003, mover=g),
            box(g + "_m", (0.105, 0.006, 0.062), (x, fy - 0.0085, z + 0.045), "chrome", 0.002, mover=g),
            paper(g + "_p", f"drawer{idx}", on_wall(x, z + 0.045, fy - 0.0118), 0, seg=1, mover=g),
        ]
        n = FOLDERS[idx]
        base = z - dz / 2 + 0.026
        for f in range(-1, n * 3 + 1):
            named = f % 3 == 1 and 0 <= f < n * 3
            fyy = fy + 0.055 + (f + 1) * (0.30 / (n * 3 + 1))
            hh = 0.222 if named else 0.205 + 0.008 * ((f * 7) % 3)
            q = [box(f"{g}_f{f}_b", (dw - 0.055, 0.0022, hh), (0, 0, hh / 2), "manila", 0, mover=g)]
            if named:
                k = f // 3
                tx_ = (-0.115, 0.0, 0.115, -0.06)[k] if n > 1 else 0
                q.append(box(f"{g}_t{f}_b", (0.118, 0.0024, 0.032), (tx_, 0, hh + 0.014), "manila", 0, mover=g))
            else:
                q.append(box(f"{g}_p{f}_b", (dw - 0.085, 0.004, hh - 0.012), (0.004, 0.004, hh / 2 + 0.010), "papers_edge", 0, mover=g))
            for o in q:
                o.data.transform(Matrix.Translation((x, fyy, base)) @ Matrix.Rotation(math.radians(-7), 4, "X"))
            if named:
                anchor(f"folder{idx}_{f // 3}", q)
            ps += q
        if idx == 7:
            ps.append(box(g + "_hasp", (0.05, 0.012, 0.10), (x + 0.135, fy - 0.012, z + 0.05), "steel", 0.003, mover=g))
            ps.append(box(g + "_lock", (0.062, 0.030, 0.058), (x + 0.135, fy - 0.034, z + 0.012), "brass", 0.007, 2, mover=g))
            arc = [(x + 0.135 + 0.021 * math.cos(t), fy - 0.034, z + 0.04 + 0.030 * math.sin(t)) for t in np.linspace(0, math.pi, 9)]
            ps.append(tube(g + "_shk", arc, 0.0042, "chrome", mover=g))
        anchor(g, ps)
box("ctop_box", (0.33, 0.40, 0.22), (-2.44, 1.90, CABH + 0.11), "card", 0.004)
box("ctop_lid", (0.345, 0.415, 0.05), (-2.44, 1.90, CABH + 0.205), "card", 0.004)
paper("ctop_lab", "boxA", on_wall(-2.44, CABH + 0.10, 1.90 - 0.2015), 0, seg=1)
radio = imported(f"{MODELS}/interior/int_service_radio_console.glb", "radio", width=0.36, loc=(-1.93, 1.86, CABH))
anchor("radio", radio)

# ---------------------------------------------------------------- corkboard
BX0, BX1, BZ0, BZ1 = -1.0, 0.66, 1.20, 2.22
box("cork", (BX1 - BX0, 0.012, BZ1 - BZ0), ((BX0 + BX1) / 2, D1 - 0.012, (BZ0 + BZ1) / 2), "cork", 0)
for n, sz, lc in (("t", (BX1 - BX0 + 0.05, 0.03, 0.035), ((BX0 + BX1) / 2, D1 - 0.015, BZ1)), ("b", (BX1 - BX0 + 0.05, 0.03, 0.035), ((BX0 + BX1) / 2, D1 - 0.015, BZ0)),
                  ("l", (0.035, 0.03, BZ1 - BZ0), (BX0, D1 - 0.015, (BZ0 + BZ1) / 2)), ("r", (0.035, 0.03, BZ1 - BZ0), (BX1, D1 - 0.015, (BZ0 + BZ1) / 2))):
    box("cork_" + n, sz, lc, "wood_dark", 0.004)
anchor("board", lo=(BX0, D1 - 0.05, BZ0), hi=(BX1, D1, BZ1))
BY = D1 - 0.020
PS = 1.22
PINS = [  # item, x from left, z from bottom, tilt, layer
    ("map", 0.93, 0.50, 0.03, 0), ("clip7b", 0.42, 0.585, -0.03, 0), ("portrait", 0.715, 0.815, 0.02, 2), ("card2003", 0.135, 0.90, 0.04, 1),
    ("card2006", 0.125, 0.665, -0.05, 1), ("card2014", 0.135, 0.415, 0.03, 1), ("card2022", 0.335, 0.265, 0.05, 2),
    ("postcard", 0.60, 0.205, -0.04, 1), ("taken", 1.19, 0.83, 0.05, 1), ("saturn", 1.485, 0.79, -0.05, 1), ("kumite", 1.50, 0.40, 0.04, 1),
    ("stickyq", 0.955, 0.905, -0.08, 2), ("stickycall", 1.27, 0.395, 0.06, 2), ("stickytv", 0.835, 0.115, -0.05, 2),
    ("clipfarm", 1.235, 0.615, -0.04, 1), ("clipsolar", 1.51, 0.60, 0.03, 0), ("clipdave", 1.44, 0.20, -0.05, 1), ("sums", 0.135, 0.155, 0.06, 1), ("ufo1", 1.09, 0.175, 0.05, 1),
]
pin_at = {}
for item, px, pz, ang, layer in PINS:
    r = papers["rects"][item]["cm"]
    x, z, y = BX0 + px, BZ0 + pz, BY - layer * 0.0035
    o = paper("b_" + item, item, on_wall(x, z, y, ang), 0.010 if item != "map" else 0.005, scale=PS)
    anchor("pin_" + item, [o])
    if not item.startswith("sticky"):
        t = (x - math.sin(ang) * r[1] / 200 * PS, z + r[1] / 200 * PS - 0.014)
        pin_at[item] = (t[0], y - 0.016, t[1])
        cyl("pin_" + item, 0.0055, 0.010, (t[0], y - 0.011, t[1]), "red", "Y", 10, 0.0042, bevel=0.0015)
for i, (a, b) in enumerate([("card2003", "card2006"), ("card2006", "card2014"), ("card2014", "clip7b"), ("clip7b", "portrait"), ("portrait", "taken"),
                            ("taken", "saturn"), ("clipdave", "kumite"), ("portrait", "postcard"), ("card2022", "clip7b"), ("portrait", "map"), ("map", "clipfarm"), ("clipfarm", "taken"), ("clipsolar", "saturn"), ("sums", "clip7b"), ("map", "ufo1")]):
    p, q = Vector(pin_at[a]), Vector(pin_at[b])
    sag = 0.012 + 0.02 * (p - q).length
    tube(f"str{i}", [p.lerp(q, t) + Vector((0, -0.002, -sag * 4 * t * (1 - t))) for t in np.linspace(0, 1, 9)], 0.0011, "string", 4)

# posters
PX, PZ, PW, PH = 1.15, 1.70, 0.60, 0.894
poster = paper("poster", None, on_wall(PX, PZ, D1 - 0.003, 0.012), 0.012, "poster_alone", (PW, PH), 10, mover="poster")
anchor("poster", [poster])
# what the poster hides: a knocked-out block
box("nook", (0.26, 0.01, 0.17), (PX, D1 + 0.0042, PZ - 0.02), "void", 0)
b2 = paper("believe", None, on_wall(2.12, 1.80, D1 - 0.003, -0.02), 0.010, "poster_believe", (0.44, 0.656), 8)
anchor("believe", [b2])
clock = [cyl("clock_rim", 0.165, 0.045, (1.70, D1 - 0.022, 2.06), "charcoal", "Y", 40, bevel=0.006)]
_n = 48
_c = [(math.cos(i / _n * 2 * math.pi), math.sin(i / _n * 2 * math.pi)) for i in range(_n)]
_me = bpy.data.meshes.new("clock")
_me.from_pydata([(1.70 + 0.152 * a, D1 - 0.0455, 2.06 + 0.152 * b) for a, b in _c], [], [list(range(_n))])
_me.update()
face = finish(link("clock", _me), "s_clock", smooth=False)
for i, (a, b) in enumerate(_c):
    face.data.uv_layers[0].data[i].uv = (0.5 + a / 2, 0.5 + b / 2)
reg(face, mover="clock")
anchor("clock", clock)

# ---------------------------------------------------------------- desk
DX0, DX1, DY0, DY1, DT = -0.95, 0.95, 1.20, 2.00, 0.76
box("desk_top", (DX1 - DX0, DY1 - DY0, 0.038), (0, (DY0 + DY1) / 2, DT - 0.019), "wood", 0.006, 2)
box("desk_edge", (DX1 - DX0 + 0.006, DY1 - DY0 + 0.006, 0.014), (0, (DY0 + DY1) / 2, DT - 0.045), "chrome", 0.003)
PED = 0.42
for s, x in (("l", DX0 + PED / 2 + 0.01), ("r", DX1 - PED / 2 - 0.01)):
    open_top = s == "r"
    zt = DT - 0.052
    box(f"ped_{s}1", (0.012, 0.74, zt - 0.10), (x - PED / 2 + 0.006, 1.60, 0.10 + (zt - 0.10) / 2), "grey", 0.002)
    box(f"ped_{s}2", (0.012, 0.74, zt - 0.10), (x + PED / 2 - 0.006, 1.60, 0.10 + (zt - 0.10) / 2), "grey", 0.002)
    box(f"ped_{s}3", (PED, 0.012, zt - 0.10), (x, 1.965, 0.10 + (zt - 0.10) / 2), "grey", 0.002)
    box(f"ped_{s}4", (PED, 0.74, 0.012), (x, 1.60, 0.106), "grey", 0.002)
    for lx in (-1, 1):
        for ly in (1.27, 1.93):
            box(f"leg_{s}{lx}{ly}", (0.045, 0.045, 0.10), (x + lx * (PED / 2 - 0.03), ly, 0.05), "charcoal", 0.003)
    zz = zt
    for i, dh in enumerate((0.15, 0.19, 0.25)):
        z = zz - dh / 2
        g = "deskdrawer" if (open_top and i == 0) else None
        fy = 1.232
        ps = [box(f"dd_{s}{i}", (PED - 0.022, 0.02, dh - 0.010), (x, fy, z), "grey", 0.005, 2, mover=g),
              box(f"dd_{s}{i}h", (0.13, 0.016, 0.014), (x, fy - 0.022, z + dh * 0.12), "chrome", 0.005, 2, mover=g),
              box(f"dd_{s}{i}h1", (0.01, 0.02, 0.012), (x - 0.055, fy - 0.014, z + dh * 0.12), "chrome", 0.002, mover=g),
              box(f"dd_{s}{i}h2", (0.01, 0.02, 0.012), (x + 0.055, fy - 0.014, z + dh * 0.12), "chrome", 0.002, mover=g)]
        if g:
            w, d = PED - 0.05, 0.56
            ps += [box("ddb", (w, d, 0.006), (x, fy + d / 2, z - dh / 2 + 0.018), "steel", 0, mover=g),
                   box("ddl", (0.006, d, dh * 0.6), (x - w / 2, fy + d / 2, z - 0.012), "steel", 0, mover=g),
                   box("ddr", (0.006, d, dh * 0.6), (x + w / 2, fy + d / 2, z - 0.012), "steel", 0, mover=g),
                   box("ddk", (w, 0.006, dh * 0.6), (x, fy + d, z - 0.012), "steel", 0, mover=g),
                   paper("dd_page", "page2", on_desk(x - 0.05, fy + 0.30, z - dh / 2 + 0.022, 0.2), 0.002, mover=g)]
            anchor("deskdrawer", ps)
            TORCH = (x + 0.02, fy + 0.13, z - dh / 2 + 0.040)
        zz -= dh
box("modesty", (1.06, 0.012, 0.42), (0, 1.93, 0.48), "grey", 0.002)
box("kneedrawer", (1.02, 0.02, 0.07), (0, 1.236, DT - 0.09), "grey", 0.004)

# UV torch in the drawer
tx, ty, tz = TORCH
torch = [cyl("t_body", 0.0135, 0.115, (tx, ty, tz), "black", "X", 16, bevel=0.002, mover="torch", kind="probe"),
         cyl("t_head", 0.021, 0.040, (tx + 0.076, ty, tz), "black", "X", 18, 0.0175, bevel=0.002, mover="torch", kind="probe"),
         cyl("t_ring", 0.0215, 0.006, (tx + 0.094, ty, tz), "chrome", "X", 18, mover="torch", kind="probe"),
         cyl("t_lens", 0.018, 0.004, (tx + 0.096, ty, tz), "s_lens", "X", 18, mover="torch", kind="probe")]
anchor("torch", torch, pad=0.02)

# ---------------------------------------------------------------- on the desk
lamp = imported(f"{MODELS}/interior/int_fixture_desk_lamp_green.glb", "lamp", height=0.40, loc=(-0.72, 1.76, DT), rz=0.10)
anchor("lamp", lamp)
exec(compile(open(os.path.join(HERE, "machines.py")).read(), "machines.py", "exec"))
mug = imported(f"{MODELS}/interior/int_stock_mug.glb", "mug", height=0.095, loc=(-0.80, 1.44, DT), rz=2.4)
anchor("mug", mug)
prof = [(0.0, 0.004), (0.030, 0.004), (0.047, 0.018), (0.058, 0.040), (0.062, 0.040), (0.052, 0.014), (0.034, 0.0), (0.0, 0.0)]
bm = bmesh.new()
rings = [[bm.verts.new((r_ * math.cos(t), r_ * math.sin(t), z_)) for t in np.linspace(0, 2 * math.pi, 36, endpoint=False)] for r_, z_ in prof[1:-1]]
for a_, b_ in zip(rings, rings[1:]):
    for i in range(36):
        bm.faces.new((a_[i], a_[(i + 1) % 36], b_[(i + 1) % 36], b_[i]))
bm.faces.new(rings[0]); bm.faces.new(rings[-1][::-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new("bowl"); bm.to_mesh(me); bm.free()
ash = [reg(finish(link("bowl", me), "enamel"), kind="vc")]
place(ash, (-0.70, 1.305, DT))
rs = np.random.default_rng(5)
seeds = []
for i in range(60):
    a, r = rs.uniform(0, 6.28), 0.044 * math.sqrt(rs.uniform())
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.0056)
    bm.transform(Matrix.Translation((-0.70 + r * math.cos(a), 1.305 + r * math.sin(a), DT + 0.016 + 5.5 * r * r + rs.uniform(0, 0.013))) @ Euler((rs.uniform(-0.5, 0.5), rs.uniform(-0.5, 0.5), rs.uniform(0, 6))).to_matrix().to_4x4() @ Matrix.Diagonal((1.1, 0.55, 0.36, 1)))
    me = bpy.data.meshes.new("seed")
    bm.to_mesh(me); bm.free()
    seeds.append(reg(finish(link(f"seed{i}", me), "seeds"), kind="vc"))
anchor("seeds", ash)

# rolodex
rl = [box("ro_b", (0.15, 0.11, 0.018), (0, 0, 0.009), "charcoal", 0.004), box("ro_l", (0.006, 0.05, 0.08), (-0.066, 0, 0.05), "charcoal", 0.002), box("ro_r", (0.006, 0.05, 0.08), (0.066, 0, 0.05), "charcoal", 0.002),
      cyl("ro_k", 0.013, 0.02, (0.08, 0, 0.07), "charcoal", "X", 14)]
for i in range(26):
    a = math.radians(-52 + i * 11.2)
    c = box(f"ro_c{i}", (0.104, 0.0012, 0.056), (0, 0, 0.040), "manila" if i % 5 else "red", 0)
    c.data.transform(Matrix.Translation((0, 0, 0.07)) @ Matrix.Rotation(a, 4, "X"))
    rl.append(c)
place(rl, (0.845, 1.375, DT), -0.34)
anchor("rolodex", rl)

# pencils in a tin
cx_, cy_ = -0.075, 1.80
cup = [cyl("tin", 0.036, 0.10, (cx_, cy_, DT + 0.05), "steel", seg=24, bevel=0.002)]
for i in range(9):
    a = i * 2.4
    o = cyl(f"pencil{i}", 0.0036, 0.18, (0, 0, 0.09), "pencil", seg=6)
    o.data.transform(Matrix.Translation((cx_ + 0.020 * math.cos(a), cy_ + 0.020 * math.sin(a), DT + 0.012 + (i % 3) * 0.004)) @ Euler((0.17 * math.sin(a) * -1, 0.17 * math.cos(a), 0)).to_matrix().to_4x4())
    cup.append(o)
anchor("pencils", cup)

memo = paper("memo", "memo", on_desk(-0.085, 1.335, DT, 0.13), 0.004)
paper("memo2", "page2", on_desk(-0.115, 1.35, DT - 0.0004, -0.06), 0.002)
legal = paper("legal", "legal", on_desk(0.615, 1.365, DT + 0.006, -0.10), 0.003)
box("legal_b", (0.21, 0.297, 0.006), (0, 0, 0.003), "manila", 0)
place(ALL[-1], (0.615, 1.365, DT), -0.10)
anchor("memo", [memo]); anchor("legal", [legal])
np_ = [box("plate_b", (0.25, 0.045, 0.012), (0, 0, 0.006), "brass", 0.003), paper("plate", "nameplate", Matrix.Translation((0, -0.004, 0.038)) @ Matrix.Rotation(math.radians(76), 4, "X"), 0, seg=1), box("plate_k", (0.236, 0.006, 0.052), (0, 0.006, 0.036), "wood_dark", 0.002)]
place(np_, (0.555, 1.80, DT), -0.12)
# the research file, always out on the desk
f_ = [box("file", (0.24, 0.315, 0.006), (0, 0, 0.004), "manila", 0.002), box("file_t", (0.08, 0.02, 0.002), (0.06, 0.163, 0.004), "manila", 0)]
place(f_, (-0.545, 1.325, DT - 0.001), 0.16)

# ---------------------------------------------------------------- projector and screen
SY0, SY1, SZ0, SZ1 = -0.62, 0.98, 0.98, 2.18
SX = W1 - 0.05
scr = quad("screen", [(SX, SY1, SZ0), (SX, SY0, SZ0), (SX, SY0, SZ1), (SX, SY1, SZ1)], "s_screen", uv=[(0, 0), (1, 0), (1, 1), (0, 1)], mover="screen")
for n, y, z, sy, sz in (("t", 0.18, SZ1 + 0.02, 1.70, 0.04), ("b", 0.18, SZ0 - 0.02, 1.70, 0.04), ("l", SY1 + 0.025, 1.58, 0.05, 1.28), ("r", SY0 - 0.025, 1.58, 0.05, 1.28)):
    box("scr_" + n, (0.004, sy, sz), (SX, y, z), "black", 0)
cyl("scr_tube", 0.035, 1.78, (W1 - 0.05, 0.18, SZ1 + 0.075), "steel", "Y", 18, bevel=0.003)
cyl("scr_rod", 0.012, 1.74, (SX, 0.18, SZ0 - 0.045), "charcoal", "Y", 10)
anchor("screen", [scr])
PJ = (-2.22, 0.18)
cart = [box(f"cart{z}", (0.48, 0.62, 0.022), (PJ[0], PJ[1], z), "steel", 0.004) for z in (0.22, 0.86)]
for sx in (-1, 1):
    for sy in (-1, 1):
        cart.append(box(f"cartl{sx}{sy}", (0.024, 0.024, 0.80), (PJ[0] + sx * 0.225, PJ[1] + sy * 0.295, 0.47), "steel", 0.003))
        cart.append(cyl(f"cartw{sx}{sy}", 0.034, 0.02, (PJ[0] + sx * 0.225, PJ[1] + sy * 0.295, 0.035), "rubber", "Y", 14))
z0 = 0.871
pj = [box("pj_b", (0.30, 0.27, 0.105), (0, 0, 0.068), "charcoal", 0.012, 2), box("pj_t", (0.27, 0.24, 0.012), (0, 0, 0.126), "steel", 0.004), box("pj_f", (0.26, 0.23, 0.015), (0, 0, 0.008), "black", 0.003),
      cyl("pj_l", 0.031, 0.10, (0.185, 0, 0.074), "black", "X", 24, bevel=0.003), cyl("pj_l2", 0.036, 0.02, (0.225, 0, 0.074), "steel", "X", 24, bevel=0.002)]
for i in range(9):
    pj.append(box(f"pj_v{i}", (0.10, 0.003, 0.055), (-0.06 + 0.0, -0.1365, 0.068), "black", 0) if i == 0 else box(f"pj_v{i}", (0.004, 0.004, 0.050), (-0.10 + i * 0.012, -0.1385, 0.068), "steel", 0))
lens = cyl("pj_lens", 0.026, 0.004, (0.235, 0, 0.074), "s_lens", "X", 24, mover="lens")
car = [cyl("car", 0.115, 0.045, (-0.02, 0, 0.158), "black", seg=40, bevel=0.003, mover="carousel"), cyl("car_h", 0.030, 0.012, (-0.02, 0, 0.185), "steel", seg=20, bevel=0.002, mover="carousel")]
for i in range(40):
    a = i / 40 * 2 * math.pi
    s = box(f"car_s{i}", (0.040, 0.0028, 0.012), (0.088, 0, 0.184), "beige" if i % 9 else "red", 0, mover="carousel")
    s.data.transform(Matrix.Translation((-0.02, 0, 0)) @ Matrix.Rotation(a, 4, "Z"))
    car.append(s)
for o in pj + car + [lens]:
    o.data.transform(Matrix.Rotation(math.radians(-5.2), 4, "Y"))
place(pj + car + [lens], (PJ[0], PJ[1], z0 + 0.02))
anchor("projector", pj + car)
box("pj_wedge", (0.05, 0.2, 0.03), (PJ[0] + 0.10, PJ[1], z0 + 0.016), "card", 0)
box("slides_box", (0.30, 0.34, 0.11), (PJ[0], PJ[1], 0.29), "card", 0.004)

# ---------------------------------------------------------------- left wall
for i, (it, y, z, a) in enumerate((("ufo2", 1.17, 1.70, -0.05), ("ufo3", 0.95, 1.55, -0.03), ("ufo4", 1.19, 1.47, 0.05))):
    paper(it, it, on_left(y, z, W0 + 0.004, a), 0.010)
anchor("photos", lo=(W0, 0.80, 1.38), hi=(W0 + 0.03, 1.30, 1.87))
paper("calendar", "calendar", on_left(0.20, 1.72, W0 + 0.004, 0.0), 0.006)
BSY0, BSY1, BSH, BSDp = -1.86, -0.86, 1.95, 0.30
bs = [box("bs_l", (BSDp, 0.025, BSH), (W0 + BSDp / 2, BSY0, BSH / 2), "wood_dark", 0.003), box("bs_r", (BSDp, 0.025, BSH), (W0 + BSDp / 2, BSY1, BSH / 2), "wood_dark", 0.003), box("bs_k", (0.01, BSY1 - BSY0, BSH), (W0 + 0.01, (BSY0 + BSY1) / 2, BSH / 2), "wood_dark", 0)]
SHELF = [0.06, 0.44, 0.82, 1.20, 1.58, 1.93]
for i, z in enumerate(SHELF):
    bs.append(box(f"bs_s{i}", (BSDp, BSY1 - BSY0, 0.025), (W0 + BSDp / 2, (BSY0 + BSY1) / 2, z), "wood_dark", 0.003))
brs = np.random.default_rng(11)
bk = 0
for si in range(1, 5):
    y = BSY0 + 0.03
    while y < BSY1 - (0.30 if si in (2, 4) else 0.10):
        t, h, d = 0.034, 0.215, brs.uniform(0.15, 0.19)
        lean = 0
        z = SHELF[si] + 0.013
        if brs.uniform() < 0.62:
            r, S = papers["rects"][f"book{bk % 10}"], papers["size"]
            u0, u1, v0, v1 = r["x"] / S, (r["x"] + r["w"]) / S, 1 - (r["y"] + r["h"]) / S, 1 - r["y"] / S
            b = box(f"bk{bk}", (d, t - 0.001, h), (W0 + 0.05 + d / 2, y + t / 2, z + h / 2), "papers", 0)
            for p in b.data.polygons:
                spine = p.normal.x > 0.9
                for li in p.loop_indices:
                    c = b.data.vertices[b.data.loops[li].vertex_index].co
                    fu, fv = (c.z - z) / h, (c.y - y) / t
                    b.data.uv_layers[0].data[li].uv = (u1 - (u1 - u0) * fu, v0 + (v1 - v0) * (1 - fv)) if spine else (u0 + 0.004 + 0.001 * fu, v0 + 0.012 + 0.001 * fv)
            bk += 1
            y += t
        else:
            t2 = float(brs.uniform(0.05, 0.072))
            box(f"bind{si}{y:.2f}", (0.24, t2 - 0.003, 0.27), (W0 + 0.05 + 0.12, y + t2 / 2, z + 0.135), str(brs.choice(["charcoal", "olive", "manila", "grey", "red"])), 0.004)
            y += t2
anchor("books", bs)
box("bs_box", (0.26, 0.26, 0.20), (W0 + 0.15, -1.02, SHELF[4] + 0.113), "card", 0.004)
paper("bs_lab", "boxD", on_left(-1.02, SHELF[4] + 0.11, W0 + 0.2805), 0, seg=1)
fig = imported(f"{MODELS}/hf_alien_figurine.glb", "figurine", height=0.26, loc=(W0 + 0.17, -1.02, SHELF[2] + 0.013), rz=0, mover="figurine")
for o in fig:
    o["kind"] = "probe"
anchor("figurine", fig)

# ---------------------------------------------------------------- door
DY0_, DY1_, DHH = -1.80, -0.92, 2.04
dcy = (DY0_ + DY1_) / 2
for n, sy, sz, y, z in (("l", 0.09, DHH + 0.09, DY1_ + 0.045, (DHH + 0.09) / 2), ("r", 0.09, DHH + 0.09, DY0_ - 0.045, (DHH + 0.09) / 2), ("t", DY1_ - DY0_, 0.09, dcy, DHH + 0.045)):
    box("df_" + n, (0.06, sy, sz), (W1 - 0.01, y, z), "wood_dark", 0.006)
dw = DY1_ - DY0_
for n, sy, sz, y, z in (("s0", 0.13, DHH, DY1_ - 0.065, DHH / 2), ("s1", 0.13, DHH, DY0_ + 0.065, DHH / 2), ("r0", dw, 0.13, dcy, DHH - 0.065), ("r1", dw, 0.16, dcy, 1.04), ("r2", dw, 0.24, dcy, 0.12), ("p", dw - 0.2, 0.75, dcy, 0.62)):
    box("dr_" + n, (0.045 if n != "p" else 0.02, sy, sz), (W1 - 0.012, y, z), "wood", 0.004)
glass = quad("doorglass", [(W1 - 0.012, DY1_ - 0.12, 1.11), (W1 - 0.012, DY0_ + 0.12, 1.11), (W1 - 0.012, DY0_ + 0.12, DHH - 0.12), (W1 - 0.012, DY1_ - 0.12, DHH - 0.12)], "s_door", uv=[(0, 0), (1, 0), (1, 1), (0, 1)], mover="doorglass")
cyl("knob_r", 0.03, 0.012, (W1 - 0.04, DY1_ - 0.07, 1.0), "brass", "X", 20)
cyl("knob", 0.028, 0.045, (W1 - 0.075, DY1_ - 0.07, 1.0), "brass", "X", 20, 0.022, bevel=0.008)
anchor("door", lo=(W1 - 0.08, DY0_, 0), hi=(W1, DY1_, DHH))
sw = [box("switch", (0.008, 0.075, 0.12), (W1 - 0.004, -0.74, 1.25), "beige", 0.003), box("switch_t", (0.014, 0.012, 0.026), (W1 - 0.012, -0.74, 1.25), "beige_dk", 0.002)]
anchor("switch", sw, pad=0.03)

# ---------------------------------------------------------------- shelving behind the chair
SHX0, SHX1, SHY = -1.75, 0.45, D0 + 0.22
for sx in (SHX0, SHX1):
    for sy in (-0.19, 0.19):
        box(f"su{sx}{sy}", (0.03, 0.03, 1.95), (sx, SHY + sy, 0.975), "steel", 0.002)
for i, z in enumerate((0.12, 0.70, 1.28, 1.86)):
    box(f"ss{i}", (SHX1 - SHX0, 0.42, 0.025), ((SHX0 + SHX1) / 2, SHY, z), "steel", 0.003)
k = 0
for i, z in enumerate((0.12, 0.70, 1.28)):
    for j in range(5):
        if (i, j) in ((1, 3), (2, 1)):
            continue
        x = SHX0 + 0.24 + j * 0.43
        a = float(brs.uniform(-0.06, 0.06))
        ps = [box(f"eb{k}", (0.36, 0.34, 0.26), (0, 0, 0.13), "card", 0.004), box(f"el{k}", (0.375, 0.355, 0.05), (0, 0, 0.245), "card", 0.004)]
        lab = paper(f"eb_l{k}", ("boxA", "boxB", "boxC")[k % 3], Matrix.Translation((0, 0.1705, 0.12)) @ Matrix.Rotation(math.pi, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X"), 0, seg=1)
        place(ps + [lab], (x, SHY + 0.02, z + 0.013), a)
        k += 1
urn = imported(f"{MODELS}/interior/int_service_coffee_urn.glb", "urn", height=0.46, loc=(SHX0 + 0.24 + 3 * 0.43, SHY, 0.713), rz=math.pi)
anchor("urn", urn)

# corner behind the door
paper("area", None, Matrix.Translation((1.35, D0 + 0.004, 1.66)) @ Matrix.Rotation(math.pi, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Rotation(0.02, 4, "Z"), 0.012, "poster_area", (0.56, 0.84), 8)
for i, (x, y, z, a, m) in enumerate(((2.30, -0.42, 0, 0.12, "boxB"), (2.32, -0.40, 0.272, -0.10, "boxC"))):
    ps = [box(f"st{i}", (0.36, 0.34, 0.26), (0, 0, 0.13), "card", 0.004), box(f"stl{i}", (0.375, 0.355, 0.05), (0, 0, 0.245), "card", 0.004), paper(f"st_l{i}", m, Matrix.Translation((-0.1805, 0, 0.12)) @ Matrix.Rotation(-math.pi / 2, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X"), 0, seg=1)]
    place(ps, (x, y, z), a)
cyl("bin", 0.125, 0.30, (-1.24, 1.50, 0.15), "grey", seg=28, r2=0.15, bevel=0.003)
cyl("bin_in", 0.142, 0.004, (-1.24, 1.50, 0.299), "void", seg=28)

# hanging saucer over the desk
ufo = imported(f"{MODELS}/hf_ufo_detailed.glb", "ufo", width=0.36, loc=(-1.02, 1.0, 1.87), mover="ufo")
for o in ufo:
    d = o.modifiers.new("d", "DECIMATE"); d.ratio = 0.22
    o.data = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
anchor("ufo", ufo)
UFO_TOP = ANCHORS["ufo"][1][2]
tube("ufo_w", [(-1.02, 1.0, H), (-1.02, 1.0, UFO_TOP - 0.01)], 0.0008, "black", 4)

print("OBJECTS", len(ALL), "TRIS", sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in ALL))

# ---------------------------------------------------------------- lights
LG = {}


def light(group, kind, loc, power, size=None, target=None, name=None, spot=None, blend=0.5):
    l = bpy.data.lights.new(name or f"g{group}", kind)
    l.energy = power
    if kind == "AREA":
        l.shape, l.size, l.size_y = "RECTANGLE", size[0], size[1]
    elif size:
        l.shadow_soft_size = size
    if spot:
        l.spot_size, l.spot_blend = spot, blend
    o = bpy.data.objects.new(l.name, l)
    o.location = loc
    if target is not None:
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(o)
    LG.setdefault(group, []).append(o)
    return o


light(0, "AREA", (PANELS[0][0], PANELS[0][1], H - 0.03), 30, (0.56, 1.16), (PANELS[0][0], PANELS[0][1], 0))
light(0, "AREA", (PANELS[1][0], PANELS[1][1], H - 0.03), 13, (0.56, 1.16), (PANELS[1][0], PANELS[1][1], 0))
lo, hi = ANCHORS["lamp"]
LAMP = ((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2 - 0.02, lo[2] + (hi[2] - lo[2]) * 0.72)
light(1, "SPOT", LAMP, 34, 0.03, (LAMP[0] + 0.05, LAMP[1] - 0.10, 0), spot=math.radians(152), blend=0.55)
light(1, "POINT", (LAMP[0], LAMP[1] - 0.09, LAMP[2] + 0.02), 1.6, 0.05)
WL = (-2.35, 4.1, 4.15)
light(2, "SPOT", WL, 900, 0.10, (-0.35, 0.2, 0.2), spot=math.radians(34), blend=0.3)
light(2, "AREA", (cx, RY - 0.08, cz), 3.0, (WX1 - WX0, WZ1 - WZ0), (cx + 0.3, 0, 1.0))
light(3, "AREA", (SX - 0.02, 0.18, 1.58), 11, (1.5, 1.1), (-1, 0.18, 1.45))
LIGHT_POS = [(PANELS[0][0], PANELS[0][1], H - 0.05), (LAMP[0], LAMP[1] - 0.05, LAMP[2]), WL, (SX - 0.05, 0.18, 1.58)]

pane.hide_render = True
for o in [x for x in ALL if x.name in ("panel0", "panel1")]:
    o.visible_shadow = False
w = bpy.data.worlds.new("w")
scene.world = w
w.use_nodes = True
next(n for n in w.node_tree.nodes if n.type == "BACKGROUND").inputs[1].default_value = 0
scene.render.engine = "CYCLES"
pr_ = bpy.context.preferences.addons["cycles"].preferences
pr_.compute_device_type = "METAL"
pr_.get_devices()
for d in pr_.devices:
    d.use = d.type == "METAL"
scene.cycles.device = "GPU"
scene.cycles.max_bounces, scene.cycles.diffuse_bounces = 8, 6
scene.cycles.sample_clamp_indirect = 4


def tris(me):
    me.calc_loop_triangles()
    return me


# ---------------------------------------------------------------- preview
if ARGS[0] == "preview":
    views = {
        "home": ((0, -0.95, 1.36), (0.02, 2.2, 1.24), 50), "left": ((0.3, -0.7, 1.4), (-2.7, 0.2, 1.1), 62), "right": ((-0.3, -0.5, 1.4), (2.7, -0.2, 1.3), 62), "back": ((0.2, 0.7, 1.4), (-0.3, -2.1, 1.1), 62),
        "desk": ((0.05, 0.75, 1.42), (0.05, 1.65, 0.85), 55), "tw": ((-0.30, 1.02, 1.17), (-0.36, 1.53, 0.86), 42), "pc": ((0.14, 1.02, 1.16), (0.20, 1.62, 0.95), 40), "kb": ((0.22, 1.06, 1.06), (0.22, 1.36, 0.78), 42), "phone": ((0.66, 1.33, 1.06), (0.79, 1.67, 0.82), 32), "tv": ((1.36, 0.72, 1.02), (1.93, 1.66, 0.86), 42), "vcr": ((1.62, 1.00, 0.60), (1.90, 1.55, 0.36), 44), "tvk": ((1.80, 1.02, 0.98), (2.06, 1.42, 0.86), 36),
        "twk": ((-0.38, 1.20, 0.98), (-0.36, 1.46, 0.85), 40), "ninth": ((2.25, -1.30, 2.05), (-0.75, 1.05, 0.72), 58), "drawer": ((-1.95, 0.55, 1.95), (-2.40, 1.30, 1.10), 50),
    }
    tint = {0: (1.0, 0.96, 0.84), 1: (1.0, 0.70, 0.38), 2: (0.45, 0.62, 1.0), 3: (0.8, 0.88, 1.0)}
    power = {0: 0.42, 1: 1.0, 2: 0.5, 3: 0.0}
    names = ARGS[2].split(",") if len(ARGS) > 2 else ["home"]
    if "drawer" in names:
        for o in ALL:
            if o.get("mover") == "drawer0":
                o.location.y -= 0.40
    if "ninth" in names:
        # the slide nobody loaded: this room, your chair, and a visitor in the corner
        imported(f"{MODELS}/hf_office_chair.glb", "chair", height=1.02, loc=(0.02, 0.45, 0), rz=math.pi)
        imported(f"{MODELS}/hf_alien_figurine.glb", "visitor", height=1.66, loc=(-1.62, -0.75, -0.115), rz=math.radians(-54))
        power.update({0: 0.10, 1: 0.8, 2: 1.4})
    for g, ls in LG.items():
        for l in ls:
            l.data.color = tint[g]
            l.data.energy *= power[g]
    scene.cycles.samples = int(ARGS[3]) if len(ARGS) > 3 else 64
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = 1.1
    for n in names:
        loc, tgt, fov = views[n]
        cam = bpy.data.cameras.new(n)
        cam.sensor_fit, cam.angle = "VERTICAL", math.radians(fov)
        co = bpy.data.objects.new(n, cam)
        co.location = loc
        co.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(co)
        scene.camera = co
        scene.render.resolution_x, scene.render.resolution_y = (1024, 768) if n == "ninth" else (1280, 720)
        scene.render.filepath = ARGS[1].replace(".png", f"_{n}.png")
        bpy.ops.render.render(write_still=True)
    sys.exit(0)

if ARGS[0] == "try":
    exec(open(ARGS[1]).read())
    sys.exit(0)

exec(open(os.path.join(HERE, "bake.py")).read())
