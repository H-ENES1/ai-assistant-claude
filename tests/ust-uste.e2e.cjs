// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Tarayıcıda: Claude cevap yazarken yeni mesaj gönderilirse ikisi tek ölçüm sayılır (0.17).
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
  const cut = src.replace("TURN_IDLE_MS = 10 * 60000", "TURN_IDLE_MS = 6000"); if (cut === src) throw new Error("TURN_IDLE_MS bulunamadı"); fs.writeFileSync(cj, cut);
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "tf-")), { channel: "chromium", headless: true, locale: "tr-TR", viewport: { width: 1280, height: 860 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--no-sandbox"] });
  let done = 0, sentAt = 0, second = 0;
  await ctx.route("https://claude.ai/**", (route) => {
    const u = new URL(route.request().url()), json = (o) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
    if (u.pathname === "/api/bitti") { done++; return json({}); }
    if (u.pathname === "/api/organizations") return json([{ uuid: FREE, capabilities: ["chat"] }, { uuid: TEAM, capabilities: ["chat"], raven_type: "team" }]);
    if (u.pathname === `/api/organizations/${FREE}/usage`) return json({ five_hour: null, seven_day: null });
    if (u.pathname === `/api/organizations/${TEAM}/usage`) return json({ five_hour: { utilization: done >= 2 ? 41 : 30, resets_at: iso(R5) }, seven_day: { utilization: done >= 2 ? 9 : 7, resets_at: iso(R7) } });
    if (u.pathname.includes("/chat_conversations/")) return json({ chat_messages: [
      { uuid: "a", sender: "human", content: [{ type: "text", text: "Merhaba" }], created_at: iso(Date.now() - 120000) }, { uuid: "b", sender: "assistant", content: [{ type: "text", text: "Merhaba, nasıl yardımcı olayım?" }], created_at: iso(Date.now() - 100000) },
      ...(done >= 2 ? [[sentAt, "c"], [second, "e"]].flatMap(([at, id]) => [{ uuid: id, sender: "human", content: [{ type: "text", text: "yap" }], created_at: iso(at) }, { uuid: id + "2", sender: "assistant", created_at: iso(at + 1500), content: [{ type: "tool_use", name: "bash", input: { command: CODE } }, { type: "tool_result", content: [{ type: "text", text: TOOL }] }, { type: "text", text: "Bitti." }] }]) : [])] });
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

  // Claude ilk mesajı cevaplarken ikinci mesaj gönderilir: eskiden ilk mesajın ölçümü atılıyor, harcaması ikincinin üstüne kalıyordu
  await p.click(".ProseMirror"); await p.keyboard.type("Bu klasördeki verileri incele ve raporu hazırla"); await p.waitForTimeout(900);
  sentAt = Date.now(); await p.click("#send"); await p.waitForTimeout(3000);
  await p.click(".ProseMirror"); await p.keyboard.type("Bir de grafikleri büyüt lütfen"); await p.waitForTimeout(900); second = Date.now(); await p.click("#send");
  for (let i = 0; i < 70 && !((await store("calib")).calib?.log?.length); i++) await p.waitForTimeout(1000);
  await p.waitForTimeout(1500);
  const { calib, sends, trace } = await store(["calib", "sends", "trace"]), e = calib?.log?.[0];
  check("iki mesaj tek ölçüm oldu (%30 → %41)", calib?.log?.length === 1 && e?.accepted === true && e.delta === 11, JSON.stringify(e || trace?.slice(-4)));
  check("maliyet iki cevabın ve araç girdisinin toplamı", e?.out > 2 * 2500 && e?.cost > 4 * (5 * e?.out + 2 * 15000), `${e?.out} token, ${Math.round(e?.cost || 0)} birim`);
  check("limit katsayısı bir ölçüm öğrendi", calib?.k?.claude_team?.session?.n === 1 && calib?.k?.claude_team?.weekly?.n === 1);
  check("birleşik ölçümden cevap uzunluğu öğrenilmedi (kesilen cevap kısa görünür)", Object.keys(calib?.out?.types || {}).length === 0);
  check("iki gönderim de kayıtta, ölçülen fark hiçbirine tek başına yazılmadı", sends?.length === 2 && sends.every((x) => !Number.isFinite(x.d)), JSON.stringify(sends?.map((x) => x.d ?? null)));
  check("'superseded' diye atlanan ölçüm yok", !(trace || []).some((x) => x.info?.reason === "superseded"));
  check("sayfa hatası yok", !errors.length, errors[0] || "");
  await ctx.close();
  console.log(`\n${n - fail}/${n} geçti`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
