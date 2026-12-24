// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Tahmin motoru: bir mesajın limitlerin ne kadarını kullanacağını hesaplar.
//
// Model (her şey belirsizliğiyle birlikte, Monte Carlo ile hesaplanır):
//
//   maliyet = w_model × [ yeni_girdi + önbellekte_olmayan_geçmiş + araç_girdisi
//                         + 5 × (görünen_çıktı + düşünme) ]
//   limit_yüzdesi = k_pencere × maliyet × yoğun_saat_çarpanı
//
//   w_model      : modelin girdi fiyatı ($/MTok). Limit harcamasının API fiyatıyla orantılı
//                  olduğu varsayımı lugia19/Claude-Usage-Extension'dan alınmıştır.
//                  Çıktı tokenı her modelde girdinin 5 katı fiyatlıdır (Anthropic fiyat sayfası).
//   önbellek     : son 60 dakikada kullanılmış bağlam önbellekten okunur ve limitten düşmez
//                  (lugia19 gözlemi: CACHING_MULTIPLIER = 0, TOKEN_CACHING_DURATION = 1 saat).
//   görünen_çıktı: log-normal. Ortalama, istemin özelliklerinden doğrusal regresyonla (lib/length.js, LENGTH aşağıda);
//                  2.759 gerçek Claude cevabıyla bulundu (tests/length/OKU.md). 0.14'e kadar kullanılan CASTILLO katsayıları
//                  gerçek Claude cevaplarında "hep aynı uzunluk" demekten kötüydü (artık σ 0,93'e karşı 0,72).
//   k_pencere    : plan başına "1 maliyet birimi = limitin yüzde kaçı". Önsel: yayımlanmış limit ölçümleri (PLAN_CAPS);
//                  kalibrasyon her mesajın gerçek yüzde değişiminden öğrenir.

import COMMUNITY from "./community-priors.js";
import { lengthFeatures } from "./length.js";

// eff: claude.ai'deki effort seçicisi (Anthropic destek makalesi 8664678 ve effort belgesi, 22 Aralık 2026).
//   def = varsayılan seviye (Opus 5.6, Opus 5.5, Sonnet 5.6, Haiku 5.5: medium; diğerleri high), x = "extra high" (xhigh)
//   ÖNERİLİR mi. (Belgeye göre Sonnet 5.5, Sonnet 5 ve Haiku 5.5 de API'de xhigh destekler; eski modellerde önermiyoruz.)
//   think = bu modele özel düşünme oranları (aşağıda EFFORT); yoksa genel oran.
//   Seçicisi olmayan modellerde eff yok.
export const MODELS = {
  // Fable 5.2: ağırlık 5.1 ile aynı varsayıldı (abonelik limitindeki ağırlığı yayımlanmadı; API fiyatı $8/$40), kalibrasyon düzeltir.
  // claude.ai uygulamalarında varsayılan effort medium (anthropic.com/claude-fable-and-mythos-5-2).
  "fable 5.2":  { id: "claude-fable-5-2",  family: "fable",  weight: 10,  ctx: 1_000_000, eff: { def: "medium", x: true }, think: { low: 0.5, medium: 0.8, high: 1.2, xhigh: 2, max: 3 } },
  "fable 5.1":  { id: "claude-fable-5-1",  family: "fable",  weight: 10,  ctx: 1_000_000, eff: { def: "high", x: true }, think: { low: 0.6, medium: 1, high: 1.8, xhigh: 3.2, max: 5 } },
  "fable 5":    { id: "claude-fable-5",    family: "fable",  weight: 10,  ctx: 500_000,   eff: { def: "high", x: true }, think: { low: 0.15, medium: 0.3, high: 0.6, xhigh: 0.9, max: 3 } },
  // 5.6 ailesi (21 Aralık 2026): token fiyatı 5.5 ile aynı (Opus $4/$20, Sonnet $2/$10), 1M bağlam, düşünme hep açık.
  "opus 5.6":   { id: "claude-opus-5-6",   family: "opus",   weight: 4,   ctx: 1_000_000, eff: { def: "medium", x: true }, think: { low: 0.03, medium: 0.12, high: 0.45, xhigh: 1.2, max: 6 } },
  "opus 5.5":   { id: "claude-opus-5-5",   family: "opus",   weight: 4,   ctx: 1_000_000, eff: { def: "medium", x: true }, think: { low: 0.05, medium: 0.15, high: 0.4, xhigh: 0.8, max: 10 } },
  "opus 5":     { id: "claude-opus-5",     family: "opus",   weight: 5,   ctx: 1_000_000, eff: { def: "high", x: true }, think: { xhigh: 2.1 } },
  "opus 4.8":   { id: "claude-opus-4-8",   family: "opus",   weight: 5,   ctx: 500_000,   eff: { def: "high", x: true }, think: { low: 0.1, medium: 0.2, high: 0.4, xhigh: 0.8, max: 3 } },
  "opus 4.7":   { id: "claude-opus-4-7",   family: "opus",   weight: 5,   ctx: 500_000,   eff: { def: "high", x: true }, think: { max: 4 } },
  "opus 4.6":   { id: "claude-opus-4-6",   family: "opus",   weight: 5,   ctx: 500_000,   eff: { def: "high", x: false } },
  "opus 4.5":   { id: "claude-opus-4-5",   family: "opus",   weight: 5,   ctx: 200_000 },
  "sonnet 5.6": { id: "claude-sonnet-5-6", family: "sonnet", weight: 2,   ctx: 1_000_000, eff: { def: "medium", x: true }, think: { low: 0.03, medium: 0.3, high: 0.9, xhigh: 2, max: 6 } },
  "sonnet 5.5": { id: "claude-sonnet-5-5", family: "sonnet", weight: 2,   ctx: 1_000_000, eff: { def: "high", x: false }, think: { low: 0.03, medium: 0.1, high: 1, xhigh: 2, max: 6 } },
  "sonnet 5":   { id: "claude-sonnet-5",   family: "sonnet", weight: 2,   ctx: 1_000_000, eff: { def: "high", x: false }, think: { max: 8 } },
  "sonnet 4.6": { id: "claude-sonnet-4-6", family: "sonnet", weight: 3,   ctx: 500_000,   eff: { def: "high", x: false } },
  "sonnet 4.5": { id: "claude-sonnet-4-5", family: "sonnet", weight: 3,   ctx: 200_000 },
  "haiku 5.5":  { id: "claude-haiku-5-5",  family: "haiku",  weight: 0.1, longWeight: 0.5, longAbove: 100_000, ctx: 1_000_000, eff: { def: "medium", x: false }, think: { low: 0.5, medium: 1.2, high: 3, xhigh: 6, max: 15 } },
  "haiku 4.5":  { id: "claude-haiku-4-5",  family: "haiku",  weight: 1,   ctx: 200_000 }
};
// Aynı metin her modelde aynı sayıda token değildir. tokens.js "Claude tokenı" tahmini yapar; gerçek sayı = tahmin × tokenFactor.
//   Yeni sözcükleyici (Opus 4.7 ve sonrası, 5.x'in tamamı): ×1,22. petergpt/bullshit-benchmark'taki gerçek cevapların metni ile API'nin
//   bildirdiği çıktı tokenı karşılaştırıldı (düşünmesiz cevaplar; model başına 1,20–1,26). Eski modeller: ×0,9 (aynı veride 0,85; Anthropic'in
//   "aynı metin yeni sözcükleyicide ≈ %30 daha çok token" açıklamasıyla birleştirildi). Türkçe için ayrı ölçüm YOK.
const OLD_TOKENIZER = new Set(["opus 4.6", "opus 4.5", "sonnet 4.6", "sonnet 4.5", "haiku 4.5"]);
const OLD_IDS = new Set([...OLD_TOKENIZER].map((k) => MODELS[k].id));
export const tokenFactor = (info) => (info && OLD_IDS.has(info.id) ? 0.9 : 1.22);

// Ailenin en yeni modeli: öneriler bunu adlandırır, tanınmayan sürüm buna benzetilir (approx).
export const FAMILY_DEFAULT = { fable: "fable 5.2", opus: "opus 5.6", sonnet: "sonnet 5.6", haiku: "haiku 5.5" };
export const RECOMMEND_LABEL = { haiku: "Haiku 5.5", sonnet: "Sonnet 5.6", opus: "Opus 5.6", fable: "Fable 5.2" };
const TIER_ORDER = ["haiku", "sonnet", "opus", "fable"];

// claude.ai'nin her sohbette taşıdığı sabit sistem talimatı + araç tanımları (lugia19 ölçümü,
// Ekim 2026: davranış 28,6K + araçlar 58,5K + beceriler 5,5K + diğer 2,3K). Önbellekte durur,
// limitten düşmez ama bağlam penceresinde yer kaplar. Hafıza açıksa ~24,8K daha eklenir.
export const SYSTEM_TOKENS = 94_900;
export const MEMORY_TOKENS = 24_800;
export const CACHE_TTL_MS = 60 * 60 * 1000;
export const CACHE_READ_WEIGHT = 0;
const OUTPUT_PRICE_RATIO = 5;

// Plan başına önsel limit büyüklüğü (maliyet birimi; 1 birim = 1 token × $/MTok, önbellekten okuma sayılmaz).
// Aralık 2026 ölçümlerinden hesaplandı (0.14'e kadarki değerler lugia19'un kendi deyişiyle "napkin math"ti ve 4–5 kat küçüktü):
//   wokey.ai/claude-usage-limits (14–21 Aralık 2026; Pro 32, Team 9, Max 10, Ultra 13 hesap): haftalık API değeri Pro $213, Team Standard $208,
//     Max $785, Ultra $2.045; 5 saatlik pencere $29 / $34 / $63 / $518. Bu ölçümün token karışımında (%92 önbellek okuma) 1 $ ≈ 0,68–0,75M birim.
//   SemiAnalysis (Ekim 2026, modeldial.com üzerinden): Opus 5.5 ile ayda Pro 2,9 / Max 14 / Ultra 28,6 milyar token; yayımlanan karışımla
//     (yeni girdi %0,4, önbelleğe yazma %2,6, çıktı %0,3) haftada Pro 120–138M, Max 580–665M, Ultra 1,2–1,4 milyar birim. İki kaynak uyuşuyor.
//   5 saatlik limit: Mayıs 2026'daki iki katına çıkarma Claude Code için duyuruldu, claude.ai sohbetini kapsayıp kapsamadığı belli değil;
//     ölçülen değerle yarısının geometrik ortası alındı, belirsizlik buna göre geniş tutuldu.
//   Ücretsiz: ölçüm yok. "Pro, en az 5 kat Ücretsiz" (Anthropic) üst sınırı ile eski kaba değerin arası; belirsizlik çok büyük.
// sd: log-σ. Kalibrasyon birkaç ölçümde kendi değerini öğrenir (calibrate.js); önsel yanlışsa ağırlığı kendiliğinden düşer.
export const PLAN_CAPS = {
  claude_free:    { session: 1_200_000,   weekly: 12_000_000,    sd: { session: 0.9, weekly: 0.9 } },
  // Pro 5 saatlik: iki aday (18M ya da sohbette yarısı 9M). Tek gerçek yedek (22.12.2026, 16 ölçüm: ≈ 6M, %95 2–30M) küçük olanı destekliyor;
  // tek hesaba dayanmamak için kanıtın ağırlığı düşürüldü → 12M. Haftalık: aynı planda hesaplar arası fark ±%11 (wokey.ai), kalan belirsizlik birimden.
  claude_pro:     { session: 12_000_000,  weekly: 135_000_000,   sd: { session: 0.45, weekly: 0.35 } },
  // Team: Standart ve Premium koltuk ayırt edilemiyor (ölçülen fark 4,7 kat); Standart'a yakın merkez, geniş belirsizlik
  claude_team:    { session: 20_000_000,  weekly: 170_000_000,   sd: { session: 0.7, weekly: 0.65 } },
  claude_max_5x:  { session: 32_000_000,  weekly: 600_000_000,   sd: { session: 0.5, weekly: 0.4 } },
  // Ultra (30 Ekim 2026'ya kadarki adı Max 20x): haftalık Pro'nun 10 katı (20 değil), doğrulanmış hesapta 5 saatlik limit yok.
  claude_max_20x: { session: 250_000_000, weekly: 1_350_000_000, sd: { session: 0.5, weekly: 0.4 } }
};
// Süreli kampanyalar: kullanım limitten bu katsayıyla düşer. Tahmin katsayıyla çarpılır, ölçüm katsayıya bölünür
// (calibrate.js peakMul): kampanyada öğrenilen k, kampanya bitince de doğru kalır.
//   Tatil 2026: 21 Aralık 11:00 PT – 3 Ocak 16:00 PT, Pro/Max/Ultra/Team (Ücretsiz hariç), 5 saatlik ve haftalık limit yarı
//   sayılır (support.claude.com/en/articles/19096155). 21 Aralık 10:00 PT'den sonra AÇILAN hesaplar kapsam dışı; hesap yaşı okunmuyor.
export const PROMOS = [
  { id: "holiday2026", from: Date.UTC(2026, 11, 21, 19), to: Date.UTC(2027, 0, 4, 0), mul: 0.5, tiers: ["claude_pro", "claude_team", "claude_max_5x", "claude_max_20x"] }
];
export function promoAt(tier, now = Date.now()) {
  return PROMOS.find((p) => p.tiers.includes(tier) && now >= p.from && now < p.to) || null;
}
export const PRIOR_K_LOGSD = 0.5; // plan tanınmıyorsa üstüne 0,4 eklenir

// Yoğun saat: hafta içi 05:00–11:00 Pasifik saati (yaz/kış saati otomatik). Mart 2026'dan beri claude.ai'de
// (web, masaüstü, mobil) 5 saatlik limit bu aralıkta daha hızlı doluyor; Free, Pro ve Max dahil. Mayıs 2026'daki
// gevşetme yalnızca Claude Code içindir (claude.ai sohbetini kapsamaz). Anthropic çarpanı yayımlamadı.
// 1,42: usage.report'un Temmuz–Kasım 2026 arası aynı istekle yaptığı ölçümlerin saatlere göre oranı (1,40–1,42; dört ayda da
// ≈ 1,4; claude-code-usage.com/blog/claude-peak-hours-policy). Claude Code ile ölçüldüğü için pay bırakıldı (log-σ 0,2);
// kalibrasyon yoğun saatteki ölçümlerden ayrıca öğrenir ("session_peak").
export const PEAK = { multiplier: 1.42, logSd: 0.2, startHour: 5, endHour: 11, tz: "America/Los_Angeles",
  tiers: ["claude_free", "claude_pro", "claude_team", "claude_max_5x", "claude_max_20x"] };
function laParts(now) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: PEAK.tz, weekday: "short", hour: "numeric", hourCycle: "h23" });
  const parts = Object.fromEntries(f.formatToParts(now).map((p) => [p.type, p.value]));
  return { wd: parts.weekday, h: Number(parts.hour) };
}
export function isPeak(now = new Date()) {
  const { wd, h } = laParts(now);
  return wd !== "Sat" && wd !== "Sun" && h >= PEAK.startHour && h < PEAK.endHour;
}
// Bugünün yoğun saat aralığı (yerel saate çevirmek için epoch ms)
export function peakWindow(now = new Date()) {
  const la = new Date(now.toLocaleString("en-US", { timeZone: PEAK.tz }));
  const offset = la.getTime() - new Date(now.toLocaleString("en-US", { timeZone: "UTC" })).getTime(); // LA − UTC
  const day = new Date(Date.UTC(la.getFullYear(), la.getMonth(), la.getDate()));
  return { start: day.getTime() + PEAK.startHour * 3600e3 - offset, end: day.getTime() + PEAK.endHour * 3600e3 - offset };
}

// Effort → gizli düşünme tokenı / görünen çıktı oranı (önsel; kalibrasyon k içinde emer).
// Anthropic: effort "katı bir bütçe değil, davranış sinyali"; düşük ve orta seviyede basit işlerde çoğu zaman hiç düşünülmez.
// 0.16'ya kadar Orta 0,7 ve Yüksek 1,6 idi; gerçek 5.x cevaplarında Orta ≈ 0–0,3, Yüksek 0,1–1,3 çıktı, Maks. ise birkaç kat fazlaydı.
// Aşağıdaki genel satır ölçümü olmayan modeller içindir; ölçülenler MODELS[].think'te. sd büyük: aynı seviyede cevapların bir
// bölümü hiç düşünülmeden, bir bölümü uzun uzun düşünülerek yazılıyor.
const EFFORT = {
  off: { m: 0, sd: 0 }, low: { m: 0.15, sd: 0.8 }, medium: { m: 0.35, sd: 0.8 },
  high: { m: 0.9, sd: 0.7 }, xhigh: { m: 1.8, sd: 0.8 }, max: { m: 5, sd: 0.9 }, auto: { m: 0.35, sd: 0.9 }
};
export const EFFORT_RATIO = Object.fromEntries(Object.entries(EFFORT).map(([k, v]) => [k, v.m]));
export function normalizeEffort(label) {
  const s = String(label || "").toLocaleLowerCase("tr");
  if (/çok yüksek|ekstra|extra|x-?high/.test(s)) return "xhigh";
  if (/maks|max/.test(s)) return "max";
  if (/düşük|low/.test(s)) return "low";
  if (/orta|medium/.test(s)) return "medium";
  if (/yüksek|high/.test(s)) return "high";
  if (/kapalı|off|none/.test(s)) return "off";
  return "auto";
}
// Sayfada effort okunamazsa modelin varsayılanı kullanılır (yoksa "auto")
export function defaultEffort(modelLabel) {
  return resolveModel(modelLabel).info?.eff?.def || null;
}

// Bir modelin bir effort seviyesindeki düşünme oranı (düşünme / görünen cevap): { m, sd }. Modele özel değerlerin dayanağı
// (tests/length/OKU.md "Düşünme payı"): Anthropic'in effort belgesindeki örnekler, petergpt/bullshit-benchmark ve herkese açık kod
// inceleme / kodlama ölçümlerinde API'nin bildirdiği düşünme tokenları; ara seviyeler Artificial Analysis'in görev başına çıktı
// tokenı oranlarıyla dolduruldu. Sohbette kodlamadan daha az düşünüldüğü için iki değer arasında kalındı.
export function effortStats(modelLabel, key) {
  const base = EFFORT[key] || EFFORT.auto, th = resolveModel(modelLabel).info?.think?.[key];
  return Number.isFinite(th) ? { m: th, sd: base.sd } : base;
}
export const effortMean = (key, model = null) => effortStats(model, key).m;

// Geçmiş, modelin bağlam penceresinde sistem talimatından kalan yerden büyük olamaz: claude.ai uzun sohbette eskiyi
// özetler ya da dışarıda bırakır. Fazlası limitten düşmez. Sınırı aşan geçmişte özetlemeden sonra ne kaldığı bilinmiyorsa
// (özet yeni yapılmış ya da pencere dolmak üzere olabilir) alt sınır düşük tutulur: aralık bu belirsizliği gösterir.
// Döner: { tokens, capped }.
export function capHistory(tokens, modelLabel, memoryOn = false) {
  const info = resolveModel(modelLabel).info, room = Math.max(0, (info?.ctx || 200_000) - SYSTEM_TOKENS - (memoryOn ? MEMORY_TOKENS : 0)) / tokenFactor(info);
  if (!((tokens?.mid || 0) > room)) return { tokens, capped: false };
  return { tokens: { ...tokens, low: Math.round(room * 0.06), mid: Math.round(room * 0.4), high: Math.round(room) }, capped: true };
}

// Kalibrasyon için: bir mesajın GERÇEKLEŞEN maliyeti (görünen çıktı ölçülür; düşünme ve
// araç girdisi görünmez, beklenen değerleriyle eklenir; k bu farkı zamanla emer).
export function realizedCost({ weight, newInput, history, cold, outTokens, effort, toolMedian = 0, model = null }) {
  return weight * (newInput + (cold ? history : history * CACHE_READ_WEIGHT) + toolMedian +
    OUTPUT_PRICE_RATIO * outTokens * (1 + effortMean(effort, model)));
}

// Ölçülen bir mesajın maliyetinin log belirsizliği (kalibrasyon filtresi için): görünen cevap ve geçmiş sayılır, düşünme ve araçların
// okudukları sayılmaz ya da kabaca bilinir. Döner: 0,06–0,8
export function costNoise({ newInput = 0, attachment = 0, history = 0, cold = false, outTokens = 0, effort, toolMedian = 0, model = null }) {
  const { m, sd } = effortStats(model, effort), o = OUTPUT_PRICE_RATIO * outTokens, h = cold ? history : 0;
  const total = newInput + h + toolMedian + o * (1 + m);
  if (!(total > 0)) return 0.35;
  const v = (0.1 * newInput) ** 2 + (0.15 * attachment) ** 2 + (0.15 * h) ** 2 + (0.8 * toolMedian) ** 2 + (0.08 * o) ** 2 + (o * m * Math.sqrt(Math.exp(sd * sd) - 1)) ** 2;
  return Math.min(0.8, Math.max(0.06, Math.sqrt(v) / total));
}

// Cevap uzunluğu modeli: log(token) = c + Σ b·özellik + tür. Veri: 1.021 gerçek kullanıcı sohbeti (WildBench v2, çok turlu) ve 795 tek mesaj
// (AlpacaEval) için Claude 3.5 Sonnet cevapları. Özellikler: mesajın uzunluğu, istenen uzunluk, önceki cevaplar ve işin türünü ele veren
// kavramlar (length.js CONCEPTS). Katsayılar sırt (ridge) regresyonuyla, 5 katlı çapraz doğrulamayla seçildi; hedef kitle gerçek
// sohbetlerdir (tests/length/OKU.md, fit.py).
//   v: belirsizliğin kendisi de mesaja göre değişir (açıklama sorusu dar, makale isteği geniş): ln σ = v.c + Σ v.b·özellik + tür + v.mu·(μ − 6).
//   Ayrılmış veride gerçek sohbetlerin %80'i, ortanca 3,8 kat genişlikte aralığın içinde kaldı (0.15: 5,1 kat).
export const LENGTH = {
  c: 6.243,
  b: { lp: -0.09, lp2: 0.006, code: 0.104, terse: -0.057, q: 0.072, list: 0.114, short: -0.153, lh: 0.007, cx: 0.108, specL: 0.213, hasPrev: -0.12, prevL:
     0.165, prevLast: 0.075, spec: 0.021, items: 0.054, ands: 0.047, qs: -0.08, c_label: -0.09, c_given: -0.151, c_tiny: -0.115, c_chat: -0.135,
     c_mail: -0.128, c_essay: 0.159, c_story: -0.036, c_deep: 0.151, c_brief: -0.129, c_each: 0.033, c_explain: 0.166, c_build: 0.323, c_cite: 0.157,
     c_ideas: 0.078, c_role: 0.012, c_table: 0.036, specBig: 0.027, s_fact: -0.7, s_calc: -0.45, s_mini: -0.5 },
  type: { explain: -0.022, writing: 0.009, data_analysis: 0.038, code_fix: -0.078, short_qa: -0.062, research: 0.007, code_write: 0.089, file_create: 0.034, summarize: -0.014 },
  v: {
    c: -0.809, mu: -0.026,
    b: { lp: -0.032, short: -0.044, cx: -0.042, hasPrev: -0.039, spec: 0.285, items: 0.034, ands: 0.123, lh: 0.012, c_label: -0.019, c_given: 0.107,
       c_tiny: 0.052, c_chat: -0.023, c_fact: -0.027, c_mail: 0.019, c_essay: 0.09, c_story: 0.134, c_deep: 0.058, c_brief: 0.042, c_each: 0.059,
       c_explain: -0.077, c_build: 0.022, c_cite: 0.053, c_ideas: 0.005, c_role: 0.036, c_table: -0.016, s_fact: 0.15, s_calc: 0.1, s_mini: 0.3 },
    type: { explain: -0.05, writing: 0.015, data_analysis: -0.017, code_fix: -0.014, short_qa: -0.054, math: -0.076, code_write: 0.143, file_create: 0.037, summarize: 0.018 }
  }
};
// Kişiden kişiye (ve modelden modele) kayma. Topluluk verisi varsa (en az 3 katkı) onun değeri kullanılır.
export const CLAUDE_OUTPUT_PRIOR = COMMUNITY.outBias && COMMUNITY.outBias.users >= 3
  ? { mean: COMMUNITY.outBias.mean, sd: COMMUNITY.outBias.sd }
  : { mean: 0, sd: 0.3 };

// claude.ai'de araç kullanan işler (yukarıdaki veri araçsızdır): uzman önselleri. p: aracın gerçekten kullanılma olasılığı.
// 0.14'e kadar "araştırma" sayılan her mesaja 25K token arama sonucu ekleniyordu; "başlangıç için en iyi egzersizler neler?" gibi
// arama gerektirmeyen sorular da bu türe düştüğü için tahmin 5–6 kat şişiyordu. Artık olasılıkla katılıyor.
const TOOLS = {
  research: { median: 25_000, sd: 0.8, p: { explicit: 0.85, high: 0.5, medium: 0.25, low: 0.1 } },
  data_analysis_with_file: { median: 4_000, sd: 1.0, p: 0.6 }
};
// Araçla çalışan sohbet (kod çalıştırma, dosya okuma, arama): son turlarda araç kullanıldıysa bu turda da kullanılır diye beklenir.
// p = araçlı turların payı (yarım sözde ölçümle yumuşatılır), miktar = son turlardaki araç girdisinin geometrik ortası.
// Turdan tura oynaklık (σ 1,1) VARSAYIMDIR: elimizde çok turlu gerçek araç kaydı yok; kişisel ölçümle düzelir.
const TOOL_TURN_MIN = 300;
export function toolFromTurns(turns) {
  const list = (Array.isArray(turns) ? turns : []).filter((x) => x && Number.isFinite(x.tool));
  const used = list.filter((x) => x.tool >= TOOL_TURN_MIN);
  if (!used.length) return null;
  return { median: Math.exp(used.reduce((a, x) => a + Math.log(x.tool), 0) / used.length), sd: 1.1, p: (used.length + 0.25) / (list.length + 0.5) };
}
const FILE_CREATE = { median: 2500, sd: 0.7 };

// Model adı: seçicideki etiket ("Opus 5.5") ya da API kimliği ("claude-opus-5-5", "claude-sonnet-5-5-20260929";
// sondaki tarih sürüm sayılmaz). Aile tanınmazsa { key: null, info: null } döner: çağıran bunu "okunamadı"
// saymalıdır, bir model VARSAYMAMALIDIR (yanlış ağırlık = yanlış sayı).
export function resolveModel(label) {
  const raw = String(label || "").toLowerCase();
  let s = raw.match(/(fable|opus|sonnet|haiku)\s*(\d+(?:\.\d+)?)/);
  if (!s) {
    const m = raw.match(/(fable|opus|sonnet|haiku)-(\d{1,2})(?:-(\d{1,2}))?(?!\d)/);
    if (m) s = [m[0], m[1], m[3] ? `${m[2]}.${m[3]}` : m[2]];
  }
  if (!s) return { key: null, info: null };
  const key = `${s[1]} ${s[2]}`;
  if (MODELS[key]) return { key, info: MODELS[key] };
  const fk = FAMILY_DEFAULT[s[1]];
  return { key: fk, info: MODELS[fk], approx: true };
}

// Bir (tahmini) tokenın maliyeti: fiyat ağırlığı × sözcükleyici katsayısı. promptTokens: gerçek token (bağlam)
export function modelWeight(info, promptTokens) {
  if (!info) return 4 * tokenFactor(null);
  return (info.longWeight && promptTokens > info.longAbove ? info.longWeight : info.weight) * tokenFactor(info);
}

// ---------- Örnekler ----------
// Bütün tahminler aynı dengeli örnek kümesini kullanır (Latin hiperküp): her belirsizlik kaynağı kendi dağılımının eşit olasılıklı
// dilimlerinden birer değer alır, kaynaklar birbirinden bağımsız karıştırılır. Eskiden tohum token sayısına bağlıydı; yazarken tek harf
// eklemek sayıyı rastgele %10'a kadar oynatıyor, bazen metin uzarken tahmin küçülüyordu. Artık sayı yalnızca girdi değiştiği kadar değişir.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Standart normal dağılımın ters birikimlisi (P. J. Acklam'ın kesirli yaklaşımı, bağıl hata < 1,2e-9)
function probit(p) {
  const A = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const B = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const C = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const D = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  if (p < 0.02425 || p > 0.97575) {
    const q = Math.sqrt(-2 * Math.log(Math.min(p, 1 - p)));
    return (p < 0.5 ? 1 : -1) * (((((C[0] * q + C[1]) * q + C[2]) * q + C[3]) * q + C[4]) * q + C[5]) / ((((D[0] * q + D[1]) * q + D[2]) * q + D[3]) * q + 1);
  }
  const q = p - 0.5, r = q * q;
  return (((((A[0] * r + A[1]) * r + A[2]) * r + A[3]) * r + A[4]) * r + A[5]) * q / (((((B[0] * r + B[1]) * r + B[2]) * r + B[3]) * r + B[4]) * r + 1);
}
// Boyutlar: cevap, düşünme, girdi, geçmiş, araç miktarı, limit katsayısı (normal) + araç kullanılır mı (düzgün, 0–1)
const grids = new Map();
function sampleGrid(n) {
  let g = grids.get(n);
  if (g) return g;
  const rand = mulberry32(20261224);
  g = Array.from({ length: 7 }, (_, d) => {
    const p = Float64Array.from({ length: n }, (_, i) => (i + 0.5) / n);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const x = p[i]; p[i] = p[j]; p[j] = x; }
    return d < 6 ? p.map(probit) : p;
  });
  grids.set(n, g);
  return g;
}
const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))))];
const logRange = (r) => {
  // {low, mid, high} → log-normal (μ, σ); low/high ≈ %10/%90
  const lo = Math.max(1, r.low || 0), hi = Math.max(lo, r.high || 0);
  const md = Math.max(lo, Math.min(hi, r.mid || Math.sqrt(lo * hi)));
  return { mu: Math.log(md), sd: Math.max(0.01, (Math.log(hi) - Math.log(lo)) / (2 * 1.2816)) };
};

// Özellikler verilmediyse (temsilci görevler, tanıtım sitesi) token sayısı ve sınıftan kurulur.
function featuresOf(cls, ctx) {
  return ctx.len || lengthFeatures("", cls, { promptTokens: ctx.promptTokens || { mid: 90 }, prev: ctx.prev || [] });
}
export function lengthMean(type, f) {
  let mu = LENGTH.c + (LENGTH.type[type] ?? 0);
  for (const [k, b] of Object.entries(LENGTH.b)) mu += b * (f[k] || 0);
  return Math.max(Math.log(8), Math.min(Math.log(12000), mu));
}
export function lengthSd(type, f, mu) {
  const v = LENGTH.v;
  let l = v.c + (v.type[type] ?? 0) + v.mu * (mu - 6);
  for (const [k, b] of Object.entries(v.b)) l += b * (f[k] || 0);
  return Math.max(0.35, Math.min(1.1, Math.exp(l)));
}

// Çıktı uzunluğu dağılımı (log uzayı): { mu, sd, tool? }. ctx.len: lib/length.js özellikleri (metin değil, sayılar)
export function outputPrior(cls, ctx = {}, calib = null) {
  const type = cls.type, f = featuresOf(cls, ctx);
  let mu, sd, tool = null;
  const contentTokens = ctx.promptTokens?.mid || 0;
  const docTokens = ctx.attachmentTokens?.mid || 0;

  if (f.echo > 0 || type === "translate" || type === "rewrite") {
    // Cevap, verilen metnin uzunluğunu izler (genel model burada kat kat şaşar)
    const own = f.echo > 0 ? f.echo : Math.max(4, contentTokens - 12);
    // "Bunu Türkçeye çevir": çevrilecek metin mesajda değil, ekte ya da bir önceki cevaptadır
    const given = own < 30 ? (docTokens > 40 ? Math.min(12_000, docTokens) : f.hasPrev ? Math.exp(f.prevLast + 6) : 0) : 0;
    const wg = given > own ? (own <= 6 ? 1 : 0.5) : 0;
    // Kısa cümlede Claude çoğu zaman seçenek ve açıklama ekler (13 gerçek örnek: ortanca 110 token; bir gerçek hesapta 487 ve 745)
    const extra = (n) => (n < 40 ? 45 : n < 150 ? 32 : 20);
    mu = wg * Math.log(1.08 * given + extra(given)) + (1 - wg) * Math.log(1.08 * own + extra(own));
    sd = wg === 1 ? 0.6 : wg > 0 ? 1.2 : own > 150 ? 0.3 : own < 40 ? 1 : 0.85;
  } else if ((type === "summarize" || f.sum) && docTokens + contentTokens > 1500) {
    mu = Math.log(Math.min(1800, 150 + 0.03 * (docTokens + contentTokens))); sd = 0.6;
  } else if (type === "file_create") {
    // Araçsız cevap uzunluğu ile dosya üretimi arasında: tür ne kadar eminse dosyaya o kadar yakın
    const wf = cls.confidence === "high" ? 0.9 : cls.confidence === "medium" ? 0.6 : 0.3, base = lengthMean(type, f);
    mu = wf * Math.log(FILE_CREATE.median) + (1 - wf) * base; sd = Math.hypot(FILE_CREATE.sd, 0.8 * Math.sqrt(wf * (1 - wf)));
  } else {
    mu = lengthMean(type, f); sd = lengthSd(type, f, mu);
    if (type === "research") {
      const p = TOOLS.research.p[f.search ? "explicit" : cls.confidence] ?? 0.1;
      tool = { median: TOOLS.research.median, sd: TOOLS.research.sd, p }; mu += 0.5 * p;
    } else if (type === "data_analysis" && docTokens > 0) tool = TOOLS.data_analysis_with_file;
  }

  const seen = toolFromTurns(ctx.turns);
  if (seen && (!tool || seen.p * seen.median > (tool.p ?? 1) * tool.median)) tool = seen;

  // Kişisel fark: kalibrasyon varsa onun sonsalı, yoksa önsel
  const adj = calib?.outputAdjust?.(type) || { mean: CLAUDE_OUTPUT_PRIOR.mean, sd: CLAUDE_OUTPUT_PRIOR.sd };
  mu += adj.mean;
  sd = Math.sqrt(sd * sd + adj.sd * adj.sd) * (calib?.outputScale?.() || 1); // kişisel oynaklık (calibrate.js outVar)
  return { mu, sd, tool };
}

export function peakPrior(base) {
  return { mu: base.mu + Math.log(PEAK.multiplier), sd: Math.sqrt(base.sd * base.sd + PEAK.logSd * PEAK.logSd) };
}

// k (yüzde / maliyet birimi) dağılımı, pencere başına
export function communityK(tier, window) {
  const c = COMMUNITY.k?.[tier]?.[window];
  return c && c.users >= 3 && Number.isFinite(c.mu) && Number.isFinite(c.sd) ? { mu: c.mu, sd: c.sd } : null;
}
export function kPrior(tier, window) {
  // Topluluk önseli: aynı plandaki en az 3 kullanıcının öğrendiği k'ların ortancası
  const c = communityK(tier, window);
  if (c) return c;
  const caps = PLAN_CAPS[tier] || PLAN_CAPS.claude_pro;
  const cap = caps[window];
  return { mu: Math.log(100 / cap), sd: PLAN_CAPS[tier] ? caps.sd?.[window] ?? PRIOR_K_LOGSD : PRIOR_K_LOGSD + 0.4 };
}

// Ana tahmin.
// input: { promptTokens, attachmentTokens, history: {tokens, lastActivityAt, messages},
//          (history.replies: bu sohbetteki önceki cevapların token sayıları), len (lib/length.js özellikleri), model, effort, tier, cls, now, calib, memoryOn, promo: false (kampanyasız, olağan değer; tanıtım sitesi) }
export function forecastMessage(input, { samples = 1200 } = {}) {
  const now = input.now ?? Date.now();
  const m = resolveModel(input.model);
  let effortKey = normalizeEffort(input.effort);
  let effortAssumed = false;
  if (effortKey === "auto" && m.info?.eff?.def) { effortKey = m.info.eff.def; effortAssumed = true; }
  const eff = effortStats(m.key, effortKey);
  const tier = input.tier || "claude_pro";
  const cls = input.cls;
  const calib = input.calib || null;
  const prompt = input.promptTokens || { low: 0, mid: 0, high: 0 };
  const att = input.attachmentTokens || { low: 0, mid: 0, high: 0 };
  const histT = input.history?.tokens || { low: 0, mid: 0, high: 0 };
  const hasHistory = (input.history?.messages || 0) > 0 && histT.high > 0;

  // Önbellek durumu
  const last = input.history?.lastActivityAt || null;
  let cache = "none", pCold = 0, minutesSince = null;
  if (hasHistory) {
    if (last) {
      minutesSince = Math.max(0, (now - last) / 60000);
      cache = now - last < CACHE_TTL_MS ? "warm" : "cold";
      pCold = cache === "cold" ? 1 : 0;
    } else { cache = "unknown"; pCold = 0.5; }
  }

  const contextBase = SYSTEM_TOKENS + (input.memoryOn ? MEMORY_TOKENS : 0);
  const tf = tokenFactor(m.info), promptAll = contextBase + tf * (prompt.mid + att.mid + histT.mid);
  const w = modelWeight(m.info, promptAll);
  const out = outputPrior(cls, { promptTokens: prompt, attachmentTokens: att, len: input.len || null, prev: input.history?.replies || [], turns: input.history?.turns || [] }, calib);
  const pIn = logRange({ low: prompt.low + att.low, mid: prompt.mid + att.mid, high: prompt.high + att.high });
  const pHist = logRange(histT);
  const peak = PEAK.tiers.includes(tier) && isPeak(new Date(now));
  // Yoğun saatte ayrı öğrenilen k kullanılır (yoksa normal k × 1,5 önseli)
  const kS = (peak ? calib?.kPosterior?.(tier, "session_peak") : calib?.kPosterior?.(tier, "session")) ||
    (peak ? peakPrior(kPrior(tier, "session")) : kPrior(tier, "session"));
  const kW = calib?.kPosterior?.(tier, "weekly") || kPrior(tier, "weekly");
  const promo = input.promo === false ? null : promoAt(tier, now), promoMul = promo ? promo.mul : 1; // süreli kampanya (yoğun saat etkisi ise kS içinde)

  const [zOut, zThink, zIn, zHist, zTool, zK, uTool] = sampleGrid(samples);
  const histMax = Math.max(1, ((m.info?.ctx || 200_000) - contextBase) / tf); // geçmişin uzun kuyruğu bağlam penceresini aşamaz
  const S = { out: [], cost: [], sess: [], week: [], think: [] };
  const B = { input: 0, history: 0, tool: 0, output: 0, thinking: 0 }; // harcama dökümü (ortalama pay)
  for (let i = 0; i < samples; i++) {
    const visible = Math.exp(out.mu + out.sd * zOut[i]);
    const think = eff.m > 0 ? visible * eff.m * Math.exp(eff.sd * zThink[i] - eff.sd * eff.sd / 2) : 0;
    const newIn = (prompt.mid + att.mid) > 0 ? Math.exp(pIn.mu + pIn.sd * zIn[i]) : 0;
    const hist = hasHistory ? Math.min(histMax, Math.exp(pHist.mu + pHist.sd * zHist[i])) : 0;
    const cold = pCold >= 1 || (pCold > 0 && (i % 2 === 0));
    const histCost = hist * (cold ? 1 : CACHE_READ_WEIGHT);
    const toolIn = out.tool && uTool[i] < (out.tool.p ?? 1) ? Math.exp(Math.log(out.tool.median) + out.tool.sd * zTool[i]) : 0;
    const cost = w * (newIn + histCost + toolIn + OUTPUT_PRICE_RATIO * (visible + think));
    S.out.push(visible); S.think.push(think); S.cost.push(cost);
    B.input += newIn; B.history += histCost; B.tool += toolIn; B.output += OUTPUT_PRICE_RATIO * visible; B.thinking += OUTPUT_PRICE_RATIO * think;
    S.sess.push(cost * Math.exp(kS.mu + kS.sd * zK[i]) * promoMul);
    S.week.push(cost * Math.exp(kW.mu + kW.sd * zK[i]) * promoMul); // aynı z: iki pencere birlikte yanılır
  }
  const q = (arr) => { const s = [...arr].sort((a, b) => a - b); return { low: quantile(s, 0.1), mid: quantile(s, 0.5), high: quantile(s, 0.9), p80: quantile(s, 0.8) }; };

  const sess = q(S.sess), week = q(S.week);
  // Kişisel aralık ayarı (calibrate.js intervalScale): ölçümler aralığın gerçeği hedeften seyrek kapsadığını
  // gösterirse genişletir, gereğinden sık kapsadığını gösterirse daraltır (log uzayında, ortanca sabit).
  const ivs = calib?.intervalScale?.() || 1;
  if (ivs !== 1) for (const p of [sess, week]) scaleInterval(p, ivs);
  const bTotal = B.input + B.history + B.tool + B.output + B.thinking;
  const breakdown = Object.fromEntries(Object.entries(B).map(([k, v]) => [k, bTotal > 0 ? v / bTotal : 0]));
  const spreadRatio = sess.high / Math.max(1e-9, sess.low);
  const confidence = spreadRatio < 3 ? "high" : spreadRatio < 8 ? "medium" : "low";

  return {
    model: m.key, modelApprox: !!m.approx, weight: w, effort: effortKey, effortAssumed, tier, peak, promo: promo ? { id: promo.id, mul: promo.mul, to: promo.to } : null,
    cache, minutesSince,
    tokenFactor: tf, // gerçek token = tahmini token × tf
    output: q(S.out), thinking: q(S.think), cost: q(S.cost),
    pct: { session: sess, weekly: week },
    confidence, breakdown,
    context: {
      used: contextBase + tf * (prompt.high + att.high + histT.high + q(S.out).high),
      usedLow: contextBase + tf * (prompt.low + att.low + histT.low),
      window: m.info?.ctx || 200_000,
      system: contextBase
    }
  };
}

// Aralığı ortancanın çevresinde log uzayında m katı genişletir (m < 1 daraltır). Yerinde değiştirir.
export function scaleInterval(p, m) {
  const mid = p.mid;
  if (!(mid > 0) || !(m > 0)) return p;
  for (const k of ["low", "high", "p80"]) if (p[k] > 0) p[k] = mid * Math.pow(p[k] / mid, m);
  return p;
}

// Bir pencerenin kalan yüzdesine göre bu mesaj sığar mı?
export function fitCheck(fc, usage) {
  const res = [];
  for (const [win, key] of [["session", "fiveHour"], ["weekly", "sevenDay"]]) {
    const w = usage?.[key];
    if (!w) continue;
    const remaining = Math.max(0, 100 - w.pct);
    const p = fc.pct[win];
    let status = "ok";
    if (p.mid >= remaining) status = "no";
    else if (p.high >= remaining) status = "maybe";
    res.push({ window: win, remaining, status, resetsAt: w.resetsAt });
  }
  const worst = res.find((r) => r.status === "no") || res.find((r) => r.status === "maybe") || null;
  return { windows: res, worst };
}

// ---------- Model önerisi ----------
export function recommendModel(fc, rec, input) {
  const cur = resolveModel(input.model);
  if (!cur.info) return null;
  const curTier = TIER_ORDER.indexOf(cur.info.family);
  const recTier = TIER_ORDER.indexOf(rec.tier);
  const label = RECOMMEND_LABEL[rec.tier];
  const recInfo = MODELS[FAMILY_DEFAULT[rec.tier]];
  const promptAll = fc.context.usedLow;
  const wRec = modelWeight(recInfo, promptAll), wCur = modelWeight(cur.info, promptAll);
  if (recTier < curTier && wRec < wCur) {
    return { kind: "downgrade", label, saving: 1 - wRec / wCur, reasonKey: rec.reasonKey };
  }
  if (recTier > curTier) {
    return { kind: "upgrade", label, extra: wRec / wCur - 1, reasonKey: rec.reasonKey };
  }
  return { kind: "ok", label: cur.key };
}

// (Effort önerisi lib/effort.js'e taşındı: iş türü + alan + model + kullanıcı geri bildirimi.)

// ---------- Kalan limitle yapılabilecekler (adım 7) ----------
// Temsilci görevler: tipik bir mesajla (text: cevap uzunluğu bundan okunur), YENİ bir sohbette (geçmiş yok, sistem önbellekte).
export const CAPACITY_TASKS = [
  { key: "short_qa", cls: { type: "short_qa", complexity: 0.05, lengthHint: 1 }, prompt: 12, text: "How many grams are in a cup of flour?" },
  { key: "explain", cls: { type: "explain", complexity: 0.15, lengthHint: 1 }, prompt: 30, text: "Explain how a heat pump works and why it is more efficient than an electric heater." },
  { key: "code_fix", cls: { type: "code_fix", complexity: 0.3, lengthHint: 1 }, prompt: 600, code: 0.8, text: "This function throws a TypeError when the list is empty. Can you find the bug and fix it?" },
  { key: "writing", cls: { type: "writing", complexity: 0.2, lengthHint: 1 }, prompt: 60, text: "Write an email to my professor asking for a one week extension on the lab report, polite but short." },
  { key: "summarize", cls: { type: "summarize", complexity: 0.25, lengthHint: 1 }, prompt: 25, attachment: 15_000, text: "Summarize the attached document." },
  { key: "research", cls: { type: "research", complexity: 0.35, lengthHint: 1 }, prompt: 40, text: "Research the current state of solid state batteries, compare the main companies and cite sources." }
];

const logSd = (r) => Math.max(0, Math.log(Math.max(1e-12, r.high)) - Math.log(Math.max(1e-12, r.low))) / (2 * 1.2816);
// Aynı türden kaç mesaj sığar: n mesajın TOPLAMI %80 olasılıkla kalan limite sığmalı. Mesajdan mesaja dalgalanma toplamda
// birbirini götürür (Fenton-Wilkinson); limitin büyüklüğü (k) ve kişisel cevap uzunluğu belirsizliği götürmez, ortaktır.
export function messagesThatFit(remaining, pct, cost, sharedSd = 0) {
  const vT = logSd(pct) ** 2, vX = Math.min(vT, Math.max(0, logSd(cost) ** 2 - sharedSd ** 2)), vK = vT - vX;
  const mean = Math.max(1e-9, pct.mid) * Math.exp(vX / 2);
  const total = (n) => { const s2 = Math.log(1 + (Math.exp(vX) - 1) / n); return n * mean * Math.exp(-s2 / 2 + 0.8416 * Math.sqrt(vK + s2)); };
  if (!(remaining > 0) || total(1) > remaining) return 0;
  let lo = 1, hi = 2;
  while (hi < 1e6 && total(hi) <= remaining) { lo = hi; hi *= 2; }
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (total(m) <= remaining) lo = m; else hi = m; }
  return lo;
}

export function capacity(usage, base) {
  const rows = [];
  for (const t of CAPACITY_TASKS) {
    const promptTokens = { low: t.prompt * 0.8, mid: t.prompt, high: t.prompt * 1.25 };
    const fc = forecastMessage({
      ...base,
      cls: { confidence: "high", ...t.cls },
      promptTokens, len: { ...lengthFeatures(t.text, t.cls, { promptTokens }), code: t.code || 0 },
      attachmentTokens: t.attachment ? { low: t.attachment * 0.6, mid: t.attachment, high: t.attachment * 1.6 } : undefined,
      history: { messages: 0 }
    }, { samples: 400 });
    const shared = (base.calib?.outputAdjust?.(t.cls.type) || CLAUDE_OUTPUT_PRIOR).sd;
    let count = Infinity, binding = null;
    for (const [win, key] of [["session", "fiveHour"], ["weekly", "sevenDay"]]) {
      const w = usage?.[key];
      if (!w) continue;
      const c = messagesThatFit(100 - w.pct, fc.pct[win], fc.cost, shared);
      if (c < count) { count = c; binding = win; }
    }
    if (!Number.isFinite(count)) continue;
    rows.push({ key: t.key, count, binding, perTask: fc.pct.session });
  }
  return rows;
}
