// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Uyarlamalı aralık deneyi (calibrate.js IV): gerçek kullanıcı motorun varsayımlarından saparsa %80 aralık
// hâlâ ≈ %80 kapsıyor mu, ve gereksiz geniş mi? learning-proof.mjs ile aynı yapay kullanıcı düzeni; dört senaryo:
//   normal  — motorun varsayımlarına uyan kullanıcı (cevap uzunluğu gürültüsü 0,7, gizli maliyet gürültüsü 0,3)
//   gurultu — daha oynak kullanıcı (1,2 / 0,5): sabit aralık dar kalır
//   duzenli — çok düzenli kullanıcı (0,3 / 0,1): sabit aralık gereksiz geniş kalır
//   kayma   — 61. mesajdan sonra plan limiti yarıya iner (Anthropic limiti değiştirdi)
// Kıyas: aynı akış, aralık ayarı kapalı (intervalScale = 1). Ölçüt: son 60 mesajda gerçeği kapsama (sıkı, yuvarlamasız)
// ve aralık genişliği (üst ÷ alt, ortanca). Kullanıcılar yapaydır; gerçek kullanıcıda doğrulanmadı.
import { observe, emptyState, makeCalib } from "../extension/lib/calibrate.js";
import { forecastMessage, kPrior, realizedCost, outputPrior } from "../extension/lib/forecast.js";

const USERS = Number(process.env.USERS || 120), N = 120, tier = "claude_pro";
const TYPES = ["short_qa", "explain", "code_write", "code_fix", "writing", "translate", "summarize", "math", "research"];
const zero = { outputAdjust: () => ({ mean: 0, sd: 0 }) };
const prior = kPrior(tier, "session");
const SC = { normal: { o: 0.7, c: 0.3 }, gurultu: { o: 1.2, c: 0.5 }, duzenli: { o: 0.3, c: 0.1 }, kayma: { o: 0.7, c: 0.3, shift: 0.5 } };
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

const rows = [];
for (const [name, sc] of Object.entries(SC)) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const R = { on: { cov: 0, n: 0, w: [], early: 0, en: 0 }, off: { cov: 0, n: 0, w: [], early: 0, en: 0 }, info: 0, all: 0, scale: [] };
  for (let u = 0; u < USERS; u++) {
    const k0 = Math.exp(prior.mu + 0.8 * gauss());
    const gShift = 0.35 * gauss();
    const tShift = Object.fromEntries(TYPES.map((t) => [t, 0.35 * gauss()]));
    const favs = TYPES.map(() => rnd() ** 2);
    const st = { on: emptyState(), off: emptyState() };
    let cum = 20 + 40 * rnd();
    for (let i = 1; i <= N; i++) {
      const trueK = sc.shift && i > 60 ? k0 / sc.shift : k0; // limit yarıya inince her birim iki kat yüzde
      let r = rnd() * favs.reduce((a, b) => a + b, 0), ti = 0;
      while (ti < TYPES.length - 1 && r > favs[ti]) { r -= favs[ti]; ti++; }
      const type = TYPES[ti];
      const prompt = Math.max(8, Math.round(Math.exp(4.2 + 0.9 * gauss())));
      const cls = { type, complexity: Math.min(1, rnd() * 0.5), lengthHint: 1, confidence: "medium", signals: [] };
      const input = { promptTokens: { low: prompt * 0.8, mid: prompt, high: prompt * 1.25 }, attachmentTokens: { low: 0, mid: 0, high: 0 }, history: { messages: 0 },
        model: "Sonnet 5.6", effort: "Orta", tier, cls, memoryOn: true, now: Date.UTC(2026, 9, 21, 20) };
      const cOn = makeCalib(st.on), cOff = { ...makeCalib(st.off), intervalScale: () => 1, outputScale: () => 1 };
      const fc = { on: forecastMessage({ ...input, calib: cOn }, { samples: 400 }), off: forecastMessage({ ...input, calib: cOff }, { samples: 400 }) };
      const base = outputPrior(cls, { promptTokens: input.promptTokens, attachmentTokens: input.attachmentTokens }, zero);
      const z1 = gauss(), z2 = gauss();
      const out = Math.exp(base.mu + gShift + tShift[type] + sc.o * z1);
      const cost = realizedCost({ weight: fc.on.weight, newInput: prompt, history: 0, cold: false, outTokens: out, effort: fc.on.effort });
      const truePct = trueK * cost * Math.exp(sc.c * z2);
      const before = Math.floor(cum); cum += truePct; if (cum > 100) cum -= 80;
      const delta = Math.floor(cum) - before;
      for (const key of ["on", "off"]) {
        const p = fc[key].pct.session, A = R[key];
        const inR = truePct >= p.low && truePct <= p.high ? 1 : 0;
        if (i > 60) { A.cov += inR; A.n++; A.w.push(p.high / Math.max(1e-9, p.low)); }
        else if (i > 20) { A.early += inR; A.en++; }
        if (delta >= 0) st[key] = observe(st[key], { at: Date.UTC(2026, 9, 21) + i * 6e5, tier, window: "session", delta, p0: before, p1: before + delta, r: 1, sd: Math.max(0.1, sc.c), cost, predicted: p, type, outTokens: out, outMuNoAdj: base.mu, outSdNoAdj: base.sd }).state;
      }
      R.all++; if (fc.on.pct.session.high >= 2 || delta >= 2) R.info++;
    }
    R.scale.push(makeCalib(st.on).intervalScale()); (R.oscale ||= []).push(makeCalib(st.on).outputScale());
  }
  rows.push({ name, covOn: R.on.cov / R.on.n, covOff: R.off.cov / R.off.n, wOn: med(R.on.w), wOff: med(R.off.w),
    earlyOn: R.on.early / R.on.en, earlyOff: R.off.early / R.off.en, info: R.info / R.all, scale: med(R.scale), oscale: med(R.oscale) });
}
console.log(`Yapay kullanıcı: ${USERS} × ${N} mesaj, Pro, Sonnet 5.6. Kapsama hedefi %80 (sıkı, yuvarlamasız). Genişlik = üst ÷ alt (ortanca).`);
console.log("senaryo  | kapsama 21–60: kapalı → açık | kapsama 61–120: kapalı → açık | genişlik 61–120: kapalı → açık | aralık çarpanı | cevap oynaklığı çarpanı | karar verilebilen ölçüm");
for (const r of rows) console.log(`${r.name.padEnd(9)}| %${(100 * r.earlyOff).toFixed(0)} → %${(100 * r.earlyOn).toFixed(0)}`.padEnd(42) + `| %${(100 * r.covOff).toFixed(0)} → %${(100 * r.covOn).toFixed(0)}`.padEnd(32) + `| ${r.wOff.toFixed(1)}× → ${r.wOn.toFixed(1)}×`.padEnd(33) + `| ${r.scale.toFixed(2)}`.padEnd(17) + `| ${r.oscale.toFixed(2)}`.padEnd(26) + `| %${(100 * r.info).toFixed(0)}`);
if (process.env.JSON) console.log(JSON.stringify(rows));
