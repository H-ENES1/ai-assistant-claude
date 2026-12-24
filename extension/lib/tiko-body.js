// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Tiko'nun bedeni: birbirine yaylarla tutunan 11 top. Saf hesap: DOM yok, saat yok (zaman dışarıdan gelir), rastlantı dışarıdan verilir.
//
// Neden ayrı dosya: aynı beden iki yerde yaşar.
//  - Eklentide lib/tiko.js hareketi birkaç saniye ÖNCEDEN hesaplatır (record) ve tarayıcının birleştiricisine verir. claude.ai'nin ana iş
//    parçacığı meşgulken (yazarken, cevap akarken) Tiko bu yüzden takılmaz.
//  - Sitede (site/build/index.src.html, LAY.tik) kare kare yürütülür (step).
//
// Nasıl çalışır: her duruş toplar için bir hedef dizilişi ve bir ritim verir; toplar oraya ışınlanmaz, yaylarıyla gider. Yer vardır,
// yerçekimi vardır, toplar birbirini iter. Yeni bir şey olunca (tuş, tık, duruş) hesap topların o anki yerinden VE hızından sürer:
// hareketin hiçbir yerinde sıçrama olmaz (tests/tiko-beden.test.mjs bütün duruş çiftlerini dener).
//
// Birim: 14 × 17'lik ızgara (eklentide 1 birim = 2 px). x sağa, y aşağı; en alttaki topların merkezi G'de durur.

export const TIKO_R = 1.66;
// Sıra: sarı top, sonra üstten alta gövde
export const TIKO_BALLS = [[7, 6.1], [3.5, 9.15], [7, 9.15], [10.5, 9.15], [1.75, 12.2], [5.25, 12.2], [8.75, 12.2], [12.25, 12.2], [3.5, 15.25], [7, 15.25], [10.5, 15.25]];

const N = 11, G = 15.25, TALL = 9.15;
const GRAV = 300;                      // birim/sn²
const NEAR = 3.04;                     // iki merkez bundan fazla yaklaşırsa toplar birbirini iter (çap 3,32: biraz ezilebilirler)
const BASE_W = 12.5;                   // gövdenin yerini taşıyan yay (kritik sönümlü): 0,35 sn'de varır
const TAU = Math.PI * 2, { sin, cos, exp, abs, min, max, PI, sqrt, sign } = Math;

const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
const sm = (u) => ((u = cl(u, 0, 1)), u * u * (3 - 2 * u));
const bump = (u) => (u <= 0 || u >= 1 ? 0 : sin(PI * u));
const hold = (t, a, b, c, d) => sm((t - a) / (b - a)) * (1 - sm((t - c) / (d - c))); // a→b açılır, c→d kapanır
const hash = (i) => ((i * 7919) % 97) / 97;

// ---- Dizilişler (sarı top hep ilk) ----
const ring = (r, cy) => [[7, cy], ...Array.from({ length: 10 }, (_, i) => [7 + r * sin((i / 10) * TAU), cy - r * cos((i / 10) * TAU)])];
const FORMS = {
  sit: [[0.4, 9.1], [1.15, 12.2], [5.05, 12.2], [8.95, 12.2], [12.85, 12.2], [-1.75, 15.25], [1.75, 15.25], [5.25, 15.25], [8.75, 15.25], [12.25, 15.25], [15.75, 15.25]],
  sleep: [[17.9, 15.25], [1.75, 12.3], [5.25, 12.3], [8.75, 12.3], [12.25, 12.3], [-3.4, 15.25], [0, 15.25], [3.5, 15.25], [7, 15.25], [10.5, 15.25], [14, 15.25]],
  comet: [[7, 0.6], [5.4, 3.4], [8.6, 3.4], [7, 5.9], [5.5, 8.5], [8.5, 8.5], [7, 10.8], [5.9, 13.1], [8.2, 13.1], [7, 15.2], [7, 15.25]],
  heart: [[7, 7.9], [3.6, 4.6], [10.4, 4.6], [0.2, 7.9], [3.6, 7.9], [10.4, 7.9], [13.8, 7.9], [3.6, 11.2], [7, 11.2], [10.4, 11.2], [7, 14.5]],
  column: [[7, 0], [5.3, 3], [8.7, 3], [5.3, 6.05], [8.7, 6.05], [5.3, 9.1], [8.7, 9.1], [5.3, 12.2], [8.7, 12.2], [5.3, 15.25], [8.7, 15.25]],
  ring: ring(5.5, 9.4),
  wall: TIKO_BALLS.map(([x, y]) => [7 + (x - 7) * 1.34, G + (y - G) * 1.26])
};
// Soldan sağa sıra: dalga ve tuş vuruşu bu sırayla gezer
const ORDER = TIKO_BALLS.map(([x, y], i) => [x + y * 0.05, i]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);

// Sarı topun yolu: gövdenin yanından yere yuvarlanır (uçlar arası düzgün geçiş)
const ROLL = [[0, -9.15], [3.1, -8.1], [5.6, -5.4], [7.6, -2.7], [9.3, 0]];
const along = (u) => { u = cl(u, 0, 1) * (ROLL.length - 1); const k = min(ROLL.length - 2, u | 0), a = ROLL[k], b = ROLL[k + 1], q = u - k; return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]; };
const flight = (H) => 2 * sqrt((2 * H) / GRAV);                    // H yüksekliğe atılan topun havada kaldığı süre
const arc = (t, H) => { const T = flight(H); return t <= 0 || t >= T ? 0 : 4 * H * (t / T) * (1 - t / T); };

// ---- Duruşlar ----
// f(B, t, v): t duruşun başından beri geçen süre, v duruşun çeşidi (0–2). B gövdenin isteğidir:
//   sx, sy ölçek · lean eğilme (tepede birim) · rot dönme · dx yana kayma · lift yerden yükseklik · grip 0 → toplar serbest · k yay sertliği · a saydamlık
// each(o, t, i, x, h, v): tek topa özel kayma. jumps: [an, yükseklik] listesi (önceden çöker, sonra gerçekten zıplar)
const POSES = {
  stand: { life: 1 },
  rest: { life: 0 },   // kıpırtısız durur; yalnızca istenen hareketi yapar (sitenin üst satırındaki küçük Tiko)
  // Yazarken: imlecin üstünde süzülür; tuş vuruşları toplardan geçer (key)
  hover: { life: 0.75, f: (B, t, v, ph) => { B.lift = 1.9 + 1 * sin(ph); B.sx -= 0.02 * sin(ph); B.sy += 0.05 * sin(ph + 0.9); } },
  // Cevabın üstünde: sarı top okur gibi satır boyunca yuvarlanır, sona gelince başa zıplar; altından geçtiği toplar çöker
  sit: {
    form: "sit", land: 1, life: 0.7,
    each: (o, t, i, x) => {
      const T = 2.7, u = (t % T) / T, go = sm(u / 0.72), back = (u - 0.76) / 0.24, gx = back > 0 ? 13.6 - 13.2 * sm(back) : 0.4 + 13.2 * go;
      if (i === 0) { o.x = gx - 7; o.y = -6.15 - 4.4 * bump(back); return; }
      if (back <= 0) { const d = (x - gx) / 2.1; o.y += (o.y < -1 ? 1.05 : 0) * exp(-d * d); o.x += 0.3 * d * exp(-d * d); }
      else if (back > 0.8) o.y += 0.5 * (x < 4 ? bump((back - 0.8) / 0.2) : 0);
    }
  },
  // Uyku: yığılır, ağır ağır nefes alır; sarı top yanında, nefesle ileri geri yuvarlanır
  sleep: {
    form: "sleep", land: 1, life: 0,
    f: (B, t) => { const q = sin((t / 4.8) * TAU - 1.2); B.sy = 1 + 0.13 * q; B.sx = 1 + 0.03 * q; B.k = 0.35 + 0.65 * sm(t / 1.4); },
    each: (o, t, i) => { if (i === 0) o.x += 0.9 * sin((t / 4.8) * TAU - 1.7); }
  },
  // Gönder: çöker, güç toplar, kuyruklu yıldız olup gider
  fly: {
    life: 0,
    f: (B, t) => { const c = hold(t, 0, 0.12, 0.15, 0.22), q = max(0, t - 0.17); B.form = t < 0.16 ? null : "comet"; B.sy = 1 - 0.5 * c; B.sx = 1 + 0.4 * c; B.lift = 0.5 * 560 * q * q; B.a = 1 - sm((t - 0.6) / 0.22); B.k = 1.3; },
    each: (o, t, i) => { const q = max(0, t - 0.17); o.y += i * q * 1.6; }
  },
  // Cevap bitti: sevinir (zıplayıp açılır), gerinir ya da "oh be" diye yayılır
  clap: { life: 0.4, jumps: [[0.16, 3.4], [0.62, 4.6], [1.1, 3]], f: (B, t) => { for (const a of [0.2, 0.66, 1.14]) { const q = bump((t - a) / 0.34); B.sx += 0.3 * q; B.sy += 0.16 * q; } } },
  stretch: { life: 0.3, f: (B, t) => { const q = hold(t, 0, 0.4, 1, 1.3); B.form = t < 1.12 ? "column" : null; B.sy += 0.1 * q; B.lean += 1.5 * sin((t - 0.3) * 6) * q; } },
  phew: { life: 0.2, f: (B, t) => { const a = hold(t, 0, 0.4, 0.45, 0.6), b = hold(t, 0.48, 0.68, 1.15, 1.6); B.sy += 0.28 * a - 0.42 * b; B.sx += 0.34 * b - 0.1 * a; } },
  yawn: { life: 0.2, f: (B, t) => { const q = hold(t, 0.05, 0.5, 0.8, 1); B.form = t < 0.9 ? "column" : null; B.sy += 0.12 * q; B.lean += 1.1 * sin(t * 26) * hold(t, 0.55, 0.65, 0.8, 0.95); B.k = 0.8; } },
  // Tıklandı: üç ayrı karşılık (sarı topu havaya atar · dağılıp toplanır · takla atar)
  wave: {
    life: 0.5,
    jumps: (v) => (v === 1 ? [[0.12, 2.6]] : v === 2 ? [[0.16, 8]] : []),
    f: (B, t, v) => {
      if (v === 0) { B.sy -= 0.3 * hold(t, 0, 0.1, 0.12, 0.22) + 0.24 * bump((t - 0.14 - flight(11)) / 0.26); B.sx += 0.14 * hold(t, 0, 0.1, 0.12, 0.22); }
      else if (v === 1) { const q = bump((t - 0.12) / 0.46); B.sx += 0.75 * q; B.sy += 0.45 * q; }
      else { const T = flight(8); B.rot = TAU * sm((t - 0.16) / T); }
    },
    each: (o, t, i, x, h, v) => { if (i === 0 && v === 0) o.y -= arc(t - 0.12, 11); }
  },
  // Öneriyi onaylar: iki kez öne eğilir, sonra hafifçe zıplar
  nod: { life: 0.5, jumps: [[1.02, 2.6]], f: (B, t) => { const q = bump((t - 0.06) / 0.36) + bump((t - 0.5) / 0.36); B.sy -= 0.24 * q; B.sx += 0.12 * q; B.lean += 0.9 * q; } },
  // Baş dönmesi: halka olup döner, yavaşlar, sendeler
  dizzy: { life: 0, f: (B, t) => { const u = cl(t / 1.7, 0, 1), q = hold(t, 1.6, 1.75, 2.2, 2.4); B.form = u < 1 ? "ring" : null; B.rot = TAU * 2 * (1 - (1 - u) * (1 - u)); B.lean += (1 - u) * 1.2 * sin(t * 9) + 3 * q * sin((t - 1.7) * 9.5); } },
  // Dans: sağa sola sekerek tempo tutar, sonunda döner
  dance: { life: 0, jumps: [[0.14, 2.2], [0.5, 2.2], [0.86, 2.2], [1.28, 7]], f: (B, t) => { const k = t < 1.2 ? ((t / 0.36) | 0) % 2 ? 1 : -1 : 0; B.lean += 2.6 * k; B.sy -= 0.06 * abs(k); B.rot = TAU * sm((t - 1.28) / flight(7)); } },
  // Limit yenilendi: havai fişek gibi dağılır, sekerek geri toplanır
  party: {
    life: 0.3, jumps: [[1.55, 5]],
    f: (B, t) => { B.sy -= 0.4 * hold(t, 0, 0.12, 0.13, 0.2); B.sx += 0.2 * hold(t, 0, 0.12, 0.13, 0.2); B.grip = 1 - hold(t, 0.14, 0.15, 0.95, 1.25); },
    kick: { at: 0.14, f: (i) => [(hash(i * 3 + 1) - 0.5) * 54, -(64 + 52 * hash(i * 5 + 2))] }
  },
  // Sevilme: kalp olur, çift vuruşla atar
  pet: { form: "heart", life: 0, f: (B, t) => { const u = (t % 0.62) / 0.62, q = bump(u / 0.26) + 0.6 * bump((u - 0.26) / 0.26); B.sx += 0.13 * q; B.sy += 0.13 * q; B.lift = 0.6 + 0.8 * sin(t * 5); } },
  // Sığmayacak: açılıp yolu keser, nabız gibi atar, ara ara "yok" diye iki yana sallanır
  stop: { form: "wall", life: 0, f: (B, t) => { const u = (t % 1.15) / 1.15, q = bump(u / 0.2) + 0.65 * bump((u - 0.22) / 0.2), n = t % 3.4; B.sx += 0.1 * q; B.sy += 0.1 * q; B.lean += 2.4 * sin((n - 0.5) * 17) * hold(n, 0.5, 0.6, 1.1, 1.35); } },
  // Ağır mesaj: altında ezilir, titrer; ara ara kaldırmayı dener, olmaz
  strain: {
    life: 0,
    f: (B, t) => { const n = (t + 1.4) % 3, q = hold(n, 0.2, 0.9, 1.15, 1.25); B.sy = 0.78 + 0.24 * q - 0.14 * bump((n - 1.22) / 0.3); B.sx = 1.13 - 0.1 * q; B.shake = 0.5 + 2.3 * q; },
    each: (o, t, i) => { if (i === 0) o.y -= 0.2 * sin(t * 3.1); }
  },
  // Elde taşınırken: sarkar, gerisi arkadan gelir (sürükleme hızı eğer)
  drag: { life: 0.2, hang: 1, f: (B, t) => { B.sy += 0.12 * sm(t / 0.2); B.sx -= 0.05; } }
};

// ---- Boşta kendiliğinden yaptıkları ---- (d süre, s yön −1/1)
const ACTS = {
  hop: { d: 0.9, jumps: [[0.17, 4.8]] },
  skip: { d: 1.25, jumps: [[0.15, 2.4], [0.55, 4.6]] },
  // Alttan üste dalga: toplar sırayla kalkar
  ripple: { d: 1, each: (o, t, i, x, h, s) => { o.y -= 2.3 * bump((t - (0.5 + (s * (x - 7)) / 14) * 0.42) / 0.36); } },
  // Sarı top bir yandan yere yuvarlanır, bekler, sıçrayıp tepeye döner
  roll: {
    d: 1.9,
    f: (B, t, s) => { B.lean -= s * 1.3 * hold(t, 0.1, 0.5, 1.05, 1.3); B.sy -= 0.2 * bump((t - 1.62) / 0.26); },
    each: (o, t, i, x, h, s) => {
      if (i) return;
      if (t < 1.12) { const [a, b] = along(sm((t - 0.08) / 0.62)); o.x = s * a; o.y = b; }
      else { const u = cl((t - 1.12) / 0.5, 0, 1); o.x = s * 9.3 * (1 - u); o.y = -TALL * u - 4 * 7.5 * u * (1 - u); }
    }
  },
  // Sarı topu havaya atıp tutar, bir daha
  toss: {
    d: 1.55,
    f: (B, t) => { B.sy -= 0.24 * hold(t, 0, 0.12, 0.14, 0.24) + 0.2 * bump((t - 0.15 - flight(10)) / 0.22) + 0.14 * bump((t - 0.82 - flight(5)) / 0.2); },
    each: (o, t, i) => { if (!i) o.y -= arc(t - 0.14, 10) + arc(t - 0.82, 5); }
  },
  // Parmak ucunda yükselip bir o yana bir bu yana bakar
  peek: { d: 2.3, f: (B, t, s) => { B.sy += 0.09 * hold(t, 0, 0.3, 1.8, 2.2); B.lean += s * (3.3 * hold(t, 0.05, 0.4, 0.85, 1.15) - 3.3 * hold(t, 1, 1.35, 1.8, 2.15)); } },
  // Uzanır, sarı topu en yukarı kaldırır
  reach: { d: 1.6, f: (B, t) => { const q = hold(t, 0, 0.45, 0.95, 1.15); B.sy += 0.26 * q; B.sx -= 0.14 * q; }, each: (o, t, i) => { if (!i) o.y -= 2.6 * hold(t, 0.1, 0.5, 0.95, 1.15); } },
  // Kule olur, sallanır, dağılıp toplanır
  tower: { d: 2, f: (B, t, s) => { const q = hold(t, 0.1, 0.5, 1.2, 1.35); if (t > 0.08 && t < 1.3) B.form = "column"; B.lean += s * 2.2 * sin((t - 0.4) * 5.2) * q; B.sy -= 0.2 * bump((t - 1.42) / 0.3); } },
  // Tekerlek olur, bir yana yuvarlanır, geri gelir (yanındaki boşluk kadar)
  wheel: { d: 2.5, f: (B, t, s) => { const q = s * min(11, B.room) * (sm((t - 0.3) / 0.7) - sm((t - 1.25) / 0.75)); if (t > 0.05 && t < 2.1) B.form = "ring"; B.dx = q; B.rot = q / 5.5; } },
  shiver: { d: 0.8, f: (B, t) => { B.lean += 9 * sin(t * 40) * hold(t, 0, 0.06, 0.22, 0.6); B.sx += 0.08 * bump(t / 0.8); } },
  // Dikkat kesilir: imleç birden yaklaşınca
  perk: { d: 0.7, jumps: [[0.05, 1.6]], f: (B, t) => { B.sy += 0.12 * hold(t, 0, 0.12, 0.35, 0.7); } }
};
export const IDLE_ACTS = ["toss", "peek", "roll", "hop", "skip", "ripple", "swap", "reach", "tower", "wheel", "shiver"];
const PLAN = ["toss", "peek", "roll", "hop", "skip", ...IDLE_ACTS]; // belirgin olanlar iki kat sık

// Kayıt düzeni: 11 topun x, y, vx, vy'si; sonra gövde
const B0 = N * 4, H = B0, VH = B0 + 1, AIR = B0 + 2, X = B0 + 3, Y = B0 + 4, VX = B0 + 5, VY = B0 + 6, PX = B0 + 7, PY = B0 + 8, PH = B0 + 9, A = B0 + 10, SLOT = B0 + 11, REC = SLOT + N;
export const FIELD = { H, X, Y, A, REC };

// Kaydın verilen andaki satırı (iki satır arasında doğrusal; yuva ve havada olma en yakın satırdan)
function at_(R, time, out, o) {
  const u = cl((time - R.t0) * R.hz, 0, R.n - 1), k = min(R.n - 2, u | 0), q = u - k, a = k * REC, b = a + REC, D = R.rows, near = q < 0.5 ? a : b;
  for (let j = 0; j < SLOT; j++) out[o + j] = D[a + j] + (D[b + j] - D[a + j]) * q;
  out[o + AIR] = D[near + AIR]; for (let j = SLOT; j < REC; j++) out[o + j] = D[near + j];
}

export function createBody({ rand = Math.random } = {}) {
  const s = new Float64Array(REC);
  let t = 0, pose = "stand", worried = false, at = 0, v = 0, acts = [], tx = 0, ty = 0, cx = 0, cy = 0, heat = 0, heatT = 0, keyN = 0, lastAct = "", leap = null;
  const W = { sx: 1, sy: 1, lean: 0, rot: 0, dx: 0, lift: 0, grip: 1, k: 1, a: 1, shake: 0, form: null, room: 11 }, o = { x: 0, y: 0 }, T = new Float64Array(N * 2);
  for (let i = 0; i < N; i++) { s[i * 4] = TIKO_BALLS[i][0]; s[i * 4 + 1] = TIKO_BALLS[i][1]; s[SLOT + i] = i; }
  s[A] = 1;

  // Zıplama: anından önce çöker (güç toplar), anında yerden kopar. Olay, aradan geçen adımda yakalanır; işaret tutulmaz.
  function jumps(list, q, dt) {
    for (const [a, h] of list) {
      const u = (q - a) / 0.16 + 1;
      if (u > 0 && u < 1) { const c = min(1, 0.35 + h / 7) * sin((u * PI) / 2) ** 2; W.sy -= 0.3 * c; W.sx += 0.15 * c; }
      if (q - dt < a && q >= a) { s[VH] = sqrt(2 * GRAV * h); s[AIR] = 1; }
    }
  }

  // dt saniye ilerlet (en çok 1/60; daha uzunu parçalanır)
  function step(dt) {
    while (dt > 1 / 90) { one(1 / 120); dt -= 1 / 120; }
    if (dt > 1e-6) one(dt);
  }
  function one(dt) {
    t += dt;
    const P = POSES[pose] || POSES.stand, q = t - at;
    // 1) Gövdenin yeri: gecikmeli, taşmadan
    let gx = tx, gy = ty, w = BASE_W;
    const lu = leap ? (t - leap.t0) / leap.T : 9;
    if (lu < 1.3) { const e = sm(lu); gx = leap.x + (tx - leap.x) * e; gy = leap.y + (ty - leap.y) * e; w = 26; } // sıçrayış: havada kaldığı sürece yol alır
    const ax = w * w * (gx - s[X]) - 2 * w * s[VX], ay = w * w * (gy - s[Y]) - 2 * w * s[VY];
    s[VX] += ax * dt; s[VY] += ay * dt; s[X] += s[VX] * dt; s[Y] += s[VY] * dt;
    // 2) Ne istediği
    W.sx = 1; W.sy = 1; W.lean = 0; W.rot = 0; W.dx = 0; W.lift = 0; W.grip = 1; W.k = 1; W.a = 1; W.shake = 0; W.form = P.form || null;
    const e = heat * exp(-(t - heatT) / 1.1);
    s[PH] += dt * (4.2 + 5 * e);
    const life = P.life || 0, bt = worried ? 1.75 : 3.3, br = (worried ? 0.075 : 0.13) * life;
    W.lean += life * (1.2 * sin((t / 5.7) * TAU) + 0.7 * sin((t / 3.1) * TAU + 1)); // ağırlığını bir o yana bir bu yana verir
    if (worried && life) { W.sy -= 0.1; W.sx += 0.05; }
    if (lu < 1) { if (leap.h) jumps([[leap.t0, leap.h]], t, dt); if (lu < 0) W.lean -= leap.dir * 1.6 * sm(1 + lu * leap.T / 0.13); } // önce geriye yaslanıp çöker
    if (P.jumps) jumps(typeof P.jumps === "function" ? P.jumps(v) : P.jumps, q, dt);
    if (P.f) P.f(W, q, v, s[PH]);
    for (const c of acts) {
      const u = t - c.t0;
      if (u < 0 || u > c.d) continue;
      if (c.n === "swap") { for (let k = 0; k < 3; k++) if (u - dt < k * 0.17 && u >= k * 0.17) swap(c.pairs[k]); continue; }
      const C = ACTS[c.n];
      if (C.jumps) jumps(C.jumps, u, dt);
      if (C.f) C.f(W, u, c.s);
    }
    if (P.kick && q - dt < P.kick.at && q >= P.kick.at) for (let i = 0; i < N; i++) { const [a, b] = P.kick.f(i); s[i * 4 + 2] = a; s[i * 4 + 3] = b; }
    // 3) Havada: gerçek yerçekimi
    if (s[AIR]) { s[VH] -= GRAV * dt; s[H] += s[VH] * dt; if (s[H] <= 0 && s[VH] < 0) { s[H] = 0; s[VH] = 0; s[AIR] = 0; } }
    const fly = min(0.3, abs(s[VH]) * 0.0042); W.sy += fly; W.sx -= fly * 0.5;
    // 4) İmleç: ona doğru uzanır (yumuşayarak)
    s[PX] += (cx - s[PX]) * min(1, dt * 9); s[PY] += (cy - s[PY]) * min(1, dt * 9);
    if (P.land && s[H] > 2.5) W.form = null; // düşerken toplu durur, yere değince yayılır
    const drag = cl(s[VX] * 0.0024, -3.6, 3.6), F = (W.form && FORMS[W.form]) || TIKO_BALLS, cr = cos(W.rot), sr = sin(W.rot);
    s[A] = W.a;
    for (let i = 0; i < N; i++) {
      const c = s[SLOT + i], h0 = (G - TIKO_BALLS[c][1]) / TALL;
      let x = F[c][0] - 7, y = F[c][1] - G;
      if (W.rot) { const yy = y + 5.85; const x1 = x * cr - yy * sr; y = x * sr + yy * cr - 5.85; x = x1; }
      o.x = x; o.y = y;
      if (P.each) P.each(o, q, c, F[c][0], h0, v);
      for (const m of acts) { const C = ACTS[m.n], u = t - m.t0; if (C && C.each && u >= 0 && u <= m.d) C.each(o, u, c, F[c][0], h0, m.s); }
      const hh = max(0, -o.y / TALL), up = hh ** 1.2;
      const b = br * sin((t / bt) * TAU - hh * 0.9);
      x = o.x * (W.sx - b * 0.45) + W.dx + W.lean * up + s[PX] * (0.5 + 2.7 * up) - drag * (P.hang ? 1.3 - hh : up);
      y = o.y * (W.sy + b) + s[PY] * (0.15 + 1.1 * up) * (s[PY] > 0 ? 0.5 : 1) - W.lift - s[H];
      if (life) { x += life * 0.24 * sin(t * 1.9 + i * 1.7); y += life * 0.24 * sin(t * 2.3 + i * 2.9); if (c === 0) y -= life * 0.55 * abs(sin(t * 2.6)); } // her top kendi ritminde gezinir, sarı top hafifçe seker
      if (W.shake) { x += W.shake * sin(t * 47 + i * 2.1); y += W.shake * 0.5 * sin(t * 41 + i * 3.7); } // yay titremeyi yutar: istek büyük, sonuç ≈ yarım piksel
      T[i * 2] = 7 + x; T[i * 2 + 1] = G + y;
      // 5) Yay: tepedekiler daha geç kalır, sarı top en oynağı
      const j = i * 4, gold = c === 0, wx = (gold ? 14 : 20 - 5 * h0) * (0.95 + 0.1 * hash(i)) * W.k, wy = (gold ? 17 : 21 - 2 * h0) * (0.95 + 0.1 * hash(i + 20)) * W.k, z = gold ? 0.42 : 0.52;
      s[j + 2] += W.grip * (wx * wx * (T[i * 2] - s[j]) - 2 * z * wx * s[j + 2]) * dt;
      s[j + 3] += (W.grip * (wy * wy * (T[i * 2 + 1] - s[j + 1]) - 2 * z * wy * (s[j + 3] + 0.45 * s[VH])) + (1 - W.grip) * GRAV * 0.9) * dt;
      s[j] += s[j + 2] * dt; s[j + 1] += s[j + 3] * dt;
    }
    // 6) Toplar birbirini iter
    for (let i = 0; i < N; i++) for (let k = i + 1; k < N; k++) {
      const a = i * 4, b = k * 4, dx = s[b] - s[a], dy = s[b + 1] - s[a + 1], d2 = dx * dx + dy * dy;
      if (d2 >= NEAR * NEAR || d2 < 1e-6) continue;
      const d = sqrt(d2), p = ((NEAR - d) / d) * 0.16, r = p * 9;
      s[a] -= dx * p; s[a + 1] -= dy * p; s[b] += dx * p; s[b + 1] += dy * p;
      s[a + 2] -= dx * r; s[a + 3] -= dy * r; s[b + 2] += dx * r; s[b + 3] += dy * r;
    }
    // 7) Yer: seker
    for (let j = 0; j < B0; j += 4) if (s[j + 1] > G) { s[j + 1] = G; if (s[j + 3] > 0) s[j + 3] *= s[j + 3] > 14 ? -0.42 : 0; s[j + 2] *= 0.9; }
  }
  // İki komşu top yer değiştirir (biri zıplayıp üstünden geçer)
  function swap([a, b]) {
    let i = -1, k = -1;
    for (let j = 0; j < N; j++) { if (s[SLOT + j] === a) i = j; if (s[SLOT + j] === b) k = j; }
    if (i < 0 || k < 0) return;
    s[SLOT + i] = b; s[SLOT + k] = a; s[i * 4 + 3] -= 74; s[k * 4 + 3] += 10;
  }

  const api = {
    s, step,
    get t() { return t; }, get pose() { return pose; }, get acts() { return acts; }, get target() { return [tx, ty]; },
    get x() { return s[X]; }, get y() { return s[Y]; }, get vx() { return s[VX]; }, get vy() { return s[VY]; },
    setTime(x) { t = x; },
    set room(x) { W.room = max(0, x); }, // iki yanında kaç birim boş yer var
    // Duruş (ve endişe hâli). Aynı duruşta yeniden çağrılırsa baştan başlamaz; again ile başlar (üst üste tıklama)
    set(p, w = false, again = false) {
      worried = !!w;
      if (p === pose && !again) return;
      pose = POSES[p] ? p : "stand"; at = t; acts = [];
      if (p === "wave") v = (v + 1 + (rand() < 0.5 ? 1 : 0)) % 3; // art arda aynı karşılığı vermez
    },
    // Yeri: how = "walk" (kayar) · "jump" (yay çizerek zıplar) · "snap" (oradadır) · "drop" (yukarıdan düşer) · "stick" (sayfa kayınca kenara yapışık kalır, toplar geride kalıp yetişir)
    go(x, y, how = "walk") {
      const dx = x - tx, dy = y - ty, d = Math.hypot(x - s[X], y - s[Y]);
      if (how === "stick") for (let i = 0; i < N; i++) { const h = max(0, G - s[i * 4 + 1]) / TALL; s[i * 4] -= cl(dx * 0.1, -2.5, 2.5) * h; s[i * 4 + 1] -= cl(dy * 0.12, -2.2, 2.2) * h; }
      tx = x; ty = y;
      if (how === "walk") return;
      if (how === "jump") {
        // Uzaklığa göre yükselir. Zaten havadaysa ya da yoldaysa yeniden çökmez, yolunu düzeltir
        const busy = s[AIR] || (leap && t < leap.t0 + leap.T), h = busy ? 0 : cl(3 + d / 26, 3, 13);
        leap = { x: s[X], y: s[Y], t0: t + (busy ? 0 : 0.13), T: busy ? 0.4 : flight(h), h, dir: sign(x - s[X]) };
        return;
      }
      leap = null;
      s[X] = x; s[Y] = y; s[VX] = 0; s[VY] = 0;
      if (how === "drop") { api.settle(true); s[H] = 24; s[VH] = 0; s[AIR] = 1; for (let j = 1; j < B0; j += 4) { s[j] -= 24; } }
    },
    // Elde taşınıyor: yeri ve hızı (px, px/sn) dışarıdan gelir
    carry(x, y, vx, vy) { leap = null; s[X] = tx = x; s[Y] = ty = y; s[VX] = cl(vx, -2600, 2600); s[VY] = cl(vy, -2600, 2600); },
    // İmlecin çekimi: −1…1 (0,0 = yok)
    look(x, y) { cx = x; cy = y; },
    // Bir tuş: sıradaki top zıplar; hızlı yazdıkça coşar
    key() {
      keyN++; heat = min(1, heat * exp(-(t - heatT) / 1.1) + 0.14); heatT = t;
      const c = ORDER[(keyN * 3) % N], j = s.indexOf(c, SLOT) - SLOT;
      if (j >= 0) s[j * 4 + 3] -= 62 + 26 * heat;
      if (keyN % 7 === 0) { const g = s.indexOf(0, SLOT) - SLOT; s[g * 4 + 3] -= 58; }
    },
    // Katı bir şey (sitede fare) topların arasına girdi: r yakınındakiler kenara itilir
    push(x, y, r, dt) { for (let j = 0; j < B0; j += 4) { const dx = s[j] - x, dy = s[j + 1] - y, d = Math.hypot(dx, dy) || 1; if (d < r) { s[j + 2] += (dx / d) * (r - d) * 900 * dt; s[j + 3] += (dy / d) * (r - d) * 900 * dt; } } },
    // Dürtme: verilen noktadan (birim) uzağa saçılır
    poke(x, y, f = 1) { for (let j = 0; j < B0; j += 4) { const dx = s[j] - x, dy = s[j + 1] - y, d = Math.hypot(dx, dy) || 1, w = max(0, 1 - d / 9) * f; s[j + 2] += (dx / d) * w * 90; s[j + 3] += (dy / d) * w * 90; } },
    act(n, delay = 0, side = rand() < 0.5 ? -1 : 1) {
      const c = { n, t0: t + delay, d: n === "swap" ? 0.9 : ACTS[n].d, s: side };
      if (n === "swap") { const P = [[4, 5], [5, 6], [6, 7], [1, 2], [2, 3], [8, 9], [9, 10], [1, 4], [3, 7], [5, 9]]; c.pairs = [0, 1, 2].map(() => P[min(P.length - 1, (rand() * P.length) | 0)]); } // art arda üç çift: karışır
      acts.push(c); return c;
    },
    // Boşta: önündeki "sec" saniyeyi küçük hareketlerle doldur (aynı hareket üst üste gelmez). calm büyüdükçe seyrekleşir
    fill(sec, calm = 0) {
      acts = acts.filter((c) => c.t0 + c.d > t);
      let q = acts.reduce((m, c) => max(m, c.t0 + c.d), t) + 0.7 + rand() * 1.6 * (1 + calm);
      while (q < t + sec - 0.5) {
        const L = (worried ? ["peek", "shiver", "ripple"] : PLAN).filter((n) => n !== lastAct), n = L[min(L.length - 1, (rand() * L.length) | 0)];
        const c = api.act(n, q - t); lastAct = n; q = c.t0 + c.d + 0.6 + rand() * 1.8 + calm * (2 + 5 * rand());
      }
    },
    // Toplar hedeflerine oturmuş gibi (ilk görünüş, ışınlanma)
    settle(ball = false) { s[H] = 0; s[VH] = 0; s[AIR] = 0; const P = POSES[pose] || POSES.stand, F = (!ball && FORMS[P.form]) || TIKO_BALLS; for (let i = 0; i < N; i++) { const c = s[SLOT + i]; s[i * 4] = F[c][0]; s[i * 4 + 1] = F[c][1]; s[i * 4 + 2] = 0; s[i * 4 + 3] = 0; } },
    // Önündeki sec saniyeyi hesapla: her 1/hz saniyede bir kayıt (satır = REC sayı). Bedenin kendisi yerinden oynamaz.
    // lead: başa, süren kaydın (old) son "lead" satırı eklenir; yeni hareket eskisinin üstüne dikişsiz oturur
    record(sec, hz = 60, old = null, lead = 0) {
      const n = Math.round(sec * hz) + 1 + lead, out = new Float32Array(n * REC), keep = Float64Array.from(s), t0 = t;
      for (let k = 0; k < lead; k++) { if (old) at_(old, t0 - (lead - k) / hz, out, k * REC); else out.set(s, k * REC); }
      out.set(s, lead * REC);
      for (let k = lead + 1; k < n; k++) { step(1 / hz); out.set(s, k * REC); }
      s.set(keep); t = t0;
      return { n, hz, t0: t0 - lead / hz, rows: out };
    },
    // Kayıttaki bir ana dön
    seek(R, time) { at_(R, time, s, 0); t = time; }
  };
  return api;
}

// Bir kaydın tek sütun çiftini en az kareyle anlat: ardışık kareler arası doğru, gerçek yoldan en çok eps kadar sapar (kayan kapı).
// get(k) → [x, y]; döner: seçilen satırların sırası
export function thin(n, get, eps) {
  const out = [0]; let a = get(0), i0 = 0, lox = -1e9, hix = 1e9, loy = -1e9, hiy = 1e9;
  for (let k = 1; k < n; k++) {
    const p = get(k), d = k - i0;
    const sx = (p[0] - a[0]) / d, sy = (p[1] - a[1]) / d;
    if (sx < lox || sx > hix || sy < loy || sy > hiy) {
      // önceki satır son geçerli nokta: oradan yeniden başla
      i0 = k - 1; out.push(i0); a = get(i0);
      lox = p[0] - a[0] - eps; hix = p[0] - a[0] + eps; loy = p[1] - a[1] - eps; hiy = p[1] - a[1] + eps;
    } else { lox = max(lox, (p[0] - a[0] - eps) / d); hix = min(hix, (p[0] - a[0] + eps) / d); loy = max(loy, (p[1] - a[1] - eps) / d); hiy = min(hiy, (p[1] - a[1] + eps) / d); }
  }
  if (out[out.length - 1] !== n - 1) out.push(n - 1);
  return out;
}
