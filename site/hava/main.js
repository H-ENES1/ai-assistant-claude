// ---- Yardımcılar ----
const $ = (i) => document.getElementById(i), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ss = (x) => { x = cl(x); return x * x * (3 - 2 * x); }, mix = (a, b, f) => a + (b - a) * f;
const RM = matchMedia("(prefers-reduced-motion: reduce)");
let lang = "en"; try { lang = localStorage.getItem("tf-lang") || ""; } catch (_) {} if (!TXT[lang]) lang = /^tr/i.test(navigator.language || "") ? "tr" : "en";
const LOC = () => (lang === "tr" ? "tr-TR" : "en-US"), T = () => TXT[lang], nf = (x, o) => new Intl.NumberFormat(LOC(), o).format(x);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const u = (s, ...a) => s.replace(/\$(\d)/g, (_, d) => a[d - 1] ?? "");
const pct = (x) => { const v = !(x > 0) ? 0 : x < 0.1 ? Math.max(0.01, Math.round(x * 100) / 100) : x < 10 ? Math.round(x * 10) / 10 : Math.round(x); return lang === "tr" ? "%" + nf(v) : nf(v) + "%"; };

// ---- Eklentinin gerçek tahmin motoru ----
const MODELS = ["Haiku 5.5", "Sonnet 5.5", "Opus 5.5", "Fable 5.2"], PLANS = ["claude_free", "claude_pro", "claude_max_5x"];
const QUIET = (() => { const d = new Date(); d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7)); d.setHours(12, 0, 0, 0); return d.getTime(); })(); // hafta sonu: yoğun saat yok
function run(text, model, tier, now = QUIET) {
  const cls = TF.classify(text), dom = TF.detectDomain(text, cls);
  const fc = TF.forecastMessage({ promptTokens: TF.estimateTokens(text), model, effort: "medium", tier, cls, history: { messages: 0 }, memoryOn: true, now });
  return { cls, dom, fc, s: fc.pct.session };
}

// ---- Gökyüzü durumları (renkler: serigrafi baskı paletleri) ----
const S0 = { cover: 0, rain: 0, fog: 0, stars: 0, mount: 0, split: 0, dark: 0 };
const SK = {
  acik: { cTop: "#2f86f6", cLow: "#a6defc", cA: "#ffffff", cB: "#dbeeff", cC: "#a9cff5", cSun: "#ffd93b", cH1: "#0a4e41", cH2: "#178a62", cFog: "#ffffff", cover: .2, sun: [.74, .72, .085] },
  parcali: { cTop: "#4a8fe0", cLow: "#c6e4f5", cA: "#ffffff", cB: "#dce8f3", cC: "#a5bbd4", cSun: "#ffd93b", cH1: "#0a4e41", cH2: "#1b7d60", cFog: "#ffffff", cover: .34, sun: [.52, .7, .08] },
  kapali: { cTop: "#86a5c9", cLow: "#d3e0ea", cA: "#f6f9fc", cB: "#cdd9e6", cC: "#a3b6cb", cSun: "#fff3c4", cH1: "#0f4741", cH2: "#266c5d", cFog: "#ffffff", cover: .62, sun: [.86, .6, .075] },
  yagmur: { cTop: "#7d93b0", cLow: "#c2d0dd", cA: "#e6edf4", cB: "#b3c3d4", cC: "#8a9fb8", cSun: "#f4efd8", cH1: "#143f3d", cH2: "#2b5f59", cFog: "#ffffff", cover: .8, rain: .6, sun: [.9, .55, .07] },
  firtina: { cTop: "#14163a", cLow: "#5a4f8f", cA: "#6f69ad", cB: "#3b3974", cC: "#1e1d48", cSun: "#fff2a8", cH1: "#0c1230", cH2: "#1a2350", cFog: "#ffffff", cover: .93, rain: 1, sun: [.95, .3, .06], dark: 1 },
  uc: { cTop: "#2f86f6", cLow: "#b5e2fb", cA: "#ffffff", cB: "#d8e6f3", cC: "#9db8d6", cSun: "#ffd93b", cH1: "#0a4e41", cH2: "#178a62", cFog: "#ffffff", cover: .3, split: 1, sun: [.165, .56, .07] },
  sis: { cTop: "#9cc0ec", cLow: "#ffdcc2", cA: "#fff6ea", cB: "#ffd9bf", cC: "#dba6a0", cSun: "#ff9448", cH1: "#24386b", cH2: "#3a4f86", cFog: "#fdf3ea", cover: .1, fog: .6, mount: 1, sun: [.76, .56, .075] },
  bulutsuz: { cTop: "#3a8cf8", cLow: "#a9e2ff", cA: "#ffffff", cB: "#ffffff", cC: "#ffffff", cSun: "#ffd93b", cH1: "#0a4e41", cH2: "#178a62", cFog: "#ffffff", cover: 0, sun: [.74, .66, .15] },
  gunbatimi: { cTop: "#2f2277", cLow: "#ff7a4d", cA: "#ffb27f", cB: "#dd5f79", cC: "#7c357c", cSun: "#ffe08a", cH1: "#1c1440", cH2: "#3a2160", cFog: "#ffffff", cover: .42, sun: [.62, .2, .13], dark: 1, hole: [.45, .74, .8, .42] },
  gece: { cTop: "#070b26", cLow: "#22347c", cA: "#34458c", cB: "#22316f", cC: "#161f55", cSun: "#fff3cf", cH1: "#050818", cH2: "#0d1436", cFog: "#ffffff", cover: .13, stars: 1, sun: [.2, .34, .055], dark: 1, hole: [.72, .5, .4, .7] },
  safak: { cTop: "#5f9af2", cLow: "#ffd9ae", cA: "#fff7ec", cB: "#ffe0c4", cC: "#f3b596", cSun: "#ffb13b", cH1: "#0a4e41", cH2: "#178a62", cFog: "#ffffff", cover: .22, sun: [.7, .3, .14] }
};
const COL = ["cTop", "cLow", "cA", "cB", "cC", "cSun", "cH1", "cH2", "cFog"], NUM = ["cover", "rain", "fog", "stars", "mount", "split", "dark"];
for (const k in SK) { const s = (SK[k] = { ...S0, hole: [0, 0, 0, 0], cov3: [.1, .3, .8], ...SK[k] }); for (const c of COL) s[c] = [1, 3, 5].map((i) => parseInt(s[c].substr(i, 2), 16) / 255); }
const lerp = (a, b, f) => { const o = {}; for (const c of [...COL, "sun", "hole", "cov3"]) o[c] = a[c].map((x, i) => mix(x, b[c][i], f)); for (const n of NUM) o[n] = mix(a[n], b[n], f); return o; };
const copy = (s) => lerp(s, s, 0);

// ---- Deneme: mesaj + doluluk → hava ----
const DM = { L: 0, used: 38, r: null }, DS = ["acik", "parcali", "kapali", "yagmur", "firtina"];
function skyLevel(used, s) { // 0 açık … 4 fırtına. Fırtına yalnızca kötü durum kalan limiti aşınca.
  if (s && used + s.high > 100) return 4; const a = used + (s ? s.mid : 0);
  return a < 50 ? a / 50 * .4 : a < 75 ? .5 + (a - 50) / 25 * .9 : a < 90 ? 1.6 + (a - 75) / 15 * .9 : 2.6 + (a - 90) / 10 * .5;
}
const nameOf = (used, s) => (s && used + s.high > 100 ? 4 : used + (s ? s.mid : 0) < 50 ? 0 : used + (s ? s.mid : 0) < 75 ? 1 : used + (s ? s.mid : 0) < 90 ? 2 : 3);
function demoSky() { const L = DM.L, i = Math.min(3, Math.floor(L)), s = lerp(SK[DS[i]], SK[DS[i + 1]], L - i), x = DM.used / 100; s.sun = [mix(.5, .93, x), mix(.52, .86, Math.sin(Math.PI * cl(x * .9 + .08))) - .1 * x, .085]; return s; }
function demo() {
  const txt = $("msg").value.trim(), used = (DM.used = +$("used").value), t = T(); $("used").style.setProperty("--v", used + "%"); $("ul").textContent = u(t.lu, pct(used));
  DM.r = txt ? run(txt, $("mdl").value, $("plan").value) : null; const s = DM.r?.s; DM.L = skyLevel(used, s);
  $("rs").textContent = t.st[nameOf(used, s)]; $("rn").textContent = s ? "≈ " + pct(s.mid) : pct(used);
  $("rp").textContent = !s ? t.empty : used + s.high > 100 ? u(t.over, pct(100 - used), pct(s.high)) : u(t.after, pct(used + s.mid), pct(s.low), pct(s.high));
  hours(); stir(); wake();
}
// Saat saat: aynı mesaj, hafta içi bir günün her saatinde
function hours() {
  const box = $("hrs"), t = T(), d = new Date(), tier = $("plan").value, txt = $("msg").value.trim() || t.exm[2]; while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  const v = []; for (let h = 0; h < 24; h++) { d.setHours(h, 30, 0, 0); v.push({ h, pk: TF.isPeak(new Date(d)), y: run(txt, $("mdl").value, tier, d.getTime()).s.mid }); }
  const max = Math.max(...v.map((x) => x.y)), nowH = new Date().getHours(), pk = v.filter((x) => x.pk), np = v.filter((x) => !x.pk), f = (a) => a[Math.floor((a.length - 1) / 2)]?.h;
  const lp = f(pk), run0 = []; for (const x of np) { const l = run0.at(-1); if (l && l.at(-1).h === x.h - 1) l.push(x); else run0.push([x]); } const ln = f(run0.sort((a, b) => b.length - a.length)[0] || []);
  box.innerHTML = v.map((x) => `<div class="hr${x.pk ? " pk" : ""}${x.h === nowH ? " now" : ""}" data-now="${esc(t.now)}" title="${String(x.h).padStart(2, "0")}:00 ≈ ${esc(pct(x.y))}"><i style="height:${(78 * x.y / max).toFixed(1)}%"></i>${x.h === lp || x.h === ln ? `<b style="bottom:${(78 * x.y / max).toFixed(1)}%">≈ ${esc(pct(x.y))}</b>` : ""}<span>${x.h % 3 ? "" : String(x.h).padStart(2, "0")}</span></div>`).join("");
  box.setAttribute("aria-label", u(t.hal, pct(pk[0]?.y || 0), pct(np[0]?.y || 0)));
}
// Üç gökyüzü: aynı mesaj, üç model
let SEG = 0;
function models() {
  const t = T(), txt = t.mm[SEG], ms = MODELS.slice(0, 3), r = ms.map((m) => run(txt, m, "claude_free")), hard = r[2];
  const a = TF.advise({ cls: hard.cls, dom: hard.dom, fc: hard.fc, currentModel: "Opus 5.5", effort: "medium", effortAssumed: false, historyTokens: 0, cacheWarm: false, attachmentTokens: 0, emptyPrompt: false }), sug = a?.suggested || a?.current;
  const max = r[2].s.mid; SK.uc.cov3 = r.map((x) => .06 + .72 * Math.pow(x.s.mid / Math.max(max, 6), .7));
  $("m3").innerHTML = ms.map((m, i) => `<div class="${m === sug ? "on" : ""}"><span class="tag">${esc(t.tag)}</span><h3>${esc(m)}</h3><div class="v">≈ ${esc(pct(r[i].s.mid))}</div></div>`).join("");
  $("segq").textContent = txt; $$("button", $("seg")).forEach((b, i) => b.setAttribute("aria-pressed", String(i === SEG))); stir(); wake();
}
// Sis: ölçüm sayısı → sis yoğunluğu
let fogAuto = true;
function fog(n) { const e = SIM.reduce((a, b) => (Math.abs(b.n - n) < Math.abs(a.n - n) ? b : a)).factor, t = T(), x = nf(e, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  $("fr").value = n; $("fr").style.setProperty("--v", n + "%"); $("fn").textContent = x + (lang === "tr" ? " kat" : " times"); $("fl").textContent = u(t.fl, String(n), x); SK.sis.fog = .02 + .98 * cl((e - 1.079) / (1.677 - 1.079)) ** .8; stir(); wake(); }

// ---- Metin ----
const lines = (e, s) => { e.innerHTML = s.split("|").map((x) => `<span>${esc(x)}</span>`).join(" "); };
function text(first) {
  const t = T(), old = first ? null : Object.values(TXT).flatMap((x) => x.exm).indexOf($("msg").value); document.documentElement.lang = lang; document.title = t.brand; $("lang").value = lang;
  $$("[data-i]").forEach((e) => { e.innerHTML = t[e.dataset.i]; }); $$("[data-l]").forEach((e) => lines(e, t[e.dataset.l])); $$("[data-img]").forEach((e) => { e.src = `img/${lang}/${e.dataset.img}.webp`; if (e.dataset.alt) e.alt = t[e.dataset.alt]; });
  const m = $("mdl").value || "Sonnet 5.5", p = $("plan").value || "claude_free"; $("mdl").innerHTML = MODELS.map((x) => `<option>${x}</option>`).join(""); $("mdl").value = m; $("plan").innerHTML = PLANS.map((x, i) => `<option value="${x}">${esc(t.plans[i])}</option>`).join(""); $("plan").value = p;
  $("ex").innerHTML = t.ex.map((x, i) => `<button type="button" data-x="${i}">${esc(x)}</button>`).join(""); $("seg").innerHTML = t.seg.map((x, i) => `<button type="button" data-g="${i}">${esc(x)}</button>`).join("");
  $("faq").innerHTML = t.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("");
  if (first || old >= 0) $("msg").value = t.exm[first ? 2 : old % t.exm.length]; demo(); models(); fog(+$("fr").value); tkText();
}

// ---- WebGL ----
const cv = $("sky"), gl = cv.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" }); let U = {}, W = 0, H = 0, budget = 1.25e6, ok = false;
// Zemin yüksekliği: girişte denetimlerin altına kadar yükselir (beyaz yazı toprağın üstünde kalsın), sonra alçalır
let hillN = .1; const HILL = () => hillN, hillBase = () => (innerWidth < 700 ? .085 : .1);
function hillT() { const b = hillBase(), k = 1 - ss(scrollY / (innerHeight * .7)); if (k <= 0) return b; const r = document.querySelector(".box").getBoundingClientRect(); return Math.max(b, mix(b, (innerHeight - (r.top + scrollY + r.height * .55)) / innerHeight, k)); }
function initGL() {
  if (!gl) return; const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  try { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, "#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}")); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, SKY)); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const n of ["R", "T", "W", ...COL, "cover", "rain", "fog", "stars", "mount", "split", "cov3", "sun", "hillH", "wide", "hole"]) U[n] = gl.getUniformLocation(p, n); ok = true; } catch (e) { console.warn(String(e)); }
}
function size() { W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight; const k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(budget / (W * H))); cv.width = Math.max(2, Math.round(W * k)); cv.height = Math.max(2, Math.round(H * k)); if (ok) gl.viewport(0, 0, cv.width, cv.height); }
const css = (c) => `rgb(${c.map((x) => Math.round(x * 255)).join()})`;
function draw(s, t, w) {
  if (!ok) { document.body.style.background = `linear-gradient(${css(s.cTop)}, ${css(s.cLow)}) fixed`; return; }
  gl.uniform2f(U.R, cv.width, cv.height); gl.uniform1f(U.T, t); gl.uniform1f(U.W, w); for (const c of COL) gl.uniform3fv(U[c], s[c]);
  for (const n of ["cover", "rain", "fog", "stars", "mount", "split"]) gl.uniform1f(U[n], s[n] < .003 ? 0 : s[n]); gl.uniform3fv(U.cov3, s.cov3); gl.uniform3fv(U.sun, s.sun); gl.uniform4fv(U.hole, s.hole); gl.uniform1f(U.hillH, HILL()); gl.uniform1f(U.wide, W < 700 ? 1.25 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// ---- Döngü: kaydırma konumu iki durum arasında karıştırır, değerler hedefe yumuşakça gider ----
const secs = $$("main > section"); let tops = [], cur = null, last = 0, tm = 3, wind = 1.7, raf = 0, calm = 0, slow = 0, lastY = -1, flash = 0;
const NIGHT_M = () => ({ ...SK.gece, sun: [.8, .85, .05], hole: [.5, .36, 1, .5] }); // telefonda ay yazının üstüne gelmesin
const stateOf = (k) => (k === "demo" ? demoSky() : k === "gece" && innerWidth < 860 ? NIGHT_M() : SK[k]);
function measure() { tops = secs.map((s) => s.offsetTop); size(); wake(); }
function target() {
  const v = scrollY + innerHeight * .5; let i = 0; while (i < tops.length - 1 && tops[i + 1] <= v - .4 * innerHeight) i++; // i: çıkılan bölüm
  const B = tops[i + 1], f = B == null ? 0 : ss((v - (B - .5 * innerHeight)) / (.9 * innerHeight)); return { i, f, s: f ? lerp(stateOf(secs[i].dataset.s), stateOf(secs[i + 1].dataset.s), f) : copy(stateOf(secs[i].dataset.s)) };
}
function frame(now) {
  raf = 0; const raw = Math.min(.1, (now - (last || now)) / 1000), dt = raw || .016; last = now; const y = scrollY, tg = target(), rm = RM.matches;
  if (!cur || rm) cur = tg.s; else { const k = 1 - Math.exp(-dt * (Math.abs(y - lastY) > 2 ? 9 : 4)); cur = lerp(cur, tg.s, k); }
  if (!rm) { tm += dt; wind += dt * (.02 + .03 * cur.rain) + (lastY < 0 ? 0 : (y - lastY) * .00035); }
  const moved = Math.abs(y - lastY) > .5, hd = document.querySelector("header"); if (y < 60 || y < lastY - 3) hd.classList.remove("up"); else if (y > lastY + 3) hd.classList.add("up"); lastY = y;
  const ht = hillT(); hillN = rm ? ht : mix(hillN, ht, 1 - Math.exp(-dt * 10));
  let s = cur; if (flash > 0) { flash -= dt; s = copy(cur); for (const c of ["cA", "cB", "cLow"]) s[c] = s[c].map((x) => Math.min(1, x + .16)); }
  if (moved) busy = now + 900; const go = now < busy || rm || flash > 0 || now - lastDraw > 38; // durunca ~25 kare/sn yeter
  if (go) { draw(s, tm, wind); lastDraw = now; } ink(tg); tiko(dt, moved); storm(dt);
  // Yavaş ekran kartı: çözünürlük bütçesini düşür
  if (raw > .03 && raw < .1) { if (++slow > 14 && budget > 2.4e5) { budget *= .6; slow = 0; size(); } } else slow = Math.max(0, slow - .5);
  if (!rm || moved) wake();
}
let busy = 2500, lastDraw = 0; const stir = () => { busy = performance.now() + 2200; };
function wake() { if (!raf && !document.hidden) raf = requestAnimationFrame(frame); }
document.addEventListener("visibilitychange", () => { last = 0; wake(); });

// Yazı rengi: giriş bölümü havaya, üst menü altındaki bölüme göre
let inkK = "";
function ink(tg) {
  const d = DM.L > 3.3 ? 1 : 0, top = secs[cl(tops.filter((x) => x <= scrollY + 34).length - 1, 0, 99)], hd = tg.f > .5 && tg.i < secs.length - 1 && tops[tg.i + 1] - scrollY < innerHeight * .25 ? secs[tg.i + 1] : top;
  const dark = hd.id === "bas" ? d : SK[hd.dataset.s]?.dark ? 1 : 0, foot = $("son").getBoundingClientRect().bottom < 40; const k = d + "|" + dark + foot; if (k === inkK) return; inkK = k;
  $("bas").style.setProperty("--fg", d ? "#fff" : "var(--navy)"); $("bas").style.setProperty("--ofg", d ? "#14163a" : "#fff"); const h = document.querySelector("header"); h.style.setProperty("--hfg", dark || foot ? "#fff" : "var(--navy)"); h.style.setProperty("--hof", dark || foot ? "var(--navy)" : "#fff");
}

// Şimşek: düz sarı, kısa. Saniyede en çok bir kez; hareket azaltmada sabit durur
let bt = 1.2;
function bolt() { const x0 = innerWidth * (.35 + .5 * Math.random()), y0 = innerHeight * .06, y1 = innerHeight * (.86 - .1 * Math.random()), n = 8, L = [], R = []; let x = x0; for (let i = 0; i <= n; i++) { const w = (1 - i / n) * 15 + 1.5; if (i) x += (i % 2 ? -1 : 1) * innerHeight * (.05 + .05 * Math.random()) + (i % 2 ? 0 : -innerHeight * .025); const y = mix(y0, y1, i / n) + (i % 2 ? 12 : 0); L.push([x - w, y]); R.unshift([x + w, y + 9]); } $("bolt").firstElementChild.setAttribute("points", [...L, ...R].map((p) => p.map((q) => q.toFixed(1)).join()).join(" ")); }
function storm(dt) {
  const on = cur.rain > .85 && cur.dark > .8, b = $("bolt"); if (!on) { b.style.opacity = 0; bt = .5; return; } if (RM.matches) { if (!b.dataset.s) { bolt(); b.dataset.s = 1; } b.style.opacity = 1; return; }
  bt -= dt; if (bt < 0) { bolt(); b.style.opacity = 1; flash = .1; bt = 3.4 + Math.random() * 3.6; setTimeout(() => { b.style.opacity = 0; }, 230); }
}

// ---- Tiko: ufukta yürür, havaya göre giyinir ----
const PAL = { K: "#3b2415", O: "#f28c28", H: "#ffc98b", W: "#ffffff", P: "#ff8f70", Y: "#ffd84a", G: "#6fcf8a", R: "#e0533a", N: "#06184a", B: "#4b6bd6" };
const TIKO = ["......YY......", "......KK......", "..KKKKKKKKKK..", ".KOOOOOOOOOOK.", ".KOHHOOOOOOOK.", ".KOOOOOOOOOOK.", ".KOOOOOOOOOOK.", ".KPOKOOOOKOPK.", ".KOOOKKKKOOOK.", ".KOOOOOOOOOOK.", "..KKKKKKKKKK..", ".KOKOOOOOOKOK.", ".KOKOGGYROKOK.", ".KOKOOOOOOKOK.", ".KKKKKKKKKKKK."];
const px = (rows, x0 = 0, y0 = 0) => rows.map((r, y) => [...r].map((c, x) => (PAL[c] ? `<rect x="${x0 + x}" y="${y0 + y}" width="1.03" height="1.03" fill="${PAL[c]}"/>` : "")).join("")).join("");
const ACC = {
  gun: px(["NNNNNNNNNN", "NNNN..NNNN", ".NN....NN."], 2, 5),
  sem: px([".........KK.........", "......RRRWWRRR......", "...RRRRWWWWWWRRRR...", ".RRRRRWWWWWWWWRRRRR.", "RRRRRRWWWWWWWWRRRRRR", "R..RR..WW..WW..RR..R"], -3, -9) + `<rect x="13.2" y="-3.2" width="1" height="17" fill="${PAL.K}"/>`,
  fener: `<circle cx="16.5" cy="12.5" r="6.5" fill="#fff3a0" opacity=".5"/>` + px(["KKK", "KYK", "KYK", "KKK"], 15, 11) + `<rect x="13" y="11.6" width="2.4" height="1" fill="${PAL.K}"/>`,
  uyku: px(["KK..KK", ".KKKK."].map(() => ""), 0, 0) + `<g fill="${PAL.K}"><rect x="3" y="6" width="3" height="1"/><rect x="8" y="6" width="3" height="1"/></g>` + px(["......BB", "...BBBB.", "..BBBBBB", ".BBBBBBBB", "WWWWWWWWWW"], 2, -2) + `<g class="zz" fill="#fff"><path d="M15 -1h4v1l-2.6 2.6H19v1h-4v-1L17.6 0H15z"/></g>`
};
const tk = $("tk"); let tx = innerWidth < 700 ? .9 : .54, ty = null, face = 1, tkS = 5, still = 0, tkA = "", say = 0, li = 0;
tk.innerHTML = `<svg viewBox="0 0 14 17"><g class="bd">${px(TIKO)}<g class="eye">${[[3, 5], [4, 5], [3, 6], [4, 6], [9, 5], [10, 5], [9, 6], [10, 6]].map(([x, y]) => `<rect x="${x}" y="${y}" width="1.03" height="1.03" fill="${PAL.K}"/>`).join("")}</g>${Object.entries(ACC).map(([k, v]) => `<g data-a="${k}">${v}</g>`).join("")}</g><g class="la">${px(["....KO..OK....", "...KKK..KKK..."], 0, 15)}</g><g class="lb">${px(["...KO....OK...", "..KKK....KKK.."], 0, 15)}</g></svg><span class="bub" role="status"></span>`;
const hill = (x, k) => .5 * Math.sin(x * 1.7 + k * 2.1) + .3 * Math.sin(x * 3.1 + k * 5) + .2 * Math.sin(x * .8 + k);
function tiko(dt, moved) {
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight), sm = innerWidth < 700, sp = cl((scrollY - innerHeight * .25) / Math.max(1, max - innerHeight * .25)), goal = scrollY < innerHeight * .25 ? (sm ? .9 : .54) : mix(sm ? .12 : .06, sm ? .84 : .93, sp), d = goal - tx; tkS = innerWidth < 700 ? 3.4 : Math.min(5.4, innerHeight / 165);
  const walk = Math.abs(d) > .0015 && !RM.matches; if (RM.matches) tx = goal; else tx += Math.sign(d) * Math.min(Math.abs(d), dt * (.05 + Math.abs(d) * 1.6)); if (walk) face = Math.sign(d); still = walk ? .25 : still - dt;
  const A = [cur.rain > .3 ? "sem" : "", cur.stars > .6 ? "uyku" : "", cur.fog > .2 && cur.mount > .5 ? "fener" : "", cur.cover < .27 && cur.stars < .2 && cur.dark < .3 && cur.fog < .1 && cur.mount < .4 ? "gun" : ""].filter(Boolean).join(" "); if (A !== tkA) { tkA = A; tk.dataset.a = A; }
  tk.classList.toggle("walk", still > 0 && walk); const w = 14 * tkS, h = 17 * tkS, X = tx * innerWidth; let g = (HILL() + .021 * hill((X / H) * 1.1, 0)) * H - (H - innerHeight);
  // Kâğıt kutunun ve saat sütunlarının üstüne çıkar
  for (const q of [document.querySelector(".box"), ...(cur.sun === undefined ? [] : $$(".hr i"))]) { const r = q.getBoundingClientRect(); if (r.width && X > r.left - 3 && X < r.right + 3 && r.top > 40 && r.top < innerHeight - 40) g = Math.max(g, innerHeight - r.top - 1); }
  ty = ty == null || RM.matches ? g : mix(ty, g, 1 - Math.exp(-dt * 14)); g = ty;
  tk.style.width = w + "px"; tk.style.height = h + "px"; tk.style.transform = `translate(${(X - w / 2).toFixed(1)}px, ${(-g + 3).toFixed(1)}px)`; tk.firstElementChild.style.transform = face < 0 ? "scaleX(-1)" : ""; tk.classList.toggle("l", X < 130); tk.classList.toggle("r", X > innerWidth - 130);
  if (say > 0 && (say -= dt) <= 0) tk.classList.remove("say");
}
function tkText() { tk.classList.remove("say"); say = 0; }
tk.addEventListener("click", () => { const L = T().tk[tkA.split(" ")[0]] || T().tk[""]; tk.querySelector(".bub").textContent = L[li++ % L.length]; tk.classList.add("say"); say = 3.2; wake(); });

// ---- Olaylar ----
$("msg").addEventListener("input", demo); $("used").addEventListener("input", demo); $("mdl").addEventListener("change", demo); $("plan").addEventListener("change", demo);
$("ex").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { $("msg").value = T().exm[+b.dataset.x]; demo(); } });
$("seg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { SEG = +b.dataset.g; models(); } });
$("fr").addEventListener("input", () => { fogAuto = false; fog(+$("fr").value); });
$("lang").addEventListener("change", () => { lang = $("lang").value; try { localStorage.setItem("tf-lang", lang); } catch (_) {} text(); requestAnimationFrame(measure); });
// Sis bölümü sabit dururken kaydırma da ölçüm ekler (kaydırıcıya dokunulana kadar)
addEventListener("scroll", () => { if (fogAuto) { const s = $("sis"), r = s.getBoundingClientRect(), k = cl(-r.top / Math.max(1, r.height - innerHeight)), n = Math.round(100 * ss(k)); if (n !== +$("fr").value) fog(n); } wake(); }, { passive: true });
addEventListener("resize", measure); addEventListener("load", measure); new ResizeObserver(() => { const n = secs.map((s) => s.offsetTop); if (n.join() !== tops.join()) { tops = n; wake(); } }).observe(document.querySelector("main"));
document.fonts?.ready.then(measure);
initGL(); text(true); measure();
