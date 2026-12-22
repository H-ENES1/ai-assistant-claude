// Bilinen örnek mesajların iş türü ve konu analizi derlemede yapılır (build.py çağırır): stdin JSON metin listesi → stdout {metin: {c, d}}.
// Sonuç, sayfada çalışan aynı kodun sonucudur; yalnızca ilk çizim düzenli ifadelerin derlenmesini beklemez.
import { classify } from "../../../extension/lib/classify.js"; import { detectDomain } from "../../../extension/lib/domain.js"; import fs from "fs";
const out = {}; for (const x of JSON.parse(fs.readFileSync(0, "utf8"))) { const c = classify(x); out[x] = { c, d: detectDomain(x, c) }; } process.stdout.write(JSON.stringify(out));
