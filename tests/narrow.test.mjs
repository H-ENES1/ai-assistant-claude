// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// 0.15.0 "dar aralık": uzunluk modeli, araç olasılığı, plan önselleri, zincirli ölçüm, kişisel oynaklık, sohbetten ölçüm.
import { lengthSpec, lengthFeatures, withReplies } from "../extension/lib/length.js";
import { outputPrior, forecastMessage, kPrior, PLAN_CAPS, realizedCost, capacity, messagesThatFit } from "../extension/lib/forecast.js";
import { emptyState, observe, makeCalib, migrateCalib } from "../extension/lib/calibrate.js";
import { summarizeConversation } from "../extension/lib/conversation.js";
import { classify } from "../extension/lib/classify.js";
import { estimateTokens } from "../extension/lib/tokens.js";
let n = 0, bad = 0;
const t = (name, ok, info = "") => { n++; if (!ok) { bad++; console.log("✗", name, info); } };
const near = (a, b, e) => Math.abs(a - b) <= e;
const prior = (q, prev = [], att = 0) => { const cls = classify(q, { attachments: [] }), pt = estimateTokens(q); return { cls, pt, o: outputPrior(cls, { promptTokens: pt, attachmentTokens: { mid: att }, len: lengthFeatures(q, cls, { promptTokens: pt, prev }) }) }; };
const med = (q, prev) => Math.exp(prior(q, prev).o.mu);

// 1) İstenen uzunluk
t("500 kelime (TR)", near(lengthSpec("Denizler hakkında 500 kelimelik bir deneme yaz"), 1400, 1), lengthSpec("Denizler hakkında 500 kelimelik bir deneme yaz"));
t("300 word (EN)", near(lengthSpec("Write a 300 word essay"), 465, 1)); t("aralık: 3-4 sentences", near(lengthSpec("Answer in 3-4 sentences"), 105, 1), lengthSpec("Answer in 3-4 sentences"));
t("üç cümle", near(lengthSpec("Bunu üç cümleyle anlat"), 102, 1), lengthSpec("Bunu üç cümleyle anlat")); t("1,000 words", near(lengthSpec("a 1,000 words article"), 1550, 1), lengthSpec("a 1,000 words article"));
t("istek yoksa null", lengthSpec("Gauss yasasını anlat") === null && lengthSpec("") === null && lengthSpec(null) === null);
t("uzun yapıştırılmış metnin ortasındaki sayı istek değildir", lengthSpec("Özetle: " + "deniz ".repeat(200) + " 700 kelime " + "dalga ".repeat(200)) === null);
t("uzun istek uzun cevap bekletir", med("Denizler hakkında 1500 kelimelik bir deneme yaz") > 1.5 * med("Denizler hakkında 100 kelimelik bir deneme yaz"));
t("yalnızca sonucu iste → daha kısa", med("Solve 3x+7=22, only the answer") < med("Solve 3x+7=22 step by step"));

// 2) Çeviri: cevap metnin uzunluğunu izler
t("kısa çeviri kısa cevap (gerçek Claude: 5–110 token)", med("Bu cümleyi İngilizceye çevir: yarın görüşürüz") < 75, med("Bu cümleyi İngilizceye çevir: yarın görüşürüz"));
{ const long = "Bu metni İngilizceye çevir: " + "Deniz bugün çok sakin ve hava açık. ".repeat(60), pt = estimateTokens(long).mid; t("uzun çeviri metin kadar", near(med(long) / pt, 1.05, 0.15), med(long) / pt); }

t("çeviri bir özelliğin adıysa çeviri sayılmaz", lengthFeatures("Çeviri sistemi olan bir web sitesi yap: üç dil olsun, giriş formu da olsun", { type: "code_write" }).echo === 0);
{ const doc = "Bu makaleyi özetle:\n" + "The experiment measured the current and the voltage of the diode. ".repeat(200); t("uzun metin özeti kısa kalır", med(doc) < 500, med(doc)); }

// 3) Araç payı olasılıkla
{ const a = prior("What are the best exercises for beginners?"), b = prior("2026'daki en iyi öğrenci laptoplarını araştır, fiyatlarıyla karşılaştır");
  t("arama gerektirmeyen soru: araç olasılığı küçük", !a.o.tool || a.o.tool.p <= 0.25, JSON.stringify(a.o.tool)); t("açık arama isteği: olasılık yüksek", b.cls.type !== "research" || b.o.tool.p > 0.8, JSON.stringify([b.cls.type, b.o.tool])); }

// 4) Sohbetin önceki cevapları
t("önceki cevaplar kısaysa tahmin kısalır, uzunsa uzar", med("devam et, sıradaki soru ne?", [60, 80, 50]) < med("devam et, sıradaki soru ne?") && med("devam et, sıradaki soru ne?", [2500, 3000]) > 1.25 * med("devam et, sıradaki soru ne?"));
t("önceki cevaplar aralığı daraltır", prior("Peki ya sonra?", [400, 500]).o.sd < prior("Peki ya sonra?").o.sd);
t("withReplies boş listede dokunmaz", (() => { const f = lengthFeatures("merhaba", {}); return withReplies(f, []) === f && withReplies(null, [1]) === null; })());
t("özellik vektörü metin taşımaz", Object.values(lengthFeatures("gizli metin 300 kelime", classify("gizli metin", { attachments: [] }))).every((v) => typeof v === "number" && Number.isFinite(v)));

// 5) Önsel: ölçülmüş limitler, planlar arası sıra
t("Pro haftalık önseli ölçülen aralıkta (100–180 milyon birim)", PLAN_CAPS.claude_pro.weekly >= 1e8 && PLAN_CAPS.claude_pro.weekly <= 1.8e8);
t("büyük plan, küçük yüzde", ["claude_free", "claude_pro", "claude_max_5x", "claude_max_20x"].map((p) => kPrior(p, "session").mu).every((m, i, a) => !i || m < a[i - 1]));
t("bilinmeyen plan daha belirsiz", kPrior("x", "session").sd > kPrior("claude_pro", "session").sd);

// 6) Zincir: aynı pencerede art arda ölçümler tek ölçüm sayılır → daha hızlı öğrenir
const K = 3 * Math.exp(kPrior("claude_pro", "session").mu), C = 0.4 / K; // mesaj başına gerçek %0,4
function run(chain, m = 25, jump = 0) {
  let st = emptyState(), cum = 10.3;
  for (let i = 0; i < m; i++) { const p0 = Math.floor(cum); cum += K * C; const p1 = Math.floor(cum); if (jump && i === 12) cum += jump; st = observe(st, { at: 1e12 + i * 3e5, tier: "claude_pro", window: "session", delta: p1 - p0, cost: C, predicted: { low: 0.1, mid: 0.4, high: 1.2 }, model: "opus 5.6", ...(chain ? { p0, p1, r: 1e12 + 18e6 } : {}) }).state; }
  return st;
}
const P = (st) => { const p = makeCalib(st).kPosterior("claude_pro", "session"); return { k: Math.exp(p.mu) / K, sd: p.sd }; };
{ const a = P(run(true)), b = P(run(false)); t("zincir gerçek limiti bulur (±%20)", near(a.k, 1, 0.2), JSON.stringify(a)); t("zincir, tek tek ölçümden daha kesin", a.sd < 0.75 * b.sd, JSON.stringify([a, b])); }
{ const st = run(true), ch = st.k.claude_pro.session.ch; t("zincir tek parça, katkısı toplamın içinde", ch.m === 25 && near(ch.a, st.k.claude_pro.session.a, 1e-6), JSON.stringify(ch)); }
{ const st = run(true, 25, 9); t("araya başka kullanım girerse zincir kopar, o kullanım mesaja yazılmaz", st.k.claude_pro.session.ch.m === 12 && near(P(st).k, 1, 0.25), JSON.stringify([st.k.claude_pro.session.ch.m, P(st)])); }
{ let st = run(true, 5); st = observe(st, { at: 1e12 + 9e6, tier: "claude_pro", window: "session", delta: 1, cost: C, p0: 11, p1: 12, r: 1e12 + 36e6, predicted: { low: 0, mid: 0.4, high: 1 } }).state; t("yeni pencere yeni zincir", st.k.claude_pro.session.ch.m === 1); }
t("k hiçbir zaman ±%12’den kesin sayılmaz", P(run(true, 200)).sd >= 0.12);
{ let st = emptyState(); for (let i = 0; i < 5; i++) st = observe(st, { at: 1e12 + i, tier: "claude_pro", window: "session", delta: 9, cost: 1.4e5, predicted: { low: 0.4, mid: 1, high: 1.8 } }).state;
  t("önsel çok yanlışsa ilk ölçümler aykırı sayılıp atılmaz ve önsel bırakılır", st.k.claude_pro.session.n === 5 && Math.exp(makeCalib(st).kPosterior("claude_pro", "session").mu) * 1.4e5 > 7, Math.exp(makeCalib(st).kPosterior("claude_pro", "session").mu) * 1.4e5); }

// 7) Kişisel oynaklık çabuk öğrenilir
{ const ob = { tier: "claude_pro", window: null, type: "explain", outMuNoAdj: Math.log(500), outSdNoAdj: 0.66 }; let a = emptyState(), b = emptyState();
  for (let i = 0; i < 12; i++) { a = observe(a, { ...ob, at: 1e12 + i, outTokens: 480 + 10 * (i % 5) }).state; b = observe(b, { ...ob, at: 1e12 + i, outTokens: i % 2 ? 40 : 5000 }).state; }
  t("12 düzenli cevap → aralık daralır; 12 oynak cevap → genişler", makeCalib(a).outputScale() < 0.65 && makeCalib(b).outputScale() > 1.3, [makeCalib(a).outputScale(), makeCalib(b).outputScale()]); }

// 8) Taşıma: eski geniş aralığa göre öğrenilmiş daraltma yeni dar aralığa uygulanmaz ama silinmez
{ const v1 = { version: 1, k: { claude_pro: { session: { a: 30, b: 9e7, n: 20, at: 5 } } }, out: { global: { w: 10, s: 4, at: 5 }, types: { explain: { w: 3, s: 1, at: 5 } } }, iv: { z: -0.6, n: 40, miss: 3, at: 5 }, ivOut: { z: -0.5, n: 40, miss: 2, at: 5 }, log: [{ at: 5, tier: "claude_pro", type: "explain", out: 900, accepted: true, delta: 1, pm: 1 }], stats: { n: 20, inRange: 18 } };
  const m = migrateCalib(v1), c = makeCalib(m.state); t("iv, ivOut ve eski sapma v1'de saklı, çarpanlar 1'den başlar", m.state.v1.iv.z === -0.6 && m.state.v1.ivOut.n === 40 && m.state.v1.out.global.s === 4 && c.intervalScale() === 1 && c.outputScale() === 1 && m.state.k.claude_pro.session.b === 9e7); }

// 9) Sohbetten ölçüm: araçların okuduğu ile Claude'un yazdığı ayrılır, dosya içeriği cevaba sayılır
{ const msg = (sender, content, i) => ({ uuid: "m" + i, sender, content, created_at: new Date(1e12 + i * 1e3).toISOString(), index: i });
  const s = summarizeConversation({ chat_messages: [msg("human", [{ type: "text", text: "ara" }], 0), msg("assistant", [{ type: "thinking", thinking: "gizli ".repeat(500) }, { type: "tool_use", input: { query: "deniz" } }, { type: "tool_result", content: [{ type: "text", text: "sonuç ".repeat(2000) }] }, { type: "text", text: "Kısa cevap." }], 1)] });
  t("araç sonucu ayrı, düşünme sayılmaz", s.lastTurn.tool > 3000 && s.lastTurn.out < 60 && s.replies.length === 1 && s.lastTurn.at === 1e12 + 1000, JSON.stringify([s.lastTurn, s.replies]));
  const f = summarizeConversation({ chat_messages: [msg("human", "yaz", 0), msg("assistant", [{ type: "tool_use", input: { file_text: "satır ".repeat(1500) } }, { type: "text", text: "Hazır." }], 1)] });
  t("dosya içeriği cevap uzunluğuna sayılır", f.lastTurn.out > 1500 && f.lastTurn.tool === 0, JSON.stringify(f.lastTurn));
  t("son mesaj kullanıcınınsa bitmiş cevap yok", summarizeConversation({ chat_messages: [msg("assistant", "a b c", 0), msg("human", "d", 1)] }).lastTurn === null); }

// 10) Genişlik: maliyetin çoğu bilinen girdiyse aralık dar olmalı
{ const q = "Bu deney verilerini analiz et, hataları bul ve bana kısa bir rapor yaz", p = prior(q), h = { messages: 40, tokens: { low: 81000, mid: 90000, high: 99000 }, lastActivityAt: Date.UTC(2027, 0, 20, 18) };
  const st = run(true, 40), fc = forecastMessage({ promptTokens: p.pt, history: h, model: "Sonnet 5.6", effort: "medium", tier: "claude_pro", cls: p.cls, now: Date.UTC(2027, 0, 20, 20), calib: makeCalib(st), len: lengthFeatures(q, p.cls) });
  t("uzun soğuk sohbet, 40 ölçüm sonra: aralık 2 kattan dar", fc.pct.session.high / fc.pct.session.low < 2, (fc.pct.session.high / fc.pct.session.low).toFixed(2)); }
// 11) Kısa cevaplı istekler: tek bilgi, tek hesap, tek küçük metin; aynı konunun uzun hâli etkilenmez
{ const F = (q) => { const c = classify(q, { attachments: [] }); return lengthFeatures(q, c); }, on = (q) => { const f = F(q); return f.s_fact ? "bilgi" : f.s_calc ? "hesap" : f.s_mini ? "küçük" : "-"; };
  for (const [q, w] of [["Türkiye'nin nüfusu kaç?", "bilgi"], ["Who wrote Pride and Prejudice?", "bilgi"], ["x^2 - 5x + 6 = 0 denklemini çöz", "hesap"], ["Solve for x: 3x + 10 = 5(x - 2)", "hesap"], ["Deniz hakkında bir şiir yaz", "küçük"], ["Tell me a joke about physicists", "küçük"],
    ["Kaç çeşit enerji santrali var, her birini ayrıntılı açıkla", "-"], ["Derive the quadratic formula and prove it", "-"], ["Schrödinger denklemini adım adım türet", "-"], ["Şiir üreten bir uygulama yaz", "-"], ["Write an essay about how old the universe is", "-"], ["Python ile integral hesaplayan bir fonksiyon yaz", "-"]]) t(`kısa cevap işareti: ${q}`, on(q) === w, on(q));
  const out = (q) => forecastMessage({ promptTokens: estimateTokens(q), model: "Opus 5.6", tier: "claude_pro", cls: classify(q, { attachments: [] }), len: F(q) }).output;
  const a = out("Who wrote Pride and Prejudice?"); t("tek bilgi sorusu: 140 de 400 token da aralıkta", a.low <= 145 && a.high >= 400, JSON.stringify(a)); }

// 12) Kalan limitle kaç mesaj sığar: söz verilen sayı en az %75 olasılıkla gerçekten sığar, ve gereksiz cimri değildir
{ const u = { fiveHour: { pct: 40 }, sevenDay: { pct: 10 } }, rows = Object.fromEntries(capacity(u, { model: "Opus 5.6", tier: "claude_pro", promo: false }).map((r) => [r.key, r.count]));
  t("kısa soru açıklamadan, açıklama araştırmadan çok sığar", rows.short_qa > rows.explain && rows.explain > rows.research && rows.explain > rows.summarize, JSON.stringify(rows));
  t("limit doluysa 0", messagesThatFit(0, { low: 1, mid: 2, high: 4 }, { low: 1, mid: 2, high: 4 }) === 0 && messagesThatFit(2, { low: 1, mid: 2, high: 4 }, { low: 1, mid: 2, high: 4 }) === 0);
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), g = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  for (const [vx, vk] of [[0.5, 0.15], [0.9, 0.45], [0.7, 0.3]]) { const z = 1.2816, sT = Math.hypot(vx, vk), n = messagesThatFit(60, { low: 2 * Math.exp(-z * sT), mid: 2, high: 2 * Math.exp(z * sT) }, { low: Math.exp(-z * vx), mid: 1, high: Math.exp(z * vx) });
    let ok = 0; for (let i = 0; i < 4000; i++) { const k = Math.exp(vk * g()); let s = 0; for (let j = 0; j < n; j++) s += 2 * k * Math.exp(vx * g()); ok += s <= 60; }
    t(`${n} mesajlık söz ≈ %80 tutar (dalga ${vx}, limit ${vk})`, ok / 4000 > 0.74 && ok / 4000 < 0.9, (ok / 40).toFixed(1)); } }
console.log(`dar aralık: ${n - bad} geçti, ${bad} kaldı`);
if (bad) process.exit(1);
