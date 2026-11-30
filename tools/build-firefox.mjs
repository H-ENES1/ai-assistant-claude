// Firefox paketi: extension/ klasörünü dist/firefox/ altına kopyalar, manifesti Firefox MV3'e uyarlar, zip üretir.
// Kod küçültülmez: AMO küçültülmüş kod için ayrıca kaynak yüklemesi ister; düz kodla gerek kalmaz.
//
// Chrome → Firefox farkları (yalnızca manifest; kod aynı, chrome.* Firefox MV3'te söz (Promise) döndürür):
//   • background.service_worker yok → background.scripts (olay sayfası), type: module
//   • browser_specific_settings.gecko: eklenti kimliği, en düşük sürüm 128 (content_scripts "world": "MAIN" 128'de geldi),
//     data_collection_permissions: { required: ["none"] } (AMO 2025'ten beri yeni eklentilerde ister; veri toplamıyoruz)
//   • minimum_chrome_version çıkarılır
// Site izni: Firefox MV3'te host izinleri kurulumda verilmeyebilir; karşılama sayfasındaki onay düğmesi izni ister (welcome.js).
//
// Kullanım:  node tools/build-firefox.mjs            → dist/firefox/unpacked + dist/firefox/token-tahmin-firefox-<sürüm>.zip
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zipDir } from "./zip.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "extension"), OUT = path.join(root, "dist", "firefox"), UNP = path.join(OUT, "unpacked");
export const GECKO_ID = "token-forecast@h-enes1.github.io";
export const GECKO_MIN = "128.0";

export function toFirefox(m) {
  const f = structuredClone(m);
  f.background = { scripts: [m.background.service_worker], type: "module" };
  delete f.minimum_chrome_version;
  f.browser_specific_settings = { gecko: { id: GECKO_ID, strict_min_version: GECKO_MIN, data_collection_permissions: { required: ["none"] } } };
  return f;
}

async function copyDir(a, b) {
  await fs.mkdir(b, { recursive: true });
  for (const e of await fs.readdir(a, { withFileTypes: true })) {
    if (e.name === ".DS_Store" || e.name.endsWith(".bak")) continue;
    const s = path.join(a, e.name), d = path.join(b, e.name);
    if (e.isDirectory()) await copyDir(s, d); else await fs.copyFile(s, d);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await fs.rm(OUT, { recursive: true, force: true });
  await copyDir(SRC, UNP);
  for (const f of ["LICENSE", "NOTICE"]) { try { await fs.copyFile(path.join(root, f), path.join(UNP, f)); } catch (_) {} }
  const m = JSON.parse(await fs.readFile(path.join(SRC, "manifest.json"), "utf8"));
  await fs.writeFile(path.join(UNP, "manifest.json"), JSON.stringify(toFirefox(m), null, 2) + "\n");
  const zip = path.join(OUT, `token-tahmin-firefox-${m.version}.zip`);
  const n = await zipDir(UNP, zip);
  console.log(`Firefox paketi: ${path.relative(root, zip)} (${n} dosya)`);
}
