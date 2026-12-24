// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Haftalık rapor sayfası. Veri: chrome.storage.local "sends" (metin içermeyen gönderim kayıtları).
import { makeI18n } from "../lib/i18n.js";
import { weeklyReport, sendsCsv } from "../lib/report.js";
import { renderEco } from "./report-eco.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const still = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (_) { return true; } };
// Bölüm ekrana girince bir kez oynar: aşağıdaki grafikler görünmeden dolup bitmesin. Hareket azaltmada ve veri yenilenince oynamaz.
const played = new Set();
function onView(box, cls = "play") {
  if (played.has(box) || still() || !("IntersectionObserver" in window)) { box.classList.remove("wait"); return; }
  played.add(box);
  box.classList.add("wait");
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    requestAnimationFrame(() => { box.classList.add(cls); box.classList.remove("wait"); });
    setTimeout(() => box.classList.remove(cls), 3000); // sonraki yeniden çizimde (pencere boyu, yeni veri) baştan oynamasın
  }, { threshold: 0.25 });
  io.observe(box);
}
const FAM = { haiku: "Haiku", sonnet: "Sonnet", opus: "Opus", fable: "Fable", unknown: "?" };
let I = null, weekOf = null;

function drawWeek(wd, r) {
  wd.replaceChildren();
  const maxC = Math.max(1e-9, ...r.days.flatMap((x) => x.msgs.map((m) => m.spent)));
  // En kalabalık gün sütuna sığacak en büyük ölçek (alan ∝ harcama; çok küçükler görünsün diye en az sml piksel)
  const colW = Math.max(34, (wd.clientWidth || 900) / r.days.length - 18), colH = 150, sml = 5;
  const size = (m, k) => Math.max(sml, Math.round(k * Math.sqrt(m.spent / maxC)));
  let big = Math.min(72, colW);
  while (big > 8 && r.days.some((x) => x.msgs.reduce((s, m) => s + (size(m, big) + 3) ** 2, 0) > 0.62 * colW * colH)) big -= 2;
  for (const [d, x] of r.days.entries()) {
    const col = el("div", "wday"), st = el("div", "st");
    col.style.setProperty("--d", String(d));
    for (const [i, m] of [...x.msgs].sort((a, b) => b.spent - a.spent).entries()) {
      const dot = el("i", m.top ? "hi" : ""), px = size(m, big);
      dot.style.setProperty("--i", String(Math.min(i, 24)));
      dot.style.width = dot.style.height = `${px}px`;
      dot.title = `${new Date(m.at).toLocaleTimeString(I.locale, { hour: "2-digit", minute: "2-digit" })} · ${I.pct(m.spent)}`;
      st.append(dot);
    }
    col.append(st, el("div", "nm", new Date(x.at).toLocaleDateString(I.locale, { weekday: "short", day: "numeric" })));
    wd.append(col);
  }
}
// Pencere boyu değişince noktalar yeni sütun enine göre yeniden ölçeklenir
let sizeT = 0;
window.addEventListener("resize", () => { clearTimeout(sizeT); sizeT = setTimeout(() => { if (weekOf?.enough) drawWeek($("wdots"), weekOf); }, 150); });

async function render() {
  const { settings, sends = [], eco = null, usageHist = [] } = await chrome.storage.local.get(["settings", "sends", "eco", "usageHist"]);
  I = await makeI18n(settings?.language || "auto");
  const t = I.t;
  document.documentElement.lang = I.lang;
  document.title = t("rpTitle");
  $("title").textContent = t("rpTitle");
  $("csv").textContent = t("rpCsv");
  $("back").textContent = t("rpBack");
  const now = Date.now();
  const r = weeklyReport(sends, now, usageHist);
  const day = (ms) => new Date(ms).toLocaleDateString(I.locale, { day: "numeric", month: "short" });
  $("range").textContent = t("rpRange", [day(r.from), day(r.to)]);
  $("csv").disabled = !sends.length;

  if (!r.enough) {
    $("empty").hidden = false; $("main").hidden = true; $("heroMain").hidden = true;
    $("empty").textContent = t("rpNoData");
    return;
  }
  $("empty").hidden = true; $("main").hidden = false; $("heroMain").hidden = false;
  const pctN = (x) => t("pct", [String(Math.round(x * 100))]);
  const one = (x) => (Math.round(x * 10) / 10).toLocaleString(I.locale);

  // Kutucuklar
  const tiles = $("tiles"); tiles.replaceChildren();
  const tile = (lbl, val, sub, hot) => { const d = el("div", "tile" + (hot ? " hot" : "")); d.append(el("div", "lbl", lbl), el("div", "val", val), el("div", "sub", sub)); tiles.append(d); };
  const ch = r.nChange === null ? t("rpChangeNone") : Math.abs(r.nChange) < 0.05 ? t("rpChangeSame") : t(r.nChange > 0 ? "rpChangeUp" : "rpChangeDown", [String(Math.round(Math.abs(r.nChange) * 100))]);
  tile(t("rpMsgs"), I.num(r.n), `${t("rpChats", [String(r.chats)])} · ${ch}`);
  if (r.sessionsEq >= 1) tile(t("rpSpent"), t("rpSessions", [one(r.sessionsEq)]), t("rpSpentSub", [I.pct(r.spent)]));
  else tile(t("rpSpent"), I.pct(r.spent), t("rpSpentSmall"));
  tile(t("rpPeak"), pctN(r.peak.share), t("rpPeakSub", [pctN(r.peak.nShare)]), r.peak.share >= 0.25);
  tile(t("rpSave"), r.advice.savePot > 0 ? I.pct(r.advice.savePot) : "–", r.advice.save ? t("rpSaveSub", [String(r.advice.save)]) : t("rpSaveNone"), r.advice.savePot >= 2);

  // Haftanın noktaları: her nokta bir mesaj, alanı harcadığı limitle orantılı; listedeki en pahalı üçü sarı
  const wd = $("wdots");
  weekOf = r;
  drawWeek(wd, r);
  onView(wd);
  wd.setAttribute("aria-label", t("rpDots")); $("wdNote").textContent = t("rpDots");

  // Bu hafta kurtarılan su ve enerji (tahmin) + kurulumdan beri toplam
  renderEco({ $, I, sends, eco, now });

  // Öneriler
  const hm = (h) => { const d = new Date(); d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0); return d.toLocaleTimeString(I.locale, { hour: "2-digit", minute: "2-digit" }); };
  const tips = $("tips"); tips.replaceChildren();
  $("tipsTitle").textContent = t("rpTips");
  for (const tp of r.tips) {
    let params = tp.params.map(String);
    if (tp.key === "tip_peak") params = [String(tp.params[0]), `${hm(r.peakHours.start)}–${hm(r.peakHours.end)}`];
    if (tp.key === "tip_advice") params = [I.pct(tp.params[0]), String(tp.params[1])];
    if (tp.key === "tip_effort_over") params = [String(tp.params[0]), I.pct(tp.params[1])];
    if (tp.key === "tip_domain_save") params = [t(`dom_${tp.params[0]}`), String(tp.params[1])];
    const li = el("li", tp.key === "tip_good" ? "good" : "", t(tp.key, params));
    tips.append(li);
  }
  $("tipsSec").hidden = !r.tips.length;

  // Çubuklar
  const bars = (box, rows, name) => {
    box.replaceChildren();
    for (const x of rows) {
      const row = el("div", "brow");
      row.style.setProperty("--i", String(box.childElementCount));
      const tr = el("i", "track dots"); tr.style.setProperty("--u", (100 * x.share).toFixed(1));
      row.append(el("span", "name", name(x)), tr, el("span", "v", pctN(x.share)));
      row.title = `${name(x)}: ${x.n} · ${pctN(x.share)}`;
      box.append(row);
    }
    onView(box);
  };
  $("famTitle").textContent = t("rpByModel");
  bars($("fam"), r.byFam, (x) => FAM[x.key] || x.key);
  $("typeTitle").textContent = t("rpByType");
  bars($("types"), r.byType, (x) => (x.key === "unknown" ? t("rpOther") : t(`type_${x.key}`)));

  // Alanlar (konu) ve alt başlıklar
  $("domTitle").textContent = t("rpByDomain");
  bars($("doms"), r.byDomain, (x) => (x.key === "unknown" ? t("rpOther") : t(`dom_${x.key}`)));
  const subs = $("subs"); subs.replaceChildren();
  for (const x of r.bySub.slice(0, 10)) {
    const [d, sb] = String(x.key).split("|");
    const lbl = d && sb ? t(`sub_${d}_${sb}`) : "";
    if (!lbl) continue;
    const sp = el("span"); sp.append(document.createTextNode(lbl + " "), el("b", "", pctN(x.share))); subs.append(sp);
  }
  $("domNote").textContent = t("rpDomainNote");
  // Effort ayarları
  $("effTitle").textContent = t("rpByEffort");
  bars($("effs"), r.byEffort, (x) => (x.key === "unknown" || x.key === "auto" ? t("rpOther") : t(`eff_${x.key}`)));
  $("effNote").textContent = r.effort.over ? t("rpEffOver", [String(r.effort.over), I.pct(r.effort.overPot)]) : t("rpEffOk");

  // Saat haritası
  $("heatTitle").textContent = t("rpHeat");
  const heat = $("heat"); heat.replaceChildren();
  const days = t("rpDays").split(",");
  heat.append(el("span"));
  for (let h = 0; h < 24; h++) heat.append(el("span", "hl", h % 3 === 0 ? String(h) : ""));
  const { start, end } = r.peakHours;
  const inPeak = (h) => (start <= end ? h + 0.5 > start && h + 0.5 < end : h + 0.5 > start || h + 0.5 < end);
  for (let d = 0; d < 7; d++) {
    heat.append(el("span", "dl", days[d] || ""));
    for (let h = 0; h < 24; h++) {
      const v = r.heat[d][h];
      const pk = d < 5 && inPeak(h);
      const c = el("span", "c" + (v > 0 ? " on" : "") + (pk ? " pk" : ""));
      // Yoğun saat alanının köşeleri yuvarlak
      if (pk && (d === 0 || d === 4)) { const l = h === 0 || !inPeak(h - 1), rr = h === 23 || !inPeak(h + 1); if (l) c.classList.add(d ? "p2" : "p0"); if (rr) c.classList.add(d ? "p3" : "p1"); }
      c.style.setProperty("--i", String(h));
      if (v > 0) c.style.setProperty("--s", (0.92 * Math.sqrt(v / Math.max(1, r.heatMax))).toFixed(3));
      c.title = `${days[d]} ${String(h).padStart(2, "0")}:00 · ${v}`;
      heat.append(c);
    }
  }
  onView(heat);
  heat.setAttribute("aria-label", t("rpHeat"));
  $("heatNote").textContent = t("rpHeatPeak");


  // Öğrenme kanıtı: kendi ölçümlerinden, zamanla tahmin hatası düşüyor mu?
  const ln = r.learning, fx = (x) => (Math.round(x * 100) / 100).toLocaleString(I.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  $("learnTitle").textContent = t("rpLearn");
  const lc = $("learnChart"); lc.replaceChildren();
  if (ln.verdict === "few") {
    $("learnMsg").textContent = t("rpLearnFew", [String(ln.measured), String(Math.max(0, 30 - ln.measured))]);
    $("learnNote").textContent = "";
  } else {
    $("learnMsg").textContent = t(ln.verdict === "better" ? "rpLearnBetter" : ln.verdict === "worse" ? "rpLearnWorse" : "rpLearnSame", [fx(ln.first.factor), fx(ln.last.factor)]) +
      " " + t("rpLearnRange", [pctN(ln.first.inRange), pctN(ln.last.inRange)]);
    const maxF = Math.max(2, ...ln.curve.map((x) => x.factor));
    const bars = ln.curve.slice(-24);
    for (const [i, x] of bars.entries()) {
      const b = el("div", "lb");
      b.style.setProperty("--i", String(i));
      const h = Math.round(78 * (Math.log(x.factor) / Math.log(maxF)));
      const bar = el("i"); bar.style.height = Math.max(4, h) + "%";
      b.title = t("rpLearnBar", [String(x.from), String(x.to), fx(x.factor)]);
      b.append(el("span", "", fx(x.factor)), bar);
      lc.append(b);
    }
    onView(lc);
    lc.setAttribute("aria-label", t("rpLearn"));
    $("learnNote").textContent = t("rpLearnNote");
  }

  // En pahalı mesajlar
  $("topTitle").textContent = t("rpTop");
  const top = $("top"); top.replaceChildren();
  for (const x of r.top) {
    const li = el("li");
    const when = new Date(x.at).toLocaleString(I.locale, { weekday: "short", hour: "2-digit", minute: "2-digit" });
    li.append(el("strong", "", I.pct(x.spent)), 
      el("span", "meta", `${x.measured ? t("rpMeasured") : t("rpEstimated")} · ${when} · ${FAM[x.fam] || "?"}${x.eff && x.eff !== "auto" ? " (" + t(`eff_${x.eff}`) + ")" : ""} · ${t(`type_${x.type}`)}${x.dom && x.dom !== "general" ? " · " + t(`dom_${x.dom}`) : ""}`));
    if (x.reasons.length) { const w = el("div", "why"); for (const k of x.reasons) w.append(el("span", "", t(`cr_${k}`))); li.append(w); }
    top.append(li);
  }

  // İsabet
  $("accTitle").textContent = t("rpAcc");
  $("acc").textContent = r.accuracy.measured ? t("rpAccVal", [String(r.accuracy.measured), String(r.accuracy.inRange)]) : t("rpAccNone");
  $("measured").textContent = t("rpMeasuredShare", [pctN(r.measuredShare)]);
  $("privacy").textContent = t("rpPrivacy");
}

$("csv").addEventListener("click", async () => {
  const { sends = [] } = await chrome.storage.local.get("sends");
  const blob = new Blob([sendsCsv(sends)], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `token-tahmini-gonderimler-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});

chrome.storage.onChanged.addListener((ch, area) => { if (area === "local" && (ch.sends || ch.settings || ch.eco)) render(); });
render();
