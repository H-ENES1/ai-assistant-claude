// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Tarayıcıda: ÜCRETSİZ plan ve claude.ai'nin yeni arayüzü. /usage bütün alanları boş döndürür; yüzde yalnızca cevap akışındaki
// (StreamTimeline) küçük bir protobuf çerçevesinde gelir. İki aktarım biçimi denenir: ikili Connect ve base64 SSE.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS ||= "1";
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), os = require("os");
const extCopy = require("./ext-copy.cjs");
let fail = 0, n = 0;
const check = (name, ok, info = "") => { n++; if (!ok) fail++; console.log(`${ok ? "✓" : "✗"} ${name}${info ? " — " + info : ""}`); };
const ORG = "11111111-0000-4000-8000-000000000000", CONV = "33333333-0000-4000-8000-000000000000";
const T0 = Math.floor(Date.now() / 1000), R7 = T0 + 72 * 3600;

// ---- küçük protobuf yazıcı ----
const vi = (x) => { const o = []; do { let b = x % 128; x = Math.floor(x / 128); if (x) b += 128; o.push(b); } while (x); return Buffer.from(o); };
const len = (f, b) => Buffer.concat([vi(f * 8 + 2), vi(b.length), b]), int = (f, x) => Buffer.concat([vi(f * 8), vi(x)]);
const dbl = (f, x) => { const b = Buffer.alloc(8); b.writeDoubleLE(x); return Buffer.concat([vi(f * 8 + 1), b]); };
const win = (label, u, reset) => len(2, Buffer.concat([len(1, Buffer.from(label)), len(2, Buffer.concat([int(1, 1), len(3, int(1, reset)), ...(u ? [dbl(4, u)] : [])]))]));
const limitMsg = (u5, u7, r5) => len(3, len(5, Buffer.concat([win("5h", u5, r5), win("7d", u7, R7)])));
const frame = (flag, b) => { const h = Buffer.alloc(5); h[0] = flag; h.writeUInt32BE(b.length, 1); return Buffer.concat([h, b]); };
const junk = (k) => Buffer.from(Array.from({ length: k }, (_, i) => (i * 37 + 11) % 256));
const frames = (u5, u7, r5) => [frame(1, junk(9000)), frame(0, len(1, Buffer.from("5h içeren ama limit olmayan metin 7d"))), frame(1, junk(40000)), frame(0, limitMsg(u5, u7, r5)), frame(2, Buffer.from("{}"))];
const body = (fs$, sse) => (sse ? Buffer.from(fs$.map((f) => `event: message\ndata: ${f.toString("base64")}\n\n`).join("")) : Buffer.concat(fs$));

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Claude</title><style>fieldset{position:fixed;bottom:20px;left:200px;width:720px}.ProseMirror{min-height:40px;border:1px solid #ccc}</style></head><body><main id="m"></main>
<fieldset><div class="ProseMirror" contenteditable="true" data-testid="chat-input"></div><button>Sonnet 5.6</button><button>Orta</button><button id="send" aria-label="Send">Gönder</button></fieldset>
<script>
fetch("/api/organizations/${ORG}/projects?limit=30");
const RPC = "/claudeai-rpc/anthropic.bard.api.v1alpha.ConversationService/", box = document.querySelector(".ProseMirror");
document.querySelector("#send").addEventListener("click", async () => {
  const t = box.innerText, m = document.querySelector("#m"); box.innerHTML = "";
  m.insertAdjacentHTML("beforeend", '<div data-testid="user-message"></div>'); m.lastElementChild.textContent = t;
  const a = document.createElement("div"); a.className = "font-claude-response"; a.setAttribute("data-is-streaming", "true"); m.append(a);
  await fetch(RPC + "PerformAction", { method: "POST", body: "x" });
  let i = 0; const h = setInterval(async () => { a.textContent += " kelime " + (++i); if (i < 12) return; clearInterval(h);
    const r = await fetch(RPC + "StreamTimeline", { method: "POST", body: "y" }); window.__len = (await r.arrayBuffer()).byteLength; a.setAttribute("data-is-streaming", "false"); }, 120);
});
</script></body></html>`;

(async () => {
  const ext = extCopy();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "tf-")), { channel: "chromium", headless: true, locale: "tr-TR", viewport: { width: 1280, height: 860 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--proxy-server=127.0.0.1:9", "--no-sandbox"] });
  const r5 = T0 + 5 * 3600 - 60, steps = [[0.04, 0, r5, false], [0.09, 0.01, r5, true], [0.04, 0, r5, true], [0.62, 0.03, r5, true]]; let k = 0, sentLen = 0;
  await ctx.route("https://claude.ai/**", (route) => {
    const u = new URL(route.request().url()), json = (o) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    if (u.pathname.endsWith("/StreamTimeline")) { const [a, b, r, sse] = steps[Math.min(k++, steps.length - 1)], bd = body(frames(a, b, r), sse); sentLen = bd.length; return route.fulfill({ status: 200, contentType: sse ? "text/event-stream" : "application/connect+proto", body: bd }); }
    if (u.pathname === "/api/organizations") return json([{ uuid: ORG, capabilities: ["chat"] }]);
    if (u.pathname.endsWith("/usage")) return json({ five_hour: null, seven_day: null, seven_day_opus: null });
    if (u.pathname.startsWith("/api/") || u.pathname.startsWith("/claudeai-rpc/")) return json({});
    return route.fulfill({ status: 200, contentType: "text/html", body: html });
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
  let w = null; for (let t = 0; t < 80 && !w; t++) { w = ctx.pages().find((p) => p.url().includes("/popup/welcome.html")); if (!w) await new Promise((r) => setTimeout(r, 100)); }
  await w.waitForSelector("#accept:not(:empty)"); await w.click("#accept"); await w.waitForTimeout(600).catch(() => {});
  const store = (key) => sw.evaluate((x) => chrome.storage.local.get(x), key);
  const p = await ctx.newPage(), errors = []; p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(`https://claude.ai/chat/${CONV}`); await p.waitForTimeout(3500); // kanca "enable" komutunu 2,5 sn'de alır
  const s0 = await store(["tier", "usage"]);
  check("plan Ücretsiz okundu, başta yüzde yok", s0.tier === "claude_free" && !s0.usage?.fiveHour, `${s0.tier}`);
  const say = async (t) => { await p.click(".ProseMirror"); await p.keyboard.type(t); await p.waitForTimeout(700); await p.click("#send"); };
  const waitLog = async (m) => { for (let i = 0; i < 40 && ((await store("calib")).calib?.log?.length || 0) < m; i++) await p.waitForTimeout(700); return store(["calib", "usage", "sends", "trace", "usageMeta"]); };

  await say("Bana suyun kaldırma kuvvetini açıkla");
  let s = await waitLog(1);
  check("ilk cevaptan sonra yüzde akıştan okundu (ikili Connect çerçevesi)", s.usage?.fiveHour?.pct === 4 && s.usage?.sevenDay?.pct === 0, JSON.stringify(s.usage));
  check("sayfa cevabı eksiksiz aldı", (await p.evaluate(() => window.__len)) === sentLen);
  let e = s.calib?.log?.[0];
  check("yeni başlayan pencere: ilk mesaj %0 → %4 olarak ölçüldü", e?.accepted === true && e.delta === 4, JSON.stringify(e || s.trace?.slice(-4)));
  await say("Peki neden gemiler batmaz");
  s = await waitLog(2); e = s.calib?.log?.[1];
  check("ikinci mesaj %4 → %9 (base64 SSE çerçevesi)", s.usage?.fiveHour?.pct === 9 && e?.delta === 5, JSON.stringify(e || s.trace?.slice(-4)));
  check("limit katsayısı Ücretsiz plana yazıldı", s.calib?.k?.claude_free?.session?.n === 2);
  await say("Teşekkürler");
  await p.waitForTimeout(9000); s = await store(["usage", "usageMeta"]);
  check("yeniden oynatılan eski değer yenisini geri almaz", s.usage?.fiveHour?.pct === 9, String(s.usage?.fiveHour?.pct));
  // 40 dakikada %9 → %62: "bu hızla ~X'te dolar"
  await sw.evaluate((r) => { self.__n = []; const c = chrome.notifications.create; chrome.notifications.create = (id, o) => { self.__n.push(o.title + " | " + o.message); }; return chrome.storage.local.get("usageHist").then(({ usageHist }) => chrome.storage.local.set({ usageHist: [{ at: Date.now() - 40 * 60000, p5: 9, r5: r, p7: 1 }, ...(usageHist || []).slice(-1)] })); }, r5 * 1000);
  await say("Uzun bir rapor yaz"); await waitLog(4);
  const notes = await sw.evaluate(() => self.__n);
  check("hız bildirimi: dolum saatini söyler", notes.length === 1 && /%62/.test(notes[0]) && /dolma saati ≈ \d\d[:.]\d\d/.test(notes[0]), JSON.stringify(notes));
  const lg = (await store("sends")).sends.at(-1); check("cevap süreleri kaydedildi", lg.t1 >= 0 && lg.t2 >= lg.t1, `${lg.t1} / ${lg.t2} sn`);
  const id = sw.url().split("/")[2], pop = await ctx.newPage(); await pop.goto(`chrome-extension://${id}/popup/popup.html`); await pop.waitForTimeout(900);
  const txt = await pop.evaluate(() => document.querySelector("#limits").innerText);
  check("pencerede kalan limit ve plan görünür", /%62/.test(txt) && /Free/.test(txt), txt.replace(/\n+/g, " · ").slice(0, 120));
  check("sayfa hatası yok", !errors.length, errors[0] || "");
  await ctx.close();
  console.log(`\n${n - fail}/${n} geçti`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
