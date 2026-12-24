// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Sayfa içi panel (adım 9). Shadow DOM içinde çizilir: claude.ai'nin stilleri panele,
// panelin stilleri claude.ai'ye sızmaz. Panel, mesaj kutusunun sağ üst köşesine yapışık
// küçük bir "hap" olarak durur; tıklanınca ayrıntı kartı açılır.
//
// Hareket kuralları: hareket yalnızca bir şey değişince olur ve neyin değiştiğini gösterir (nokta dolar, sayı yenilenir, kart hapın
// içinden açılır). Boşta hiçbir şey kıpırdamaz. prefers-reduced-motion'da hepsi anında olur.
import { morph } from "./morph.js";

const STYLE = `
:host { all: initial; }
* { box-sizing: border-box; }
/* Tasarım dili (0.14.0): her nokta limitin bir parçası. Dolu nokta = harcanan, mavi = bu mesaj, soluk = kalan.
   Renklerin işi sabit: mavi bilgi, sarı dikkat, kırmızı sığmaz. Tema, claude.ai'nin açık/koyu durumundan
   okunur (data-theme), sistem temasından değil. Yazı tipi sistemin (claude.ai'nin CSP'si dış yazı tipini engelleyebilir). */
.wrap, .banner {
  --ink:#0d0e16; --fg:#0d0e16; --muted:#5a5f75; --bg:#ffffff; --line:rgba(13,14,22,.13); --soft:#eef1fa; --soft-h:#e0e6f7;
  --msg:#1d4dff; --msg-ink:#ffffff; --tint:#e4eaff; --yel:#ffd02f; --yel-t:#fff1bd; --red:#ff4b2b; --red-t:#ffddd5; --used:#0d0e16; --free:rgba(13,14,22,.14);
  --shadow:0 1px 2px rgba(13,14,22,.10), 0 6px 18px rgba(13,14,22,.10); --shadow-lg:0 2px 6px rgba(13,14,22,.08), 0 22px 60px rgba(13,14,22,.24);
  color: var(--fg);
}
:host([data-theme="dark"]) .wrap, :host([data-theme="dark"]) .banner {
  --fg:#f4f5fb; --muted:#a6abc2; --bg:#14151f; --line:rgba(255,255,255,.15); --soft:#222433; --soft-h:#2d3044;
  --msg:#86a0ff; --msg-ink:#0d0e16; --tint:#1e2647; --yel-t:#3a3210; --red-t:#44190f; --used:#f4f5fb; --free:rgba(255,255,255,.18);
  --shadow:0 2px 12px rgba(0,0,0,.35); --shadow-lg:0 20px 60px rgba(0,0,0,.6);
}
.wrap { position: fixed; z-index: 2147483646; font: 13px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }

/* Nokta satırı: --n sütun; --tf-u harcanan, --tf-e bu mesajla birlikte (satırın yüzdesi). İkisi sayı olarak tanıtılır
   (createPanel), böylece nokta satırı eski değerinden yenisine yumuşak geçer. --i: satır sırası (sırayla dolsun) */
.dots { display:block; background: linear-gradient(90deg, var(--used) 0 calc(var(--tf-u,0) * 1%), var(--msg) 0 calc(var(--tf-e,0) * 1%), var(--free) 0);
  transition: --tf-u .32s cubic-bezier(.3,0,.2,1), --tf-e .32s cubic-bezier(.3,0,.2,1);
  -webkit-mask: radial-gradient(circle closest-side, #000 86%, transparent 92%) 0 0 / calc(100% / var(--n,20)) 100%;
  mask: radial-gradient(circle closest-side, #000 86%, transparent 92%) 0 0 / calc(100% / var(--n,20)) 100%; }

/* Hap: iki temada da koyu; on nokta = 5 saatlik limit */
.wrap.in .pill { animation: tfIn .34s cubic-bezier(.2,.9,.3,1.2); }
.wrap.glide { transition: left .34s cubic-bezier(.3,0,.2,1), top .34s cubic-bezier(.3,0,.2,1); }
.pill { display:inline-flex; align-items:center; gap:9px; height:32px; padding:0 14px 0 11px; border-radius:99px;
  background:var(--ink); color:#fff; border:0; box-shadow:var(--shadow); cursor:pointer; user-select:none; white-space:nowrap; max-width:420px;
  touch-action:none; transition:background .25s, color .25s, box-shadow .15s, scale .16s cubic-bezier(.3,1.4,.5,1); }
:host([data-theme="dark"]) .pill { box-shadow: 0 0 0 1px rgba(255,255,255,.18), var(--shadow); }
.pill:hover { box-shadow: 0 0 0 3px color-mix(in srgb, var(--msg) 45%, transparent), var(--shadow); }
.pill:active { scale:.97; }
.pill:focus-visible { outline:3px solid var(--msg); outline-offset:2px; }
.wrap.dragging .pill { cursor:grabbing; scale:1.04; box-shadow:0 0 0 3px var(--msg), var(--shadow-lg); }
.wrap.moved .pill::before { content:""; width:3px; height:13px; margin-right:-2px; border-radius:2px; background:currentColor; opacity:.35; }
.dot { flex:none; display:grid; gap:1px; width:32px; --used:#fff; --msg:#7f9bff; --free:rgba(255,255,255,.26); }
.dot .dots { height:6px; --n:5; }
.dot.none { width:9px; } .dot.none .dots { display:none; }
.dot.none::before { content:""; width:9px; height:9px; border-radius:50%; background:#7f9bff; }
.lvl-warn .dot { --msg:var(--yel); } .lvl-warn .dot.none::before { background:var(--yel); }
.head { font-weight:700; font-size:13.5px; font-variant-numeric:tabular-nums; letter-spacing:-.01em; }
.sub { opacity:.72; overflow:hidden; text-overflow:ellipsis; font-variant-numeric:tabular-nums; }
.badge { min-width:18px; height:18px; padding:0 5px; margin-right:-5px; border-radius:9px; background:var(--yel); color:var(--ink);
  font-size:11px; font-weight:800; display:inline-flex; align-items:center; justify-content:center; }
.badge[hidden] { display:none; }
.lvl-crit .pill { background:var(--red); color:var(--ink); }
.lvl-crit .dot { --used:var(--ink); --msg:#fff; --free:rgba(13,14,22,.25); } .lvl-crit .dot.none::before { background:var(--ink); }
.lvl-crit .sub { opacity:.85; }
.lvl-crit .badge { background:var(--ink); color:#fff; }
.wrap.al .card { right:auto; left:0; }
/* claude.ai'nin kendi menüsü (model/effort seçici gibi) hapın üstüne açılınca hap geri çekilir */
.wrap { transition:opacity .16s; } .banner { transition:opacity .16s, background-color .24s, border-radius .26s, padding .26s; }
.wrap.yield, .banner.yield { opacity:0 !important; pointer-events:none !important; }
.wrap.bl .card { bottom:auto; top:calc(100% + 10px); }

/* Kart */
.card { position:absolute; right:0; bottom:calc(100% + 10px); width:344px; max-height:min(76vh,620px); overflow:auto; overscroll-behavior:contain;
  background:var(--bg); border-radius:26px; box-shadow:0 0 0 1px var(--line), var(--shadow-lg); padding:18px 20px 20px; display:none;
  scrollbar-width:thin; scrollbar-color:var(--free) transparent; }
.card { transform-origin: calc(100% - 60px) 100%; } .al .card { transform-origin: 60px 100%; } .bl .card { transform-origin: calc(100% - 60px) 0; } .al.bl .card { transform-origin: 60px 0; }
.open .card { display:block; animation: tfUp .24s cubic-bezier(.2,.9,.3,1.12); }
.closing .card { display:block; pointer-events:none; animation: tfDown .14s ease-in forwards; }
/* Kart açılınca satırlar sırayla dolar: limit tek bir sıra gibi, soldan sağa ve yukarıdan aşağı */
.fieldd .dots { transition-delay: calc(var(--i,0) * .05s); } .bdr .dots { transition-delay: calc(.12s + var(--i,0) * .04s); }
.fill0 .dots { --tf-u:0 !important; --tf-e:0 !important; transition:none !important; }
h3 { margin:0; font-size:13px; font-weight:600; color:var(--muted); line-height:28px; }
.big { font-size:46px; line-height:1; font-weight:760; letter-spacing:-.045em; font-variant-numeric:tabular-nums; margin:4px 0 6px; overflow-wrap:anywhere; }
.big.txt { font-size:26px; letter-spacing:-.02em; line-height:1.15; }
.muted { color:var(--muted); }
.fieldd { display:grid; gap:0; margin:16px 0 0; }
.fieldd .dots { height:15.2px; }
.leg { display:flex; flex-wrap:wrap; gap:3px 11px; margin-top:9px; font-size:12px; color:var(--muted); font-variant-numeric:tabular-nums; }
.leg span { display:inline-flex; align-items:center; gap:5px; }
.leg b { width:8px; height:8px; border-radius:50%; flex:none; background:var(--used); }
.leg .m { background:var(--msg); } .leg .f { background:var(--free); } .leg .o { background:var(--red); }
.fieldd .over { --used:var(--red); --free:transparent; }
.leg .key { flex-basis:100%; }
.row { display:flex; justify-content:space-between; gap:16px; padding:5px 0; }
.row span:last-child { text-align:right; font-weight:550; font-variant-numeric: tabular-nums; }
.sec { margin-top:14px; padding-top:10px; border-top:1px solid var(--line); }
.warn { display:flex; gap:10px; padding:11px 14px 11px 11px; border-radius:18px; background:var(--soft); margin-top:8px; }
.bd + .warn, .leg + .warn { margin-top:16px; }
.warn > span:last-child { padding-top:1px; min-width:0; }
.warn .ic { flex:none; width:22px; height:22px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-weight:800; font-size:12px; background:var(--fg); color:var(--bg); }
.warn.crit { background:var(--red); color:var(--ink); } .warn.crit .ic { background:var(--ink); color:#fff; }
.warn:not(.crit, .info, .tip) { background:var(--yel-t); } .warn:not(.crit, .info, .tip) .ic { background:var(--yel); color:var(--ink); }
.warn.tip { background:var(--tint); } .warn.tip .ic { background:var(--msg); color:var(--msg-ink); }
.warn .act { all:unset; cursor:pointer; margin-top:9px; display:inline-block; padding:6px 14px; border-radius:99px; background:var(--fg); color:var(--bg); font-weight:650; font-size:12.5px; }
.warn .act:hover { background:var(--msg); color:var(--msg-ink); }
.warn .act:focus-visible, button.reset:focus-visible { outline:3px solid var(--msg); outline-offset:2px; }

/* Harcama dökümü: her parça bir satır; bir nokta = %5 */
.bd { margin-top:18px; }
.bd .lbl { font-size:12px; font-weight:600; color:var(--muted); margin-bottom:5px; }
.bdr { display:grid; grid-template-columns:minmax(0,96px) minmax(0,1fr) auto; gap:10px; align-items:center; padding:2.5px 0; font-size:12.5px; }
.bdr .nm { line-height:1.25; overflow-wrap:anywhere; }
.bdr .dots { height:8px; --used:var(--msg); }
.bdr .v { min-width:32px; text-align:right; font-weight:600; font-variant-numeric:tabular-nums; }
.foot { margin-top:12px; font-size:12px; line-height:1.45; color:var(--muted); }
button.more { all:unset; box-sizing:border-box; display:block; width:100%; text-align:center; margin-top:16px; padding:11px 14px;
  border-radius:99px; background:var(--fg); color:var(--bg); font-weight:650; cursor:pointer; transition:background .15s, color .15s; }
button.more:hover { background:var(--msg); color:var(--msg-ink); }
button.more:focus-visible, button.x:focus-visible { outline:3px solid var(--msg); outline-offset:2px; }
button.x { all:unset; cursor:pointer; float:right; width:28px; height:28px; margin-right:-6px; border-radius:50%; display:grid; place-items:center; font-size:17px; line-height:1; color:var(--muted); background:var(--soft); }
button.x:hover { background:var(--fg); color:var(--bg); }
button.reset { all:unset; cursor:pointer; display:block; margin-top:10px; font-size:12.5px; font-weight:600; color:var(--msg); text-decoration:underline; text-underline-offset:3px; }

/* Model ve effort önerisi (mesaj kutusunun sol üstü) */
.banner { position: fixed; z-index: 2147483645; font: 13px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --tone:var(--fg); --tone-ink:var(--bg); --sheet:var(--bg);
  background:var(--sheet); border-radius:18px; box-shadow:0 0 0 1px var(--line), var(--shadow); padding:2px; display:none; max-width:560px; }
.banner { transform-origin:20px 100%; }
.banner.show { display:block; } .banner.in { animation: tfUp .26s cubic-bezier(.2,.9,.3,1.12); }
.banner.out { display:block; pointer-events:none; animation: tfDown .14s ease-in forwards; }
.banner.t-save { --tone:var(--msg); --tone-ink:var(--msg-ink); --sheet:var(--tint); }
.banner.t-up { --tone:var(--yel); --tone-ink:var(--ink); --sheet:var(--yel-t); }
.banner.open { border-radius:26px; box-shadow:0 0 0 1px var(--line), var(--shadow-lg); padding:8px; --sheet:var(--bg); }
.banner .line { display:flex; align-items:center; gap:9px; min-height:28px; }
.banner .ttl { font-weight:650; flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.banner.open .ttl { white-space:normal; font-size:15px; line-height:1.3; letter-spacing:-.01em; padding:2px 0; }
.banner .ic { flex:none; width:28px; height:28px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center;
  font-size:13px; font-weight:800; color:var(--tone-ink); background:var(--tone); }
.banner button { all:unset; cursor:pointer; font-size:12.5px; font-weight:600; padding:0 12px; height:28px; line-height:28px; border-radius:99px; white-space:nowrap; transition:background .15s, color .15s; }
.banner button:hover { background:var(--fg); color:var(--bg); }
.banner button:focus-visible { outline:3px solid var(--msg); outline-offset:1px; }
.banner button[data-act="hide"] { width:28px; padding:0; text-align:center; font-size:16px; margin-left:-6px; }
.banner.open button[data-act="why"] { background:var(--soft); }
.banner.open button[data-act="why"]:hover { background:var(--fg); }
/* Ayrıntı: yüksekliği 0 → içeriği kadar açılır (ızgara satırı 0fr → 1fr); bildirim alttan sabit olduğu için yukarı büyür */
.banner .fold { display:grid; grid-template-rows:0fr; visibility:hidden; transition:grid-template-rows .26s cubic-bezier(.3,0,.2,1), visibility 0s .26s; }
.banner.open .fold { grid-template-rows:1fr; visibility:visible; transition:grid-template-rows .3s cubic-bezier(.2,.9,.3,1), visibility 0s; }
.banner .clip { min-height:0; overflow:hidden; } /* gövde baştan tam boyda, kırpan kutu büyür: açılırken boş alan görünmez */
.banner .body { padding:0 12px 0 37px; max-height:min(55vh,420px); overflow:auto; overscroll-behavior:contain; scrollbar-width:thin; scrollbar-color:var(--free) transparent; }
.banner .body > :first-child { margin-top:6px; } .banner .body > :last-child { margin-bottom:8px; }
/* Şu an / öneri karşılaştırması: nokta sayısı harcamayla orantılı */
.cmp { display:grid; grid-template-columns:auto minmax(0,1fr) auto; gap:5px 12px; align-items:center; margin:4px 0 12px; padding:12px 16px; border-radius:18px; background:var(--soft); }
.cmp .nm { font-weight:600; } .cmp .dots { aspect-ratio:20 / 1; --free:transparent; max-width:220px; }
.cmp .v { font-weight:700; font-variant-numeric:tabular-nums; text-align:right; }
.cmp .now { color:var(--muted); font-weight:550; } .cmp .dots.sg { --used:var(--msg); }
.banner .det { margin:0 0 6px; }
.banner .sec2 { display:grid; grid-template-columns:92px minmax(0,1fr); gap:2px 14px; padding:9px 0; border-top:1px solid var(--line); }
.banner .sec2 > :not(.lbl) { grid-column:2; }
.banner .lbl { font-size:12.5px; font-weight:600; color:var(--muted); grid-row:1; line-height:1.55; }
.banner .chips { display:flex; flex-wrap:wrap; gap:5px; margin:1px 0; }
.banner .sec2 > div + .chips { margin-top:6px; }
.banner .chip { background:var(--soft); border-radius:99px; padding:2px 10px; font-size:12.5px; }
.banner .cav { padding-top:10px; border-top:1px solid var(--line); font-size:12px; color:var(--muted); }
.banner .fb { display:flex; align-items:center; gap:6px; padding:10px 0; border-top:1px solid var(--line); flex-wrap:wrap; }
.banner .fb .q { font-weight:600; margin-right:4px; }
.banner .fb button { background:var(--soft); }
.banner .fb button:hover { background:var(--msg); color:var(--msg-ink); }
.banner a { color:var(--msg); font-weight:600; text-underline-offset:3px; }
.banner .fix { display:flex; align-items:center; gap:8px; margin-top:6px; flex-wrap:wrap; font-size:12.5px; color:var(--muted); }
.banner .fix select { font:inherit; font-weight:600; color:var(--fg); background:var(--soft); border:0; border-radius:99px; height:28px; padding:0 10px; max-width:170px; }
.banner .fix select:focus-visible { outline:3px solid var(--msg); outline-offset:1px; }
@media (max-width: 520px) { .banner .body { padding-left:12px; } .banner .sec2 { grid-template-columns:minmax(0,1fr); } .banner .sec2 > :not(.lbl) { grid-column:1; } .banner .lbl { grid-row:auto; } }
@keyframes tfUp { from { opacity:0; transform:translateY(8px) scale(.95); } }
@keyframes tfDown { to { opacity:0; transform:translateY(5px) scale(.97); } }
@keyframes tfIn { from { opacity:0; transform:translateY(8px) scale(.9); } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation:none !important; transition:none !important; } .closing .card, .banner.out { display:none; } }
@media (forced-colors: active) { .dots { forced-color-adjust:none; } .pill, .card, .banner { border:1px solid CanvasText; } }
`;

export function createPanel({ getAnchor, getAnchorTop, onMore, onToggle = null, onBannerFeedback, onBannerHide, onBannerRelabel, initialOffset = null, onMoved = null }) {
  const host = document.createElement("div");
  host.setAttribute("data-token-forecast", "");
  // Sayı olarak tanıtılmamış özel değişken geçiş yapamaz. Tanıtım belge geneldir, bu yüzden adlar eklentiye özeldir (--tf-…).
  for (const name of ["--tf-u", "--tf-e"]) try { CSS.registerProperty({ name, syntax: "<number>", inherits: true, initialValue: "0" }); } catch (_) {}
  const still = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden; } catch (_) { return true; } };
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${STYLE}</style>
    <div class="wrap" part="wrap">
      <div class="card" role="dialog" aria-modal="false"></div>
      <div class="pill" role="button" tabindex="0" aria-expanded="false">
        <span class="dot none" aria-hidden="true"><i class="dots"></i><i class="dots"></i></span><span class="head"></span><span class="sub"></span><span class="badge" hidden></span>
      </div>
    </div>
    <div class="banner" role="status" aria-live="polite"></div>`;
  document.documentElement.append(host);
  const wrap = root.querySelector(".wrap");
  const pill = root.querySelector(".pill");
  const card = root.querySelector(".card");
  const banner = root.querySelector(".banner");
  let bvm = null, bannerOpen = false, bannerKey = "";
  let open = false, lastAnchorKey = "", vmCache = null;
  // Kullanıcının taşıdığı konum: varsayılan yere göre fark (px). null = varsayılan yer.
  let offset = initialOffset && Number.isFinite(initialOffset.dx) && Number.isFinite(initialOffset.dy) ? { dx: initialOffset.dx, dy: initialOffset.dy } : null;
  let defPos = { left: 0, top: 0 }, drag = null, suppressClick = false;
  if (offset) wrap.classList.add("moved");

  let closeT = 0;
  const toggle = (v = !open) => {
    if (v === open) return;
    open = v;
    pill.setAttribute("aria-expanded", String(open));
    clearTimeout(closeT);
    wrap.classList.toggle("closing", !open);
    wrap.classList.toggle("open", open);
    onToggle?.(); // Tiko kartın altında kalmasın
    if (!open) { closeT = setTimeout(() => wrap.classList.remove("closing"), 160); return; }
    // Noktalar sıfırdan dolar
    card.scrollTop = 0; card.classList.add("fill0"); void card.offsetWidth; card.classList.remove("fill0");
  };
  // Kart klavyeyle kapatılınca odak kaybolmasın: hapa döner
  const closeCard = () => { const inside = card.contains(root.activeElement); toggle(false); if (inside) pill.focus(); };
  pill.addEventListener("click", (e) => { e.stopPropagation(); if (suppressClick) { suppressClick = false; return; } toggle(); });
  pill.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
    if (e.key === "Escape") toggle(false);
    // Alt + ok tuşları: hapı klavyeyle taşı
    const step = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key];
    if (step && e.altKey) { e.preventDefault(); setOffset({ dx: (offset?.dx || 0) + step[0], dy: (offset?.dy || 0) + step[1] }, true); }
  });

  // Sürükle-bırak: 5 px'ten fazla hareket sürükleme sayılır (altındaki tıklama kartı açar)
  const clampPos = (left, top) => {
    const w = wrap.offsetWidth || 160, h = pill.offsetHeight || 26;
    return { left: Math.max(4, Math.min(window.innerWidth - w - 4, left)), top: Math.max(4, Math.min(window.innerHeight - h - 4, top)) };
  };
  function setOffset(o, save) {
    if (!o && offset && !still()) { wrap.classList.add("glide"); setTimeout(() => wrap.classList.remove("glide"), 380); } // eski yerine kayarak döner
    offset = o && (Math.abs(o.dx) > 2 || Math.abs(o.dy) > 2) ? { dx: Math.round(o.dx), dy: Math.round(o.dy) } : null;
    wrap.classList.toggle("moved", !!offset);
    lastAnchorKey = ""; schedulePlace();
    if (save) onMoved?.(offset);
    if (vmCache) renderCard(vmCache);
  }
  pill.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    // Konumun doğruluk kaynağı stil değerleridir (kutu ölçüsü içerik değişince oynayabilir)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: parseFloat(wrap.style.left) || 0, top: parseFloat(wrap.style.top) || 0, moving: false };
  });
  pill.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moving && Math.hypot(dx, dy) < 5) return;
    if (!drag.moving) { drag.moving = true; try { pill.setPointerCapture(e.pointerId); } catch (_) {} wrap.classList.add("dragging"); toggle(false); }
    const p = clampPos(drag.left + dx, drag.top + dy);
    wrap.style.left = `${p.left}px`; wrap.style.top = `${p.top}px`;
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moving;
    drag = null;
    wrap.classList.remove("dragging");
    try { pill.releasePointerCapture(e.pointerId); } catch (_) {}
    if (!moved) return;
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 300);
    const at = { left: parseFloat(wrap.style.left) || 0, top: parseFloat(wrap.style.top) || 0 };
    const d = defaultPos() || defPos; // bırakıldığı andaki varsayılan yer (sayfa bu arada kaymış olabilir)
    setOffset({ dx: at.left - d.left, dy: at.top - d.top }, true);
  };
  pill.addEventListener("pointerup", endDrag);
  pill.addEventListener("pointercancel", endDrag);
  let actions = [], copied = null; // copied: "Kopyalandı" yazısı, kart bu arada yenilense de 2,5 sn kalır
  card.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); closeCard(); } });
  card.addEventListener("click", (e) => {
    const act = e.target.closest("button.act");
    if (act) {
      const a = actions[Number(act.dataset.act)];
      if (a?.copy) navigator.clipboard?.writeText(a.copy).then(() => { copied = { label: a.label, until: Date.now() + 2500 }; if (vmCache) renderCard(vmCache); setTimeout(() => { if (vmCache) renderCard(vmCache); }, 2600); }, () => {});
      e.stopPropagation(); return;
    }
    if (e.target.closest("button.x")) closeCard();
    if (e.target.closest("button.reset")) { setOffset(null, true); e.stopPropagation(); return; }
    if (e.target.closest("button.more")) { onMore?.(); toggle(false); }
    e.stopPropagation();
  });
  const away = () => { if (open) toggle(false); };
  document.addEventListener("click", away);

  // Konum: mesaj kutusunun sağ üst köşesi
  const anchorBox = () => {
    const a = getAnchor();
    if (!a) return null;
    const r = a.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    let aTop = r.top;
    try { const t = getAnchorTop?.(); if (Number.isFinite(t) && t < r.top) aTop = t; } catch (_) {}
    return { r, aTop };
  };
  const defaultPos = (box = anchorBox()) => {
    if (!box) return null;
    const w = restW || wrap.offsetWidth || 160, h = pill.offsetHeight || 26;
    return { left: Math.max(8, Math.min(window.innerWidth - w - 8, box.r.right - w - 12)), top: Math.max(8, box.aTop - h - 6) };
  };
  // Hapın yazısı değişince eni de değişir: sağ kenarı yerinde kalarak yeni enine geçer. restW: geçiş sürerken hedef en.
  let restW = 0, sizing = null;
  function resizeFrom(w0) {
    sizing?.cancel(); sizing = null; restW = 0;
    const w1 = pill.offsetWidth;
    if (!w0 || !w1 || Math.abs(w1 - w0) < 3 || still() || drag?.moving) return;
    restW = w1;
    const dx = wrap.classList.contains("al") ? 0 : w1 - w0;
    const me = (sizing = pill.animate([{ width: `${w0}px`, transform: `translateX(${dx}px)` }, { width: `${w1}px`, transform: "none" }], { duration: 240, easing: "cubic-bezier(.3,0,.2,1)" }));
    // İptal edilen eski geçişin sonu yenisinin hedef enini silmesin: silerse hap ara bir ene göre yerleşip orada kalır
    const end = () => { if (sizing === me) { sizing = null; restW = 0; lastAnchorKey = ""; schedulePlace(); } };
    me.finished.then(end, end);
  }
  let raf = 0;
  const place = () => {
    raf = 0;
    const box = vmCache ? anchorBox() : null;
    if (!box) { wrap.style.display = "none"; banner.style.display = "none"; return; }
    const { r, aTop } = box;
    banner.style.display = "";
    const key = `${r.left}|${r.right}|${aTop}|${bannerOpen}|${bannerKey}|${offset ? offset.dx + "," + offset.dy : ""}|${window.innerWidth}x${window.innerHeight}|${vmCache.hidden ? 1 : 0}`;
    // "Yalnızca gerektiğinde" (lib/pill-mode.js): hap görünmez, yeri hesaplanmaya devam eder (bildirim kartı ona göre durur)
    wrap.style.display = vmCache.hidden ? "none" : "";
    if (key === lastAnchorKey) return;
    lastAnchorKey = key;
    const w = restW || wrap.offsetWidth || 160, h = pill.offsetHeight || 26;
    const { left, top } = defaultPos(box);
    defPos = { left, top };
    if (!drag?.moving) {
      // Taşınmışsa varsayılan yere göre aynı farkta durur (sayfa boyutu değişse de görünür kalır)
      const p = offset ? clampPos(left + offset.dx, top + offset.dy) : { left, top };
      wrap.style.left = `${p.left}px`;
      wrap.style.top = `${p.top}px`;
      // Kart ekrandan taşmasın: solda yer yoksa sola hizala, üstte yer yoksa aşağı aç
      wrap.classList.toggle("al", p.left + w - 344 < 8);
      const up = p.top - 18, down = window.innerHeight - p.top - h - 18, below = up < 420 && down > up;
      wrap.classList.toggle("bl", below);
      card.style.maxHeight = `${Math.max(180, Math.min(620, below ? down : up))}px`; // ekranda kalan yere göre
    }
    // Bildirim: hapla aynı satırda solda; yer yoksa hapın üstünde
    if (banner.classList.contains("show")) {
      const room = left - (r.left + 12) - 10;
      const sameRow = room >= 300;
      const bw = Math.min(560, sameRow ? room : r.width - 24);
      banner.style.width = `${Math.max(240, bw)}px`;
      banner.style.left = `${Math.max(8, r.left + 12)}px`;
      // Alt kenarından sabitlenir: ayrıntı açılırken yukarı doğru büyür, her karede yeniden konumlamak gerekmez
      const bottom = sameRow ? top + h : top - 6;
      banner.style.bottom = `${Math.round(window.innerHeight - bottom)}px`;
      const body = banner.querySelector(".body"); if (body) body.style.maxHeight = `${Math.max(120, Math.min(420, 0.55 * window.innerHeight, bottom - 60))}px`;
    }
  };
  const schedulePlace = () => { if (!raf) raf = requestAnimationFrame(place); };
  window.addEventListener("resize", schedulePlace, { passive: true });
  window.addEventListener("scroll", schedulePlace, { passive: true, capture: true });
  // Tema: claude.ai'nin kendi açık/koyu durumu (sistem temasından farklı olabilir)
  const lum = (css) => {
    const m = /rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,/]+([\d.]+))?/.exec(css || "");
    if (!m || (m[4] !== undefined && Number(m[4]) < 0.1)) return null;
    return (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255;
  };
  const detectDark = () => {
    try {
      const de = document.documentElement;
      const hint = `${de.dataset.mode || ""} ${de.dataset.theme || ""} ${de.className || ""}`.toLowerCase();
      if (/\bdark\b/.test(hint)) return true;
      if (/\blight\b/.test(hint)) return false;
      for (const el of [document.body, de]) {
        const l = lum(getComputedStyle(el).backgroundColor);
        if (l !== null) return l < 0.45;
      }
    } catch (_) {}
    return !!window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  };
  const applyTheme = () => {
    const t = detectDark() ? "dark" : "light";
    if (host.dataset.theme !== t) { host.dataset.theme = t; lastAnchorKey = ""; }
  };
  applyTheme();
  // claude.ai menüsü açıkken (model/effort seçici, açılır listeler) hapla çakışıyorsa hap görünmez olur
  const MENU_SEL = '[role="menu"], [role="listbox"], [data-radix-popper-content-wrapper], [data-radix-menu-content], [role="dialog"]';
  const hits = (q, r) => q.width > 0 && q.height > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
  const checkYield = () => {
    let y = false;
    try {
      const rw = wrap.getBoundingClientRect(), rb = banner.classList.contains("show") ? banner.getBoundingClientRect() : null;
      for (const el of document.querySelectorAll(MENU_SEL)) {
        if (el.closest?.("[data-token-forecast]")) continue;
        const q = el.getBoundingClientRect();
        if (hits(q, rw) || (rb && hits(q, rb))) { y = true; break; }
      }
    } catch (_) {}
    wrap.classList.toggle("yield", y);
    banner.classList.toggle("yield", y);
    if (y && open) toggle(false);
  };
  const soon = () => { setTimeout(checkYield, 40); setTimeout(checkYield, 220); };
  document.addEventListener("pointerdown", soon, true);
  // Mesaj kutusuna harf yazmak menü açmaz: her tuşta yerleşimi zorlayan denetimi çalıştırma (tests/perf.cjs).
  // Kısayollar (Ctrl/Alt/Meta), Enter/Escape/ok tuşları ve odak düğmedeyken yine denetlenir; body'ye eklenen menüleri ayrıca MutationObserver yakalar.
  const onKey = (e) => {
    if (e.target?.isContentEditable && e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) return;
    soon();
  };
  document.addEventListener("keydown", onKey, true);
  const mo = new MutationObserver(soon);
  try { mo.observe(document.body, { childList: true }); } catch (_) {}
  const timer = setInterval(() => { applyTheme(); schedulePlace(); checkYield(); }, 500);

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ICON = { crit: "!", warn: "!", info: "i", tip: "✓" };

  banner.addEventListener("click", (e) => {
    e.stopPropagation();
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.act === "why") {
      bannerOpen = !bannerOpen; banner.classList.toggle("open", bannerOpen); b.setAttribute("aria-expanded", String(bannerOpen));
      if (bannerOpen) { banner.querySelector(".body").scrollTop = 0; banner.classList.add("fill0"); void banner.offsetWidth; banner.classList.remove("fill0"); }
      onToggle?.(); setTimeout(() => onToggle?.(), 320); // açılma bitince son boyuyla bir kez daha
    }
    else if (b.dataset.act === "hide") { onBannerHide?.(bvm); hideBanner(); }
    else if (b.dataset.act === "good" || b.dataset.act === "bad") {
      onBannerFeedback?.(bvm, b.dataset.act === "good");
      const fb = banner.querySelector(".fb"); if (fb) fb.textContent = bvm?.fbThanks || "✓";
    }
    lastAnchorKey = ""; schedulePlace();
  });
  banner.addEventListener("change", (e) => {
    const sel = e.target.closest("select[data-act=relabel]");
    if (!sel || !sel.value) return;
    onBannerRelabel?.(bvm, sel.value);
    const box = sel.closest(".fix"); if (box) box.textContent = bvm?.sections?.find((x) => x.fix)?.fix.thanks || "✓";
  });

  // bvm: { key, tone: "save"|"next"|"up"|"ok", icon, title, detail, sections:[{label, text?, chips?}], caveat, source, feedback:{q,good,bad}|null, whyLabel, hideLabel, fbThanks }
  let outT = 0;
  function hideBanner() {
    if (banner.classList.contains("show") && !still()) { banner.classList.add("out"); clearTimeout(outT); outT = setTimeout(() => banner.classList.remove("out"), 150); }
    banner.classList.remove("show", "in", "open"); bannerOpen = false;
  }
  function updateBanner(next) {
    if (!next) { bvm = null; hideBanner(); bannerKey = ""; lastAnchorKey = ""; schedulePlace(); return; }
    const changedTask = !bvm || bvm.key !== next.key, entering = !banner.classList.contains("show");
    bvm = next;
    if (changedTask) { bannerOpen = false; banner.classList.remove("open"); }
    const fix = (f) => f?.done ? `<div class="fix">${esc(f.thanks || "✓")}</div>` : f ? `<div class="fix"><span>${esc(f.label)}</span><select data-act="relabel" aria-label="${esc(f.label)}"><option value="">${esc(f.now || "")}</option>${f.options.map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join("")}</select></div>` : "";
    const sec = (x) => `<div class="sec2"><div class="lbl">${esc(x.label)}</div>${x.text ? `<div>${esc(x.text)}</div>` : ""}${x.chips ? `<div class="chips">${x.chips.map((c) => `<span class="chip">${esc(c)}</span>`).join("")}</div>` : ""}${x.fix ? fix(x.fix) : ""}</div>`;
    // Şu an / öneri: en pahalısı tam satır, diğeri ona oranlı
    const cmp = (c) => { const max = Math.max(1e-9, ...c.map((x) => x.pct));
      return `<div class="cmp">${c.map((x, i) => `<span class="nm${i ? "" : " now"}">${esc(x.label)}</span><i class="dots${i ? " sg" : ""}" style="--n:20;--i:${i};--tf-u:${Math.max(3, (100 * x.pct) / max).toFixed(1)}" aria-hidden="true"></i><span class="v">${esc(x.text)}</span>`).join("")}</div>`; };
    clearTimeout(outT);
    const had = (c) => banner.classList.contains(c);
    banner.className = ["banner show", "t-" + next.tone, bannerOpen && "open", (entering || had("in")) && "in", had("yield") && "yield"].filter(Boolean).join(" ");
    fill(banner, `
      <div class="line"><span class="ic" aria-hidden="true">${esc(next.icon)}</span><span class="ttl">${esc(next.title)}</span>
        <button type="button" data-act="why" aria-expanded="${bannerOpen}">${esc(next.whyLabel)}</button>
        <button type="button" data-act="hide" aria-label="${esc(next.hideLabel)}" title="${esc(next.hideLabel)}">×</button></div>
      <div class="fold"><div class="clip"><div class="body">
        ${next.compare ? cmp(next.compare) : ""}
        ${next.detail ? `<p class="det">${esc(next.detail)}</p>` : ""}
        ${next.sections.map(sec).join("")}
        ${next.feedback?.done ? `<div class="fb">${esc(next.fbThanks || "✓")}</div>` : next.feedback ? `<div class="fb"><span class="q">${esc(next.feedback.q)}</span><button type="button" data-act="good">${esc(next.feedback.good)}</button><button type="button" data-act="bad">${esc(next.feedback.bad)}</button></div>` : ""}
        <div class="cav">${esc(next.caveat)} <a href="https://platform.claude.com/docs/en/about-claude/models/choosing-a-model" target="_blank" rel="noopener noreferrer">${esc(next.source)}</a></div>
      </div></div></div>`);
    // Aynı kutuda başka bir öneri: başlık yenilendiği belli olsun
    if (!entering && changedTask && !still()) banner.querySelector(".ttl")?.animate([{ opacity: 0, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.9,.3,1)" });
    bannerKey = next.key + "|" + next.title;
    lastAnchorKey = "";
    schedulePlace();
  }

  // Şablonu kutuya aktarır: yalnızca değişen yerler değişir (odak, açık liste, kaydırma ve süren geçişler korunur)
  function fill(box, html) {
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    morph(box, tpl.content);
  }

  const headEl = root.querySelector(".head"), subEl = root.querySelector(".sub");
  let level = null;
  function update(vm) {
    const shown = !!vmCache && !vmCache.hidden && wrap.style.display !== "none";
    vmCache = vm;
    if (!vm) { wrap.style.display = "none"; banner.style.display = "none"; return; }
    banner.style.display = "";
    if (!shown && !vm.hidden) { wrap.classList.add("in"); setTimeout(() => wrap.classList.remove("in"), 400); }
    const w0 = shown ? pill.offsetWidth : 0, newHead = shown && headEl.textContent !== vm.head;
    if (level !== vm.level) {
      wrap.classList.remove("lvl-ok", "lvl-warn", "lvl-crit");
      wrap.classList.add(`lvl-${vm.level}`);
      // "Sığmaz" durumuna geçiş: kısa bir baş sallama, bir kez
      if (shown && vm.level === "crit" && level && !still()) wrap.animate({ translate: ["0", "-4px", "4px", "-2.5px", "1.5px", "0"] }, { duration: 380, easing: "ease-out" });
      level = vm.level;
    }
    headEl.textContent = vm.head;
    // Hapın noktaları: iki satır × beş nokta, her nokta 5 saatlik limitin onda biri
    const dot = root.querySelector(".dot");
    dot.classList.toggle("none", !vm.bar);
    if (vm.bar) [...dot.children].forEach((el, i) => fillDots(el, vm.bar, i * 50, 50, 5));
    subEl.textContent = vm.sub;
    const badge = root.querySelector(".badge");
    const n = vm.warnings.filter((w) => w.sev === "crit" || w.sev === "warn").length;
    badge.hidden = n === 0;
    badge.textContent = String(n);
    const title = [vm.title, vm.dragTitle].filter(Boolean).join(" · ");
    if (pill.title !== title) pill.title = title;
    resizeFrom(w0);
    if (newHead && !still()) headEl.animate([{ opacity: 0.2, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.9,.3,1.2)" });
    renderCard(vm);
    lastAnchorKey = "";
    schedulePlace();
  }

  // Bir nokta satırının doluluğu: satır limitin [from, from + span] yüzdesini gösterir. Mesajın payı çok küçükse
  // görünsün diye en az min yüzdelik yer kaplar (yazılı sayı yine gerçek değerdir).
  function seg(b, from, span, min) {
    const used = Math.max(0, Math.min(100, b.used)), end = b.est > 0 ? Math.min(100, used + Math.max(min, b.est)) : used;
    const at = (v) => Math.max(0, Math.min(100, ((v - from) / span) * 100));
    return { u: at(used), e: at(end) };
  }
  function fillDots(el, b, from, span, min) {
    const x = seg(b, from, span, min);
    el.style.setProperty("--tf-u", x.u.toFixed(2)); el.style.setProperty("--tf-e", x.e.toFixed(2));
  }

  function renderCard(vm) {
    const rows = (list) => list.map(([k, v]) => `<div class="row"><span class="muted">${esc(k)}</span><span>${esc(v)}</span></div>`).join("");
    const bd = (x) => x && x.parts?.length ? `<div class="bd"><div class="lbl">${esc(x.label)}</div>${x.parts.map((p, i) =>
      `<div class="bdr" data-k="${esc(p.key)}"><span class="nm">${esc(p.label)}</span><i class="dots" style="--n:20;--i:${i};--tf-u:${(p.share * 100).toFixed(1)}" aria-hidden="true"></i><span class="v">${esc(p.pctText)}</span></div>`).join("")}</div>` : "";
    actions = vm.warnings.map((w) => w.action || null);
    // 100 nokta = 5 saatlik limit: 5 satır × 20 nokta, soldan sağa dolar
    const bar = (b) => { if (!b) return "";
      const lg = b.legend || [];
      return `<div class="fieldd" aria-hidden="true">${[0, 20, 40, 60, 80].map((f, i) => { const x = seg(b, f, 20, 0.5); return `<i class="dots" style="--n:20;--i:${i};--tf-u:${x.u.toFixed(2)};--tf-e:${x.e.toFixed(2)}"></i>`; }).join("")}${b.over > 0 ? `<i class="dots over" style="--n:20;--i:5;--tf-u:${Math.min(100, Math.max(1, b.over) * 5).toFixed(2)}"></i>` : ""}</div>
      <div class="leg">${lg.map((x) => `<span><b class="${esc(x.k)}"></b>${esc(x.text)}</span>`).join("")}<span class="key">${esc(b.key)}</span></div>`; };
    fill(card, `
      <button class="x" aria-label="${esc(vm.closeLabel)}">×</button>
      <h3>${esc(vm.cardTitle)}</h3>
      <div class="big${vm.unread ? " txt" : ""}">${esc(vm.big)}</div>
      <div class="muted">${esc(vm.bigSub)}</div>
      ${bar(vm.bar)}
      ${bd(vm.breakdown)}
      ${vm.warnings.map((w, i) => `<div class="warn ${w.sev}"><span class="ic" aria-hidden="true">${ICON[w.sev] || "i"}</span><span>${esc(w.text)}${w.action ? `<br><button class="act" type="button" data-act="${i}">${esc(copied && copied.label === w.action.label && Date.now() < copied.until ? w.action.done || "✓" : w.action.label)}</button>` : ""}</span></div>`).join("")}
      <div class="sec">${rows(vm.rows)}</div>
      ${vm.detail?.length ? `<div class="sec">${rows(vm.detail)}</div>` : ""}
      <button class="more" type="button">${esc(vm.moreLabel)}</button>
      <div class="foot">${esc(vm.foot)}</div>
      ${offset && vm.resetLabel ? `<button class="reset" type="button">${esc(vm.resetLabel)}</button>` : ""}`);
  }

  return {
    update,
    updateBanner,
    destroy() {
      clearInterval(timer); mo.disconnect(); cancelAnimationFrame(raf);
      document.removeEventListener("click", away); document.removeEventListener("pointerdown", soon, true); document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", schedulePlace); window.removeEventListener("scroll", schedulePlace, true);
      host.remove();
    },
    isOpen: () => open,
    getOffset: () => offset,
    setOffset: (o) => setOffset(o, false),
    // Ekranda görünen parçaların kutuları (Tiko bunların üstüne binmesin diye)
    rects() {
      const out = [];
      if (!vmCache || wrap.style.display === "none" || wrap.classList.contains("yield")) return out;
      out.push(pill.getBoundingClientRect());
      if (open) out.push(card.getBoundingClientRect());
      if (banner.classList.contains("show")) out.push(banner.getBoundingClientRect());
      return out;
    },
    host
  };
}
