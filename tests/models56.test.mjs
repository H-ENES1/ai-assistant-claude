// Opus 5.6 / Sonnet 5.6, tatil 2026 kampanyası ve Ultra (yalnızca haftalık limit) testleri.
import { tokenFactor, MODELS, FAMILY_DEFAULT, RECOMMEND_LABEL, resolveModel, forecastMessage, effortMean, realizedCost, promoAt, PROMOS, PLAN_CAPS, defaultEffort, fitCheck, isPeak } from "../extension/lib/forecast.js";
import { contextWindowFor } from "../extension/lib/context.js";
import { effortSupport, recommendEffort, compareEffort } from "../extension/lib/effort.js";
import { advise, newerModel } from "../extension/lib/advisor.js";
import { classify } from "../extension/lib/classify.js";
import { detectDomain } from "../extension/lib/domain.js";
import { emptyState, observe, makeCalib, migrateCalib } from "../extension/lib/calibrate.js";
import { tierFromOrg } from "../extension/lib/usage.js";

let fail = 0, n = 0;
const t = (name, ok, extra = "") => { n++; if (!ok) fail++; console.log(`${ok ? "✓" : "✗"} ${name}${extra ? " → " + extra : ""}`); };
const near = (a, b, tol) => Math.abs(a / b - 1) <= tol;

// 1) Tanıma
for (const [label, key] of [["Opus 5.6", "opus 5.6"], ["Claude Sonnet 5.6", "sonnet 5.6"], ["claude-opus-5-6", "opus 5.6"], ["claude-sonnet-5-6-20261221", "sonnet 5.6"], ["Sonnet 5.6 Orta", "sonnet 5.6"]]) {
  const r = resolveModel(label); t(`"${label}" tanınır (yaklaşık değil)`, r.key === key && !r.approx, r.key);
}
t("eski modeller hâlâ tanınır", ["Opus 5.5", "Sonnet 5.5", "Opus 5", "Haiku 5.5", "Fable 5.2"].every((m) => resolveModel(m).info && !resolveModel(m).approx));
t("öneriler en yeni sürümü adlandırır", RECOMMEND_LABEL.opus === "Opus 5.6" && RECOMMEND_LABEL.sonnet === "Sonnet 5.6" && RECOMMEND_LABEL.haiku === "Haiku 5.5");
t("FAMILY_DEFAULT ile RECOMMEND_LABEL aynı modeli gösterir", Object.entries(FAMILY_DEFAULT).every(([f, k]) => MODELS[k]?.family === f && RECOMMEND_LABEL[f].toLowerCase() === k));
t("bağlam 1M", contextWindowFor("Opus 5.6").tokens === 1e6 && contextWindowFor("Sonnet 5.6").tokens === 1e6 && MODELS["opus 5.6"].ctx === 1e6);
t("token başına ağırlık 5.5 ile aynı ($4 / $2 girdi)", MODELS["opus 5.6"].weight === MODELS["opus 5.5"].weight && MODELS["sonnet 5.6"].weight === MODELS["sonnet 5.5"].weight);

// 2) Effort
t("varsayılan effort: ikisi de Orta (Sonnet 5.5 Yüksek kalır)", defaultEffort("Opus 5.6") === "medium" && defaultEffort("Sonnet 5.6") === "medium" && defaultEffort("Sonnet 5.5") === "high");
t("Çok yüksek ikisinde de önerilebilir", effortSupport("Opus 5.6").xhigh && effortSupport("Sonnet 5.6").xhigh);
for (const m of ["Opus 5.6", "Sonnet 5.6", "Sonnet 5.5", "Opus 5.5"]) {
  const r = ["low", "medium", "high", "xhigh", "max"].map((e) => effortMean(e, m));
  t(`${m}: düşünme oranı seviyeyle artar`, r.every((x, i) => !i || x > r[i - 1]), r.join(" < "));
}
// Ara seviyeler Artificial Analysis'in görev başına çıktı tokenı oranlarından: (1+m)/(1+Orta), ölçümün 1,6 katı içinde olmalı
const AA = { "Opus 5.6": { low: 30.9, medium: 34.4, high: 44.8, xhigh: 68.2, max: 199 }, "Sonnet 5.6": { low: 24.6, medium: 32.1, high: 56.7, xhigh: 100, max: 221 } };
for (const [m, a] of Object.entries(AA)) for (const e of ["low", "high", "xhigh", "max"]) {
  const got = (1 + effortMean(e, m)) / (1 + effortMean("medium", m)), bench = a[e] / a.medium;
  t(`${m} ${e}: düşünme payı ölçülen orana yakın`, Math.abs(Math.log(got / bench)) < Math.log(1.6), `${got.toFixed(2)} (ölçüm ${bench.toFixed(2)})`);
}
t("sözcükleyici: 5.x ve Opus 4.7+ aynı metni daha çok token sayar", tokenFactor(MODELS["opus 5.6"]) > 1.15 && tokenFactor(MODELS["opus 4.7"]) > 1.15 && tokenFactor(MODELS["sonnet 4.6"]) < 1 && tokenFactor(null) > 1);
const cls = classify("Şu Python fonksiyonundaki hatayı bul ve düzelt, testleri de yaz");
const NOW0 = Date.UTC(2026, 11, 19, 20); // cumartesi, kampanyadan önce
const base = { promptTokens: { low: 200, mid: 250, high: 300 }, history: { messages: 0 }, tier: "claude_pro", cls, now: NOW0 };
const f = (o, s = 2000) => forecastMessage({ ...base, ...o }, { samples: s });
t("effort okunamazsa Sonnet 5.6 Orta sayılır ve işaretlenir", f({ model: "Sonnet 5.6", effort: null }).effort === "medium" && f({ model: "Sonnet 5.6", effort: null }).effortAssumed);
{ const q = f({ model: "Opus 5.6", effort: "Orta" }).pct.session.mid / f({ model: "Opus 5.5", effort: "Orta" }).pct.session.mid; t("Orta'da 5.6 ile 5.5 neredeyse aynı tahmini verir", near(q, 1, 0.06), q.toFixed(3)); }
const vd = f({ model: "Sonnet 5.6", effort: null }).cost.mid / f({ model: "Sonnet 5.5", effort: null }).cost.mid;
t("varsayılan ayarda Sonnet 5.6, Sonnet 5.5'ten ucuz (Orta ↔ Yüksek)", vd > 0.4 && vd < 0.85, vd.toFixed(2) + " kat");
t("Maks. belirsizliği Orta'dan geniş", (() => { const a = f({ model: "Opus 5.6", effort: "Maks" }).pct.session, b = f({ model: "Opus 5.6", effort: "Orta" }).pct.session; return a.high / a.low > b.high / b.low; })());
t("gerçekleşen maliyet modelin kendi oranını kullanır", realizedCost({ weight: 4, newInput: 0, history: 0, cold: false, outTokens: 100, effort: "max", model: "opus 5.6" }) === 4 * 5 * 100 * (1 + effortMean("max", "opus 5.6")) && realizedCost({ weight: 4, newInput: 0, history: 0, cold: false, outTokens: 100, effort: "max", model: "opus 5.5" }) === 4 * 5 * 100 * (1 + effortMean("max", "opus 5.5")));
const recO = recommendEffort({ cls: classify("Bunu İngilizceye çevir: yarın görüşürüz"), dom: detectDomain("Bunu İngilizceye çevir: yarın görüşürüz"), model: "Sonnet 5.6" });
t("Sonnet 5.6'da çeviri için düşük effort önerilir", recO && recO.level === "low", recO?.level);
const cmp = compareEffort(recO, "max", { breakdown: { thinking: 0.8, output: 0.16 } });
t("Maks → Düşük tasarrufu 0–1 arasında", cmp?.kind === "lower" && cmp.saving > 0.5 && cmp.saving < 1, String(cmp?.saving?.toFixed(2)));

// 3) Yeni sürüm ipucu
t("Opus 5.5 → Opus 5.6, Sonnet 5 → Sonnet 5.6", newerModel("Opus 5.5")?.to === "Opus 5.6" && newerModel("Sonnet 5")?.to === "Sonnet 5.6");
t("güncel modelde, tanınmayan sürümde ve bilinmeyende ipucu yok", !newerModel("Opus 5.6") && !newerModel("Haiku 5.5") && !newerModel("Opus 9") && !newerModel("Mistral") && !newerModel(null));
t("ipucu hiçbir modelde daha pahalı sürüme götürmez", Object.keys(MODELS).every((k) => { const x = newerModel(k); return !x || MODELS[x.to.toLowerCase()].weight <= MODELS[k].weight; }));

// 4) Öneri: hafif model hatası 5.6 adlarıyla da yok
for (const [q, min] of [["Bunu İngilizceye çevir: yarın görüşürüz", "haiku"], ["Şu fonksiyondaki hatayı bul ve düzelt, testleri de yaz", "sonnet"], ["Ölçeklenebilir bir mikroservis mimarisi tasarla, sharding ve failover dahil, production seviyesinde kodla", "opus"]]) {
  const c = classify(q), d = detectDomain(q), fc = forecastMessage({ ...base, cls: c, model: "Opus 5.6", effort: "Orta" }, { samples: 400 });
  const a = advise({ cls: c, dom: d, fc, currentModel: "Opus 5.6", effort: fc.effort, prefs: null });
  t(`öneri: "${q.slice(0, 34)}…" → ${RECOMMEND_LABEL[min]}`, a?.suggested === RECOMMEND_LABEL[min], a?.suggested);
}

// 5) Kampanya penceresi (21 Aralık 11:00 PT – 3 Ocak 16:00 PT)
const P = PROMOS[0], pt = (ms) => new Date(ms).toLocaleString("en-US", { timeZone: "America/Los_Angeles" });
t("başlangıç ve bitiş Pasifik saatiyle doğru", pt(P.from) === "12/21/2026, 11:00:00 AM" && pt(P.to) === "1/3/2027, 4:00:00 PM", `${pt(P.from)} – ${pt(P.to)}`);
t("pencere: başlamadan 1 ms önce yok, başlangıçta var, bitişte yok", !promoAt("claude_pro", P.from - 1) && promoAt("claude_pro", P.from) && promoAt("claude_pro", P.to - 1) && !promoAt("claude_pro", P.to));
t("Ücretsiz planda ve bilinmeyen planda yok, ücretli planlarda var", !promoAt("claude_free", P.from) && !promoAt(null, P.from) && ["claude_pro", "claude_team", "claude_max_5x", "claude_max_20x"].every((x) => promoAt(x, P.from)));
const sat = Date.UTC(2026, 11, 26, 20); // kampanya içi cumartesi (yoğun saat yok)
const inP = f({ model: "Opus 5.6", effort: "Orta", now: sat }), outP = f({ model: "Opus 5.6", effort: "Orta" });
t("kampanyada iki pencere de tam yarısı", near(inP.pct.session.mid, outP.pct.session.mid / 2, 1e-9) && near(inP.pct.weekly.high, outP.pct.weekly.high / 2, 1e-9), `${outP.pct.session.mid.toFixed(3)} → ${inP.pct.session.mid.toFixed(3)}`);
t("maliyet ve bağlam değişmez (yalnızca limit payı)", inP.cost.mid === outP.cost.mid && inP.context.used === outP.context.used && inP.promo?.id === "holiday2026" && outP.promo === null);
t("ücretsiz planda kampanya günü tahmin değişmez", near(f({ tier: "claude_free", model: "Sonnet 5.6", now: sat }).pct.session.mid, f({ tier: "claude_free", model: "Sonnet 5.6" }).pct.session.mid, 1e-9));
t("promo: false olağan değeri verir (site)", near(f({ model: "Opus 5.6", effort: "Orta", now: sat, promo: false }).pct.session.mid, outP.pct.session.mid, 1e-9));
const u = { fiveHour: { pct: 100 - outP.pct.session.high * 0.75, resetsAt: sat + 1e6 }, sevenDay: { pct: 1, resetsAt: sat + 1e8 } };
t("sığma kontrolü kampanyayı hesaba katar", fitCheck(outP, u).worst !== null && fitCheck(inP, u).worst === null);

// 6) Kalibrasyon: kampanyada öğrenilen k, bittikten sonra da doğru
const TRUE_K = 1.7 * 100 / PLAN_CAPS.claude_pro.session, cost = 60_000;
function learn({ aware, from, count }) {
  let st = emptyState();
  for (let i = 0; i < count; i++) {
    const at = from + i * 3600e3, mul = promoAt("claude_pro", at)?.mul || 1;
    const delta = Math.round(TRUE_K * cost * mul * 100) / 100;
    st = observe(st, { at, tier: "claude_pro", window: "session", peak: isPeak(new Date(at)), delta, cost, peakMul: aware ? mul : 1, predicted: { low: 1, mid: 3, high: 8 }, type: "explain", outTokens: 300, outMuNoAdj: Math.log(300), outSdNoAdj: 0.8, model: "opus 5.6" }).state;
  }
  return st;
}
// ≤ 0.13.2 kovası: ağırlıksız toplamlar (0.15'te ölçümler ağırlıklı ve zincirli eklenir)
function legacy(st) {
  const k = {}; for (const e of st.log) { const b = (k[isPeak(new Date(e.at)) ? "session_peak" : "session"] ||= { a: 0, b: 0, n: 0, at: e.at }); b.a += e.delta; b.b += cost; b.n++; b.at = e.at; }
  return { ...st, k: { claude_pro: k } };
}
const kOf = (st) => Math.exp(makeCalib(st).kPosterior("claude_pro", "session").mu) / TRUE_K;
const aw = kOf(learn({ aware: true, from: P.from, count: 60 })), un = kOf(learn({ aware: false, from: P.from, count: 60 }));
t("kampanyayı bilen sürüm: k doğru (±%10)", near(aw, 1, 0.1), `${aw.toFixed(2)} × gerçek`);
t("bilmeyen sürüm yarısını öğrenirdi (3 Ocak'tan sonra 2 kat düşük tahmin)", un < 0.6, `${un.toFixed(2)} × gerçek`);
// Başlangıcı kapsayan dizi: önce normal, sonra kampanya
const mix = kOf(learn({ aware: true, from: P.from - 30 * 3600e3, count: 60 }));
t("kampanya başlangıcının iki yanından ölçümler tutarlı", near(mix, 1, 0.1), mix.toFixed(2));

// 7) Eski sürümün kampanyada topladığı ölçümlerin onarımı
const old = legacy(learn({ aware: false, from: P.from - 10 * 3600e3, count: 40 }));
for (const e of old.log) delete e.pm; // ≤ 0.13.2 günlük biçimi
old.k.claude_pro.weekly = { a: old.k.claude_pro.session.a / 10, b: old.k.claude_pro.session.b, n: 40, at: P.from };
const raw = (st, win) => st.v2.k.claude_pro[win].a / st.v2.k.claude_pro[win].b / TRUE_K; // onarılmış eski toplamlardan ham (önselsiz) k
const was = (st, win) => st.k.claude_pro[win].a / st.k.claude_pro[win].b / TRUE_K;
const v2 = { ...old, version: 2 }, snap = JSON.stringify(v2), m1 = migrateCalib(v2);
t("onarım: k gerçek değere döner (±%6)", m1.status === "migrated" && near(raw(m1.state, "session"), 1, 0.06) && near(raw(m1.state, "session_peak"), 1, 0.06), `${was(v2, "session").toFixed(2)} → ${raw(m1.state, "session").toFixed(2)}; yoğun saat ${was(v2, "session_peak").toFixed(2)} → ${raw(m1.state, "session_peak").toFixed(2)}`);
t("onarım haftalığı aynı oranda düzeltir", near(m1.state.v2.k.claude_pro.weekly.a / v2.k.claude_pro.weekly.a, (m1.state.v2.k.claude_pro.session.a + (m1.state.v2.k.claude_pro.session_peak?.a || 0)) / (v2.k.claude_pro.session.a + (v2.k.claude_pro.session_peak?.a || 0)), 1e-9));
t("onarım hiçbir ölçümü silmez, girdiyi değiştirmez", m1.state.log.length === v2.log.length && m1.state.stats.n === v2.stats.n && JSON.stringify(v2) === snap);
const m2 = migrateCalib(m1.state);
t("onarım bir kez yapılır", m2.status === "ok" && m2.state === m1.state);
const free = JSON.parse(snap); free.k = { claude_free: free.k.claude_pro }; for (const e of free.log) e.tier = "claude_free";
t("ücretsiz planın verisine dokunulmaz", JSON.stringify(migrateCalib(free).state.v2.k) === JSON.stringify(free.k));
const before = { ...legacy(learn({ aware: false, from: P.from - 60 * 3600e3, count: 40 })), version: 2 }; for (const e of before.log) delete e.pm;
t("kampanyadan önceki veriye dokunulmaz", JSON.stringify(migrateCalib(before).state.v2.k) === JSON.stringify(before.k));

// 8) Ultra
t("Ultra haftalık önseli Pro'nun 10 katı, Max ölçülen aralıkta (3,7–5 kat)", PLAN_CAPS.claude_max_20x.weekly === 10 * PLAN_CAPS.claude_pro.weekly && PLAN_CAPS.claude_max_5x.weekly / PLAN_CAPS.claude_pro.weekly > 3.6 && PLAN_CAPS.claude_max_5x.weekly / PLAN_CAPS.claude_pro.weekly <= 5);
t("plan okuma: Max, Ultra, Pro, Ücretsiz", tierFromOrg({ capabilities: ["claude_max"], rate_limit_tier: "default_claude_max_5x" }) === "claude_max_5x" && tierFromOrg({ capabilities: ["claude_max"], rate_limit_tier: "default_claude_max_20x" }) === "claude_max_20x" && tierFromOrg({ capabilities: ["chat", "claude_ultra"] }) === "claude_max_20x" && tierFromOrg({ capabilities: ["claude_pro"] }) === "claude_pro" && tierFromOrg({ capabilities: ["chat"] }) === "claude_free");
t("5 saatlik pencere yoksa sığma yalnızca haftalığa bakar", fitCheck(outP, { sevenDay: { pct: 99.99999 } }).windows.length === 1);

console.log(`\n${n - fail}/${n} geçti`);
process.exit(fail ? 1 : 0);
