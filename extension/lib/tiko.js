// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Tiko: mesaj kutusunun yanında yaşayan minik maskot (28 px). 0.17'den beri yüzsüz, canlı bir top kümesidir; sitedeki Tiko'nun aynısı
// (site/build/index.src.html). Her duruş topların bir dizilişi ve bir ritmidir.
// Ne yaptığına lib/tiko-state.js karar verir; bu dosya çizer ve hareket ettirir.
//
// Kurallar (hepsi testlerde denetlenir):
// - Metin okunmaz. Bu dosya sayfadan yalnızca kutu koordinatı alır: imleç (seçim aralığının kutusu),
//   mesaj kutusu, hap/bildirim, cevabın üst kenarı. Öğelerin içeriğine bakan hiçbir çağrı yoktur.
// - Shadow DOM; her şey pointer-events:none, yalnızca Tiko'nun gövdesi tıklanabilir.
// - requestAnimationFrame yalnızca Tiko yer değiştirirken (ve bir olaydan sonra tek seferlik ölçüm için) çalışır.
//   Duruşlar CSS animasyonudur. Her karede önce okuma (ölçüm), sonra tek bir transform yazımı yapılır.
// - Sekme gizliyken hiçbir şey çalışmaz. prefers-reduced-motion açıkken kıpırdamayan küçük bir ikondur.
// - Sayfa yapısı beklenmedik biçimde değişirse sessizce gizlenir; hata fırlatmaz.

import { initial, reduce, view, deadline } from "./tiko-state.js";

// Tiko 11 toptur: on mavi, bir sarı. Yüzü yoktur; canlılığı hareketinden gelir. Nokta dilindeki renkler onda da aynı anlama gelir:
// mavi bilgi, sarı dikkat, kırmızı sığmaz (CSS: --c gövde, --a sarı top).
// Her duruş bir diziliştir: 14 × 17 birimlik kutuda topların merkezleri. Sıra: sarı top, sonra üstten alta gövde. Duruş değişince
// toplar yerlerine yay gibi gider (CSS geçişi); sitedeki Tiko da aynı dizilişi kullanır (site/build/index.src.html TIKO_BALLS).
const TIKO_R = 1.66;
const TIKO_BALLS = [[7, 6.1], [3.5, 9.15], [7, 9.15], [10.5, 9.15], [1.75, 12.2], [5.25, 12.2], [8.75, 12.2], [12.25, 12.2], [3.5, 15.25], [7, 15.25], [10.5, 15.25]];
const ring = (r, cy = 9.6) => [[7, cy], ...Array.from({ length: 10 }, (_, i) => [7 + r * Math.sin((i / 10) * 2 * Math.PI), cy - r * Math.cos((i / 10) * 2 * Math.PI)])];
const spread = (k, cy) => TIKO_BALLS.map(([x, y]) => [7 + (x - 7) * k, cy + (y - cy) * k]);
const FORMS = {
  // cevabın üstünde: alçak iki sıra, üstlerinden dalga geçer
  sit: [[7, 9.15], [1.75, 12.2], [5.25, 12.2], [8.75, 12.2], [12.25, 12.2], [0, 15.25], [3.5, 15.25], [7, 15.25], [10.5, 15.25], [14, 15.25], [7, 12.2]],
  // uyku: yere yığılır
  sleep: [[14.6, 12.6], [1.75, 12.3], [5.25, 12.3], [8.75, 12.3], [-1.75, 15.3], [1.75, 15.3], [5.25, 15.3], [8.75, 15.3], [12.25, 15.3], [15.75, 15.3], [12, 12.3]],
  // gönder: sarı top önde, gerisi kuyruk
  fly: [[7, -3], [5.3, 0], [8.7, 0], [7, 3], [5.3, 6], [8.7, 6], [7, 9], [5.6, 11.6], [8.4, 11.6], [7, 14], [7, 16.4]],
  // sevilme: kalp (2 + 5 + 3 + 1 top, sarı ortada)
  pet: [[7, 8.4], [3.6, 5], [10.4, 5], [0.2, 8.4], [3.6, 8.4], [10.4, 8.4], [13.8, 8.4], [3.6, 11.8], [7, 11.8], [10.4, 11.8], [7, 15.2]],
  // sığmayacak: toplar açılır, yol keser
  stop: spread(1.3, 13.5),
  dizzy: ring(5.4), dance: ring(5), party: ring(6.4, 8.6),
  // gerinme: uzun sütun
  stretch: [[7, 0.2], [5.3, 3], [8.7, 3], [5.3, 6.05], [8.7, 6.05], [5.3, 9.1], [8.7, 9.1], [5.3, 12.15], [8.7, 12.15], [5.3, 15.2], [8.7, 15.2]]
};
FORMS.yawn = FORMS.stretch;
const u = (x) => Math.round(x * 100) / 100;
const place = (list) => list.map(([x, y], i) => `translate(${u(x)}px, ${u(y)}px)`);
const FORM_CSS = place(TIKO_BALLS).map((t, i) => `.b${i} { transform: ${t}; --i: ${i}; --h: ${u((15.25 - TIKO_BALLS[i][1]) / 9.15)}; }`).join("\n") + "\n" +
  Object.entries(FORMS).map(([k, list]) => place(list).map((t, i) => `.p-${k} .b${i} { transform: ${t}; }`).join(" ")).join("\n");
const SVG = `<svg viewBox="0 0 14 17" aria-hidden="true" focusable="false"><g class="grp">${TIKO_BALLS.map((_, i) => `<g class="b b${i}"><circle r="${TIKO_R}"/></g>`).reverse().join("")}</g></svg>`;

const W = 28, H = 34;             // ızgara × 2 px
const SPRING_K = 170, SPRING_C = 24; // yay: hafifçe geç kalır, taşmadan oturur (sönüm oranı ≈ 0,92)
const TOP_SAFE = 52;              // claude.ai'nin üst çubuğunun altında kalmasın
const FAR = 600;                  // bundan uzağa yürümez, orada belirir
const EDGE = 12;                  // mesaj kutusunun yan kenarlarından pay
const MENU_SEL = '[role="menu"], [role="listbox"], [data-radix-popper-content-wrapper], [data-radix-menu-content], [role="dialog"]';

const CSS = `
:host { all: initial; }
.mv { position: fixed; left: 0; top: 0; width: ${W}px; height: ${H}px; z-index: 2147483644; pointer-events: none; will-change: transform; transition: opacity .16s linear; }
.mv.gone { opacity: 0; visibility: hidden; transition: opacity .16s linear, visibility 0s .16s; }
/* Altında sohbet yazısı ya da düğme var: saydamlaşır ve tıklamayı geçirir */
.mv.ghost .tk { opacity: .32; }
.mv.ghost .hit { pointer-events: none; }
.tk { position: absolute; inset: 0; transform-origin: 50% 100%; --lx: 0; --ly: 0; transition: opacity .16s linear; --c: #1d4dff; --a: #ffd02f; }
.sh { position: absolute; left: 4px; right: 4px; bottom: -2px; height: 4px; border-radius: 50%; background: rgba(0,0,0,.18); }
.sp { position: absolute; inset: 0; transform-origin: 50% 100%; }
svg { position: absolute; inset: 0; width: 100%; height: 100%; filter: drop-shadow(0 0 .6px rgba(255,255,255,.75)); overflow: visible; transform-origin: 50% 100%; pointer-events: none; }
/* Yalnızca gövde tıklanabilir */
.hit { position: absolute; left: 2px; right: 2px; top: 4px; bottom: 0; pointer-events: auto; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
.dragging .hit { cursor: grabbing; }
.f-strain, .f-worry { --c: #ffd02f; --a: #1d4dff; }
.f-alarm { --c: #ff4b2b; }
.p-sleep { --c: #6f8bff; }
.b { transition: transform .5s cubic-bezier(.3, 1.45, .5, 1); transition-delay: calc(var(--i) * 12ms); }
/* Renk, toptan topa atlayarak değişir: iki renk arasında geçiş yapmak (mavi → sarı) araya kirli bir gri sokuyordu */
.b circle { fill: var(--c); transition: fill .01s linear calc(var(--i) * 32ms); transform-box: fill-box; transform-origin: 50% 50%; }
.b0 circle { fill: var(--a); }
${FORM_CSS}

/* Her zaman: her top kendi ritminde nefes alır ve hafifçe gezinir (süreler farklı: hareket hiç aynı kareye dönmez) */
.b circle { animation: br 2.7s ease-in-out infinite, dr 4.3s ease-in-out infinite; animation-delay: calc(var(--i) * -.41s), calc(var(--i) * -.77s); }
@keyframes br { 0%, 100% { scale: 1; } 50% { scale: .88; } }
@keyframes dr { 0%, 100% { translate: 0 0; } 25% { translate: .22px -.18px; } 50% { translate: -.05px .22px; } 75% { translate: -.24px -.08px; } }
.b0 circle { animation: br 2.7s ease-in-out infinite, bnc 2.1s cubic-bezier(.4, 0, .6, 1) infinite; }
@keyframes bnc { 0%, 62%, 100% { translate: 0 0; } 74% { translate: 0 -1.7px; } 86% { translate: 0 0; } 92% { translate: 0 -.4px; } }
.grp { transform-origin: 7px 17px; transform: skewX(calc(var(--lx) * -7deg)); transition: transform .4s cubic-bezier(.3, 1.4, .5, 1); }
@keyframes hop { 0%, 100% { transform: translateY(0); } 40% { transform: translateY(-4px); } }

/* Boşta: ara ara bir yana eğilip bakınır */
.p-stand .grp { animation: look 9s ease-in-out infinite; }
@keyframes look { 0%, 16%, 44%, 72%, 100% { transform: skewX(0); } 20%, 34% { transform: skewX(9deg); } 48%, 62% { transform: skewX(-9deg); } 76%, 86% { transform: scale(.94, 1.08); } }
/* Yazarken: süzülür, içinden dalga geçer */
.p-hover .sp { animation: hov 1.5s ease-in-out infinite; }
@keyframes hov { 0%, 100% { transform: translateY(-1px); } 50% { transform: translateY(-4px); } }
.p-hover .sh { animation: hovs 1.5s ease-in-out infinite; }
@keyframes hovs { 0%, 100% { transform: scaleX(1); opacity: 1; } 50% { transform: scaleX(.7); opacity: .55; } }
.p-hover .b circle { animation: wav 1.2s ease-in-out infinite; animation-delay: calc(var(--i) * -.13s); }
@keyframes wav { 0%, 100% { translate: 0 .35px; scale: 1; } 50% { translate: 0 -.55px; scale: .9; } }
/* Cevabın üstünde: toplar sırayla kalkıp iner, okur gibi soldan sağa */
.p-sit .sh { display: none; }
.p-sit .b circle { animation: rdg 1.8s ease-in-out infinite; animation-delay: calc(var(--i) * .11s); }
@keyframes rdg { 0%, 55%, 100% { translate: 0 0; } 25% { translate: 0 -1.5px; } }
.p-sit.up .grp { transform: scale(.95, 1.14); }
/* Gönder: sarı top önde, gerisi kuyruk olup yukarı uçar */
/* Önce çöker (güç toplar), sonra hızlanarak çıkar; yolun sonuna kadar belirgin kalır */
.p-fly .sp { animation: fly .85s linear forwards; }
@keyframes fly {
  0% { transform: translateY(0) scale(1, 1); opacity: 1; animation-timing-function: cubic-bezier(.3, 0, .4, 1); }
  24% { transform: translateY(2px) scale(1.2, .74); opacity: 1; animation-timing-function: cubic-bezier(.6, 0, .9, .5); }
  46% { transform: translateY(-16px) scale(.88, 1.2); opacity: 1; animation-timing-function: linear; }
  76% { transform: translateY(-112px) scale(.86, 1.26); opacity: 1; animation-timing-function: linear; }
  100% { transform: translateY(-210px) scale(.84, 1.3); opacity: 0; }
}
.p-fly .b { transition-duration: .26s; transition-delay: calc(60ms + var(--i) * 10ms); }
/* Kuyruktaki toplar geride kalır: iz bırakır */
.p-fly .b circle { animation: tail .85s ease-in forwards; animation-delay: 0s; }
@keyframes tail { 0%, 40% { translate: 0 0; } 100% { translate: 0 calc(var(--i) * .55px); } }
.p-fly .sh { opacity: 0; }
/* Cevap bitti: sevinçle açılıp kapanır / gerinir / "oh be" diye yayılır */
.p-clap .sp { animation: hop .45s ease-out infinite; }
.p-clap .grp { animation: pop .45s ease-out infinite; }
@keyframes pop { 0%, 100% { transform: scale(1); } 45% { transform: scale(1.14, 1.1); } }
.p-phew .grp { animation: phew 1.3s ease-in-out both; }
@keyframes phew { 0%, 100% { transform: scale(1); } 25% { transform: scale(.9, 1.14); } 60%, 80% { transform: scale(1.16, .8); } }
/* Tepkiler */
.p-wave .b0 circle { animation: jmp .42s cubic-bezier(.3, 0, .5, 1) 3; }
@keyframes jmp { 0%, 100% { translate: 0 0; } 45% { translate: 0 -5px; } }
.p-wave .grp { animation: sq .42s ease-in-out 3; }
@keyframes sq { 0%, 100% { transform: scale(1.06, .92); } 45% { transform: scale(.97, 1.05); } }
.p-nod .grp { animation: nod .5s ease-in-out 3; }
@keyframes nod { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.1, .82); } }
.p-dizzy .grp { transform-origin: 7px 9.6px; animation: spin 1.3s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.p-dance .grp { transform-origin: 7px 9.6px; animation: spin 1.8s ease-in-out infinite; }
.p-dance .sp { animation: hop .3s ease-out 6; }
/* Uyku: yığılır, ağır ağır nefes alır */
.zz { display: none; position: absolute; right: -8px; top: 3px; font: 700 9px/1 ui-monospace, Consolas, monospace; color: #8a8478; }
.m-sleep .zz { display: block; }
.p-sleep .zz { animation: zz 2.4s steps(4) infinite; }
@keyframes zz { 0% { transform: translate(0, 0); opacity: 0; } 30% { opacity: 1; } 100% { transform: translate(5px, -10px); opacity: 0; } }
.p-sleep .b { transition-duration: 1.1s; transition-timing-function: cubic-bezier(.4, 0, .5, 1); }
.p-sleep .b circle { animation: br 4.6s ease-in-out infinite; animation-delay: 0s; }

/* Zorlanma: sıkışır ve titrer · endişe: çöker, ağır nefes alır */
.f-strain .grp { transform: scale(1.12, .84); animation: none; }
.f-strain .b circle { animation: shk .17s linear infinite; animation-delay: calc(var(--i) * -.03s); }
@keyframes shk { 0%, 100% { translate: -.22px 0; } 50% { translate: .22px .1px; } }
.f-worry .grp { transform: scale(1.06, .92); }
.f-worry .b circle { animation-duration: 1.5s, 2.4s; }
/* Dur: mesaj sığmayacak. Toplar açılır ve nabız gibi atar */
.p-stop .b circle { animation: hrt 1.1s ease-in-out infinite; animation-delay: 0s; }
@keyframes hrt { 0%, 45%, 100% { scale: 1; } 12% { scale: 1.16; } 24% { scale: .98; } 34% { scale: 1.1; } }
/* Sevilme: kalp olur · kutlama (limit yenilendi): halka olup döner, renkler karışır */
.p-pet .grp { transform-origin: 7px 9px; animation: beat .62s ease-in-out infinite; }
@keyframes beat { 0%, 100% { transform: scale(1); } 30% { transform: scale(1.13); } }
.p-party .grp { transform-origin: 7px 8.6px; animation: spin 1.5s linear infinite; }
.p-party .sp { animation: hop .44s ease-out 5; }
.p-party .b:nth-child(3n) circle { fill: #ffd02f; } .p-party .b:nth-child(3n+1) circle { fill: #ff4b2b; }
/* İmleç yakındayken ona doğru uzanır: üstteki toplar daha çok (yalnızca Tiko'nun kendi konumuyla hesaplanır, sayfadan ölçüm yok) */
.b { translate: 0 0; }
.ptr .b { translate: calc(var(--mx) * (.35px + var(--h) * 1.5px)) calc(var(--my) * (.2px + var(--h) * .9px)); }
.ptr .p-stand .grp { animation: none; }
.b { transition-property: transform, translate; }
/* Hızlı yazınca heyecanlanır */
.fast .p-hover .sp { animation-duration: .7s; }
.fast .b circle { animation-duration: .5s !important; }

/* Baloncuk: tıklanamaz, sayfanın önüne geçmez */
.bub { position: absolute; bottom: calc(100% + 9px); left: 50%; transform: translateX(-50%); width: max-content; max-width: 230px; background: #0d0e16; color: #fff;
  font: 550 12.5px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; padding: 9px 14px; border-radius: 17px; opacity: 0; transition: opacity .15s; pointer-events: none; box-shadow: 0 6px 18px rgba(13,14,22,.2), 0 0 0 1px rgba(255,255,255,.16); }
.bub::after { content: ""; position: absolute; left: 50%; bottom: -4px; width: 8px; height: 8px; margin-left: -4px; background: #0d0e16; transform: rotate(45deg); }
.say .bub { opacity: 1; }
.bl .bub { left: -6px; transform: none; } .bl .bub::after { left: 20px; }
.br .bub { left: auto; right: -6px; transform: none; } .br .bub::after { left: auto; right: 12px; }

/* Sekme gizli: animasyonlar durur */
.pz, .pz * { animation-play-state: paused !important; }
/* Hareket azaltma: kıpırdamayan küçük ikon */
.rm { transform: scale(.75); }
.rm, .rm *, .rmv, .rmv .bub { animation: none !important; transition: none !important; }
@media print { .mv { display: none; } }
`;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hits = (a, b, m = 0) => a.left < b.right + m && a.right > b.left - m && a.top < b.bottom + m && a.bottom > b.top - m;

// İmlecin ekrandaki yeri. Yalnızca koordinat: seçim aralığının kutusu okunur, içeriği değil.
function caretPoint(input) {
  const sel = document.getSelection?.();
  if (!sel || !sel.rangeCount) return null;
  const rg = sel.getRangeAt(0), node = rg.endContainer;
  if (!node || !input.contains(node)) return null;
  const r = rg.getBoundingClientRect();
  if (r && (r.width || r.height || r.top || r.left)) return { left: r.right, top: r.top };
  // Boş satırda aralığın kutusu sıfır gelir: imlecin durduğu öğenin kutusu kullanılır
  const el = node.nodeType === 1 ? node : node.parentElement;
  const er = el?.getBoundingClientRect();
  return er && (er.width || er.height) ? { left: er.left, top: er.top } : null;
}

// opt: getInput, getComposer, getComposerTop (öğe / sayı döndürür), getObstacles (hap ve bildirim kutuları),
//      getAvoid (son kullanıcı mesajının kutusu), park ({rx, ry} | null), hintSeen, onPark, onHintShown, texts {hint, title},
//      getLines (tıklanınca sırayla söylenecek kısa satırlar; content.js hazırlar, yalnızca sayılar)
export function createTiko(opt = {}) {
  const { getInput, getComposer, getComposerTop, getObstacles, getAvoid, isBusy, onPark, onHintShown } = opt;
  const host = document.createElement("div");
  host.setAttribute("data-token-forecast-tiko", "");
  host.setAttribute("aria-hidden", "true"); // süs: gösterdiği her şey hapta ve popup'ta metin olarak var
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${CSS}</style><div class="mv gone"><div class="tk"><div class="sh"></div><div class="sp">${SVG}</div><span class="zz">z</span><div class="hit"></div></div><div class="bub"></div></div>`;
  const mv = root.querySelector(".mv"), tk = root.querySelector(".tk"), hit = root.querySelector(".hit"), bub = root.querySelector(".bub");
  const mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

  let st = initial(Date.now()), vw = view(st), vkey = "";
  let texts = { ...(opt.texts || {}) }, status = "";
  let parkPos = opt.park && Number.isFinite(opt.park.rx) && Number.isFinite(opt.park.ry) ? { rx: opt.park.rx, ry: opt.park.ry } : null;
  let hintSeen = opt.hintSeen !== false;
  let dead = false, gone = true, placed = false, upFlag = false, lookKey = "0,0";
  let pos = { x: 0, y: 0 }, vel = { x: 0, y: 0 }, tgt = null, homeTgt = null, lastX = null;
  let raf = 0, lastT = 0, running = false, needMeasure = false, needMenus = true, menuHit = false, busyHit = false, ghost = false, snapNext = false, popNext = false;
  let timer = 0, menuT = 0, sayT = 0, sayKind = "", replyEl = null, drag = null, suppressClick = false, lastNote = 0;
  let ptrKey = "", petX = null, petDir = 0, petSw = [], petCool = 0, typeTimes = [], fastT = 0, lineIdx = 0;
  const getLines = opt.getLines;
  const stats = { frames: 0, ms: 0 };

  // Beklenmedik her hata: sessizce kaldır (claude.ai'yi asla bozma)
  const guard = (fn) => (...a) => { if (dead) return; try { fn(...a); } catch (_) { destroy(); } };

  function setGone(g) {
    if (g === gone) return;
    gone = g; mv.classList.toggle("gone", g); host.dataset.hidden = g ? "1" : "0";
  }
  function setLook(lx, ly) {
    const k = `${lx},${ly}`;
    if (k === lookKey) return;
    lookKey = k; tk.style.setProperty("--lx", lx); tk.style.setProperty("--ly", ly);
  }
  function write() { mv.style.transform = `translate3d(${Math.round(pos.x * 10) / 10}px,${Math.round(pos.y * 10) / 10}px,0)`; }

  function arm() {
    clearTimeout(timer); timer = 0;
    if (dead || document.hidden) return;
    const d = deadline(st);
    if (d !== null) timer = setTimeout(guard(() => push({ type: "tick" })), Math.max(20, d - Date.now()) + 4);
  }

  function apply() {
    const v = view(st);
    const key = `${v.visible}|${v.mode}|${v.pose}|${v.face}|${v.place}|${st.reduced}`;
    if (key !== vkey) {
      if (vw.pose === "fly" && v.pose !== "fly") { snapNext = true; popNext = true; } // uçup gitti: yeni yerinde belirir
      vkey = key; vw = v;
      tk.className = `tk m-${v.mode} p-${v.pose} f-${v.face}${st.reduced ? " rm" : ""}${upFlag ? " up" : ""}`;
      mv.classList.toggle("rmv", st.reduced);
      host.dataset.state = v.mode; host.dataset.pose = v.pose; host.dataset.face = v.face; host.dataset.place = v.place;
      if (!v.visible) { setGone(true); placed = false; mv.classList.remove("say"); }
      needMeasure = true; needMenus = true;
    }
    arm();
    if (v.visible && needMeasure) kick();
  }
  function push(...evs) {
    const at = Date.now();
    for (const ev of evs) st = reduce(st, { ...ev, at });
    apply();
  }

  function say(text, ms, kind = "status") {
    if (!text) return;
    sayKind = kind;
    bub.textContent = text;
    mv.classList.toggle("bl", pos.x < 110);
    mv.classList.toggle("br", pos.x > window.innerWidth - 140);
    mv.classList.add("say");
    clearTimeout(sayT); sayT = setTimeout(() => mv.classList.remove("say"), ms);
  }

  // ---- Ölçüm (yalnızca okuma) → hedef ----
  function measure() {
    if (!vw.visible || vw.place === "drag") return;
    const input = getInput?.();
    const ir = input && input.isConnected ? input.getBoundingClientRect() : null;
    if (!ir || !ir.width || !ir.height) { push({ type: "composer", on: false }); return; } // mesaj kutusu yok: gizlen
    if (vw.place === "stay" && placed) return;
    const comp = getComposer?.() || input;
    const cr = comp === input ? ir : comp.getBoundingClientRect();
    let aTop = cr.top;
    const t = getComposerTop?.();
    if (Number.isFinite(t) && t < aTop) aTop = t;
    const obs = [...(getObstacles?.() || [])];
    if (aTop < cr.top - 4) obs.push({ left: cr.left, right: cr.right, top: aTop, bottom: cr.top }); // claude.ai'nin kutu üstündeki uyarısı
    const vwid = window.innerWidth, vh = window.innerHeight;
    let place = vw.place, x = 0, top = 0, up = false;

    if (place === "park" && parkPos) {
      x = parkPos.rx * (vwid - W); top = parkPos.ry * (vh - H);
    } else {
      if (place === "perch") {
        // Cevabın üst kenarı: önce sol uç, olmazsa sağ uç. Kullanıcı mesajını ya da hapı örtecekse oturmaz.
        const rr = replyEl && replyEl.isConnected ? replyEl.getBoundingClientRect() : null;
        let ok = false;
        if (rr && rr.width > 0 && rr.top - H >= TOP_SAFE && rr.top <= aTop - 6) {
          const ar = getAvoid?.() || null;
          for (const cx of [rr.left + 4, rr.right - W - 4]) {
            const box = { left: cx, right: cx + W, top: rr.top - H, bottom: rr.top }; // ayakları kenarda: cevabın yazısına taşmaz
            if ((ar && hits(box, ar, 2)) || obs.some((o) => hits(box, o, 2))) continue;
            x = cx; top = box.top; ok = true; break;
          }
        }
        if (!ok) { place = "home"; up = true; } // üst kenar ekranda değil: mesaj kutusunun üstünde oturur, yukarı bakar
      }
      if (place !== "perch") {
        const c = place === "caret" ? caretPoint(input) : null;
        if (c) lastX = c.left;
        const cx = st.reduced ? cr.left + 22 + W / 2 : lastX ?? cr.left + 22 + W / 2; // hareket azaltma: hep aynı yer
        x = clamp(cx - W / 2, cr.left + EDGE, Math.max(cr.left + EDGE, cr.right - W - EDGE)); // yuvarlak köşelerden taşmasın
        // İmlecin biraz üstü; yazının üstüne inmez. Kutunun içinde yazıdan önce başka bir şey varsa (ekler) kutunun üstüne çıkar.
        let b = ir.top - cr.top > 30 ? aTop - 3 : Math.min(ir.top - 1, c ? c.top - 5 : Infinity);
        // Açık kart ya da açık öneri gibi yüksek bir engelin üstüne çıkmak ekranın tepesinden taşmak demektir: yanına geçer
        for (const o of obs) if (o.bottom - o.top > 120 && hits({ left: x, right: x + W, top: b - H, bottom: b }, o, 2)) {
          const l = o.left - W - 8, r = o.right + 8;
          if (l >= cr.left + EDGE) x = l; else if (r <= cr.right - W - EDGE) x = r;
        }
        for (let pass = 0; pass < 3; pass++) for (const o of obs) if (hits({ left: x, right: x + W, top: b - H, bottom: b }, o, 2)) b = o.top - 3; // hapın/bildirimin üstüne çık
        top = b - H;
        homeTgt = { x, y: top };
      }
    }
    x = clamp(x, 4, Math.max(4, vwid - W - 4));
    if (place === "park") top = clamp(top, 4, Math.max(4, vh - H - 4));
    const box = { left: x, right: x + W, top, bottom: top + H };
    // claude.ai'nin kendi menüsü (model seçici, açılır liste) Tiko'nun üstüne açıldıysa geri çekil
    if (needMenus) {
      needMenus = false; menuHit = false; busyHit = false;
      for (const m of document.querySelectorAll(MENU_SEL)) {
        if (hits(m.getBoundingClientRect(), box)) { menuHit = true; break; }
      }
      // Altında bir sohbet mesajı ya da tıklanabilir bir şey var mı? (dört noktada isabet testi; içerik okunmaz)
      // Kullanıcının kendi park ettiği yerde bakılmaz: oraya o koydu, tutup geri alabilmeli.
      if (!menuHit && isBusy && place !== "park" && top >= 4) {
        for (const [px, py] of [[x + W / 2, top + 8], [x + W / 2, top + H / 2], [x + 5, top + H - 6], [x + W - 5, top + H - 6]]) {
          const under = document.elementsFromPoint(px, py).find((el) => el !== host && !el.hasAttribute?.("data-token-forecast"));
          if (under && isBusy(under)) { busyHit = true; break; }
        }
      }
    }
    // ---- buradan sonrası yazma ----
    if (up !== upFlag) { upFlag = up; tk.classList.toggle("up", up); }
    setGone(top < 4 || menuHit);
    if (busyHit !== ghost) { ghost = busyHit; mv.classList.toggle("ghost", ghost); host.dataset.ghost = ghost ? "1" : "0"; }
    tgt = { x, y: top };
    const dist = Math.hypot(tgt.x - pos.x, tgt.y - pos.y);
    if (!placed || snapNext || st.reduced || dist > FAR) {
      const pop = placed && (popNext || dist > FAR) && !st.reduced;
      pos = { ...tgt }; vel = { x: 0, y: 0 }; placed = true; write();
      if (pop) tk.animate([{ transform: "scale(.5)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], { duration: 170, easing: "ease-out" });
    }
    snapNext = false; popNext = false;
    if (place === "caret") setLook(tgt.x - pos.x > 5 ? 1 : tgt.x - pos.x < -5 ? -1 : 0, 1); // yazılan yere bakar
    else setLook(0, 0);
    if (!hintSeen && !gone && texts.hint) { hintSeen = true; say(texts.hint, 9000, "hint"); onHintShown?.(); }
  }

  // ---- Yay ----
  function step(t) {
    if (!tgt || !placed || !vw.visible) return false;
    const dx = tgt.x - pos.x, dy = tgt.y - pos.y;
    if (Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3 && Math.abs(vel.x) < 6 && Math.abs(vel.y) < 6) {
      if (dx || dy) { pos = { ...tgt }; write(); }
      vel = { x: 0, y: 0 };
      return false;
    }
    const dt = Math.min(0.034, lastT ? (t - lastT) / 1000 : 0.016);
    lastT = t;
    vel.x += (SPRING_K * dx - SPRING_C * vel.x) * dt; vel.y += (SPRING_K * dy - SPRING_C * vel.y) * dt;
    pos.x += vel.x * dt; pos.y += vel.y * dt;
    write();
    return true;
  }
  function frame(t) {
    raf = 0;
    if (dead || document.hidden) return;
    const t0 = performance.now();
    if (needMeasure) { needMeasure = false; measure(); }
    const moving = step(t);
    stats.frames++; stats.ms += performance.now() - t0;
    if (moving) {
      if (!running) { running = true; host.dataset.raf = "1"; }
      raf = requestAnimationFrame(loop);
    } else {
      lastT = 0;
      if (vw.place === "caret") setLook(0, 1);
      // Tanı ve test için: hareket bitince bir kez yazılır (kare başına değil)
      running = false; host.dataset.raf = "0"; host.dataset.frames = String(stats.frames); host.dataset.us = String(Math.round((1000 * stats.ms) / Math.max(1, stats.frames)));
    }
  }
  const loop = guard(frame);
  function kick() { if (!raf && !dead && !document.hidden) raf = requestAnimationFrame(loop); }
  const remeasure = () => { if (vw.visible) { needMeasure = true; kick(); } };

  // ---- Sayfa olayları (hepsi pasif; yalnızca işaret koyar, işi kare yapar) ----
  const onInput = guard((e) => {
    const input = getInput?.();
    if (!input || !input.contains(e.target)) return;
    if (sayKind === "status") mv.classList.remove("say"); // yazı değişti: söylediği tahmin eskidi
    push({ type: "type" });
    // Hızlı yazı: 1,5 sn'de 9+ giriş → kısa süre heyecanlı (anten hızlı yanıp söner)
    const at = Date.now();
    typeTimes = [...typeTimes.filter((t) => at - t < 1500), at];
    if (typeTimes.length >= 9 && !st.reduced) { mv.classList.add("fast"); clearTimeout(fastT); fastT = setTimeout(() => mv.classList.remove("fast"), 900); }
    needMeasure = true; kick(); menusSoon();
  });
  // İmleç yakındaysa ona bakar. Ölçüm yok: Tiko'nun kendi konumu (pos) ve olayın koordinatı yeter.
  const onPtr = guard((e) => {
    note();
    if (!vw.visible || st.reduced || drag || gone) { if (ptrKey) { ptrKey = ""; mv.classList.remove("ptr"); } return; }
    const dx = e.clientX - (pos.x + W / 2), dy = e.clientY - (pos.y + 12);
    let k = "";
    if (Math.hypot(dx, dy) < 180 && ["stand", "hover", "sit", "stop"].includes(vw.pose)) {
      k = `${Math.abs(dx) > 10 ? Math.sign(dx) : 0},${dy < -14 ? -1 : dy > 14 ? 1 : 0}`;
    }
    if (k === ptrKey) return;
    ptrKey = k;
    if (!k) { mv.classList.remove("ptr"); return; }
    const [mx, my] = k.split(",");
    tk.style.setProperty("--mx", mx); tk.style.setProperty("--my", my);
    mv.classList.add("ptr");
  });
  // Sevilme: imleç Tiko'nun üstünde (düğme basılı değilken) 1,2 sn içinde 3 kez yön değiştirirse
  function petMove(e) {
    if (e.pointerType !== "mouse" || e.buttons) return;
    const at = Date.now();
    if (at < petCool) return;
    if (petX === null) { petX = e.clientX; return; }
    const dx = e.clientX - petX;
    if (Math.abs(dx) < 3) return;
    const dir = Math.sign(dx);
    petX = e.clientX;
    if (petDir && dir !== petDir) {
      petSw = [...petSw.filter((t) => at - t < 1200), at];
      if (petSw.length >= 3) { petSw = []; petCool = at + 2500; push({ type: "pet" }); }
    }
    petDir = dir;
  }
  const onSelection = guard(() => { if (st.mode === "typing") remeasure(); });
  const onScroll = guard(() => { if (!vw.visible) return; if (vw.place === "perch" || vw.place === "park") snapNext = true; remeasure(); menusSoon(); });
  const onResize = guard(() => { snapNext = true; remeasure(); });
  function menusSoon() {
    if (menuT || !vw.visible) return;
    menuT = setTimeout(guard(() => { menuT = 0; needMenus = true; remeasure(); }), 140);
  }
  // Kullanıcı hareketi: uykuyu erteler / uyandırır. Durum en çok 5 saniyede bir güncellenir.
  const note = guard(() => {
    const at = Date.now();
    if (st.mode !== "sleep" && at - lastNote < 5000) return;
    lastNote = at;
    if (vw.visible) push({ type: "activity" });
  });
  const onDown = guard(() => { note(); menusSoon(); });
  const onVis = guard(() => {
    if (document.hidden) {
      // Sekme gizli: kare, zamanlayıcı ve animasyon yok
      cancelAnimationFrame(raf); raf = 0; running = false; lastT = 0; host.dataset.raf = "0";
      clearTimeout(timer); timer = 0; clearTimeout(menuT); menuT = 0; clearTimeout(sayT);
      mv.classList.remove("say"); mv.classList.add("pz");
    } else {
      mv.classList.remove("pz");
      needMenus = true; needMeasure = true;
      push({ type: "tick" });
    }
  });
  const onMq = guard(() => { snapNext = true; push({ type: "reduced", on: !!mq.matches }); });

  // ---- Tiko'nun gövdesi: tıkla (tepki), sürükle (park et), çift tıkla (eve dön) ----
  hit.addEventListener("mousedown", (e) => e.preventDefault()); // mesaj kutusundaki odak ve imleç yerinde kalsın
  hit.addEventListener("pointerdown", guard((e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, px: pos.x, py: pos.y, moving: false };
    // İşaretçi hemen yakalanır: hızlı çekişte fare gövdenin dışına çıksa da sürükleme başlar ve bırakma kaçmaz
    try { hit.setPointerCapture(e.pointerId); } catch (_) {}
  }));
  hit.addEventListener("pointermove", guard((e) => {
    if (!drag) { petMove(e); return; }
    if (e.pointerId !== drag.id) return;
    if (e.pointerType === "mouse" && !(e.buttons & 1)) { endDrag(e); return; } // bırakma olayı kaçtıysa
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moving && Math.hypot(dx, dy) < 4) return;
    if (!drag.moving) {
      drag.moving = true;
      mv.classList.add("dragging"); mv.classList.remove("say");
      push({ type: "drag", phase: "start" });
    }
    pos = { x: clamp(drag.px + dx, 4, window.innerWidth - W - 4), y: clamp(drag.py + dy, 4, window.innerHeight - H - 4) };
    tgt = { ...pos }; vel = { x: 0, y: 0 };
    write();
  }));
  const endDrag = guard((e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moving;
    drag = null;
    try { hit.releasePointerCapture(e.pointerId); } catch (_) {}
    mv.classList.remove("dragging");
    if (!moved) return;
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 300);
    // Mesaj kutusundaki yerine yakın bırakılırsa park sayılmaz, evine döner
    const near = !!homeTgt && Math.hypot(pos.x - homeTgt.x, pos.y - homeTgt.y) < 36;
    parkPos = near ? null : { rx: pos.x / Math.max(1, window.innerWidth - W), ry: pos.y / Math.max(1, window.innerHeight - H) };
    onPark?.(parkPos);
    push({ type: "drag", phase: "end", park: !near });
  });
  hit.addEventListener("pointerleave", () => { petX = null; petDir = 0; });
  hit.addEventListener("pointerup", endDrag);
  hit.addEventListener("pointercancel", endDrag);
  hit.addEventListener("lostpointercapture", endDrag);
  hit.addEventListener("click", guard((e) => {
    e.stopPropagation();
    if (suppressClick) { suppressClick = false; return; }
    push({ type: "click" });
    // Tıklamalar sırayla: tahmin → kalan limitle ne yapılabilir → haftalık durum (content.js hazırlar)
    let lines = [];
    try { lines = (getLines?.() || []).filter(Boolean); } catch (_) { lines = []; }
    if (!lines.length && status) lines = [status];
    if (!lines.length) { mv.classList.remove("say"); return; }
    lineIdx = mv.classList.contains("say") && sayKind === "status" ? (lineIdx + 1) % lines.length : 0;
    say(lines[lineIdx], 3600);
  }));
  hit.addEventListener("dblclick", guard((e) => {
    e.stopPropagation();
    if (!st.parked) return;
    parkPos = null; onPark?.(null);
    push({ type: "park", on: false });
  }));

  const off = [];
  const on = (target, type, fn, o) => { target.addEventListener(type, fn, o); off.push(() => target.removeEventListener(type, fn, o)); };
  on(document, "input", onInput, { capture: true, passive: true });
  on(document, "selectionchange", onSelection, { passive: true });
  on(window, "scroll", onScroll, { capture: true, passive: true });
  on(window, "resize", onResize, { passive: true });
  on(document, "keydown", onDown, { capture: true, passive: true });
  on(document, "pointerdown", onDown, { capture: true, passive: true });
  on(document, "pointermove", onPtr, { capture: true, passive: true });
  on(document, "visibilitychange", onVis);
  if (mq) { mq.addEventListener("change", onMq); off.push(() => mq.removeEventListener("change", onMq)); }

  function destroy() {
    if (dead) return;
    dead = true;
    cancelAnimationFrame(raf); clearTimeout(timer); clearTimeout(menuT); clearTimeout(sayT); clearTimeout(fastT);
    for (const f of off) { try { f(); } catch (_) {} }
    try { host.remove(); } catch (_) {}
  }

  function setTexts(tx) { texts = { ...texts, ...(tx || {}) }; if (texts.title && hit.title !== texts.title) hit.title = texts.title; }

  (document.documentElement || document.body).append(host);
  setTexts(texts);
  if (document.hidden) mv.classList.add("pz");
  guard(() => push({ type: "reduced", on: !!mq?.matches }, { type: "park", on: !!parkPos }, { type: "enable", on: true }))();

  return {
    host,
    // sig: { composer, heavy, light, weeklyPct, status } — content.js'in zaten hesapladığı sinyaller
    sync: guard((sig = {}) => {
      status = sig.status || "";
      needMeasure = true; needMenus = true; // hap, bildirim ya da sayfa içeriği yer değiştirmiş olabilir
      push({ type: "composer", on: !!sig.composer }, { type: "signals", heavy: sig.heavy, light: sig.light, nofit: sig.nofit, weeklyPct: sig.weeklyPct });
    }),
    send: guard(() => { lastX = null; push({ type: "send" }); }),
    // 5 saatlik limit yenilendi: zıplar, konfeti, baloncuk
    celebrate: guard((text) => { push({ type: "party" }); if (text && vw.visible) say(text, 3200, "event"); }),
    // Cevap yazılıyor mu ve hangi öğe (yalnızca kutusu okunur)
    stream: guard((streaming, el) => {
      replyEl = el || replyEl;
      if (!!streaming !== st.streamOn) push({ type: "stream", on: !!streaming });
      else if (streaming && vw.place === "perch") { if (!running) snapNext = true; remeasure(); } // cevap uzadıkça kenar kayar
    }),
    setTexts: guard(setTexts),
    setPark: guard((p) => {
      parkPos = p && Number.isFinite(p.rx) && Number.isFinite(p.ry) ? { rx: p.rx, ry: p.ry } : null;
      snapNext = true; needMeasure = true;
      push({ type: "park", on: !!parkPos });
    }),
    setHintSeen: (v) => { hintSeen = !!v; },
    destroy,
    get dead() { return dead; }
  };
}
