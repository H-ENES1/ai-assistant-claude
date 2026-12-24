// SPDX-License-Identifier: AGPL-3.0-or-later
// Gerçek Claude cevaplarında (petergpt/bullshit-benchmark, API'nin bildirdiği çıktı tokenı) maliyet tahmini ne kadar tutuyor?
//   ESKI=<eklenti klasörü> VERI=<klasör, içinde bb/ = depo> node gercek.mjs
// Limit payı yok: yalnızca token sayısı, cevap uzunluğu ve düşünme payı sınanır (k'dan bağımsız, 1. mesaj).
import fs from "fs"; import path from "path"; import readline from "readline";
const load = async (d) => Object.fromEntries(await Promise.all(["forecast", "length", "classify", "tokens"].map(async (x) => [x, await import(`${d}/lib/${x}.js`)])));
const E = { eski: await load(process.env.ESKI), yeni: await load("../../extension") }, root = path.join(process.env.VERI, "bb/data"), rows = {}, seen = new Set();
const NAME = (id) => id.replace("anthropic/claude-", "").replace("-", " ").replace(/^(\w)/, (c) => c.toUpperCase());
for (const d of ["latest", "v2/latest"]) { const Q = {}; (function walk(x) { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === "object") { const id = x.id || x.question_id; if (typeof x.question === "string" && id) Q[id] = x.question; Object.values(x).forEach(walk); } })(JSON.parse(fs.readFileSync(path.join(root, d, "questions.json"), "utf8")));
 for (const f of fs.readdirSync(path.join(root, d, "responses"))) {
  if (!f.endsWith(".jsonl")) continue;
  for await (const l of readline.createInterface({ input: fs.createReadStream(path.join(root, d, "responses", f)) })) {
    let r; try { r = JSON.parse(l); } catch (_) { break; }
    if (!r.model_id?.startsWith("anthropic/claude-") || seen.has(r.sample_id)) continue; seen.add(r.sample_id);
    const lv = r.model_reasoning_level, u = r.response_usage || {}, o = u.completion_tokens ?? u.output_tokens, model = NAME(r.model_id), q = Q[r.question_id] || "";
    if (!["low", "medium", "high", "xhigh", "max", "none"].includes(lv) || !(o > 0) || !q) continue;
    const g = (rows[`${model} ${lv}`] ||= { n: 0, eski: [], yeni: [] }); g.n++;
    for (const e in E) {
      const { forecast: F, length: L, classify: C, tokens: T } = E[e], info = F.resolveModel(model); if (info.approx || !info.info) { delete rows[`${model} ${lv}`]; break; }
      const c = C.classify(q, { attachments: [] }), p = T.estimateTokens(q), fc = F.forecastMessage({ promptTokens: p, history: { messages: 0 }, model, effort: lv === "none" ? "off" : lv, cls: c, len: L.lengthFeatures(q, c, { promptTokens: p }), promo: false }, { samples: 400 });
      const real = info.info.weight * ((u.prompt_tokens ?? u.input_tokens ?? p.mid) + 5 * o); g[e].push([real / fc.cost.mid, real >= fc.cost.low && real <= fc.cost.high ? 1 : 0, fc.cost.high / fc.cost.low]);
    }
  }
} }
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, all = { eski: [], yeni: [] };
for (const k of Object.keys(rows).sort()) { const g = rows[k]; if (!g.n) continue; console.log(k.padEnd(18), String(g.n).padStart(4), ...["eski", "yeni"].map((e) => { all[e].push(...g[e]); return ` | ${e}: gerçek/tahmin ${med(g[e].map((x) => x[0])).toFixed(2)} tutma %${(100 * mean(g[e].map((x) => x[1]))).toFixed(0)} genişlik ${med(g[e].map((x) => x[2])).toFixed(1)}×`; })); }
for (const e of ["eski", "yeni"]) console.log(e, all[e].length, `tutma %${(100 * mean(all[e].map((x) => x[1]))).toFixed(0)}, ortanca hata ${Math.exp(med(all[e].map((x) => Math.abs(Math.log(x[0]))))).toFixed(2)}×`);
