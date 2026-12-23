// Hikâyeli reklamların ortak çizim parçaları (reklam.html yükler): altyazı, renk geçişi, Tiko, tahmin hapı, kapanış kartı.
const Q = new URLSearchParams(location.search), V = Q.get("v") || "pil", TR = (Q.get("lang") || "tr") === "tr", R = RV[TR ? "tr" : "en"][V], W = 1080, H = 1920, L2 = (a, b) => (TR ? a : b);
const cv = document.getElementById("c"), g = cv.getContext("2d", { alpha: false }); cv.width = W; cv.height = H;
const BLUE = "#1d4dff", YEL = "#ffd02f", RED = "#ff4b2b", INK = "#0d0e16", PALE = "#b9d0ff", WHITE = "#ffffff", TAU = Math.PI * 2, LEFT = 9;
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lp = (a, b, k) => a + (b - a) * k, sg = (t, a, b) => cl((t - a) / (b - a));
const io = (x) => ((x = cl(x)), x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2), out = (x) => 1 - Math.pow(1 - cl(x), 4), inn = (x) => cl(x) ** 3, back = (x) => { x = cl(x) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };
const spr = (u, w = 13, d = 6) => (u <= 0 ? 0 : 1 - Math.exp(-d * u) * Math.cos(w * u)); // yaylı 0 → 1
const rnd = (i, s = 0) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const pc = (n) => L2("%" + n, n + "%"), SES = [], ses = (t, k, o = {}) => SES.push({ t, k, ...o });
const circ = (x, y, r, c, a = 1) => { if (r <= 0.2 || a <= 0.01) return; const b = g.globalAlpha; g.globalAlpha = b * a; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.globalAlpha = b; };
const rr = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); g.fill(); };
const at = (x, y, s, rot, f) => { g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(s, typeof s === "number" ? s : 1); f(); g.restore(); };
const fnt = (z, f = "One", w = 550) => { g.font = `${w} ${z}px ${f}, sans-serif`; g.letterSpacing = f === "Unb" ? -z * 0.035 + "px" : "0px"; };
const tx = (s, x, y, c, al = "left") => { g.fillStyle = c; g.textAlign = al; g.textBaseline = "alphabetic"; g.fillText(s, x, y); };
const wrap = (s, w) => { const o = [[]]; let lw = 0; const sp = g.measureText(" ").width; for (const q of s.split(" ")) { const m = g.measureText(q).width; if (lw + m > w && o.at(-1).length) { o.push([]); lw = 0; } o.at(-1).push([q, lw]); lw += m + sp; } return o; };
// Altyazı: sözcükler tek tek zıplayarak gelir
function cap(t, t0, t1, s, o = {}) {
  if (t < t0 || t > t1) return; const { y = 270, z = 92, c = WHITE, f = "Unb", w = 700, x = 80, mw = 930, cen = false, al = 1, st = null } = o, e = t1 < 90 ? io((t - (t1 - 0.2)) / 0.2) : 0; fnt(z, f, w); const L = wrap(s, mw); let n = 0;
  L.forEach((l, i) => { const lw = l.at(-1)[1] + g.measureText(l.at(-1)[0]).width, x0 = cen ? 540 - lw / 2 : x; l.forEach(([q, dx]) => { const k = (t - t0 - n++ * 0.045) / 0.34; if (k <= 0) return; g.save(); g.globalAlpha = cl(k * 3) * (1 - e) * al; g.translate(x0 + dx, y + i * z * 1.16 + (1 - back(k)) * 46 - e * 40); if (st) { g.strokeStyle = st; g.lineWidth = z * 0.34; g.lineJoin = "round"; g.textAlign = "left"; g.strokeText(q, 0, 0); } tx(q, 0, 0, c); g.restore(); }); }); g.letterSpacing = "0px";
}
const wipe = (t, t0, c, x = 540, y = 1000) => { if (t >= t0) circ(x, y, 2150 * io((t - t0) / 0.6) + 1, c); };
const shake = (t, t0, a, d = 6) => (t < t0 ? 0 : Math.exp(-(t - t0) * d) * Math.sin((t - t0) * 72) * a);

// ---------- Ortak parçalar ----------
const TB = [[7, 6.1], [3.5, 9.15], [7, 9.15], [10.5, 9.15], [1.75, 12.2], [5.25, 12.2], [8.75, 12.2], [12.25, 12.2], [3.5, 15.25], [7, 15.25], [10.5, 15.25]];
// Tiko: q birim boyu, m hâl (0 sakin … 2 kırmızı), u: geliş anından beri geçen süre
function tiko(t, cx, cy, q, { body = WHITE, top = YEL, m = 0, u = 9, from = null, head = true, hop = 1 } = {}) {
  TB.forEach(([bx, by], i) => { if (!i && !head) return; const k = m === 2 ? 1.28 : m === 1 ? 0.95 : 1, ph = i * 1.7; let x = (bx - 7) * k * q + Math.sin(t * 1.6 + ph) * q * 0.16, y = (by - 10.4) * k * q + Math.cos(t * 2 + ph) * q * 0.16, r = 1.66 * q * (1 + 0.05 * Math.sin(t * 2.4 + ph) + (m === 2 ? 0.13 * Math.max(0, Math.sin(t * 7.85)) ** 3 : 0));
    if (m === 1) x += Math.sin(t * 74 + i) * q * 0.1; if (!i && !m) y -= Math.max(0, Math.sin(t * 3.6)) ** 2 * q * 1.9 * hop;
    const s = spr(u - i * 0.022, 11, 5.5); if (from) { x = lp(from[0] - cx + (rnd(i, 1) - 0.5) * 900, x, s); y = lp(from[1] - cy + rnd(i, 2) * 300, y, s); } else r *= cl(s, 0, 1.25); circ(cx + x, cy + y, r, i ? body : top); });
}
// Tahmin hapı
function pill(x, y, s, big, small, c = INK) { at(x, y, s, 0, () => { fnt(78, "One", 700); const a = g.measureText("≈ " + big).width; fnt(40, "One", 550); const b = small ? g.measureText(small).width + 46 : 0, w = a + b + 110; rr(-w / 2, -76, w, 152, 76, c); fnt(78, "One", 700); tx("≈ " + big, -w / 2 + 55, 28, WHITE); if (small) { fnt(40, "One", 550); g.globalAlpha = 0.88; tx(small, w / 2 - 55, 14, WHITE, "right"); } }); }
function END(t, t0, tag, hint, { head = true, hop = 1 } = {}) {
  if (t < t0) return; const u = t - t0; wipe(t, t0, BLUE, 540, 1010); if (u < 0.12) return;
  tiko(t, 540, 960, 46, { u: u - 0.12, from: [540, 2200], head, hop });
  cap(t, t0 + 0.3, 99, L2("Token Tahmini", "Token Forecast"), { y: 330, z: 94 }); cap(t, t0 + 0.55, 99, tag, { y: 445, z: 50, f: "One", w: 600 });
  const p = back((u - 0.85) / 0.45), s = L2("Chrome Web Store'da ücretsiz", "Free on the Chrome Web Store"); if (u > 0.85) { fnt(50, "One", 700); const m = g.measureText(s).width + 96; at(80 + m / 2, 1410, p, 0, () => { rr(-m / 2, -57, m, 114, 57, INK); fnt(50, "One", 700); tx(s, 0, 17, WHITE, "center"); }); }
  g.globalAlpha = 0.72 * cl((u - 1.1) / 0.3); fnt(29, "One", 500); tx(L2("Anthropic ile bağlantılı değildir.", "Not affiliated with Anthropic."), 80, 1520, WHITE); tx(L2("Sahneler temsilidir, sayılar örnek tahmindir.", "Staged scenes; numbers are example estimates."), 80, 1560, WHITE); g.globalAlpha = 1;
  if (hint) cap(t, t0 + 1.5, 99, hint, { y: 1650, z: 46, f: "One", w: 700, c: YEL });
}
const endSes = (t0) => { ses(t0, "whoosh"); [62, 66, 69, 74].forEach((m, i) => ses(t0 + 0.25 + i * 0.12, "note", { m })); ses(t0 + 0.95, "pop"); };
// Yazılıyor imleci ve düğme
const caret = (t, x, y, h, c = BLUE) => { if ((t * 2.2) % 1 < 0.6) { g.fillStyle = c; g.fillRect(x, y, 6, h); } };
const tap = (t, t0, x, y) => { const u = t - t0; if (u < -0.35 || u > 0.45) return; circ(x, y, u < 0 ? 46 - 10 * sg(u, -0.35, 0) : 36, INK, u < 0 ? 0.28 : 0.28 * (1 - u / 0.45)); if (u > 0) { g.globalAlpha = 1 - u / 0.45; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 40 + u * 170, 0, TAU); g.stroke(); g.globalAlpha = 1; } };
