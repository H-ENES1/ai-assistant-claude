// SPDX-License-Identifier: AGPL-3.0-or-later
import fs from "fs";
import { lengthFeatures } from "../../extension/lib/length.js";
import { estimateTokens, textLanguage } from "../../extension/lib/tokens.js";
import { classify } from "../../extension/lib/classify.js";
import { outputPrior } from "../../extension/lib/forecast.js";
const D = "../quality/", P = JSON.parse(fs.readFileSync(D + "prompts.json")), by = Object.fromEntries((Array.isArray(P) ? P : Object.values(P)).map((x) => [x.id, x])), out = [];
for (const m of ["haiku", "sonnet", "opus"]) { const A = JSON.parse(fs.readFileSync(D + `answers/${m}.json`)); const E = Array.isArray(A) ? A : Object.entries(A).map(([id, v]) => ({ id, text: typeof v === "string" ? v : v.text || v.answer })); if (m === "haiku") console.log(JSON.stringify(E[0]).slice(0, 200));
  for (const a of E) { const p = by[a.id]; if (!p) continue; const t = a.text || a.answer || ""; const o = estimateTokens(t).mid; if (!o) continue; const cls = classify(p.prompt, { attachments: [] }); out.push({ m, id: a.id, nc: !!p.noContext, lang: textLanguage(p.prompt), o, words: t.split(/\s+/).length, f: lengthFeatures(p.prompt, cls), type: cls.type, mu: outputPrior(cls, { promptTokens: estimateTokens(p.prompt), attachmentTokens: { mid: 0 } }, { outputAdjust: () => ({ mean: 0.262, sd: 0 }) }).mu, q: p.prompt }); } }
fs.writeFileSync("k55.json", JSON.stringify(out));
