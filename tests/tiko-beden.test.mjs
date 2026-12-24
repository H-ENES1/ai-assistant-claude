// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Tiko'nun bedeni (lib/tiko-body.js): sıçramıyor mu, canlı mı, yere basıyor mu, dikişsiz devralıyor mu.
import { readFileSync } from "node:fs";
import { createBody, thin, IDLE_ACTS, FIELD, TIKO_BALLS, TIKO_R } from "../extension/lib/tiko-body.js";
let fail = 0, n = 0;
const t = (name, cond, info = "") => { n++; console.log(`${cond ? "✓" : "✗"} ${name}${info ? " — " + info : ""}`); if (!cond) fail++; };
const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const PX = 2, HZ = 60; // eklentide 1 birim = 2 px
const POSES = ["stand", "hover", "sit", "sleep", "fly", "clap", "stretch", "phew", "yawn", "wave", "nod", "dizzy", "dance", "party", "pet", "stop", "strain", "drag"];
const xy = (b) => Array.from({ length: 11 }, (_, i) => [b.s[i * 4] * PX, b.s[i * 4 + 1] * PX]);
const fresh = (seed = 5) => { const b = createBody({ rand: seeded(seed) }); b.setTime(50); b.settle(); for (let k = 0; k < 60; k++) b.step(1 / HZ); return b; };

// --- Sıçrama yok: her duruştan her duruşa, rastgele anlarda ---
// Bir karede ışınlanan top, hızından beklenenden uzağa düşer. Gerçek çarpışmalar da bir sapma yapar: havai fişekten düşüp yerden seken top ≈ 5 px.
{
  let worst = 0, where = "", bad = 0, low = -1e9, count = 0; const rnd = seeded(11);
  for (const a of POSES) for (const c of POSES) {
    if (a === "fly") continue; // uçup gitti, görünmüyor: sıradaki duruşa hep yukarıdan inerek başlar (go "drop")
    const b = fresh(1 + count); b.set(a); for (let k = 0, m = 10 + Math.floor(rnd() * 110); k < m; k++) b.step(1 / HZ);
    let p1 = xy(b), p0 = null; b.set(c, rnd() < 0.3, a === c);
    for (let k = 0; k < 90; k++) {
      b.step(1 / HZ); const p = xy(b);
      p.forEach(([x, y], i) => {
        if (!Number.isFinite(x + y)) bad++;
        low = Math.max(low, y);
        if (p0) { const d = Math.hypot(x - 2 * p1[i][0] + p0[i][0], y - 2 * p1[i][1] + p0[i][1]); if (d > worst) { worst = d; where = `${a} → ${c}, ${(k / HZ).toFixed(2)} sn, top ${i}`; } }
      });
      p0 = p1; p1 = p;
    }
    count++;
  }
  t(`${count} duruş geçişinin hiçbirinde top ışınlanmaz`, worst < 6.5 && !bad, `bir karede beklenenden en büyük sapma ${worst.toFixed(1)} px (${where})`);
  t("hiçbir top yerin altına inmez", low <= 15.25 * PX + 0.01, `en alt ${low.toFixed(2)} px`);
}

// --- Canlı: boşta da sürekli kıpırdar ve ara ara kendiliğinden bir şey yapar ---
const life = (b, sec, every) => { let path = 0, still = 0, longest = 0, p0 = xy(b); for (let k = 0; k < sec * HZ; k++) { every?.(k); b.step(1 / HZ); const p = xy(b); let d = 0; p.forEach(([x, y], i) => { d += Math.hypot(x - p0[i][0], y - p0[i][1]); }); path += d; still = d / 11 < 0.004 ? still + 1 : 0; longest = Math.max(longest, still); p0 = p; } return { v: path / 11 / sec, still: longest / HZ }; };
{
  const b = fresh(3), q = life(b, 60, (k) => { if (k % 360 === 0) b.fill(6.5); });
  t("boşta: top başına en az 5 px/sn yol (eskisi 1,8)", q.v > 5, `${q.v.toFixed(1)} px/sn`);
  t("boşta: yarım saniyeden uzun donmaz", q.still < 0.5, `${q.still.toFixed(2)} sn`);
  const calm = fresh(3), c = life(calm, 60, (k) => { if (k % 360 === 0) calm.fill(6.5, 1); });
  t("uzun süre dokunulmayınca sakinleşir", c.v < q.v && c.v > 1.5, `${c.v.toFixed(1)} px/sn`);
}
{
  const b = fresh(9), seen = []; for (let r = 0; r < 150; r++) { const before = new Set(b.acts); b.fill(6.5); for (const a of b.acts) if (!before.has(a)) seen.push([a.n, a.t0]); for (let k = 0; k < 360; k++) b.step(1 / HZ); }
  seen.sort((x, y) => x[1] - y[1]);
  t("boşta bütün küçük hareketleri yapar", IDLE_ACTS.every((a) => seen.some((x) => x[0] === a)), `${seen.length} hareket, 15 dakika`);
  t("aynı hareketi üst üste yapmaz", seen.every((x, i) => !i || x[0] !== seen[i - 1][0]));
  t("yer değiştiren toplar kaybolmaz; sarı top hep aynı", new Set(Array.from(b.s.slice(FIELD.A + 1))).size === 11 && b.s[FIELD.A + 1] === 0);
}
for (const [p, min] of [["hover", 6], ["sit", 4.5], ["stop", 8], ["strain", 4], ["pet", 8]]) { const b = fresh(4); b.set(p); const q = life(b, 12); t(`${p}: canlı`, q.v > min && q.still < 0.5, `${q.v.toFixed(1)} px/sn`); }
{ const b = fresh(4); b.set("sleep"); const q = life(b, 14); t("uykuda yalnızca nefes alır", q.v > 0.3 && q.v < 5, `${q.v.toFixed(1)} px/sn`); }

// --- Karşılık verir ---
{
  const b = fresh(6), a = fresh(6); a.key(); let up = 0; for (let k = 0; k < 12; k++) { a.step(1 / HZ); b.step(1 / HZ); const p = xy(a), q = xy(b); p.forEach(([, y], i) => { up = Math.max(up, q[i][1] - y); }); }
  t("her tuşta bir top zıplar", up > 2, `${up.toFixed(1)} px`);
  const c = fresh(6); c.look(1, 0); for (let k = 0; k < 40; k++) { c.step(1 / HZ); b.step(1 / HZ); }
  t("imlece doğru uzanır, tepesi daha çok", xy(c)[0][0] - xy(b)[0][0] > 4 && xy(c)[9][0] - xy(b)[9][0] < 2.5, `tepe ${(xy(c)[0][0] - xy(b)[0][0]).toFixed(1)} px, ayak ${(xy(c)[9][0] - xy(b)[9][0]).toFixed(1)} px`);
  const w = fresh(8), kinds = new Set(); let prev = -1, same = false;
  for (let k = 0; k < 9; k++) { w.set("wave", false, true); let top = 1e9, wide = 0; for (let i = 0; i < 66; i++) { w.step(1 / HZ); const p = xy(w); top = Math.min(top, p[0][1]); wide = Math.max(wide, p[7][0] - p[4][0]); } const kind = wide > 30 ? 1 : top < -8 ? 0 : 2; kinds.add(kind); same ||= kind === prev; prev = kind; }
  t("tıklamaya üç ayrı karşılığı var, art arda aynısını yapmaz", kinds.size === 3 && !same, [...kinds].join(","));
}
{
  const b = fresh(2); b.set("sit"); const X = []; for (let k = 0; k < 162; k++) { b.step(1 / HZ); X.push(b.s[0]); }
  t("cevabı okurken sarı top satır boyunca soldan sağa gider, sonra başa döner", X[115] - X[25] > 9 && X[161] - X[120] < -8, `${X[25].toFixed(1)} → ${X[115].toFixed(1)} → ${X[161].toFixed(1)}`);
}

// --- Yer değiştirme ---
{
  const b = fresh(2); b.go(300, 40, "jump"); let high = 0, k = 0, over = 0; for (; k < 120; k++) { b.step(1 / HZ); high = Math.max(high, b.s[FIELD.H]); over = Math.max(over, b.s[FIELD.X] - 300); if (Math.abs(b.s[FIELD.X] - 300) < 0.5 && b.s[FIELD.H] === 0) break; }
  t("uzağa zıplayarak gider, taşmadan varır", high > 5 && k < 60 && over < 0.5, `${(k / HZ).toFixed(2)} sn, ${(high * PX).toFixed(0)} px yükseldi`);
  const d = fresh(2); d.set("sit"); d.go(10, 10, "drop"); const y0 = xy(d)[9][1]; for (let i = 0; i < 60; i++) d.step(1 / HZ);
  t("gönderimden sonra yukarıdan iner, yere oturur", y0 < -10 && Math.abs(xy(d)[9][1] - 15.25 * PX) < 2, `${y0.toFixed(0)} → ${xy(d)[9][1].toFixed(0)} px`);
}

// --- Önceden hesap: kayıt bedeni oynatmaz, devralma dikişsiz ---
{
  const b = fresh(5); b.set("hover"); b.fill(5); const s0 = Array.from(b.s), T0 = b.t, R = b.record(3, HZ);
  t("kayıt bedenin kendisini değiştirmez", b.t === T0 && s0.every((x, i) => x === b.s[i]));
  b.seek(R, T0 + 1.3); const R2 = b.record(1, HZ); let d = 0; for (let k = 0; k < 40; k++) for (let i = 0; i < 44; i += 4) d = Math.max(d, Math.hypot(R2.rows[k * FIELD.REC + i] - R.rows[(78 + k) * FIELD.REC + i], R2.rows[k * FIELD.REC + i + 1] - R.rows[(78 + k) * FIELD.REC + i + 1]) * PX);
  t("ortasından devam edince aynı yoldan gider", d < 0.05, `en çok ${d.toFixed(3)} px`);
  // tuşa basıldı: yeni kayıt eskisinin iki satırıyla başlar, oradan ayrılır
  b.seek(R, T0 + 0.8); b.key(); const N2 = b.record(1, HZ, R, 2); let seam = 0; for (let k = 0; k < 3; k++) for (let i = 0; i < 44; i += 4) seam = Math.max(seam, Math.hypot(N2.rows[k * FIELD.REC + i] - R.rows[(46 + k) * FIELD.REC + i], N2.rows[k * FIELD.REC + i + 1] - R.rows[(46 + k) * FIELD.REC + i + 1]) * PX);
  t("yeni hareket eskisinin üstüne dikişsiz oturur", seam < 0.02 && Math.abs(N2.t0 - (T0 + 0.8 - 2 / HZ)) < 1e-6, `${seam.toFixed(3)} px`);
  const t1 = performance.now(); for (let k = 0; k < 20; k++) b.record(7, HZ); const ms = (performance.now() - t1) / 20;
  t("7 saniyelik hareketi hesaplamak 20 ms'yi geçmez", ms < 20, `${ms.toFixed(2)} ms`);
}
{
  const b = fresh(7); b.set("dance"); const R = b.record(4, HZ), L = FIELD.REC; let err = 0, keys = 0;
  for (let i = 0; i < 11; i++) { const get = (k) => [R.rows[k * L + i * 4] * PX, R.rows[k * L + i * 4 + 1] * PX], K = thin(R.n, get, 0.09); keys += K.length; for (let j = 1; j < K.length; j++) { const a = get(K[j - 1]), c = get(K[j]); for (let k = K[j - 1]; k <= K[j]; k++) { const u = (k - K[j - 1]) / (K[j] - K[j - 1]), p = get(k); err = Math.max(err, Math.abs(p[0] - a[0] - (c[0] - a[0]) * u), Math.abs(p[1] - a[1] - (c[1] - a[1]) * u)); } } }
  t("sadeleştirilen yol gerçeğinden 0,2 pikselden az sapar", err < 0.2 && keys < R.n * 11 * 0.75, `${err.toFixed(3)} px, ${R.n * 11} satır → ${keys} kare`);
}

// --- Kurallar ---
const src = readFileSync(new URL("../extension/lib/tiko-body.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
t("beden saf: DOM, saat, ağ yok", !/\b(document|window|chrome|requestAnimationFrame|setTimeout|Date|performance|fetch)\b/.test(src));
t("11 top, yüz yok", TIKO_BALLS.length === 11 && TIKO_R === 1.66 && !/eye|mouth|pupil|göz|ağız/.test(src));

console.log(fail ? `${fail} beden testi başarısız` : `tüm beden testleri geçti (${n})`);
process.exitCode = fail ? 1 : 0;
