// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Kişisel kalibrasyon (adım 10).
//
// İki şey öğrenilir:
// 1) k: "1 maliyet birimi = limitin yüzde kaçı", plan ve pencere (5 saatlik / haftalık) başına.
//    Gözlem: bir mesajdan önce ve sonra okunan kullanım yüzdesi farkı Δ ve o mesajın
//    gerçekleşen maliyeti C (gerçek cevap uzunluğuyla). Model: Δ ≈ k·C.
//    Gamma-Poisson eşlenik güncellemesi: k ~ Gamma(a, b), a += Δ, b += C.
//    Neden bu? Yüzdeler tam sayıya yuvarlanıyor; küçük mesajlarda Δ çoğu zaman 0 ya da 1.
//    Oranların ortalaması bu durumda yanlı olur, toplamların oranı ise yansız kalır.
//    Zincir (0.15): aynı pencerede, araya başka kullanım girmeden art arda ölçülen mesajlar TEK ölçüm sayılır (ilk "önce" →
//    son "sonra"). Yuvarlama hatası mesaj başına değil zincir başına bir kez girer; ağırlık g = beklenen Δ / beklenen varyans.
//    g gözlenen Δ'ya değil beklenene bağlıdır: yukarı yuvarlanan ölçümler fazla ağırlık almaz (yansızlık).
// 2) Claude'un cevap uzunluğu farkı: log(gerçek çıktı) − log(önsel tahmin), genel + tip başına.
//    Normal-normal hiyerarşik güncelleme: tip başına sapma, genel sapmaya doğru büzülür.
//
// Önsel değerler forecast.js'den gelir. Durum chrome.storage.local'da "calib" anahtarında saklanır
// ve yalnızca arka plan servisi tarafından yazılır (sekmeler arası çakışma olmasın diye).

import { kPrior, peakPrior, communityK, CLAUDE_OUTPUT_PRIOR, PLAN_CAPS, PEAK, isPeak, promoAt, lengthMean, LENGTH, modelWeight, resolveModel } from "./forecast.js";

// Şema geçmişi (şema değişirse CALIB_VERSION artır ve MIGRATIONS'a adım ekle; eski veriyi SİLME):
//   1 — 0.9.x–0.12.x: { version, k: { plan: { session | weekly | session_peak: { a, b, n, at } } },
//        out: { global: { w, s, at }, types: { tür: { w, s, at } } }, log: [...], stats: { n, inRange } }
//        0.9.x'te session_peak kovası yoktu (sonradan eklendi; ek alan olduğu için taşıma gerekmedi).
//   2 — 0.15.0: cevap uzunluğu modeli değişti (lib/forecast.js LENGTH). out.* sapmaları ESKİ modele göreydi, yeniye uygulanamaz:
//        kişisel sapma günlükteki gerçek cevap uzunluklarından yeniden kuruldu, eski değerler "v1" altında saklandı. iv/ivOut (eski geniş
//        aralığa göre öğrenilmiş daraltma) da v1'e taşındı; yerine outVar. k'lardan yalnızca hayali arama payı çıkarıldı; kovaya isteğe bağlı "ch" (açık zincir) eklendi.
export const CALIB_VERSION = 2;
// MIGRATIONS[n]: n sürümündeki durumu n+1'e çevirir. Eski veri silinmez.
const MIGRATIONS = {
  1(st) {
    const { iv, ivOut, ...rest } = st, out = { global: { w: 0, s: 0 }, types: {} };
    const typical = { lp: -0.5, short: 0 }; // günlükte istem özellikleri yok: türün tipik uzunluğuna göre, yarım ağırlıkla
    const list = (Array.isArray(st.log) ? st.log : []).filter((e) => isObj(e) && e.out > 0 && LENGTH.type[e.type] !== undefined).slice(-60);
    for (const e of list) {
      const prec = 0.5 / (0.9 * 0.9), d = Math.max(-2.5, Math.min(2.5, Math.log(e.out) - lengthMean(e.type, typical)));
      out.global.w += prec; out.global.s += prec * d; out.global.at = Math.max(out.global.at || 0, e.at || 0);
    }
    // Eski sürümler "araştırma" sayılan her mesajın maliyetine, arama yapılmasa da 25.000 token ekleyip k'yı bununla öğreniyordu (gerçek bir
    // yedekte k bu yüzden yarıya inmişti). Fazlalık k'nın paydasından geri alınır; dörtte biri (arama yapılmış olma payı) bırakılır.
    const k = structuredClone(st.k || {});
    for (const e of Array.isArray(st.log) ? st.log : []) {
      if (!isObj(e) || !e.accepted || e.type !== "research" || !isObj(k[e.tier])) continue;
      const extra = 0.75 * 25_000 * modelWeight(resolveModel(e.model || "").info, 0);
      for (const b of [PEAK.tiers.includes(e.tier) && isPeak(new Date(e.at)) ? "session_peak" : "session", "weekly"]) {
        const c = k[e.tier][b];
        if (isObj(c) && c.b > 0 && Number.isFinite(extra)) c.b = Math.max(0.2 * c.b, c.b - extra * decayFactor(e.at, c.at));
      }
    }
    return { ...rest, k, version: 2, out, v1: { out: st.out ?? null, iv: iv ?? null, ivOut: ivOut ?? null, k: st.k ?? null } };
  }
};
const MAX_LOG = 300;
const TYPE_SHRINK_SD = 0.2;   // tip sapmasının genel sapmadan ne kadar uzaklaşabileceği
const OBS_SD = 0.7;           // tek bir cevabın log uzunluğundaki doğal gürültü (türün artık sapması bilinmiyorsa)
const HALF_LIFE_DAYS = 45;    // eski gözlemler yavaşça unutulur (Anthropic limitleri değiştirebilir)
// Uyarlamalı aralık (adaptive conformal inference; Gibbs ve Candès 2021, "Adaptive conformal inference
// under distribution shift", NeurIPS): gösterilen %80 aralığın ölçümleri ne sıklıkla kaçırdığına bakılır.
// Kaçırınca genişlik çarpanı büyür (z += γ(1 − α)), tutunca yavaşça küçülür (z −= γα); denge noktasında
// kaçırma oranı α olur. Yalnızca karar verilebilen ölçümler sayılır: yüzdeler tam sayıya yuvarlandığı için
// küçük mesajlarda (aralığın üstü 2'nin altında) gerçek değer aralıkta mı bilinemez.
// Alan: state.iv = { z, n, miss, at }. Eski veride yoksa çarpan 1 (ek alan; şema sürümü değişmedi).
// Aynı yöntem cevap uzunluğunun oynaklığına da uygulanır (state.ivOut): cevap uzunluğu her mesajda tam ölçüldüğü
// için her mesaj bir ölçümdür; motor ortalama uzunluğu zaten kişiye göre öğreniyordu, oynaklığı sabit varsayıyordu.
// Cevap uzunluğu hedefi %85 (ALPHA_OUT 0,15), %80 değil: oturum aralığında k ve gizli maliyet belirsizliği de var;
// %80 hedefiyle tests/interval-stress.mjs'te normal kullanıcıda kapsama %79 → %76'ya düşüyordu, %85 ile düşmüyor.
export const IV = { ALPHA: 0.2, ALPHA_OUT: 0.15, GAMMA: 0.05, MIN_N: 15, MIN_N_OUT: 10, Z_MIN: Math.log(0.5), Z_MAX: Math.log(3), MIN_HIGH: 2 };
// Zincir ve k için sabitler
const HIDDEN_SD = 0.35;       // bir mesajın gerçek maliyetinin hesaplanandan sapması (gizli düşünme payı; log-σ)
const ROUND_VAR = 0.19;       // iki tam sayı okumanın farkındaki yuvarlama varyansı (yüzde puan²; f(1−f)'nin ortalaması + okuma gecikmesi)
const G_MAX = 25;             // tek zincirin Poisson'a göre en çok ağırlığı
const K_FLOOR_SD = 0.12;      // k hiçbir zaman bundan kesin sayılmaz (limitler gün içinde ve A/B denemeleriyle oynuyor)
const CHAIN_GAP_MS = 6 * 3600e3;
const WEEK_LINK = 0.7;        // haftalık limitte öğrenilen sapmanın 5 saatliğe geçen payı (varsayım: hatanın çoğu ortak birimden)
// Cevap uzunluğunun kişisel oynaklığı: standart artıkların karesi ortalaması, NU0 sözde ölçümle 1'e büzülür (ters gama sonsalı)
const NU0 = 6;
const Z80 = 1.2816; // standart normalin %90 noktası: ±Z80·sd ortadaki %80

export function emptyState() {
  return { version: CALIB_VERSION, k: {}, out: { global: { w: 0, s: 0 }, types: {} }, log: [], stats: { n: 0, inRange: 0 } };
}

function gammaFromLogNormal({ mu, sd }) {
  const m = Math.exp(mu + sd * sd / 2);
  const cv2 = Math.exp(sd * sd) - 1;
  const a = 1 / cv2;
  return { a, b: a / m };
}

function logNormalFromGamma({ a, b }) {
  const sd = Math.sqrt(Math.log(1 + 1 / a));
  return { mu: Math.log(a / b) - sd * sd / 2, sd };
}

// Önsel (log-normal) + ölçümler (gama toplamları). Ölçümler önselle çelişiyorsa (plan ölçüsü yanlış ya da limit değişmiş)
// önselin σ'sı çelişki kadar büyür: yanlış bir önsel, doğru ölçümleri haftalarca kendine çekemez.
function posterior(base, s) {
  let sd = base.sd;
  // çelişkinin, ölçümün kendi gürültüsüyle (1/(a+½)) açıklanamayan kısmı
  // (½'ler az sayıda ölçümde tek bir yüzde atlamasını çelişki saydırmaz: beklenen 0,2 iken gelen 1 olağandır)
  if (s.b > 0) sd = Math.max(sd, Math.sqrt(Math.max(0, Math.log((s.a + 0.5) / (s.b * Math.exp(base.mu) + 0.5)) ** 2 / 2.25 - 1 / (s.a + 0.5))));
  const p = gammaFromLogNormal({ mu: base.mu, sd });
  const q = logNormalFromGamma({ a: p.a + s.a, b: p.b + s.b });
  return { mu: q.mu, sd: Math.hypot(q.sd, K_FLOOR_SD) };
}

// Bir ölçümü kovaya ekler. obs.p0 / obs.p1: mesajdan önceki / sonraki yüzde, obs.r: pencerenin yenilenme zamanı (varsa zincir kurulur).
function addToBucket(cur, obs, pm, now, kNow) {
  const f = decayFactor(cur.at, now), old = isObj(cur.ch) && Number.isFinite(cur.ch.a) && Number.isFinite(cur.ch.b) ? cur.ch : null;
  const linked = Number.isFinite(obs.p0) && Number.isFinite(obs.p1);
  const ext = linked && old && old.pm === pm && Math.abs((old.r || 0) - (obs.r || 0)) < 120000 && Math.abs(obs.p0 - old.p) < 0.5 && now - old.at < CHAIN_GAP_MS;
  // zincir uzuyorsa önceki katkısı çıkarılıp bütünü yeniden eklenir
  const a0 = Math.max(0, cur.a - (ext ? old.a : 0)) * f, b0 = Math.max(0, cur.b - (ext ? old.b : 0)) * f;
  const ch = ext ? { ...old, p: obs.p1, C: old.C + obs.cost, C2: old.C2 + obs.cost * obs.cost, m: old.m + 1, at: now }
    : { p0: linked ? obs.p0 : 0, p: linked ? obs.p1 : obs.delta, r: obs.r || 0, pm, C: obs.cost, C2: obs.cost * obs.cost, m: 1, at: now };
  // Pencere boşken (%0) başlayan zincirde başlangıç tam sıfırdır: aşağı yuvarlama farkı ortalama ½ eksik gösterir, yakına yuvarlama
  // göstermez. claude.ai'nin hangisini yaptığı bilinmiyor: ortası (¼) eklenir.
  const delta = Math.max(0, linked ? ch.p - ch.p0 + (ch.p0 === 0 && ch.p > 0 ? 0.25 : 0) : obs.delta), whole = !linked || (Number.isInteger(ch.p0) && Number.isInteger(ch.p));
  const d = kNow * pm * ch.C, varr = Math.min(d, whole ? ROUND_VAR : 0.01) + HIDDEN_SD * HIDDEN_SD * (kNow * pm) ** 2 * ch.C2;
  const g = Math.min(G_MAX, varr > 0 ? d / varr : 1);
  ch.a = g * delta; ch.b = g * pm * ch.C;
  return { a: a0 + ch.a, b: b0 + ch.b, n: cur.n + 1, at: now, ...(linked ? { ch } : {}) };
}

function decayFactor(lastAt, now) {
  if (!lastAt) return 1;
  const days = Math.max(0, (now - lastAt) / 864e5);
  return Math.pow(0.5, days / HALF_LIFE_DAYS);
}

const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const fin = (x, d = 0) => (Number.isFinite(x) ? x : d);
const SAFE_KEY = /^[a-z0-9_]{1,32}$/;

// Depodaki kalibrasyonu bu sürümün şemasına getirir. Hiçbir zaman hata fırlatmaz, girdiyi değiştirmez.
// Döner: { state, status }
//   "empty"    : veri yok → boş durum
//   "ok"       : bu sürümün şeması, dokunulmadı
//   "repaired" : bu sürüm ama eksik/bozuk alan vardı; okunabilen her şey korundu
//   "migrated" : eski sürümden taşındı
//   "newer"    : daha YENİ bir sürümün verisi (eklenti eski sürüme döndü) → state = null, çağıran veriyi yedeklemeli
//   "invalid"  : nesne ama kalibrasyona benzemiyor → state = null, çağıran veriyi yedeklemeli
export function migrateCalib(raw) {
  if (raw === null || raw === undefined) return { state: emptyState(), status: "empty" };
  if (!isObj(raw) || !isObj(raw.k)) return { state: null, status: "invalid" };
  let v = raw.version === undefined ? 1 : raw.version; // sürüm alanı olmayan çok eski biçim: v1 düzeni
  if (!Number.isInteger(v) || v < 1) return { state: null, status: "invalid" };
  if (v > CALIB_VERSION) return { state: null, status: "newer" };
  let cur = raw, migrated = raw.version !== CALIB_VERSION;
  while (v < CALIB_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) return { state: null, status: "invalid" };
    cur = step(cur); v++;
  }
  // Onarım: eksik alanlar boş değerle tamamlanır, sayı olmayan kovalar atılır (gerisi korunur)
  let repaired = false;
  const k = {};
  for (const [tier, wins] of Object.entries(cur.k)) {
    if (!SAFE_KEY.test(tier) || !isObj(wins)) { repaired = true; continue; }
    for (const [win, b] of Object.entries(wins)) {
      if (!SAFE_KEY.test(win) || !isObj(b) || !(b.a >= 0) || !(b.b >= 0) || !Number.isFinite(b.a) || !Number.isFinite(b.b)) { repaired = true; continue; }
      (k[tier] ||= {})[win] = b;
    }
    if (!k[tier] && Object.keys(wins).length === 0) k[tier] = {};
  }
  const cell = (c) => (isObj(c) && Number.isFinite(c.w) && Number.isFinite(c.s) && c.w >= 0 ? c : null);
  const g = cell(cur.out?.global);
  const types = {};
  for (const [t, c] of Object.entries(isObj(cur.out?.types) ? cur.out.types : {})) {
    if (SAFE_KEY.test(t) && cell(c)) types[t] = c; else repaired = true;
  }
  if (!g || !isObj(cur.out?.types)) repaired = true;
  const log = Array.isArray(cur.log) ? cur.log.filter(isObj).slice(-MAX_LOG) : [];
  if (!Array.isArray(cur.log) || log.length !== cur.log.length) repaired = true;
  const statsOk = isObj(cur.stats) && Number.isFinite(cur.stats.n) && Number.isFinite(cur.stats.inRange);
  if (!statsOk) repaired = true;
  if (!migrated && !repaired) { const fx = fixPromo(cur); return fx ? { state: fx, status: "repaired" } : { state: cur, status: "ok" }; }
  const state = {
    ...cur, version: CALIB_VERSION, k,
    out: { global: g || { w: 0, s: 0 }, types },
    log,
    stats: { n: Math.max(0, fin(cur.stats?.n)), inRange: Math.max(0, fin(cur.stats?.inRange)) }
  };
  return { state: fixPromo(state) || state, status: migrated ? "migrated" : "repaired" };
}

// Kampanyayı bilmeyen sürümün (≤ 0.13.2) kampanya sırasında kaydettiği ölçümler olduğu gibi (yarım) işlenmişti. Günlükteki
// her böyle ölçümün eksik payı eklenir: Δ gerçekte Δ / mul olmalıydı. Bir kez yapılır (günlük satırına pm yazılır). Haftalık
// pencerenin günlüğü tutulmadığı için haftalık toplam, 5 saatliğin düzeltme oranıyla ölçeklenir. Değişiklik yoksa null.
function fixPromo(st) {
  const add = {};
  for (const e of st.log || []) {
    if (e.pm !== undefined || !e.accepted || !(e.delta >= 0) || !st.k?.[e.tier]) continue;
    const p = promoAt(e.tier, e.at);
    if (!p) continue;
    const g = (add[e.tier] ||= { session: 0, session_peak: 0, ids: [] });
    g[PEAK.tiers.includes(e.tier) && st.k[e.tier].session_peak && isPeak(new Date(e.at)) ? "session_peak" : "session"] += e.delta * (1 / p.mul - 1);
    g.ids.push(e);
  }
  if (!Object.keys(add).length) return null;
  const out = structuredClone(st), done = new Map(Object.values(add).flatMap((g) => g.ids).map((e) => [e, promoAt(e.tier, e.at).mul]));
  for (const [tier, g] of Object.entries(add)) {
    const w = out.k[tier]; let before = 0, plus = 0;
    for (const win of ["session", "session_peak"]) if (w[win]) { before += w[win].a; plus += g[win]; w[win].a += g[win]; }
    if (w.weekly && before > 0) w.weekly.a *= (before + plus) / before;
  }
  out.log = st.log.map((e) => (done.has(e) ? { ...e, pm: done.get(e) } : e));
  return out;
}

// Arka planın tek yazma yolu: depodaki durumu taşır, gözlemleri işler. Depodaki veri okunamıyorsa
// (daha yeni sürüm ya da bozuk) SESSİZCE SİLİNMEZ: `backup` döner, çağıran onu "calibBackup" anahtarına yazar.
export function applyObservations(stored, list, now = Date.now()) {
  const m = migrateCalib(stored);
  const backup = m.state ? null : { at: now, status: m.status, version: stored?.version ?? null, data: stored };
  let calib = m.state || emptyState();
  const results = [];
  for (const obs of Array.isArray(list) ? list.slice(0, 8) : []) {
    const r = observe(calib, obs);
    calib = r.state;
    results.push({ accepted: r.accepted, reason: r.reason });
  }
  return { calib, backup, results, status: m.status };
}

// Gözlem biçimi doğru mu? (içerik betiğinden gelir; sayfa betikleri sahte veri sokmaya çalışabilir)
export function validObservation(obs) {
  if (!isObj(obs)) return false;
  if (typeof obs.tier !== "string" || !PLAN_CAPS[obs.tier]) return false;
  if (!(obs.window === "session" || obs.window === "weekly" || obs.window === null || obs.window === undefined)) return false;
  if (obs.type !== undefined && obs.type !== null && !(typeof obs.type === "string" && SAFE_KEY.test(obs.type))) return false;
  if (obs.model !== undefined && obs.model !== null && !(typeof obs.model === "string" && obs.model.length <= 32)) return false;
  for (const key of ["delta", "cost", "outTokens", "outMuNoAdj", "outSdNoAdj", "at", "peakMul", "p0", "p1", "r"]) {
    if (obs[key] !== undefined && obs[key] !== null && !Number.isFinite(obs[key])) return false;
  }
  if (obs.predicted !== undefined && obs.predicted !== null && !isObj(obs.predicted)) return false;
  return true;
}

// Durum nesnesini saran, tahmin motorunun beklediği arayüz.
export function makeCalib(state) {
  const mig = migrateCalib(state);
  const st = mig.state || emptyState();
  return {
    status: mig.status,
    state: st,
    kPosterior(tier, win) {
      // Yoğun saat k'sı: önseli, normal saatlerde öğrenilen k × 1,5 (belirsizliği artırılmış)
      let base = win === "session_peak" ? (communityK(tier, "session_peak") || peakPrior(this.kPosterior(tier, "session"))) : kPrior(tier, win);
      // İki limit aynı maliyetle dolar: maliyet birimindeki ortak hata (gizli düşünme payı vb.) haftalıktan öğrenilince 5 saatliğe de yansır
      if (win === "session" && st.k?.[tier]?.weekly) {
        const w0 = kPrior(tier, "weekly"), w1 = this.kPosterior(tier, "weekly");
        if (w1.sd < w0.sd) base = { mu: base.mu + WEEK_LINK * (w1.mu - w0.mu), sd: Math.sqrt(Math.max(0.2 ** 2, base.sd ** 2 - WEEK_LINK ** 2 * (w0.sd ** 2 - w1.sd ** 2))) };
      }
      const s = st.k?.[tier]?.[win];
      return s ? posterior(base, s) : logNormalFromGamma(gammaFromLogNormal(base));
    },
    outputAdjust(type) {
      const p0 = CLAUDE_OUTPUT_PRIOR;
      const g = st.out.global;
      const gPrec = 1 / (p0.sd * p0.sd) + g.w;
      const gMean = (p0.mean / (p0.sd * p0.sd) + g.s) / gPrec;
      const t = st.out.types[type];
      if (!t) return { mean: gMean, sd: Math.sqrt(1 / gPrec + TYPE_SHRINK_SD * TYPE_SHRINK_SD) };
      const tPrec = 1 / (TYPE_SHRINK_SD * TYPE_SHRINK_SD) + t.w;
      const tMean = (gMean / (TYPE_SHRINK_SD * TYPE_SHRINK_SD) + t.s) / tPrec;
      return { mean: tMean, sd: Math.sqrt(1 / tPrec + 1 / gPrec * 0.25) };
    },
    outputScale() {
      const v = st.outVar;
      if (isObj(v) && v.w > 0 && Number.isFinite(v.s)) return Math.min(2.2, Math.max(0.45, Math.sqrt((NU0 + v.s) / (NU0 + v.w))));
      const iv = st.ivOut;
      if (!isObj(iv) || !Number.isFinite(iv.z) || !(iv.n >= IV.MIN_N_OUT)) return 1;
      return Math.exp(Math.min(IV.Z_MAX, Math.max(IV.Z_MIN, iv.z)));
    },
    intervalScale() {
      const iv = st.iv;
      if (!isObj(iv) || !Number.isFinite(iv.z) || !(iv.n >= IV.MIN_N)) return 1;
      return Math.exp(Math.min(IV.Z_MAX, Math.max(IV.Z_MIN, iv.z)));
    },
    summary() {
      const n = st.stats.n;
      return {
        measurements: n,
        // Yalnızca karar verdiren ölçümler sayılır (tahmin üstü en az %IV.MIN_HIGH ya da aralık kaçırılmış). Tam sayı okunan yüzdede %0,1'lik
        // bir mesaj aralığı kaçıramaz; onları da "isabet" saymak oranı yapay olarak %100'e çıkarıyordu.
        inRangePct: isObj(st.iv) && st.iv.n >= 5 ? Math.round((1 - (st.iv.miss || 0) / st.iv.n) * 100) : null,
        tiers: Object.keys(st.k)
      };
    }
  };
}

// Bir gözlemi işler. obs:
// { at, tier, window: "session"|"weekly", delta, cost, peakMul (süreli kampanya katsayısı, yoksa 1), predicted: {low, mid, high},
//   type, outTokens, outMuNoAdj, conv, model,
//   p0, p1, r: önceki / sonraki yüzde ve pencerenin yenilenme zamanı (isteğe bağlı; zincir için) }
// Döner: { state, accepted, reason }
export function observe(state, obs) {
  const mig = migrateCalib(state);
  const st = mig.state ? structuredClone(mig.state) : emptyState();
  if (!validObservation(obs)) return { state: st, accepted: false, reason: "invalid" };
  const now = obs.at || Date.now();
  let accepted = true, reason = "ok";

  // --- k güncellemesi ---
  if (obs.window && Number.isFinite(obs.delta) && obs.cost > 0) {
    const pm = obs.peakMul || 1;
    const pred = obs.predicted || {};
    // Aykırı değer: başka bir cihaz / Claude Code aynı limiti aynı anda harcamış olabilir.
    // Plan ölçüsü henüz öğrenilmediyse (ilk 5 ölçüm) sınır gevşektir: yanlış bir önsel, doğru ölçümleri aykırı sayıp dışarıda bırakmasın.
    // Karşılaştırma yalnızca önceden verilen tahminle değil, mesajın GERÇEKLEŞEN maliyetiyle de yapılır: uzun süren araçlı bir iş
    // tahminin 100 katı tutabilir ama maliyeti ölçülmüştür, aykırı değildir (eskiden en pahalı mesajlar bu yüzden atılıyordu).
    const bucket = obs.window === "session" && obs.peak ? "session_peak" : obs.window;
    const nk = st.k?.[obs.tier]?.[bucket]?.n || 0, kn = makeCalib(st).kPosterior(obs.tier, bucket);
    const hi = Math.max(pred.high || 0, obs.cost * pm * Math.exp(kn.mu + Z80 * kn.sd));
    const tooBig = obs.delta > (nk < 5 ? Math.max(6, 10 * hi + 2) : Math.max(3, 4 * hi + 1));
    if (obs.delta < 0) { accepted = false; reason = "negative"; }
    else if (tooBig) { accepted = false; reason = "outlier"; }
    if (accepted) {
      st.k[obs.tier] ||= {};
      const cur = st.k[obs.tier][bucket] || { a: 0, b: 0, n: 0, at: 0 };
      st.k[obs.tier][bucket] = addToBucket(cur, obs, pm, now, Math.exp(kn.mu + kn.sd * kn.sd / 2));
      if (obs.window === "session") {
        st.stats.n++;
        // Yuvarlama payı ±1 ile aralıkta mı?
        if (obs.delta >= Math.floor((pred.low || 0)) - 1 && obs.delta <= Math.ceil(pred.high || 0) + 1) st.stats.inRange++;
        // Uyarlamalı aralık: gösterilen aralık (yuvarlama payı ±1 ile) ölçümü kaçırdı mı?
        if (Number.isFinite(pred.low) && Number.isFinite(pred.high)) {
          const miss = obs.delta + 1 < pred.low || obs.delta - 1 > pred.high;
          if (miss || pred.high >= IV.MIN_HIGH) {
            const iv = isObj(st.iv) && Number.isFinite(st.iv.z) ? st.iv : { z: 0, n: 0, miss: 0, at: 0 };
            const z = Math.min(IV.Z_MAX, Math.max(IV.Z_MIN, iv.z + IV.GAMMA * ((miss ? 1 : 0) - IV.ALPHA)));
            st.iv = { z, n: (iv.n || 0) + 1, miss: (iv.miss || 0) + (miss ? 1 : 0), at: now };
          }
        }
      }
    }
  }

  // --- çıktı uzunluğu güncellemesi ---
  if (obs.window !== "weekly" && obs.type && obs.outTokens > 0 && Number.isFinite(obs.outMuNoAdj)) {
    const r = Math.log(obs.outTokens) - obs.outMuNoAdj;
    // Uyarlamalı cevap uzunluğu aralığı: gösterilen tahminin %80 aralığı bu cevabı kaçırdı mı?
    if (obs.outSdNoAdj > 0) {
      const cal = makeCalib(st), adj = cal.outputAdjust(obs.type);
      const sdTot = Math.sqrt(obs.outSdNoAdj * obs.outSdNoAdj + adj.sd * adj.sd) * cal.outputScale();
      const miss = Math.abs(r - adj.mean) > Z80 * sdTot;
      const iv = isObj(st.ivOut) && Number.isFinite(st.ivOut.z) ? st.ivOut : { z: 0, n: 0, miss: 0, at: 0 };
      const z = Math.min(IV.Z_MAX, Math.max(IV.Z_MIN, iv.z + IV.GAMMA * ((miss ? 1 : 0) - IV.ALPHA_OUT)));
      st.ivOut = { z, n: (iv.n || 0) + 1, miss: (iv.miss || 0) + (miss ? 1 : 0), at: now };
      // Kişisel oynaklık: standart artığın karesi (tek bir uç cevap her şeyi genişletmesin diye 9'da kesilir)
      const sd1 = Math.sqrt(obs.outSdNoAdj * obs.outSdNoAdj + adj.sd * adj.sd), z2 = Math.min(9, ((r - adj.mean) / sd1) ** 2);
      const v = isObj(st.outVar) && Number.isFinite(st.outVar.s) ? st.outVar : { w: 0, s: 0, at: 0 }, fv = decayFactor(v.at, now);
      st.outVar = { w: v.w * fv + 1, s: v.s * fv + z2, at: now };
    }
    const osd = obs.outSdNoAdj > 0 ? Math.max(0.45, obs.outSdNoAdj) : OBS_SD, prec = 1 / (osd * osd);
    const g = st.out.global, f = decayFactor(g.at, now);
    st.out.global = { w: g.w * f + prec, s: g.s * f + r * prec, at: now };
    const t = st.out.types[obs.type] || { w: 0, s: 0, at: 0 };
    const ft = decayFactor(t.at, now);
    st.out.types[obs.type] = { w: t.w * ft + prec, s: t.s * ft + r * prec, at: now };
  }

  if (obs.window !== "weekly") {
    st.log.push({
      at: now, tier: obs.tier, model: obs.model, type: obs.type,
      delta: obs.delta, pm: obs.peakMul || 1, pred: obs.predicted ? [round2(obs.predicted.low), round2(obs.predicted.mid), round2(obs.predicted.high)] : null,
      cost: Math.round(obs.cost || 0), out: obs.outTokens || 0, accepted, reason
    });
    if (st.log.length > MAX_LOG) st.log.splice(0, st.log.length - MAX_LOG);
  }
  return { state: st, accepted, reason };
}

const round2 = (x) => Math.round((x || 0) * 100) / 100;
