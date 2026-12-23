// SPDX-License-Identifier: AGPL-3.0-or-later
// Eski ve yeni motoru AYNI yapay kullanıcı akışında yarıştırır; istemler ve cevap uzunlukları gerçek (WildBench/AlpacaEval/Claude 5.5),
// limit, düşünme payı ve zamanlama yapay. ESKI=<0.15 ya da sonrası bir extension klasörü>
// DUNYA=yeni: gerçek düşünme payları 0.17'nin varsaydığı gibi; DUNYA=eski: 0.16'nın varsaydığı gibi (yeni motor kendi varsayımıyla kayrılmasın)
// CAP: gerçek limitin önsele oranı · BASKA: başka cihazdan harcama olasılığı (mesaj başına)
import fs from "fs";
const load = async (d) => Object.fromEntries(await Promise.all(["forecast", "calibrate", "length", "classify", "tokens"].map(async (x) => [x, await import(`${d}/lib/${x}.js`)])));
const E = { eski: await load(process.env.ESKI), yeni: await load("../../extension") }, N = E.yeni;
const USERS = +(process.env.USERS || 60), M = 80, tier = "claude_pro", zero = { outputAdjust: () => ({ mean: 0, sd: 0 }) };
const capScale = +(process.env.CAP || 1), other = +(process.env.BASKA || 0), oldWorld = process.env.DUNYA === "eski";
let seed = 5; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), gs = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const pool = JSON.parse(fs.readFileSync("./veri.json")).filter((x) => x.src !== "aeop" && x.pt < 3000).map((x) => ({ q: x.q, o: x.o })).concat(JSON.parse(fs.readFileSync("./k55.json")).filter((x) => x.m === "sonnet" && !x.nc).flatMap((x) => [0, 0, 0, 0].map(() => ({ q: x.q, o: x.o }))));
for (const x of pool) { x.p = N.tokens.estimateTokens(x.q); for (const k in E) { const c = E[k].classify.classify(x.q, { attachments: [] }); x[k] = { c, f: E[k].length.lengthFeatures(x.q, c, { promptTokens: x.p }) }; } }
const B = [[1, 3], [4, 10], [11, 25], [26, 80]], acc = {}; const add = (k, b, kind, v) => ((acc[k] ||= {})[b] ||= {}, (acc[k][b][kind] ||= []).push(v));
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
// Gerçek düşünme: cevapların bir bölümünde hiç yok (düşük seviyede çoğunda), kalanında log-normal; ortalaması `m`
const realThink = (model, eff) => { const m = oldWorld ? { medium: 0.7, high: 1.6, max: 3 }[eff] : N.forecast.effortStats(model, eff).m, z = oldWorld ? 0 : { medium: 0.6, high: 0.3, max: 0.02 }[eff]; return rnd() < z ? 0 : (m / (1 - z)) * Math.exp(0.6 * gs() - 0.18); };
for (let u = 0; u < USERS; u++) {
  const k = 100 / (N.forecast.PLAN_CAPS.claude_pro.session * capScale * Math.exp(0.2 * gs())), shift = 0.25 * gs(), TF = 1.22 * Math.exp(0.04 * gs());
  const st = { eski: E.eski.calibrate.emptyState(), yeni: N.calibrate.emptyState() }; let cum = 0, win = Date.UTC(2027, 0, 11, 20), t = win, hist = 0, replies = [], last = null;
  for (let i = 1; i <= M; i++) {
    t += (2 + 14 * rnd()) * 60000; if (rnd() < 0.08) t += 3 * 3600e3; // mola
    const day = new Date(t).getUTCHours(); if (day > 4 && day < 19) t += (19 - day) * 3600e3; // yoğun saat dışı
    if (t - win > 5 * 3600e3) { win = t; cum = 0; }
    if (rnd() < other) cum += 4 * rnd();
    if (rnd() < 0.15) { hist = 0; replies = []; last = null; }
    const x = pool[Math.floor(rnd() * pool.length)], att = rnd() < 0.12 ? Math.round(Math.exp(8.8 + 0.8 * gs())) : 0;
    const history = { messages: replies.length * 2, tokens: { low: hist * 0.9, mid: hist, high: hist * 1.1 }, lastActivityAt: last, replies };
    const r0 = rnd(), eff = r0 < 0.65 ? "medium" : r0 < 0.95 ? "high" : "max", model = rnd() < 0.6 ? "Sonnet 5.6" : "Opus 5.6", info = N.forecast.resolveModel(model).info;
    const cold = replies.length > 0 && t - last >= 3600e3, out = Math.max(3, x.o * Math.exp(shift)), think = realThink(model, eff);
    const srch = x.yeni.c.type === "research" && x.yeni.f.search && rnd() < 0.85 ? 25000 * Math.exp(0.8 * gs()) : 0;
    const inTok = x.p.mid * Math.exp(0.1 * gs()) + att * Math.exp(0.15 * gs()), truth = k * info.weight * TF * (inTok + (cold ? hist : 0) + srch + 5 * out * (1 + think));
    const p0 = Math.floor(cum); cum = Math.min(100, cum + truth); const p1 = Math.floor(cum);
    const b = B.findIndex(([a, c]) => i >= a && i <= c), g = att > 0 || (cold && hist > 3000) || eff === "max" ? "büyük" : "küçük";
    for (const e in E) {
      const { forecast: F, calibrate: C, length: L } = E[e], c = x[e].c, len = L.lengthFeatures(x.q, c, { promptTokens: x.p, prev: replies }), at = { low: att * 0.8, mid: att, high: att * 1.25 };
      const fc = F.forecastMessage({ promptTokens: x.p, attachmentTokens: at, history, model, effort: eff, tier, cls: c, now: t, memoryOn: true, promo: false, len, calib: C.makeCalib(st[e]) }), p = fc.pct.session;
      add(e + "|" + g, b, "cov", truth >= p.low && truth <= p.high ? 1 : 0); add(e + "|" + g, b, "w", p.high / p.low); add(e + "|" + g, b, "e", Math.abs(Math.log(p.mid / truth))); add(e + "|" + g, b, "bias", Math.log(p.mid / truth));
      const mu = F.outputPrior(c, { promptTokens: x.p, attachmentTokens: { mid: att }, len }, zero), parts = { weight: fc.weight, newInput: x.p.mid + att, attachment: att, history: hist, cold, outTokens: out, effort: eff, toolMedian: srch, model: fc.model };
      st[e] = C.observe(st[e], { at: t, tier, window: "session", delta: p1 - p0, p0, p1, r: win + 5 * 3600e3, zero: win === t, cost: F.realizedCost(parts), sd: F.costNoise?.(parts), predicted: p, type: c.type, outTokens: out, outMuNoAdj: mu.mu, outSdNoAdj: mu.sd, model: fc.model }).state;
    }
    hist += x.p.mid + att + out; replies = [...replies, out].slice(-6); last = t;
  }
}
console.log(`dünya: ${oldWorld ? "0.16 düşünme payları" : "0.17 düşünme payları"} · limit çarpanı ${capScale} · başka cihaz ${other} · ${USERS} kullanıcı × ${M} mesaj (hedef kapsama %80)`);
for (const g of ["küçük", "büyük"]) for (const [i, [a, c]] of B.entries()) { const s = ["eski", "yeni"].map((k) => { const A = acc[k + "|" + g]?.[i]; return A ? `kapsama %${(100 * mean(A.cov)).toFixed(0)} genişlik ${med(A.w).toFixed(1)}× hata ${Math.exp(med(A.e)).toFixed(2)}× sapma ${Math.exp(mean(A.bias)).toFixed(2)}` : "-"; }); console.log(`${g} ${a}–${c}`.padEnd(14), "| eski:", s[0].padEnd(58), "| yeni:", s[1]); }
