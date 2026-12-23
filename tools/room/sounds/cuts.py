# What each sound is made from. Runs inside cut.py.
T = {n: take(n) for n in NAMES}
fx = {}


def each(name, src, lo=0, hi=SR / 2, rms=0.16, tail=0.06, pick=None, longest=9.0, **k):
    x = band(T[src], lo, hi)
    seg = hits(x, **k)
    fx[name] = [level(clip(x, a, min(b, a + longest), tail), rms=rms) for i, (a, b) in enumerate(seg) if pick is None or i in pick]


def one(name, src, *spans, lo=0, hi=SR / 2, rms=0.16, tail=0.12, x=0.05):
    y = band(T[src], lo, hi)
    fx.setdefault(name, []).append(level(join(*[clip(y, a, b, tail if i == len(spans) - 1 else 0.0) for i, (a, b) in enumerate(spans)], x=x) if len(spans) > 1 else clip(y, *spans[0], tail), rms=rms))


each("type", "typekeys", 60, pick=range(1, 13))
one("return", "typereturn", (0.82, 3.98), lo=60, rms=0.17)
one("open", "drawer", (0.05, 0.62), (2.02, 2.60), lo=45, rms=0.20, tail=0.3, x=0.12)
one("shut", "drawer", (3.90, 4.75), lo=45, rms=0.22, tail=0.2)
each("paper", "paper", 90, rms=0.13, tail=0.10)
one("lift", "phone", (0.38, 1.40), lo=60); one("hang", "phone", (4.32, 4.76), lo=60, rms=0.18)
each("button", "phonekeys", 80, rms=0.12)
each("pckey", "pckeys", 90, rms=0.11)
one("pcstart", "pcstart", (0.13, 6.40), lo=40, rms=0.16, tail=0.6)
each("dial", "tvdial", 45, rms=0.19, longest=0.45)
one("tvon", "tvon", (0.52, 1.35), lo=30, rms=0.17, tail=0.5)
each("slide", "slide", 60, rms=0.18, pick=[0, 2, 3, 4, 6])
each("switch", "switch", 70, rms=0.13, down=34)
# footsteps outside: the wet pavement hiss is cut away, and what is left is dulled by the glass
for a in (1.105, 2.185, 3.375, 5.045, 6.195, 7.515):
    x = band(T["steps"], 90, 2600)
    i = int(a * SR); i += int(np.abs(x[i - 4800:i + 9600]).mean(1).argmax()) - 4800
    fx.setdefault("step", []).append(level(clip(x, i / SR - 0.03, i / SR + 0.10, 0.12, 0.012), rms=0.12))
one("car", "car", (0.02, 3.6), lo=45, hi=5200, rms=0.14, tail=1.2)
for s in ((0.03, 1.22), (2.40, 3.62), (4.46, 6.1)):
    one("chair", "chair", s, lo=70, rms=0.11, tail=0.25)
one("knock", "knock", (0.13, 0.95), lo=50, rms=0.19, tail=0.2); one("knock", "knock", (1.46, 2.35), lo=50, rms=0.19, tail=0.2)
one("handle", "knock", (4.53, 5.18), lo=70, rms=0.13); one("handle", "knock", (5.47, 6.30), lo=70, rms=0.13)
one("building", "building", (0.05, 9.0), lo=40, hi=1900, rms=0.10, tail=0.7)
one("thunder", "thunder", (0.30, 7.3), lo=28, hi=900, rms=0.16, tail=1.0)
each("tick", "clock", 300, rms=0.08, pick=range(0, 9), longest=0.09, tail=0.03)
each("pencil", "pencils", 120, rms=0.13)
each("seed", "seeds", 150, rms=0.13)
each("lockdial", "padlock", 200, rms=0.11, pick=range(0, 5))
one("lockopen", "padlock", (2.98, 4.92), lo=80, rms=0.17); one("rattle", "padlock", (3.0, 3.62), lo=80, rms=0.16)
one("breaker", "breaker", (0.12, 1.5), lo=35, rms=0.22, tail=0.6)

beds = {
    "rain": level(loop(band(T["rain"], 90, 7500), 1.0, 13.0, 2.0), rms=0.10),
    "vent": level(loop(band(T["vent"], 35, 2500), 1.5, 11.0, 2.0), rms=0.10),
    "lights": level(loop(band(take("lights", 2), 45, 7000), 1.5, 8.5, 1.5), rms=0.10),
    "projfan": level(loop(band(T["projfan"], 60, 8000), 1.5, 8.5, 1.5), rms=0.10),
}
os.makedirs(OUT, exist_ok=True)
info = {"mark": MARK, "fx": {}, "beds": {}}


def pack(name, groups, ch, rate, gap):
    t, parts, burst = 0.0, [], np.zeros((int(SR * 0.3), 2), np.float32)
    burst[int(MARK * SR):int(MARK * SR) + 96] = 0.9 * np.sign(np.sin(np.arange(96) * 2 * np.pi / 24 + 0.1))[:, None]
    parts.append(burst); t = 0.3
    for k, vs in groups.items():
        for v in vs:
            info[name].setdefault(k, []).append([round(t, 4), round(len(v) / SR, 4)])
            pad = np.zeros((int(gap * SR), 2), np.float32)
            if name == "beds":            # run past the loop point, so filters and decoders never meet silence
                lead = int(gap * SR)
                parts += [v[-lead:], v, v[:lead]]
                info[name][k][-1][0] = round(t + gap, 4); t += 2 * gap + len(v) / SR
            else:
                parts += [v, pad]; t += len(v) / SR + gap
    y = np.concatenate(parts)
    if ch == 1:
        y = np.repeat(y.mean(1, keepdims=True), 1, 1)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(ch), "-i", "-", "-codec:a", "libmp3lame", "-b:a", rate, "-ar", "44100", f"{OUT}/{name}.mp3"], input=y.astype("<f4").tobytes(), check=True)
    print(name, f"{len(y)/SR:.1f}s", os.path.getsize(f"{OUT}/{name}.mp3") // 1024, "KB, peak", round(float(np.abs(y).max()), 2))


pack("fx", fx, 1, "80k", 0.06)
pack("beds", {k: [v] for k, v in beds.items()}, 2, "112k", 0.10)
json.dump(info, open(f"{OUT}/audio.json", "w"), separators=(",", ":"))
for k, v in fx.items():
    print(k.ljust(9), len(v), "x", " ".join(f"{len(q)/SR:.2f}s/{20*np.log10(np.abs(q).max()+1e-9):.0f}dB" for q in v))
x = beds["lights"].mean(1); F = np.abs(np.fft.rfft(x)) ** 2; f = np.fft.rfftfreq(len(x), 1 / SR)
print("lights by band", {b: round(float(10 * np.log10(F[(f >= b[0]) & (f < b[1])].sum() / F.sum() + 1e-12)), 1) for b in ((20, 90), (90, 200), (200, 800), (800, 3000), (3000, 9000))}, "top", sorted({round(float(f[i])) for i in np.argsort(F)[-14:]}))
for k, v in beds.items():
    j = np.abs(v[0] - v[-1]).max(); print(k, "loop seam step", round(float(j), 4), "typical step", round(float(np.abs(np.diff(v[:, 0])).mean()), 4))
