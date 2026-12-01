// Uyarlamalı aralık (calibrate.js IV, forecast.js scaleInterval): birim testleri
import { observe, emptyState, makeCalib, migrateCalib, validObservation, IV } from "../extension/lib/calibrate.js";
import { scaleInterval, forecastMessage } from "../extension/lib/forecast.js";
let ok = 0, bad = 0;
const check = (name, cond, info = "") => { if (cond) ok++; else { bad++; console.log("✗", name, info); } };
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

// scaleInterval: ortanca sabit, log uzayında ölçek
const p = { low: 1, mid: 4, high: 16, p80: 10 };
scaleInterval(p, 0.5);
check("daraltma: alt", near(p.low, 2)); check("daraltma: üst", near(p.high, 8)); check("ortanca sabit", p.mid === 4);
const p2 = scaleInterval({ low: 2, mid: 4, high: 8, p80: 6 }, 2);
check("genişletme", near(p2.low, 1) && near(p2.high, 16));
check("sıfır ortanca dokunulmaz", scaleInterval({ low: 0, mid: 0, high: 0 }, 2).high === 0);

// Eski durum: alan yoksa çarpan 1
const st0 = emptyState();
check("boş durumda aralık çarpanı 1", makeCalib(st0).intervalScale() === 1);
check("boş durumda oynaklık çarpanı 1", makeCalib(st0).outputScale() === 1);

// Oturum aralığı: hep kaçıran ölçümler → MIN_N'den sonra genişler; küçük mesajlar sayılmaz
const base = { tier: "claude_pro", window: "session", cost: 1000, type: "explain" };
let st = emptyState();
for (let i = 0; i < 40; i++) st = observe(st, { ...base, at: 1e12 + i, delta: 0, predicted: { low: 0.1, mid: 0.3, high: 0.6 } }).state;
check("küçük mesajlar aralık ölçümü sayılmaz", !st.iv, JSON.stringify(st.iv));
st = emptyState();
for (let i = 0; i < IV.MIN_N - 1; i++) st = observe(st, { ...base, at: 1e12 + i, delta: 10, predicted: { low: 2, mid: 3, high: 4 } }).state;
check("MIN_N'den önce çarpan 1", makeCalib(st).intervalScale() === 1, JSON.stringify(st.iv));
st = observe(st, { ...base, at: 2e12, delta: 10, predicted: { low: 2, mid: 3, high: 4 } }).state;
check("hep kaçırınca genişler", makeCalib(st).intervalScale() > 1.5, makeCalib(st).intervalScale());
for (let i = 0; i < 500; i++) st = observe(st, { ...base, at: 3e12 + i, delta: 3, predicted: { low: 2, mid: 3, high: 4 } }).state;
check("hep tutunca daralır, alt sınırda durur", near(makeCalib(st).intervalScale(), 0.5, 1e-6), makeCalib(st).intervalScale());

// Cevap uzunluğu oynaklığı: her mesaj ölçümdür
const ob = { tier: "claude_pro", window: null, type: "explain", outMuNoAdj: Math.log(300), outSdNoAdj: 0.8 };
let so = emptyState();
for (let i = 0; i < 60; i++) so = observe(so, { ...ob, at: 1e12 + i, outTokens: i % 2 ? 20 : 6000 }).state;
check("oynak cevaplar → oynaklık çarpanı > 1", makeCalib(so).outputScale() > 1.3, makeCalib(so).outputScale());
let sq = emptyState();
for (let i = 0; i < 120; i++) sq = observe(sq, { ...ob, at: 1e12 + i, outTokens: 390 }).state;
check("hep aynı uzunluk → oynaklık çarpanı < 1", makeCalib(sq).outputScale() < 0.8, makeCalib(sq).outputScale());
check("outSd yoksa oynaklık ölçülmez", !observe(emptyState(), { ...ob, outSdNoAdj: undefined, outTokens: 300, at: 1 }).state.ivOut);

// Doğrulama ve taşıma
check("outSdNoAdj sayı olmalı", validObservation({ ...ob, outSdNoAdj: "x" }) === false && validObservation({ ...ob, outSdNoAdj: 0.5 }) === true);
const m = migrateCalib(JSON.parse(JSON.stringify(so)));
check("taşıma ivOut'u korur", m.state.ivOut && m.state.ivOut.n === so.ivOut.n, m.status);
const broken = makeCalib({ ...emptyState(), iv: { z: "x", n: 99 }, ivOut: null });
check("bozuk alan çarpanı bozmaz", broken.intervalScale() === 1 && broken.outputScale() === 1);

// Tahmin motoru çarpanı uygular
const input = { promptTokens: { low: 80, mid: 100, high: 125 }, attachmentTokens: { low: 0, mid: 0, high: 0 }, history: { messages: 0 },
  model: "Sonnet 5.5", effort: "Orta", tier: "claude_pro", cls: { type: "explain", complexity: 0.2, lengthHint: 1, confidence: "medium", signals: [] }, now: Date.UTC(2026, 9, 21, 20) };
const a = forecastMessage({ ...input, calib: makeCalib(emptyState()) }, { samples: 2000 });
const b = forecastMessage({ ...input, calib: makeCalib(sq) }, { samples: 2000 });
check("düzenli kullanıcıda aralık daralır", b.pct.session.high / b.pct.session.low < 0.8 * (a.pct.session.high / a.pct.session.low));
check("ortanca aşağı yukarı aynı", Math.abs(Math.log(b.pct.session.mid / a.pct.session.mid)) < 0.35, [a.pct.session.mid, b.pct.session.mid]);

console.log(`aralık: ${ok} geçti, ${bad} kaldı`);
if (bad) process.exit(1);
