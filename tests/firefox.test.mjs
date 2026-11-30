// Firefox manifest dönüşümü (tools/build-firefox.mjs toFirefox): Chrome manifestinden üretilir, elle tutulmaz.
import fs from "node:fs";
import { toFirefox, GECKO_ID } from "../tools/build-firefox.mjs";
let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "✓" : "✗"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
const m = JSON.parse(fs.readFileSync(new URL("../extension/manifest.json", import.meta.url), "utf8"));
const f = toFirefox(m);
ok("arka plan: service_worker yok, scripts + module", !f.background.service_worker && f.background.scripts?.[0] === m.background.service_worker && f.background.type === "module");
ok("gecko kimliği ve en düşük sürüm 128 (content script world: MAIN)", f.browser_specific_settings?.gecko?.id === GECKO_ID && parseFloat(f.browser_specific_settings.gecko.strict_min_version) >= 128);
ok("veri toplama beyanı: yok", JSON.stringify(f.browser_specific_settings.gecko.data_collection_permissions) === JSON.stringify({ required: ["none"] }));
ok("minimum_chrome_version çıkarıldı", !("minimum_chrome_version" in f));
ok("izinler ve site izinleri Chrome ile aynı", JSON.stringify(f.permissions) === JSON.stringify(m.permissions) && JSON.stringify(f.host_permissions) === JSON.stringify(m.host_permissions));
ok("içerik betikleri ve MAIN kancası aynı", JSON.stringify(f.content_scripts) === JSON.stringify(m.content_scripts) && f.content_scripts.some((c) => c.world === "MAIN"));
ok("CSP aynı (yalnız claude.ai'ye bağlanır)", f.content_security_policy.extension_pages === m.content_security_policy.extension_pages);
ok("Chrome manifesti değişmedi", !m.browser_specific_settings && m.background.service_worker);
const w = fs.readFileSync(new URL("../extension/popup/welcome.js", import.meta.url), "utf8");
const h = w.slice(w.indexOf('$("accept").addEventListener'));
ok("onay düğmesi site iznini ilk await olarak ister (Firefox kullanıcı hareketi kuralı)", /async \(\) => \{\s*(\/\/[^\n]*\n\s*)*let site = true;\s*try \{ if \(chrome\.permissions\?\.request\) site = await chrome\.permissions\.request/.test(h));
console.log(fail ? `\n${fail} hata` : "\nTümü geçti"); process.exit(fail ? 1 : 0);
