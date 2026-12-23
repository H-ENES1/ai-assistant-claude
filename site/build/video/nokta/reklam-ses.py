# Hikâyeli reklamların sesi (reklam.html). Her hikâyenin kendi müziği vardır, şakanın olduğu anda susar; kapanışta ortak ritim çalar.
# Her ses burada sentezlenir, kayıt ya da örnek kullanılmaz.
#   node kaydet.cjs ses <pil|kablo|menu|bardak> <dil> 1080 1920 olay.json && python3 reklam-ses.py olay.json <video> çıktı.wav
import json
import sys
import wave
import numpy as np
import muzik as M

SR, T, band, fade = M.SR, M.T, M.band, M.fade
rng = np.random.default_rng(11)
P2 = 2 * np.pi
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
noise = lambda t: rng.standard_normal(len(t))
sweep = lambda f: np.sin(P2 * np.cumsum(f) / SR)


# ---------- çalgılar ----------
def keys(m, d=1.6, a=1.0):  # yumuşak elektrikli piyano
    t = T(d); f = hz(m)
    return fade(np.sin(P2 * f * t + 1.1 * a * np.exp(-t * 5) * np.sin(P2 * f * t)) * np.exp(-t * 2.3) + 0.12 * np.sin(P2 * f * 4 * t) * np.exp(-t * 9), 0.004, 0.12)


def bass(m, d=0.4):
    t = T(d); f = hz(m)
    return fade((np.sin(P2 * f * t) + 0.35 * np.sin(P2 * 2 * f * t) + 0.12 * np.sin(P2 * 3 * f * t)) * np.exp(-t * 4.5), 0.004, 0.05)


def kick():
    t = T(0.28)
    return fade(sweep(48 + 120 * np.exp(-t * 34)) * np.exp(-t * 13), 0.001, 0.05)


def hat(o=False):
    t = T(0.16 if o else 0.05)
    return fade(band(noise(t), 6500, 14000) * np.exp(-t * (22 if o else 85)), 0.001, 0.01)


def clap():
    t = T(0.2); e = sum(np.where(t >= q, np.exp(-(t - q) * 60), 0) for q in (0, 0.011, 0.023))
    return fade(band(noise(t), 900, 4200) * e, 0.001, 0.03)


def drum(f, d=0.22):  # el davulu
    t = T(d)
    return fade(sweep(f * (1 + 0.35 * np.exp(-t * 40))) * np.exp(-t * 17) + 0.12 * band(noise(t), 600, 3500) * np.exp(-t * 90), 0.001, 0.03)


def pad(ms, d, lo=200, hi=1800):
    t = T(d); s = sum(((hz(m) * q * t) % 1) * 2 - 1 for m in ms for q in (0.997, 1.003))
    return fade(band(s / len(ms) / 2, lo, hi), min(0.4, d / 3), min(0.5, d / 3))


# ---------- anlık sesler ----------
def fx(e):
    k, v = e['k'], e.get('v', 1)
    if k == 'tick': t = T(0.03); return fade(band(noise(t), 1800, 6500) * np.exp(-t * 170), 0.001, 0.005) * 0.42 * v
    if k == 'tok': t = T(0.1); return fade(np.sin(P2 * 820 * t) * np.exp(-t * 55) + 0.4 * np.sin(P2 * 2230 * t) * np.exp(-t * 110), 0.001, 0.01) * 0.42 * v
    if k == 'pop': t = T(0.09); return fade(sweep(380 + 9000 * t) * np.exp(-t * 32), 0.002, 0.01) * 0.36 * v
    if k == 'thud': t = T(0.5); return fade(sweep(44 + 90 * np.exp(-t * 26)) * np.exp(-t * 7), 0.002, 0.1) * 0.75 * v
    if k == 'whoosh': t = T(0.55); n = noise(t); return (band(n, 300, 1400) * (1 - t / 0.55) + band(n, 1400, 6000) * (t / 0.55)) * np.sin(np.pi * np.minimum(1, t / 0.55)) ** 2 * 0.24
    if k == 'note': return M.marimba(e['m'], 1.2) * 0.32 * v
    if k == 'msgin': return mix([(0, keys(79, 0.3)), (0.07, keys(84, 0.5))]) * 0.3
    if k == 'msgout': t = T(0.16); return fade(sweep(480 + 5200 * t) * np.exp(-t * 14), 0.004, 0.03) * 0.3
    if k == 'ding': return mix([(0, keys(88, 1.6, 1.6))]) * 0.3
    if k == 'buzz': t = T(0.62); return fade(band(np.sign(np.sin(P2 * 148 * t)) * (np.sin(P2 * 3.2 * t) > -0.2), 90, 900), 0.01, 0.04) * 0.3
    if k == 'heart': d = mix([(0, fade(sweep(38 + 40 * np.exp(-T(0.25) * 30)) * np.exp(-T(0.25) * 13), 0.002, 0.04)), (0.17, 0.7 * fade(sweep(36 + 30 * np.exp(-T(0.25) * 30)) * np.exp(-T(0.25) * 13), 0.002, 0.04))]); return d * 0.8 * v
    if k == 'die': t = T(0.75); return fade(sweep(900 * np.exp(-t * 4.6) + 40) * np.exp(-t * 3), 0.002, 0.1) * 0.4
    if k == 'cricket': t = T(0.62); return fade(np.sin(P2 * 4350 * t) * (0.5 + 0.5 * np.sign(np.sin(P2 * 27 * t))) * (np.sin(P2 * 3.2 * t) > 0), 0.02, 0.05) * 0.085
    if k == 'bad': t = T(0.5); f = np.where(t < 0.17, 233, 165); return fade(band(np.sign(sweep(f)), 120, 1700) * np.exp(-np.maximum(0, t - 0.2) * 7), 0.004, 0.06) * 0.36 * v
    if k == 'bonk': t = T(0.45); f = hz(e.get('m', 48)); return fade(sweep(f * (1 + 0.5 * np.exp(-t * 30)) + 12 * np.sin(P2 * 13 * t)) * np.exp(-t * 9), 0.002, 0.08) * 0.62
    if k == 'beep': t = T(0.11); f = hz(e['m']); return fade(np.sin(P2 * f * t) + 0.3 * np.sin(P2 * 3 * f * t), 0.003, 0.02) * 0.24 * v
    if k == 'boom': t = T(2.3); n = noise(t); return fade(np.tanh(2.4 * (sweep(30 + 100 * np.exp(-t * 7)) * np.exp(-t * 1.9) + 0.9 * band(n, 40, 700) * np.exp(-t * 2.4) + 0.5 * band(n, 700, 7000) * np.exp(-t * 7))), 0.001, 0.4) * 0.85 * v
    if k == 'rewind': t = T(1.4); w = np.sin(P2 * (3 * t + 9 * t * t)); return fade(sweep(700 + 1500 * t + 500 * w) * 0.5 + band(noise(t), 1500, 7000) * (0.5 + 0.5 * w) * 0.6, 0.02, 0.04) * 0.24
    if k == 'snip': return mix([(0, fade(band(noise(T(0.06)), 3000, 11000) * np.exp(-T(0.06) * 70), 0.001, 0.01)), (0.07, 1.2 * fade(band(noise(T(0.09)), 2000, 9000) * np.exp(-T(0.09) * 60) + np.sin(P2 * 3100 * T(0.09)) * np.exp(-T(0.09) * 50) * 0.5, 0.001, 0.01))]) * 0.7
    if k == 'pluck': return M.marimba(e['m'], 0.9) * 0.4
    if k == 'clink': return sum(np.sin(P2 * f * T(0.8)) * np.exp(-T(0.8) * q) for f, q in ((2640, 7), (3950, 10), (5480, 15))) * 0.14
    if k == 'slurp': t = T(0.3); return fade(band(noise(t), 500, 3200) * (0.55 + 0.45 * np.sin(P2 * (24 + 60 * t) * t)) * np.sin(np.pi * t / 0.3), 0.02, 0.03) * 0.36 + fade(sweep(260 + 1500 * t), 0.05, 0.08) * 0.05
    if k == 'cash': b = sum(np.sin(P2 * f * T(1.1)) * np.exp(-T(1.1) * q) for f, q in ((2093, 4), (3136, 5), (4186, 7))); return mix([(0, 0.6 * fade(band(noise(T(0.07)), 1500, 8000) * np.exp(-T(0.07) * 55), 0.001, 0.01)), (0.09, b * 0.34)]) * 0.7
    if k == 'scratch': t = T(0.42); return fade(sweep(1500 - 1250 * np.sin(np.pi * t / 0.42)) * 0.35 + band(noise(t), 700, 5200) * (0.4 + 0.6 * np.abs(np.sin(P2 * 3.4 * t))), 0.004, 0.05) * 0.5
    if k == 'cupdown': t = T(0.14); return fade(band(noise(t), 250, 1500) * np.exp(-t * 48) + 0.6 * np.sin(P2 * 190 * t) * np.exp(-t * 36), 0.001, 0.02) * 0.6
    if k == 'swish': d = max(0.12, e.get('d', 0.3)); t = T(d); return fade(band(noise(t), 900, 5200) * np.sin(np.pi * t / d) ** 1.5, 0.01, 0.02) * 0.24
    if k == 'slow': t = T(1.25); return fade(sweep(520 * np.exp(-t * 1.5)) * 0.35 * (1 + 0.3 * np.sin(P2 * 6 * t)) + band(noise(t), 100, 500) * 0.3, 0.05, 0.1) * 0.4
    raise SystemExit('bilinmeyen ses: ' + k)


def mix(parts):
    n = max(int(t * SR) + len(s) for t, s in parts); x = np.zeros(n)
    for t, s in parts: i = int(t * SR); x[i:i + len(s)] += s
    return x


# ---------- müzikler: her biri (an, ses) listesi döndürür ----------
def groove(t0, end, bar, last):  # ortak kapanış ritmi (Re majör); last anında son vuruş
    CH = [(38, (66, 69, 74)), (35, (66, 71, 74)), (43, (67, 71, 74)), (45, (64, 69, 73))]; out = []; b = bar / 4; i = 0; t = t0
    while t < last - 0.02:
        r, c = CH[i % 4]
        for q in range(8):
            u = t + q * b / 2
            if u >= last - 0.02: break
            if q in (0, 3, 4): out.append((u, bass(r if q != 3 else r + 12, b * 0.9) * 0.42))
            if q in (0, 4): out.append((u, kick() * 0.62))
            if q in (2, 6): out.append((u, clap() * 0.24))
            out.append((u, hat(q == 7) * (0.09 if q % 2 else 0.05)))
            if q in (0, 3, 6): out += [(u, keys(m, 0.7) * 0.075) for m in c]
            if q in (1, 4, 5, 7): out.append((u, M.marimba(c[(q + i) % 3] + (12 if q > 4 else 0), 0.6) * 0.1))
        t += bar; i += 1
    return out + [(last, bass(38, 1.4) * 0.45), (last, kick() * 0.6)] + [(last, keys(m, 2.2) * 0.12) for m in (62, 66, 69, 74)]


def ask(t0, t1):  # gece piyanosu: yavaş kırık akorlar
    CH = [(48, 64, 67, 71, 74), (45, 60, 64, 67, 72), (41, 57, 60, 64, 69), (43, 59, 62, 67, 71)]; b = 0.44; out = []; i = 0; t = t0
    while t < t1:
        c = CH[(i // 4) % 4]
        if i % 4 == 0: out += [(t, keys(c[0], 2.6) * 0.3), (t, pad(c[1:4], 2.0, 180, 1200) * 0.09)]
        out.append((t, keys(c[1 + (i * 3) % 4] + (12 if i % 4 == 3 else 0), 1.8, 0.6) * 0.2)); t += b; i += 1
    return out


def gerilim(t0, t1, b, up=0):  # nabız gibi bas ve yükselen yaylılar
    out = []; t = t0; i = 0
    while t < t1:
        out.append((t, bass(38 + (1 if (i // 8) % 4 == 3 else 0), b) * (0.3 + 0.16 * (i % 4 == 0)))); out.append((t, hat() * 0.05))
        if i % 4 == 0: out.append((t, drum(72, 0.35) * 0.5))
        t += b; i += 1
    d = t1 - t0
    return out + [(t0, pad((62, 65, 69), d, 200, 2200) * np.linspace(0.05, 0.2 + up, int(d * SR) or 1)[:len(T(d))])]


def lokanta(t0, t1):  # yürüyen bas, fırça ve hafif akorlar
    W = [38, 42, 45, 48, 43, 47, 50, 47, 40, 43, 47, 50, 45, 49, 52, 43]; C = [(60, 64, 69), (59, 62, 65), (62, 66, 71), (61, 64, 67)]; b = 0.4; out = []; i = 0; t = t0
    while t < t1:
        out.append((t, bass(W[i % 16], 0.42) * 0.42)); out.append((t, hat(i % 2 == 1) * 0.07)); out.append((t + b * 0.66, hat() * 0.045))
        if i % 4 == 1: out += [(t + b * 0.66, keys(m, 0.35) * 0.11) for m in C[(i // 4) % 4]]
        if i % 4 == 3: out += [(t, keys(m, 0.3) * 0.09) for m in C[(i // 4) % 4]]
        if i % 8 in (2, 5, 6): out.append((t + (b * 0.66 if i % 8 == 5 else 0), M.marimba((76, 74, 71)[(2, 5, 6).index(i % 8)] + (i // 8) % 2 * 2, 0.7) * 0.15))
        t += b; i += 1
    return out


def sokak(t0, t1):  # el davullarıyla hızlı sokak ritmi
    b = 0.115; out = []; t = t0; i = 0; P = {0: 95, 3: 150, 6: 95, 7: 210, 10: 150, 12: 95, 14: 210, 15: 180}
    while t < t1:
        q = i % 16
        if q in P: out.append((t, drum(P[q]) * (0.5 if P[q] < 100 else 0.33)))
        out.append((t, hat() * (0.08 if q % 4 == 2 else 0.035)))
        if q in (0, 6, 10): out.append((t, bass((40, 43, 45, 43)[(i // 16) % 4] - (0 if q else 12) + 0, 0.25) * 0.38))
        if q in (0, 3, 6, 8, 11, 14): out.append((t, M.marimba((64, 67, 71, 69, 67, 74)[(0, 3, 6, 8, 11, 14).index(q)] + ((i // 16) % 2) * 3, 0.35) * 0.15))
        t += b; i += 1
    return out


def rulo(t0, t1):  # trampet rulosu
    d = t1 - t0; t = T(d); e = 0.25 + 0.75 * (t / d) ** 1.6
    return [(t0, fade(band(noise(t), 500, 6000) * e * (0.65 + 0.35 * np.sin(P2 * 21 * t)), 0.05, 0.02) * 0.2)]


def cinlama(t0, d):
    t = T(d); return [(t0, fade(np.sin(P2 * 3150 * t) * np.exp(-t * 1.1), 0.1, 0.2) * 0.045)]


MUZIK = {
    'pil': lambda D: ask(0, 6.95) + groove(10.3, D, 2.125, 20.92) + ask(21.35, 23.5),
    'kablo': lambda D: gerilim(0, 11.95, 0.25) + cinlama(12.7, 1.6) + gerilim(15.72, 18.7, 0.187) + groove(18.95, D, 1.55, D - 1.35),
    'menu': lambda D: lokanta(0, 10.6) + groove(12.3, D, 1.825, D - 1.45),
    'bardak': lambda D: sokak(0, 6.98) + rulo(7.1, 9.25) + [(12.4, pad((38, 45, 50), 2.6, 60, 900) * 0.3)] + groove(16.4, D, 2.6, D - 1.4),
}
KES = {'pil': [7.0, 23.68], 'kablo': [12.0, 18.75], 'menu': [10.72], 'bardak': [7.0, 9.3]}  # müziğin bıçak gibi kesildiği anlar


def main(src, name, dst):
    d = json.load(open(src)); n = int(d['dur'] * SR); mus = np.zeros(n + SR * 4); sfx = np.zeros(n + SR * 4)
    cuts = KES[name] + [d['dur'] + 3]
    for t, s in MUZIK[name](d['dur']):
        end = next(c for c in cuts if c > t - 1e-6); i = int(t * SR); L = min(len(s), int(end * SR) - i)
        if L > 0: s = s[:L].copy(); f = min(L, 220); s[-f:] *= np.linspace(1, 0, f); mus[i:i + L] += s
    for e in d['ev']: s = fx(e); i = int(e['t'] * SR); L = max(0, min(len(s), len(sfx) - i)); sfx[i:i + L] += s[:L]
    env = np.maximum.reduceat(np.abs(sfx), np.arange(0, len(sfx), 480)); env = np.convolve(env, np.ones(9) / 9, 'same'); duck = 1 - 0.35 * np.clip(np.interp(np.arange(len(sfx)), np.arange(len(env)) * 480, env) * 2, 0, 1)
    mus *= duck; r = np.concatenate([np.zeros(520), mus[:-520]])  # hafif genişlik
    x = np.stack([mus + 0.16 * r, mus - 0.16 * r], 1) * 0.95 + sfx[:, None]
    x = np.tanh(x[:n] * 1.1); x *= 0.8 / np.max(np.abs(x)); f = int(0.35 * SR); x[-f:] *= np.linspace(1, 0, f)[:, None]
    with wave.open(dst, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype('<i2').tobytes())
    print('ok', dst, round(n / SR, 2), 'sn', len(d['ev']), 'olay')


if __name__ == '__main__':
    main(*sys.argv[1:4])
