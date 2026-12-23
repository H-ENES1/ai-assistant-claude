// SPDX-License-Identifier: AGPL-3.0-or-later
import fs from "fs";
import { classify } from "../../extension/lib/classify.js";
import { estimateTokens, textLanguage, segment } from "../../extension/lib/tokens.js";
import { outputPrior } from "../../extension/lib/forecast.js";
const zero = { outputAdjust: () => ({ mean: 0, sd: 0 }) };
const rows = [];
const turns = (h) => { // "USER: ...\n\nASSISTANT: ..."
  const p = h.split(/\n*(?=(?:USER|ASSISTANT): )/).filter(Boolean); return p.map((x) => ({ r: x.startsWith("ASSISTANT") ? "a" : "u", t: x.replace(/^(USER|ASSISTANT): /, "") })); };
const push = (src, id, q, out, hist) => {
  const pt = estimateTokens(q), o = estimateTokens(out).mid; if (!(o > 0)) return;
  const cls = classify(q, { attachments: [] }), pr = outputPrior(cls, { promptTokens: pt, attachmentTokens: { mid: 0 } }, zero);
  const prev = hist.filter((x) => x.r === "a").map((x) => estimateTokens(x.t).mid).filter((x) => x > 0);
  rows.push({ src, id, q, lang: textLanguage(q), pt: pt.mid, codeShare: pt.mid ? pt.lang.code / pt.mid : 0, o, type: cls.type, conf: cls.confidence, cx: cls.complexity, lh: cls.lengthHint, mu: pr.mu, sd: pr.sd, prev, nh: hist.length });
};
const wb = JSON.parse(fs.readFileSync((process.env.VERI || "veri") + "/wb/eval_results/v2.0625/score.v2/eval=claude-3-5-sonnet-20240620/claude-3-5-sonnet-20240620.json"));
for (const x of wb) push("wild", x.session_id, x.last_query, Array.isArray(x.model_output) ? x.model_output[0] : x.model_output, x.history ? turns(x.history) : []);
for (const [k, m] of [["ae35", "claude-3-5-sonnet-20240620"], ["aeop", "claude-3-opus-20240229"]]) for (const [i, x] of JSON.parse(fs.readFileSync(`${process.env.VERI || "veri"}/ae/results/${m}/model_outputs.json`)).entries()) push(k, k + i, x.instruction, x.output, []);
fs.writeFileSync("veri.json", JSON.stringify(rows));
const st = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return [m, Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length)]; };
for (const src of ["wild", "ae35", "aeop"]) { const R = rows.filter((x) => x.src === src), [m, s] = st(R.map((x) => Math.log(x.o) - x.mu)); 
  const cov = R.filter((x) => Math.abs(Math.log(x.o) - x.mu - 0.262) < 1.2816 * Math.hypot(x.sd, 0.35)).length / R.length, w = R.map((x) => Math.exp(2 * 1.2816 * Math.hypot(x.sd, 0.35))).sort((a, b) => a - b)[R.length >> 1];
  console.log(src, "n", R.length, "geçmişli", R.filter((x) => x.prev.length).length, "| sapma", m.toFixed(2), "artık sd", s.toFixed(2), "| kapsama", cov.toFixed(2), "genişlik", w.toFixed(1), "| ln(o) sd", st(R.map((x) => Math.log(x.o)))[1].toFixed(2)); }
const types = [...new Set(rows.map((x) => x.type))];
for (const t of types) { const R = rows.filter((x) => x.type === t && x.src !== "aeop"); if (R.length < 8) continue; const [m, s] = st(R.map((x) => Math.log(x.o) - x.mu)); console.log(t.padEnd(14), "n", String(R.length).padStart(4), "sapma", m.toFixed(2), "gerçek sd", s.toFixed(2), "| bizim sd", (R.reduce((a, x) => a + x.sd, 0) / R.length).toFixed(2), "med", R.map((x) => x.o).sort((a, b) => a - b)[R.length >> 1]); }
const H = rows.filter((x) => x.src === "wild" && x.prev.length); const c = (a, b) => { const [ma, sa] = st(a), [mb, sb] = st(b); return a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0) / a.length / sa / sb; };
console.log("önceki cevap uzunluğu ↔ artık korelasyon", c(H.map((x) => Math.log(x.prev.at(-1))), H.map((x) => Math.log(x.o) - x.mu)).toFixed(2), "ort", c(H.map((x) => x.prev.reduce((s, y) => s + Math.log(y), 0) / x.prev.length), H.map((x) => Math.log(x.o))).toFixed(2), H.length, "lang", JSON.stringify(rows.reduce((a, x) => (a[x.lang] = (a[x.lang] || 0) + 1, a), {})));
