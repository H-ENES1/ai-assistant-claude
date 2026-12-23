// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Haftalık rapor, harcama hızı ve "neden bu kadar harcadı?" açıklaması.
//
// Girdi: chrome.storage.local'daki "sends" listesi. Her kayıt bir gönderimdir ve METİN İÇERMEZ:
//   { id, at, conv, fam, model, type, eff, peak, cache, hist, pred, predLo, predHi, predW,
//     adv: { k, t } | null, save, d, dw, out, outHi, ok,
//     dom, sub (konu alanı), effRec (önerilen effort), effAs (effort okunamadı, varsayılan sayıldı), effSave,
//     ecoU, ecoK (taslağın başındaki ayara göre kaçınılan/fazladan işlem; lib/eco.js) }
//   pred*: gönderim anındaki tahmin (5 saatlik limit yüzdesi; predW haftalık), d / dw: ölçülen fark.
// Bütün fonksiyonlar saftır (yan etkisiz), birim testlerinde doğrudan denenir.

import { isPeak, peakWindow, promoAt } from "./forecast.js";
import { ecoCsvCells, ECO_CSV_COLS } from "./eco.js";

export const SENDS_MAX = 2000;
export const SENDS_DAYS = 70;
const DAY = 864e5;

// Kayıt listesini sınırlar içinde tutar (en eski önce silinir)
export function trimSends(list, now = Date.now()) {
  const cut = now - SENDS_DAYS * DAY;
  const out = list.filter((x) => x && x.at >= cut);
  return out.length > SENDS_MAX ? out.slice(out.length - SENDS_MAX) : out;
}

// Gönderim kaydını depoya yazmadan önce süzer: yalnızca bilinen alanlar, bilinen türde ve kısa etiketlerle.
// Amaç: kayıtlara serbest metin (mesaj içeriği, sayfa betiğinin soktuğu dize) hiçbir yoldan girememesi ve
// kayıt başına boyutun sınırlı kalması. Geçersiz kayıt → null.
const LABEL = /^[a-z0-9_]{1,24}$/;
const MODEL_LABEL = /^[a-z0-9 ._-]{1,32}$/;
const label = (v) => (typeof v === "string" && LABEL.test(v) ? v : null);
const numOrNull = (v) => (Number.isFinite(v) ? v : null);
export function cleanSend(e) {
  if (!e || typeof e !== "object" || !Number.isFinite(e.at)) return null;
  const id = typeof e.id === "string" && /^[\w:.-]{1,80}$/.test(e.id) ? e.id : null;
  if (!id) return null;
  const adv = e.adv && typeof e.adv === "object" ? { k: label(e.adv.k), t: label(e.adv.t) } : null;
  return {
    id, at: e.at,
    conv: typeof e.conv === "string" && /^[\w-]{1,8}$/.test(e.conv) ? e.conv : "",
    fam: label(e.fam), model: typeof e.model === "string" && MODEL_LABEL.test(e.model) ? e.model : null,
    type: label(e.type), eff: label(e.eff), peak: !!e.peak, cache: label(e.cache), hist: Math.max(0, Math.round(numOrNull(e.hist) || 0)),
    pred: numOrNull(e.pred), predLo: numOrNull(e.predLo), predHi: numOrNull(e.predHi), predW: numOrNull(e.predW),
    adv: adv && adv.k ? adv : null, save: numOrNull(e.save) || 0,
    dom: label(e.dom), sub: label(e.sub), effRec: label(e.effRec), effAs: !!e.effAs, effSave: numOrNull(e.effSave) || 0,
    outHi: Math.max(0, Math.round(numOrNull(e.outHi) || 0)),
    // Ölçüm sonradan eklenir (log:done); yedekten gelen kayıtta zaten varsa korunur
    // Su/enerji (lib/eco.js): işaretli maliyet birimi ve neyin değiştiği; metin değil
    ...(Number.isFinite(e.ecoU) ? { ecoU: Math.round(e.ecoU) } : {}), ...(e.ecoK === "model" || e.ecoK === "effort" || e.ecoK === "both" ? { ecoK: e.ecoK } : {}),
    ...(Number.isFinite(e.d) ? { d: e.d } : {}), ...(Number.isFinite(e.dw) ? { dw: e.dw } : {}), ...(Number.isFinite(e.out) ? { out: e.out } : {}),
    ...(Number.isFinite(e.t1) ? { t1: e.t1 } : {}), ...(Number.isFinite(e.t2) ? { t2: e.t2 } : {})
  };
}
// Ölçüm yaması: yalnızca sayı alanları
export function cleanDonePatch(p) {
  const src = p && typeof p === "object" ? p : {};
  // t1: gönderimden ilk yazıya kadar (düşünme süresi), t2: cevabın bitimine kadar geçen saniye. Yalnızca kaydedilir, tahminde kullanılmaz:
  // düşünme payını süreden ölçmek işe yarar mı, gerçek kayıtlarla sonra bakılacak.
  const sec = (x) => (Number.isFinite(x) && x >= 0 && x < 20000 ? Math.round(x * 10) / 10 : null);
  return { out: numOrNull(src.out), d: numOrNull(src.d), dw: numOrNull(src.dw), t1: sec(src.t1), t2: sec(src.t2) };
}

const spentOf = (x) => (Number.isFinite(x.d) ? x.d : x.pred || 0);
const spentWOf = (x) => (Number.isFinite(x.dw) ? x.dw : x.predW || 0);
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
const LIGHT_TYPES = new Set(["short_qa", "translate", "rewrite", "summarize"]);

// Bir mesaj neden pahalıydı? (rapor ve "beklenenden fazla" uyarısı ortak kullanır)
export function costReasons(x) {
  const r = [];
  if (x.cache === "cold" && (x.hist || 0) > 5000) r.push("cold");
  if ((x.hist || 0) > 100_000) r.push("long_chat");
  if (x.peak) r.push("peak");
  if (x.eff === "high" || x.eff === "xhigh" || x.eff === "max") r.push("effort");
  if (x.out && x.outHi && x.out > x.outHi) r.push("long_answer");
  if (x.fam === "opus" || x.fam === "fable") r.push("big_model");
  return r;
}

// Ölçülen değer tahmin aralığının çok üstündeyse açıklama üretir (yoksa null)
export function surprise(x) {
  if (!Number.isFinite(x.d) || !Number.isFinite(x.predHi)) return null;
  const limit = Math.max(x.predHi * 1.5, x.predHi + 1.5);
  if (x.d < 2 || x.d <= limit) return null;
  const reasons = costReasons(x).filter((k) => k !== "big_model");
  reasons.push("elsewhere"); // aynı hesap başka sekmede, cihazda ya da Claude Code'da kullanılmış olabilir
  return { at: x.at, d: x.d, lo: x.predLo ?? 0, hi: x.predHi, reasons };
}

// Harcama hızı: mevcut 5 saatlik pencerede son ~60 dakikanın eğimi → bu hızla ne zaman dolar?
// hist: [{ at, p5, r5 }] (p5: 5 saatlik yüzde, r5: yenilenme zamanı)
export function burnRate(hist, now = Date.now(), { lookbackMin = 60, minSpanMin = 8 } = {}) {
  if (!Array.isArray(hist) || hist.length < 2) return null;
  const last = hist[hist.length - 1];
  if (!Number.isFinite(last?.p5) || now - last.at > 20 * 60000) return null; // veri bayat
  const same = hist.filter((h) => Number.isFinite(h.p5) && h.at >= now - lookbackMin * 60000 &&
    (!h.r5 || !last.r5 || Math.abs(h.r5 - last.r5) < 3 * 60000));
  if (same.length < 2) return null;
  const first = same[0];
  const spanMin = (last.at - first.at) / 60000;
  if (spanMin < minSpanMin) return null;
  const rise = last.p5 - first.p5;
  const perHour = (rise / spanMin) * 60;
  if (!(rise > 0.5) || !(perHour > 0)) return { perHour: 0, eta: null, beforeReset: false, idle: true };
  const eta = last.at + ((100 - last.p5) / perHour) * 3600e3;
  const beforeReset = !last.r5 || eta < last.r5;
  return { perHour, eta, beforeReset, idle: false, resetsAt: last.r5 || null };
}

// "Bu hızla yakında dolacak" bildirimi gerekli mi? 5 saatlik limit en az yarı dolu, 1 saat içinde dolacak görünüyor ve yenilenmeden en az
// 20 dk önce doluyorsa hız bilgisini döndürür, yoksa null. %90'dan sonrası zaten eşik bildirimidir.
export function etaAlert(hist, five, now = Date.now()) {
  if (!five || !(five.pct >= 50 && five.pct < 90)) return null;
  const b = burnRate(hist, now);
  return b && !b.idle && b.beforeReset && b.resetsAt && b.eta - now < 60 * 60000 && b.resetsAt - b.eta > 20 * 60000 ? b : null;
}

// ---------- Okunan kullanım geçmişi ----------
// hist: arka planın her okumada yazdığı { at, p5, r5, p7 } noktaları (metin yok). 8 gün tutulur; 3 saatten eskiler seyreltilir:
// yüzdesi iki komşusuyla aynı olan ara noktalar atılır (toplam harcama değişmez).
export const HIST_DAYS = 8, HIST_MAX = 3000;
const sameWin = (a, b) => (!a && !b) || Math.abs((a || 0) - (b || 0)) < 3 * 60000;
export function pushHist(hist, point, now = point.at) {
  const flat = (a, b) => a.p5 === b.p5 && a.p7 === b.p7 && sameWin(a.r5, b.r5);
  const src = [...(hist || []).filter((x) => x && x.at > now - HIST_DAYS * DAY), point], out = [];
  src.forEach((x, i) => { if (i === 0 || i === src.length - 1 || x.at > now - 3 * 3600e3 || !flat(src[i - 1], x) || !flat(x, src[i + 1])) out.push(x); });
  return out.length > HIST_MAX ? out.slice(-HIST_MAX) : out;
}
// Gerçekten harcanan: okunan yüzdelerin artışları toplamı (5 saatlik limitin ve haftalığın yüzdesi). Yenilenen pencere sıfırdan başlar.
// Eklenti kapalıyken biten pencereler görülmez: 5 saatlik toplam alt sınırdır; haftalık yüzde pencere yenilenmedikçe eksiksizdir.
export function realSpend(hist, from = 0, to = Date.now()) {
  const h = (hist || []).filter((x) => x && Number.isFinite(x.p5) && x.at >= from && x.at <= to);
  if (h.length < 2) return null;
  let s5 = 0, s7 = 0, m5 = h[0].p5, m7 = h[0].p7; // m: pencerede şimdiye dek görülen en yüksek yüzde (geç kalan eski okuma iki kez sayılmasın)
  for (let i = 1; i < h.length; i++) {
    const a = h[i - 1], b = h[i];
    if (!sameWin(a.r5, b.r5) && b.r5) m5 = 0; // yeni pencere
    s5 += Math.max(0, b.p5 - m5); m5 = Math.max(m5, b.p5);
    if (!Number.isFinite(b.p7)) continue;
    if (!Number.isFinite(m7)) m7 = b.p7;
    if (m7 - b.p7 > 3) m7 = 0; // düşüş: hafta yenilendi
    s7 += Math.max(0, b.p7 - m7); m7 = Math.max(m7, b.p7);
  }
  return { p5: s5, p7: s7, since: h[0].at, until: h[h.length - 1].at };
}
// "Son mesajların gibi kaç mesaj daha?": son 7 günde okunan harcama ÷ aynı sürede gönderilen mesaj sayısı. Başka cihazlardaki kullanım
// da içindedir (limitten o da düşer). Süreli kampanyada harcanan yarı sayıldıysa bugünün katsayısına çevrilir. Veri azsa null.
export function similarLeft(hist, sends, usage, tier, now = Date.now()) {
  const r = realSpend(hist, now - 7 * DAY, now);
  if (!r || !usage) return null;
  const list = (sends || []).filter((x) => x && x.at >= r.since && x.at <= r.until), n = list.length;
  if (n < 5) return null;
  const mul = (at) => promoAt(tier, at)?.mul || 1, scale = mul(now) / (sum(list, (x) => mul(x.at)) / n);
  let best = null;
  for (const [key, total, win] of [["p5", r.p5, usage.fiveHour], ["p7", r.p7, usage.sevenDay]]) {
    if (!win || !(total >= 2)) continue;
    const per = (total / n) * scale, left = Math.max(0, Math.floor((100 - win.pct) / per));
    if (!best || left < best.left) best = { left, per, window: key === "p5" ? "session" : "weekly" };
  }
  return best && { ...best, n, days: Math.max(1, Math.round((r.until - r.since) / DAY)) };
}

// Haftanın günü: Pazartesi = 0
const dow = (d) => (d.getDay() + 6) % 7;

// Ölçülmeyen mesajların tahminleri kaçla çarpılırsa okunan toplamı verir? (0–3 kat; karşılaştıracak veri azsa 1)
function fitUnmeasured(list, real) {
  if (!real || real.until - real.since < 6 * 3600e3) return 1;
  const w = list.filter((x) => x.at >= real.since && x.at <= real.until), un = w.filter((x) => !Number.isFinite(x.d)), p = sum(un, (x) => x.pred || 0);
  return un.length && p > 0 ? Math.min(3, Math.max(0, real.p5 - sum(w, (x) => (Number.isFinite(x.d) ? x.d : 0))) / p) : 1;
}

// Ana fonksiyon: son 7 günün özeti + önceki 7 günle karşılaştırma + son 28 günün saat haritası
// hist verilirse ölçülemeyen mesajların tahmini payı, okunan gerçek harcamaya göre düzeltilir: eski sürümlerin şişkin tahminleri ya da
// ölçülemeyen uzun işler toplamı saptırmasın.
export function weeklyReport(sends, now = Date.now(), hist = null) {
  const raw = (sends || []).filter((x) => x && Number.isFinite(x.at)), real = realSpend(hist, now - 7 * DAY, now), fit = fitUnmeasured(raw, real);
  const all = fit === 1 ? raw : raw.map((x) => (Number.isFinite(x.d) ? x : { ...x, pred: (x.pred || 0) * fit, predW: (x.predW || 0) * fit, save: (x.save || 0) * fit, effSave: (x.effSave || 0) * fit }));
  const wk = all.filter((x) => x.at > now - 7 * DAY && x.at <= now);
  const prev = all.filter((x) => x.at > now - 14 * DAY && x.at <= now - 7 * DAY);
  const heatSrc = all.filter((x) => x.at > now - 28 * DAY && x.at <= now);

  const n = wk.length;
  const spent = sum(wk, spentOf), spentW = sum(wk, spentWOf);
  const measured = wk.filter((x) => Number.isFinite(x.d));

  const group = (key) => {
    const m = new Map();
    for (const x of wk) {
      const k = x[key] || "unknown";
      const g = m.get(k) || { key: k, n: 0, spent: 0 };
      g.n++; g.spent += spentOf(x); m.set(k, g);
    }
    return [...m.values()].sort((a, b) => b.spent - a.spent || b.n - a.n)
      .map((g) => ({ ...g, share: spent > 0 ? g.spent / spent : 0 }));
  };

  // Anahtarı bir fonksiyonla üretilen gruplama (alan|alt başlık gibi); boş anahtarlar atlanır
  const groupBy = (keyOf) => {
    const m = new Map();
    for (const x of wk) { const k = keyOf(x); if (!k) continue; const g = m.get(k) || { key: k, n: 0, spent: 0 }; g.n++; g.spent += spentOf(x); m.set(k, g); }
    return [...m.values()].sort((a, b) => b.spent - a.spent || b.n - a.n).map((g) => ({ ...g, share: spent > 0 ? g.spent / spent : 0 }));
  };

  const peakList = wk.filter((x) => x.peak);
  const peakSpent = sum(peakList, spentOf);
  const coldList = wk.filter((x) => x.cache === "cold" && (x.hist || 0) > 5000);
  const longList = wk.filter((x) => (x.hist || 0) > 100_000);
  const effLight = wk.filter((x) => LIGHT_TYPES.has(x.type) && (x.eff === "high" || x.eff === "xhigh" || x.eff === "max"));
  // Effort önerilenden yüksek olan mesajlar (öneri kaydı olanlar) ve kaçırılan tasarruf
  const EL = ["low", "medium", "high", "xhigh", "max"];
  const effOver = wk.filter((x) => x.effRec && EL.indexOf(x.eff) > EL.indexOf(x.effRec));
  const effOverPot = sum(effOver, (x) => x.effSave || 0);
  const stakesN = wk.filter((x) => x.dom === "health" || x.dom === "law" || x.dom === "finance").length;
  const saveList = wk.filter((x) => x.adv?.k === "save");
  const savePot = sum(saveList, (x) => x.save || 0);
  const upList = wk.filter((x) => x.adv?.k === "upgrade");
  const okList = wk.filter((x) => x.adv?.k === "ok");
  const advised = wk.filter((x) => x.adv);

  // Tahmin isabeti: ölçülenlerin kaçı %80 aralığa (yuvarlama payı ±1) düştü?
  const inRange = measured.filter((x) => x.d >= Math.floor(x.predLo ?? 0) - 1 && x.d <= Math.ceil(x.predHi ?? x.pred ?? 0) + 1).length;

  // En pahalı 3 mesaj
  const top = [...wk].sort((a, b) => spentOf(b) - spentOf(a)).slice(0, 3)
    .filter((x) => spentOf(x) > 0)
    .map((x) => ({ at: x.at, fam: x.fam, model: x.model, type: x.type, dom: x.dom || null, eff: x.eff || null, spent: spentOf(x), measured: Number.isFinite(x.d), reasons: costReasons(x) }));

  // Saat haritası (yerel saat): 7 gün × 24 saat, son 28 gün
  const heat = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (const x of heatSrc) { const d = new Date(x.at); heat[dow(d)][d.getHours()]++; }
  const heatMax = Math.max(0, ...heat.flat());
  // Yoğun saat hücreleri (yerel saate çevrilmiş): bugünkü pencereyi saat olarak al
  const pw = peakWindow(new Date(now));
  const pStart = new Date(pw.start), pEnd = new Date(pw.end);
  const peakHours = { start: pStart.getHours() + pStart.getMinutes() / 60, end: pEnd.getHours() + pEnd.getMinutes() / 60 };

  // Öneriler (öncelik sırasıyla; arayüz ilk 4'ünü gösterir)
  const tips = [];
  const peakShare = spent > 0 ? peakSpent / spent : 0;
  if (n >= 5 && peakShare >= 0.25) tips.push({ key: "tip_peak", params: [Math.round(peakShare * 100)], weight: peakShare });
  if (coldList.length >= 2) tips.push({ key: "tip_cold", params: [coldList.length, Math.round(100 * sum(coldList, spentOf) / Math.max(1e-9, spent))], weight: sum(coldList, spentOf) / Math.max(1e-9, spent) });
  if (savePot >= 2) tips.push({ key: "tip_advice", params: [Math.round(savePot * 10) / 10, saveList.length], weight: savePot / Math.max(1, spent) });
  if (longList.length >= 3) tips.push({ key: "tip_long", params: [longList.length], weight: longList.length / Math.max(1, n) });
  if (effOver.length >= 3 && effOverPot >= 1) tips.push({ key: "tip_effort_over", params: [effOver.length, Math.round(effOverPot * 10) / 10], weight: effOverPot / Math.max(1, spent) + 0.01 });
  else if (effLight.length >= 3) tips.push({ key: "tip_effort", params: [effLight.length], weight: effLight.length / Math.max(1, n) });
  // Tasarruf fırsatı tek bir alanda yoğunlaşmışsa söyle
  if (savePot >= 2) {
    const byDom = {};
    for (const x of saveList) if (x.dom && x.dom !== "general") { const g = (byDom[x.dom] ||= { n: 0, s: 0 }); g.n++; g.s += x.save || 0; }
    const best = Object.entries(byDom).sort((a, b) => b[1].s - a[1].s)[0];
    if (best && best[1].s >= 0.5 * savePot && best[1].n >= 2) tips.push({ key: "tip_domain_save", params: [best[0], best[1].n], weight: 0.04 });
  }
  if (stakesN >= 3) tips.push({ key: "tip_domain_stakes", params: [stakesN], weight: 0.02 });
  if (upList.length >= 3) tips.push({ key: "tip_upgrade", params: [upList.length], weight: 0.05 });
  tips.sort((a, b) => b.weight - a.weight);
  if (!tips.length && n >= 5) tips.push({ key: "tip_good", params: [], weight: 0 });

  // Gün gün mesajlar (rapordaki nokta grafiği): yerel takvim günleri, en eskiden bugüne; boş ilk yarım gün atılır
  const topSet = new Set(top.map((x) => x.at));
  const days = [];
  for (let i = 7; i >= 0; i--) { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i); days.push({ at: d.getTime(), msgs: [] }); }
  for (const x of wk) { const day = days.filter((g) => g.at <= x.at).at(-1); if (day) day.msgs.push({ at: x.at, spent: spentOf(x), top: topSet.has(x.at) }); }
  if (!days[0].msgs.length) days.shift();

  const change = (a, b) => (b > 0 ? (a - b) / b : null);
  return {
    from: now - 7 * DAY, to: now,
    n, nPrev: prev.length, nChange: change(n, prev.length),
    spent, spentPrev: sum(prev, spentOf), spentChange: change(spent, sum(prev, spentOf)),
    spentW, measuredShare: n ? measured.length / n : 0,
    sessionsEq: spent / 100, // kaç tam 5 saatlik limit
    real, fitted: fit !== 1,
    chats: new Set(wk.map((x) => x.conv).filter(Boolean)).size,
    byFam: group("fam"), byType: group("type").slice(0, 6),
    byDomain: group("dom").slice(0, 8),
    bySub: groupBy((x) => (x.dom && x.sub ? `${x.dom}|${x.sub}` : null)).slice(0, 12),
    byEffort: group("eff"),
    effort: { over: effOver.length, overPot: effOverPot, assumed: wk.filter((x) => x.effAs).length },
    peak: { n: peakList.length, share: peakShare, nShare: n ? peakList.length / n : 0 },
    cold: { n: coldList.length, spent: sum(coldList, spentOf) },
    long: { n: longList.length },
    advice: { advised: advised.length, save: saveList.length, savePot, upgrade: upList.length, ok: okList.length,
      okShare: advised.length ? okList.length / advised.length : null },
    accuracy: { measured: measured.length, inRange, share: measured.length ? inRange / measured.length : null },
    learning: learningCurve(all),
    top, days, heat, heatMax, heatDays: 28, peakHours,
    tips: tips.slice(0, 4),
    enough: n >= 3
  };
}


// Öğrenme kanıtı: art arda 10 ölçülen mesajlık gruplar; her grupta tahmin edilen toplam limit, gerçekte harcananın kaç katı uzakta.
// (Yüzdeler tam sayıya yuvarlandığı için tek tek mesaj değil grup toplamı alınır; 1,00 = kusursuz.)
export function learningCurve(sends, batch = 10) {
  const m = (sends || []).filter((x) => x && Number.isFinite(x.at) && Number.isFinite(x.d) && Number.isFinite(x.pred) && x.d >= 0).sort((a, b) => a.at - b.at);
  const curve = [];
  for (let i = 0; i + batch <= m.length; i += batch) {
    const g = m.slice(i, i + batch);
    const p = sum(g, (x) => x.pred), d = sum(g, (x) => x.d);
    const factor = Math.exp(Math.abs(Math.log(Math.max(0.5, p) / Math.max(0.5, d))));
    const inR = g.filter((x) => x.d >= Math.floor(x.predLo ?? 0) - 1 && x.d <= Math.ceil(x.predHi ?? x.pred ?? 0) + 1).length;
    curve.push({ from: i + 1, to: i + batch, at: g.at(-1).at, factor, inRange: inR / batch, pred: p, spent: d });
  }
  const out = { measured: m.length, batch, curve, verdict: "few", first: null, last: null };
  if (m.length >= 30) {
    // İlk 10 ölçüm (öğrenme en çok burada olur) ↔ son 20 ölçüm (tek bir gürültülü grup yargıyı belirlemesin)
    const stat = (g) => {
      const p = sum(g, (x) => x.pred), d = sum(g, (x) => x.d);
      return { factor: Math.exp(Math.abs(Math.log(Math.max(0.5, p) / Math.max(0.5, d)))),
        inRange: g.filter((x) => x.d >= Math.floor(x.predLo ?? 0) - 1 && x.d <= Math.ceil(x.predHi ?? x.pred ?? 0) + 1).length / g.length };
    };
    out.first = stat(m.slice(0, 10)); out.last = stat(m.slice(-20));
    const ratio = out.last.factor / out.first.factor;
    out.verdict = ratio < 0.87 ? "better" : ratio > 1.15 ? "worse" : "same";
  }
  return out;
}

// Bir sonraki Pazartesi 09:00 (yerel) — haftalık bildirim zamanı
export function nextWeeklyAt(now = Date.now(), hour = 9) {
  const d = new Date(now);
  const add = (7 - dow(d)) % 7;
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + add, hour, 0, 0, 0);
  if (t.getTime() <= now) t.setDate(t.getDate() + 7);
  return t.getTime();
}

// CSV dışa aktarma (metin yok; yalnızca sayılar ve etiketler)
export function sendsCsv(sends) {
  const cols = ["at", "model", "type", "domain", "subdomain", "effort", "effort_suggested", "peak", "cache", "history_tokens", "pred_pct", "pred_low", "pred_high", "measured_pct", "weekly_pred_pct", "weekly_measured_pct", "advice", "advice_model",
    // Kaçınılan (+) ya da fazladan (−) işlem ve tahmini karşılığı; sayılmamış (eski) kayıtlarda boş (lib/eco.js)
    ...ECO_CSV_COLS];
  const rows = (sends || []).map((x) => [new Date(x.at).toISOString(), x.model || "", x.type || "", x.dom || "", x.sub || "", x.eff || "", x.effRec || "", x.peak ? 1 : 0, x.cache || "", Math.round(x.hist || 0),
    r2(x.pred), r2(x.predLo), r2(x.predHi), Number.isFinite(x.d) ? x.d : "", r2(x.predW), Number.isFinite(x.dw) ? x.dw : "", x.adv?.k || "", x.adv?.t || "", ...ecoCsvCells(x)]);
  return [cols, ...rows].map((r) => r.join(",")).join("\n");
}
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : "");

export { isPeak };
