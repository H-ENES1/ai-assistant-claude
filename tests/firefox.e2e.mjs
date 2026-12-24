// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Firefox paketi gerçek Firefox'ta, sahte claude.ai ile. Firefox ve geckodriver ister (tests/webdriver.mjs), yoksa atlanır.
//   npm run build:firefox && FIREFOX_BIN=… GECKODRIVER=… npm run e2e:firefox
// Sahte sunucu bir vekilin arkasında durur: claude.ai dışındaki her adres reddedilir ve yazılır, yani "dışarı istek yok" da burada denetlenir.
import http from "node:http";
import https from "node:https";
import net from "node:net";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findFirefox, openFirefox, sleep } from "./webdriver.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), EXT = process.env.TF_FIREFOX || path.join(HERE, "../dist/firefox/unpacked"), ID = "token-forecast@h-enes1.github.io";
const ff = findFirefox();
if (!ff) { console.log("atlandı: Firefox ya da geckodriver bulunamadı (FIREFOX_BIN, GECKODRIVER)"); process.exit(0); }
if (!fs.existsSync(path.join(EXT, "manifest.json"))) { console.error("önce: npm run build:firefox"); process.exit(1); }
let fail = 0, n = 0;
const check = (name, ok, info = "") => { n++; if (!ok) fail++; console.log(`${ok ? "✓" : "✗"} ${name}${info ? " — " + info : ""}`); };
const ORG = "22222222-0000-4000-8000-000000000000", CONV = "aaaaaaaa-0000-4000-8000-000000000000", H = 3600e3, iso = (ms) => new Date(ms).toISOString(), R5 = Date.now() + 3 * H, R7 = Date.now() + 72 * H;

const page = `<!doctype html><html><head><meta charset="utf-8"><title>Claude</title><style>main{padding:30px 200px}fieldset{position:fixed;bottom:20px;left:200px;width:720px}.ProseMirror{min-height:40px;border:1px solid #ccc}</style></head><body><main id="m"></main>
<fieldset><div class="ProseMirror" contenteditable="true" data-testid="chat-input"></div><input type="file" id="file" multiple><button id="mdl">Opus 5.6</button><button>Orta</button><button id="send" aria-label="Send">Gönder</button></fieldset>
<script>
const box = document.querySelector(".ProseMirror"), m = document.querySelector("#m");
const add = (t, user, s) => { const d = document.createElement("div"); if (user) d.dataset.testid = "user-message"; else { d.className = "font-claude-response"; d.setAttribute("data-is-streaming", String(!!s)); } d.textContent = t; m.append(d); return d; };
add("Merhaba, bana biraz yardım eder misin?", true); add("Tabii, hemen bakıyorum.");
file.onchange = () => { for (const f of file.files) { const c = document.createElement("span"); c.dataset.testid = "file-thumbnail"; c.textContent = f.name; box.before(c); } };
window.clearFiles = () => { file.value = ""; document.querySelectorAll("[data-testid=file-thumbnail]").forEach((x) => x.remove()); box.append(" "); };
send.onclick = () => { const t = box.innerText; box.innerHTML = ""; add(t, true); fetch("/api/gonderildi"); setTimeout(() => { const a = add("", false, true); let i = 0; const h = setInterval(() => { a.textContent += " kelime " + (++i); if (i >= 10) { clearInterval(h); a.setAttribute("data-is-streaming", "false"); fetch("/api/bitti"); } }, 120); }, 300); };
</script></body></html>`;

const crc = (b) => { let c, r = 0xffffffff; for (let i = 0; i < b.length; i++) { c = (r ^ b[i]) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; r = (r >>> 8) ^ c; } return (r ^ 0xffffffff) >>> 0; };
const png = (w, h) => { const ch = (t, d) => { const l = Buffer.alloc(4), x = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(x)); return Buffer.concat([l, x, c]); }, I = Buffer.alloc(13); I.writeUInt32BE(w, 0); I.writeUInt32BE(h, 4); I[8] = 8; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch("IHDR", I), ch("IDAT", zlib.deflateSync(Buffer.alloc((w + 1) * h))), ch("IEND", Buffer.alloc(0))]); };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tf-ffe-")), key = path.join(tmp, "k.pem"), crt = path.join(tmp, "c.pem");
  const ssl = spawnSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", crt, "-days", "2", "-subj", "/CN=claude.ai", "-addext", "subjectAltName=DNS:claude.ai"]);
  if (ssl.status !== 0) { console.log("atlandı: openssl yok, sahte claude.ai için sertifika üretilemedi"); process.exit(0); }
  const log = [], blocked = new Set(); let sent = 0, done = 0;
  const tls = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(crt) }, (q, r) => {
    const p = new URL(q.url, "https://claude.ai").pathname, json = (o) => { r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
    log.push({ at: Date.now(), m: q.method, p, cookie: q.headers.cookie || "" });
    if (p === "/api/gonderildi") { sent++; return json({}); }
    if (p === "/api/bitti") { done++; return json({}); }
    if (p === "/api/organizations") return json([{ uuid: ORG, capabilities: ["chat", "claude_pro"] }]);
    if (p === `/api/organizations/${ORG}/usage`) return json({ five_hour: { utilization: 20 + 3 * done, resets_at: iso(R5) }, seven_day: { utilization: 7, resets_at: iso(R7) } });
    if (p.includes("/chat_conversations/")) {
      const t = Date.now(), msg = (i, sender, text, at) => ({ uuid: "u" + i, sender, content: [{ type: "text", text }], created_at: iso(at) }), L = [msg(0, "human", "Merhaba, bana biraz yardım eder misin?", t - 600e3), msg(1, "assistant", "Tabii, hemen bakıyorum.", t - 590e3)];
      for (let i = 0; i < sent; i++) L.push(msg(2 + 2 * i, "human", "soru", t - 6000), msg(3 + 2 * i, "assistant", "kelime ".repeat(14), t - 1000)); return json({ chat_messages: L });
    }
    if (p.startsWith("/api/")) return json({});
    r.writeHead(200, { "content-type": "text/html; charset=utf-8", "set-cookie": "sessionKey=oturum; Path=/; Secure; HttpOnly; SameSite=Lax" }); r.end(page);
  });
  await new Promise((ok) => tls.listen(0, "127.0.0.1", ok));
  const px = http.createServer((q, r) => { blocked.add(q.headers.host || q.url); r.writeHead(403); r.end(); });
  px.on("connect", (q, s) => {
    s.on("error", () => {});
    if (q.url !== "claude.ai:443") { blocked.add(q.url.replace(/:443$/, "")); s.end("HTTP/1.1 403 Forbidden\r\n\r\n"); return; }
    const c = net.connect(tls.address().port, "127.0.0.1", () => { s.write("HTTP/1.1 200 OK\r\n\r\n"); s.pipe(c); c.pipe(s); }); c.on("error", () => s.destroy()); s.on("close", () => c.destroy());
  });
  await new Promise((ok) => px.listen(0, "127.0.0.1", ok));

  const port = px.address().port, b = await openFirefox(ff, { prefs: { "network.proxy.type": 1, "network.proxy.ssl": "127.0.0.1", "network.proxy.ssl_port": port, "network.proxy.http": "127.0.0.1", "network.proxy.http_port": port, "network.trr.mode": 5, "browser.shell.checkDefaultBrowser": false, "datareporting.policy.dataSubmissionEnabled": false } });
  try {
    const until = async (f, ms = 15000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(250)) { const v = await f().catch(() => null); if (v) return v; } return null; };
    const uuidOf = () => b.chrome((id) => JSON.parse(Services.prefs.getStringPref("extensions.webextensions.uuids"))[id], ID);
    const view = () => b.js(() => { const H = [...document.querySelectorAll("[data-token-forecast]")], T = document.querySelectorAll("[data-token-forecast-tiko]"), r = H[0]?.shadowRoot; return { n: H.length, tiko: T.length, head: r?.querySelector(".head")?.textContent || "", banner: r?.querySelector(".banner.show")?.innerText || "", card: r?.querySelector(".card")?.innerText || "", chip: document.getElementById("token-forecast-consent")?.shadowRoot?.textContent || "" }; });

    // 1) Onaydan önce
    const P0 = await b.newTab(`https://claude.ai/chat/${CONV}`); log.length = 0;
    await b.addon(EXT); const uuid = await until(uuidOf);
    let W = null; await until(async () => { for (const t of await b.tabs()) { await b.to(t); if ((await b.url()).includes("welcome.html")) { W = t; return true; } } return false; });
    check("kurulunca karşılama sayfası kendiliğinden açıldı", !!W); if (!W) W = await b.newTab(`moz-extension://${uuid}/popup/welcome.html`);
    const store = async () => { const cur = await b.tab(); await b.to(W); const s = await b.js(() => browser.storage.local.get(null)); await b.to(cur); return s; };
    await b.to(P0); const v0 = await until(async () => { const v = await view(); return v.chip ? v : null; });
    check("Firefox açık sekmeye betiği kendisi koydu; onaydan önce hap yok, yalnızca 'aç' düğmesi", !!v0 && v0.n === 0 && v0.tiko === 0, v0?.chip.replace(/[^]*\}/, "").trim());
    check("onaydan önce kullanım ve sohbet okunmadı", !log.some((x) => /usage|organizations|chat_conversations/.test(x.p)), log.map((x) => x.p).join(" "));

    // 2) Onay: site izni + kayıt
    await b.to(W); await b.click("#accept"); const s1 = await until(async () => { const s = await store(); return s.consent ? s : null; });
    check("onay düğmesi site iznini aldı ve onayı kaydetti", !!s1 && await b.chrome((id) => WebExtensionPolicy.getByID(id).allowedOrigins.patterns.some((x) => x.pattern === "https://claude.ai/*"), ID));
    await b.to(P0); const v1 = await until(async () => { const v = await view(); return v.n && v.head ? v : null; });
    check("onaydan sonra sayfa yenilenmeden hap ve Tiko geldi", v1?.n === 1 && v1.tiko === 1, JSON.stringify(v1 && [v1.n, v1.tiko, v1.head]));
    const s2 = await until(async () => { const s = await store(); return s.usage?.fiveHour ? s : null; });
    check("arka plan kullanımı okudu; istek oturum çereziyle gitti", s2?.usage.fiveHour.pct === 20 && s2.tier === "claude_pro" && log.some((x) => x.p.endsWith("/usage") && /sessionKey=oturum/.test(x.cookie)), `%${s2?.usage?.fiveHour?.pct}, ${s2?.tier}`);

    // Tiko: hareket önceden hesaplanıp Element.animate ile verilir; Firefox içerik betiğinin nesnelerini kabul ediyor mu, toplar gerçekten kıpırdıyor mu
    const balls = () => b.js(() => { const r = document.querySelector("[data-token-forecast-tiko]")?.shadowRoot; return r ? { n: r.getAnimations().filter((a) => a.playState === "running").length, p: [...r.querySelectorAll(".b")].map((e) => { const q = e.getBoundingClientRect(); return [q.left, q.top]; }) } : null; });
    let far = 0, last = await balls(); for (let k = 0; k < 20 && last; k++) { await sleep(100); const q = await balls(); q.p.forEach((a, i) => { far += Math.hypot(a[0] - last.p[i][0], a[1] - last.p[i][1]); }); last = q; }
    check("Tiko kıpırdıyor (11 top, animasyonla)", last?.n >= 11 && far / 11 > 2, `${last?.n} animasyon, top başına ${(far / 11).toFixed(1)} px`);

    // 3) Tahmin, öneri, ekler
    await b.click(".ProseMirror"); await b.type(".ProseMirror", "Şu metni İngilizceye çevir: Bugün hava çok güzel, dışarı çıkalım.");
    const v2 = await until(async () => { const v = await view(); return v.head.startsWith("≈") && v.banner ? v : null; });
    check("yazınca tahmin ve hafif model önerisi çıktı", /Haiku/.test(v2?.banner || ""), `${v2?.head} · ${(v2?.banner || "").split("\n")[0]}`);
    await b.js(() => document.querySelector("[data-token-forecast]").shadowRoot.querySelector(".pill").click()); await sleep(500);
    fs.writeFileSync(path.join(tmp, "resim.png"), png(1000, 1000));
    // Firefox'ta içerik betiği dosyanın baytlarını sayfanın bölmesinden alır; sıkıştırılmış dosyalar bu yüzden okunamıyordu
    const row = async () => ((await view()).card.match(/(Ekler|Attachments)[^]{0,40}/) || [""])[0].replace(/\s+/g, " "), FX = path.join(HERE, "fixtures/ekler");
    for (const [name, file, re] of [["görsel (1000×1000 → 1.296 token)", path.join(tmp, "resim.png"), /1[.,]296/], ["sıkıştırılmış PDF (10 sayfa)", path.join(FX, "latex-10.pdf"), /45[.,]680/], ["zip'li belge (EPUB; Word ve Excel de böyle)", path.join(FX, "kitap.epub"), /1[.,]615/]]) {
      await b.type("#file", file); const t = await until(async () => { const x = await row(); return re.test(x) ? x : null; }, 5000);
      check(`ek okundu: ${name}`, !!t, t || await row()); await sleep(1600); await b.js(() => window.clearFiles()); await until(async () => !(await row()), 5000);
    }
    await b.js(() => document.querySelector("[data-token-forecast]").shadowRoot.querySelector(".pill").click());

    // 4) Gönderim ve ölçüm
    await b.click("#send"); const s3 = await until(async () => { const s = await store(); return s.calib?.log?.length ? s : null; }, 60000), e = s3?.calib.log[0];
    check("gönderim yakalandı ve ölçüldü (%20 → %23)", e?.accepted === true && e.delta === 3 && s3.sends?.[0]?.d === 3, JSON.stringify(e && [e.delta, e.reason, e.type]));

    // 5) Güncelleme: Firefox yeni betiği açık sekmeye koyar, eskisini öldürür
    await b.type(".ProseMirror", "yeni taslak burada duruyor"); await sleep(1200); await b.addon(EXT); await sleep(4000);
    const v3 = await until(async () => { const v = await view(); return v.head.startsWith("≈") ? v : null; });
    check("güncellemeden sonra sayfada tek hap, tek Tiko var", v3?.n === 1 && v3.tiko === 1, JSON.stringify(v3 && [v3.n, v3.tiko, v3.head]));
    W = await b.newTab(`moz-extension://${uuid}/popup/popup.html?view=tab`); await b.to(P0); await b.click("#send");
    const s4 = await until(async () => { const s = await store(); return s.calib?.log?.length > 1 ? s : null; }, 60000);
    check("güncellenen sürüm aynı sayfada ölçmeye devam ediyor", s4?.calib.log.at(-1)?.delta === 3 && s4.sends.length === 2, JSON.stringify(s4 && s4.calib.log.map((x) => x.delta)));

    // 6) Eklenti sayfaları
    await b.to(W); await b.go(`moz-extension://${uuid}/popup/popup.html?view=tab`); await sleep(1500);
    const pop = await b.js(() => ({ t: document.body.innerText, u: [...document.querySelectorAll(".dots")].map((d) => getComputedStyle(d).getPropertyValue("--u").trim()), f: document.fonts.check("700 20px Unbounded") }));
    check("pencere: kullanım, dolu noktalar ve yazı tipi", /26/.test(pop.t) && pop.u.some((x) => parseFloat(x) > 0) && pop.f, JSON.stringify(pop.u.slice(0, 3)));
    check("alarmlar kurulu, rozet yazılı, bildirim gönderilebiliyor", await b.js(async () => (await browser.alarms.getAll()).length >= 2 && (await browser.action.getBadgeText({})) === "26" && !!(await browser.notifications.create("deneme", { type: "basic", iconUrl: browser.runtime.getURL("icons/icon128.png"), title: "Deneme", message: "ileti", priority: 1 }))));
    if (process.env.SHOT) await b.shot(path.join(process.env.SHOT, "firefox-pencere.png"));
    await b.go(`moz-extension://${uuid}/popup/report.html`); await sleep(1500);
    check("haftalık rapor açılıyor", /^(Weekly report|Haftalık rapor)/.test((await b.js(() => document.body.innerText)).trim()));
    if (process.env.SHOT) { await b.shot(path.join(process.env.SHOT, "firefox-rapor.png")); await b.to(P0); await b.type(".ProseMirror", "Kuantum tünelleme nedir?"); await sleep(1500); await b.shot(path.join(process.env.SHOT, "firefox-sayfa.png")); }

    // 7) Hata ve ağ
    const errs = await b.chrome((u) => Services.console.getMessageArray().map((m) => { try { m = m.QueryInterface(Ci.nsIScriptError); return m.flags & 1 ? "" : `${m.errorMessage} @${m.sourceName}:${m.lineNumber}`; } catch (_) { return String(m.message || ""); } }).filter((x) => x.includes(u) && !/^Promise re(solved|jected) (after context unloaded|while context is inactive)/.test(x)), uuid); // son koşul: sayfa kapanırken yanıt bekleyen çağrı için Firefox'un kendi notu, hata değil
    check("eklenti konsola hata yazmadı", !errs.length, errs.slice(0, 3).join(" | "));
    const out = [...blocked].filter((h) => !/(^|\.)(mozilla\.(org|com|net)|firefox\.com|mozgcp\.net|digicert\.com|lencr\.org)(:|$)/.test(h));
    check("claude.ai dışında hiçbir adrese istek yok (Firefox'un kendi istekleri hariç)", !out.length, out.join(", ")); check("sunucuya yalnızca okuma isteği gitti", log.every((x) => x.m === "GET"));
  } catch (err) { fail++; console.error("✗ beklenmedik hata:", err.message); }
  await b.quit(); px.close(); tls.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\n${n - fail}/${n} geçti (Firefox)`); process.exit(fail ? 1 : 0);
})();
