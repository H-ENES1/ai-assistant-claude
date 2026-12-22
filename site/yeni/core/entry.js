// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Beş site örneğinin ortak çekirdeği. Sitelerdeki hap, kart ve öneri taklit değildir: eklentinin kendi tahmin motoru
// (extension/lib), kendi paneli (lib/panel.js) ve content.js'teki kendi görünüm kodu (view.gen.js, build.py çıkarır) çalışır.
import * as fc from "../../../extension/lib/forecast.js";
import * as i18n from "../../../extension/lib/i18n.js";
import * as cls from "../../../extension/lib/classify.js";
import * as adv from "../../../extension/lib/advisor.js";
import { estimateTokens, textLanguage } from "../../../extension/lib/tokens.js";
import { detectDomain } from "../../../extension/lib/domain.js";
import { contextLevel } from "../../../extension/lib/context.js";
import { createPanel } from "../../../extension/lib/panel.js";
import { ecoFromUnits } from "../../../extension/lib/eco.js";
import { warmRegexes } from "../../../extension/lib/warm.js";
import { warmList as domWarm } from "../../../extension/lib/domain.js";
import { makeView } from "./view.gen.js";

const D = window.TFD; // { lang, multi, tx: { dil: { m: eklenti metinleri, s: site metinleri } } }  (build.py yazar)
const LOCALE = { tr: "tr-TR", en: "en-US", de: "de-DE", fr: "fr-FR", es: "es-ES", it: "it-IT", pt: "pt-BR", ru: "ru-RU", ja: "ja-JP", zh: "zh-CN" };
const HTML_LANG = { pt: "pt-BR", zh: "zh-CN" };
export const LANGS = Object.keys(LOCALE);
export const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
export let lang = D.lang;
const L = { fc, i18n, cls, adv };
const S = { settings: {}, pending: [], tier: "claude_pro", calib: { summary: () => ({ measurements: 0, inRangePct: null }) }, i18n: null };
const view = makeView(S, L);

export const s = (k, a = []) => { const v = D.tx[lang].s[k]; return typeof v === "string" ? v.replace(/\$(\d)/g, (_, i) => a[i - 1] ?? "") : v; };
export const t = (k, a) => i18n.format({ message: D.tx[lang].m[k] }, a) || k;
let nf;
function setI18n() {
  const locale = LOCALE[lang]; nf = new Intl.NumberFormat(locale);
  S.i18n = { lang, t, locale, num: (n) => nf.format(Math.round(n)),
    pct: (x) => t("pct", [nf.format(!(x > 0) ? 0 : x < 0.1 ? Math.max(0.01, Math.round(x * 100) / 100) : x < 10 ? Math.round(x * 10) / 10 : Math.round(x))]) };
}
setI18n();
export const pct = (x) => S.i18n.pct(x);
export const num = (n) => S.i18n.num(n);
export const fmt = (x, d = 1) => new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: d }).format(x);

// Bir mesajın bütün hesabı. o: { text, model, effort, tier, used, week, hist: {messages, tokens, minutes}, now }
export function compute(o) {
  const text = o.text || "", now = o.now ?? Date.now(), used = o.used ?? 38, h = o.hist;
  const limited = ["other", "cyrillic", "cjk"].includes(textLanguage(text));
  const pre = (D.pre || {})[text]; let c = pre ? pre.c : cls.classify(text), dom = pre ? pre.d : detectDomain(text, c);
  if (limited) { c = { ...c, type: "explain", confidence: "low", complexity: Math.min(c.complexity || 0, 0.15) }; dom = { domain: "general" }; }
  if (o.cls) c = { ...c, ...o.cls };
  const pt = estimateTokens(text), att = o.att ? { low: o.att * 0.8, mid: o.att, high: o.att * 1.25 } : { low: 0, mid: 0, high: 0 };
  const hist = h?.messages ? { messages: h.messages, tokens: { low: h.tokens * 0.9, mid: h.tokens, high: h.tokens * 1.1 }, lastActivityAt: now - (h.minutes ?? 5) * 60000, partial: false } : { messages: 0, tokens: { low: 0, mid: 0, high: 0 }, partial: false };
  const tier = o.tier || "claude_pro", model = o.model || "Sonnet 5.6";
  // promo: false → tatil kampanyası gibi süreli durumlar site sayılarına katılmaz
  const f = fc.forecastMessage({ promptTokens: pt, attachmentTokens: att, model, effort: o.effort, tier, cls: c, history: hist, memoryOn: true, now, promo: false });
  const usage = { fiveHour: { key: "five_hour", pct: used, resetsAt: Date.now() + (o.resetMin ?? 134) * 60000 }, sevenDay: { key: "seven_day", pct: o.week ?? 22, resetsAt: Date.now() + 3 * 864e5 }, extras: [] };
  const empty = !text.trim();
  const a = empty || limited ? null : adv.advise({ cls: c, dom, fc: f, currentModel: model, effort: f.effort, effortAssumed: f.effortAssumed, historyTokens: h?.tokens || 0, cacheWarm: f.cache === "warm", attachmentTokens: att.mid, emptyPrompt: empty });
  return { at: now, unread: [], cls: c, dom, pt, att, hist, fc: f, view: f, weeklyOnly: false, usage, fit: fc.fitCheck(f, usage), adv: a, empty, langLimited: limited, fableShare: null, modelFrom: "page",
    ctxLevel: contextLevel({ low: f.context.usedLow, high: f.context.used }, f.context.window), tier };
}
const vmOf = (r) => { S.tier = r.tier; S.usage = r.usage; return view.viewModel(r); };
export const headline = (r) => { const v = view.bannerVM(r); return v ? { title: v.title, detail: v.detail, icon: v.icon, tone: v.tone, compare: v.compare } : null; };
export const fits = (r) => r.fit.worst?.status || "ok"; // ok | maybe | no
export const warnings = (r) => vmOf(r).warnings;
export const mod = (k) => fc.MODELS[k.toLowerCase()];
export const eco = (units) => ecoFromUnits(units);

// Gerçek paneli bir mesaj kutusuna bağlar. Kutu ekranda değilse panel gizlenir.
export function mount(anchor, { banner = true, more = null } = {}) {
  let vis = false;
  const p = createPanel({ getAnchor: () => (vis ? anchor : null), onMore: () => more?.(), onBannerHide: () => { hid = true; p.updateBanner(null); }, onBannerFeedback() {}, onBannerRelabel() {} });
  document.documentElement.lastElementChild.shadowRoot.querySelector(".card").setAttribute("aria-label", t("cardTitle"));
  let last = null, hid = false;
  const draw = () => { p.update(vis && last ? vmOf(last) : null); const b = vis && banner && !hid && last && innerWidth > 640 ? view.bannerVM(last) : null; p.updateBanner(b ? { ...b, feedback: null, sections: b.sections.map((x) => ({ ...x, fix: undefined })) } : null); };
  new IntersectionObserver((e) => { vis = e[e.length - 1].isIntersecting; draw(); }).observe(anchor);
  return { set(r) { if (r?.empty) hid = false; last = r; draw(); return r; }, draw, panel: p };
}

// Gerçek kartın / önerinin / hapın sabit kopyası: sayfa akışında durur, büyütülebilir.
const CSS_FIX = `:host{display:block;all:initial;display:block}.wrap,.banner{position:static!important;z-index:auto!important;display:block!important;opacity:1!important}.card{position:static!important;display:block!important;width:100%!important;max-height:none!important;overflow:visible!important;opacity:1!important;visibility:visible!important;transform:none!important;pointer-events:auto!important}.pill{cursor:default}.banner{width:100%!important}.x,.more,.foot,.reset,.banner .x{display:none!important}`;
export function part(el, r, what = "card", { dark = false, css = "", open = false, sec = 3 } = {}) {
  const p = createPanel({ getAnchor: () => null }), root = document.documentElement.lastElementChild.shadowRoot;
  p.update(vmOf(r)); root.querySelector('.card').removeAttribute('role'); root.querySelector('.card').removeAttribute('aria-modal');
  const b = view.bannerVM(r); if (what === "banner" && b) p.updateBanner({ ...b, feedback: null, sections: b.sections.slice(0, sec).map((x) => ({ ...x, fix: undefined })) });
  const st = root.querySelector("style").textContent, w = root.querySelector(".wrap"), bn = root.querySelector(".banner");
  if (what === "card") w.querySelector(".pill").remove(); if (what === "pill") w.querySelector(".card").remove();
  if (what === "banner" && open) bn.querySelector('[data-act="why"]')?.click();
  const html = (what === "banner" ? bn : w).outerHTML; p.destroy();
  const sr = el.shadowRoot || el.attachShadow({ mode: "open" }); el.dataset.theme = dark ? "dark" : "light";
  sr.innerHTML = `<style>${st}${CSS_FIX}${css}</style>${html}`;
  sr.querySelectorAll("button,[tabindex]").forEach((x) => { x.tabIndex = -1; });
  return sr;
}

// Metinleri yazar. data-k: düz metin ya da güvenilir site HTML'i (hepsi depodan gelir, kullanıcı metni asla).
export function fill(root = document) {
  root.querySelectorAll("[data-k]").forEach((e) => { const v = s(e.dataset.k); if (typeof v === "string") e.innerHTML = v; });
  root.querySelectorAll("[data-kp]").forEach((e) => { e.textContent = s("u").pt[+e.dataset.kp]; }); // örnek mesaj
  root.querySelectorAll("[data-kph]").forEach((e) => { e.placeholder = s(e.dataset.kph); });
  root.querySelectorAll("[data-kal]").forEach((e) => { e.setAttribute("aria-label", s(e.dataset.kal)); });
  root.querySelectorAll("[data-shot]").forEach((e) => { const f = `ekran/${lang === "tr" ? "tr" : "en"}/${e.dataset.shot}.webp`; e.src = (D.assets && D.assets[f]) || (D.up || "") + f; e.alt = s(e.dataset.alt || "alt3"); });
  root.querySelectorAll("[data-vid]").forEach((e) => { e.href = lang === "tr" ? "https://www.youtube.com/watch?v=0c4zPDzFAXE" : "https://www.youtube.com/watch?v=ud46oLRb4Fw"; });
  document.documentElement.lang = HTML_LANG[lang] || lang;
}
// Motorun ilk çalışması ağırdır (düzenli ifadeler derlenir). Örnek mesajların analizi derlemede yapılmıştır (D.pre), sayfa
// onlarla hemen çizilir; işler tek tek sıraya girer. İfadeler sayfa yüklendikten sonra boşta küçük dilimlerle ısınır (hot).
export let hot = false; const onHot = []; export const whenHot = (f) => (hot ? f() : onHot.push(f));
let ready = false, busy = false; const jobs = [];
const drain = () => { if (busy || !ready) return; busy = true; const step = () => { const f = jobs.shift(); if (!f) { busy = false; return; } try { f(); } catch (e) { console.error(e); } setTimeout(step); }; step(); };
export function q(f) { jobs.push(f); drain(); }
setTimeout(() => { ready = true; drain(); });
const warm = () => (jobs.length || busy ? setTimeout(warm, 60) : warmRegexes([...cls.warmList(), ...domWarm()], { sliceMs: 6 }).then(() => { hot = true; onHot.forEach((f) => f()); }));
if (document.readyState === "complete") setTimeout(warm, 200); else addEventListener("load", () => setTimeout(warm, 200));

const onLang = [];
export const onChange = (f) => { onLang.push(f); };
export function setLang(l) { if (!D.tx[l]) return; lang = l; setI18n(); fill(); document.querySelectorAll("select[data-lang]").forEach((e) => { e.value = l; }); onLang.forEach((f) => f(l)); }
export function start(f) {
  // Dil seçici: yayındaki sürümde ilgili sayfaya gider, tek dosyalık önizlemede metinleri değiştirir
  document.querySelectorAll("select[data-lang]").forEach((e) => { e.value = lang; e.addEventListener("change", () => { try { localStorage.setItem("tf-lang", e.value); } catch (_) {} if (D.multi) setLang(e.value); else location.href = (D.up || "./") + (e.value === "tr" ? "" : e.value + "/"); }); });
  if (D.multi) { let l = null; try { l = localStorage.getItem("tf-lang"); } catch (_) {} if (l && l !== lang && D.tx[l]) { lang = l; setI18n(); document.querySelectorAll("select[data-lang]").forEach((e) => { e.value = l; }); } fill(); }
  const g = () => q(() => f(lang)); onLang.push(g); g();
}
export const $ = (q, r = document) => r.querySelector(q);
export const $$ = (q, r = document) => [...r.querySelectorAll(q)];
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
// Kaydırma döngüsü: yalnız kaydırınca ya da boyut değişince çalışır
export function onScroll(f) { let q = 0; const go = () => { q = 0; f(scrollY, innerHeight); }, ask = () => { if (!q && ready) q = requestAnimationFrame(go); }; addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask, { passive: true }); jobs.push(ask); drain(); return ask; }

// Mesaj kutusu ve ayarları: data-c="text|model|effort|tier|used|hist" öğelerini doldurur, değişince f(değerler) çağırır.
export const MODELS = ["Haiku 5.5", "Sonnet 5.6", "Opus 5.6", "Fable 5.2"], EFFORTS = [["low", "eLow"], ["medium", "eMed"], ["high", "eHigh"], ["xhigh", "eXh"], ["max", "eMax"]];
const TIERS = [["claude_free", "Free"], ["claude_pro", "Pro"], ["claude_team", "Team"], ["claude_max_5x", "Max"], ["claude_max_20x", "Ultra"]];
export const HIST = { new: null, mid: { messages: 6, tokens: 8000, minutes: 5 }, long: { messages: 60, tokens: 190000, minutes: 95 } };
export function controls(root, f, init = {}) {
  const c = {}; root.querySelectorAll("[data-c]").forEach((e) => { c[e.dataset.c] = e; });
  const st = { text: "", model: "Sonnet 5.6", effort: "medium", tier: "claude_pro", used: 38, hist: "new", ...init };
  const opts = { model: () => MODELS.map((m) => [m, m]), effort: () => EFFORTS.map(([k, x]) => [k, s(x)]), tier: () => TIERS, hist: () => [["new", s("chNew")], ["mid", s("chMid")], ["long", s("chLong")]] };
  const draw = () => { for (const k in opts) if (c[k]) { c[k].replaceChildren(...opts[k]().map(([v, n]) => { const o = el("option", "", n); o.value = v; return o; })); c[k].value = st[k]; } if (c.used) c.used.value = st.used; };
  const get = () => ({ ...st, hist: HIST[st.hist] });
  const fire = (src) => f(get(), src);
  for (const k in c) {
    if (k === "text") { c.text.value = st.text; c.text.addEventListener("input", () => { st.text = c.text.value; fire("text"); }); }
    else c[k].addEventListener(k === "used" ? "input" : "change", () => { st[k] = k === "used" ? +c[k].value : c[k].value; fire(k); });
  }
  draw(); onLang.push(draw);
  return { el: c, get, set(o, src = "set") { Object.assign(st, o); if ("text" in o && c.text) c.text.value = o.text; for (const k of ["model", "effort", "tier", "hist", "used"]) if (k in o && c[k]) c[k].value = o[k]; fire(src); } };
}
export const presets = () => s("u").pl.map((n, i) => ({ name: n, text: s("u").pt[i] }));
// "çeviri" geçen iki istek: biri çeviri, biri yapım işi (iş türü analizi Türkçe ve İngilizce mesajlarda çalışır)
export const two = () => (lang === "tr" ? ["Bu paragrafı İngilizceye çevir: Yarın sabahki toplantıya katılamayacağım.", "Çeviri sistemi olan bir web sitesi yaptıracağım, bu zor bir iş"] : ["Translate this paragraph into Turkish: I can't make tomorrow morning's meeting.", "I need a website built with a translation system, it is a hard job"]);
export const long = () => s("u").pt[3];
