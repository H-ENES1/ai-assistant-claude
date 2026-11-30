// Mağaza görsellerini üretir: node tools/store-images/render.cjs  →  store/{tr,en}/*.png
// Görünüm sitedeki Yön A ile aynı; görüntüler site/img (eklentinin gerçek ekranları), tests/shots/rapor-su
// ve yeni tanıtım videosunun bir karesi (tiko-<dil>.png, "temsilî arayüz" etiketli).
const path = require("path"), { pathToFileURL } = require("url");
const { chromium } = require(path.join(__dirname, "../../node_modules/playwright"));
const ROOT = path.join(__dirname, "../..");
const OUT = { s1: ["screenshot-1-forecast", 1280, 800], s2: ["screenshot-2-tiko", 1280, 800], s3: ["screenshot-3-water", 1280, 800], s4: ["screenshot-4-task", 1280, 800], s5: ["screenshot-5-popup-report", 1280, 800], marquee: ["promo-marquee-1400x560", 1400, 560], small: ["promo-small-440x280", 440, 280] };
(async () => {
  const b = await chromium.launch();
  for (const l of ["tr", "en"]) for (const [n, [f, w, h]] of Object.entries(OUT)) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.goto(pathToFileURL(path.join(__dirname, "index.html")).href + `?lang=${l}&n=${n}`);
    await p.evaluate(() => window.READY); await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(ROOT, "store", l, f + ".png") }); await p.close();
    console.log(l, f);
  }
  await b.close();
})();
