// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Tarayıcıda: gerçek bir kullanım yedeğinden (22.12.2026) çıkan durumlar.
//  - Hesapta önce ücretsiz, sonra Team kuruluşu var; sayfa Team'i kullanıyor.
//  - Araç kullanan, uzun süren cevap (eskiden 10. dakikada bırakılıyordu). süre sınırı test kopyasında 6 saniyeye indirilir.
//  - Claude yazarken yeni mesaj yazılıyor: tahmin, cevabın bitmesini beklememeli.
//  - Claude Code'un web sayfası (/code) sohbet değildir: hap çıkmaz.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS ||= "1";
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), os = require("os");
const extCopy = require("./ext-copy.cjs");
let fail = 0, n = 0;
const check = (name, ok, info = "") => { n++; if (!ok) fail++; console.log(`${ok ? "✓" : "✗"} ${name}${info ? " — " + info : ""}`); };
const FREE = "11111111-0000-4000-8000-000000000000", TEAM = "22222222-0000-4000-8000-000000000000", CONV = "33333333-0000-4000-8000-000000000000";
const iso = (ms) => new Date(ms).toISOString(), H = 3600e3, R5 = Date.now() + 3 * H, R7 = Date.now() + 72 * H;
const TOOL = "satır: ölçüm değeri ve açıklaması\n".repeat(3000), CODE = "x = 1\n".repeat(1500);

const page$ = `<!doctype html><html><head><meta charset="utf-8"><title>Claude</title><style>fieldset{position:fixed;bottom:20px;left:200px;width:720px}.ProseMirror{min-height:40px;border:1px solid #ccc}</style></head><body><main id="m"></main>
<fieldset><div class="ProseMirror" contenteditable="true" data-testid="chat-input"></div><button>Opus 5.6</button><button>Orta</button><button id="send" aria-label="Send">Gönder</button></fieldset>
<script>
fetch("/api/organizations/${TEAM}/projects?limit=30");
const box = document.querySelector(".ProseMirror");
document.querySelector("#send").addEventListener("click", () => {
  const t = box.innerText, m = document.querySelector("#m"); box.innerHTML = "";
  m.insertAdjacentHTML("beforeend", '<div data-testid="user-message"></div>'); m.lastElementChild.textContent = t;
  const a = document.createElement("div"); a.className = "font-claude-response"; a.setAttribute("data-is-streaming", "true"); m.append(a);
  let i = 0; const h = setInterval(() => { a.textContent += " adım " + (++i); if (i >= 80) { clearInterval(h); a.setAttribute("data-is-streaming", "false"); fetch("/api/bitti"); } }, 150);
});
</script></body></html>`;

(async () => {
  const ext = extCopy(), cj = path.join(ext, "content/content.js"), src = fs.readFileSync(cj, "utf8");
  const cut = src.replace(/(= ?)10 ?\* ?(?:60000|6e4)(, ?[\w$]+ ?= ?3 ?\* ?(?:3600e3|36e5))/, (_, a, b) => a + "6000" + b); if (cut === src) throw new Error("TURN_IDLE_MS bulunamadı"); fs.writeFileSync(cj, cut); // kaynakta da küçültülmüş pakette de bulunur
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "tf-")), { channel: "chromium", headless: true, locale: "tr-TR", viewport: { width: 1280, height: 860 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--proxy-server=127.0.0.1:9", "--no-sandbox"] });
  let done = false, sentAt = 0;
  await ctx.route("https://claude.ai/**", (route) => {
    const u = new URL(route.request().url()), json = (o) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    if (u.pathname === "/api/bitti") { done = true; return json({}); }
    if (u.pathname === "/api/organizations") return json([{ uuid: FREE, capabilities: ["chat"] }, { uuid: TEAM, capabilities: ["chat"], raven_type: "team" }]);
    if (u.pathname === `/api/organizations/${FREE}/usage`) return json({ five_hour: null, seven_day: null });
    if (u.pathname === `/api/organizations/${TEAM}/usage`) return json({ five_hour: { utilization: done ? 41 : 30, resets_at: iso(R5) }, seven_day: { utilization: done ? 9 : 7, resets_at: iso(R7) } });
    if (u.pathname.includes("/chat_conversations/")) return json({ chat_messages: [
      { uuid: "a", sender: "human", content: [{ type: "text", text: "Merhaba" }], created_at: iso(Date.now() - 120000) }, { uuid: "b", sender: "assistant", content: [{ type: "text", text: "Merhaba, nasıl yardımcı olayım?" }], created_at: iso(Date.now() - 100000) },
      ...(done ? [{ uuid: "c", sender: "human", content: [{ type: "text", text: "yap" }], created_at: iso(sentAt) }, { uuid: "d", sender: "assistant", created_at: iso(Date.now()), content: [{ type: "tool_use", name: "bash", input: { command: CODE } }, { type: "tool_result", content: [{ type: "text", text: TOOL }] }, { type: "text", text: "Bitti." }] }] : [])] });
    if (u.pathname.startsWith("/api/")) return json({});
    return route.fulfill({ status: 200, contentType: "text/html", body: page$ });
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
  let w = null; for (let t = 0; t < 80 && !w; t++) { w = ctx.pages().find((p) => p.url().includes("/popup/welcome.html")); if (!w) await new Promise((r) => setTimeout(r, 100)); }
  await w.waitForSelector("#accept:not(:empty)"); await w.click("#accept"); await w.waitForTimeout(600).catch(() => {});
  const store = (k) => sw.evaluate((k) => chrome.storage.local.get(k), k);
  const p = await ctx.newPage(), errors = []; p.on("pageerror", (e) => errors.push(String(e)));
  const head = () => p.evaluate(() => document.querySelector("[data-token-forecast]")?.shadowRoot?.querySelector(".head")?.textContent || "");
  await p.goto(`https://claude.ai/chat/${CONV}`);
  await p.waitForFunction(() => document.querySelector("[data-token-forecast]")?.shadowRoot?.querySelector(".head")?.textContent, null, { timeout: 15000 });
  await p.waitForTimeout(1500);
  const s0 = await store(["tier", "orgId", "usage"]);
  check("sayfanın kullandığı Team kuruluşu seçildi (listede önce ücretsiz var)", s0.tier === "claude_team" && s0.orgId === TEAM, `${s0.tier}`);
  check("kullanım Team'den okundu", s0.usage?.fiveHour?.pct === 30, String(s0.usage?.fiveHour?.pct));

  await p.click(".ProseMirror"); await p.keyboard.type("Bu klasördeki verileri incele ve raporu hazırla"); await p.waitForTimeout(900);
  sentAt = Date.now(); await p.click("#send");
  // Claude yazarken yeni taslak
  await p.waitForTimeout(1500); await p.click(".ProseMirror"); await p.keyboard.type("Kuantum tünelleme nedir"); const t0 = Date.now();
  await p.waitForFunction(() => document.querySelector("[data-token-forecast]").shadowRoot.querySelector(".head").textContent.startsWith("≈"), null, { timeout: 15000 }).catch(() => {});
  const took = Date.now() - t0;
  check("Claude yazarken yeni mesajın tahmini 2 saniyeden kısa sürede gelir", /^≈/.test(await head()) && !done && took < 2000, `${took} ms`);
  await p.keyboard.press("Control+A"); await p.keyboard.press("Delete");

  // 12 sn süren cevap (sınır 6 sn): bitene kadar beklenir, sonra ölçülür
  for (let i = 0; i < 60 && !((await store("calib")).calib?.log?.length); i++) await p.waitForTimeout(1000);
  const { calib, sends, trace } = await store(["calib", "sends", "trace"]), e = calib?.log?.[0], s = sends?.[0];
  check("uzun cevap ölçüldü (%30 → %41)", e?.accepted === true && e.delta === 11 && s?.d === 11 && s?.dw === 2, JSON.stringify(e || trace?.slice(-3)));
  check("cevap uzunluğuna araca yazdırılan kod da girdi", e?.out > 2500, String(e?.out));
  check("araçların okuttuğu metin maliyete girdi", e?.cost > 4 * (5 * e?.out + 15000), String(Math.round(e?.cost || 0)));
  check("limit katsayısı Team planına yazıldı", extCopy.kn(calib, "claude_team") === 1);

  await p.goto("https://claude.ai/code/session_x"); await p.waitForTimeout(2500);
  check("Claude Code sayfasında tahmin gösterilmez", !/^≈/.test(await head()));
  check("sayfa hatası yok", !errors.length, errors[0] || "");
  await ctx.close();
  console.log(`\n${n - fail}/${n} geçti`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
