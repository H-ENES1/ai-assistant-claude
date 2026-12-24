// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// 0.17 limit filtresi: yuvarlanmış yüzdelerden limitin büyüklüğü (k). Yapay kullanıcılar, gerçek değer bilinir.
import { newFilter, step, posteriorOf, learnStart, startWeights, lose, widen, filterFromSums, validFilter, GRID } from "../extension/lib/limit-filter.js";
let n = 0, bad = 0;
const t = (name, ok, info = "") => { n++; console.log(`${ok ? "✓" : "✗"} ${name}${info !== "" ? " — " + info : ""}`); if (!ok) bad++; };
let seed = 3; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), g = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const PRIOR = { mu: Math.log(100 / 12e6), sd: 0.45 }, med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], pct = (x) => `%${(100 * (Math.exp(x) - 1)).toFixed(0)}`;
// round: claude.ai'nin yuvarlaması, off: önselin ne kadar yanlış olduğu, dis: başka cihazdan harcama olasılığı, shift: 30. mesajda limit değişir
function users({ round = Math.floor, off = 0, dis = 0, shift = 0, late = 0 } = {}, marks = [10, 20, 60], U = 90) {
  const err = Object.fromEntries(marks.map((m) => [m, []])), hit = Object.fromEntries(marks.map((m) => [m, 0])); let W = null; seed = 3;
  for (let u = 0; u < U; u++) {
    let lk = PRIOR.mu + (off ? (u % 2 ? off : -off) : PRIOR.sd * g()), cum = 0, at = Date.UTC(2027, 1, 8, 20), win = at, first = true, F = newFilter(PRIOR.mu), w = null;
    for (let i = 1; i <= Math.max(...marks); i++) {
      if (i === 30) lk += shift;
      at += 8 * 6e4 * (0.5 + rnd()); if (at - win > 18e6) { win = at; cum = 0; first = true; }
      if (!first && rnd() < dis) cum += 3 * rnd();
      const out = Math.exp(6.35 + 0.5 * g()), inp = rnd() < 0.12 ? Math.exp(9 + 0.7 * g()) : 60, cost = (th) => 4 * (inp + 5 * out * (1 + th)), p0 = round(cum);
      cum += Math.exp(lk) * cost(0.3 * Math.exp(0.6 * g() - 0.18));
      const p1 = rnd() < late ? p0 : round(cum), o = { cost: cost(0.3), sd: 0.2, p0, p1, r: win + 18e6, at, zero: first, mu: posteriorOf(F, PRIOR).mu };
      if (first) w = learnStart(F, PRIOR, o, w);
      F = step(F, o, w); first = false;
      if (err[i]) { const q = posteriorOf(F, PRIOR); err[i].push(Math.abs(q.mu - lk)); if (Math.abs(q.mu - lk) < 1.2816 * Math.hypot(q.sd, 0.06)) hit[i]++; }
    }
    W = w;
  }
  return { err: Object.fromEntries(marks.map((m) => [m, med(err[m])])), hit: Object.fromEntries(marks.map((m) => [m, hit[m] / U])), W };
}
const show = (r) => Object.entries(r.err).map(([m, e]) => `${m}. mesaj ${pct(e)} (tutma %${(100 * r.hit[m]).toFixed(0)})`).join(", ");
for (const [name, round] of [["aşağı", Math.floor], ["yakına", Math.round], ["yukarı", Math.ceil]]) { const r = users({ round }); t(`${name} yuvarlanırsa limit bulunuyor (20. mesajda ≤ %12, 60. mesajda ≤ %6 hata)`, r.err[20] < Math.log(1.12) && r.err[60] < Math.log(1.06) && r.hit[20] > 0.75, show(r)); }
{ const r = users({ round: Math.ceil }); t("yukarı yuvarlama ilk mesajlardan anlaşılıyor", r.W[2] > 0.8, r.W.map((x) => x.toFixed(2)).join("/")); }
{ const r = users({}); t("aşağı yuvarlamada 'yukarı' varsayımı elenir", r.W[2] < 0.15, r.W.map((x) => x.toFixed(2)).join("/")); }
{ const r = users({ off: Math.log(2.5) }); t("önsel 2,5 kat yanlışsa 10 mesajda düzelir (≤ %30)", r.err[10] < Math.log(1.3) && r.hit[10] > 0.7, show(r)); }
{ const r = users({ dis: 0.15 }); t("başka cihazdan harcama öğrenilen limiti bozmuyor (60. mesajda ≤ %12)", r.err[60] < Math.log(1.12) && r.hit[60] > 0.7, show(r)); }
{ const r = users({ late: 0.07 }); t("%7 geç okuma öğrenilen limiti bozmuyor", r.err[60] < Math.log(1.12), show(r)); }
{ const r = users({ shift: Math.log(1 / 1.4) }, [29, 60]); t("limit %40 büyüyünce 30 mesajda uyum sağlıyor (≤ %15)", r.err[60] < Math.log(1.15), show(r)); }
// Yapı
const F = step(newFilter(PRIOR.mu), { cost: 5e4, sd: 0.2, p0: 3, p1: 4, r: 1, at: 1e12 });
t("durum JSON'a gidip gelince aynı, geçerli ve küçük", validFilter(JSON.parse(JSON.stringify(F))) && JSON.stringify(F).length < 5000, `${JSON.stringify(F).length} bayt`);
t("bozuk durum tanınıyor", !validFilter(null) && !validFilter({ c: 1, l: [1, 2] }) && !validFilter({ ...F, l: F.l.map((x, i) => (i === 5 ? null : x)) }) && !validFilter({ ...F, v: null }));
t("ölçüm yoksa önsel aynen", (() => { const q = posteriorOf(newFilter(PRIOR.mu), PRIOR); return Math.abs(q.mu - PRIOR.mu) < 0.01 && Math.abs(q.sd - PRIOR.sd) < 0.02; })());
t("lose: öğrenilen kalır, konum sıfırlanır", lose(F).m === null && lose(F).l === F.l);
t("widen belirsizliği artırır", posteriorOf(widen(filterFromSums(PRIOR.mu, 60, 60 / Math.exp(PRIOR.mu)), 0.15), PRIOR).sd > posteriorOf(filterFromSums(PRIOR.mu, 60, 60 / Math.exp(PRIOR.mu)), PRIOR).sd);
t("eski toplamlar aynı limiti verir", (() => { const k = PRIOR.mu + 0.5, q = posteriorOf(filterFromSums(PRIOR.mu, 80, 80 / Math.exp(k)), PRIOR); return Math.abs(q.mu - k) < 0.05; })());
t("yuvarlama ağırlıkları bozuksa eşit başlar", startWeights(null).every((x) => Math.abs(x - 1 / 3) < 1e-9) && startWeights([1, NaN, 2]).every((x) => Math.abs(x - 1 / 3) < 1e-9));
{ const t0 = performance.now(); let X = newFilter(PRIOR.mu); for (let i = 0; i < 400; i++) { X = step(X, { cost: 5e4, sd: 0.2, p0: i % 90, p1: (i % 90) + 1, r: 1, at: 1e12 + i }); posteriorOf(X, PRIOR); } const ms = (performance.now() - t0) / 400; t("bir ölçüm 5 ms'den kısa", ms < 5, ms.toFixed(2) + " ms"); }
t(`ızgara ${GRID.N} nokta, 24 kat aşağı ve yukarı`, Math.exp(((GRID.N - 1) / 2) * GRID.H) > 20);
console.log(bad ? `\n${bad} hata` : `\ntüm limit filtresi testleri geçti (${n})`);
process.exit(bad ? 1 : 0);
