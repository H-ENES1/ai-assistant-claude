// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Tiko: mesaj kutusunun yanında yaşayan minik maskot (28 px). Yüzsüz, canlı bir top kümesidir; sitedeki Tiko'nun aynısı.
// Ne yaptığına lib/tiko-state.js karar verir, nasıl hareket ettiğini lib/tiko-body.js hesaplar; bu dosya ölçer ve çizer.
//
// Kurallar (hepsi testlerde denetlenir):
// - Metin okunmaz. Bu dosya sayfadan yalnızca kutu koordinatı alır: imleç (seçim aralığının kutusu),
//   mesaj kutusu, hap/bildirim, cevabın üst kenarı. Öğelerin içeriğine bakan hiçbir çağrı yoktur.
// - Shadow DOM; her şey pointer-events:none, yalnızca Tiko'nun gövdesi tıklanabilir.
// - Hareket ana iş parçacığında çizilmez: bir şey olunca önündeki birkaç saniye tek seferde hesaplanır ve tarayıcının birleştiricisine
//   verilir (yalnızca translate, scale, opacity). claude.ai meşgulken de akıcıdır; kendi kendine dönen kare döngüsü yoktur.
//   Yeni hareket, eskisinin iki kare sonraki yerinden ve hızından başlar: dikiş görünmez.
// - Sekme gizliyken hiçbir şey çalışmaz. prefers-reduced-motion açıkken kıpırdamayan küçük bir ikondur.
// - Sayfa yapısı beklenmedik biçimde değişirse sessizce gizlenir; hata fırlatmaz.

import { initial, reduce, view, deadline } from "./tiko-state.js";
import { createBody, thin, FIELD, TIKO_BALLS, TIKO_R } from "./tiko-body.js";

// Tiko 11 toptur: on mavi, bir sarı. Yüzü yoktur; canlılığı hareketinden gelir. Nokta dilindeki renkler onda da aynı anlama gelir:
// mavi bilgi, sarı dikkat, kırmızı sığmaz (CSS: --c gövde, --a sarı top).
const U = 2, W = 28, H = 34;      // 1 birim = 2 px; kutusu 14 × 17 birim
const HZ = 60, LEAD = 2;          // hesap saniyede 60 satır; yeni hareket iki kare sonrasından devralır
const EPS = 0.09;                 // kareler arası doğrunun gerçek yoldan en çok sapması (px): gözle görülmez
const TOP_SAFE = 52;              // claude.ai'nin üst çubuğunun altında kalmasın
const FAR = 900;                  // bundan uzağa zıplamaz, orada yukarıdan iner
const EDGE = 12;                  // mesaj kutusunun yan kenarlarından pay
const DEEP_MS = 300000;           // uykuya dalalı beş dakika olunca nefesi de durur (boş yere pil harcamasın)
const MENU_SEL = '[role="menu"], [role="listbox"], [data-radix-popper-content-wrapper], [data-radix-menu-content], [role="dialog"]';
const D = Math.round(TIKO_R * 2 * U * 100) / 100;
const BALLS = TIKO_BALLS.map((_, i) => `<i class="b b${i}" style="--i:${i}"></i>`).reverse().join(""); // sarı top (0) en üstte çizilir
const spot = (x, y) => `${Math.round(x * 100) / 100}px ${Math.round(y * 100) / 100}px`;

const CSS = `
:host { all: initial; }
.mv { position: fixed; left: 0; top: 0; width: ${W}px; height: ${H}px; z-index: 2147483644; pointer-events: none; will-change: translate; transition: opacity .16s linear; }
.mv.gone { opacity: 0; visibility: hidden; transition: opacity .16s linear, visibility 0s .16s; }
/* Altında sohbet yazısı ya da düğme var: saydamlaşır ve tıklamayı geçirir */
.mv.ghost .tk { opacity: .32; }
.mv.ghost .hit { pointer-events: none; }
.tk { position: absolute; inset: 0; transform-origin: 50% 100%; transition: opacity .16s linear; --c: #1d4dff; --a: #ffd02f; }
.sp { position: absolute; inset: 0; will-change: opacity; }
.sh { position: absolute; left: 3px; right: 3px; bottom: -2px; height: 4px; border-radius: 50%; background: rgba(0,0,0,.18); will-change: scale; }
.b { position: absolute; left: -${D / 2}px; top: -${D / 2}px; width: ${D}px; height: ${D}px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 .5px rgba(255,255,255,.5); will-change: translate;
  /* Renk, toptan topa atlayarak değişir: iki renk arasında geçiş yapmak (mavi → sarı) araya kirli bir gri sokuyordu */
  transition: background-color .01s linear calc(var(--i) * 32ms); }
.b0 { background: var(--a); }
/* Yalnızca gövde tıklanabilir */
.hit { position: absolute; left: 2px; right: 2px; top: 4px; bottom: 0; pointer-events: auto; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
.dragging .hit { cursor: grabbing; }
.f-strain, .f-worry { --c: #ffd02f; --a: #1d4dff; }
.f-alarm { --c: #ff4b2b; }
.p-sleep { --c: #6f8bff; }
/* Kutlama (limit yenilendi): renkler karışır */
.p-party .b:nth-child(3n) { background: #ffd02f; } .p-party .b:nth-child(3n+1) { background: #ff4b2b; }
.zz { display: none; position: absolute; right: -14px; top: 4px; font: 700 9px/1 ui-monospace, Consolas, monospace; color: #8a8478; }
.m-sleep .zz { display: block; }
.p-sleep .zz { animation: zz 4.8s ease-out infinite; }
@keyframes zz { 0% { transform: translate(0, 0) scale(.7); opacity: 0; } 25% { opacity: 1; } 70%, 100% { transform: translate(6px, -14px) scale(1.15); opacity: 0; } }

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
  root.innerHTML = `<style>${CSS}</style><div class="mv gone"><div class="tk"><div class="sp"><div class="sh"></div>${BALLS}</div><span class="zz">z</span><div class="hit"></div></div><div class="bub"></div></div>`;
  const mv = root.querySelector(".mv"), tk = root.querySelector(".tk"), sp = root.querySelector(".sp"), sh = root.querySelector(".sh"), hit = root.querySelector(".hit"), bub = root.querySelector(".bub");
  const balls = TIKO_BALLS.map((_, i) => root.querySelector(".b" + i));
  const mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

  let st = initial(Date.now()), vw = view(st), vkey = "";
  let texts = { ...(opt.texts || {}) }, status = "";
  let parkPos = opt.park && Number.isFinite(opt.park.rx) && Number.isFinite(opt.park.ry) ? { rx: opt.park.rx, ry: opt.park.ry } : null;
  let hintSeen = opt.hintSeen !== false;
  let dead = false, gone = true, placed = false;
  let homeTgt = null, lastX = null, wander = 0, strollAt = 0, sleptAt = 0;
  let raf = 0, needMeasure = false, needMenus = true, menuHit = false, busyHit = false, ghost = false, stick = false, dropNext = false;
  let timer = 0, menuT = 0, sayT = 0, sayKind = "", replyEl = null, drag = null, suppressClick = false, lastNote = 0;
  let lookAt = [0, 0], lookT = 0, nearT = 0, perkAt = 0, petX = null, petDir = 0, petSw = [], petCool = 0, lineIdx = 0;
  // Beden ve hareket: rec süren kayıt, todo sıradaki karede bedene uygulanacaklar, restAt yer değiştirmenin bittiği an
  const body = createBody();
  let rec = null, anims = [], todo = [], restAt = 0, renewT = 0, moveT = 0, cut = false;
  const getLines = opt.getLines;
  const stats = { plans: 0, ms: 0, frames: 0 };

  // Beklenmedik her hata: sessizce kaldır (claude.ai'yi asla bozma)
  const guard = (fn) => (...a) => { if (dead) return; try { fn(...a); } catch (_) { destroy(); } };
  const clock = () => (document.timeline?.currentTime ?? performance.now()) / 1000;
  const at = () => { const [x, y] = body.target; return { x, y }; }; // durduğu ya da vardığı yer (px)

  function setGone(g) {
    if (g === gone) return;
    gone = g; mv.classList.toggle("gone", g); host.dataset.hidden = g ? "1" : "0";
  }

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
      if (vw.pose === "fly" && v.pose !== "fly") dropNext = true; // uçup gitti: yeni yerine yukarıdan iner
      if (v.mode !== "idle") { wander = 0; strollAt = 0; }
      if (v.mode === "sleep" && vw.mode !== "sleep") sleptAt = Date.now();
      vkey = key; vw = v;
      tk.className = `tk m-${v.mode} p-${v.pose} f-${v.face}${st.reduced ? " rm" : ""}`;
      mv.classList.toggle("rmv", st.reduced);
      host.dataset.state = v.mode; host.dataset.pose = v.pose; host.dataset.face = v.face; host.dataset.place = v.place;
      if (!v.visible) { setGone(true); placed = false; mv.classList.remove("say"); freeze(); }
      else act(() => body.set(v.place === "drag" ? "drag" : v.pose === "stand" && v.face === "strain" ? "strain" : v.pose, v.face === "worry"));
      needMeasure = true; needMenus = true;
    }
    arm();
    if (v.visible && needMeasure) kick();
  }
  function push(...evs) {
    const t = Date.now();
    for (const ev of evs) st = reduce(st, { ...ev, at: t });
    apply();
  }

  function say(text, ms, kind = "status") {
    if (!text) return;
    sayKind = kind;
    bub.textContent = text;
    mv.classList.toggle("bl", at().x < 110);
    mv.classList.toggle("br", at().x > window.innerWidth - 140);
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
    let place = vw.place, x = 0, top = 0;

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
            const box = { left: cx, right: cx + W, top: rr.top - H, bottom: rr.top }; // altı kenarda: cevabın yazısına taşmaz
            if ((ar && hits(box, ar, 2)) || obs.some((o) => hits(box, o, 2))) continue;
            x = cx; top = box.top; ok = true; break;
          }
        }
        if (!ok) place = "home"; // üst kenar ekranda değil: mesaj kutusunun üstünde bekler
      }
      if (place !== "perch") {
        const c = place === "caret" ? caretPoint(input) : null;
        if (c) lastX = c.left;
        const cx = st.reduced ? cr.left + 22 + W / 2 : (lastX ?? cr.left + 22 + W / 2) + (place === "home" ? wander : 0); // hareket azaltma: hep aynı yer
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
    setGone(top < 4 || menuHit);
    if (busyHit !== ghost) { ghost = busyHit; mv.classList.toggle("ghost", ghost); host.dataset.ghost = ghost ? "1" : "0"; }
    const p = at(), d = Math.hypot(x - p.x, top - p.y);
    // Nasıl gider: ilk kez ya da gönderimden sonra yukarıdan iner · sayfa kayınca kenara yapışık kalır · uzağa zıplar · yazıyı kayarak izler
    const how = st.reduced ? "snap" : !placed || dropNext || d > FAR ? "drop" : stick && (d < 90 || place === "park") ? "stick" : d > 30 ? "jump" : "walk";
    placed = true; stick = false; dropNext = false;
    if (d > 0.2 || how === "drop") { host.dataset.go = how; todo.push(() => { body.go(x, top, how); if (how !== "walk" && how !== "jump") cut = true; }); }
    if (!hintSeen && !gone && texts.hint) { hintSeen = true; say(texts.hint, 9000, "hint"); onHintShown?.(); }
  }

  // ---- Hareket: önündeki birkaç saniyeyi hesapla, birleştiriciye ver ----
  function act(fn) { todo.push(fn); kick(); }
  function stop() {
    clearTimeout(renewT); clearTimeout(moveT);
    for (const a of anims) a.cancel();
    anims = []; rec = null; restAt = 0; host.dataset.move = "0";
  }
  // Animasyonları bitir; toplar o an neredeyse orada kalsın
  function freeze() { if (!rec) return; body.seek(rec, clock()); stop(); draw(body.s); }
  // Bir satırı olduğu gibi çiz
  function draw(r) {
    const F = FIELD;
    balls.forEach((el, i) => { el.style.translate = spot(r[i * 4] * U, r[i * 4 + 1] * U); });
    mv.style.translate = spot(r[F.X], r[F.Y]); sp.style.opacity = String(r[F.A]);
    const q = shade(r, 0); sh.style.scale = `${q[0]} 1`; sh.style.opacity = String(q[1]);
  }
  // Yerdeki gölge: beden yükseldikçe küçülür ve solar
  function shade(D, o) {
    let low = -1e9, l = 1e9, r = -1e9;
    for (let i = 0; i < balls.length; i++) { const x = D[o + i * 4], y = D[o + i * 4 + 1]; if (y > low) low = y; if (x < l) l = x; if (x > r) r = x; }
    const gap = clamp((15.25 - low) / 13, 0, 1), w = clamp((r - l) / 10.5, 0.7, 1.7);
    return [Math.round(w * (1 - 0.55 * gap) * 100) / 100, Math.round((1 - 0.85 * gap) * 100) / 100];
  }

  function perform() {
    const now = clock(), idle = vw.pose === "stand" && vw.mode === "idle", asleep = vw.mode === "sleep";
    clearTimeout(renewT); clearTimeout(moveT);
    if (gone) { stop(); return; }                                                  // görünmüyor: hesap da yok, dönünce yeniden kurulur
    if (st.reduced) { stop(); body.settle(true); draw(body.s); return; }           // hareket azaltma: tek kare, durağan
    // Boşta uzun, yazarken kısa: her tuşta yeniden hesaplanacak
    const quiet = (Date.now() - st.lastAct) / 1000, sec = idle ? 7 : asleep ? 9.6 : vw.mode === "typing" ? 2 : 4;
    if (idle && vw.face !== "strain") body.fill(sec, clamp((quiet - 12) / 30, 0, 1));
    const R = body.record(sec, HZ, rec, LEAD), n = R.n, D = R.rows, L = FIELD.REC, dur = ((n - 1) / HZ) * 1000, old = anims;
    if (cut) { cut = false; for (let k = 0; k < LEAD; k++) D.copyWithin(k * L, LEAD * L, LEAD * L + L); } // sayfa kaydı ya da yeni yerinde belirdi: devralma payı yok, hemen orada
    rec = R; anims = [];
    // Sütunları az kareyle anlat; hiç oynamıyorsa animasyon kurma
    const run = (el, prop, get, txt, eps) => {
      const K = thin(n, get, eps), end = txt(get(n - 1));
      el.style[prop] = end;
      if (K.length === 2 && txt(get(0)) === end) return;
      const a = el.animate({ [prop]: K.map((k) => txt(get(k))), offset: K.map((k) => k / (n - 1)) }, { duration: dur });
      a.startTime = R.t0 * 1000; anims.push(a);
    };
    const eps = vw.face === "strain" ? 0.16 : EPS;
    balls.forEach((el, i) => run(el, "translate", (k) => [D[k * L + i * 4] * U, D[k * L + i * 4 + 1] * U], (q) => spot(q[0], q[1]), eps));
    if (vw.place !== "drag") run(mv, "translate", (k) => [D[k * L + FIELD.X], D[k * L + FIELD.Y]], (q) => spot(q[0], q[1]), 0.08);
    run(sp, "opacity", (k) => [D[k * L + FIELD.A], 0], (q) => String(Math.round(q[0] * 100) / 100), 0.01);
    const S = Array.from({ length: n }, (_, k) => shade(D, k * L));
    run(sh, "scale", (k) => [S[k][0], 0], (q) => `${q[0]} 1`, 0.02);
    run(sh, "opacity", (k) => [S[k][1], 0], (q) => String(q[0]), 0.02);
    for (const a of old) a.cancel();
    // Yer değiştirme ne zaman biter (testler ve sıradaki karar için; kare başına yazılmaz)
    const [tx, ty] = body.target; let last = 0;
    for (let k = n - 1; k > 0; k--) if (Math.abs(D[k * L + FIELD.X] - tx) > 0.4 || Math.abs(D[k * L + FIELD.Y] - ty) > 0.4) { last = k; break; }
    for (let k = LEAD; k < n && D[k * L + FIELD.H] > 0; k++) last = Math.max(last, k);
    restAt = R.t0 + last / HZ;
    host.dataset.move = last > LEAD ? "1" : "0";
    if (last > LEAD) moveT = setTimeout(() => { host.dataset.move = "0"; }, (restAt - now) * 1000 + 20);
    // Kayıt bitmeden yenisini hazırla (uykunun derininde bırak: son yerinde kalır)
    if (!(asleep && Date.now() - sleptAt > DEEP_MS)) renewT = setTimeout(guard(renew), Math.max(200, dur - 700));
  }
  function renew() {
    if (vw.pose === "stand" && vw.mode === "idle" && vw.place === "home") {
      // Ara ara mesaj kutusunun üstünde birkaç adım gezinir (kullanıcı bir süredir bir şey yapmıyorken)
      const t = Date.now();
      if (!strollAt) strollAt = t + 14000 + Math.random() * 16000;
      else if (t > strollAt) { strollAt = 0; wander = Math.round((Math.random() - 0.5) * 150); needMeasure = true; needMenus = true; }
    }
    act(() => {});
  }

  // Bir olaydan sonra tek kare: oku, bedene uygula, hesapla
  function frame() {
    raf = 0;
    if (dead || document.hidden) return;
    const t0 = performance.now(), t = clock() + LEAD / HZ;
    if (rec) body.seek(rec, t); else body.setTime(t);
    if (needMeasure) { needMeasure = false; measure(); }
    const jobs = todo; todo = [];
    if (!vw.visible) return;
    for (const f of jobs) f();
    if (jobs.length || !rec) { perform(); stats.plans++; }
    stats.frames++; stats.ms += performance.now() - t0;
    host.dataset.frames = String(stats.frames); host.dataset.plans = String(stats.plans); host.dataset.us = String(Math.round((1000 * stats.ms) / stats.frames));
  }
  const once = guard(frame);
  function kick() { if (!raf && !dead && !document.hidden) raf = requestAnimationFrame(once); }
  const remeasure = () => { if (vw.visible) { needMeasure = true; kick(); } };

  // ---- Sayfa olayları (hepsi pasif; yalnızca işaret koyar, işi kare yapar) ----
  const onInput = guard((e) => {
    const input = getInput?.();
    if (!input || !input.contains(e.target)) return;
    if (sayKind === "status") mv.classList.remove("say"); // yazı değişti: söylediği tahmin eskidi
    push({ type: "type" });
    if (vw.visible && !st.reduced) act(() => body.key()); // her tuşta bir top zıplar (hangi tuş olduğuna bakılmaz)
    needMeasure = true; kick(); menusSoon();
  });
  // İmleç yakındaysa ona doğru uzanır. Ölçüm yok: Tiko'nun kendi yeri ve olayın koordinatı yeter.
  const onPtr = guard((e) => {
    note();
    let x = 0, y = 0;
    if (vw.visible && !st.reduced && !drag && !gone) {
      const p = at(), dx = e.clientX - (p.x + W / 2), dy = e.clientY - (p.y + 18), d = Math.hypot(dx, dy) || 1, f = clamp((210 - d) / 150, 0, 1);
      x = (dx / Math.max(d, 26)) * f; y = (dy / Math.max(d, 26)) * f;
    }
    const far = Math.hypot(x - lookAt[0], y - lookAt[1]), t = performance.now(), was = Math.hypot(...lookAt);
    if (far < 0.1 && (x || y || !was)) return;
    if (far < 0.5 && t - lookT < 70 && (x || y)) return; // saniyede en çok 14 kez: yayı zaten yumuşatır
    lookAt = [x, y]; host.dataset.look = `${x.toFixed(1)},${y.toFixed(1)}`;
    // Birden yaklaşınca dikkat kesilir
    if (!was) nearT = t;
    const perk = Math.hypot(x, y) > 0.7 && t - nearT < 300 && t > perkAt && ["stand", "sit"].includes(vw.pose);
    if (perk) perkAt = t + 6000;
    lookT = t;
    act(() => { body.look(x, y); if (perk) body.act("perk"); });
  });
  // Sevilme: imleç Tiko'nun üstünde (düğme basılı değilken) 1,2 sn içinde 3 kez yön değiştirirse
  function petMove(e) {
    if (e.pointerType !== "mouse" || e.buttons) return;
    const t = Date.now();
    if (t < petCool) return;
    if (petX === null) { petX = e.clientX; return; }
    const dx = e.clientX - petX;
    if (Math.abs(dx) < 3) return;
    const dir = Math.sign(dx);
    petX = e.clientX;
    if (petDir && dir !== petDir) {
      petSw = [...petSw.filter((q) => t - q < 1200), t];
      if (petSw.length >= 3) { petSw = []; petCool = t + 2500; push({ type: "pet" }); }
    }
    petDir = dir;
  }
  const onSelection = guard(() => { if (st.mode === "typing") remeasure(); });
  const onScroll = guard(() => { if (!vw.visible) return; if (vw.place === "perch" || vw.place === "park") stick = true; remeasure(); menusSoon(); });
  const onResize = guard(() => { stick = true; remeasure(); });
  function menusSoon() {
    if (menuT || !vw.visible) return;
    menuT = setTimeout(guard(() => { menuT = 0; needMenus = true; remeasure(); }), 140);
  }
  // Kullanıcı hareketi: uykuyu erteler / uyandırır. Durum en çok 5 saniyede bir güncellenir.
  const note = guard(() => {
    const t = Date.now();
    if (st.mode !== "sleep" && t - lastNote < 5000) return;
    lastNote = t;
    if (vw.visible) push({ type: "activity" });
  });
  const onDown = guard(() => { note(); menusSoon(); });
  const onVis = guard(() => {
    if (document.hidden) {
      // Sekme gizli: hesap, zamanlayıcı ve animasyon yok
      cancelAnimationFrame(raf); raf = 0; freeze();
      clearTimeout(timer); timer = 0; clearTimeout(menuT); menuT = 0; clearTimeout(sayT);
      mv.classList.remove("say"); mv.classList.add("pz");
    } else {
      mv.classList.remove("pz");
      needMenus = true; needMeasure = true;
      push({ type: "tick" });
      kick();
    }
  });
  const onMq = guard(() => { push({ type: "reduced", on: !!mq.matches }); act(() => {}); });

  // ---- Tiko'nun gövdesi: tıkla (tepki), sürükle (park et), çift tıkla (eve dön) ----
  hit.addEventListener("mousedown", (e) => e.preventDefault()); // mesaj kutusundaki odak ve imleç yerinde kalsın
  hit.addEventListener("pointerdown", guard((e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const r = mv.getBoundingClientRect(); // o an ekranda nerede (yolda da tutulabilir)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, px: r.left, py: r.top, moving: false, lx: r.left, ly: r.top, lt: performance.now(), vx: 0, vy: 0 };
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
    const x = clamp(drag.px + dx, 4, window.innerWidth - W - 4), y = clamp(drag.py + dy, 4, window.innerHeight - H - 4), t = performance.now(), dt = Math.max(8, t - drag.lt) / 1000;
    drag.vx += ((x - drag.lx) / dt - drag.vx) * 0.4; drag.vy += ((y - drag.ly) / dt - drag.vy) * 0.4; drag.lx = x; drag.ly = y; drag.lt = t;
    const { vx, vy } = drag;
    // Yeri elle verilir (fareden hiç kopmaz); toplar arkadan salınarak gelir
    act(() => { body.carry(x, y, vx, vy); mv.style.translate = spot(x, y); });
  }));
  const endDrag = guard((e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { moving, lx, ly, vx, vy } = drag;
    drag = null;
    try { hit.releasePointerCapture(e.pointerId); } catch (_) {}
    mv.classList.remove("dragging");
    if (!moving) return;
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 300);
    // Mesaj kutusundaki yerine yakın bırakılırsa park sayılmaz, evine döner
    const near = !!homeTgt && Math.hypot(lx - homeTgt.x, ly - homeTgt.y) < 36;
    parkPos = near ? null : { rx: lx / Math.max(1, window.innerWidth - W), ry: ly / Math.max(1, window.innerHeight - H) };
    onPark?.(parkPos);
    push({ type: "drag", phase: "end", park: !near });
    act(() => { body.carry(lx, ly, vx * 0.3, vy * 0.3); body.act("hop"); }); // savrulup sekerek yerleşir
  });
  hit.addEventListener("pointerleave", () => { petX = null; petDir = 0; });
  hit.addEventListener("pointerup", endDrag);
  hit.addEventListener("pointercancel", endDrag);
  hit.addEventListener("lostpointercapture", endDrag);
  hit.addEventListener("click", guard((e) => {
    e.stopPropagation();
    if (suppressClick) { suppressClick = false; return; }
    const again = vw.pose === "wave";
    push({ type: "click" });
    if (again && vw.pose === "wave") act(() => body.set("wave", false, true)); // üst üste tıklanınca her tıka karşılık verir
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
    cancelAnimationFrame(raf);
    for (const q of [timer, menuT, sayT, renewT, moveT]) clearTimeout(q);
    for (const f of off) { try { f(); } catch (_) {} }
    try { host.remove(); } catch (_) {}
  }

  function setTexts(tx) { texts = { ...texts, ...(tx || {}) }; if (texts.title && hit.title !== texts.title) hit.title = texts.title; }

  (document.documentElement || document.body).append(host);
  host.dataset.move = "0";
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
    // 5 saatlik limit yenilendi: havai fişek olur, baloncuk
    celebrate: guard((text) => { push({ type: "party" }); if (text && vw.visible) say(text, 3200, "event"); }),
    // Cevap yazılıyor mu ve hangi öğe (yalnızca kutusu okunur)
    stream: guard((streaming, el) => {
      replyEl = el || replyEl;
      if (!!streaming !== st.streamOn) push({ type: "stream", on: !!streaming });
      else if (streaming && vw.place === "perch") { if (clock() > restAt) stick = true; remeasure(); } // cevap uzadıkça kenar kayar
    }),
    setTexts: guard(setTexts),
    setPark: guard((p) => {
      parkPos = p && Number.isFinite(p.rx) && Number.isFinite(p.ry) ? { rx: p.rx, ry: p.ry } : null;
      needMeasure = true;
      push({ type: "park", on: !!parkPos });
    }),
    setHintSeen: (v) => { hintSeen = !!v; },
    destroy,
    get dead() { return dead; }
  };
}
