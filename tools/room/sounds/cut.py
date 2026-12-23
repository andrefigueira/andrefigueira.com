"""Cuts the raw takes into two small files the site plays from: fx (hits) and beds (loops).

    python3 cut.py list     show the hits found in every take
    python3 cut.py          write public/room/audio/{fx,beds}.mp3 and audio.json

MP3 decoders add a little silence at the front, and not all by the same amount. Each file
opens with a short burst at MARK seconds, so the site can measure the shift and correct for it.
"""
import json, os, subprocess, sys, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "../build/sounds")
OUT = os.path.abspath(os.path.join(HERE, "../../../public/room/audio"))
SR, MARK = 48000, 0.1


def take(name, n=1):
    w = wave.open(f"{RAW}/{name}_{n}.wav")
    assert w.getframerate() == SR
    return np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, w.getnchannels()).astype(np.float32) / 32768


def band(x, lo=0, hi=SR / 2, soft=0.25):
    """Gentle high and low pass in one go, edges a quarter octave wide."""
    F, f = np.fft.rfft(x, axis=0), np.fft.rfftfreq(len(x), 1 / SR)
    g = np.ones_like(f)
    if lo:
        g *= 1 / (1 + (lo / np.maximum(f, 1e-3)) ** (2 / soft))
    if hi < SR / 2:
        g *= 1 / (1 + (f / hi) ** (2 / soft))
    return np.fft.irfft(F * g[:, None], len(x), axis=0).astype(np.float32)


def hits(x, gap=0.22, down=30, pre=0.006, least=0.03):
    """Stretches louder than `down` dB under the peak, joined when closer than `gap`."""
    h = int(SR * 0.004)
    e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(h) / h, "same"))
    on = np.flatnonzero(e > e.max() * 10 ** (-down / 20))
    cut = np.flatnonzero(np.diff(on) > gap * SR)
    a, b = np.r_[on[0], on[cut + 1]], np.r_[on[cut], on[-1]]
    return [(max(0, s / SR - pre), t / SR) for s, t in zip(a, b) if (t - s) / SR > least]


def clip(x, a, b, tail=0.06, fin=0.002):
    y = x[int(a * SR):int(min(len(x) / SR, b + tail) * SR)].copy()
    i, o = max(1, int(fin * SR)), min(len(y) // 2, int(tail * SR))
    y[:i] *= np.linspace(0, 1, i)[:, None]
    if o:
        y[-o:] *= (np.linspace(1, 0, o) ** 2)[:, None]
    return y


def join(*parts, x=0.05):
    out = parts[0]
    n = int(x * SR)
    r = np.linspace(0, 1, n)[:, None]
    for p in parts[1:]:
        out = np.concatenate([out[:-n], out[-n:] * np.sqrt(1 - r) + p[:n] * np.sqrt(r), p[n:]])
    return out


def level(y, peak=0.8, rms=None):
    """Even out by the loudest 50 ms, then make sure nothing clips."""
    if rms:
        n = min(len(y), int(SR * 0.05))
        c = np.cumsum(np.r_[0, (y ** 2).mean(1)])
        y = y * rms / max(1e-6, np.sqrt((c[n:] - c[:-n]).max() / n))
    return y * min(1 if rms else 9, peak / max(1e-6, np.abs(y).max()))


def loop(x, a, b, fade=1.0):
    """A stretch whose end runs into its own start."""
    n, y = int(fade * SR), x[int(a * SR):int((b + fade) * SR)].copy()
    r = np.linspace(0, 1, n)[:, None]
    y[:n] = y[:n] * np.sqrt(r) + y[-n:] * np.sqrt(1 - r)
    return y[:-n]


NAMES = sorted({f.rsplit("_", 1)[0] for f in os.listdir(RAW) if f.endswith(".wav")})
if sys.argv[1:] == ["list"]:
    for n in NAMES:
        if n not in ("rain", "vent", "lights", "projfan"):
            x = take(n)
            print(n.ljust(11), f"{len(x)/SR:4.1f}s", " ".join(f"{a:.2f}-{b:.2f}({20*np.log10(np.abs(x[int(a*SR):int(b*SR)+1]).max()+1e-9):.0f})" for a, b in hits(x)))
    sys.exit()
exec(open(os.path.join(HERE, "cuts.py")).read())
