// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Karşılama ve açık onay sayfası (ilk kurulumda açılır). Onay verilmeden eklenti claude.ai'de hiçbir şey okumaz.
import { makeI18n, LANGS } from "../lib/i18n.js";
import { CONSENT_VERSION, isConsented } from "../lib/consent.js";
import { PRIVACY_URL } from "../lib/config.js";

const $ = (id) => document.getElementById(id);
const store = chrome.storage.local;
const KEYS = ["welTitle", "welLead", "welReadTitle", "welRead1", "welRead2", "welRead3", "welStoreTitle", "welStore", "welNeverTitle", "welNever"];

let shown = null; // alttaki notun anahtarı: dil değişince not da yeni dilde yazılır
async function paint() {
  const { settings, consent } = await store.get(["settings", "consent"]);
  const I = await makeI18n(settings?.language || "auto");
  document.documentElement.lang = I.lang;
  document.title = I.t("welTitle");
  for (const k of KEYS) $(k).textContent = I.t(k);
  $("welPolicy").textContent = I.t("welPolicy"); $("welPolicy").href = PRIVACY_URL;
  $("accept").textContent = I.t("welAccept"); $("later").textContent = I.t("welLater");
  if (!$("lang").options.length) {
    for (const [code, l] of Object.entries(LANGS)) { const o = document.createElement("option"); o.value = code; o.textContent = l.name; $("lang").append(o); }
  }
  $("lang").value = I.lang;
  $("open").textContent = I.t("welOpen");
  if (isConsented(consent)) shown = "welDone";
  if (shown) done(I, shown);
  return I;
}
function done(I, key) {
  shown = key;
  const ok = key === "welDone";
  $("result").hidden = false; $("resultText").textContent = I.t(key); $("result").classList.toggle("ok", ok);
  $("actions").hidden = ok; $("open").hidden = !ok;
}

let I = await paint();
$("lang").addEventListener("change", async (e) => {
  const { settings } = await store.get("settings");
  await store.set({ settings: { ...(settings || {}), language: e.target.value } });
  I = await paint();
});
$("accept").addEventListener("click", async () => {
  // Firefox (MV3): claude.ai site izni kurulumda kapalı gelebilir; izin isteği kullanıcı tıklamasının içinde ve
  // ondan önce hiçbir await olmadan yapılmalı. Chrome'da zorunlu izin zaten verilidir, istek sessizce true döner.
  let site = true;
  try { if (chrome.permissions?.request) site = await chrome.permissions.request({ origins: ["https://claude.ai/*"] }); } catch (_) { site = true; }
  if (!site) { done(I, "welNeedSite"); return; }
  await store.set({ consent: { v: CONSENT_VERSION, at: Date.now() } });
  done(I, "welDone");
});
// Chrome, eklenti kurulmadan önce açılmış sekmelere eklentiyi sokmaz: orada hap hiç görünmez ve eklenti bozuk sanılır. Açık bir
// claude.ai sekmesinde eklenti çalışıyorsa ona geçilir; çalışmıyorsa sekme yenilenmez (yazılan taslak gidebilir), yeni sekme açılır.
$("open").addEventListener("click", async () => {
  try {
    for (const tab of await chrome.tabs.query({ url: "https://claude.ai/*" })) {
      if (!(await chrome.tabs.sendMessage(tab.id, { type: "tab:ping" }).then((r) => !!r?.ok, () => false))) continue;
      await chrome.tabs.update(tab.id, { active: true });
      await chrome.windows?.update(tab.windowId, { focused: true });
      return;
    }
  } catch (_) {}
  chrome.tabs.create({ url: "https://claude.ai/new" });
});
$("later").addEventListener("click", () => done(I, "welLaterNote"));
