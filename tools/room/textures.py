"""Tiling surface textures for the basement, made with numpy so nothing is licensed in.

Each texture is written as <name>.png (sRGB albedo) and <name>_n.png (normal map).
Run: python3 textures.py
"""
import os
import subprocess
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "build")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(1013)


def noise(n, beta, ax=1.0, ay=1.0, lo=0.0):
    """Periodic 1/f^beta noise, normalised to mean 0 and std 1. ax/ay stretch it."""
    fx = np.fft.fftfreq(n)[None, :] * n * ax
    fy = np.fft.fftfreq(n)[:, None] * n * ay
    f = np.sqrt(fx**2 + fy**2)
    f[0, 0] = 1
    amp = f ** (-beta / 2)
    amp[f < lo] = 0
    amp[0, 0] = 0
    s = np.fft.fft2(rng.standard_normal((n, n))) * amp
    v = np.real(np.fft.ifft2(s))
    return (v - v.mean()) / v.std()


def blur(a, r):
    n = a.shape[0]
    f = np.fft.fftfreq(n)
    g = np.exp(-2 * (np.pi * r) ** 2 * (f[None, :] ** 2 + f[:, None] ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def save(name, rgb, height=None, strength=2.0):
    def write(path, arr):
        arr = (np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)
        h, w = arr.shape[:2]
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
             "-s", f"{w}x{h}", "-i", "-", path], input=arr.tobytes(), check=True)
    write(f"{OUT}/{name}.png", rgb)
    if height is not None:
        dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
        dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
        nrm = np.dstack([-dx, dy, np.ones_like(dx)])
        nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
        write(f"{OUT}/{name}_n.png", nrm * 0.5 + 0.5)


def col(*c):
    return np.array(c, dtype=float)[None, None, :]


N = 1024
Y, X = np.mgrid[0:N, 0:N].astype(float)


def block_wall():
    """Painted cinder block, 1.6 m across: 4 blocks by 8 courses, half-bond."""
    bw, bh = N / 4, N / 8
    row = np.floor(Y / bh)
    xx = (X + (row % 2) * bw / 2) % N
    wob = blur(noise(N, 2.2), 3) * 1.1
    dx = np.minimum(xx % bw, bw - xx % bw) + wob
    dy = np.minimum(Y % bh, bh - Y % bh) + wob
    d = np.minimum(dx, dy)
    face = smooth(2.0, 8.0, d)
    pores = smooth(1.25, 2.4, noise(N, 0.9, lo=22))
    pores = blur(pores, 0.8) * face
    grit = noise(N, 1.2, lo=12)
    roller = noise(N, 1.7, lo=30)
    h = face * 5.0 - pores * 3.0 + grit * 0.22 + roller * 0.16 + blur(noise(N, 2.6), 4) * 0.5
    bid = (row * 7 + np.floor(xx / bw) * 3).astype(int) % 32
    tone = rng.normal(0, 0.012, 32)[bid]
    grime = noise(N, 2.4)
    drip = noise(N, 2.0, ax=1.0, ay=7.0)
    v = 0.80 + tone + grit * 0.008 + grime * 0.02 - smooth(0.7, 2.6, drip) * 0.07
    v = v * (0.80 + 0.20 * face) - pores * 0.12
    chips = smooth(2.35, 2.6, blur(noise(N, 1.9), 1.2) * 1.15) * face
    rgb = v[..., None] * col(1.0, 0.985, 0.95)
    rgb = rgb * (1 - chips[..., None]) + chips[..., None] * col(0.46, 0.45, 0.43)
    save("block", rgb, h - chips * 1.4, 0.55)


def floor_tile():
    """Vinyl composition tile, 1.22 m across: 4 by 4, worn and waxed."""
    t = N / 4
    ix, iy = np.floor(X / t), np.floor(Y / t)
    chk = ((ix + iy) % 2)[..., None]
    a, b = col(0.46, 0.415, 0.33), col(0.235, 0.245, 0.215)
    fleck = noise(N, 0.7, ax=0.5, lo=18)
    fleck2 = noise(N, 1.0, ax=1.0, ay=0.5, lo=12)
    base = a * chk + b * (1 - chk)
    base = base * (1 + 0.07 * fleck[..., None]) + smooth(1.3, 2.2, fleck2)[..., None] * 0.10
    tid = (ix + iy * 4).astype(int)
    base *= 1 + rng.normal(0, 0.035, 16)[tid][..., None]
    d = np.minimum(np.minimum(X % t, t - X % t), np.minimum(Y % t, t - Y % t))
    seam = 1 - smooth(0.4, 2.0, d)
    dirt = smooth(-0.4, 2.0, noise(N, 2.3))
    scuff = smooth(2.0, 2.9, noise(N, 1.5, ax=0.22, ay=1.3, lo=6))
    base *= (1 - 0.22 * dirt - 0.55 * seam)[..., None]
    base = base * (1 - 0.5 * scuff[..., None])
    h = -seam * 1.6 + blur(noise(N, 2.4), 5) * 0.5 + noise(N, 1.4, lo=40) * 0.05
    save("floor", base, h, 0.5)


def ceiling():
    """Mineral-fibre ceiling tile, one 0.6 m tile."""
    fis = smooth(1.35, 1.9, noise(N, 1.3, ax=0.6, ay=1.6, lo=16))
    pin = smooth(2.0, 2.8, noise(N, 0.4, lo=70))
    hole = np.clip(blur(np.maximum(fis, pin), 0.9), 0, 1)
    v = 0.86 + noise(N, 2.2) * 0.012 - hole * 0.34
    d = np.minimum(np.minimum(X, N - X), np.minimum(Y, N - Y))
    v *= 0.86 + 0.14 * smooth(0, 14, d)
    save("ceiling", v[..., None] * col(1, 0.985, 0.94), -hole * 3 + noise(N, 1.6, lo=20) * 0.12, 0.6)


def wood():
    """Quarter-sawn oak laminate, grain along X, 1 m across."""
    warp = blur(noise(N, 3.0, ax=5.0), 6)
    rings = np.sin((Y / N * 22 + warp * 1.1) * 2 * np.pi)
    grain = noise(N, 1.1, ax=9.0, ay=0.55, lo=3)
    fine = noise(N, 0.6, ax=26.0, ay=0.7, lo=20)
    v = 0.5 + 0.12 * rings + 0.14 * grain + 0.06 * fine
    v = np.clip(v, 0, 1)[..., None]
    rgb = col(0.215, 0.115, 0.055) * (1 - v) + col(0.50, 0.305, 0.165) * v
    pore = smooth(1.5, 2.4, noise(N, 0.8, ax=14.0, ay=0.6, lo=30))
    rgb *= 1 - 0.45 * pore[..., None]
    wear = smooth(1.2, 2.6, noise(N, 2.2))
    rgb = rgb * (1 + 0.16 * wear[..., None])
    save("wood", rgb, -pore * 1.0 + grain * 0.10, 0.45)


def cork():
    n = 1024
    a, b, c = noise(n, 1.0, lo=20), noise(n, 0.7, lo=45), noise(n, 1.6, lo=8)
    v = 0.5 + 0.10 * a + 0.09 * b + 0.05 * c
    dark = smooth(1.35, 2.0, noise(n, 1.0, lo=28))
    rgb = col(0.36, 0.215, 0.115) * (1 - v[..., None]) + col(0.80, 0.585, 0.37) * v[..., None]
    rgb *= 1 - 0.55 * dark[..., None]
    save("cork", rgb, a * 0.35 + b * 0.25 - dark * 1.4, 0.6)


def metal():
    """Office enamel over steel: orange peel, rubs and a few scratches."""
    peel = noise(N, 1.6, lo=36)
    rub = smooth(1.5, 2.8, noise(N, 2.0, lo=2))
    scr = np.zeros((N, N))
    for _ in range(46):
        x, y, ang = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(-0.5, 0.5) + (np.pi / 2) * rng.integers(0, 2)
        for t in np.arange(0, rng.uniform(20, 170), 0.5):
            scr[int(y + np.sin(ang) * t) % N, int(x + np.cos(ang) * t) % N] = rng.uniform(0.5, 1)
    scr = np.clip(blur(scr, 0.5) * 1.8, 0, 1)
    v = 0.84 + noise(N, 2.3) * 0.022 + peel * 0.006 - rub * 0.06 + scr * 0.12
    save("metal", v[..., None] * col(1, 1, 1), peel * 0.12 - scr * 0.8, 0.5)


def board():
    """Grey-brown archive cardboard."""
    fib = noise(N, 0.9, ax=0.4, ay=1.2, lo=18)
    flute = np.sin(X / N * 2 * np.pi * 90)
    blot = noise(N, 2.3)
    v = 0.86 + fib * 0.018 + flute * 0.012 + blot * 0.03
    save("card", v[..., None] * col(1, 0.985, 0.955), flute * 0.35 + fib * 0.12, 0.45)


if __name__ == "__main__":
    import sys
    jobs = dict(block=block_wall, floor=floor_tile, ceiling=ceiling, wood=wood, cork=cork, metal=metal, card=board)
    for k in (sys.argv[1:] or jobs):
        jobs[k]()
        print("texture", k)
