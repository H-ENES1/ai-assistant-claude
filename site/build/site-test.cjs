// Site testi: docs/ altındaki her dil sayfası (/ = tr, /en/ … /zh/). Önce `python site/build/build.py`.
//   node site/build/site-test.cjs
// Denetler: arama motoru etiketleri (lang, title, description, canonical, hreflang, OG, JSON-LD), JS'siz metin,
// görseller (WebP, srcset, yükleniyor, büyütme), video, demo, bölümler, Tiko, dil seçici (URL'ye gider),
// dil önerisi şeridi (yönlendirme yok), yatay taşma, konsol hataları, site haritası.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { serve, DOCS } = require("./serve.cjs");

const LANGS = ["tr", "en", "de", "fr", "es", "it", "pt", "ru", "ja", "zh"];
const HTML_LANG = { pt: "pt-BR", zh: "zh-CN" };
const BASE = "https://h-enes1.github.io/ai-assistant-claude/";
const SEO = JSON.parse(fs.readFileSync(path.join(__dirname, "seo.json"), "utf8"));
const url = (l) => (l === "tr" ? "" : l + "/");
const file = (l) => path.join(DOCS, l === "tr" ? "index.html" : l + "/index.html");

(async () => {
  const srv = await serve();
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const errs = []; let fails = 0;
  const ok = (n, c, i = "") => { console.log(`${c ? "✓" : "✗"} ${n}${i ? " — " + i : ""}`); if (!c) fails++; };
  const watch = (p, tag) => {
    p.on("pageerror", (e) => errs.push(tag + ": " + e));
    p.on("console", (m) => m.type() === "error" && !/fonts|favicon|net::ERR/.test(m.text()) && errs.push(tag + ": " + m.text()));
    p.on("requestfailed", (r) => /img\/|video\/|app\.js/.test(r.url()) && !/ERR_ABORTED/.test(r.failure()?.errorText || "") && errs.push(tag + ": yüklenmedi " + r.url()));
  };

  // ---- site haritası ----
  const sm = fs.readFileSync(path.join(DOCS, "sitemap.xml"), "utf8");
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  ok("site haritası: 10 dil + gizlilik", LANGS.every((l) => locs.includes(BASE + url(l))) && locs.includes(BASE + "privacy.html") && locs.length === 11, String(locs.length));
  ok("site haritası: her dil sayfasında 11 xhtml:link (10 dil + x-default)", (sm.match(/<xhtml:link /g) || []).length === 110 && /xmlns:xhtml="http:\/\/www.w3.org\/1999\/xhtml"/.test(sm));
  ok("robots.txt site haritasını gösteriyor", /Sitemap: https:\/\/h-enes1\.github\.io\/ai-assistant-claude\/sitemap\.xml/.test(fs.readFileSync(path.join(DOCS, "robots.txt"), "utf8")));
  for (const cl of ["tr", "en"]) {
    const png = fs.readFileSync(path.join(DOCS, "img", `og-${cl}.png`));
    ok(`[${cl}] paylaşım görseli 1200×630`, png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630, `${(png.length / 1024).toFixed(0)} KB`);
  }

  for (const l of LANGS) {
    const T = `[${l}]`;
    // ---- ham HTML (JS çalışmadan): etiketler ve metin ----
    const raw = fs.readFileSync(file(l), "utf8");
    const head = raw.slice(0, raw.indexOf("</head>"));
    const meta = (re) => (head.match(re) || [])[1];
    ok(`${T} <html lang>`, new RegExp(`<html lang="${HTML_LANG[l] || l}">`).test(raw));
    ok(`${T} title ve description dile özel`, meta(/<title>([^<]+)<\/title>/) === SEO[l].title.replace(/&/g, "&amp;") && (meta(/<meta name="description" content="([^"]+)"/) || "").length > 60, meta(/<title>([^<]+)<\/title>/));
    ok(`${T} canonical kendi adresi`, meta(/<link rel="canonical" href="([^"]+)"/) === BASE + url(l));
    const hl = [...head.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => m[1] + "=" + m[2]);
    ok(`${T} hreflang: 10 dil + x-default=/en/`, hl.length === 11 && LANGS.every((x) => hl.includes(`${x}=${BASE + url(x)}`)) && hl.includes(`x-default=${BASE}en/`), String(hl.length));
    const og = meta(/<meta property="og:image" content="([^"]+)"/);
    ok(`${T} Open Graph ve Twitter kartı`, og === `${BASE}img/og-${l === "tr" ? "tr" : "en"}.png` && /og:locale" content="[a-z]{2}_[A-Z]{2}"/.test(head) && /twitter:card" content="summary_large_image"/.test(head) && meta(/og:url" content="([^"]+)"/) === BASE + url(l));
    const lds = [...head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    const app = lds.find((x) => x["@type"] === "SoftwareApplication"), faq = lds.find((x) => x["@type"] === "FAQPage");
    ok(`${T} JSON-LD SoftwareApplication (dile özel)`, app && app.inLanguage === (HTML_LANG[l] || l) && app.url === BASE + url(l) && app.description === SEO[l].desc && app.offers.price === "0");
    ok(`${T} JSON-LD FAQPage, 14 soru`, faq && faq.mainEntity.length === 14 && faq.mainEntity.every((q) => q.name.length > 2 && q.acceptedAnswer.text.length > 5));
    const body = raw.slice(raw.indexOf("<body>"));
    const h1 = (body.match(/<h1[^>]*>(.*?)<\/h1>/) || [])[1] || "";
    ok(`${T} metin HTML'de hazır (JS'siz): h1, SSS, sahne metinleri`, h1.length > 5 && (l === "tr" || !/Göndermeden/.test(h1)) && (body.match(/<details>/g) || []).length === 17 && (body.match(/<h2 data-i="(?:s\d+|eta|ntf|wk)h">[^<]{3,}</g) || []).length === 12, h1.replace(/<[^>]+>/g, ""));
    ok(`${T} boş kalan metin yok`, !/data-i="\w+">(<\/|undefined)/.test(body), (body.match(/data-i="\w+">(<\/|undefined)/g) || []).join());
    ok(`${T} başka dilin metni sızmamış`, l === "tr" ? !/Know before/.test(body) : !/Her nokta bir token|Aklına takılanlar/.test(body));
    ok(`${T} SSS yapısal verisi görünen SSS ile aynı`, faq && faq.mainEntity[0].name === ((body.match(/<summary data-i="q11">([^<]+)</) || [])[1] || "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"'));
    const st = JSON.parse((body.match(/<script type="application\/json" id="story">(.*?)<\/script>/s) || [])[1] || "{}");
    ok(`${T} hikâyenin sayıları HTML'de ve metinle aynı`, st.m > 10 && st.r > 100 && st.th.length === 5 && st.th[4] > st.th[0] && new RegExp("id=\"n1\">[^<]*" + st.m).test(body) && /id="big">≈[^<]*\d/.test(body) && /id="ccW">≈[^<]*\d/.test(body), JSON.stringify([st.m, st.r, st.th]));
    ok(`${T} üçüncü taraf yazı tipi isteği yok`, !/fonts\.(googleapis|gstatic)\.com/.test(raw));

    // ---- tarayıcıda ----
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: HTML_LANG[l] || l, colorScheme: "light" });
    const p = await ctx.newPage(); watch(p, l);
    await p.goto(srv.base + url(l)); await p.waitForTimeout(1800);
    ok(`${T} otomatik yönlendirme yok, şerit yok (tarayıcı dili = sayfa dili)`, p.url() === srv.base + url(l) && (await p.evaluate(() => document.getElementById("langHint").hidden)));
    ok(`${T} lang ve seçici`, (await p.evaluate(() => [document.documentElement.lang, document.getElementById("langSel").value].join())) === `${HTML_LANG[l] || l},${l}`);
    const cl = l === "tr" ? "tr" : "en";
    const go = async (id, t = 900) => { await p.evaluate((id) => { const e = document.getElementById(id); scrollTo({ top: e.getBoundingClientRect().top + scrollY + 4, behavior: "instant" }); }, id); await p.waitForTimeout(t); };
    // görünen noktalar: [sayı, ortalama x, ortalama y, kırmızı sayısı]
    const dots = () => p.evaluate(() => { const { P, C } = window.__dots; let n = 0, x = 0, y = 0, r = 0; for (let i = 0; i < P.length / 3; i++) { if (P[i * 3 + 2] < 1.5 || C[i * 4 + 3] < 0.2) continue; n++; x += P[i * 3]; y += P[i * 3 + 1]; if (C[i * 4] > 0.9 && C[i * 4 + 1] < 0.4 && C[i * 4 + 2] < 0.3) r++; } return { n, x: Math.round(x / n), y: Math.round(y / n), r }; });
    const on = await p.evaluate(() => document.documentElement.classList.contains("dotsOn"));
    await p.waitForTimeout(1200); let d = await dots(); const h1b = await p.locator("#h1").boundingBox();
    ok(`${T} başlık noktalarla yazılıyor, içinde mesajın tokenı kadar kırmızı nokta`, on && d.n > 1200 && Math.abs(d.y - (h1b.y + h1b.height / 2)) < 40 && Math.abs(d.r - st.m) <= 2, JSON.stringify(d));
    // "Bu hızla ne zaman dolar?": sayfadaki saat, eklentinin kendi burnRate hesabıyla aynı olmalı (17.10'da %52, yenilenme 19.30)
    await go("dolum", 1500); d = await dots(); const { burnRate } = await import("../../extension/lib/report.js"), D0 = (h, m) => new Date(2026, 0, 5, h, m).getTime();
    for (const rate of [32, 40, 12]) {
      await p.fill("#rate", String(rate)); await p.waitForTimeout(700); const b = burnRate([{ at: D0(16, 10), p5: 52 - rate, r5: D0(19, 30) }, { at: D0(17, 10), p5: 52, r5: D0(19, 30) }], D0(17, 10));
      const e = new Date(Math.round(b.eta / 6e4) * 6e4), txt = await p.textContent("#etaT"), mm = String(e.getMinutes()).padStart(2, "0"), hot = await p.textContent("#dolum .ol.hot");
      ok(`${T} dolma saati eklentiyle aynı (saatte %${rate})`, b.beforeReset ? txt.includes(":" + mm) && hot.includes(":" + mm) : hot === "" && !/\d:\d/.test(txt), `${txt} | ${b.beforeReset ? e.getHours() + ":" + mm : "dolmaz"}`);
    }
    await go("bildirim", 300); ok(`${T} bildirim kartları dolu`, (await p.locator(".ntf li").allTextContents()).every((x) => x.length > 12 && !/undefined|\$\d/.test(x)));
    await go("hafta", 1300); d = await dots(); ok(`${T} haftalık sahne: noktalar ve kırmızı toplar`, d.n > 2000 && d.r > 200 && !/undefined/.test(await p.textContent("main")), `${d.n}, ${d.r} kırmızı`);
    await go("mesaj", 1600); d = await dots(); ok(`${T} mesaj sahnesi: nokta sayısı = token sayısı`, d.n === st.m && d.r === st.m, `${d.n} / ${st.m}`);
    await go("cevap", 1600); d = await dots(); ok(`${T} cevap sahnesi: nokta sayısı = mesaj + cevap`, d.n === st.m + st.r, `${d.n} / ${st.m + st.r}`);
    await go("dusunme", 1200); await p.focus("#eff3"); await p.keyboard.press("End"); await p.waitForTimeout(1300);
    d = await dots(); const n3 = (await p.textContent("#n3")).replace(/\D/g, "");
    ok(`${T} düşünme sahnesi: effort artınca nokta artıyor`, +n3 === st.th[4] && Math.abs(d.n - (st.m + st.r + st.th[4])) <= 3, `${d.n} / ${st.m + st.r + st.th[4]}`);
    await go("dene", 900);
    if (l === "tr" || l === "en") {
      await p.fill("#prompt", l === "tr" ? "Çeviri sistemi olan bir web sitesi yaptıracağım, bu zor bir iş" : "I need a website built with a translation system, it is a hard job"); await p.waitForTimeout(300);
      const ad = await p.textContent("#adv"); ok(`${T} demo: çeviri sitesi için Haiku önerilmiyor`, ad.length > 8 && !/^[^.]*Haiku/.test(ad), ad.slice(0, 90));
    }
    await p.selectOption("#model", "Opus 5.6"); await p.selectOption("#effort", "max"); await p.click("#preset-4"); await p.fill("#used", "98"); await p.waitForTimeout(1500);
    d = await dots(); const w = await p.evaluate(() => ({ warn: !!document.querySelector("#adv .warn"), v: document.getElementById("usedV").textContent }));
    ok(`${T} demo: limit %98 iken uyarı çıkıyor, sığmayan noktalar taşıyor`, w.warn && /98/.test(w.v) && d.n > 1010 && d.r > 60, JSON.stringify({ ...w, ...d }));
    await go("modeller", 600); await p.click("#bub button >> nth=1"); const mo = await p.textContent("#modO"); ok(`${T} modeller: ikinci istekte öneri değişiyor`, mo === st.mod[1].t && st.mod[0].k === 0 && st.mod[1].k >= 1, mo);
    await go("deniz", 1500); const y1 = (await dots()).y, w1 = await p.textContent("#ccW"); await p.fill("#ccR", "7"); await p.waitForTimeout(1500); const y2 = (await dots()).y; ok(`${T} deniz: kullanıcı artınca su yükseliyor`, y2 < y1 - 15 && (await p.textContent("#ccW")) !== w1, `${y1} → ${y2}`);
    await go("gizlilik", 1500);
    const fr = await p.locator(".win").boundingBox(); await p.mouse.move(fr.x + 60, fr.y + 200); await p.mouse.move(fr.x + fr.width - 20, fr.y + fr.height - 60, { steps: 10 }); await p.waitForTimeout(200);
    const out = await p.evaluate(([x, y, r, b]) => { const { P } = window.__dots; let k = 0; for (let i = 0; i < P.length / 3; i++) if (P[i * 3 + 2] > 3 && (P[i * 3] < x || P[i * 3] > r || P[i * 3 + 1] < y || P[i * 3 + 1] > b)) k++; return k; }, [fr.x, fr.y, fr.x + fr.width, fr.y + fr.height]);
    ok(`${T} gizlilik: itince de hiçbir nokta pencereden çıkmıyor`, out === 0, String(out));
    // sekmeler, görseller, video
    await go("ekran", 400);
    const im = await p.evaluate(() => [...document.querySelectorAll("img[data-img]")].map((i) => ({ src: i.getAttribute("src"), set: i.getAttribute("srcset"), w: +i.getAttribute("width"), alt: i.alt, lazy: i.loading })));
    ok(`${T} görseller: WebP, srcset, lazy, alt, dile göre`, im.length === 5 && im.every((x) => x.src.includes(`img/${cl}/`) && /\.webp$/.test(x.src) && /-1x\.webp \d+w, .+\.webp \d+w/.test(x.set) && x.w > 100 && x.alt.length > 15 && x.lazy === "lazy"), im.map((x) => x.src).join());
    const vid = await p.evaluate(() => { const v = document.getElementById("vid"); return [v.getAttribute("src"), v.getAttribute("poster"), v.getAttribute("preload")].join(); });
    ok(`${T} video: dile göre, WebP kapak, preload=none`, new RegExp(`video/tanitim-${cl}\\.mp4,.*video/kapak-${cl}\\.webp,none$`).test(vid), vid);
    for (const k of [4, 1, 2, 3]) { await p.click(`[data-tabs=shot] button >> nth=${k}`); await p.waitForTimeout(550); }
    const lod = await p.evaluate(async () => { const i = document.querySelector('#stage figure:not([hidden]) img'); await i.decode().catch(() => {}); return document.querySelectorAll("#stage figure:not([hidden])").length === 1 && i.naturalWidth > 100; });
    ok(`${T} sekmeler tek görsel gösteriyor ve yükleniyor`, lod);
    await p.click("#stage figure:not([hidden]) a.zoom"); await p.waitForTimeout(300); const op = await p.evaluate(() => document.getElementById("lbox").open); await p.keyboard.press("Escape");
    ok(`${T} görsel büyütme açılıp kapanıyor`, op && !(await p.evaluate(() => document.getElementById("lbox").open)));
    await go("son", 2600); d = await dots(); ok(`${T} kapanış: başlık yeniden yazılıyor`, d.n > 1200, JSON.stringify(d));
    ok(`${T} yatay taşma yok`, !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
    // dil seçici: bir sonraki dilin adresine gider
    const nx = LANGS[(LANGS.indexOf(l) + 1) % LANGS.length];
    await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await Promise.all([p.waitForURL(srv.base + url(nx)), p.selectOption("#langSel", nx)]);
    ok(`${T} dil seçici ${nx} adresine gidiyor`, p.url() === srv.base + url(nx) && (await p.evaluate(() => document.documentElement.lang)) === (HTML_LANG[nx] || nx));
    await ctx.close();
  }

  // ---- dil önerisi şeridi ----
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: "en-US" });
    const p = await ctx.newPage(); watch(p, "şerit");
    await p.goto(srv.base); await p.waitForTimeout(800);
    const h = await p.evaluate(() => { const e = document.getElementById("langHint"); return { hidden: e.hidden, txt: e.innerText, href: document.getElementById("lhA").getAttribute("href"), lang: e.lang, top: e.getBoundingClientRect().top }; });
    ok("şerit: tarayıcı İngilizce, sayfa Türkçe → altta İngilizce öneri, yönlendirme yok", !h.hidden && /available in English/.test(h.txt) && h.href === "en/" && h.lang === "en" && h.top > 400 && p.url() === srv.base, JSON.stringify(h));
    await p.click("#lhX");
    await p.reload(); await p.waitForTimeout(500);
    ok("şerit: kapatınca bir daha çıkmıyor", await p.evaluate(() => document.getElementById("langHint").hidden));
    await ctx.close();
    const c2 = await b.newContext({ viewport: { width: 390, height: 844 }, locale: "ja-JP", isMobile: true, hasTouch: true });
    const q = await c2.newPage(); watch(q, "şerit-tel");
    await q.goto(srv.base + "de/"); await q.waitForTimeout(800);
    const h2 = await q.evaluate(() => ({ hidden: document.getElementById("langHint").hidden, txt: document.getElementById("langHint").innerText, over: document.documentElement.scrollWidth > innerWidth }));
    ok("şerit: Japonca tarayıcı, Almanca sayfa → Japonca öneri, telefonda taşma yok", !h2.hidden && /日本語/.test(h2.txt) && !h2.over && q.url() === srv.base + "de/", h2.txt.replace(/\n/g, " "));
    await Promise.all([q.waitForURL(srv.base + "ja/"), q.click("#lhA")]);
    ok("şerit: bağlantı Japonca sayfaya götürüyor, orada şerit yok", (await q.evaluate(() => document.getElementById("langHint").hidden)) && (await q.evaluate(() => document.documentElement.lang)) === "ja");
    await c2.close();
  }
  // ---- az hareket tercihi: noktalar kıpırdamaz, sahneler yine kurulur ----
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: "tr-TR", reducedMotion: "reduce" });
    const p = await ctx.newPage(); watch(p, "az hareket");
    await p.goto(srv.base); await p.waitForTimeout(1500);
    await p.evaluate(() => scrollTo(0, document.getElementById("cevap").offsetTop + 4)); await p.waitForTimeout(500);
    const r = await p.evaluate(async () => { const a = window.__dots.P.slice(0, 900); await new Promise((r) => setTimeout(r, 500)); return { same: a.every((v, i) => v === window.__dots.P[i]), n: a[2] }; });
    ok("az hareket: noktalar yerinde ve hareketsiz", r.same && r.n > 1, JSON.stringify(r));
    await ctx.close();
    // 0.13 öncesi app.js 299.340 bayttı (site-seo); yeni sahne, hikâye ve ölçüm kodu 100 KB'ı geçmemeli
    const added = fs.statSync(path.join(DOCS, "app.js")).size - 299340;
    ok("ek betik 100 KB'ın altında", added < 100 * 1024, `${(added / 1024).toFixed(1)} KB`);
  }
  // ---- telefon: eklenti kurulamaz, düğme mağaza bağlantısını paylaşır ya da kopyalar ----
  for (const [l, share] of [["tr", true], ["de", false]]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: l, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36" });
    await ctx.addInitScript((share) => { window.__got = null; Object.defineProperty(navigator, "share", { configurable: true, value: share ? async (d) => { window.__got = d.url; } : undefined }); Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (x) => { window.__got = x; } } }); }, share);
    const p = await ctx.newPage(); watch(p, "telefon " + l);
    await p.goto(srv.base + (l === "tr" ? "" : l + "/")); await p.waitForTimeout(1200);
    const g = await p.evaluate(() => { const c = document.getElementById("dots"), q = c.getBoundingClientRect(); return { iw: innerWidth, oran: c.height / c.width / (q.height / q.width), y: scrollY }; });
    ok(`telefon [${l}]: sayfa uzaklaşmıyor, noktalar ezilmiyor`, g.iw === 390 && Math.abs(g.oran - 1) < 0.02, JSON.stringify(g));
    const btn = p.locator("section .acts a.pill").first(), before = (await btn.innerText()).trim(); await btn.click(); await p.waitForTimeout(200);
    const r = await p.evaluate(() => ({ got: window.__got, note: document.querySelector(".mob")?.innerText, n: document.querySelectorAll(".mob").length, over: document.documentElement.scrollWidth - innerWidth, vis: document.querySelector(".mob").getBoundingClientRect().bottom < innerHeight }));
    ok(`telefon [${l}]: düğme mağaza bağlantısını ${share ? "paylaşıyor" : "kopyalıyor"}, not görünüyor, taşma yok`, /chromewebstore/.test(r.got || "") && r.n === 2 && r.vis && r.over <= 0 && before !== "" && !/Chrome'a ekle|hinzufügen/.test(before), JSON.stringify({ before, ...r }));
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/tel-${l}.png` });
    await ctx.close();
  }
  // ---- JS kapalı ----
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, javaScriptEnabled: false });
    const p = await ctx.newPage();
    await p.goto(srv.base + "fr/");
    const t = await p.evaluate(() => ({ h1: document.querySelector("h1").innerText, col: getComputedStyle(document.querySelector("h1")).color, faq: document.querySelectorAll("#faq details").length, bg: getComputedStyle(document.getElementById("cevap")).backgroundColor, links: document.querySelectorAll("footer .langs a[hreflang]").length }));
    { const m = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, javaScriptEnabled: false }), q = await m.newPage(), ws = []; for (const l of ["", "en/", "ja/"]) { await q.goto(srv.base + l); ws.push(await q.evaluate(() => innerWidth)); } ok("JS çalışmadan önce telefonda genişlik 390 (ilk boyamada uzaklaşma yok)", ws.every((w) => w === 390), ws.join()); await m.close(); }
    ok("JS kapalı: Fransızca metin görünür, sahne renkleri, SSS ve 10 dil bağlantısı", /envoyer/.test(t.h1) && t.col === "rgb(13, 14, 22)" && t.bg === "rgb(255, 208, 47)" && t.faq === 14 && t.links === 10, JSON.stringify(t));
    await ctx.close();
  }
  console.log(errs.length ? "HATA:\n" + errs.join("\n") : "konsol hatası yok");
  if (errs.length) fails++;
  console.log(fails ? fails + " başarısız" : "hepsi geçti");
  await b.close(); srv.close();
  process.exit(fails ? 1 : 0);
})();
