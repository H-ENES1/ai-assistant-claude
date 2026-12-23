// YouTube kanal görselleri: node tools/youtube/render.cjs  →  store/youtube/{banner-tr,banner-en,profil}.png
const path = require("path"), fs = require("fs"), { pathToFileURL } = require("url"), { chromium } = require(path.join(__dirname, "../../node_modules/playwright"));
(async () => {
  const b = await chromium.launch({ args: ["--allow-file-access-from-files"] }), out = path.join(__dirname, "../../store/youtube"); fs.mkdirSync(out, { recursive: true });
  for (const [f, n, l] of [["banner-tr", "banner", "tr"], ["banner-en", "banner", "en"], ["profil", "profil", "tr"]]) {
    const p = await b.newPage({ viewport: { width: 2560, height: 1440 } }); await p.goto(pathToFileURL(path.join(__dirname, "index.html")).href + `?n=${n}&lang=${l}`); await p.waitForFunction(() => window.READY);
    fs.writeFileSync(path.join(out, f + ".png"), Buffer.from((await p.evaluate(() => document.getElementById("c").toDataURL("image/png"))).slice(22), "base64")); console.log(f, (fs.statSync(path.join(out, f + ".png")).size / 1048576).toFixed(2), "MB"); await p.close();
  }
  await b.close();
})();
