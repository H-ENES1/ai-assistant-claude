// Videodaki sayılar: eklentinin kendi motoru çalıştırılır, elle sayı yazılmaz.  node site/build/video/nokta/veri.mjs
// Örnek: Pro planı, yeni kurulum (kalibrasyon yok), yoğun saat ve kampanya dışında. 40 mesajlık, 300.000 tokenlık sohbet, 95 dk ara, 9.000 tokenlık PDF.
import fs from "fs";
const E = new URL("../../../../extension/lib/", import.meta.url), [F, C, T, L] = await Promise.all(["forecast.js", "classify.js", "tokens.js", "length.js"].map((f) => import(new URL(f, E))));
const MSG = { tr: "Bu deney verilerini analiz et, hataları bul ve bana kısa bir rapor yaz", en: "Analyse this experiment data, find the errors and write me a short report" };
const now = Date.UTC(2027, 1, 10, 20), MAIN = "Opus 5.6", HIST = 300_000, ATT = 9000, USED = 95, all = {};
for (const l of ["tr", "en"]) {
  const pct = (x) => { const s = (x >= 10 ? Math.round(x) : x >= 0.1 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100).toString(); return l === "tr" ? "%" + s.replace(".", ",") : s + "%"; };
  const cls = C.classify(MSG[l], { attachments: [] }), pt = T.estimateTokens(MSG[l]);
  const run = (model, hist, att) => {
    const replies = hist ? Array(6).fill(900) : [], f = F.forecastMessage({ promptTokens: pt, attachmentTokens: { low: att * 0.8, mid: att, high: att * 1.25 }, model, effort: "medium", tier: "claude_pro", cls, now, memoryOn: true,
      len: L.lengthFeatures(MSG[l], cls, { promptTokens: pt, prev: replies }), history: hist ? { messages: 40, tokens: { low: hist * 0.9, mid: hist, high: hist * 1.1 }, lastActivityAt: now - 95 * 60000, replies } : null }), p = f.pct.session;
    return { mid: p.mid, low: p.low, high: p.high, txt: pct(p.mid), hi: pct(p.high), rng: `${pct(p.low)}–${pct(p.high)}`, bd: f.breakdown, fit: p.low > 100 - USED ? "no" : p.high > 100 - USED ? "maybe" : "ok" };
  };
  all[l] = { msg: MSG[l], model: MAIN, left: 100 - USED, main: run(MAIN, HIST, ATT), fresh: run(MAIN, 0, ATT), models: Object.fromEntries(["Haiku 5.5", "Sonnet 5.6", "Opus 5.6", "Fable 5.2"].map((m) => [m, run(m, 0, 0)])), z: [424, 732.671875], fd: [60, 176.84375, 304, 91.125] };
  console.log(l, cls.type, cls.confidence, "ana", all[l].main.txt, all[l].main.rng, all[l].main.fit, "| yeni", all[l].fresh.txt, all[l].fresh.rng, all[l].fresh.fit, "|", Object.entries(all[l].models).map(([k, v]) => k + " " + v.txt).join(", "));
}
fs.writeFileSync(new URL("veri.js", import.meta.url), "window.VERI=" + JSON.stringify(all, null, 1) + "\n");
