// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Limit filtresi (0.17): yuvarlanmış yüzdelerden limitin büyüklüğünü öğrenir.
//
// Soru: "1 maliyet birimi limitin yüzde kaçı?" (k). claude.ai yüzdeyi tam sayıya yuvarlar; mesajların çoğu "%0 arttı" görünür.
// Yöntem: x = ln k için bir ızgara (N aday). Her aday, o aday doğruysa GÖRÜNMEYEN kesirli yüzdenin nerede olacağını da izler
// (ortalama m, varyans v). Her ölçümde aday kendi beklentisini kurar, okunan tam sayı bu beklentiye ne kadar uyuyorsa o kadar
// puan alır (l: log-olabilirlik). Kesilmiş normal moment eşleştirmesi (assumed density filtering); rastgelelik yok.
// Önsel burada YOK: calibrate.js çarpar. Böylece önsel değişince (topluluk verisi, haftalık limitten öğrenilen) ölçümler bozulmaz.
//
// Simülasyon (tests/limit-filter.test.mjs, tools/yaris.mjs): 10 mesaj sonra ortanca hata 0.16'nın yaklaşık yarısı.
// Benzerleri: yuvarlanmış ölçümle durum kestirimi (Schöttl 2013, IEEE TAC 58:809; Cedeño ve ark. 2021, arXiv:2112.07828).

export const GRID = { N: 161, H: 0.04 };        // ±3,2 log birimi: merkezin 1/24'ü ile 24 katı arası
// claude.ai'nin yüzdeyi aşağı mı, yakına mı, yukarı mı yuvarladığı bilinmiyor. İzlenen konum "okunan = aşağı yuvarla(u)" olacak
// biçimde tanımlanır: u = gerçek + 0, ½ ya da 1. Art arda ölçümlerde bu kayma önemsizdir; yalnızca pencere sıfırdan başlarken
// başlangıç konumunu belirler (START). Hangisinin doğru olduğu ilk mesajlardan öğrenilir (startWeights).
const START = [0.001, 0.5, 0.999];
const EPS = 0.05, WIDE = 0.25;                  // ölçümün başka nedenle bozuk olma payı (geç okuma, başka cihaz): tek ölçüm ≈ 4,4 birimden fazla cezalandıramaz
const Q_MSG = 0.02, Q_DAY = 0.03;               // limit zamanla değişebilir: her ölçümde ve her günde inanç biraz yayılır
const JUMP = 0.004;                             // limitin birden değişmiş olma olasılığı (ölçüm başına, varsayım)
const SAME_WINDOW_MS = 120000, GAP_MS = 6 * 3600e3;

const erf = (x) => {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
};
const cdf = (x) => 0.5 * (1 + erf(x / Math.SQRT2)), pdf = (x) => Math.exp((-x * x) / 2) / 2.5066282746310002;
const r = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
const whole = (x) => Math.abs(x - Math.round(x)) < 1e-6;

export const gridX = (c, i) => c + GRID.H * (i - (GRID.N - 1) / 2);

export function newFilter(center) {
  return { c: r(center, 4), l: new Array(GRID.N).fill(0), m: null, v: null, p: null, r: 0, at: 0 };
}
// Eski sürümlerin ölçüm toplamları (Σ yüzde = a, Σ maliyet = b; gama olabilirliği) → aynı bilgi, ızgara üzerinde
export function filterFromSums(center, a, b) {
  const f = newFilter(center);
  for (let i = 0; i < GRID.N; i++) { const x = gridX(f.c, i); f.l[i] = a * x - b * Math.exp(x); }
  return normalize(f);
}
function normalize(f) {
  const top = Math.max(...f.l);
  f.l = f.l.map((x) => r(Math.max(-60, x - top), 3));
  return f;
}
export function validFilter(f) {
  const arr = (a) => Array.isArray(a) && a.length === GRID.N && a.every(Number.isFinite);
  return !!f && Number.isFinite(f.c) && arr(f.l) && (f.m === null || (arr(f.m) && arr(f.v)));
}

// İnancı yay: varyansı `variance` kadar artıran küçük adımlar (3 noktalı çekirdek)
export function widen(f0, sd) { const f = { ...f0 }; diffuse(f, sd * sd, 0); return normalize(f); }
function diffuse(f, variance, jump = JUMP) {
  const n = GRID.N, h2 = GRID.H * GRID.H;
  let left = Math.min(0.5, variance);
  let w = f.l.map((x) => Math.exp(x));
  while (left > 1e-9) {
    const step = Math.min(left, 0.6 * h2), a = step / (2 * h2), y = new Array(n);
    for (let i = 0; i < n; i++) y[i] = (1 - 2 * a) * w[i] + a * (w[i ? i - 1 : 0] + w[i < n - 1 ? i + 1 : n - 1]);
    w = y; left -= step;
  }
  // Limitin birden değişmesi (plan ya da kural değişikliği) olasılığı: her ölçümde küçük bir pay bütün adaylara dağıtılır
  const sum = w.reduce((a, x) => a + x, 0), share = (jump * sum) / n;
  f.l = w.map((x) => Math.log((1 - jump) * x + share + 1e-30));
}

// Kesirli yüzde bilinmiyor: yalnızca okunan tam sayının çevresinde (pencere yeni başladıysa sıfıra yakın)
// (zero: hiç kullanılmamış pencere; w: yuvarlama varsayımlarının ağırlıkları)
function place(f, p, zero, w) {
  let m = p, v = 1e-4;
  if (zero) { m = START.reduce((a, x, i) => a + w[i] * x, 0); v = START.reduce((a, x, i) => a + w[i] * (x - m) ** 2, 0) + 1e-4; }
  else if (whole(p)) { m = p + 0.5; v = 1 / 12; }
  f.m = new Array(GRID.N).fill(m); f.v = new Array(GRID.N).fill(v);
}
export const startWeights = (w) => (Array.isArray(w) && w.length === 3 && w.every((x) => x >= 0) && w[0] + w[1] + w[2] > 0 ? w.map((x) => x / (w[0] + w[1] + w[2])) : [1 / 3, 1 / 3, 1 / 3]);
// Boş pencerenin ilk ölçümü yuvarlama biçimi hakkında da bilgi verir: küçük bir mesaj %1 gösteriyorsa yukarı, göstermiyorsa aşağı
export function learnStart(f, prior, o, w0) {
  const w = startWeights(w0), q = posteriorOf(f, prior);
  if (!whole(o.p1)) return w;
  const L = START.map((u0) => { let p = 0; for (let j = -2; j <= 2; j++) { const d = Math.exp(q.mu + 0.8 * j * q.sd) * o.cost, s = Math.hypot(d * o.sd, 0.03); p += [0.1, 0.23, 0.34, 0.23, 0.1][j + 2] * (cdf((o.p1 + 1 - u0 - d) / s) - cdf((o.p1 - u0 - d) / s)); } return 0.85 * p + 0.05; });
  return startWeights(w.map((x, i) => Math.max(0.01, x * L[i])));
}

// Bir ölçüm. o: { cost (birim × kampanya katsayısı), sd (maliyetin log belirsizliği), p0, p1, r: pencerenin yenilenme zamanı, at,
//   zero: mesajdan önce pencere hiç kullanılmamıştı, mu: şimdiki ln k tahmini }
export function step(f0, o, w = null) {
  const f = { ...f0 }, days = f.at ? Math.max(0, (o.at - f.at) / 864e5) : 0;
  const linked = f.m && f.p !== null && Math.abs((f.r || 0) - (o.r || 0)) < SAME_WINDOW_MS && Math.abs(f.p - o.p0) < 0.5 && o.at - f.at < GAP_MS;
  if (!linked) place(f, o.p0, !!o.zero && o.p0 === 0, startWeights(w));
  diffuse(f, Q_MSG ** 2 + Q_DAY ** 2 * days);
  const n = GRID.N, isInt = whole(o.p1), lo = o.p1 - (isInt ? 0 : 0.06), hi = o.p1 + (isInt ? 1 : 0.06), m = new Array(n), v = new Array(n);
  // Maliyet gürültüsünün büyüklüğü bütün adaylarda aynı alınır (şimdiki tahmine göre). Adayın kendi büyüklüğüyle orantılı olsaydı
  // küçük k'lar "daha az gürültülü" görünüp haksız yere kazanırdı (sd 0,35'te %10 düşük k).
  const ref = Number.isFinite(o.mu) ? Math.max(Math.exp(o.mu) * o.cost, o.p1 - o.p0 - 1) : null;
  for (let i = 0; i < n; i++) {
    const d = Math.exp(gridX(f.c, i)) * o.cost, mu = f.m[i] + d, s2 = f.v[i] + ((ref ?? d) * o.sd) ** 2 + 4e-4, s = Math.sqrt(s2);
    const a = (lo - mu) / s, b = (hi - mu) / s, z = cdf(b) - cdf(a);
    let mm, vv;
    if (z > 1e-9) { const pa = pdf(a), pb = pdf(b), k = (pa - pb) / z; mm = mu + s * k; vv = s2 * (1 + (a * pa - b * pb) / z - k * k); }
    else { mm = mu < lo ? lo + 0.05 : hi - 0.05; vv = 1e-3; }
    f.l[i] += Math.log((1 - EPS) * z + EPS * WIDE);
    m[i] = r(Math.min(hi, Math.max(lo, mm)), 4); v[i] = r(Math.max(1e-6, Math.min((hi - lo) ** 2 / 12, vv)), 6);
  }
  Object.assign(f, { m, v, p: o.p1, r: o.r || 0, at: o.at });
  return normalize(f);
}
// Ölçüm kullanılamadı ama yüzde değişti: konum yeniden bilinmiyor, öğrenilen k korunur
export function lose(f) { return { ...f, m: null, v: null, p: null }; }

// Önsel × ölçümler. Önsel kalın kuyruklu (Student t, 5 serbestlik; %80 aralığı verilen μ, σ ile aynı): ölçümler önselle açıkça
// çelişiyorsa ölçümler kazanır. Döner: { mu, sd } (ln k)
const NU = 5, T_SCALE = 1.2816 / 1.4759;
export function posteriorOf(f, prior) {
  const s = prior.sd * T_SCALE;
  let top = -Infinity; const lp = new Array(GRID.N);
  for (let i = 0; i < GRID.N; i++) { const z = (gridX(f.c, i) - prior.mu) / s; lp[i] = f.l[i] - ((NU + 1) / 2) * Math.log(1 + (z * z) / NU); if (lp[i] > top) top = lp[i]; }
  // Ortanca ve %10–%90 noktaları (ortalama ve varyans değil: uzak adaylardaki küçük paylar aralığı şişirmesin)
  const w = lp.map((x) => Math.exp(x - top)), W = w.reduce((a, x) => a + x, 0);
  const at = (q) => { let c = 0; for (let i = 0; i < GRID.N; i++) { if (c + w[i] >= q * W) return gridX(f.c, i) + GRID.H * ((q * W - c) / w[i] - 0.5); c += w[i]; } return gridX(f.c, GRID.N - 1); };
  return { mu: at(0.5), sd: Math.max(0.01, (at(0.9) - at(0.1)) / 2.5631) };
}
