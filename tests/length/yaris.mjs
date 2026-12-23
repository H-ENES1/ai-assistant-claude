// SPDX-License-Identifier: AGPL-3.0-or-later
// Eski ve yeni motoru AYNI yapay kullanıcı akışında yarıştırır; istemler ve cevap uzunlukları gerçek (WildBench/AlpacaEval/Claude 5.5)
import fs from "fs";
const [O, OC, N, NC, L, C, TK] = await Promise.all([`${process.env.ESKI}/lib/forecast.js`, `${process.env.ESKI}/lib/calibrate.js`, "../../extension/lib/forecast.js", "../../extension/lib/calibrate.js", "../../extension/lib/length.js", "../../extension/lib/classify.js", "../../extension/lib/tokens.js"].map((x) => import(x)));
const USERS = +(process.env.USERS || 60), M = 80, tier = "claude_pro", zero = { outputAdjust: () => ({ mean: 0, sd: 0 }) };
const capScale = +(process.env.CAP || 1); // gerçek limit = yeni önsel × capScale (× kişisel 0,2 sapma)
let seed = 5; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), gs = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const pool = JSON.parse(fs.readFileSync("./veri.json")).filter((x) => x.src !== "aeop" && x.pt < 3000).map((x) => ({ q: x.q, o: x.o })).concat(JSON.parse(fs.readFileSync("./k55.json")).filter((x) => x.m === "sonnet" && !x.nc).flatMap((x) => [0, 0, 0, 0].map(() => ({ q: x.q, o: x.o }))));
for (const x of pool) { x.c = C.classify(x.q, { attachments: [] }); x.p = TK.estimateTokens(x.q); x.f = L.lengthFeatures(x.q, x.c, { promptTokens: x.p }); }
const B = [[1, 3], [4, 10], [11, 25], [26, 80]], acc = {}; const add = (k, b, kind, v) => ((acc[k] ||= {})[b] ||= {}, (acc[k][b][kind] ||= []).push(v));
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
for (let u = 0; u < USERS; u++) {
  const k = 100 / (N.PLAN_CAPS.claude_pro.session * capScale * Math.exp(0.2 * gs())), shift = 0.25 * gs();
  let so = OC.emptyState(), sn = NC.emptyState(), cum = 0, win = Date.UTC(2027, 0, 11, 20), t = win, hist = 0, replies = [], last = null;
  for (let i = 1; i <= M; i++) {
    t += (2 + 14 * rnd()) * 60000; if (rnd() < 0.08) t += 3 * 3600e3; // mola
    const day = new Date(t).getUTCHours(); if (day > 4 && day < 19) t += (19 - day) * 3600e3; // yoğun saat dışı
    if (t - win > 5 * 3600e3) { win = t; cum = 0; }
    if (rnd() < 0.15) { hist = 0; replies = []; last = null; }
    const x = pool[Math.floor(rnd() * pool.length)], att = rnd() < 0.12 ? Math.round(Math.exp(8.8 + 0.8 * gs())) : 0;
    const history = { messages: replies.length * 2, tokens: { low: hist * 0.9, mid: hist, high: hist * 1.1 }, lastActivityAt: last, replies };
    const eff = rnd() < 0.7 ? "medium" : "high", model = rnd() < 0.6 ? "Sonnet 5.6" : "Opus 5.6";
    const inp = { promptTokens: x.p, attachmentTokens: { low: att * 0.8, mid: att, high: att * 1.25 }, history, model, effort: eff, tier, cls: x.c, now: t, memoryOn: true, promo: false };
    const fo = O.forecastMessage({ ...inp, calib: OC.makeCalib(so) }), fn = N.forecastMessage({ ...inp, len: L.lengthFeatures(x.q, x.c, { promptTokens: x.p, prev: replies }), calib: NC.makeCalib(sn) });
    const out = Math.max(3, x.o * Math.exp(shift)), cold = fn.cache === "cold", think = N.effortStats(model, eff).m * Math.exp(0.6 * gs() - 0.18);
    const srch = x.c.type === "research" && x.f.search && rnd() < 0.85 ? 25000 * Math.exp(0.8 * gs()) : 0, w = fn.weight;
    const inTok = x.p.mid * Math.exp(0.1 * gs()) + att * Math.exp(0.15 * gs()), unit = w * (inTok + (cold ? hist : 0) + srch + 5 * out * (1 + think)), truth = k * unit;
    const a0 = Math.floor(cum); cum += truth; const p1 = Math.floor(cum);
    const b = B.findIndex(([a, c]) => i >= a && i <= c), big = att > 0 || (fn.cache === "cold" && hist > 3000) ? "büyük" : "küçük";
    for (const [key, p] of [["eski", fo.pct.session], ["yeni", fn.pct.session]]) for (const g of ["hepsi", big]) { add(key + "|" + g, b, "cov", truth >= p.low && truth <= p.high ? 1 : 0); add(key + "|" + g, b, "w", p.high / p.low); add(key + "|" + g, b, "e", Math.abs(Math.log(p.mid / truth))); add(key + "|" + g, b, "bias", Math.log(p.mid / truth)); }
    const mk = (F, fc, tool, mu) => ({ at: t, tier, window: "session", delta: p1 - a0, cost: F.realizedCost({ weight: w, newInput: x.p.mid + att, history: hist, cold, outTokens: out, effort: eff, toolMedian: tool, model: fc.model }), predicted: fc.pct.session, type: x.c.type, outTokens: out, outMuNoAdj: mu.mu, outSdNoAdj: mu.sd, model: fc.model });
    const mo = O.outputPrior(x.c, { promptTokens: x.p, attachmentTokens: { mid: att } }, zero), mn = N.outputPrior(x.c, { promptTokens: x.p, attachmentTokens: { mid: att }, len: L.lengthFeatures(x.q, x.c, { promptTokens: x.p, prev: replies }) }, zero);
    so = OC.observe(so, mk(O, fo, mo.tool ? mo.tool.median : 0, mo)).state;
    sn = NC.observe(sn, { ...mk(N, fn, srch, mn), p0: a0, p1, r: win + 5 * 3600e3 }).state;
    hist += x.p.mid + att + out; replies = [...replies, out].slice(-6); last = t;
  }
}
console.log(`limit çarpanı ${capScale}, ${USERS} kullanıcı × ${M} mesaj (hedef kapsama %80)`);
for (const g of ["küçük", "büyük"]) for (const [i, [a, c]] of B.entries()) { const s = ["eski", "yeni"].map((k) => { const A = acc[k + "|" + g]?.[i]; return A ? `kapsama %${(100 * mean(A.cov)).toFixed(0)} genişlik ${med(A.w).toFixed(1)}× hata ${Math.exp(med(A.e)).toFixed(2)}× sapma ${Math.exp(mean(A.bias)).toFixed(2)}` : "-"; }); console.log(`${g} ${a}–${c}`.padEnd(14), "| eski:", s[0].padEnd(58), "| yeni:", s[1]); }
