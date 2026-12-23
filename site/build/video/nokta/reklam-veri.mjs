// Reklam hikâyelerindeki sayılar: her hikâyenin kendi mesajı eklentinin motoruna verilir.  node site/build/video/nokta/reklam-veri.mjs
// Örnek: Pro, Opus 5.6, Orta effort, yeni kurulum, yoğun saat ve kampanya dışında; "uzun" = 300.000 tokenlık sohbet, 95 dk ara.
import fs from "fs";
const E = new URL("../../../../extension/lib/", import.meta.url), [F, C, T, L] = await Promise.all(["forecast.js", "classify.js", "tokens.js", "length.js"].map((f) => import(new URL(f, E))));
const M = {
  tr: { pil: "Tezimin sonuç bölümünü toparla", kablo: "HANGİ KABLO??", menu: "Şu raporu özetle", bardak: "Bu tabloyu yorumla", zihin: "Bu kodu düzelt", penalti: "Raporu tamamla", piramit: "Tezimin son bölümünü yaz", terapi: "Peki bu neden oluyor?", kedi: "Şunu da ekle" },
  en: { pil: "Pull my thesis conclusion together", kablo: "WHICH WIRE??", menu: "Summarize this report", bardak: "Explain this table", zihin: "Fix this code", penalti: "Finish the report", piramit: "Write my last chapter", terapi: "But why does that happen?", kedi: "Add this too" }
};
const now = Date.UTC(2027, 1, 10, 20), out = {};
for (const l of ["tr", "en"]) {
  const pct = (x) => { const s = (x >= 10 ? Math.round(x) : x >= 0.1 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100).toString(); return l === "tr" ? "%" + s.replace(".", ",") : s + "%"; };
  out[l] = {};
  for (const [k, msg] of Object.entries(M[l])) {
    const cls = C.classify(msg, { attachments: [] }), pt = T.estimateTokens(msg);
    const run = (hist, att = 0) => { const replies = hist ? Array(6).fill(900) : [], p = F.forecastMessage({ promptTokens: pt, attachmentTokens: { low: att * 0.8, mid: att, high: att * 1.25 }, model: "Opus 5.6", effort: "medium", tier: "claude_pro", cls, now, memoryOn: true,
      len: L.lengthFeatures(msg, cls, { promptTokens: pt, prev: replies }), history: hist ? { messages: 40, tokens: { low: hist * 0.9, mid: hist, high: hist * 1.1 }, lastActivityAt: now - 95 * 60000, replies } : null }).pct.session; return { mid: p.mid, txt: pct(p.mid), hi: pct(p.high) }; };
    out[l][k] = { msg, uzun: run(300_000, k === "menu" ? 9000 : 0), yeni: run(0, k === "menu" ? 9000 : 0) };
    console.log(l, k, cls.type, "uzun", out[l][k].uzun.txt, out[l][k].uzun.hi, "| yeni", out[l][k].yeni.txt, out[l][k].yeni.hi);
  }
}
fs.writeFileSync(new URL("reklam-veri.js", import.meta.url), "window.RV=" + JSON.stringify(out, null, 1) + "\n");
