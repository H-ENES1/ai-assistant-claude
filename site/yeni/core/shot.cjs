// node core/shot.cjs <site> <genişlikxyükseklik> <dil> <klasör> <y1,y2,…|n:N>  → kaydırma konumlarında ekran görüntüsü
const { chromium } = require("../../../node_modules/playwright"), http = require("http"), fs = require("fs"), path = require("path");
const MIME = { html: "text/html", js: "text/javascript", css: "text/css", webp: "image/webp", png: "image/png", woff2: "font/woff2", ico: "image/x-icon", xml: "text/xml", txt: "text/plain" };
exports.serve = (dir) => new Promise((ok) => { const s = http.createServer((q, r) => { let f = path.join(dir, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } const gz = /gzip/.test(q.headers["accept-encoding"] || "") && /\.(html|js|xml|txt)$/.test(f), hd = { "content-type": MIME[f.split(".").pop()] || "application/octet-stream", "cache-control": "max-age=600" }; if (gz) hd["content-encoding"] = "gzip"; r.writeHead(200, hd); r.end(gz ? require("zlib").gzipSync(b) : b); }); }).listen(0, () => ok({ url: `http://localhost:${s.address().port}/`, close: () => s.close() })); });
if (require.main === module) (async () => {
  const [, , site, size, l = "tr", out = "/tmp/yeni", ys = "n:6"] = process.argv, [w, h] = size.split("x").map(Number); fs.mkdirSync(out, { recursive: true });
  const sv = await exports.serve(path.join(__dirname, "../out", site)), b = await chromium.launch(), p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: w < 700, isMobile: w < 700, deviceScaleFactor: 1 });
  p.on("pageerror", (e) => console.log("HATA", e.message)); p.on("console", (m) => m.type() === "error" && console.log("konsol", m.text())); p.on("requestfailed", (r) => console.log("istek", r.url()));
  await p.goto(sv.url + (l === "tr" ? "" : l + "/")); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
  const H = await p.evaluate(() => document.documentElement.scrollHeight), over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const list = ys.startsWith("n:") ? Array.from({ length: +ys.slice(2) }, (_, i) => Math.round((i * (H - h)) / (+ys.slice(2) - 1))) : ys.split(",").map(Number);
  let cur = 0; for (const [i, y] of list.entries()) { while (Math.abs(cur - y) > 5) { cur += Math.sign(y - cur) * Math.min(h * 0.35, Math.abs(y - cur)); await p.evaluate((v) => scrollTo({ top: v, behavior: "instant" }), cur); await p.waitForTimeout(40); } await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${site}-${w}-${i}.jpg`, type: "jpeg", quality: 80 }); }
  console.log(`${site} ${w} ${l}: yükseklik ${H}, yatay taşma ${over}`); await b.close(); sv.close();
})();
