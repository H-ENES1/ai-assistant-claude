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

(async () => {
  const srv = await serve(DOCS);
  const base = srv.base;
  const browser = await chromium.launch();
  const errs = [];
  for (const l of LANGS) {
    const file = l === "tr" ? path.join(DOCS, "index.html") : path.join(DOCS, l, "index.html");
    // reducedMotion: sahne ve hikâye son durumlarında (hareketsiz) yazılır; JS'siz okuyucu ve az hareket tercihi bunu görür.
    const ctx = await browser.newContext({ locale: HTML_LANG[l] || l, viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errs.push(`${l}: ${e}`));
    page.on("console", (m) => m.type() === "error" && !/fonts|favicon|net::ERR/.test(m.text()) && errs.push(`${l}: ${m.text()}`));
    await page.clock.setFixedTime(FIXED_TIME);
    await page.goto(base + (l === "tr" ? "" : l + "/"), { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.getElementById("story") && document.documentElement.classList.contains("dotsOn") && /\d/.test(document.getElementById("big").textContent), null, { timeout: 30000 });
    await page.waitForTimeout(1400); // sahnelerin hepsi boşta kurulsun (model etiketlerinin yeri HTML'e yazılır)
    const r = await page.evaluate(() => {
      window.__dots.stop();
      document.getElementById("langHint").hidden = true;
      const cv = document.getElementById("dots"); cv.removeAttribute("width"); cv.removeAttribute("height");
      document.querySelectorAll(".pin").forEach((x) => x.removeAttribute("style")); document.getElementById("hdr").className = "top"; document.getElementById("rail").className = "rail"; for (const q of ["#wipe", "#hdr", "#rail", ".brand", "#ccW", "#ccWx", "#etaT", "#modO"]) document.querySelector(q)?.removeAttribute("style"); // ölçüler 1280 px içindi, ziyaretçide yeniden hesaplanır
      for (const id of ["presets", "bub"]) document.getElementById(id).textContent = ""; // düğmeleri sayfa kodu kurar
      document.querySelectorAll(".gl").forEach((x) => { x.textContent = ""; }); // süs resimleri: 588 daire, HTML'i şişirmesin
      // form durumunu özniteliğe yaz (innerHTML yalnızca öznitelikleri taşır)
      document.querySelectorAll("textarea").forEach((t) => { t.textContent = t.value; });
      document.querySelectorAll("select").forEach((s) => [...s.options].forEach((o) => o.toggleAttribute("selected", o.selected)));
      document.querySelectorAll("input").forEach((i) => i.setAttribute("value", i.value));
      document.querySelectorAll('script[src*="app.js"]').forEach((x) => x.remove()); // yükleyici ekledi; son sayfada yükleyici yeniden ekler
      const sc = document.getElementById("tfPage"), pg = window.TF_PAGE;
      sc.textContent = "window.TF_PAGE=" + JSON.stringify({ done: true, ...pg, tx: { [pg.lang]: { h1: "", u: pg.tx[pg.lang].u, tok: pg.tx[pg.lang].tok, s6c: "" } } }).replace(/<\//g, "<\\/") + ";";
      const faq = [...document.querySelectorAll("#faq details")].map((d) => ({ q: d.querySelector("summary").textContent.trim(), a: d.querySelector("p").textContent.trim() }));
      return { body: document.body.innerHTML, faq, lang: document.documentElement.lang };
    });
    if (r.lang !== (HTML_LANG[l] || l)) errs.push(`${l}: html lang ${r.lang}`);
    let html = fs.readFileSync(file, "utf8");
    const ld = { "@context": "https://schema.org", "@type": "FAQPage", inLanguage: HTML_LANG[l] || l,
      mainEntity: r.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
    html = html.replace("<!--FAQLD-->", `<script type="application/ld+json">${JSON.stringify(ld).replace(/<\//g, "<\\/")}</script>`);
    html = html.slice(0, html.indexOf("<body>") + 6) + "\n" + r.body.trim() + "\n</body>\n</html>\n";
    fs.writeFileSync(file, html);
    console.log(`prerender ${l}: ${r.faq.length} SSS, ${(html.length / 1024).toFixed(0)} KB`);
    await ctx.close();
  }
  // paylaşım görselleri: sayfanın ilk ekranı, noktalar yerine oturduktan sonra
  for (const cl of ["tr", "en"]) {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, locale: cl === "tr" ? "tr-TR" : "en-US" });
    const page = await ctx.newPage();
    await page.goto(base + (cl === "tr" ? "" : "en/")); await page.waitForFunction(() => document.documentElement.classList.contains("dotsOn"));
    await page.addStyleTag({ content: "html{background:#ffd02f!important}#langSel,.top .pill,.top .opt,.cue,.acts,.rail,.langhint{display:none!important}.brand{font-size:1.5rem!important}" });
    await page.mouse.move(1150, 610); // fare köşede: başlığın üstünden kendi kendine geçen "görünmez parmak" devreye girmez
    await page.evaluate(() => window.__dots.measure()); await page.waitForTimeout(3600); // açılış dalgası geçsin, noktalar yerine otursun
    fs.mkdirSync(path.join(DOCS, "img"), { recursive: true });
    await page.screenshot({ path: path.join(DOCS, "img", `og-${cl}.png`) });
    await ctx.close();
  }
  await browser.close();
  srv.close();
  if (errs.length) { console.error("HATA:\n" + errs.join("\n")); process.exit(1); }
})();
