# "Nokta" videolarının müziği: tamamen kodla sentezlenir, hazır ses ya da telifli malzeme yok (numpy).
#   python muzik.py <marimba|gitar> <yt|li> <çıktı.wav>
# 100 vuruş/dk, ölçü 2,4 sn: sahne geçişleri ölçü başına denk gelir. Düzen sahnelere göre açılıp kısılır.
import sys
import wave
import numpy as np

SR, BEAT = 44100, 0.6
BAR, S16 = 4 * BEAT, BEAT / 4
# Sahne başına ölçüler: 0 yalnız melodi, 1 + bas ve shaker, 2 + davul, 3 dolu. Sıra nokta.html'deki "order" ile aynı.
_F = {'h': [0, 0], 'z': [1, 1, 1], 'n': [2, 2, 2], 'p': [1, 1, 2], 'f': [3, 3, 3], 'm': [3, 3, 3], 'r': [2, 2, 2], 'w': [1, 1, 3, 3], 'k': [0, 1], 'e': [3, 3]}
FORM = {'yt': sum((_F[k] for k in 'hznpfmrwke'), []), 'li': sum((_F[k] for k in 'hznprwe'), [])}
rng = np.random.default_rng(22)
hz = lambda m: 440.0 * 2 ** ((m - 69) / 12)
T = lambda d: np.arange(int(d * SR)) / SR


def fade(s, a=0.003, r=0.03):
    na, nr = int(a * SR), int(r * SR)
    s[:na] *= np.linspace(0, 1, na)
    s[-nr:] *= np.linspace(1, 0, nr)
    return s


def band(x, lo, hi):
    F = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(F / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4), len(x))


def marimba(m, d=0.9):  # çubuğun kısmi sesleri 1 : 4 : 9,2, tizler çabuk söner
    t, f = T(d), hz(m)
    k = 5.5 * (f / 440) ** 0.5
    s = np.sin(2 * np.pi * f * t) * np.exp(-k * t) + 0.28 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-k * 3.6 * t) + 0.07 * np.sin(2 * np.pi * 9.2 * f * t) * np.exp(-k * 9 * t)
    return fade(s)


def pluck(m, d=1.8, bright=0.5):  # Karplus-Strong tel
    n, f = int(d * SR), hz(m)
    p = int(SR / f)
    x = rng.uniform(-1, 1, p)
    for _ in range(int(6 * (1 - bright)) + 1):
        x = 0.5 * (x + np.roll(x, 1))
    x -= x.mean()
    out, damp = [], 0.5 ** (1 / (f * 0.55))
    for _ in range(n // p + 1):
        out.append(x)
        x = damp * 0.5 * (x + np.roll(x, 1))
    s = np.concatenate(out)[:n]
    s = np.interp(np.arange(n) * (f * (p + 0.5) / SR), np.arange(n), s)  # tam sayı periyodun akort hatasını düzeltir
    return fade(s / (np.max(np.abs(s)) + 1e-9), 0.002, 0.2)


def keys(m, d=2.2):  # yumuşak elektrikli piyano
    t, f = T(d), hz(m)
    return fade(np.sin(2 * np.pi * f * t + 0.9 * np.exp(-5 * t) * np.sin(2 * np.pi * f * t)) * np.exp(-1.5 * t) * (1 + 0.12 * np.sin(2 * np.pi * 4.6 * t)), 0.006, 0.3)


def pad(m, d):
    t, f = T(d), hz(m)
    return fade(sum(np.sin(2 * np.pi * f * q * t + q) for q in (0.998, 1.0, 1.003)) / 3, 0.5, 0.7)


def bass(m, d):
    t, f = T(d), hz(m)
    return fade((np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t) + 0.1 * np.sin(6 * np.pi * f * t)) * np.exp(-2.2 * t), 0.006, 0.06)


def kick():
    t = T(0.26)
    return fade(np.sin(2 * np.pi * np.cumsum(46 + 80 * np.exp(-t * 34)) / SR) * np.exp(-t * 13))


def snap():
    t = T(0.16)
    e = sum(np.exp(-np.maximum(t - o, 0) * 70) * (t >= o) for o in (0, 0.011, 0.021))
    return band(rng.standard_normal(len(t)), 1100, 4200) * e


def shake():
    t = T(0.07)
    return band(rng.standard_normal(len(t)), 5000, 11000) * np.minimum(t / 0.012, 1) * np.exp(-t * 55)


# Akorlar: (bas, eşlik sesleri). Melodi: ölçü başına (onaltılık, nota, vurgu)
SONG = {
    'marimba': dict(  # Re majör: Dmaj9, Bm7, Gmaj7, A
        ch=[(38, [62, 66, 69, 73]), (35, [62, 66, 69, 71]), (43, [62, 66, 67, 71]), (45, [61, 64, 69, 71])],
        mel=[[(0, 78, 1), (3, 81, .8), (6, 83, 1), (8, 81, .7), (11, 78, .8), (14, 76, .6)], [(0, 74, 1), (3, 78, .8), (6, 76, .9), (10, 74, .7)],
             [(0, 71, .9), (3, 74, .8), (6, 76, .8), (8, 78, .9), (11, 81, .9), (14, 83, .8)], [(0, 81, 1), (4, 78, .7), (6, 76, .9), (11, 76, .5)],
             [(0, 78, 1), (3, 81, .8), (6, 83, 1), (8, 86, .9), (11, 83, .8), (14, 81, .6)], [(0, 78, 1), (4, 76, .7), (6, 74, .9), (12, 78, .6)],
             [(0, 83, 1), (3, 81, .8), (6, 78, .9), (8, 76, .8), (11, 78, .8)], [(0, 76, 1), (3, 78, .7), (6, 81, 1), (10, 83, .6)]]),
    'gitar': dict(  # Sol majör: Gmaj7, Em9, Cmaj7, D6
        ch=[(43, [59, 62, 66, 71]), (40, [59, 62, 66, 67]), (36, [59, 64, 67, 71]), (38, [57, 62, 66, 71])],
        mel=[[(0, 74, 1), (6, 78, .8), (8, 79, .9)], [(4, 78, .8), (8, 74, .9)], [(0, 76, 1), (6, 79, .8), (10, 78, .7)], [(0, 74, .9), (8, 69, .7)],
             [(0, 74, 1), (6, 78, .8), (8, 83, .9)], [(2, 81, .8), (8, 78, .9)], [(0, 79, 1), (6, 76, .8), (12, 74, .7)], [(0, 74, .9), (6, 76, .6), (8, 78, .8)]]),
}


def make(style, fmt):
    form, song, lead_n = FORM[fmt], SONG[style], 0
    dur = (len(form) + 1) * BAR
    n = int(dur * SR)
    dry, wet, low = np.zeros((n, 2)), np.zeros((n, 2)), np.zeros((n, 2))
    swing = 0.03 if style == 'gitar' else 0.012

    def add(at, s, g, pan=0.0, send=0.25, bus=None):
        i = max(0, int((at + rng.normal(0, 0.002)) * SR))
        s = s[:max(0, n - i)]
        if not len(s):
            return
        st = np.stack([s * np.cos((pan + 1) * np.pi / 4), s * np.sin((pan + 1) * np.pi / 4)], 1) * g * 1.4
        (dry if bus is None else bus)[i:i + len(s)] += st
        wet[i:i + len(s)] += st * send

    at16 = lambda b, k: b * BAR + k * S16 + (swing if k % 2 else 0)
    for b, e in enumerate(form):
        root, ch = song['ch'][b % 4]
        for k, m in enumerate(ch):
            add(b * BAR, pad(m, BAR + 0.7), 0.03, (-.6, .6, -.3, .3)[k], 0.5)
        for k, m, v in song['mel'][b % 8]:
            if style == 'marimba':
                add(at16(b, k), marimba(m), 0.30 * v, 0.12, 0.35)
                if e == 3:
                    add(at16(b, k), marimba(m + 12, 0.5), 0.07 * v, -0.4, 0.5)
            elif b >= 2:
                add(at16(b, k), keys(m), 0.17 * v, 0.2, 0.45)
        if style == 'marimba':
            if e >= 1:
                for k in (2, 5, 10, 13):  # eşlik, iki sesli
                    for q, m in enumerate(ch[1:3] if k % 4 == 2 else ch[2:4]):
                        add(at16(b, k), marimba(m, 0.5), 0.085, -0.45 + 0.2 * q)
        else:
            for k, q in zip((0, 3, 4, 6, 8, 10, 11, 14), (0, 1, 2, 3, 1, 2, 3, 2)):  # parmakla çalış
                add(at16(b, k), pluck(ch[q]), 0.15 if k % 8 == 0 else 0.115, (-.35, -.1, .15, .35)[q], 0.3)
            add(b * BAR, pluck(root + 12, 2.2, 0.2), 0.17, 0, 0.15)
        if e >= 1:
            for k, l, o in ((0, 1.5, 0), (6, .9, 0), (10, .9, 7 if e == 3 else 0)) if style == 'marimba' else ((0, 2.2, 0), (10, 1.2, 0)):
                add(at16(b, k), bass(root + o if root + o < 48 else root, l * BEAT), 0.15, 0, 0, low)
            for k in range(0, 16, 1 if e == 3 and style == 'marimba' else 2):
                add(at16(b, k), shake(), (0.34 if k % 4 == 2 else 0.17) * (1 if style == 'marimba' else .6), 0.35, 0.1)
        if e >= 2:
            for k in ((0, 7, 8) if e == 3 and style == 'marimba' else (0, 10)):
                add(at16(b, k), kick(), 0.26 if k in (0, 8) else 0.17, 0, 0, low)
            for k in (4, 12):
                add(at16(b, k), snap(), 0.34 if style == 'marimba' else 0.2, -0.1, 0.35)
    # kapanış: ana akor, kırık çalınır
    end, (root, ch) = len(form) * BAR, song['ch'][0]
    voice = marimba if style == 'marimba' else pluck
    for k, m in enumerate([ch[0], ch[1], ch[2], ch[1] + 12, ch[0] + 24]):
        add(end + k * 0.09, voice(m, 1.8), 0.2, -0.4 + 0.2 * k, 0.6)
    for m in ch:
        add(end, pad(m, BAR), 0.035, 0, 0.5)
    add(end, bass(root, 2.0), 0.17, 0, 0, low)
    # küçük oda yankısı
    t = T(1.4)
    for c in range(2):
        ir = band(rng.standard_normal(len(t)), 250, 5200) * np.exp(-t * 5.2)
        ir /= np.sqrt(np.sum(ir ** 2))
        N = 1 << int(np.ceil(np.log2(n + len(t))))
        dry[:, c] += 0.75 * np.fft.irfft(np.fft.rfft(wet[:, c], N) * np.fft.rfft(ir, N), N)[:n]
    x = np.tanh((dry + low) * 1.15)
    x *= 0.82 / np.max(np.abs(x))
    f = int(1.3 * SR)
    x[-f:] *= (np.linspace(1, 0, f) ** 1.5)[:, None]
    return x


if __name__ == '__main__':
    x = make(sys.argv[1], sys.argv[2])
    with wave.open(sys.argv[3], 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    print('ok', sys.argv[3], round(len(x) / SR, 2), 'sn')
