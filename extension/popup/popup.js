// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Açılır pencere: limitler, kalan limitle yapılabilecekler (adım 7), kalibrasyon (adım 10), ayarlar.
import { makeI18n, duration, clock, LANGS } from "../lib/i18n.js";
import { capacity, promoAt, resolveModel, RECOMMEND_LABEL } from "../lib/forecast.js";
import { familyWindow, liveUsage, FAMILY_SHARE_WARN_PCT } from "../lib/usage.js";
import { makeCalib, migrateCalib } from "../lib/calibrate.js";
import { SUPPORT_URL, CONTRIB_URL, FEEDBACK_URL } from "../lib/config.js";
import { isConsented } from "../lib/consent.js";
import { buildContribution, contributionText } from "../lib/contrib.js";
import { weeklyReport, burnRate, similarLeft } from "../lib/report.js";
import { morph } from "../lib/morph.js";

const PLAN_NAME = { claude_free: "Free", claude_pro: "Pro", claude_team: "Team", claude_max_5x: "Max 5x", claude_max_20x: "Ultra" };

if (new URLSearchParams(location.search).get("view") === "tab") document.documentElement.classList.add("tab");
const VIEW_KEYS = ["advisor", "effortAdvice", "tips", "explain"];
const DEFAULTS = { language: "auto", thresholds: [50, 75, 90], notifications: true, panel: true, memory: "auto", advisor: true, effortAdvice: true, tips: true, explain: true, weeklyReport: true, tiko: true, pillAuto: false };
const $ = (id) => document.getElementById(id);
const store = chrome.storage.local;
let I = null;

async function data() {
  const r = await store.get(["usage", "usageMeta", "settings", "calib", "tier", "lastContext", "trace", "hookHello", "lastSend", "lastDone", "pageHealth", "usageHist", "sends"]);
  return { ...r, settings: { ...DEFAULTS, ...(r.settings || {}) } };
}

function staticTexts() {
  const t = I.t;
  document.documentElement.lang = I.lang;
  $("title").textContent = t("popupTitle");
  document.title = t("detailsTitle");
  $("refresh").title = t("refresh"); $("refresh").setAttribute("aria-label", t("refresh"));
  $("capTitle").textContent = t("capTitle");
  $("calTitle").textContent = t("calTitle");
  $("setTitle").textContent = t("settings");
  $("healthTitle").textContent = t("healthTitle"); $("hHint").textContent = t("hHint");
  $("hLogTitle").textContent = t("hLogTitle"); $("copyLog").textContent = t("hCopyLog");
  $("lblLang").textContent = t("language"); $("optAuto").textContent = t("languageAuto");
  if ($("lang").options.length === 1) for (const [code, l] of Object.entries(LANGS)) { const o = document.createElement("option"); o.value = code; o.textContent = l.name; $("lang").append(o); }
  $("lblTh").textContent = t("thresholds");
  $("lblNotif").textContent = t("setNotif");
  $("lblPanel").textContent = t("setPanel");
  $("lblPillAuto").textContent = t("setPillAuto");
  $("lblTiko").textContent = t("setTiko");
  $("lblAdvisor").textContent = t("setAdvisor");
  $("lblEffortAdvice").textContent = t("setEffortAdvice"); $("lblTips").textContent = t("setTips"); $("lblExplain").textContent = t("setExplain");
  $("lblView").textContent = t("setView"); $("viewFull").textContent = t("viewFull"); $("viewSimple").textContent = t("viewSimple"); $("viewCustom").textContent = t("viewCustom"); $("viewNote").textContent = t("viewNote");
  $("lblWeekly").textContent = t("setWeekly");
  $("weekTitle").textContent = t("rpOpen"); $("openReport").textContent = t("rpOpenBtn");
  $("lblMem").textContent = t("setMemory"); $("memAuto").textContent = t("memAuto"); $("memOn").textContent = t("memOn"); $("memOff").textContent = t("memOff");
  $("testNotif").textContent = t("btnTestNotif");
  $("export").textContent = t("btnExport");
  if (SUPPORT_URL) { $("support").href = SUPPORT_URL; $("support").textContent = t("supportLink"); $("supportRow").hidden = false; }
  confirmTexts();
  $("comTitle").textContent = t("comTitle"); $("comText").textContent = t("comText");
  $("comBuild").textContent = t("comBuild"); $("comCopy").textContent = CONTRIB_URL ? t("comCopy") : t("comCopyOnly");
  if (FEEDBACK_URL) { $("feedback").href = FEEDBACK_URL; $("feedback").textContent = t("feedbackLink"); $("feedbackRow").hidden = false; }
  $("privacy").textContent = t("privacyNote");
}

// İki basışlık düğmeler (sıfırla, yedeği yükle): düğmenin yazısı her zaman bir sonraki basışın ne yapacağını söyler. Yazı bu
// durumdan üretilir; sayfa araya giren bir olayla yenilense de "onay bekliyor" durumu ile yazı ayrı düşmez.
let resetArmed = 0, pendingImport = null;
function confirmTexts() {
  $("resetCal").textContent = I.t(resetArmed ? "btnResetConfirm" : "btnResetCal");
  $("resetCal").classList.toggle("armed", !!resetArmed);
  $("import").textContent = I.t(pendingImport ? "btnImportConfirm" : "btnImport");
  $("import").classList.toggle("armed", !!pendingImport);
}

const levelClass = (p) => (p >= 90 ? "crit" : p >= 75 ? "warn" : "ok");
function labelFor(key) {
  if (key === "five_hour") return I.t("sessionLimit");
  if (key === "seven_day") return I.t("weeklyLimit");
  const base = key.startsWith("five_hour_") ? I.t("sessionLimit") : I.t("weeklyLimit");
  const name = key.replace(/^(seven_day_|five_hour_)/, "").replace(/_/g, " ");
  return `${base} · ${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}

// Bir limit: ad, yüzde ve nokta alanı (100 nokta; her nokta limitin %1'i). main: 5 × 20 büyük, diğerleri 2 × 50 ince
function limitRow(w, isBottleneck, label = null, main = false) {
  const el = document.createElement("div");
  el.className = `limit ${main ? "main" : "minor"}` + (isBottleneck ? " bottleneck" : "");
  const head = document.createElement("div"); head.className = "limit-head";
  const name = document.createElement("span"); name.textContent = label || labelFor(w.key);
  const pct = document.createElement("strong"); pct.textContent = I.pct(w.pct);
  head.append(name, pct);
  const fd = document.createElement("div"); fd.className = "fd";
  fd.setAttribute("role", "progressbar"); fd.setAttribute("aria-label", name.textContent); fd.setAttribute("aria-valuenow", String(Math.round(w.pct))); fd.setAttribute("aria-valuemin", "0"); fd.setAttribute("aria-valuemax", "100");
  const rows = main ? 5 : 2, span = 100 / rows;
  for (let i = 0; i < rows; i++) {
    const row = document.createElement("i"); row.className = "dots";
    row.style.setProperty("--u", Math.max(0, Math.min(100, ((w.pct - i * span) / span) * 100)).toFixed(2));
    fd.append(row);
  }
  if (main) fd.title = I.t("dotKey");
  el.append(head, fd);
  if (w.resetsAt) {
    const p = document.createElement("p"); p.className = "muted small";
    p.textContent = I.t("resetsIn", [duration(I.t, w.resetsAt - Date.now()), clock(w.resetsAt, I.locale)]);
    el.append(p);
  }
  if (isBottleneck) { const n = document.createElement("p"); n.className = "small note"; n.textContent = I.t("bottleneck"); el.append(n); }
  return el;
}

// İlk çizim gecikirse ya da veri okunamazsa pencere boş kalmasın (popup.css .boot)
setTimeout(() => document.body.classList.remove("boot"), 700);

let renderSeq = 0;
async function render() {
  const my = ++renderSeq, d = await data(), i18n = await makeI18n(d.settings.language);
  if (my !== renderSeq) return; // bu arada daha yeni veriyle bir çizim başladı
  I = i18n;
  staticTexts();
  const { usageMeta } = d;
  // Yalnızca gösterilebilir kullanım: yenilenme zamanı geçmiş pencere ya da bayat veri sayı olarak gösterilmez
  const usage = liveUsage(d.usage, usageMeta);
  const limits = document.createElement("section"); // önce yanda kurulur, sonunda yalnızca değişen yerler aktarılır (lib/morph.js)

  if (!usage) {
    const p = document.createElement("p"); p.className = "muted";
    p.textContent = d.usage ? I.t("usageUnread") : usageMeta?.freePlanNoUsage ? I.t("freePlanWait") : usageMeta?.error ? I.t("fetchError") : I.t("noData");
    if (d.usage) p.dataset.usageUnread = "";
    limits.append(p);
    $("top").dataset.level = "none";
  } else {
    // Bloğun rengi en dolu genel limite göre
    $("top").dataset.level = levelClass(Math.max(usage.fiveHour?.pct || 0, usage.sevenDay?.pct || 0));
    const showB = (w) => w.key === usage.bottleneck && w.pct >= 50;
    for (const w of [usage.fiveHour, usage.sevenDay].filter(Boolean)) {
      const row = limitRow(w, showB(w), null, w === usage.fiveHour || (!d.usage.fiveHour && w === usage.sevenDay)); // Ultra: yalnızca haftalık → büyük blok o
      // Harcama hızı: yalnızca 5 saatlik pencere için
      if (w === usage.fiveHour) {
        const b = burnRate(d.usageHist || []);
        if (b) {
          const p = document.createElement("p"); p.className = "small burn";
          p.textContent = b.idle ? I.t("burnIdle") : b.beforeReset ? I.t("burnEta", [clock(b.eta, I.locale), b.resetsAt ? clock(b.resetsAt, I.locale) : "?"]) : I.t("burnSafe");
          if (!b.idle && b.beforeReset) p.classList.add("note");
          row.append(p);
        }
      }
      limits.append(row);
    }
    // Fable seçiliyken Fable'a özel haftalık pencere "Fable payı" olarak ana bölümde gösterilir (pencere yoksa hiçbir şey)
    const fw = resolveModel(d.lastContext?.model).info?.family === "fable" ? familyWindow(usage, "fable") : null;
    if (fw) {
      const row = limitRow(fw, showB(fw), I.t("fableShareLabel"));
      row.dataset.fableShare = "";
      if (fw.pct >= FAMILY_SHARE_WARN_PCT) {
        const n = document.createElement("p"); n.className = "small note";
        n.textContent = I.t("fableShareNear", [I.pct(fw.pct), RECOMMEND_LABEL.opus]);
        row.append(n);
      }
      limits.append(row);
    }
    // Okunan plan yazılır: yanlış hesap / kuruluş seçildiyse kullanıcı hemen görsün
    if (PLAN_NAME[d.tier]) {
      const p = document.createElement("p"); p.className = "small burn"; p.dataset.plan = d.tier; p.textContent = `${I.t("rowPlan")}: ${PLAN_NAME[d.tier]}`;
      limits.append(p);
    }
    const promo = promoAt(d.tier || d.lastContext?.tier);
    if (promo) {
      const p = document.createElement("p"); p.className = "small burn"; p.dataset.promo = promo.id;
      p.textContent = I.t("promoHalf", [new Date(promo.to).toLocaleString(I.locale, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })]);
      limits.append(p);
    }
    const extras = (usage.extras || []).filter((w) => w !== fw);
    if (extras.length) {
      const h = document.createElement("h2"); h.textContent = I.t("otherLimits"); limits.append(h);
      for (const w of extras) limits.append(limitRow(w, showB(w)));
    }
  }

  if (document.body.classList.contains("boot")) { void $("top").offsetWidth; document.body.classList.remove("boot"); }
  showLimits(limits);

  // Kalan limitle yapılabilecekler
  const calib = makeCalib(d.calib);
  const ctx = d.lastContext || {};
  const capSec = $("capacity");
  // Plan bilinmiyorsa bu liste hesaplanmaz (plan varsaymak sayıları katlarca saptırır); model adı alt başlıkta yazar
  if (usage && (d.tier || ctx.tier)) {
    const memoryOn = d.settings.memory !== false;
    const rows = capacity(usage, { model: ctx.model || "Sonnet 5.6", effort: ctx.effort, tier: d.tier || ctx.tier, calib, memoryOn });
    // Önce kendi ortalaması (okunan gerçek kullanımdan), sonra örnek işler. Hepsinden 100'den fazla sığıyorsa sayı listesi bir şey
    // söylemez (küçük mesajlar limiti neredeyse hiç etkilemez): yerine tek cümle.
    const mine = similarLeft(d.usageHist, d.sends, usage, d.tier || ctx.tier), plenty = rows.length > 0 && rows.every((r) => r.count >= 100);
    $("capMine").hidden = !mine;
    if (mine) {
      $("capMineN").textContent = mine.left >= 500 ? "500+" : `≈ ${I.num(mine.left)}`;
      $("capMineT").textContent = I.t("capMine");
      $("capMineS").textContent = I.t("capMineSub", [String(mine.days), I.pct(mine.per), I.t(mine.window === "weekly" ? "weeklyLimit" : "sessionLimit")]);
    }
    const list = document.createElement("ul"); $("capList").hidden = plenty;
    for (const r of rows) {
      const li = document.createElement("li");
      const n = document.createElement("strong");
      n.textContent = r.count >= 100 ? "100+" : I.num(r.count);
      const s = document.createElement("span");
      s.textContent = I.t(`cap_${r.key}`);
      li.append(n, " ", s);
      if (r.count === 0) li.className = "zero";
      list.append(li);
    }
    morph($("capList"), list);
    $("capSub").textContent = I.t(plenty ? "capPlenty" : "capSub", [ctx.model ? ctx.model : "Sonnet 5.6"]);
    capSec.hidden = rows.length === 0;
  } else capSec.hidden = true;

  // Haftalık özet satırı
  const wr = weeklyReport(d.sends || [], Date.now(), d.usageHist || []);
  $("week").hidden = !(d.sends || []).length;
  $("weekLine").textContent = wr.sessionsEq >= 1
    ? I.t("rpWeekLine", [String(wr.n), (Math.round(wr.sessionsEq * 10) / 10).toLocaleString(I.locale)])
    : I.t("rpWeekLinePct", [String(wr.n), I.pct(wr.spent)]);

  // Kalibrasyon
  const cs = calib.summary();
  $("calText").textContent = cs.measurements === 0 ? I.t("calNone")
    : cs.measurements < 5 ? I.t("calFew", [String(cs.measurements)])
    : cs.inRangePct === null ? I.t("calSmall", [String(cs.measurements)])
    : I.t("calSome", [String(cs.measurements), String(cs.inRangePct)]);

  renderHealth(d);

  // Ayarlar
  $("lang").value = d.settings.language;
  for (let i = 0; i < 3; i++) { const el = $(`th${i}`); if (el !== document.activeElement) el.value = d.settings.thresholds[i] ?? ""; } // yazılmakta olan alana dokunma
  $("notif").checked = !!d.settings.notifications;
  $("panel").checked = !!d.settings.panel;
  $("pillAuto").checked = !!d.settings.pillAuto; $("pillAuto").disabled = !d.settings.panel;
  $("tiko").checked = d.settings.tiko !== false;
  $("advisor").checked = d.settings.advisor !== false;
  $("effortAdvice").checked = d.settings.effortAdvice !== false;
  $("tips").checked = d.settings.tips !== false;
  $("explain").checked = d.settings.explain !== false;
  { const ks = VIEW_KEYS.map((k) => d.settings[k] !== false); $("view").value = ks.every(Boolean) ? "full" : ks.every((x) => !x) ? "simple" : "custom"; $("viewCustom").hidden = $("view").value !== "custom"; }
  $("weekly").checked = d.settings.weeklyReport !== false;
  $("memory").value = d.settings.memory === true ? "on" : d.settings.memory === false ? "off" : "auto";

  // Alt bilgi
  const meta = $("meta");
  if (usageMeta?.fetchedAt) {
    const ago = Date.now() - usageMeta.fetchedAt;
    meta.textContent = ago < 60000 ? I.t("updatedJustNow") : I.t("updatedAgo", [duration(I.t, ago)]);
    if (usageMeta.error && usageMeta.errorAt > usageMeta.fetchedAt) meta.textContent += " · " + I.t("staleWarning");
  } else meta.textContent = "";
}

// Nokta alanları ilk açılışta soldan dolar; sonraki değişiklikler eski değerden yenisine geçer (theme.css --u geçişi)
let limitsShown = false;
function showLimits(box) {
  const el = $("limits");
  if (!limitsShown && box.querySelector(".dots")) {
    limitsShown = true;
    const rows = [...box.querySelectorAll(".fd")].map((fd) => [...fd.children].map((x) => [x, x.style.getPropertyValue("--u")]));
    rows.flat().forEach(([x]) => x.style.setProperty("--u", "0"));
    morph(el, box);
    const now = [...el.querySelectorAll(".fd")];
    void el.offsetWidth; // başlangıç durumu çizime girsin
    rows.forEach((r, i) => r.forEach(([, u], j) => { const x = now[i]?.children[j]; if (!x) return; x.style.setProperty("--i", String(j)); x.style.setProperty("--u", u); }));
    return;
  }
  box.querySelectorAll(".fd").forEach((fd) => [...fd.children].forEach((x, j) => x.style.setProperty("--i", String(j))));
  morph(el, box);
}

const fmtTime = (at) => new Date(at).toLocaleTimeString(I.locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const ago = (at) => (at ? duration(I.t, Date.now() - at) : null);

function renderHealth(d) {
  const t = I.t, tr = d.trace || [];
  const rows = [];
  const hh = d.hookHello, probe = [...tr].reverse().find((x) => x.step === "hook:probe");
  rows.push([t("hHook"), !hh ? "wait" : hh.wrapped ? "ok" : "bad", !hh ? t("hHookNoReply") : hh.wrapped ? `✓ (${hh.seen || 0})` : t("hHookReplaced")]);
  rows.push([t("hSend"), d.lastSend ? "ok" : probe ? "bad" : "wait", d.lastSend ? fmtTime(d.lastSend) : probe ? `${t("hProbe")}: ${probe.info?.path}` : t("hSendWait")]);
  const ld = d.lastDone;
  const ldOk = ld && (ld.sse || ld.via === "dom");
  rows.push([t("hDone"), !ld ? "wait" : ldOk ? "ok" : "bad", !ld ? t("hNone") : `${fmtTime(ld.at)} · ${ld.via === "dom" ? t("hDomPath") : ld.sse ? t("hSseYes") : t("hSseNo")}`]);
  const um = d.usageMeta;
  rows.push([t("hUsage"), um?.fetchedAt && !(um.error && um.errorAt > um.fetchedAt) ? "ok" : um?.fetchedAt ? "wait" : "bad", um?.fetchedAt ? `${ago(um.fetchedAt) || "0"} · ${um.source || ""}` : t("hNone")]);
  const ph = d.pageHealth;
  rows.push([t("hPage"), !ph ? "wait" : ph.composer && ph.model ? "ok" : "bad", !ph ? t("hNone") : [ph.composer ? "✓" : "✗", ph.model || "✗", ph.effort || "–"].join(" / ")]);
  const last = [...tr].reverse().find((x) => /^done:(observed|skip|window)$/.test(x.step));
  const obsOk = last && last.step === "done:observed" && (last.info?.results || []).includes("ok");
  rows.push([t("hLast"), !last ? "wait" : obsOk ? "ok" : "bad", !last ? t("hNone") : `${last.step.slice(5)} ${JSON.stringify(last.info || {}).slice(0, 80)}`]);
  const ul = $("healthList"); ul.replaceChildren();
  for (const [label, state, val] of rows) {
    const li = document.createElement("li"); li.className = state;
    const dot = document.createElement("span"); dot.className = "dot"; dot.textContent = state === "ok" ? "✓" : state === "bad" ? "✗" : "…";
    const l = document.createElement("span"); l.className = "lbl"; l.textContent = label;
    const v = document.createElement("span"); v.className = "val"; v.textContent = val;
    li.append(dot, l, v); ul.append(li);
  }
  $("traceLog").textContent = tr.slice(-25).map((x) => `${fmtTime(x.at)} ${x.step}${x.info ? " " + JSON.stringify(x.info) : ""}`).join("\n") || t("hNone");
}

$("copyLog").addEventListener("click", async () => {
  const d = await data();
  const text = `Token Forecast ${chrome.runtime.getManifest().version}\n` + (d.trace || []).map((x) => `${new Date(x.at).toISOString()} ${x.step}${x.info ? " " + JSON.stringify(x.info) : ""}`).join("\n") +
    `\nhook=${JSON.stringify(d.hookHello || null)} page=${JSON.stringify(d.pageHealth || null)} usageMeta=${JSON.stringify({ ...d.usageMeta, error: d.usageMeta?.error ? "yes" : null })}`;
  try { await navigator.clipboard.writeText(text); $("copyLog").textContent = I.t("hCopied"); setTimeout(() => ($("copyLog").textContent = I.t("hCopyLog")), 1500); } catch (_) {}
});

async function saveSettings(patch) {
  const { settings } = await store.get("settings");
  await store.set({ settings: { ...DEFAULTS, ...(settings || {}), ...patch } });
}

$("lang").addEventListener("change", (e) => saveSettings({ language: e.target.value }));
for (let i = 0; i < 3; i++) {
  $(`th${i}`).addEventListener("change", async () => {
    const vals = [0, 1, 2].map((j) => Math.round(Number($(`th${j}`).value))).filter((v) => v >= 1 && v <= 100);
    const uniq = [...new Set(vals)].sort((a, b) => a - b);
    await saveSettings({ thresholds: uniq.length ? uniq : DEFAULTS.thresholds });
  });
}
$("notif").addEventListener("change", (e) => saveSettings({ notifications: e.target.checked }));
$("panel").addEventListener("change", (e) => { $("pillAuto").disabled = !e.target.checked; saveSettings({ panel: e.target.checked }); });
$("pillAuto").addEventListener("change", (e) => saveSettings({ pillAuto: e.target.checked }));
$("tiko").addEventListener("change", (e) => saveSettings({ tiko: e.target.checked }));
$("advisor").addEventListener("change", (e) => saveSettings({ advisor: e.target.checked }));
$("effortAdvice").addEventListener("change", (e) => saveSettings({ effortAdvice: e.target.checked }));
$("tips").addEventListener("change", (e) => saveSettings({ tips: e.target.checked }));
$("explain").addEventListener("change", (e) => saveSettings({ explain: e.target.checked }));
// Görünüm: tek anahtarla tüm önerileri aç/kapat (tahmin ve limit uyarıları her zaman kalır)
$("view").addEventListener("change", (e) => {
  if (e.target.value === "custom") return;
  const on = e.target.value === "full";
  saveSettings(Object.fromEntries(VIEW_KEYS.map((k) => [k, on])));
});
$("weekly").addEventListener("change", (e) => saveSettings({ weeklyReport: e.target.checked }));
$("openReport").addEventListener("click", () => chrome.runtime.sendMessage({ type: "open:report" }));
$("memory").addEventListener("change", (e) => saveSettings({ memory: e.target.value === "on" ? true : e.target.value === "off" ? false : "auto" }));
$("testNotif").addEventListener("click", () => chrome.runtime.sendMessage({ type: "notify:test" }));
$("resetCal").addEventListener("click", async () => {
  const armed = resetArmed;
  clearTimeout(resetArmed);
  // Onay 6 saniye geçerlidir: sonradan yanlışlıkla basılan düğme öğrenileni silemez
  resetArmed = armed ? 0 : setTimeout(() => { resetArmed = 0; confirmTexts(); }, 6000);
  confirmTexts();
  if (!armed) return;
  await chrome.runtime.sendMessage({ type: "calib:reset" });
  render();
});
$("export").addEventListener("click", async () => {
  const d = await store.get(["calib", "settings", "tier", "usage", "lastContext", "recPrefs", "sends", "learnPersonal", "eco"]);
  const blob = new Blob([JSON.stringify({ format: "token-forecast-backup", formatVersion: 1, extVersion: chrome.runtime.getManifest().version, exportedAt: new Date().toISOString(), ...d }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `token-tahmini-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});
// İçe aktarma: dışa aktarılan yedeği geri yükler (eklentiyi kaldırıp kurunca öğrenilenler kaybolmasın)
const importMsg = (text, ok) => { const p = $("importMsg"); p.hidden = false; p.textContent = text; p.className = "small " + (ok ? "note-ok" : "note-bad"); };
$("import").addEventListener("click", () => {
  if (pendingImport) {
    chrome.runtime.sendMessage({ type: "data:import", data: pendingImport }, (r) => {
      pendingImport = null; confirmTexts();
      importMsg(r?.ok ? I.t("importDone", [String(r.measurements ?? 0)]) : I.t("importBad"), !!r?.ok);
      render();
    });
    return;
  }
  $("importFile").click();
});
$("importFile").addEventListener("change", async (e) => {
  const f = e.target.files?.[0]; e.target.value = "";
  if (!f) return;
  try {
    if (f.size > 5e6) throw new Error("size");
    const j = JSON.parse(await f.text());
    // Eski sürüm yedekleri taşınır; daha yeni sürümün ya da bozuk dosyanın verisi reddedilir (lib/calibrate.js)
    const mig = j && typeof j === "object" && j.calib ? migrateCalib(j.calib) : null;
    if (!mig || !mig.state) throw new Error("format");
    pendingImport = { calib: j.calib, settings: j.settings || null, recPrefs: j.recPrefs || null, sends: Array.isArray(j.sends) ? j.sends : null, learnPersonal: j.learnPersonal || null, eco: j.eco || null };
    const n = mig.state.stats?.n || 0;
    confirmTexts();
    importMsg(I.t("importReady", [String(n), j.exportedAt ? new Date(j.exportedAt).toLocaleDateString(I.locale) : "?"]), true);
  } catch (_) { pendingImport = null; confirmTexts(); importMsg(I.t("importBad"), false); }
});

// Topluluk katkısı: önce göster, sonra kullanıcı isterse kopyala (otomatik gönderim yok)
let contribText = "";
$("comBuild").addEventListener("click", async () => {
  const d = await store.get(["calib", "sends", "recPrefs", "learnFixes", "tier", "settings"]);
  const pre = $("comPreview");
  // Plan okunamadıysa katkı üretilmez: yanlış plan etiketi topluluk önsellerini bozar (Pro varsayma)
  if (!d.tier) { pre.hidden = true; $("comCopy").hidden = true; $("comNote").hidden = false; $("comNote").textContent = I.t("unreadPlan"); return; }
  const c = buildContribution({ calib: d.calib, sends: d.sends || [], recPrefs: d.recPrefs, learnFixes: d.learnFixes, tier: d.tier, extVersion: chrome.runtime.getManifest().version, lang: I.lang });
  if (!Object.keys(c.k).length && !(c.acc.n > 0)) { pre.hidden = true; $("comCopy").hidden = true; $("comNote").hidden = false; $("comNote").textContent = I.t("comEmpty"); return; }
  contribText = contributionText(c);
  pre.textContent = JSON.stringify(c, null, 1); pre.hidden = false;
  $("comCopy").hidden = false; $("comNote").hidden = true;
});
$("comCopy").addEventListener("click", async () => {
  if (!contribText) return;
  try { await navigator.clipboard.writeText(contribText); } catch (_) {}
  $("comNote").hidden = false; $("comNote").textContent = CONTRIB_URL ? I.t("comCopied") : I.t("comNoUrl");
  if (CONTRIB_URL) chrome.tabs.create({ url: CONTRIB_URL });
});

$("refresh").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true; btn.classList.add("spin");
  await chrome.runtime.sendMessage({ type: "usage:refresh" });
  btn.disabled = false; btn.classList.remove("spin");
  render();
});

chrome.storage.onChanged.addListener((ch, area) => {
  if (area === "local" && (ch.usage || ch.usageMeta || ch.settings || ch.calib || ch.tier || ch.trace || ch.hookHello || ch.pageHealth || ch.sends)) render();
});
// Sayfa açık kalırsa "2 sa 10 dk sonra", "az önce güncellendi" gibi yazılar eskimesin
setInterval(() => { if (!document.hidden) render(); }, 30_000);

async function renderConsent() {
  const { consent } = await store.get("consent");
  const J = await makeI18n(((await store.get("settings")).settings || {}).language || "auto");
  const off = !isConsented(consent);
  $("consentBox").hidden = !off;
  if (off) { $("consentText").textContent = J.t("consentPopup"); $("consentBtn").textContent = J.t("consentPopupBtn"); }
}
$("consentBtn").addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL("popup/welcome.html") }));
chrome.storage.onChanged.addListener((ch, area) => { if (area === "local" && (ch.consent || ch.settings)) renderConsent(); });

if (document.documentElement.classList.contains("tab")) { $("settings").open = true; $("health").open = true; }
renderConsent();
render();
chrome.runtime.sendMessage({ type: "usage:refresh" });
