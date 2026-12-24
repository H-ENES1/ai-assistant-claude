// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Arka plan servisi, sahte chrome ile: bildirim tekrarı, rozet, alarmlar, sıra (tek yazıcı) ve yedek yükleme.
import { observe, emptyState } from "../extension/lib/calibrate.js";

let fail = 0;
const t = (name, cond, info = "") => { console.log(`${cond ? "✓" : "✗"} ${name}${info ? " — " + info : ""}`); if (!cond) fail++; };
const NOW = Date.now(), H = 3600e3, iso = (ms) => new Date(ms).toISOString();
const ORG = "33333333-0000-4000-8000-000000000000";

const db = { consent: { v: 99, at: 1 }, orgId: ORG, tier: "claude_pro", settings: { language: "tr" }, calib: emptyState() };
const notes = [], alarms = {}, tabs = [], focus = [], cleared = []; let badge = "", onMsg, onAlarm, onNote, apiFail = false, api = null;
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
globalThis.fetch = async (u) => {
  const url = String(u);
  if (url.includes("_locales")) return { ok: true, json: async () => JSON.parse((await import("node:fs")).readFileSync(new URL("../extension/" + url, import.meta.url), "utf8")) };
  await wait(5);
  if (apiFail || !api) return { ok: false, status: 500, json: async () => ({}) };
  return { ok: true, json: async () => structuredClone(url.endsWith("/organizations") ? [{ uuid: ORG, capabilities: ["chat", "claude_pro"] }] : api) };
};
const ev = { addListener() {} };
globalThis.chrome = {
  i18n: { getUILanguage: () => "tr" },
  // Gerçek depo gibi: okuma ve yazma bir tur sonra tamamlanır (sıra hataları ancak böyle görünür)
  storage: { local: { get: async (k) => { await wait(1); return structuredClone(Object.fromEntries([k].flat().filter((x) => x in db).map((x) => [x, db[x]]))); }, set: async (o) => { const c = structuredClone(o); await wait(1); Object.assign(db, c); } }, onChanged: ev },
  runtime: { id: "x", onInstalled: ev, onStartup: ev, onMessage: { addListener: (f) => { onMsg = f; } }, getURL: (p) => p, getContexts: async () => [{ tabId: 7, windowId: 3 }] },
  alarms: { onAlarm: { addListener: (f) => { onAlarm = f; } }, create: (n, o) => { alarms[n] = o; }, get: (n, cb) => cb(alarms[n]) },
  notifications: { onClicked: { addListener: (f) => { onNote = f; } }, create: (id, o) => notes.push({ id, title: o.title }), clear: (id) => cleared.push(id) },
  action: { setBadgeText: async ({ text }) => { badge = text; }, setBadgeBackgroundColor: async () => {}, setBadgeTextColor: async () => {} },
  tabs: { create: async (o) => tabs.push(o.url), update: async (id) => tabs.push("tab:" + id) }, windows: { update: async (id, o) => focus.push([id, o.focused]) }
};
await import("../extension/background.js");
const send = (m) => new Promise((r) => { if (onMsg(m, { id: "x" }, r) === false) r(null); });
const report = (raw, at = Date.now()) => send({ type: "usage:report", raw, orgId: ORG, tier: "claude_pro", at });

// ---------- Alarmlar ----------
t("servis uyanınca eksik alarmlar kuruldu (tarayıcı güncellemesi silebilir)", !!alarms["usage-refresh"]?.periodInMinutes && !!alarms["weekly-report"]?.when, Object.keys(alarms).join(", "));
{ // Haftalık alarm her seferinde yerel saatle yeniden kurulur: sabit 7 günlük tekrar, yaz/kış saati değişince 1 saat kayar
  alarms["weekly-report"] = { when: NOW - 1000, periodInMinutes: 10080 };
  onAlarm({ name: "weekly-report" }); await wait(60);
  const a = alarms["weekly-report"], d = new Date(a.when);
  t("haftalık rapor alarmı bir sonraki pazartesi 09:00'a kuruldu", !a.periodInMinutes && a.when > NOW && d.getDay() === 1 && d.getHours() === 9 && d.getMinutes() === 0, d.toString());
}

// ---------- Eşik bildirimi ----------
const noReset = { five_hour: { utilization: 60, resets_at: null }, seven_day: { utilization: 5, resets_at: iso(NOW + 90 * H) } };
for (let i = 0; i < 3; i++) await report(noReset);
t("yenilenme zamanı gelmeyen pencere: eşik bildirimi her okumada yinelenmez", notes.filter((x) => x.id.startsWith("th:five_hour")).length === 1, JSON.stringify(notes));
await report({ ...noReset, five_hour: { utilization: 3, resets_at: null } }); await report(noReset);
t("…yüzde düşüp yeniden yükselirse (yeni pencere) yeniden bildirilir", notes.filter((x) => x.id.startsWith("th:five_hour")).length === 2);
notes.length = 0; delete db.notified;
const R = Math.floor((NOW + 3 * H) / 60000) * 60000 + 29_000; // dakika yuvarlamasının sınırında
for (const j of [0, 2000, -1500, 1000]) await report({ five_hour: { utilization: 80, resets_at: iso(R + j) }, seven_day: null });
t("yenilenme zamanı birkaç saniye oynayınca aynı eşik ikinci kez bildirilmez", notes.filter((x) => x.id.startsWith("th:")).length === 1, JSON.stringify(notes.map((x) => x.id)));

// ---------- Bildirime tıklamak ----------
tabs.length = 0; onNote("th:five_hour@1"); await wait(20);
t("eşik bildirimine tıklayınca ayrıntılar açıldı", tabs.length === 1, tabs.join());
tabs.length = 0; onNote("weekly:1"); await wait(20);
t("haftalık rapor bildirimine tıklayınca rapor açıldı", tabs.length === 1);
focus.length = 0; await send({ type: "open:report" });
t("rapor zaten açıksa penceresi de öne gelir", focus.length === 1 && focus[0][0] === 3 && focus[0][1] === true);

// ---------- Rozet ----------
await report({ five_hour: { utilization: 100, resets_at: iso(NOW + 2 * H) }, seven_day: { utilization: 40, resets_at: iso(NOW + 90 * H) } });
t("limit dolunca rozet 100 yazar (99 değil)", badge === "100", badge);
Object.assign(db, { usage: { fiveHour: null, sevenDay: { key: "seven_day", pct: 41, resetsAt: NOW + 90 * H }, extras: [] }, usageMeta: { fetchedAt: NOW - H, source: "page", error: null } });
apiFail = true; await send({ type: "usage:refresh" });
t("yalnızca haftalık limiti olan hesapta veri bayatsa rozet '?' (boş değil)", badge === "?", JSON.stringify(badge));

// ---------- Sıra: hata kaydı yeni okumayı ezmez ----------
apiFail = false; api = null; db.usageMeta = { fetchedAt: NOW - H, source: "page", error: null };
const failing = send({ type: "usage:refresh" }); // okuma başarısız olacak
const ok = report({ five_hour: { utilization: 22, resets_at: iso(NOW + 2 * H) }, seven_day: null });
await Promise.all([failing, ok]); await wait(10);
t("başarısız okuma, aynı anda gelen yeni okumanın zamanını geri almaz", db.usageMeta.fetchedAt >= NOW && db.usage.fiveHour.pct === 22, JSON.stringify(db.usageMeta));

// ---------- Kalibrasyon sıfırlama ----------
const ob = { at: NOW, tier: "claude_pro", window: "session", delta: 3, p0: 10, p1: 13, r: NOW + H, cost: 300000, sd: 0.3, predicted: { low: 0.5, mid: 2, high: 8 }, type: "explain", outTokens: 700, outMuNoAdj: 6.4, outSdNoAdj: 0.7 };
await Promise.all([send({ type: "calib:observe", list: [ob] }), send({ type: "calib:reset" })]); await wait(20);
t("sıfırlama, süren ölçümle yarışmaz: sonuçta kalibrasyon boş", (db.calib.stats?.n || 0) === 0 && !(db.calib.log || []).length, `n = ${db.calib.stats?.n}`);

// ---------- Yedek ----------
const good = observe(emptyState(), ob).state;
const row = (id, at) => ({ id, at, conv: "abcd1234", fam: "opus", model: "opus 5.6", type: "explain", eff: "medium", peak: false, cache: "warm", hist: 10, pred: 1, predLo: 0.5, predHi: 2, predW: 0.1 });
const [imp] = await Promise.all([
  send({ type: "data:import", data: { calib: good, sends: [row("eski-1", NOW - 5 * H)], recPrefs: { types: { explain: { floor: "opus", ceil: "uydurma", votes: { down_bad: 1, "<img>": 9 }, effOff: 7 }, "x y": { floor: "opus" } }, sizinti: "metin" }, learnPersonal: { w: "bozuk", n: 1 } } }),
  send({ type: "log:send", entry: row("yeni-1", NOW) })
]);
await wait(20);
t("yedek yüklendi", imp?.ok && db.calib.stats?.n === 1, JSON.stringify(imp));
t("yedek yüklenirken gönderilen mesajın kaydı kaybolmaz", db.sends?.some((x) => x.id === "yeni-1") && db.sends?.some((x) => x.id === "eski-1"), JSON.stringify(db.sends?.map((x) => x.id)));
t("yedekteki tercihler süzülür (bilinmeyen model, alan ve serbest metin girmez)", JSON.stringify(db.recPrefs) === JSON.stringify({ types: { explain: { votes: { down_bad: 1 }, floor: "opus", effOff: 1 } } }), JSON.stringify(db.recPrefs));
t("bozuk kişisel öğrenme verisi alınmaz", !db.learnPersonal, JSON.stringify(db.learnPersonal ?? null));

console.log(fail ? `\n${fail} test başarısız` : "\narka plan testleri geçti");
process.exit(fail ? 1 : 0);
