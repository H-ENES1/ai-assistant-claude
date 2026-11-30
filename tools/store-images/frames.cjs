// Mağaza görselleri için tanıtım videosundan (anim6.html) duran kareler: store-images/frame-<sahne>-<dil>.png (1280×800)
//   node tools/store-images/frames.cjs   (önce: node site/build/video/data.mjs)
const path = require("path"), { pathToFileURL } = require("url");
const { chromium } = require(path.join(__dirname, "../../node_modules/playwright"));
const SC = { tahmin: 12.8, sigar: 28.6, yeni: 35.0, saat: 41.6, tiko: 12.9 };
(async () => {
  const b = await chromium.launch();
  for (const l of ["tr", "en"]) {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    await p.goto(pathToFileURL(path.join(__dirname, "../../site/build/video/anim6.html")).href + `?lang=${l}&w=1280&h=800&still=1`);
    await p.waitForFunction(() => window.READY === true);
    for (const [k, t] of Object.entries(SC)) {
      await p.evaluate((t) => window.render(t), t);
      await p.screenshot({ path: path.join(__dirname, `frame-${k}-${l}.png`) });
    }
    await p.close();
  }
  await b.close(); console.log("ok");
})();
