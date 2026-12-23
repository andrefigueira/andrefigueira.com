"""Lightmap unwrap for room.py. Splits every mesh into flat charts, gives the ones you can
see from the chair (or from any close-up) the texels, and packs them with no overlap."""
from collections import deque

VIEWS = [Vector(v) for v in ((0, -1.0, 1.36), (0, 0.5, 1.5), (0.1, 0.9, 1.5), (-1.7, 0.4, 1.8), (-2.0, 0.3, 0.9), (1.2, 0.5, 1.1), (-0.6, 0.18, 1.4), (-1.2, -1.2, 1.2), (1.2, -1.2, 1.4), (0.2, 0.2, 2.2), (0.0, 0.0, 0.5), (-0.6, -0.2, 1.2))]
BOOST = {"desk_top": 2.4, "cork": 1.5, "poster": 1.6, "believe": 1.4, "legal": 1.6, "memo": 1.6, "file": 1.4, "pc_case": 1.5, "mon": 1.6, "mon_lip": 1.6, "kb": 1.5, "tv": 1.4, "floor": 1.0, "back_a": 1.35, "back_b": 1.35, "back_d": 1.35, "back_lo": 1.2, "sill": 1.6, "jamb0": 1.6, "jamb1": 1.6}


def charts_of(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    bm.normal_update()
    left, out = set(range(len(bm.faces))), []
    while left:
        seed = max(left, key=lambda i: bm.faces[i].calc_area()) if len(left) < 400 else next(iter(left))
        n0 = bm.faces[seed].normal.copy()
        left.discard(seed)
        q, group = deque([seed]), [seed]
        while q:
            for e in bm.faces[q.popleft()].edges:
                for f in e.link_faces:
                    if f.index in left and f.normal.dot(n0) > 0.62:
                        left.discard(f.index)
                        group.append(f.index)
                        q.append(f.index)
        n = Vector()
        for i in group:
            n += bm.faces[i].normal * bm.faces[i].calc_area()
        n = n.normalized() if n.length > 1e-9 else n0
        edge = max((e for i in group for e in bm.faces[i].edges), key=lambda e: e.calc_length())
        u = edge.verts[1].co - edge.verts[0].co
        u -= n * u.dot(n)
        u = u.normalized() if u.length > 1e-7 else n.orthogonal().normalized()
        v = n.cross(u)
        pts = [(l.index, l.vert.co) for i in group for l in bm.faces[i].loops]
        uv = np.array([(p.dot(u), p.dot(v)) for _, p in pts])
        lo = uv.min(0)
        c = sum((bm.faces[i].calc_center_median() for i in group), Vector()) / len(group)
        probe = [c] + [bm.faces[i].calc_center_median() for i in group[:: max(1, len(group) // 4)]]
        big = max(uv.max(0) - lo)
        if big > 0.5 and len(group) == 1:
            probe += [c.lerp(x.co, 0.9) for x in bm.faces[group[0]].verts]
        out.append(dict(o=o, loops=[i for i, _ in pts], uv=uv - lo, size=uv.max(0) - lo, n=n, probe=probe))
    bm.free()
    return out


def visible(c, dg):
    if c["o"].get("mover", "").startswith(("drawer", "deskdrawer")) or c["o"].name == "nook":
        return True
    for v in VIEWS:
        for p in c["probe"]:
            p = p + c["n"] * 0.0015
            d = v - p
            if d.dot(c["n"]) <= 0:
                continue
            hit, *_ = scene.ray_cast(dg, p, d.normalized(), distance=d.length)
            if not hit:
                return True
    return False


def pack(charts, size, density, pad=3):
    """Skyline packing. Returns positions in pixels, or None if they do not fit."""
    rects = []
    for i, c in enumerate(charts):
        w, h = (c["size"] * density * c["k"])
        w, h = max(1.5, w), max(1.5, h)
        turn = h > w
        rects.append((i, int(math.ceil(max(w, h))) + 1 + pad * 2, int(math.ceil(min(w, h))) + 1 + pad * 2, turn))
    rects.sort(key=lambda r: (-r[2], -r[1]))
    x = y = row = 0
    # rows, with the space to the right of each row reused by later, shorter pieces
    shelves, pos = [], {}
    for i, w, h, turn in rects:
        for s in shelves:
            if h <= s[2] and s[0] + w <= size:
                pos[i] = (s[0], s[1], turn)
                s[0] += w
                break
        else:
            if y + h > size:
                return None
            shelves.append([w, y, h])
            pos[i] = (0, y, turn)
            y += h
    return pos


def unwrap(obs, size):
    dg = bpy.context.evaluated_depsgraph_get()
    charts = [c for o in obs for c in charts_of(o)]
    seen = 0
    for c in charts:
        v = visible(c, dg)
        seen += v
        c["k"] = BOOST.get(c["o"].name, 1.0) if v else 0.16
    lo, hi, best = 20.0, 900.0, None
    for _ in range(13):
        mid = (lo + hi) / 2
        p = pack(charts, size, mid)
        if p:
            lo, best = mid, (mid, p)
        else:
            hi = mid
    density, pos = best
    for o in obs:
        o.data.uv_layers[0].name = "uv"
        o.data.uv_layers.new(name="lm")
    for i, c in enumerate(charts):
        x, y, turn = pos[i]
        uv = c["uv"] * density * c["k"]
        if turn:
            uv = np.stack([uv[:, 1], c["size"][0] * density * c["k"] - uv[:, 0]], 1)
        uv = (uv + (x + 3.5, y + 3.5)) / size
        lay = c["o"].data.uv_layers["lm"].data
        for li, q in zip(c["loops"], uv):
            lay[li].uv = q
    for o in obs:
        o.data.uv_layers.active = o.data.uv_layers["lm"]
    return len(charts), seen, density
