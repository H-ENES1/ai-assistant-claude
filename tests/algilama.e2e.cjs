// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Tarayıcıda gönderim algılama: neyin yeni mesaj SAYILMAMASI gerektiği (eski sohbet açmak, yukarı kaydırmak) ve kolay kaçan
// gerçek gönderimler (aynı metni art arda, düzenlenip yeniden gönderilen mesaj). Ayrıca: sohbet okuması bir kez başarısız
// olursa yeniden denenir; eklenti güncellenince eski sayfada bayat hap kalmaz.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS ||= "1";
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs"), os = require("os");
const extCopy = require("./ext-copy.cjs");
let fail = 0, n = 0;
const check = (name, ok, info = "") => { n++; if (!ok) fail++; console.log(`${ok ? "✓" : "✗"} ${name}${info ? " — " + info : ""}`); };
const ORG = "22222222-0000-4000-8000-000000000000", A = "aaaaaaaa-0000-4000-8000-000000000000", B = "bbbbbbbb-0000-4000-8000-000000000000", C = "cccccccc-0000-4000-8000-000000000000", H = 3600e3;
const iso = (ms) => new Date(ms).toISOString(), R5 = Date.now() + 3 * H, R7 = Date.now() + 72 * H;
const OLD = { [A]: ["Merhaba, bana biraz yardım eder misin?", "İkinci sorum da buydu işte"], [B]: ["Dünkü toplantının notlarını özetler misin lütfen?"] };

// Tek sayfalık uygulama: kenar çubuğundan sohbet değişir, eski mesajlar kaydırınca sayfadan kaldırılır (claude.ai uzun sohbette böyle yapar)
const page$ = `<!doctype html><html><head><meta charset="utf-8"><title>Claude</title><style>fieldset{position:fixed;bottom:20px;left:200px;width:720px}.ProseMirror{min-height:40px;border:1px solid #ccc}</style></head><body>
<nav><a id="toA">A</a> <a id="toB">B</a> <a id="toNew">yeni</a></nav><main id="m"></main>
<fieldset><div class="ProseMirror" contenteditable="true"></div><button id="mdl">Opus 5.6</button><button>Orta</button><button id="send" aria-label="Send">Gönder</button></fieldset>
<script>
const OLD = ${JSON.stringify(OLD)}, box = document.querySelector(".ProseMirror"), m = document.querySelector("#m");
const user = (t) => { const d = document.createElement("div"); d.dataset.testid = "user-message"; d.textContent = t; m.append(d); return d; };
const reply = (t, s) => { const d = document.createElement("div"); d.className = "font-claude-response"; d.setAttribute("data-is-streaming", String(!!s)); d.textContent = t; m.append(d); return d; };
function draw() { m.innerHTML = ""; const id = (location.pathname.match(/chat\\/([^/]+)/) || [])[1]; for (const t of OLD[id] || []) { user(t); reply("Tabii, hemen bakıyorum. İşte cevabım."); } }
function go(p) { history.pushState({}, "", p); draw(); }
toA.onclick = () => go("/chat/${A}"); toB.onclick = () => go("/chat/${B}"); toNew.onclick = () => go("/new");
window.answer = () => { const a = reply("", true); let i = 0; const h = setInterval(() => { a.textContent += " kelime " + (++i); if (i >= 8) { clearInterval(h); a.setAttribute("data-is-streaming", "false"); fetch("/api/bitti"); } }, 120); };
window.sendText = (t) => { box.innerHTML = ""; if (!/chat/.test(location.pathname)) history.pushState({}, "", "/chat/${A}"); user(t); fetch("/api/gonderildi"); setTimeout(window.answer, 300); };
send.onclick = () => (window.viaFetch ? sendFetch : sendText)(box.innerText);
// Gönderimi sayfanın kendi isteğiyle yapan sürüm: kutu, istekten ÖNCE boşalır ve adres değişir (kanca isteği görür)
window.sendFetch = async (t) => { box.innerHTML = ""; history.pushState({}, "", "/chat/${C}"); m.innerHTML = ""; user(t);
  const r = await fetch("/api/organizations/${ORG}/chat_conversations/${C}/completion", { method: "POST", body: JSON.stringify({ prompt: t }) }); await r.text(); reply("Cevap burada."); };
// Bir mesajı düzenleyip yeniden gönderme: o mesajdan sonrası kalkar, yeni metinle yeniden çizilir
window.edit = (i, t) => { const us = [...m.querySelectorAll('[data-testid="user-message"]')]; let x = us[i]; while (x) { const nx = x.nextSibling; x.remove(); x = nx; } user(t); fetch("/api/gonderildi"); setTimeout(window.answer, 300); };
window.scrollUp = () => { window.kept = [...m.children].slice(2); window.kept.forEach((x) => x.remove()); };
window.scrollDown = () => { m.append(...window.kept); };
draw();
</script></body></html>`;

(async () => {
  const ext = extCopy();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "tf-")), { channel: "chromium", headless: true, locale: "tr-TR", viewport: { width: 1280, height: 860 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--proxy-server=127.0.0.1:9", "--no-sandbox"] });
  let sent = 0, done = 0, convCalls = 0, convFail = 1;
  await ctx.route("https://claude.ai/**", (route) => {
    const u = new URL(route.request().url()), json = (o, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(o) });
    if (u.pathname === "/api/gonderildi") { sent++; return json({}); }
    if (u.pathname === "/api/bitti") { done++; return json({}); }
    if (u.pathname === "/api/organizations") return json([{ uuid: ORG, capabilities: ["chat", "claude_pro"] }]);
    if (u.pathname === `/api/organizations/${ORG}/usage`) return json({ five_hour: { utilization: 20 + 2 * done, resets_at: iso(R5) }, seven_day: { utilization: 7, resets_at: iso(R7) } });
    if (u.pathname.includes("/chat_conversations/")) {
      convCalls++;
      if (convFail > 0) { convFail--; return json({}, 500); }
      const old = Date.now() - 26 * H, list = [];
      (OLD[u.pathname.split("/").pop()] || []).forEach((t, i) => list.push({ uuid: "h" + i, sender: "human", content: [{ type: "text", text: t }], created_at: iso(old + i * 60000) }, { uuid: "a" + i, sender: "assistant", content: [{ type: "text", text: "Tabii, hemen bakıyorum." }], created_at: iso(old + i * 60000 + 9000) }));
      if (sent) list.push({ uuid: "x", sender: "human", content: [{ type: "text", text: "son" }], created_at: iso(Date.now() - 4000) }, { uuid: "y", sender: "assistant", content: [{ type: "text", text: "kelime ".repeat(12) }], created_at: iso(Date.now() - 1000) });
      return json({ chat_messages: list });
    }
    if (u.pathname.endsWith("/completion")) { done++; const ev = (type, d) => `event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`; return route.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: ev("message_start", { message: { model: "claude-opus-5-6" } }) + ev("content_block_delta", { delta: { type: "text_delta", text: "The weather is lovely today." } }) + ev("message_stop", {}) }); }
    if (u.pathname.startsWith("/api/")) return json({});
    return route.fulfill({ status: 200, contentType: "text/html", body: page$ });
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
  let w = null; for (let t = 0; t < 80 && !w; t++) { w = ctx.pages().find((p) => p.url().includes("/popup/welcome.html")); if (!w) await new Promise((r) => setTimeout(r, 100)); }
  await w.waitForSelector("#accept:not(:empty)"); await w.click("#accept"); await w.waitForTimeout(600).catch(() => {});
  const store = (k) => sw.evaluate((k) => chrome.storage.local.get(k), k);
  const p = await ctx.newPage(), errors = []; p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(`https://claude.ai/chat/${A}`);
  await p.waitForFunction(() => document.querySelector("[data-token-forecast]")?.shadowRoot?.querySelector(".head")?.textContent, null, { timeout: 15000 });
  const sends = async () => (await store("sends")).sends || [], logs = async () => (await store("calib")).calib?.log || [];
  const type = async (t) => { await p.click(".ProseMirror"); await p.keyboard.type(t); await p.waitForTimeout(900); };
  const until = async (f, ms = 30000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await p.waitForTimeout(400); } return false; };

  // 0) Sohbet okuması bir kez başarısız: kendiliğinden yeniden denenir
  check("sohbet okunamadıysa bir süre sonra yeniden denendi", await until(() => convCalls >= 2, 32000), `${convCalls} istek`);

  // 1) Taslak yazılıyken model seçiciye basıp eski bir sohbet açmak
  await type("Bunu daha göndermedim, taslak olarak duruyor");
  await p.click("#mdl"); await p.waitForTimeout(300);
  await p.click("#toB"); await p.waitForTimeout(7000);
  check("eski sohbet açmak gönderim sayılmadı", (await sends()).length === 0 && (await logs()).length === 0, `${(await sends()).length} kayıt, ${(await logs()).length} ölçüm`);
  await p.click("#toA"); await p.waitForTimeout(5000);
  // 2) Uzun sohbette yukarı kaydırmak: son mesaj sayfadan kalkar, daha eskisi "son" olur
  await p.click("#mdl"); await p.evaluate(() => scrollUp()); await p.waitForTimeout(2500); await p.evaluate(() => scrollDown()); await p.waitForTimeout(5500);
  check("yukarı aşağı kaydırmak gönderim sayılmadı", (await sends()).length === 0 && (await logs()).length === 0, `${(await sends()).length} kayıt, ${(await logs()).length} ölçüm`);
  await p.click(".ProseMirror"); await p.keyboard.press("Control+A"); await p.keyboard.press("Delete");

  // 3) Aynı metin art arda
  await type("devam et"); await p.click("#send");
  check("gerçek gönderim yakalandı", await until(async () => (await sends()).length === 1, 8000));
  await until(async () => (await logs()).length >= 1, 60000);
  await type("devam et"); await p.click("#send");
  check("aynı metin ikinci kez gönderilince o da sayıldı", await until(async () => (await sends()).length === 2, 8000), `${(await sends()).length} kayıt`);
  await until(async () => (await logs()).length >= 3, 60000);

  // 4) Düzenlenip yeniden gönderilen mesaj: tahmin son taslağa göre değil, gönderilen metne göre
  await p.waitForTimeout(500);
  await p.evaluate(() => edit(1, "Bana şu denklemi adım adım çöz ve her adımı ispatla: x^2 + 5x + 6 = 0"));
  await until(async () => (await sends()).length === 3, 9000);
  const last = (await sends()).at(-1);
  check("düzenlenen mesaj gönderim sayıldı ve kendi metnine göre sınıflandı", (await sends()).length === 3 && last?.type === "math", `${(await sends()).length} kayıt, tür ${last?.type}`);
  await until(async () => done >= 3, 20000); await p.waitForTimeout(6000);

  // 5) Yeni sohbetin ilk mesajı
  await p.click("#toNew"); await p.waitForTimeout(1500);
  await type("Yeni bir konu açıyorum, fotosentez nedir?"); await p.click("#send");
  check("yeni sohbetin ilk mesajı sayıldı", await until(async () => (await sends()).length === 4, 9000), `${(await sends()).length} kayıt`);
  await until(async () => done >= 4, 20000); await p.waitForTimeout(6000);
  // 5b) Yeni sohbet, gönderimi kanca görüyor: kutu çoktan boşalmış, adres değişmiş olsa da TEK ve doğru kayıt
  await p.click("#toNew"); await p.waitForTimeout(1500); await p.evaluate(() => { window.viaFetch = true; });
  await type("Şu metni İngilizceye çevir: Bugün hava çok güzel."); await p.click("#send"); await p.waitForTimeout(6000);
  const hs = (await sends()).slice(4);
  check("kancanın gördüğü gönderim bir kez ve kendi metniyle sayıldı", hs.length === 1 && hs[0].type === "translate", JSON.stringify(hs.map((x) => x.type)));
  check("sayfa hatası yok", !errors.length, errors[0] || "");

  // 6) Eklenti güncellendi (yeniden yüklendi): eski betik bayat hapı bırakmaz, "sayfayı yenile" der.
  // Komut satırından yüklenen eklenti yeniden yüklenince geliştirici modu kapalıysa Chrome onu devre dışı bırakır; önce açılır.
  const adm = await ctx.newPage(); await adm.goto("chrome://extensions");
  await adm.evaluate(() => chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true })); await adm.waitForTimeout(300);
  const id = sw.url().split("/")[2], view = () => p.evaluate(() => ({ pill: !!document.querySelector("[data-token-forecast]"), chip: document.getElementById("token-forecast-updated")?.shadowRoot?.querySelector("button")?.textContent || "" }));
  await sw.evaluate(() => chrome.runtime.reload()).catch(() => {});
  await until(async () => (await view()).chip, 15000);
  const st = await view();
  check("güncelleme sonrası bayat hap kalktı, 'sayfayı yenile' düğmesi geldi", !st.pill && /yenile/i.test(st.chip), JSON.stringify(st));
  await p.bringToFront();
  if (st.chip) {
    await Promise.all([p.waitForNavigation({ timeout: 8000 }).catch(() => {}), p.evaluate(() => document.getElementById("token-forecast-updated").shadowRoot.querySelector("button").click())]);
    check("düğme sayfayı yeniledi, eklenti yeniden çalıştı", await until(() => p.evaluate(() => !!document.querySelector("[data-token-forecast]")?.shadowRoot?.querySelector(".head")?.textContent), 15000));
  }
  // 7) Eklenti kapatıldı (ya da kaldırıldı): hap sessizce kalkar, "güncellendi" denmez
  await adm.evaluate((id) => chrome.management.setEnabled(id, false), id);
  await p.waitForTimeout(6000);
  const off = await view();
  check("eklenti kapatılınca hap kalktı, 'güncellendi' denmedi", !off.pill && !off.chip, JSON.stringify(off));
  await ctx.close();
  console.log(`\n${n - fail}/${n} geçti`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
