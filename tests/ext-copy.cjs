// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Süreli kampanyalar (extension/lib/forecast.js PROMOS) sayıları güne göre değiştirir. Tarayıcı testleri ve ekran
// görüntüleri her gün aynı sonucu versin diye eklentinin geçici bir kopyasında kampanya tarihleri değiştirilir.
//   extCopy()            → kampanya hiç yok (olağan sayılar)
//   extCopy(0, 4e12)     → kampanya her zaman var
//   extCopy.offPeak()    → kampanya yok, yoğun saat de yok (görüntüler çekildiği saate göre değişmesin; yalnız kaynak klasörle)
// TF_EXT: küçültülmüş mağaza paketini denemek için kaynak klasör.
const fs = require("fs"), os = require("os"), path = require("path");
module.exports = function extCopy(from = 9e12, to = 9e12, src = process.env.TF_EXT || path.resolve(__dirname, "../extension")) {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "tfx-")), "ext");
  fs.cpSync(src, dir, { recursive: true });
  let hits = 0;
  (function walk(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) { walk(p); continue; }
      if (!p.endsWith(".js")) continue;
      const s = fs.readFileSync(p, "utf8"), r = s.replace(/Date\.UTC\((20\d\d,\s*\d+,\s*\d+,\s*\d+)\)(,\s*to:\s*)Date\.UTC\(20\d\d,\s*\d+,\s*\d+,\s*\d+\)/g, (_, a, mid) => `${from}${mid}${to}`);
      if (r !== s) { hits++; fs.writeFileSync(p, r); }
    }
  })(dir);
  if (!hits) throw new Error("kampanya tarihleri bulunamadı (PROMOS biçimi değişmiş olabilir)");
  return dir;
};
module.exports.offPeak = () => {
  const dir = module.exports(), f = path.join(dir, "lib/forecast.js"), s = fs.readFileSync(f, "utf8"), r = s.replace("export function isPeak(now = new Date()) {", "$& return false;");
  if (r === s) throw new Error("isPeak bulunamadı"); fs.writeFileSync(f, r); return dir;
};
// 5 saatlik limitten öğrenilen ölçüm sayısı: hafta içi 16–22 (TSİ) arasında yoğun saat kovasına yazılır, test saate bağlı kalmasın
module.exports.kn = (calib, tier) => ["session", "session_peak"].reduce((a, w) => a + (calib?.k?.[tier]?.[w]?.n || 0), 0);
