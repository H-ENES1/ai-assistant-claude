// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Süreli kampanyalar (extension/lib/forecast.js PROMOS) sayıları güne göre değiştirir. Tarayıcı testleri ve ekran
// görüntüleri her gün aynı sonucu versin diye eklentinin geçici bir kopyasında kampanya tarihleri değiştirilir.
//   extCopy()            → kampanya hiç yok (olağan sayılar)
//   extCopy(0, 4e12)     → kampanya her zaman var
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
