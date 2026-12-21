// Dil sayfalarını önceden işler: her sayfayı gerçek tarayıcıda (Playwright) bir kez çalıştırır, sayfa kodunun ürettiği
// metni (data-i çevirileri, demo, model kartları, grafikler) HTML'e yazar. Böylece arama motoru ve JS'siz okuyucu
// metni hazır görür; ziyaretçide JS aynı içeriği yeniden çizer (TF_PAGE.done = true: çeviri adımı atlanır).
// Ayrıca: SSS'den FAQPage yapısal verisi, 1200×630 paylaşım görselleri (TR, EN).
// Kullanım: node site/build/prerender.cjs <docs klasörü>   (build.py çağırır)
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { serve } = require("./serve.cjs");

const DOCS = path.resolve(process.argv[2] || path.join(__dirname, "../../docs"));
const LANGS = ["tr", "en", "de", "fr", "es", "it", "pt", "ru", "ja", "zh"];
const HTML_LANG = { pt: "pt-BR", zh: "zh-CN" };
// Demo, yoğun saat uyarısını saate göre gösterir; çıktı her derlemede aynı olsun diye sabit, yoğun olmayan bir an (pazar).
const FIXED_TIME = new Date("2026-11-15T12:00:00Z");

const OG = {
  tr: { brand: "Token Tahmini", foot: "Ücretsiz Chrome eklentisi, açık kaynak. Mesajın cihazından çıkmaz.", used: "kullanılan %62", msg: "bu mesaj" },
  en: { brand: "Token Forecast", foot: "Free Chrome extension, open source. Your messages stay on your device.", used: "62% used", msg: "this message" },
};
const FD = path.join(__dirname, "fonts");
const face = (fam, f, r) => `@font-face{font-family:"${fam}";font-weight:1 1000;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(FD, f)).toString("base64")}) format("woff2");unicode-range:${r}}`;
const LAT = "U+0000-00FF,U+0131,U+2000-206F", EXT = "U+0100-0130,U+0132-024F";
// Paylaşım görseli: kahramandaki fikrin aynısı, bütün kart bir limit göstergesi
const ogHtml = (o, h1, bot) => `<!doctype html><html><head><meta charset="utf-8"><style>
${face("S", "sofia-sans-latin.woff2", LAT)}${face("S", "sofia-sans-latin-ext.woff2", EXT)}${face("X", "sofia-sans-extra-condensed-latin.woff2", LAT)}${face("X", "sofia-sans-extra-condensed-latin-ext.woff2", EXT)}
*{box-sizing:border-box}html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{background:#dceadd;font:600 27px/1.3 S;position:relative;color:#06231a}
.u,.h,.m{position:absolute;top:0;bottom:64px}.u{left:0;width:62%;background:#0b4a37}.h{left:62%;width:24%;background:repeating-linear-gradient(-55deg,#f58a1f 0 4px,transparent 4px 16px)}.m{left:62%;width:9%;background:#f58a1f}
h1,.b,.f{position:absolute;left:0;width:1200px;margin:0;padding:0 56px;color:transparent;-webkit-background-clip:text;background-clip:text;background-image:linear-gradient(90deg,#e9f6ea 62%,#06231a 62%)}
h1{top:112px;font:850 212px/.84 X;letter-spacing:-.02em}h1 em{font-style:normal}.b{top:40px;font:850 52px/1 X}
.f{top:498px}.r{position:absolute;inset:auto 0 0 0;height:64px;background:#06231a;color:#dceadd}
.r i{position:absolute;inset:0;background:repeating-linear-gradient(90deg,#dceadd 0 2px,transparent 2px 10%) 0 0/100% 16px no-repeat}
.r b{position:absolute;top:18px;transform:translateX(-50%);font-weight:600;font-size:24px}
.bot{position:absolute;left:calc(62% - 108px);bottom:64px;width:104px;height:126px}.bot svg{width:100%;height:100%;shape-rendering:crispEdges}.lid{opacity:0}
</style></head><body><i class="u"></i><i class="h"></i><i class="m"></i><div class="b">${o.brand}</div><h1>${h1}</h1><div class="f" style="padding-right:560px">${o.foot}</div><div class="bot">${bot}</div>
<div class="r"><i></i>${[10, 20, 30, 40, 50, 60, 70, 80, 90].map((n) => `<b style="left:${n}%">${n}</b>`).join("")}</div></body></html>`;

(async () => {
  const srv = await serve(DOCS);
  const base = srv.base;
  const browser = await chromium.launch();
  const errs = [];
  const bots = {}, h1s = {};
  for (const l of LANGS) {
    const file = l === "tr" ? path.join(DOCS, "index.html") : path.join(DOCS, l, "index.html");
    // reducedMotion: sahne ve hikâye son durumlarında (hareketsiz) yazılır; JS'siz okuyucu ve az hareket tercihi bunu görür.
    const ctx = await browser.newContext({ locale: HTML_LANG[l] || l, viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(`${l}: ${e}`));
    page.on("console", (m) => m.type() === "error" && !/fonts|favicon|net::ERR/.test(m.text()) && errs.push(`${l}: ${m.text()}`));
    await page.clock.setFixedTime(FIXED_TIME);
    await page.goto(base + (l === "tr" ? "" : l + "/"), { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll("#modelCards article").length === 4 && document.getElementById("tfbot") && document.querySelector("#proofStats .stat") && document.querySelectorAll("#spines a").length === 16 && document.querySelector("#pusher svg") && /\d/.test(document.getElementById("big").textContent), null, { timeout: 30000 });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const bot = document.querySelector("#pusher svg").outerHTML;
      document.querySelectorAll("[data-tiko]").forEach((x) => { x.classList.remove("blink"); x.removeAttribute("style"); });
      document.getElementById("pg").removeAttribute("style");
      document.getElementById("tfbot").remove();
      const lb = document.getElementById("lbox"); if (lb) lb.remove();
      const hint = document.getElementById("langHint"); hint.hidden = true;
      // form durumunu özniteliğe yaz (innerHTML yalnızca öznitelikleri taşır)
      document.querySelectorAll("textarea").forEach((t) => { t.textContent = t.value; });
      document.querySelectorAll("select").forEach((s) => [...s.options].forEach((o) => o.toggleAttribute("selected", o.selected)));
      document.querySelectorAll("input").forEach((i) => i.setAttribute("value", i.value));
      document.querySelectorAll('script[src*="app.js"]').forEach((x) => x.remove()); // yükleyici ekledi; son sayfada yükleyici yeniden ekler
      const sc = document.getElementById("tfPage");
      sc.textContent = sc.textContent.replace("window.TF_PAGE={", 'window.TF_PAGE={"done":true,');
      const faq = [...document.querySelectorAll(".faq details")].map((d) => ({ q: d.querySelector("summary").textContent.trim(), a: d.querySelector("p").textContent.trim() }));
      return { body: document.body.innerHTML, faq, bot, h1: document.querySelector("h1").innerHTML, lang: document.documentElement.lang };
    });
    if (r.lang !== (HTML_LANG[l] || l)) errs.push(`${l}: html lang ${r.lang}`);
    bots[l] = r.bot; h1s[l] = r.h1;
    let html = fs.readFileSync(file, "utf8");
    const ld = { "@context": "https://schema.org", "@type": "FAQPage", inLanguage: HTML_LANG[l] || l,
      mainEntity: r.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
    html = html.replace("<!--FAQLD-->", `<script type="application/ld+json">${JSON.stringify(ld).replace(/<\//g, "<\\/")}</script>`);
    html = html.slice(0, html.indexOf("<body>") + 6) + "\n" + r.body.trim() + "\n</body>\n</html>\n";
    fs.writeFileSync(file, html);
    console.log(`prerender ${l}: ${r.faq.length} SSS, ${(html.length / 1024).toFixed(0)} KB`);
    await ctx.close();
  }
  // paylaşım görselleri
  for (const cl of ["tr", "en"]) {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.setContent(ogHtml(OG[cl], h1s[cl], bots[cl]), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    fs.mkdirSync(path.join(DOCS, "img"), { recursive: true });
    await page.screenshot({ path: path.join(DOCS, "img", `og-${cl}.png`) });
    await ctx.close();
  }
  await browser.close();
  srv.close();
  if (errs.length) { console.error("HATA:\n" + errs.join("\n")); process.exit(1); }
})();
