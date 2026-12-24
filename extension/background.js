// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Arka plan servisi (service worker).
// - Kullanım verisini düzenli okur, plan türünü belirler (adım 3).
// - Ücretsiz planda kullanım verisini cevap akışından alır (adım 3 eki).
// - Eşik bildirimleri, "limit yenilendi" bildirimi ve araç çubuğu rozeti (adım 8).
// - Kalibrasyon durumunun tek yazıcısıdır (adım 10).

import { hasConsent, isConsented } from "./lib/consent.js";
import { readUsage, normalizeUsage, normalizeSse, liveUsage } from "./lib/usage.js";
import { emptyState, migrateCalib, applyObservations } from "./lib/calibrate.js";
import { makeI18n, clock } from "./lib/i18n.js";
import { applyFeedback, cleanPrefs } from "./lib/advisor.js";
import { applyEffortFeedback } from "./lib/effort.js";
import { trimSends, cleanSend, cleanDonePatch, weeklyReport, nextWeeklyAt, etaAlert, pushHist } from "./lib/report.js";
import { ecoAccumulate } from "./lib/eco.js";
import { personalStep, decodeModel } from "./lib/learn.js";
import PACKED from "./lib/learn-weights.js";
let LMODEL = null;
const learnModel = () => (LMODEL ||= decodeModel(PACKED));

const ALARM = "usage-refresh";
const PERIOD_MIN = 5;
const WEEKLY_ALARM = "weekly-report";
const REPORT_URL = "popup/report.html", DETAILS_URL = "popup/popup.html?view=tab";
export const DEFAULT_SETTINGS = { language: "auto", thresholds: [50, 75, 90], notifications: true, panel: true, memory: "auto", advisor: true, effortAdvice: true, tips: true, explain: true, weeklyReport: true, tiko: true, pillAuto: false };

const get = (k) => chrome.storage.local.get(k);
const set = (o) => chrome.storage.local.set(o);

// Ayarlar: yalnızca bilinen anahtarlar, doğru türde (bozuk yedek bildirimleri ya da paneli kırmasın)
export function cleanSettings(s) {
  const out = { ...DEFAULT_SETTINGS };
  if (!s || typeof s !== "object") return out;
  for (const k of Object.keys(DEFAULT_SETTINGS)) {
    const v = s[k], d = DEFAULT_SETTINGS[k];
    if (k === "thresholds") { const t = Array.isArray(v) ? v.map(Number).filter((x) => x >= 1 && x <= 100).slice(0, 3) : []; if (t.length) out[k] = t; }
    else if (k === "language") { if (typeof v === "string" && /^[a-z]{2,5}$/.test(v)) out[k] = v; }
    else if (k === "memory") { if (v === "auto" || typeof v === "boolean") out[k] = v; }
    else if (typeof v === typeof d) out[k] = v;
  }
  return out;
}

async function settings() {
  const { settings: s } = await get("settings");
  return cleanSettings(s);
}

chrome.runtime.onInstalled.addListener(async (details) => {
  const { settings: s, calib, consent } = await get(["settings", "calib", "consent"]);
  await set({ settings: { ...DEFAULT_SETTINGS, ...(s || {}) }, ...(calib ? {} : { calib: emptyState() }) });
  ensureAlarms();
  // Onay yoksa (yeni kurulum ya da onay öncesi sürümden güncelleme) karşılama/onay sayfasını aç
  if (!isConsented(consent) && (details?.reason === "install" || details?.reason === "update")) openWelcome();
  refresh();
});
function openWelcome() {
  try { chrome.tabs.create({ url: chrome.runtime.getURL("popup/welcome.html") }); } catch (_) {}
}
chrome.storage.onChanged.addListener((ch, area) => {
  if (area === "local" && ch.consent && isConsented(ch.consent.newValue)) refresh();
});
chrome.runtime.onStartup.addListener(() => { ensureAlarms(); refresh(); });
// Alarmlar tarayıcı güncellemesinde silinebilir; servis her uyanışında eksik olanı kurar (yoksa bildirimler sessizce kesilir)
function ensureAlarms() {
  chrome.alarms.get(ALARM, (a) => { if (!a) chrome.alarms.create(ALARM, { periodInMinutes: PERIOD_MIN }); });
  chrome.alarms.get(WEEKLY_ALARM, (a) => { if (!a) scheduleWeekly(); });
}
ensureAlarms();
async function syncBadge() {
  const { usage, usageMeta } = await get(["usage", "usageMeta"]);
  await updateBadge(usage, usageMeta);
}
chrome.alarms.onAlarm.addListener((a) => {
  // Okuma başarısız olsa da rozet yeniden değerlendirilir (pencerenin yenilenme zamanı geçmiş olabilir)
  if (a.name === ALARM) refresh().then(syncBadge, syncBadge);
  else if (a.name === WEEKLY_ALARM) { scheduleWeekly(); weeklyNotify(); }
  else if (a.name.startsWith("reset:")) onReset(a.name.slice(6));
});

// ---------- Kullanım ----------
// Kuruluş / plan değişikliğinin tek yolu. Kuruluş değiştiyse eski hesabın kullanımı ve planı yeni hesaba taşınmaz.
// Kullanımı yazan her iş tek kuyruktan geçer (oku → değiştir → yaz arası başka bir yazma araya giremez).
let usageQueue = Promise.resolve();
const inUsageQueue = (fn) => { const p = usageQueue.then(fn); usageQueue = p.catch(() => {}); return p; };
const adoptOrg = (orgId, tier) => inUsageQueue(() => adoptOrgNow(orgId, tier));
const saveUsage = (usage, source, startedAt = null) => inUsageQueue(() => saveUsageNow(usage, source, startedAt));
async function adoptOrgNow(orgId, tier) {
  const { orgId: was, tier: wasTier } = await get(["orgId", "tier"]);
  const moved = !!(was && orgId && was !== orgId);
  const patch = {};
  if (orgId && orgId !== was) patch.orgId = orgId;
  if (moved || (tier && tier !== wasTier)) patch.tier = tier || null;
  if (moved) Object.assign(patch, { usage: null, usageHist: [], usageMeta: null });
  if (Object.keys(patch).length) await set(patch);
  if (moved) await updateBadge(null);
}

async function saveUsageNow(usage, source, startedAt = null) {
  let { usage: prev, usageHist = [], usageMeta: was } = await get(["usage", "usageHist", "usageMeta"]);
  // Bu okuma başladıktan sonra cevap akışından daha yeni bir değer geldiyse, gecikmiş okuma onu eskisiyle ezmesin
  // (aynı pencerede kullanım yalnızca artar).
  if (startedAt && usage && was?.source === "stream" && was.fetchedAt >= startedAt) {
    for (const k of ["fiveHour", "sevenDay"]) {
      const o = prev?.[k], w = usage[k];
      if (o && w && o.pct > w.pct && Math.abs((o.resetsAt || 0) - (w.resetsAt || 0)) < 120000) { usage = { ...usage, [k]: o }; source = "stream"; }
    }
  }
  // Harcama hızı ve haftalık toplam için geçmiş (yalnızca yüzdeler): son 8 gün, eski noktalar seyreltilir (report.js pushHist)
  const now = Date.now(), lastH = usageHist[usageHist.length - 1];
  const p5 = usage?.fiveHour?.pct ?? null;
  if (p5 !== null && (!lastH || lastH.p5 !== p5 || now - lastH.at > 4 * 60000)) {
    usageHist = pushHist(usageHist, { at: now, p5, r5: usage.fiveHour.resetsAt || null, p7: usage?.sevenDay?.pct ?? null });
  }
  const usageMeta = { fetchedAt: now, source, error: null };
  await set({ usage, usageHist, usageMeta });
  await afterUsage(prev, usage, usageMeta);
}

const saveError = (message) => inUsageQueue(() => saveErrorNow(message));
async function saveErrorNow(message) {
  const { usageMeta, usage } = await get(["usageMeta", "usage"]);
  const meta = { ...(usageMeta || {}), error: String(message).slice(0, 200), errorAt: Date.now() };
  await set({ usageMeta: meta });
  // Okuma başarısız: rozet eski sayıyı göstermeye devam etmesin (veri bayatsa "?" olur)
  await updateBadge(usage, meta);
}

let inFlight = null;
async function refresh() {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      if (!(await hasConsent())) return { ok: false, error: "consent" };
      const { orgId } = await get("orgId");
      const startedAt = Date.now();
      const res = await readUsage({ orgId });
      await adoptOrg(res.orgId, res.tier);
      if (res.usage) await saveUsage(res.usage, "background", startedAt);
      else await inUsageQueue(async () => set({ usageMeta: { ...((await get("usageMeta")).usageMeta || {}), freePlanNoUsage: true, checkedAt: Date.now() } }));
      return { ok: true };
    } catch (e) {
      await saveError(String(e?.message || e));
      return { ok: false, error: String(e?.message || e) };
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

// Cevap akışından gelen değer: daha yenidir, 5 saatlik ve haftalık pencereyi günceller.
const mergeSse = (messageLimit) => inUsageQueue(() => mergeSseNow(messageLimit));
async function mergeSseNow(messageLimit) {
  const fresh = normalizeSse(messageLimit);
  if (!fresh) return;
  const { usage: prev } = await get("usage");
  // Aynı pencerede kullanım yalnızca artar: yeniden oynatılan eski bir akış değeri yenisini geri almasın. Yenilenme zamanı geçmiş değer atılır.
  const pick = (f, p) => {
    if (!f || (f.resetsAt && f.resetsAt <= Date.now())) return p || null;
    if (p && p.pct > f.pct && Math.abs((p.resetsAt || 0) - (f.resetsAt || 0)) < 120000) return p;
    return f;
  };
  const five = pick(fresh.fiveHour, prev?.fiveHour), week = pick(fresh.sevenDay, prev?.sevenDay);
  if (!five && !week) return;
  const merged = { ...(prev || fresh), fiveHour: five, sevenDay: week, extras: prev?.extras || [] };
  const all = [merged.fiveHour, merged.sevenDay, ...(merged.extras || [])].filter(Boolean);
  merged.bottleneck = all.reduce((a, b) => (b.pct > a.pct ? b : a)).key;
  await saveUsageNow(merged, "stream");
}

// ---------- Uyarılar (adım 8) ----------
function windowsOf(u) {
  return [u?.fiveHour, u?.sevenDay, ...(u?.extras || [])].filter(Boolean);
}

async function afterUsage(prev, next, meta = null) {
  const s = await settings();
  await updateBadge(next, meta);
  const { notified = {} } = await get("notified");
  const now = Date.now();
  // Eski kayıtları temizle. @0: yenilenme zamanı bilinmeyen pencere; zamana göre silinirse aynı eşik her okumada yeniden bildirilir.
  const timeOf = (k) => Number(k.split("@")[1]) || 0;
  for (const k of Object.keys(notified)) if (timeOf(k) > 0 && timeOf(k) < now - 864e5) delete notified[k];
  // Aynı pencerenin yenilenme zamanı okumadan okumaya birkaç saniye oynayabilir: 5 dakikadan yakınsa aynı kayıt
  const keyFor = (name, at) => (at ? Object.keys(notified).find((k) => k.startsWith(name + "@") && timeOf(k) > 0 && Math.abs(timeOf(k) - at) < 5 * 60000) || `${name}@${Math.round(at / 60000) * 60000}` : `${name}@0`);

  const i18n = await makeI18n(s.language);
  // Bu hızla ne zaman dolar? (pencere başına bir kez; eşik bildirimiyle aynı ana denk gelirse onun metnine eklenir)
  const eta = etaAlert((await get("usageHist")).usageHist || [], next?.fiveHour, now);
  const etaText = eta ? i18n.t("burnEta", [clock(eta.eta, i18n.locale), clock(eta.resetsAt, i18n.locale)]) : "";
  const etaKey = eta ? keyFor("eta", eta.resetsAt) : null;
  const ths = [...s.thresholds].filter((x) => x > 0 && x <= 100).sort((a, b) => a - b);
  for (const w of windowsOf(next)) {
    const key = keyFor(w.key, w.resetsAt);
    if (!w.resetsAt && ths.length && w.pct < ths[0]) delete notified[key]; // yüzde ilk eşiğin altına indi: yeni pencere
    const crossed = ths.filter((th) => w.pct >= th).pop();
    if (crossed && (notified[key] || 0) < crossed) {
      notified[key] = crossed;
      if (s.notifications) {
        const name = w.key === "five_hour" ? i18n.t("sessionLimit") : w.key === "seven_day" ? i18n.t("weeklyLimit") : i18n.t("otherLimits");
        const when = w.resetsAt ? i18n.t("notifResets", [clock(w.resetsAt, i18n.locale)]) : "";
        const withEta = etaKey && w.key === "five_hour" && !notified[etaKey];
        if (withEta) notified[etaKey] = 1;
        notify(`th:${key}`, i18n.t("notifThresholdTitle", [name, String(Math.round(w.pct))]), withEta ? etaText : `${i18n.t(crossed >= 90 ? "notifThresholdBodyHigh" : "notifThresholdBody")} ${when}`.trim());
      }
    }
    // Yenilenme alarmı: eşiklerden birini geçmiş her pencere için
    if (ths.length && w.pct >= ths[0] && w.resetsAt && w.resetsAt > now) {
      chrome.alarms.create(`reset:${w.key}`, { when: w.resetsAt + 30_000 });
    }
  }
  if (etaKey && !notified[etaKey] && s.notifications) {
    notified[etaKey] = 1;
    notify(etaKey, i18n.t("notifThresholdTitle", [i18n.t("sessionLimit"), String(Math.round(next.fiveHour.pct))]), etaText);
  }
  await set({ notified });
}

async function onReset(windowKey) {
  await refresh();
  const s = await settings();
  if (!s.notifications) return;
  const i18n = await makeI18n(s.language);
  const name = windowKey === "five_hour" ? i18n.t("sessionLimit") : windowKey === "seven_day" ? i18n.t("weeklyLimit") : i18n.t("otherLimits");
  notify(`reset:${windowKey}:${Date.now()}`, i18n.t("notifResetTitle", [name]), i18n.t("notifResetBody"));
}

function notify(id, title, message) {
  try {
    chrome.notifications.create(id, { type: "basic", iconUrl: chrome.runtime.getURL("icons/icon128.png"), title, message, priority: 1 });
  } catch (_) {}
}

// Rozet yalnızca gösterilebilir (bayat olmayan, penceresi yenilenmemiş) kullanımı gösterir.
// Depoda veri var ama artık güvenilmiyorsa "?" (okunamadı); hiç veri yoksa boş.
async function updateBadge(stored, meta = null) {
  try {
    const u = liveUsage(stored, meta);
    // Doğrulanmış Ultra hesabında 5 saatlik pencere hiç yok: rozet haftalık limiti gösterir
    const w = u?.fiveHour || (stored && !stored.fiveHour ? u?.sevenDay : null);
    if (!w) {
      const lost = !!(stored?.fiveHour || stored?.sevenDay);
      await chrome.action.setBadgeText({ text: lost ? "?" : "" });
      if (lost) { await chrome.action.setBadgeBackgroundColor({ color: "#5a5f75" }); try { await chrome.action.setBadgeTextColor?.({ color: "#ffffff" }); } catch (_) {} }
      return;
    }
    const top = windowsOf(u).reduce((a, b) => (b.pct > a.pct ? b : a));
    await chrome.action.setBadgeText({ text: String(Math.min(100, Math.round(w.pct))) });
    const color = top.pct >= 90 ? "#ff4b2b" : top.pct >= 75 ? "#ffd02f" : "#1d4dff";
    await chrome.action.setBadgeBackgroundColor({ color });
    try { await chrome.action.setBadgeTextColor?.({ color: top.pct >= 75 ? "#0d0e16" : "#ffffff" }); } catch (_) {}
  } catch (_) {}
}

// ---------- Haftalık rapor ----------
// Tek seferlik alarm: her pazartesi çalınca yerel saatle yeniden kurulur (sabit 7 günlük tekrar yaz/kış saatinde 1 saat kayar)
function scheduleWeekly() { chrome.alarms.create(WEEKLY_ALARM, { when: nextWeeklyAt(Date.now() + 60_000) }); }

async function weeklyNotify() {
  const s = await settings();
  if (!s.notifications || s.weeklyReport === false) return;
  const { sends = [], usageHist = [] } = await get(["sends", "usageHist"]);
  const r = weeklyReport(sends, Date.now(), usageHist);
  if (!r.enough) return;
  const i18n = await makeI18n(s.language);
  const parts = [i18n.t("wkNotifMsgs", [String(r.n)]), i18n.t("wkNotifSpent", [(Math.round(r.sessionsEq * 10) / 10).toLocaleString(i18n.locale)])];
  if (r.peak.share >= 0.2) parts.push(i18n.t("wkNotifPeak", [String(Math.round(r.peak.share * 100))]));
  notify(`weekly:${Date.now()}`, i18n.t("wkNotifTitle"), parts.join(" · "));
}

chrome.notifications?.onClicked?.addListener((id) => {
  openPage(id.startsWith("weekly:") ? REPORT_URL : DETAILS_URL);
  try { chrome.notifications.clear(id); } catch (_) {}
});

// Eklentinin bir sayfasını açar; zaten açıksa o sekmeye (ve penceresine) geçer
async function openPage(path, index) {
  const url = chrome.runtime.getURL(path);
  // getContexts ek izin gerektirmeden eklentinin kendi açık sayfalarını bulur (Chrome 116+)
  const ctxs = await chrome.runtime.getContexts?.({ contextTypes: ["TAB"], documentUrls: [url] }).catch(() => []) || [];
  const open = ctxs.find((c) => c.tabId >= 0);
  if (!open) await chrome.tabs.create({ url, index });
  else {
    await chrome.tabs.update(open.tabId, { active: true });
    if (open.windowId >= 0) await chrome.windows.update(open.windowId, { focused: true }).catch(() => {});
  }
  return { ok: true };
}

// Gönderim kayıtları (metin yok): haftalık rapor ve "beklenenden fazla" açıklaması için
let sendsQueue = Promise.resolve();
function sendsUpdate(fn) {
  sendsQueue = sendsQueue.then(async () => {
    const { sends = [] } = await get("sends");
    const out = fn(sends);
    await set({ sends: trimSends(sends) });
    return out;
  }).catch((e) => ({ ok: false, error: String(e) }));
  return sendsQueue;
}

// "Kurduğundan beri" kurtarılan su ve enerji sayacı (lib/eco.js). Gönderim kayıtları 70 günde silindiği için ayrı tutulur;
// aynı kuyruktan geçer (tek yazıcı).
function ecoUpdate(entry) {
  sendsQueue = sendsQueue.then(async () => {
    const { eco } = await get("eco");
    await set({ eco: ecoAccumulate(eco, entry) });
  }).catch(() => {});
  return sendsQueue;
}

// Yedekten gelen "kurulumdan beri" sayacı: yalnızca bilinen sayı alanları (serbest veri depoya giremez)
function cleanEco(x) {
  if (!x || typeof x !== "object" || x.v !== 1 || !Number.isFinite(x.since)) return null;
  const n = (k) => (Number.isFinite(x[k]) ? x[k] : 0);
  return { v: 1, since: x.since, n: n("n"), gainU: n("gainU"), gainN: n("gainN"), extraU: n("extraU"), extraN: n("extraN") };
}

// ---------- Kalibrasyon (adım 10) ----------
let calibQueue = Promise.resolve();
function calibObserve(list) {
  calibQueue = calibQueue.then(async () => {
    const { calib: stored } = await get("calib");
    const r = applyObservations(stored, list);
    // Depodaki veri okunamadıysa (daha yeni sürüm / bozuk) üzerine yazmadan önce yedeği sakla: sessizce silme yok
    await set(r.backup ? { calib: r.calib, calibBackup: r.backup } : { calib: r.calib });
    return r.results;
  }).catch((e) => [{ accepted: false, reason: "error:" + String(e?.message || e).slice(0, 80) }]);
  return calibQueue;
}

// ---------- Tanı günlüğü ----------
// Ölçüm hattının adımları (yalnızca adım adları ve sayılar). Son 60 kayıt tutulur.
let traceQueue = Promise.resolve();
// Günlük kaydı küçük kalır: info en fazla ~600 karakterlik düz veri (sınırsız dize depoyu doldurmasın)
function traceInfo(info) {
  if (info === null || info === undefined) return null;
  try {
    const json = JSON.stringify(info);
    return json.length <= 600 ? JSON.parse(json) : { truncated: json.length };
  } catch (_) { return null; }
}
function addTrace(entry) {
  traceQueue = traceQueue.then(async () => {
    const { trace = [] } = await get("trace");
    trace.push(entry);
    if (trace.length > 60) trace.splice(0, trace.length - 60);
    const patch = { trace };
    if (entry.step === "hook:hello") patch.hookHello = { at: entry.at, ...(entry.info || {}) };
    if (entry.step === "send:seen") patch.lastSend = entry.at;
    if (entry.step === "done:seen") patch.lastDone = { at: entry.at, ...(entry.info || {}) };
    await set(patch);
  }).catch(() => {});
  return traceQueue;
}

// ---------- Mesajlar ----------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  const reply = (p) => p.then(sendResponse, (e) => sendResponse({ ok: false, error: String(e) }));
  switch (msg?.type) {
    case "ping": sendResponse({ ok: true }); return false;
    case "consent:open": openWelcome(); sendResponse({ ok: true }); return false;
    case "usage:refresh": reply(refresh()); return true;
    case "org:set": reply(adoptOrg(msg.orgId, msg.tier).then(() => ({ ok: true }))); return true;
    case "usage:report": {
      const usage = normalizeUsage(msg.raw);
      reply(adoptOrg(msg.orgId, msg.tier).then(() => (usage ? saveUsage(usage, "page", Number.isFinite(msg.at) ? msg.at : null) : null)).then(() => ({ ok: !!usage })));
      return true;
    }
    case "usage:sse": reply(mergeSse(msg.messageLimit).then(() => ({ ok: true }))); return true;
    case "trace": reply(addTrace({ step: String(msg.step || "").slice(0, 40), info: traceInfo(msg.info), at: Number.isFinite(msg.at) ? msg.at : Date.now() }).then(() => ({ ok: true }))); return true;
    case "health:hook": reply(set({ hookHello: { at: Number.isFinite(msg.at) ? msg.at : Date.now(), wrapped: !!msg.wrapped, seen: Number.isFinite(msg.seen) ? msg.seen : 0 } }).then(() => ({ ok: true }))); return true;
    case "health": reply(set({ pageHealth: { ...msg.page, at: msg.at || Date.now() } }).then(() => ({ ok: true }))); return true;
    case "calib:observe": reply(calibObserve(msg.list || [])); return true;
    case "log:send": {
      // Yalnızca bilinen alanlar, bilinen türlerle saklanır (serbest metin depoya giremez)
      const e = cleanSend(msg.entry);
      if (!e) { sendResponse({ ok: false }); return false; }
      reply(sendsUpdate((list) => { const added = !list.some((x) => x.id === e.id); if (added) list.push(e); return { ok: true, added }; })
        .then((r) => (r?.added ? ecoUpdate(e) : null)).then(() => ({ ok: true })));
      return true;
    }
    case "log:done": {
      const patch = cleanDonePatch(msg.patch);
      reply(sendsUpdate((list) => {
        const x = [...list].reverse().find((y) => y.id === msg.id);
        if (!x) return { ok: false };
        Object.assign(x, patch);
        return { ok: true };
      }));
      return true;
    }
    case "learn:label": {
      // Kişisel düzeltme: kalibrasyon kuyruğundan geçer (tek yazıcı)
      calibQueue = calibQueue.then(async () => {
        const feats = Array.isArray(msg.feats) ? msg.feats.filter((f) => Array.isArray(f) && Number.isInteger(f[0]) && Number.isFinite(f[1])).slice(0, 4000) : [];
        if (!feats.length) return { ok: false };
        const { learnPersonal, learnFixes = {} } = await get(["learnPersonal", "learnFixes"]);
        const key = `${String(msg.from || "?").slice(0, 20)}>${String(msg.label).slice(0, 20)}`;
        learnFixes[key] = (learnFixes[key] || 0) + 1;
        await set({ learnPersonal: personalStep(learnModel(), learnPersonal, feats, String(msg.label)), learnFixes });
        return { ok: true };
      }).catch((e) => ({ ok: false, error: String(e?.message || e).slice(0, 80) })); // tek hata sıradaki işleri düşürmesin
      reply(calibQueue); return true;
    }
    case "surprise": reply(set({ lastSurprise: msg.surprise || null }).then(() => ({ ok: true }))); return true;
    case "open:report": reply(openPage(REPORT_URL)); return true;
    case "open:details": reply(openPage(DETAILS_URL, sender.tab ? sender.tab.index + 1 : undefined)); return true;
    case "data:import": {
      // Yedeği geri yükle (tek yazıcı: kalibrasyon kuyruğundan geçer). Biçim popup'ta doğrulandı, burada yine kontrol edilir.
      calibQueue = calibQueue.then(async () => {
        const d = msg.data || {};
        // Eski sürüm yedekleri taşınır, eksik alanlar onarılır; daha yeni sürümün ya da bozuk dosyanın verisi reddedilir
        const mig = migrateCalib(d.calib);
        if (!d.calib || !mig.state) return { ok: false };
        const patch = { calib: mig.state };
        if (d.recPrefs) patch.recPrefs = cleanPrefs(d.recPrefs);
        if (d.settings && typeof d.settings === "object") patch.settings = cleanSettings(d.settings);
        const lp = d.learnPersonal;
        if (lp && lp.w && typeof lp.w === "object" && !Array.isArray(lp.w)) patch.learnPersonal = { w: Object.fromEntries(Object.entries(lp.w).filter(([k, v]) => /^\d+$/.test(k) && Array.isArray(v) && v.every(Number.isFinite)).slice(-6000)), n: Number(lp.n) || 0 };
        await set(patch);
        // Gönderim kayıtları kendi kuyruğundan: yükleme sürerken gönderilen mesajın kaydı ezilmesin
        const rows = Array.isArray(d.sends) ? d.sends.map(cleanSend).filter(Boolean) : null, eco = cleanEco(d.eco);
        if (rows) await sendsUpdate((list) => { const ids = new Set(rows.map((x) => x.id)), extra = list.filter((x) => x.at > Date.now() - 10 * 60000 && !ids.has(x.id)); list.splice(0, list.length, ...rows, ...extra); list.sort((x, y) => x.at - y.at); });
        if (eco) { sendsQueue = sendsQueue.then(() => set({ eco })).catch(() => {}); await sendsQueue; }
        return { ok: true, measurements: mig.state.stats?.n || 0 };
      }).catch((e) => ({ ok: false, error: String(e?.message || e).slice(0, 80) })); // tek hata sıradaki işleri düşürmesin
      reply(calibQueue); return true;
    }
    case "calib:reset": {
      // Kuyruktan geçer: o sırada işlenen bir ölçüm, sıfırlanan veriyi geri yazamasın
      calibQueue = calibQueue.then(() => set({ calib: emptyState(), recPrefs: null, learnPersonal: null, learnFixes: {} })).then(() => ({ ok: true }), (e) => ({ ok: false, error: String(e?.message || e).slice(0, 80) }));
      reply(calibQueue); return true;
    }
    case "advisor:feedback": {
      // Tek yazıcı: geri bildirim sırayla uygulanır
      calibQueue = calibQueue.then(async () => {
        const { recPrefs } = await get("recPrefs");
        const a = msg.adv || {};
        const next = a.target === "effort"
          ? applyEffortFeedback(recPrefs, { type: a.type, kind: a.ekind, good: !!msg.good })
          : applyFeedback(recPrefs, { type: a.type, kind: a.kind, tier: a.tier, curTier: a.curTier, good: !!msg.good });
        await set({ recPrefs: next });
        return { ok: true };
      }).catch((e) => ({ ok: false, error: String(e?.message || e).slice(0, 80) })); // tek hata sıradaki işleri düşürmesin
      reply(calibQueue); return true;
    }
    case "notify:test": {
      reply(settings().then(async (s) => {
        const i18n = await makeI18n(s.language);
        notify(`test:${Date.now()}`, i18n.t("extName"), i18n.t("notifTestBody"));
        return { ok: true };
      }));
      return true;
    }
  }
  return false;
});
