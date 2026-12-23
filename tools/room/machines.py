"""The four machines on show: typewriter, computer, telephone, television.

Runs inside room.py's namespace. Each is built in its own space (front towards -Y,
sitting on z = 0) and then placed. Names starting vx_ carry their light in vertices.
"""
DEC = json.load(open(f"{BUILD}/decals.json"))
rad = math.radians


# ---------------------------------------------------------------- shapes
def solid(name, bm, material, bevel=0.0, seg=2, ang=30, uv=True, flip=True, **k):
    if flip:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > rad(ang)]
        bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=seg, profile=0.6, affect="EDGES", clamp_overlap=True)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return reg(finish(link(name, me), material, uv=uv), **k)


def prof(name, pts, x0, x1, material, bevel=0.004, seg=2, **k):
    """A side view (y, z) pushed out along X."""
    bm = bmesh.new()
    a, b = ([bm.verts.new((x, y, z)) for y, z in pts] for x in (x0, x1))
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        bm.faces.new((a[i], b[i], b[j], a[j]))
    return solid(name, bm, material, bevel, seg, **k)


def arc(cy, cz, r, a0, a1, n=6):
    return [(cy + r * math.cos(rad(a0 + (a1 - a0) * i / n)), cz + r * math.sin(rad(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


AX = {"X": lambda a, b, t: (t, a, b), "Y": lambda a, b, t: (a, t, b), "Z": lambda a, b, t: (a, b, t)}


def lathe(name, pr, loc, material, axis="Z", seg=28, wave=None, caps=True, **k):
    """Spin a list of (radius, height) about an axis. wave(i) scales the radius per step, for fluted knobs."""
    bm, rings = bmesh.new(), []
    for r, t in pr:
        if r < 1e-6:
            rings.append([bm.verts.new(Vector(AX[axis](0, 0, t)) + Vector(loc))])
        else:
            rings.append([bm.verts.new(Vector(AX[axis](r * (wave(i) if wave else 1) * math.cos(2 * math.pi * i / seg), r * (wave(i) if wave else 1) * math.sin(2 * math.pi * i / seg), t)) + Vector(loc)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            f = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            bm.faces.new(list(dict.fromkeys(f)))
    for e in (rings[0], rings[-1]):
        if caps and len(e) > 1:
            bm.faces.new(e)
    return solid(name, bm, material, **k)


def fluted(name, r, h, loc, material, axis="Y", n=20, depth=0.08, bev=0.0012, **k):
    s = -1 if axis == "Y" else 1
    return lathe(name, [(r - bev, 0), (r, s * bev), (r, s * (h - bev)), (r - bev, s * h)], loc, material, axis, n * 4, wave=lambda i: 1 - depth * (i % 4 in (0, 1)), **k)


def screw(name, loc, axis="Z", r=0.0028, out=1, turn=0.6):
    a = lathe(name, [(r, 0), (r, out * r * 0.35), (r * 0.6, out * r * 0.55), (0, out * r * 0.6)], loc, "chrome", axis, 12)
    sz = {"Z": (r * 1.7, r * 0.34, r * 0.2), "Y": (r * 1.7, r * 0.2, r * 0.34), "X": (r * 0.2, r * 1.7, r * 0.34)}[axis]
    b = box(name + "s", sz, (0, 0, 0), "void", 0)
    b.data.transform(Matrix.Translation(Vector(loc) + Vector(AX[axis](0, 0, out * r * 0.6))) @ Matrix.Rotation(turn, 4, axis))
    return [a, b]


def spline(pts, n=10):
    p = [Vector(q) for q in pts]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for j in range(n):
            t = j / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [p[-2]]


def frames(pts):
    """Tangent and two steady side vectors along a line."""
    T = [(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(len(pts))]
    u = T[0].orthogonal().normalized()
    out = []
    for t in T:
        u = (u - t * u.dot(t)).normalized()
        out.append((u, t.cross(u)))
    return out


def sweep(name, pts, r, material, seg=8, flat=1.0, **k):
    """A round bar along a line. U runs 0 to 1 along it, which is how the phone cord bends on the site."""
    pts = [Vector(p) for p in pts]
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("uv")
    rs = r if isinstance(r, (list, tuple)) else [r] * len(pts)
    rings = [[bm.verts.new(p + (u * math.cos(2 * math.pi * i / seg) + v * math.sin(2 * math.pi * i / seg) * flat) * q) for i in range(seg)] for p, q, (u, v) in zip(pts, rs, frames(pts))]
    for a in range(len(rings) - 1):
        for i in range(seg):
            j = (i + 1) % seg
            f = bm.faces.new((rings[a][i], rings[a][j], rings[a + 1][j], rings[a + 1][i]))
            for l, (q, w) in zip(f.loops, ((a, i), (a, j), (a + 1, j), (a + 1, i))):
                l[uvl].uv = (q / (len(rings) - 1), w / seg)
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return solid(name, bm, material, uv=False, **k)


def coil(name, pts, R, r, turns, material, seg=5, per=9, ends=0.06, **k):
    """A curly lead: a helix wound round a line, straight for a little at each end."""
    line = spline(pts, 24)
    d = [0.0]
    for a, b in zip(line, line[1:]):
        d.append(d[-1] + (b - a).length)
    n = turns * per
    P = [Vector([np.interp(d[-1] * i / n, d, [q[c] for q in line]) for c in range(3)]) for i in range(n + 1)]
    out = []
    for i, (p, (u, v)) in enumerate(zip(P, frames(P))):
        t = i / n
        w = min(1, min(t, 1 - t) / ends)
        w = w * w * (3 - 2 * w)
        a = 2 * math.pi * i / per
        out.append(p + (u * math.cos(a) + v * math.sin(a)) * R * w)
    return sweep(name, out, r, material, seg, **k)


def duv(item):
    r, S = DEC["rects"][item], DEC["size"]
    return r["x"] / S, (r["x"] + r["w"]) / S, 1 - (r["y"] + r["h"]) / S, 1 - r["y"] / S


def decal(item, m, w=None, h=None, material="decals", name=None, seg=1):
    """A printed label in the XY plane of m."""
    u0, u1, v0, v1 = duv(item)
    mm = DEC["rects"][item]["mm"]
    w, h = w or mm[0] / 1000, h or mm[1] / 1000
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("uv")
    for i in range(seg):
        c = [(i / seg, 0), ((i + 1) / seg, 0), ((i + 1) / seg, 1), (i / seg, 1)]
        f = bm.faces.new([bm.verts.new(m @ Vector(((s - 0.5) * w, (t - 0.5) * h, 0))) for s, t in c])
        for l, (s, t) in zip(f.loops, c):
            l[uvl].uv = (u0 + (u1 - u0) * s, v0 + (v1 - v0) * t)
    return solid(name or f"vx_d_{item}", bm, material, uv=False, flip=False)


def front(x, y, z, a=0.0):          # a label facing the room
    return on_wall(x, z, y, a)


def rrect(w, h, r, n=3):
    return [(sx * (w / 2 - r) + r * math.cos(rad(a0 + 90 * i / n)), sy * (h / 2 - r) + r * math.sin(rad(a0 + 90 * i / n))) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for i in range(n + 1)]


def loft(name, rings, material, **k):
    bm = bmesh.new()
    R = [[bm.verts.new(p) for p in r] for r in rings]
    for a, b in zip(R, R[1:]):
        for i in range(len(a)):
            j = (i + 1) % len(a)
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(R[0]); bm.faces.new(R[-1])
    return solid(name, bm, material, **k)


def cap(name, item, m, w, d, h, draw=0.0022, r=0.0016, material="decals"):
    """A moulded key: straight skirt, sloped shoulders, printed and slightly dished top."""
    u0, u1, v0, v1 = duv(item)
    side = (u0 + (u1 - u0) * 0.02, v0 + (v1 - v0) * 0.03)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("uv")
    tw, td, off = w - draw * 2, d - draw * 2, draw * 0.45
    ring = lambda ww, dd, rr, z, y=0: [bm.verts.new((px, py + y, z)) for px, py in rrect(ww, dd, rr, 2)]
    R = [ring(w, d, r, 0), ring(w, d, r, h * 0.25), ring(tw + 0.0008, td + 0.0008, r, h - 0.0007, off), ring(tw - 0.0006, td - 0.0006, r, h, off)]
    for a, b in zip(R, R[1:]):
        for i in range(len(a)):
            j = (i + 1) % len(a)
            f = bm.faces.new((a[i], a[j], b[j], b[i]))
            for l in f.loops:
                l[uvl].uv = side
    c = bm.verts.new((0, off, h - 0.0005))
    for i in range(len(R[-1])):
        f = bm.faces.new((R[-1][i], R[-1][(i + 1) % len(R[-1])], c))
        for l in f.loops:
            x, y = l.vert.co.x / tw + 0.5, (l.vert.co.y - off) / td + 0.5
            l[uvl].uv = (u0 + (u1 - u0) * (0.04 + 0.92 * x), v0 + (v1 - v0) * (0.04 + 0.92 * y))
    bm.transform(m)
    return solid(name, bm, material, uv=False, flip=False)


def disc(name, item, m, r, seg=20, dish=0.0005):
    """A round printed key top, a touch hollow."""
    u0, u1, v0, v1 = duv(item)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("uv")
    e = [bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), 0)) for i in range(seg)]
    c = bm.verts.new((0, 0, -dish))
    for i in range(seg):
        f = bm.faces.new((e[i], e[(i + 1) % seg], c))
        for l in f.loops:
            l[uvl].uv = (u0 + (u1 - u0) * (0.5 + l.vert.co.x / r * 0.49), v0 + (v1 - v0) * (0.5 + l.vert.co.y / r * 0.49))
    bm.transform(m)
    return solid(name, bm, "decals", uv=False, flip=False)


def slots(name, n, size, start, step, material="void"):
    return [box(f"vx_{name}{i}", size, [start[q] + step[q] * i for q in range(3)], material, 0) for i in range(n)]


def since(mark):
    return ALL[mark:]


# ---------------------------------------------------------------- typewriter
mark = len(ALL)
prof("tw_base", [(-0.180, 0.020), (-0.176, 0.014), (0.146, 0.014), (0.152, 0.020), (0.152, 0.060), (-0.045, 0.060), (-0.052, 0.040), (-0.168, 0.034), (-0.180, 0.030)], -0.158, 0.158, "tw", 0.003)
SIDE = [(-0.182, 0.018), (-0.176, 0.012), (0.146, 0.012), (0.154, 0.020), (0.154, 0.112)] + arc(0.140, 0.122, 0.014, 0, 90) + [(0.066, 0.139), (0.062, 0.141), (-0.024, 0.141)] + arc(-0.026, 0.119, 0.022, 90, 150, 5) + [(-0.076, 0.103), (-0.160, 0.056)] + arc(-0.168, 0.044, 0.014, 60, 170, 5)
for s in (-1, 1):
    prof(f"tw_side{s}", SIDE, *sorted((s * 0.143, s * 0.167)), "tw", 0.0055, 3)
# the hood in front of the type basket, then a deck with a half-round opening in it
prof("tw_hood", [(-0.052, 0.058), (-0.052, 0.120)] + arc(-0.036, 0.124, 0.016, 180, 90, 6) + [(-0.022, 0.140), (-0.022, 0.058)], -0.1435, 0.1435, "tw", 0.0008, 1)
CY, CR = 0.062, 0.084
bm = bmesh.new()
top, low, edge = [], [], []
for i in range(41):
    a = rad(-90 + 180 * i / 40)
    dx, dy = math.sin(a), -math.cos(a)
    q = min(0.1435 / abs(dx) if abs(dx) > 1e-6 else 9, (CY + 0.022) / abs(dy) if abs(dy) > 1e-6 else 9)
    q = max(q, CR + 0.0004)
    top.append(bm.verts.new((dx * CR, CY + dy * CR, 0.1402))); low.append(bm.verts.new((dx * CR, CY + dy * CR, 0.104))); edge.append(bm.verts.new((dx * q, CY + dy * q, 0.1402)))
for i in range(40):
    bm.faces.new((edge[i], edge[i + 1], top[i + 1], top[i])); bm.faces.new((top[i], top[i + 1], low[i + 1], low[i]))
for v in (edge, top, low):
    pass
dk = solid("tw_deck", bm, "tw", flip=False)
for sx in (-1, 1):                    # corners the fan misses
    box(f"tw_corner{sx}", (0.0600, 0.086, 0.0012), (sx * 0.1138, 0.020, 0.1395), "tw", 0)
box("tw_floor", (0.172, 0.092, 0.002), (0, 0.022, 0.1045), "void", 0)
sweep("tw_rim", [(math.sin(rad(a)) * CR, CY - math.cos(rad(a)) * CR, 0.1405) for a in np.linspace(-90, 90, 37)], 0.0011, "chrome", 6)
box("tw_rear", (0.286, 0.084, 0.052), (0, 0.108, 0.112), "charcoal", 0.002)
for i in range(44):                   # typebars, each with its slug
    a = rad(-74 + 148 * i / 43)
    m = Matrix.Translation((0, CY, 0)) @ Matrix.Rotation(a, 4, "Z")
    b = box(f"tw_bar{i}", (0.0013, 0.056, 0.0030), (0, 0, 0), "steel", 0)
    b.data.transform(m @ Matrix.Translation((0, -0.0465, 0.1235)) @ Matrix.Rotation(rad(-13), 4, "X"))
    b = box(f"tw_slug{i}", (0.0028, 0.0060, 0.0062), (0, 0, 0), "chrome", 0)
    b.data.transform(m @ Matrix.Translation((0, -0.0755, 0.1310)) @ Matrix.Rotation(rad(-13), 4, "X"))
lathe("tw_segment", [(0.021, 0.104), (0.021, 0.121), (0.017, 0.123), (0.0, 0.123)], (0, CY, 0), "steel", seg=32)
for s in (-1, 1):                     # spools and ribbon
    c = (s * 0.1135, 0.026, 0.1402)
    lathe(f"tw_sp{s}", [(0.0265, 0), (0.0265, 0.0012), (0.0195, 0.0014), (0.0195, 0.0085), (0.0265, 0.0088), (0.0265, 0.0098), (0.0240, 0.0102), (0.0085, 0.0102), (0.0080, 0.0125), (0, 0.0125)], c, "charcoal", seg=40)
    lathe(f"tw_sr{s}", [(0.0262, 0.0099), (0.0255, 0.0108), (0.0246, 0.0099)], c, "chrome", seg=40, caps=False)
    lathe(f"tw_sn{s}", [(0.0058, 0.0125), (0.0058, 0.0165), (0.0040, 0.0178), (0, 0.0178)], c, "chrome", seg=6)
    for i in range(6):
        lathe(f"tw_sh{s}{i}", [(0.0030, 0.0104), (0, 0.0104)], (c[0] + 0.0165 * math.cos(i * math.pi / 3), c[1] + 0.0165 * math.sin(i * math.pi / 3), c[2]), "void", seg=12)
    path = [(s * 0.1010, 0.0425, 0), (s * 0.062, 0.0690, 0), (s * 0.034, 0.0755, 0.002), (0, 0.0765, 0.004)]
    for lo_, hi_, mt in ((0.1420, 0.1478, "red"), (0.1478, 0.1540, "black")):
        for i, (p, q) in enumerate(zip(path, path[1:])):
            quad(f"vx_ribbon{s}{mt}{i}", [(p[0], p[1], lo_ + p[2]), (q[0], q[1], lo_ + q[2]), (q[0], q[1], hi_ + q[2]), (p[0], p[1], hi_ + p[2])], mt)
    lathe(f"tw_post{s}", [(0.0022, 0.140), (0.0022, 0.158), (0.0032, 0.159), (0, 0.160)], (s * 0.062, 0.0675, 0), "chrome", seg=10)
    box(f"tw_guide{s}", (0.0030, 0.0016, 0.032), (s * 0.0115, 0.0745, 0.160), "chrome", 0.0006)
    b = box(f"tw_card{s}", (0.026, 0.0008, 0.015), (0, 0, 0), "chrome", 0.0003)
    b.data.transform(Matrix.Translation((s * 0.032, 0.0775, 0.166)) @ Matrix.Rotation(s * -0.10, 4, "Y") @ Matrix.Rotation(rad(-16), 4, "X"))
# keys: ring, printed disc, stem and the lever that runs back under the hood
KY, KZ, KP = -0.0635, 0.0960, 0.0192
box("tw_under", (0.285, 0.122, 0.002), (0, -0.108, 0.0415), "void", 0)
tilt = Matrix.Rotation(rad(9), 4, "X")
for r, row in enumerate(DEC["tw"]):
    y, z = KY - r * 0.0208, KZ - r * 0.0112
    x0 = (-0.1152, -0.1104, -0.1056, -0.1056)[r]
    for i, t in enumerate(row):
        wide = t == "SHIFT"
        x = (-0.1092 if i == 0 else 0.1092) if wide else x0 + i * KP
        m = Matrix.Translation((x, y, z)) @ tilt
        if wide:
            cap(f"tw_k{r}_{i}", f"tw_{r}_{i}", m @ Matrix.Translation((0, 0, -0.0030)), 0.0225, 0.0150, 0.0048, 0.0008, 0.0060)
            b = loft(f"tw_kr{r}_{i}", [[(p, q, -0.0040) for p, q in rrect(0.0242, 0.0167, 0.0068)], [(p, q, -0.0002) for p, q in rrect(0.0242, 0.0167, 0.0068)], [(p, q, 0.0006) for p, q in rrect(0.0232, 0.0157, 0.0064)]], "chrome")
            b.data.transform(m)
        else:
            disc(f"tw_k{r}_{i}", f"tw_{r}_{i}", m @ Matrix.Translation((0, 0, 0.0006)), 0.0077)
            b = lathe(f"tw_kr{r}_{i}", [(0.0078, -0.0040), (0.0088, -0.0032), (0.0088, 0.0004), (0.0083, 0.0012), (0.0077, 0.0006)], (0, 0, 0), "chrome", seg=20, caps=False)
            b.data.transform(m)
        box(f"tw_st{r}_{i}", (0.0022, 0.0034, 0.0150), (x, y + 0.0014, z - 0.0112), "steel", 0)
        ln = -0.050 - y
        b = box(f"vx_tw_lv{r}_{i}", (0.0013, max(ln, 0.006), 0.0046), (x, y + ln / 2, z - 0.0185), "steel", 0)
loft("tw_space", [[(p, q - 0.1505, z) for p, q in rrect(w, d, 0.006)] for w, d, z in ((0.152, 0.0140, 0.0470), (0.152, 0.0140, 0.0520), (0.149, 0.0112, 0.0550), (0.146, 0.0085, 0.0556))], "black")
for s in (-1, 1):
    box(f"tw_sps{s}", (0.0030, 0.0050, 0.0120), (s * 0.056, -0.149, 0.0440), "steel", 0)
# trim, badge, printed apron
decal("tw_badge", front(0, -0.0526, 0.1165), 0.074, 0.013)
for z in (0.1075, 0.1255):
    box(f"vx_tw_line{z}", (0.284, 0.0012, 0.0014), (0, -0.0524, z), "chrome", 0.0003)
decal("tw_table", front(0, -0.1806, 0.0251) @ Matrix.Rotation(rad(-1), 4, "X"), 0.112, 0.0119)
for s in (-1, 1):
    slots(f"tw_vent{s}", 7, (0.0012, 0.0035, 0.030), (s * 0.1672, 0.060, 0.090), (0, 0.0090, 0))
    for i, (y, z) in enumerate(((-0.150, 0.032), (0.130, 0.030), (0.020, 0.112))):
        screw(f"tw_scr{s}{i}", (s * 0.1670, y, z), "X", 0.0032, s, 0.4 + i)
    screw(f"tw_dscr{s}", (s * 0.131, -0.010, 0.1401), "Z", 0.0026, 1, 0.9 * s)
    for y in (-0.150, 0.125):
        lathe(f"tw_ft{s}{y}", [(0.011, 0), (0.0125, 0.004), (0.0110, 0.015), (0, 0.015)], (s * 0.135, y, 0), "rubber", seg=18)
fluted("tw_touch", 0.0085, 0.0040, (0.1550, -0.052, 0.1130), "chrome", "Z", 14)
sweep("tw_sel", [(-0.1548, -0.050, 0.108), (-0.1548, -0.055, 0.120), (-0.1548, -0.066, 0.127)], 0.0013, "chrome", 8)
lathe("tw_selk", [(0, -0.0032), (0.0030, -0.0016), (0.0034, 0), (0.0030, 0.0016), (0, 0.0032)], (-0.1548, -0.067, 0.1275), "red", seg=14)
# carriage
PY, PZ = 0.098, 0.174
box("tw_rail", (0.352, 0.012, 0.010), (0, 0.082, 0.1475), "steel", 0.0015); box("tw_rail2", (0.352, 0.010, 0.012), (0, 0.130, 0.1465), "steel", 0.0015)
box("tw_bed", (0.306, 0.046, 0.007), (0, 0.106, 0.1545), "charcoal", 0.001)
lathe("tw_platen", [(0.0060, -0.151), (0.0178, -0.151), (0.0185, -0.1495), (0.0185, 0.1495), (0.0178, 0.151), (0.0060, 0.151)], (0, PY, PZ), "rubber", "X", 44)
lathe("tw_axle", [(0.0042, -0.196), (0.0042, 0.196)], (0, PY, PZ), "chrome", "X", 14)
END = arc(0.110, 0.180, 0.022, -10, 90, 6) + arc(0.092, 0.180, 0.024, 90, 185, 6) + [(0.070, 0.158), (0.076, 0.150), (0.128, 0.150), (0.133, 0.158)]
for s in (-1, 1):
    prof(f"tw_end{s}", END, *sorted((s * 0.1535, s * 0.1705)), "tw", 0.0035, 3)
    prof(f"tw_endc{s}", [(0.101 + (y - 0.101) * 0.72, 0.175 + (z - 0.175) * 0.70) for y, z in END], *sorted((s * 0.1705, s * 0.1722)), "chrome", 0.0005, 1)
    fluted(f"tw_knob{s}", 0.0172, s * 0.0215, (s * 0.1755, PY, PZ), "black", "X", 26, 0.07, s * 0.0016)
    lathe(f"tw_knobc{s}", [(0.0105, s * 0.0215), (0.0098, s * 0.0228), (0, s * 0.0230)], (s * 0.1755, PY, PZ), "chrome", "X", 28)
    sweep(f"tw_rel{s}", [(s * 0.150, 0.118, 0.192), (s * 0.151, 0.116, 0.204), (s * 0.151, 0.108, 0.211)], 0.0019, "chrome", 8, 0.6)
    sweep(f"tw_arm{s}", [(s * 0.146, 0.106, 0.193), (s * 0.146, 0.088, 0.199), (s * 0.146, 0.0745, 0.1905)], 0.0016, "chrome", 8)
    lathe(f"tw_roll{s}", [(0.0020, -0.0065), (0.0052, -0.0060), (0.0056, 0), (0.0052, 0.0060), (0.0020, 0.0065)], (s * 0.052, 0.0745, 0.1905), "rubber", "X", 18)
    box(f"tw_stop{s}", (0.0070, 0.0050, 0.0110), (s * 0.108, 0.0755, 0.1600), "chrome", 0.001)
lathe("tw_bail", [(0.0019, -0.147), (0.0019, 0.147)], (0, 0.0745, 0.1905), "chrome", "X", 10)
decal("tw_scale", front(0, 0.0772, 0.1590) @ Matrix.Rotation(rad(-24), 4, "X"), 0.284, 0.0078)
b = box("tw_back", (0.296, 0.003, 0.054), (0, 0, 0), "tw", 0.0012, 2); b.data.transform(Matrix.Translation((0, 0.139, 0.187)) @ Matrix.Rotation(rad(-14), 4, "X"))
box("tw_backt", (0.296, 0.004, 0.003), (0, 0.1462, 0.2140), "chrome", 0.0008)
lv = spline([(-0.169, 0.088, 0.192), (-0.182, 0.070, 0.199), (-0.200, 0.040, 0.203), (-0.214, 0.006, 0.204), (-0.219, -0.022, 0.2025)], 7)
sweep("tw_lever", lv, [0.0036 + 0.0026 * max(0, i / (len(lv) - 1) - 0.55) for i in range(len(lv))], "chrome", 12, 0.62)
lathe("tw_levp", [(0.0070, -0.004), (0.0070, 0.004), (0.0055, 0.0058), (0, 0.0062)], (-0.168, 0.090, 0.1945), "chrome", seg=20)
paper("tw_paper", "page2", Matrix.Translation((0.004, 0.128, 0.262)) @ Matrix.Rotation(rad(79), 4, "X"), 0.012, scale=0.86)
tw = since(mark)
place(tw, (-0.36, 1.53, DT), 0.07)
anchor("typewriter", tw)


# ---------------------------------------------------------------- picture tubes
def bezel(prefix, w, h, d, cz, sw, sh_, sz, y0, m, lip="charcoal", sx=0.0, deep=0.022, trim=None):
    """A CRT front: moulded frame, a two-step sloped surround, and glass that bulges towards you."""
    def ring(bm, rw, rh, xc, zc, y, r, n=6):
        return [bm.verts.new((xc + a, y, zc + b)) for a, b in rrect(rw, rh, r, n)]
    def skin(name, rows, mt):
        bm = bmesh.new()
        r = [ring(bm, *q) for q in rows]
        for a, b in zip(r, r[1:]):
            for i in range(len(a)):
                j = (i + 1) % len(a)
                bm.faces.new((a[i], a[j], b[j], b[i]))
        me = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if sum(f.normal.y * f.calc_area() for f in bm.faces) > 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(me); bm.free()
        return reg(finish(link(name, me), mt))
    o = [skin(prefix, [(w, h, 0, cz, y0 + d, 0.016), (w, h, 0, cz, y0 + 0.008, 0.016), (w - 0.004, h - 0.004, 0, cz, y0 + 0.003, 0.015), (w - 0.014, h - 0.014, 0, cz, y0, 0.012), (sw + 0.044, sh_ + 0.044, sx, sz, y0, 0.030)], m),
         skin(prefix + "_lip", [(sw + 0.044, sh_ + 0.044, sx, sz, y0, 0.030), (sw + 0.040, sh_ + 0.040, sx, sz, y0 + 0.004, 0.029), (sw + 0.020, sh_ + 0.020, sx, sz, y0 + deep * 0.55, 0.026), (sw + 0.004, sh_ + 0.004, sx, sz, y0 + deep, 0.024)], lip)]
    if trim:
        o.append(skin(prefix + "_trim", [(sw + 0.052, sh_ + 0.052, sx, sz, y0, 0.034), (sw + 0.051, sh_ + 0.051, sx, sz, y0 - 0.0018, 0.0335), (sw + 0.045, sh_ + 0.045, sx, sz, y0 - 0.0018, 0.0305), (sw + 0.044, sh_ + 0.044, sx, sz, y0, 0.030)], trim))
    n = 18
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("uv")
    g = [[bm.verts.new((sx + (i / n - 0.5) * sw * 1.02, y0 + deep + 0.004 - 0.018 * (1 - abs(2 * i / n - 1) ** 2.4) * (1 - abs(2 * j / n - 1) ** 2.4), sz + (j / n - 0.5) * sh_ * 1.02)) for j in range(n + 1)] for i in range(n + 1)]
    for i in range(n):
        for j in range(n):
            f = bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
            for l, (p, q) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                l[uvl].uv = (p / n, q / n)
    me = bpy.data.meshes.new(prefix + "_glass")
    bm.to_mesh(me); bm.free()
    return o, link(prefix + "_glass", me)


def led(name, x, y, z, material, w=0.006, h=0.003):
    box(name + "b", (w + 0.003, 0.002, h + 0.003), (x, y, z), "black", 0.0005)
    return box(name, (w, 0.0022, h), (x, y - 0.0012, z), material, 0.0006)


# ---------------------------------------------------------------- computer
mark = len(ALL)
FY = -0.204                            # face of the case
box("pc_case", (0.416, 0.380, 0.112), (0, 0.010, 0.066), "beige", 0.004, 2)
box("pc_gap", (0.411, 0.006, 0.107), (0, -0.182, 0.066), "void", 0)
loft("pc_front", [[(p, y, 0.066 + q) for p, q in rrect(0.420 - e, 0.117 - e, 0.007)] for y, e in ((-0.184, 0), (-0.199, 0), (-0.2025, 0.003), (FY, 0.009))], "beige")
box("pc_line", (0.408, 0.0012, 0.0016), (0, FY + 0.0002, 0.0705), "void", 0)
for x in (-0.18, 0.18):
    for y in (-0.16, 0.17):
        lathe(f"pc_ft{x}{y}", [(0.012, 0), (0.013, 0.003), (0.011, 0.011), (0, 0.011)], (x, y, 0), "rubber", seg=16)
decal("pc_badge", front(-0.160, FY - 0.0008, 0.1025), 0.062, 0.014)
for i, (x, mt) in enumerate(((-0.180, "led_green"), (-0.160, "led_amber"), (-0.140, "led_red"))):
    led(f"pc_led{i}", x, FY - 0.0005, 0.0880, mt)
decal("pc_leds", front(-0.160, FY - 0.0004, 0.0805), 0.060, 0.008)
box("pc_pwf", (0.030, 0.0030, 0.040), (-0.180, FY, 0.0400), "charcoal", 0.0012, 2)
prof("pc_pw", [(FY - 0.0018, 0.0235), (FY - 0.0075, 0.0250), (FY - 0.0035, 0.0400), (FY - 0.0022, 0.0565), (FY + 0.004, 0.0565), (FY + 0.004, 0.0235)], -0.1905, -0.1695, "red", 0.0010, 2)
box("pc_pw1", (0.0014, 0.0008, 0.0060), (-0.180, FY - 0.0032, 0.0500), "papers_edge", 0)
for x in (-0.143, -0.121):
    box(f"pc_rf{x}", (0.0150, 0.0020, 0.0115), (x, FY, 0.0510), "charcoal", 0.0008)
    box(f"pc_rs{x}", (0.0115, 0.0060, 0.0080), (x, FY - 0.0015, 0.0510), "beige_dk", 0.0012, 2)
decal("pc_reset", front(-0.143, FY - 0.0004, 0.0405), 0.022, 0.0044)
lathe("pc_lock", [(0.0085, 0), (0.0085, -0.0022), (0.0070, -0.0034), (0.0066, -0.0022), (0, -0.0022)], (-0.121, FY, 0.0290), "chrome", "Y", 28)
box("pc_lock2", (0.0012, 0.0012, 0.0062), (-0.121, FY - 0.0024, 0.0290), "void", 0)
slots("pc_vent", 12, (0.0036, 0.0016, 0.0400), (-0.0895, FY + 0.0001, 0.0410), (0.0072, 0, 0)); slots("pc_ventb", 12, (0.0036, 0.0016, 0.0230), (-0.0895, FY + 0.0001, 0.0935), (0.0072, 0, 0))
for i, z in enumerate((0.0945, 0.0420)):        # two drive bays
    box(f"pc_bay{i}", (0.152, 0.0020, 0.0440), (0.112, FY + 0.0002, z), "void", 0)
    loft(f"pc_drv{i}", [[(0.112 + p, y, z + q) for p, q in rrect(0.1485 - e, 0.0408 - e, 0.0015, 1)] for y, e in ((FY + 0.004, 0), (FY - 0.0028, 0), (FY - 0.0042, 0.0028))], ("charcoal", "beige_dk")[i])
Z0 = 0.0945
box("pc_s5", (0.1310, 0.0012, 0.0042), (0.112, FY - 0.0044, Z0 + 0.0030), "void", 0)
prof("pc_s5l", [(FY - 0.0042, Z0 + 0.0095), (FY - 0.0042, Z0 + 0.0052), (FY - 0.0016, Z0 + 0.0052)], 0.048, 0.176, "black", 0)
box("pc_lat", (0.0100, 0.0110, 0.0250), (0.112, FY - 0.0085, Z0 + 0.0010), "black", 0.0022, 3)
led("pc_dl0", 0.0560, FY - 0.0045, Z0 - 0.0110, "led_red", 0.0060, 0.0030)
Z1 = 0.0420
loft("pc_d35", [[(0.112 + p, y, Z1 + q) for p, q in rrect(0.1030 - e, 0.0270 - e, 0.0015, 1)] for y, e in ((FY - 0.0040, 0), (FY - 0.0062, 0), (FY - 0.0070, 0.0016))], "charcoal")
box("pc_s3", (0.0930, 0.0012, 0.0046), (0.112, FY - 0.0072, Z1 + 0.0050), "void", 0)
box("pc_disk", (0.0900, 0.0240, 0.0033), (0.112, FY - 0.0110, Z1 + 0.0050), "enamel", 0.0006)
box("pc_ej", (0.0110, 0.0060, 0.0060), (0.1500, FY - 0.0090, Z1 - 0.0060), "beige_dk", 0.0012, 2)
led("pc_dl1", 0.0720, FY - 0.0074, Z1 - 0.0060, "led_green", 0.0045, 0.0028)
for s in (-1, 1):
    slots(f"pc_side{s}", 9, (0.0012, 0.0040, 0.0480), (s * 0.2082, 0.060, 0.066), (0, 0.0125, 0))
    for i, y in enumerate((-0.150, 0.175)):
        screw(f"pc_scr{s}{i}", (s * 0.2080, y, 0.028), "X", 0.0036, s, i + 0.3)
decal("pc_sticker", Matrix.Translation((0.2083, -0.060, 0.092)) @ Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X"), 0.034, 0.024)
# monitor on a tilt and swivel foot
MW, MH, MZ, SW, SH = 0.375, 0.325, 0.322, 0.272, 0.206
SZ = MZ + 0.020
lathe("mon_dish", [(0.104, 0.1235), (0.106, 0.1265), (0.103, 0.1325), (0.080, 0.1370), (0.074, 0.1365)], (0, 0.022, 0), "beige", seg=56)
lathe("mon_ball", [(0.080, 0.1345), (0.078, 0.1440), (0.066, 0.1560), (0.050, 0.1630)], (0, 0.022, 0), "beige_dk", seg=48)
mb, mg = bezel("mon", MW, MH, 0.090, MZ, SW, SH, SZ, -0.135, "beige", "charcoal", trim=None)
box("mon_gap", (MW - 0.008, 0.005, MH - 0.008), (0, -0.0435, MZ), "void", 0)
BACK = [(-0.042, 0, 0, 0), (0.004, 0, 0, 0), (0.030, 0.026, 0.024, -0.002), (0.150, 0.112, 0.112, -0.014), (0.188, 0.126, 0.126, -0.016), (0.196, 0.142, 0.142, -0.016)]
loft("mon_back", [[(p, y, MZ + dz + q) for p, q in rrect(MW - dw, MH - dh, 0.020, 4)] for y, dw, dh, dz in BACK], "beige")
for i in range(9):                     # louvres over the tube
    y = 0.044 + i * 0.0112
    f = (y - 0.030) / 0.120
    zt = MZ - 0.002 - 0.012 * f + (MH - 0.024 - 0.088 * f) / 2
    b = box(f"vx_mon_v{i}", (0.200 - 0.050 * f, 0.0042, 0.0016), (0, 0, 0), "void", 0)
    b.data.transform(Matrix.Translation((0, y, zt)) @ Matrix.Rotation(math.atan2(-0.056, 0.120), 4, "X"))
    for s in (-1, 1):
        b = box(f"vx_mon_w{s}{i}", (0.0016, 0.0042, 0.120 - 0.040 * f), (0, 0, 0), "void", 0)
        b.data.transform(Matrix.Translation((s * (MW - 0.026 - 0.086 * f) / 2, y, MZ - 0.002 - 0.012 * f)) @ Matrix.Rotation(-s * math.atan2(0.043, 0.120), 4, "Z"))
MF = -0.135
decal("mon_badge", front(-0.118, MF - 0.0008, 0.1945), 0.064, 0.0099)
for i, x in enumerate((0.0840, 0.1080)):
    lathe(f"mon_kw{i}", [(0.0100, 0), (0.0100, -0.0006), (0, -0.0006)], (x, MF, 0.1960), "charcoal", "Y", 28)
    fluted(f"mon_kn{i}", 0.0082, 0.0090, (x, MF - 0.0006, 0.1960), "charcoal", "Y", 18)
    box(f"mon_kl{i}", (0.0012, 0.0006, 0.0060), (x, MF - 0.0098, 0.1995), "papers_edge", 0)
box("mon_pf", (0.0200, 0.0016, 0.0130), (0.1340, MF, 0.1960), "charcoal", 0.0006); box("mon_pb", (0.0160, 0.0070, 0.0090), (0.1340, MF - 0.0020, 0.1960), "beige_dk", 0.0014, 2)
led("mon_led", 0.1610, MF - 0.0005, 0.1960, "led_green", 0.0046, 0.0046)
decal("mon_ctl", front(0.1090, MF - 0.0004, 0.1795), 0.075, 0.0080)
slots("mon_chin", 3, (0.352, 0.0010, 0.0012), (0, MF - 0.0001, 0.1660), (0, 0, 0.0040))
sweep("mon_lead", spline([(0.060, 0.186, 0.270), (0.070, 0.235, 0.240), (0.085, 0.240, 0.120), (0.080, 0.205, 0.080)], 8), 0.0042, "black", 8)
pc = since(mark)
finish(mg, "s_pc", uv=False)
reg(mg, mover="pcscreen")
pcx, pcy, pr = 0.20, 1.76, -0.06
place(pc + [mg], (pcx, pcy, DT), pr)
anchor("pc", pc)
anchor("pcscreen", [mg])

# keyboard: every key printed, rows stepped the way real ones are
mark = len(ALL)
prof("kb", [(-0.0890, 0.0060), (-0.0890, 0.0130), (-0.0830, 0.0165), (0.0640, 0.0325), (0.0880, 0.0365), (0.0890, 0.0340), (0.0890, 0.0060)], -0.2285, 0.2285, "beige", 0.0030, 3)
prof("kb_low", [(-0.0870, 0.0010), (-0.0870, 0.0065), (0.0870, 0.0065), (0.0870, 0.0010)], -0.2265, 0.2265, "beige_dk", 0.0010, 1)
SL = math.atan2(0.0160, 0.147)
kz = lambda y: 0.0165 + (y + 0.083) * math.tan(SL)
ROWS = (0.0520, 0.0265, 0.0075, -0.0115, -0.0305, -0.0495)
for n, x0, x1, y0, y1 in (("a", 0, 15, -0.0600, 0.0370), ("f", 0, 14.5, 0.0415, 0.0625), ("n", 15.25, 18.25, 0.0415, 0.0625), ("i", 15.25, 18.25, -0.0030, 0.0370), ("c", 15.25, 18.25, -0.0600, -0.0200), ("p", 18.5, 22.5, -0.0600, 0.0370)):
    b = box(f"vx_kb_w{n}", ((x1 - x0) * 0.019 + 0.002, (y1 - y0) / math.cos(SL), 0.0012), (0, 0, 0), "void", 0)
    b.data.transform(Matrix.Translation((-0.21375 + (x0 + x1) / 2 * 0.019, (y0 + y1) / 2, kz((y0 + y1) / 2) + 0.0001)) @ Matrix.Rotation(SL, 4, "X"))
for r, row in enumerate(DEC["kb"]):
    u = 0.0
    for i, (t, w, dark) in enumerate(row):
        if t is not None:
            m = Matrix.Translation((-0.21375 + (u + w / 2) * 0.019, ROWS[r], kz(ROWS[r]) + 0.0012)) @ Matrix.Rotation(SL + rad((4, 5, 2, 0, -3, -5)[r]), 4, "X")
            cap(f"vx_kb{r}_{i}", f"kb_{r}_{i}", m, 0.019 * w - 0.0014, 0.0176, 0.0092 if t != " " or w < 5 else 0.0080, 0.0021)
        u += w
decal("kb_badge", Matrix.Translation((-0.193, 0.0765, kz(0.0765) + 0.0012)) @ Matrix.Rotation(rad(9.5), 4, "X"), 0.034, 0.008)
decal("kb_leds", Matrix.Translation((0.176, 0.0715, kz(0.0715) + 0.0009)) @ Matrix.Rotation(rad(8), 4, "X"), 0.066, 0.0102)
for i in range(3):
    b = box(f"kb_led{i}", (0.0060, 0.0026, 0.0014), (0.154 + i * 0.022, 0.0805, kz(0.0805) + 0.0012), "led_green" if i == 0 else "charcoal", 0.0004)
kbd = since(mark)
place(kbd, (0.22, 1.335, DT), -0.05)
mark = len(ALL)
coil("vx_kb_lead", [(0.115, 1.420, DT + 0.012), (0.095, 1.452, DT + 0.0085), (0.050, 1.480, DT + 0.0085), (-0.005, 1.515, DT + 0.0085), (-0.026, 1.570, DT + 0.0085), (-0.022, 1.650, DT + 0.0085)], 0.0058, 0.0019, 34, "beige_dk", 5, 9, 0.10)
# a floppy that somebody labelled
box("fl_b", (0.090, 0.094, 0.0033), (0, 0, 0.0017), "enamel", 0.0008); box("fl_s", (0.050, 0.032, 0.0037), (-0.004, 0.0312, 0.0017), "steel", 0.0003)
box("fl_h", (0.012, 0.022, 0.0039), (0.010, 0.0300, 0.0017), "void", 0)
decal("floppy", Matrix.Translation((0, -0.0165, 0.0035)), 0.072, 0.050)
place(since(mark)[1:], (0.300, 1.482, DT), 0.30)
paper("stickypc", "stickypc", Matrix.Translation((pcx, pcy, DT)) @ Matrix.Rotation(pr, 4, "Z") @ on_wall(0.150, 0.464, -0.1375, -0.07), 0.012)

# ---------------------------------------------------------------- telephone
# the shell comes from TAKEN's own phone at full detail; its printing, cords and lamp are made here
PHM = {"CW_phone_shell": "phone_shell", "CW_phone_print": "phone_print", "CW_phone_plate": "phone_plate", "CW_steel": "chrome", "CW_rubber": "rubber", "CW_black": "black"}
with bpy.data.libraries.load(f"{CODE}/taken-unreal/art/town/refurb/phone_reference/Phone.blend") as (src, dst):
    dst.objects = [n for n in src.objects if "cord" not in n and "wall_line" not in n]
ph = []
for o in [o for o in dst.objects if o and o.type == "MESH"]:
    scene.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.transform(o.matrix_world)
    n, mt = o.name, PHM.get(me.materials[0].name.split(".")[0], "black")
    bpy.data.objects.remove(o)
    x = link(n, me)
    me.materials.clear()
    for u in list(me.uv_layers)[1:]:
        me.uv_layers.remove(u)
    me.uv_layers[0].name = "uv"
    finish(x, mt, uv=False)
    reg(x, kind="vc", mover="handset" if n.startswith("WE_G_") else f"key{int(n.split('.')[-1]) if '.' in n else 0}" if "keycap" in n else None)
    ph.append(x)
mark = len(ALL)
cn = Vector((0, -0.445, 0.896)).normalized()     # the way the sloped face points
face = lambda x, y, up=0.0: Vector((x, y, 0.0975 + (y - 0.013) * 0.4397)) + cn * up
fm = Matrix((( 1, 0, 0, 0), (0, cn.z, cn.y, 0), (0, -cn.y, cn.z, 0), (0, 0, 0, 1)))
for nm, r0, r1, h, mt in (("ph_lampr", 0.0062, 0.0048, 0.0014, "chrome"), ("ph_lamp", 0.0046, 0.0030, 0.0030, "led_red")):
    b = lathe(nm, [(r0, 0), (r0, h * 0.5), (r1, h), (0, h)], (0, 0, 0), mt, seg=22)
    b.data.transform(Matrix.Translation(face(0.052, 0.0025, 0.0012)) @ fm)
for i, (x, y) in enumerate(((-0.060, 0.005), (-0.060, -0.094), (0.060, -0.094))):
    for q in screw(f"ph_scr{i}", (0, 0, 0), "Z", 0.0022, 1, i * 0.8):
        q.data.transform(Matrix.Translation(face(x, y, 0.0006)) @ fm)
for s in (-1, 1):                      # ringer louvres low on each side
    slots(f"ph_v{s}", 7, (0.0012, 0.0026, 0.0190), (s * 0.0795, 0.020, 0.0330), (0, 0.0066, 0))
lathe("ph_jack", [(0.0062, 0), (0.0062, -0.006), (0.0040, -0.009)], (-0.0785, -0.062, 0.0240), "black", "X", 16)
extra = since(mark)
cord = coil("vx_cord", [(-0.086, -0.062, 0.0240), (-0.108, -0.072, 0.0130), (-0.140, -0.052, 0.0095), (-0.158, -0.006, 0.0095), (-0.146, 0.040, 0.0190), (-0.112, 0.064, 0.0420), (-0.089, 0.069, 0.0600)], 0.0058, 0.0020, 50, "cord", 5, 9, 0.04)
wire = sweep("vx_ph_wire", spline([(0.030, 0.104, 0.012), (0.034, 0.160, 0.0030), (0.075, 0.250, 0.0030), (0.150, 0.330, 0.0030), (0.160, 0.400, 0.0030)], 8), 0.0022, "black", 7)
place(ph + extra + [cord, wire], (0.80, 1.67, DT), -0.30)
anchor("phone", ph)
for i in range(12):
    anchor(f"key{i}", [o for o in ph if o.get("mover") == f"key{i}"])

# ---------------------------------------------------------------- television
TX, TY, TR = 1.93, 1.66, -0.52
mark = len(ALL)
box("tvs_t", (0.72, 0.46, 0.03), (0, 0, 0.60), "wood_dark", 0.004); box("tvs_b", (0.72, 0.46, 0.03), (0, 0, 0.10), "wood_dark", 0.004); box("tvs_l", (0.03, 0.46, 0.60), (-0.345, 0, 0.30), "wood_dark", 0.004)
box("tvs_r", (0.03, 0.46, 0.60), (0.345, 0, 0.30), "wood_dark", 0.004); box("tvs_m", (0.67, 0.44, 0.02), (0, 0, 0.34), "wood_dark", 0.003); box("tvs_k", (0.70, 0.01, 0.56), (0, 0.225, 0.32), "wood_dark", 0)
for i in range(8):
    x, w = -0.25 + i * 0.0305, 0.0262
    box(f"vhs{i}", (w, 0.188, 0.104), (x, -0.06, 0.168), ("black", "charcoal")[i % 2], 0.0016)
    decal(f"vhs_{i}", front(x, -0.1546, 0.168, math.pi / 2), 0.092, 0.0208, name=f"vx_vl{i}")
b = box("vhs8", (0.104, 0.188, 0.0262), (0, 0, 0), "black", 0.0016); b.data.transform(Matrix.Translation((0.115, -0.065, 0.1285)) @ Matrix.Rotation(0.12, 4, "Z"))
tv_stand = since(mark)
mark = len(ALL)
VY = -0.186
box("vcr", (0.43, 0.31, 0.088), (0, -0.022, 0.399), "charcoal", 0.003); loft("vcr_f", [[(p, y, 0.399 + q) for p, q in rrect(0.434 - e, 0.092 - e, 0.004)] for y, e in ((-0.170, 0), (-0.183, 0), (VY, 0.005))], "black")
box("vcr_l", (0.425, 0.0012, 0.0012), (0, VY - 0.0002, 0.3850), "chrome", 0)
box("vcr_so", (0.2060, 0.0016, 0.0370), (-0.090, VY, 0.4140), "void", 0); b = box("vcr_s", (0.2000, 0.0030, 0.0300), (-0.090, VY - 0.0010, 0.4125), "charcoal", 0.0012, 2)
box("vcr_sl", (0.0800, 0.0012, 0.0024), (-0.090, VY - 0.0030, 0.4030), "chrome", 0.0004)
box("vcr_dw", (0.0760, 0.0016, 0.0260), (0.090, VY, 0.4150), "void", 0.0004); decal("vcr_clock", front(0.090, VY - 0.0011, 0.4150), 0.066, 0.0187, "vfd")
decal("vcr_badge", front(-0.157, VY - 0.0006, 0.3770), 0.070, 0.0084)
for i in range(5):
    x = 0.0650 + (i - 2) * 0.0290
    box(f"vcr_b{i}", (0.0230, 0.0060, 0.0085), (x, VY - 0.0015, 0.3765), "red" if i == 4 else "steel", 0.0012, 2)
decal("vcr_btn", front(0.0650, VY - 0.0006, 0.3645), 0.145, 0.0076)
fluted("vcr_tr", 0.0090, 0.0080, (0.1720, VY, 0.4150), "charcoal", "Y", 16); box("vcr_trl", (0.0012, 0.0006, 0.0060), (0.1720, VY - 0.0082, 0.4190), "papers_edge", 0)
led("vcr_led", 0.1960, VY - 0.0004, 0.4150, "led_red", 0.0040, 0.0040)
slots("vcr_v", 10, (0.0040, 0.0900, 0.0010), (-0.060, 0.030, 0.4432), (0.0130, 0, 0))
for x in (-0.19, 0.19):
    lathe(f"vcr_ft{x}", [(0.013, 0), (0.012, 0.006), (0, 0.006)], (x, -0.150, 0.3495), "rubber", seg=16)
vcr = since(mark)
mark = len(ALL)
TVW, TVH, TVZ, TF = 0.66, 0.45, 0.615 + 0.24, -0.215
SX_, SZ_, KX = -0.088, TVZ + 0.014, 0.2395
prof("tv_body", [(-0.135, TVZ - 0.215), (-0.135, TVZ + 0.215), (0.165, TVZ + 0.215), (0.175, TVZ + 0.150), (0.175, TVZ - 0.215)], -0.322, 0.322, "tv_wood", 0.008, 3)
loft("tv_back", [[(p, y, TVZ - 0.010 + q) for p, q in rrect(w, h, 0.030, 4)] for y, w, h in ((0.170, 0.500, 0.350), (0.205, 0.470, 0.320), (0.285, 0.300, 0.220), (0.300, 0.270, 0.190))], "charcoal")
tb, tg = bezel("tv", TVW, TVH, 0.085, TVZ, 0.420, 0.322, SZ_, TF, "tv_wood", "black", SX_, 0.026, "chrome")
for n, sz, lc in (("t", (TVW + 0.003, 0.010, 0.005), (0, TF + 0.088, TVZ + TVH / 2)), ("b", (TVW + 0.003, 0.010, 0.005), (0, TF + 0.088, TVZ - TVH / 2)), ("l", (0.005, 0.010, TVH + 0.003), (-TVW / 2, TF + 0.088, TVZ)), ("r", (0.005, 0.010, TVH + 0.003), (TVW / 2, TF + 0.088, TVZ))):
    box("vx_tv_e" + n, sz, lc, "chrome", 0.0012)
box("tv_panel", (0.150, 0.0030, 0.412), (KX, TF - 0.0008, TVZ), "phone_plate", 0.0010)
for n, sz, lc in (("t", (0.154, 0.0036, 0.0022), (KX, TF - 0.0012, TVZ + 0.2065)), ("b", (0.154, 0.0036, 0.0022), (KX, TF - 0.0012, TVZ - 0.2065)), ("l", (0.0022, 0.0036, 0.415), (KX - 0.0762, TF - 0.0012, TVZ)), ("r", (0.0022, 0.0036, 0.415), (KX + 0.0762, TF - 0.0012, TVZ))):
    box("vx_tv_p" + n, sz, lc, "chrome", 0.0005)
PF = TF - 0.0024
ZV, ZU, ZC = TVZ + 0.138, TVZ + 0.040, TVZ - 0.0140
disc("vx_tv_vhf", "tv_vhf", front(KX, PF, ZV), 0.0452, 48, 0.0); disc("vx_tv_uhf", "tv_uhf", front(KX, PF, ZU), 0.0324, 48, 0.0)
decal("tv_vu", front(KX - 0.0560, PF, ZV + 0.0580), 0.024, 0.008); decal("tv_uu", front(KX - 0.0560, PF, ZU + 0.0280), 0.024, 0.008)


def tvknob(p, z, r, **k):
    a = lathe(p + "_sk", [(r, 0), (r, -0.0025), (r * 0.93, -0.0042), (r * 0.74, -0.0050)], (KX, PF - 0.0006, z), "chrome", "Y", 44, **k)
    return a, [a, fluted(p + "_bd", r * 0.74, 0.0150, (KX, PF - 0.0054, z), "black", "Y", 24, 0.06, 0.0012, **k), lathe(p + "_cp", [(r * 0.60, 0), (r * 0.58, -0.0012), (0, -0.0014)], (KX, PF - 0.0204, z), "chrome", "Y", 32, **k),
               box(p + "_gr", (r * 0.34, 0.0110, r * 1.24), (KX, PF - 0.0245, z), "black", 0.0020, 3, **k), box(p + "_pt", (0.0018, 0.0008, r * 0.42), (KX, PF - 0.0302, z + r * 0.36), "papers_edge", 0, **k)]


sk, knob = tvknob("tv_kv", ZV, 0.0285, mover="tvknob")
tvknob("tv_ku", ZU, 0.0205)
for i in range(3):
    x = KX + (i - 1) * 0.0400
    lathe(f"tv_cw{i}", [(0.0105, 0), (0.0105, -0.0008), (0, -0.0008)], (x, PF, ZC), "chrome", "Y", 28)
    fluted(f"tv_ck{i}", 0.0086, 0.0125, (x, PF - 0.0008, ZC), "black", "Y", 18)
    b = box(f"tv_cl{i}", (0.0012, 0.0006, 0.0066), (0, 0, 0), "papers_edge", 0); b.data.transform(Matrix.Translation((x, PF - 0.0135, ZC)) @ Matrix.Rotation((-0.7, 0.3, 0.9)[i], 4, "Y") @ Matrix.Translation((0, 0, 0.0040)))
decal("tv_labels", front(KX, PF, ZC - 0.0165), 0.126, 0.0082)
box("tv_gb", (0.136, 0.0012, 0.1420), (KX, PF + 0.0002, TVZ - 0.1125), "void", 0)
for i in range(20):
    prof(f"vx_tv_g{i}", [(PF - 0.0002, TVZ - 0.0465 - i * 0.0070), (PF - 0.0040, TVZ - 0.0480 - i * 0.0070), (PF - 0.0040, TVZ - 0.0492 - i * 0.0070), (PF - 0.0002, TVZ - 0.0500 - i * 0.0070)], KX - 0.067, KX + 0.067, "steel", 0)
for x in (-0.045, 0, 0.045):
    box(f"vx_tv_gv{x}", (0.0022, 0.0020, 0.1420), (KX + x, PF - 0.0044, TVZ - 0.1125), "steel", 0)
decal("tv_solid", front(KX, PF, TVZ - 0.1945), 0.092, 0.0092)
decal("tv_badge", front(SX_, TF - 0.0010, TVZ - 0.1955), 0.105, 0.0148)
for i, (x, z) in enumerate(((KX - 0.069, 0.200), (KX + 0.069, 0.200), (KX - 0.069, -0.200), (KX + 0.069, -0.200))):
    screw(f"tv_scr{i}", (x, PF + 0.0002, TVZ + z), "Y", 0.0024, -1, i * 0.7)
for x in (-0.25, 0.25):
    for y in (-0.09, 0.13):
        lathe(f"tv_ft{x}{y}", [(0.016, 0), (0.019, 0.004), (0.015, 0.026), (0, 0.026)], (x, y, 0.615), "black", seg=20)
# rabbit ears
AZ = TVZ + 0.216
lathe("ant_b", [(0.058, 0), (0.060, 0.004), (0.056, 0.013), (0.034, 0.024), (0.016, 0.028), (0, 0.029)], (-0.04, 0.045, AZ), "black", seg=44)
lathe("ant_r", [(0.0606, 0.0035), (0.0612, 0.0050), (0.0600, 0.0065)], (-0.04, 0.045, AZ), "chrome", seg=44, caps=False)
fluted("ant_d", 0.0095, -0.0070, (-0.04, 0.004, AZ + 0.0160), "chrome", "Y", 14, 0.08, -0.0010)
for s, tip in ((-1, (-0.29, 0.085, 0.425)), (1, (0.20, 0.090, 0.375))):
    p0, p1 = Vector((-0.04 + s * 0.017, 0.045, AZ + 0.030)), Vector((tip[0], tip[1], AZ + tip[2]))
    lathe(f"ant_j{s}", [(0, -0.0062), (0.0044, -0.0044), (0.0062, 0), (0.0044, 0.0044), (0, 0.0062)], p0, "chrome", seg=18)
    for i, (a, c, r) in enumerate(((0, 0.36, 0.0031), (0.34, 0.60, 0.0025), (0.58, 0.82, 0.0019), (0.80, 1.0, 0.0014))):
        n = 5
        sweep(f"vx_ant{s}{i}", [p0.lerp(p1, a + (c - a) * j / n) for j in range(n + 1)], r, "chrome", 10)
    lathe(f"ant_t{s}", [(0, -0.0038), (0.0027, -0.0027), (0.0038, 0), (0.0027, 0.0027), (0, 0.0038)], p1, "chrome", seg=14)
sweep("vx_ant_w", spline([(-0.04, 0.098, AZ + 0.006), (-0.020, 0.140, AZ + 0.010), (0.010, 0.172, AZ - 0.004), (0.020, 0.190, AZ - 0.080), (0.010, 0.215, AZ - 0.150)], 7), 0.0030, "wood_dark", 6, 0.35)
tvb = [o for o in since(mark) if not o.name.startswith(("ant_", "vx_ant"))]
finish(tg, "s_tv", uv=False)
reg(tg, mover="tvscreen")
mark0 = [o for o in since(mark) if o is not tg]
place(tv_stand + vcr + mark0 + [tg], (TX, TY, 0), TR)
anchor("tv", tvb + [tg]); anchor("tvscreen", [tg]); anchor("tvknob", [sk], pad=0.02); anchor("vcr", vcr)
