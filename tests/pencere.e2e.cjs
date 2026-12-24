// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Açılır pencere, karşılama ve rapor sayfası tarayıcıda: onay isteyen düğmeler, yazarken ezilmeyen alanlar, onaydan sonra
// açık claude.ai sekmesi, dil değişimi.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS ||= "1";
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), os = require("os");
const extCopy = require("./ext-copy.cjs");
let fail = 0, n = 0;
const check = (name, ok, info = "") => { n++; if (!ok) fail++; console.log(`${ok ? "✓" : "✗"} ${name}${info ? " — " + info : ""}`); };
const ORG = "22222222-0000-4000-8000-000000000000", H = 3600e3, iso = (ms) => new Date(ms).toISOString();
const page$ = `<!doctype html><html><head><meta charset="utf-8"><title>Claude</title></head><body><main></main><fieldset style="position:fixed;bottom:20px;left:200px;width:720px"><div class="ProseMirror" contenteditable="true"></div><button>Opus 5.6</button><button>Orta</button></fieldset></body></html>`;

(async () => {
  const ext = extCopy();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "tf-")), { channel: "chromium", headless: true, locale: "tr-TR", viewport: { width: 1280, height: 860 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--proxy-server=127.0.0.1:9", "--no-sandbox"] });
  await ctx.route("https://claude.ai/**", (route) => {
    const u = new URL(route.request().url()), json = (o) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    if (u.pathname === "/api/organizations") return json([{ uuid: ORG, capabilities: ["chat", "claude_pro"] }]);
    if (u.pathname.endsWith("/usage")) return json({ five_hour: { utilization: 34, resets_at: iso(Date.now() + 3 * H) }, seven_day: { utilization: 12, resets_at: iso(Date.now() + 70 * H) } });
    if (u.pathname.startsWith("/api/")) return json({});
    return route.fulfill({ status: 200, contentType: "text/html", body: page$ });
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
  const id = sw.url().split("/")[2], store = (k) => sw.evaluate((k) => chrome.storage.local.get(k), k), put = (o) => sw.evaluate((o) => chrome.storage.local.set(o), o);
  let w = null; for (let t = 0; t < 80 && !w; t++) { w = ctx.pages().find((p) => p.url().includes("/popup/welcome.html")); if (!w) await new Promise((r) => setTimeout(r, 100)); }
  const errors = []; const watch = (p) => p.on("pageerror", (e) => errors.push(`${p.url()} ${e.stack || e}`)); watch(w); ctx.on("page", watch);

  // ---------- Karşılama ----------
  await w.waitForSelector("#accept:not(:empty)");
  await w.click("#later"); const tr = await w.textContent("#result");
  await w.selectOption("#lang", "en"); await w.waitForTimeout(500);
  const en = await w.textContent("#result");
  check("karşılama: dil değişince alttaki not da çevrildi", en !== tr && /extension/i.test(en), en);
  await w.selectOption("#lang", "tr"); await w.waitForTimeout(400);
  await w.click("#accept"); await w.waitForTimeout(700);
  const go = await w.$("#open");
  check("karşılama: onaydan sonra açık sekmeyi yenilemesi söyleniyor", /yenile/i.test(await w.textContent("#result")), await w.textContent("#result"));
  check("karşılama: 'claude.ai'yi aç' düğmesi var", !!go && await go.isVisible());
  if (go) {
    const before = ctx.pages().length, [pg] = await Promise.all([ctx.waitForEvent("page", { timeout: 8000 }).catch(() => null), go.click()]);
    await w.waitForTimeout(800);
    // Eklentinin açtığı sekmenin ilk isteği sahte sunucuya yetişmeyebilir (gerçek siteye gitmez: vekil adresi ölü); adres burada yeniden açılır
    if (pg) await pg.goto("https://claude.ai/new");
    check("düğme claude.ai'yi açtı ve hap göründü", ctx.pages().length === before + 1 && !!pg && await pg.waitForFunction(() => document.querySelector("[data-token-forecast]")?.shadowRoot?.querySelector(".head")?.textContent, null, { timeout: 10000 }).then(() => true, () => false));
    await w.bringToFront(); await go.click(); await w.waitForTimeout(1200);
    check("eklenti o sekmede zaten çalışıyorsa ikinci sekme açılmaz", ctx.pages().length === before + 1, `${ctx.pages().length} sekme`);
  }

  // ---------- Açılır pencere ----------
  const p = await ctx.newPage(); await p.goto(`chrome-extension://${id}/popup/popup.html?view=tab`); await p.waitForSelector("#resetCal:not(:empty)");
  const poke = () => put({ trace: [{ at: Date.now(), step: "deneme" }] }).then(() => p.waitForTimeout(350)); // ölçüm hattı çalışırken sık sık olan şey
  const calib = (await store("calib")).calib; calib.stats = { ...(calib.stats || {}), n: 7 }; await put({ calib });
  await p.waitForTimeout(400);
  const label = () => p.textContent("#resetCal"), plain = await label();
  await p.click("#resetCal"); const asked = await label(); await poke(); const after = await label();
  check("sıfırlama: ilk basış onay ister, araya giren yenileme yazıyı geri almaz", asked !== plain && after === asked, `${plain} → ${asked} → ${after}`);
  await p.waitForTimeout(6500);
  check("sıfırlama: onaylanmazsa düğme eski hâline döner", (await label()) === plain, await label());
  await p.click("#resetCal"); await p.waitForTimeout(200);
  check("sıfırlama: süre geçtikten sonra tek basış veriyi SİLMEZ", (await store("calib")).calib.stats?.n === 7, `n = ${(await store("calib")).calib.stats?.n}`);
  await p.click("#resetCal"); await p.waitForTimeout(500);
  check("sıfırlama: iki basış siler", !((await store("calib")).calib.stats?.n), `n = ${(await store("calib")).calib.stats?.n}`);

  const backup = path.join(os.tmpdir(), `yedek-${Date.now()}.json`); fs.writeFileSync(backup, JSON.stringify({ format: "token-forecast-backup", calib, exportedAt: iso(Date.now()) }));
  await p.setInputFiles("#importFile", backup); await p.waitForTimeout(300);
  const q = await p.textContent("#import"); await poke();
  check("yedek yükleme: onay yazısı araya giren yenilemede kalır", (await p.textContent("#import")) === q && /evet/i.test(q), await p.textContent("#import"));
  await p.click("#import"); await p.waitForTimeout(700);
  check("yedek yüklendi", (await store("calib")).calib.stats?.n === 7);

  await p.click("#th1"); await p.keyboard.press("Control+A"); await p.keyboard.type("8"); await poke(); await p.keyboard.type("5");
  check("eşik yazarken araya giren yenileme yazılanı ezmez", (await p.inputValue("#th1")) === "85", await p.inputValue("#th1"));
  await p.keyboard.press("Tab"); await p.waitForTimeout(400);
  await p.click("#th2"); await p.keyboard.press("Control+A"); await p.keyboard.type("50"); await p.keyboard.press("Tab"); await p.waitForTimeout(500);
  const ths = (await store("settings")).settings.thresholds, shown = await Promise.all([0, 1, 2].map((i) => p.inputValue(`#th${i}`)));
  check("aynı eşik iki kez girilince alanlar kayıtlı değerlerle aynı kalır", JSON.stringify(shown) === JSON.stringify([0, 1, 2].map((i) => String(ths[i] ?? ""))), `${shown} ↔ ${ths}`);

  // Değişmeyen bölüm yeniden çizilmez (ekran okuyucu her saniye baştan okumasın, animasyon baştan başlamasın)
  await p.evaluate(() => { document.querySelector("#limits").firstElementChild.iz = 1; }); await poke();
  check("veri değişmeyince limit bölümü yeniden çizilmez", await p.evaluate(() => document.querySelector("#limits").firstElementChild.iz === 1));
  check("sayfa hatası yok", !errors.length, errors[0] || "");
  await ctx.close();
  console.log(`\n${n - fail}/${n} geçti`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
