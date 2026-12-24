// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Tarayıcıda: Opus 5.6 / Sonnet 5.6 seçiliyken tahmin, tatil kampanyası (yarı sayılma) ve Ultra (5 saatlik limit yok).
// Kampanya tarihine bağlı kalmasın diye eklentinin iki geçici kopyası denenir: kampanya hiç yok / her zaman var.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS ||= "1";
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), os = require("os");
const extCopy = require("./ext-copy.cjs");
const OUT = path.resolve(__dirname, "shots"); fs.mkdirSync(OUT, { recursive: true });
let fail = 0, n = 0;
const check = (name, ok, info = "") => { n++; if (!ok) fail++; console.log(`${ok ? "✓" : "✗"} ${name}${info ? " — " + info : ""}`); };

const page$ = (model, effort) => `<!doctype html><html><head><meta charset="utf-8"><title>Claude</title><style>body{margin:0;background:#faf9f5;font-family:sans-serif}fieldset{position:fixed;left:50%;transform:translateX(-50%);bottom:20px;width:720px;border:1px solid #ccc;border-radius:16px;background:#fff;padding:12px}.ProseMirror{min-height:48px;outline:none}.bar{display:flex;gap:8px;margin-top:8px}</style></head><body><main></main><fieldset><div class="ProseMirror" contenteditable="true" role="textbox"></div><div class="bar"><button type="button">${model}</button><button type="button">${effort}</button><button type="button" id="send">Gönder</button></div></fieldset></body></html>`;

async function run({ ext, org, usage, shots = {} }) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "tf-")), { channel: "chromium", headless: true, locale: "tr-TR", viewport: { width: 1280, height: 860 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--proxy-server=127.0.0.1:9", "--lang=tr-TR"] });
  const errors = []; let cur = ["Opus 5.6", "Orta"];
  await ctx.route("https://claude.ai/**", (route) => {
    const u = new URL(route.request().url()), json = (o) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    if (u.pathname === "/api/organizations") return json([{ uuid: "org1", ...org }]);
    if (u.pathname === "/api/organizations/org1/usage") return json(usage);
    if (u.pathname.startsWith("/api/")) return json({});
    return route.fulfill({ status: 200, contentType: "text/html", body: page$(...cur) });
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 }), id = sw.url().split("/")[2];
  let w = null; for (let t = 0; t < 80 && !w; t++) { w = ctx.pages().find((p) => p.url().includes("/popup/welcome.html")); if (!w) await new Promise((r) => setTimeout(r, 100)); }
  await w.waitForSelector("#accept:not(:empty)"); await w.click("#accept"); await w.waitForTimeout(600).catch(() => {});
  const ask = async (model, effort, text) => {
    cur = [model, effort];
    const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto("https://claude.ai/new");
    await p.waitForFunction(() => document.querySelector("[data-token-forecast]")?.shadowRoot?.querySelector(".head")?.textContent, null, { timeout: 15000 });
    if (text) { await p.click(".ProseMirror"); await p.keyboard.type(text.slice(0, 40)); await p.keyboard.insertText(text.slice(40)); await p.waitForFunction(() => document.querySelector("[data-token-forecast]").shadowRoot.querySelector(".head").textContent.startsWith("≈"), null, { timeout: 6000 }); }
    await p.waitForTimeout(700);
    await p.evaluate(() => document.querySelector("[data-token-forecast]").shadowRoot.querySelector(".pill").click()); await p.waitForTimeout(400);
    const txt = await p.evaluate(() => { const s = document.querySelector("[data-token-forecast]").shadowRoot, g = (q) => s.querySelector(q)?.innerText || ""; return { pill: g(".head") + "\n" + (s.querySelector(".pill")?.textContent || ""), all: s.querySelector(".pill").textContent + "\n" + g(".card") + "\n" + g(".banner") }; });
    if (shots[model]) await p.screenshot({ path: path.join(OUT, shots[model]) });
    await p.close(); return txt;
  };
  return { ctx, sw, id, ask, errors };
}
const pctOf = (s) => Number((s.match(/≈\s*%?([\d.,]+)/) || [])[1]?.replace(",", "."));
const iso = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const USAGE = { five_hour: { utilization: 19, resets_at: iso(3) }, seven_day: { utilization: 17, resets_at: iso(72) } };
const PRO = { capabilities: ["chat", "claude_pro"], rate_limit_tier: "default_claude_ai" };
const Q = "Şu Python fonksiyonundaki hatayı bul ve düzelt, sonra birim testlerini de yaz ve nedenini açıkla: " + "def topla(liste, sinir): return sum(x for x in liste if x < sinir) ".repeat(4500); // uzun: yüzde yuvarlaması oranı bozmasın

const K = "Kuantum tünellemenin fiziksel nedenini ayrıntılı ve örneklerle açıkla";

(async () => {
  const off = extCopy(), on = extCopy(0, 4102444800000);
  // A) Kampanya yok
  let a = await run({ ext: off, org: PRO, usage: USAGE });
  const o56 = await a.ask("Opus 5.6", "Orta", Q), s56 = await a.ask("Sonnet 5.6", "Orta", Q), kO = await a.ask("Sonnet 5.6", "Orta", K), kM = await a.ask("Sonnet 5.6", "Maks", K), o55 = await a.ask("Opus 5.5", "Orta", Q);
  check("Opus 5.6 ve Sonnet 5.6 tanınır, sayı gösterilir", pctOf(o56.pill) > 0 && pctOf(s56.pill) > 0 && /Opus 5\.6/.test(o56.all) && /Sonnet 5\.6/.test(s56.all), `${o56.pill.split("\n")[0]} / ${s56.pill.split("\n")[0]}`);
  check("Opus 5.6, Sonnet 5.6'nın 2 katı (token fiyatı $4 / $2)", Math.abs(pctOf(o56.pill) / pctOf(s56.pill) - 2) < 0.12, (pctOf(o56.pill) / pctOf(s56.pill)).toFixed(2));
  check("Opus 5.5 ile Opus 5.6 aynı effort'ta aynı tahmin", pctOf(o55.pill) === pctOf(o56.pill));
  check("Maks. effort tahmini belirgin yükseltir", pctOf(kM.pill) / pctOf(kO.pill) > 2.2, `${pctOf(kO.pill)} → ${pctOf(kM.pill)}`);
  check("kampanya yokken satırı yok", !/kampanya/i.test(o56.all));
  await a.ctx.close();
  // B) Kampanya var
  let b = await run({ ext: on, org: PRO, usage: USAGE, shots: { "Opus 5.6": "56-kampanya.png" } });
  const p56 = await b.ask("Opus 5.6", "Orta", Q), n55 = await b.ask("Sonnet 5.5", "Orta", Q);
  check("kampanyada tahmin yarıya iner", Math.abs(pctOf(o56.pill) / pctOf(p56.pill) - 2) < 0.12, `${pctOf(o56.pill)} → ${pctOf(p56.pill)}`);
  check("kampanya satırı ve bitiş tarihi görünür", /Tatil kampanyası/.test(p56.all) && !/\$1/.test(p56.all), (p56.all.match(/.*Tatil kampanyası.*/) || [""])[0]);
  check("Sonnet 5.5 seçiliyken Sonnet 5.6 ipucu", /Sonnet 5\.5 yerine Sonnet 5\.6/.test(n55.all), (n55.all.match(/.*yerine.*/) || [""])[0]);
  const pop = await b.ctx.newPage(); await pop.goto(`chrome-extension://${b.id}/popup/popup.html`); await pop.waitForTimeout(700);
  const race = await pop.evaluate(async (u) => {
    const r5 = Math.floor(Date.parse(u.five_hour.resets_at) / 1000), r7 = Math.floor(Date.parse(u.seven_day.resets_at) / 1000), S = (m) => chrome.runtime.sendMessage(m), pct = async () => (await chrome.storage.local.get("usage")).usage.fiveHour.pct;
    const t0 = Date.now(); await new Promise((r) => setTimeout(r, 30));
    await S({ type: "usage:sse", messageLimit: { type: "within_limit", windows: { "5h": { status: "within_limit", resets_at: r5, utilization: 0.27 }, "7d": { status: "within_limit", resets_at: r7, utilization: 0.18 } } } });
    const a = await pct(); await S({ type: "usage:report", raw: u, at: t0 }); const b = await pct(); // eski okuma geç geldi
    await S({ type: "usage:report", raw: u, at: Date.now() }); return [a, b, await pct()];
  }, USAGE);
  check("gecikmiş okuma akıştan gelen yeni değeri ezmez, yeni okuma yazılır", race.join() === "27,27,19", race.join(" → "));
  check("pencerede de kampanya notu", await pop.locator("[data-promo]").count() === 1);
  check("sayfa hatası yok", !b.errors.length && !a.errors.length, b.errors[0] || "");
  await b.ctx.close();
  // C) Ücretsiz plan: kampanya kapsam dışı
  let c = await run({ ext: on, org: { capabilities: ["chat"] }, usage: USAGE });
  const fr = await c.ask("Sonnet 5.6", "Orta", Q);
  check("Ücretsiz planda kampanya uygulanmaz", !/kampanya/i.test(fr.all) && pctOf(fr.pill) > 0, fr.pill.split("\n")[0]);
  await c.ctx.close();
  // D) Doğrulanmış Ultra: 5 saatlik pencere yok
  let d = await run({ ext: off, org: { capabilities: ["chat", "claude_max"], rate_limit_tier: "default_claude_max_20x" }, usage: { five_hour: null, seven_day: { utilization: 41, resets_at: iso(72) } }, shots: { "Opus 5.6": "56-ultra.png" } });
  const ul = await d.ask("Opus 5.6", "Yüksek", Q), idle = await d.ask("Sonnet 5.6", "Orta", "");
  check("Ultra: yüzde haftalık limite göre", /haftalık limitin/.test(ul.pill) && /haftalık limitinin/.test(ul.all) && !/5 saatlik limit/.test(ul.pill), ul.pill.replace(/\n/g, " · "));
  check("Ultra: boş kutuda haftalık kullanım", /41/.test(idle.all) && /Haftalık limit/.test(idle.all));
  const badge = await d.sw.evaluate(() => chrome.action.getBadgeText({}));
  check("Ultra: rozet haftalık yüzdeyi gösterir", badge === "41", badge);
  const pd = await d.ctx.newPage(); await pd.goto(`chrome-extension://${d.id}/popup/popup.html`); await pd.waitForTimeout(700); await pd.screenshot({ path: path.join(OUT, "56-ultra-pencere.png") });
  check("Ultra: pencerede haftalık limit var, 5 saatlik yok", /Haftalık limit/.test(await pd.innerText("#limits")) && !/5 saatlik/.test(await pd.innerText("#limits")));
  await d.ctx.close();
  console.log(`\n${n - fail}/${n} geçti`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
