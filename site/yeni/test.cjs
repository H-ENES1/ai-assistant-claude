// SPDX-License-Identifier: AGPL-3.0-or-later
// node site/yeni/test.cjs [site…]  → beş örneğin yayına hazırlık denetimi (10 dil, masaüstü + telefon)
const { chromium } = require("../../node_modules/playwright"), fs = require("fs"), path = require("path"), { serve } = require("./core/shot.cjs");
const LANGS = ["tr", "en", "de", "fr", "es", "it", "pt", "ru", "ja", "zh"], SITES = process.argv.slice(2).length ? process.argv.slice(2) : ["sohbet", "ekranlar", "agirlik", "fis", "yakin"];
let n = 0, bad = 0; const ok = (name, v, info = "") => { n++; if (!v) { bad++; console.log("✗", name, info); } };
const AXE = process.env.AXE && fs.readFileSync(process.env.AXE, "utf8");
const walk = async (p, vh) => { const H = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < H; y += vh * 0.6) { await p.evaluate((v) => scrollTo({ top: v, behavior: "instant" }), y); await p.waitForTimeout(25); } };
// Sayfadaki ve gölge ağaçlardaki bütün görünen metin
const deep = () => { const out = []; const go = (r) => { for (const e of r.querySelectorAll("*")) { if (["SCRIPT", "STYLE"].includes(e.tagName)) continue; for (const c of e.childNodes) if (c.nodeType === 3 && c.data.trim()) out.push(c.data.trim()); if (e.shadowRoot) go(e.shadowRoot); } }; go(document.body); return out; };
(async () => {
  const b = await chromium.launch();
  for (const site of SITES) {
    const sv = await serve(path.join(__dirname, "out", site)), t0 = bad;
    for (const l of LANGS) for (const [w, h] of [[1440, 900], [390, 844]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 700, hasTouch: w < 700, locale: "en-US" }), p = await ctx.newPage(), id = `${site}/${l}/${w}`, err = [], ext = [];
      p.on("pageerror", (e) => err.push(e.message)); p.on("console", (m) => m.type() === "error" && err.push(m.text())); p.on("request", (r) => { if (!r.url().startsWith(sv.url) && !/^(data|blob):/.test(r.url())) ext.push(r.url()); });
      await p.goto(sv.url + (l === "tr" ? "" : l + "/")); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300); await walk(p, h);
      ok(id + " hatasız", !err.length, err[0]); ok(id + " dışarı istek yok", !ext.length, ext[0]);
      ok(id + " yatay taşma yok", (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
      const tx = await p.evaluate(deep), miss = tx.filter((x) => /^[a-z]+_[A-Za-z_]+$|undefined|NaN|\$\d|\[object/.test(x)); ok(id + " eksik metin yok", !miss.length, miss.slice(0, 3).join(" | "));
      ok(id + " boş başlık yok", await p.evaluate(() => [...document.querySelectorAll("h1,h2,h3,summary,.btn")].every((e) => e.textContent.trim())));
      ok(id + " tek h1", (await p.locator("h1").count()) === 1); ok(id + " 13+2 soru", (await p.locator("details").count()) === 15);
      ok(id + " görseller yüklendi, alt metin var", await p.evaluate(async () => { const im = [...document.images]; im.forEach((i) => { i.loading = "eager"; }); await Promise.all(im.map((i) => i.decode().catch(() => {}))); return im.every((i) => i.naturalWidth > 0 && i.alt.length > 5); }));
      // Gerçek panel: yazınca sayı çıkar, model pahalanınca artar
      const ta = p.locator('textarea[data-c="text"]'); await ta.scrollIntoViewIfNeeded(); await ta.fill("Explain in detail how quantum tunnelling works, with several worked examples and derivations"); await p.waitForTimeout(500);
      const pill = () => p.evaluate(() => [...document.querySelectorAll("[data-token-forecast]")].map((e) => e.shadowRoot.querySelector(".head").textContent).find((x) => x) || ""), v = (x) => parseFloat(x.replace(/[^\d.,]/g, "").replace(",", ".")); const a = await pill();
      await p.selectOption('[data-c="model"]', "Fable 5.2"); await p.selectOption('[data-c="effort"]', "max"); await p.waitForTimeout(500); const c = await pill(); ok(id + " eklenti hapı çalışıyor", /≈/.test(a) && v(c) > v(a), `${a} → ${c}`);
      if (w > 700) { await p.evaluate(() => [...document.querySelectorAll("[data-token-forecast]")].map((e) => e.shadowRoot.querySelector(".pill")).find((x) => x.offsetWidth)?.click()); await p.waitForTimeout(200); ok(id + " hap kartı açıyor", await p.evaluate(() => [...document.querySelectorAll("[data-token-forecast]")].some((e) => e.shadowRoot.querySelector(".card").getBoundingClientRect().height > 200))); }
      ok(id + " mağaza bağlantısı", (await p.locator('a[href*="chromewebstore.google.com"]').count()) >= 2); ok(id + " html dili", (await p.getAttribute("html", "lang")).startsWith(l));
      if (AXE && ["tr", "en"].includes(l)) { await p.evaluate(AXE); const r = await p.evaluate(async () => (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((x) => `${x.id} ×${x.nodes.length}: ${x.nodes[0].target} ${x.nodes[0].any[0]?.message || ""}`.slice(0, 220))); ok(id + " erişilebilirlik (axe WCAG A/AA)", !r.length, r.join("\n    ")); }
      await ctx.close();
    }
    // Hareket azaltma: bütün başlıklar görünür
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" }), p = await ctx.newPage(); await p.goto(sv.url); await p.waitForTimeout(400); ok(site + " hareket azaltmada içerik görünür", await p.evaluate(() => getComputedStyle(document.querySelector("h1")).opacity !== "0" || document.body.innerText.length > 2000));
    // JavaScript kapalı: metin yine okunur (arama motorları)
    const c2 = await b.newContext({ javaScriptEnabled: false }), p2 = await c2.newPage(); await p2.goto(sv.url + "en/"); const st = await p2.locator("body").innerText(); ok(site + " betiksiz metin var", st.includes("Is it paid") || /free|Free/.test(st), st.slice(0, 80));
    const ld = JSON.parse(fs.readFileSync(path.join(__dirname, "out", site, "en/index.html"), "utf8").match(/ld\+json">(.*?)<\/script>/s)[1]); ok(site + " yapısal veri", ld[0]["@type"] === "SoftwareApplication" && ld[1].mainEntity.length === 13);
    // Tek sayfalık önizleme: dil değişince metin değişir
    const pv = await serve(path.join(__dirname, "onizleme", site)), p3 = await b.newPage(), e3 = []; p3.on("pageerror", (e) => e3.push(e.message)); await p3.goto(pv.url); await p3.waitForTimeout(400); const h1 = await p3.locator("h1").innerText(); await p3.selectOption("select[data-lang]", "ja"); await p3.waitForTimeout(400); ok(site + " önizlemede dil değişiyor", h1 !== (await p3.locator("h1").innerText()) && !e3.length, e3[0]);
    pv.close(); sv.close(); console.log(`${site}: ${bad === t0 ? "tamam" : bad - t0 + " hata"}`);
  }
  await b.close(); console.log(`${n - bad}/${n} geçti`); process.exit(bad ? 1 : 0);
})();
