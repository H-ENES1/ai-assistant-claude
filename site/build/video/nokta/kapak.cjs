// YouTube kapağı (1280×720): node kapak.cjs <klasör>
const { chromium } = require("../../../../node_modules/playwright"), fs = require("fs"), path = require("path"), F = (n) => `data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, "../../../../extension/fonts", n)).toString("base64")}`;
globalThis.window = {}; require("./veri.js"); // sığmayan nokta sayısı motorun tahmininden
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  for (const [l, t] of [["tr", "Bu mesaj limitine sığar mı?"], ["en", "Will this message fit your limit?"]]) {
    let d = ""; for (let i = 0; i < 95 + Math.round(window.VERI[l].main.mid); i++) d += `<circle cx="${30 + (i % 10) * 54}" cy="${30 + ((i / 10) | 0) * 54}" r="23" fill="${i < 95 ? "#0d0e16" : i < 100 ? "#ffffff" : "#ff4b2b"}"/>`;
    await p.setContent(`<style>@font-face{font-family:U;font-weight:200 900;src:url(${F("unbounded-latin-ext.woff2")})}@font-face{font-family:U;font-weight:200 900;src:url(${F("unbounded-latin.woff2")});unicode-range:U+0-FF,U+131}body{margin:0;background:#ffd02f;color:#0d0e16;font:800 80px/1.06 U;letter-spacing:-.04em}h1{font:inherit;position:absolute;left:56px;top:50%;translate:0 -50%;width:600px;margin:0}svg{position:absolute;right:50px;top:57px}</style><h1>${t}</h1><svg width="546" height="606">${d}</svg>`);
    await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(process.argv[2], `youtube-kapak-${l}.png`) }); }
  await b.close(); })();
