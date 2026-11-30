// Ana tanıtım videosunun (anim5.html) hikâyesi için sayılar: eklentinin kendi motoru, ücretsiz plan senaryosu.
// data.mjs bunu içe aktarır ve VDATA[dil].story olarak yazar.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT = path.join(HERE, "../../../extension");
const lib = (f) => import(pathToFileURL(path.join(EXT, "lib", f)).href);
const { estimateTokens } = await lib("tokens.js");
const { classify } = await lib("classify.js");
const { forecastMessage, fitCheck, capacity, peakWindow } = await lib("forecast.js");

// Senaryo (videoda "örnek" diye yazar): ücretsiz plan, Sonnet 5.5, 30 mesajlık uzun bir sohbet (~45 bin token),
// son mesaj 95 dk önce (önbellek soğumuş), 8 sayfalık PDF eki, hafta içi yoğun saat; 5 saatlik limitin %72si dolu.
export const SCN = {
  tier: "claude_free", model: "Sonnet 5.5",
  history: { messages: 30, tokens: { low: 40_000, mid: 45_000, high: 51_000 } },
  attach: { low: 4_600, mid: 6_000, high: 7_900 }, attachName: "deney-verileri.pdf", attachPages: 8,
  idleMin: 95,
  peakNow: Date.UTC(2026, 10, 18, 14, 30), // Çarşamba 17:30 TSİ = 06:30 Pasifik → yoğun
  offNow: Date.UTC(2026, 10, 18, 20, 30),  // Çarşamba 23:30 TSİ → yoğun değil
  usage: { fivePct: 72, weekPct: 46, resetMin: 80 },
};
export function story(text) {
  const cls = classify(text), pt = estimateTokens(text);
  const base = (now, withHist = true) => ({
    promptTokens: pt, model: SCN.model, tier: SCN.tier, cls, memoryOn: true, now,
    attachmentTokens: SCN.attach,
    history: withHist ? { ...SCN.history, lastActivityAt: now - SCN.idleMin * 60000 } : { messages: 0 },
  });
  const usage = (now) => ({ fiveHour: { pct: SCN.usage.fivePct, resetsAt: now + SCN.usage.resetMin * 60000 }, sevenDay: { pct: SCN.usage.weekPct } });
  const fc = forecastMessage(base(SCN.peakNow));
  const fresh = forecastMessage(base(SCN.peakNow, false));
  const off = forecastMessage(base(SCN.offNow));
  const fit = fitCheck(fc, usage(SCN.peakNow));
  const cap = capacity(usage(SCN.peakNow), { model: SCN.model, tier: SCN.tier, memoryOn: true, now: SCN.offNow });
  const pw = peakWindow(new Date(SCN.peakNow));
  return { cls: cls.type, promptTokens: pt.mid, fc, fresh, off, fit, cap, pw };
}
