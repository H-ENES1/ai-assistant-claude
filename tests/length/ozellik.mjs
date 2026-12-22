// SPDX-License-Identifier: AGPL-3.0-or-later
import fs from "fs";
import { lengthFeatures, lengthSpec } from "../../extension/lib/length.js";
import { estimateTokens } from "../../extension/lib/tokens.js";
import { classify } from "../../extension/lib/classify.js";
const R = JSON.parse(fs.readFileSync("veri.json"));
for (const x of R) { x.f = lengthFeatures(x.q, { lengthHint: x.lh, complexity: x.cx }, { prev: x.prev }); }
fs.writeFileSync("oz.json", JSON.stringify(R.map(({ q, ...r }) => r)));
const sp = R.filter((x) => x.f.spec && x.src !== "aeop"); console.log("uzunluk belirten", sp.length); for (const x of sp.slice(0, 14)) console.log(Math.round(lengthSpec(x.q)), "→", x.o, "|", x.q.slice(0, 110).replace(/\n/g, " "));
const rs = R.filter((x) => x.type === "research" && x.src === "ae35"); console.log("research", rs.length); for (const x of rs.slice(0, 22)) console.log(x.conf, x.o, x.q.slice(0, 90).replace(/\n/g, " "));
// gerçek Claude 5.5 cevapları (400 kelime sınırlı)
const P = JSON.parse(fs.readFileSync("../quality/prompts.json")); console.log(JSON.stringify(Array.isArray(P) ? P[0] : Object.values(P)[0]).slice(0, 300)); console.log(fs.readdirSync("../quality/answers").slice(0, 5));
