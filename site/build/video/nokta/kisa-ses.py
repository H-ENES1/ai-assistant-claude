# Shorts sesleri: ekrandaki her çarpma, patlama ve nota kendi anında çalınır; altında "nokta" videolarının sentezlenmiş müziği kısık durur.
#   node kaydet.cjs ses <video> <dil> 1080 1920 olay.json && python3 kisa-ses.py olay.json <video> çıktı.wav
import json
import sys
import wave
import numpy as np
import muzik as M

SR, T, band, fade = M.SR, M.T, M.band, M.fade
rng = np.random.default_rng(7)
# Ölçü başına düzen (0 yalnız melodi … 3 dolu); sahneler 2,4 sn'lik ölçülere oturur, son akor kapanış kartında çalar
M.FORM.update({'limit': [1, 2, 2, 1, 0, 2], 'gecmis': [1, 1, 2, 3, 1, 2], 'tiko': [0, 1, 2, 1, 2, 0, 3]})


def tok(v, r):  # tahta top
    t = T(0.09)
    f = 5200 / max(8, r) ** 0.42 * rng.uniform(0.9, 1.12)
    return fade(np.sin(2 * np.pi * f * t) * np.exp(-t * 62) + 0.45 * np.sin(2 * np.pi * 2.71 * f * t) * np.exp(-t * 120) + 0.25 * band(rng.standard_normal(len(t)), 900, 5000) * np.exp(-t * 160), 0.001, 0.01)


def pop():
    t = T(0.085)
    f0 = rng.uniform(330, 470)
    return fade(np.sin(2 * np.pi * np.cumsum(f0 + 1500 * t / 0.085 * f0 / 400) / SR) * np.exp(-t * 34), 0.002, 0.01)


def thud():
    t = T(0.5)
    return fade(np.sin(2 * np.pi * np.cumsum(44 + 90 * np.exp(-t * 26)) / SR) * np.exp(-t * 7) + 0.2 * band(rng.standard_normal(len(t)), 80, 900) * np.exp(-t * 26), 0.002, 0.1)


def whoosh():
    t = T(0.55)
    n = rng.standard_normal(len(t))
    e = np.sin(np.pi * np.minimum(1, t / 0.55)) ** 2
    return (band(n, 300, 1400) * (1 - t / 0.55) + band(n, 1400, 6000) * (t / 0.55)) * e


def main(src, name, dst):
    d = json.load(open(src))
    n = int(d['dur'] * SR)
    x = np.zeros((n, 2))
    m = M.make('marimba', name)[:n] * 0.5
    x[:len(m)] += m
    last = {}
    for e in sorted(d['ev'], key=lambda q: q['t']):
        k, t = e['k'], e['t']
        gap = {'hit': 0.011, 'pop': 0.017}.get(k, 0)
        if t - last.get(k, -9) < gap:
            continue
        last[k] = t
        pan = np.clip((e.get('x', 540) - 540) / 700, -0.8, 0.8)
        if k == 'hit':
            s, a = tok(e['v'], e['r']) if e['r'] < 120 else thud(), 0.2 * min(1, (e['v'] / 1900) ** 1.3) * (1 if e['r'] < 120 else 2.2)
        elif k == 'pop':
            s, a = pop(), 0.2
        elif k == 'thud':
            s, a = thud(), 0.62 * e.get('v', 1)
        elif k == 'whoosh':
            s, a = whoosh(), 0.17
        else:
            s, a = M.marimba(e['m'], 1.2), 0.24
        i = int(t * SR)
        s = s[:max(0, n - i)]
        if len(s):
            x[i:i + len(s)] += np.stack([s * np.cos((pan + 1) * np.pi / 4), s * np.sin((pan + 1) * np.pi / 4)], 1) * a * 1.4
    x = np.tanh(x * 1.25)
    x *= 0.85 / np.max(np.abs(x))
    f = int(0.5 * SR)
    x[-f:] *= np.linspace(1, 0, f)[:, None]
    with wave.open(dst, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    print('ok', dst, round(n / SR, 2), 'sn', len(d['ev']), 'olay')


main(*sys.argv[1:4])
