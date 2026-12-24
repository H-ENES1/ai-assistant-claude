// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Ek dosyalar: sayfa sayısı gerçek PDF'lerden (LaTeX, doğrusal, artımlı), okunamayan görsel ve ikili dosyalar, büyük metin.
import { readFileSync } from "node:fs";
import { analyzeFile, classify, countPdfPages } from "../extension/lib/attachments.js";
import { estimateTokens } from "../extension/lib/tokens.js";
import { summarizeConversation, warmConversation } from "../extension/lib/conversation.js";

let fail = 0;
const t = (name, cond, info = "") => { console.log(`${cond ? "✓" : "✗"} ${name}${info ? " — " + info : ""}`); if (!cond) fail++; };
const fx = (n) => readFileSync(new URL(`fixtures/ekler/${n}`, import.meta.url));
const file = (data, name, type = "") => new File([data], name, { type });
const rnd = (n) => { const b = new Uint8Array(n); let x = 7; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; b[i] = x >>> 16; } return b; };

// ---------- PDF sayfa sayısı ----------
for (const [f, n] of [["latex-10.pdf", 10], ["nesne-akisi-7.pdf", 7], ["dogrusal-5.pdf", 5], ["icindekiler-3.pdf", 3], ["artimli-2.pdf", 2]]) {
  const got = await countPdfPages(new Uint8Array(fx(f)));
  t(`PDF ${f}: ${n} sayfa`, got === n, String(got));
}
const bad = await analyzeFile(file(rnd(300_000), "bozuk.pdf", "application/pdf"));
t("okunamayan PDF boyuttan tahmin edilir, güven düşük", bad.kind === "pdf" && bad.confidence === "low" && bad.high < 40_000, JSON.stringify([bad.low, bad.high]));

// ---------- Görsel ----------
const heic = await analyzeFile(file(rnd(2_400_000), "IMG_0412.HEIC", "image/heic"));
t("boyutu okunamayan fotoğraf (HEIC) görsel aralığında kalır (yüz binlerce token değil)", heic.kind === "image" && heic.low >= 500 && heic.high <= 5000, JSON.stringify([heic.low, heic.high]));
t("SVG metin olarak sayılır", classify({ name: "logo.svg", type: "image/svg+xml" }) === "text");

// ---------- İkili ve tanınmayan dosyalar ----------
for (const [name, type, size] of [["arsiv.zip", "application/zip", 8_000_000], ["ders.mp4", "video/mp4", 40_000_000], ["veri.bin", "", 500_000], ["eski.xls", "application/vnd.ms-excel", 900_000]]) {
  const r = await analyzeFile(file(rnd(Math.min(size, 3_000_000)), name, type));
  t(`ikili dosya (${name}) limiti dolduracak gibi görünmez`, r.high <= 5000 && r.low > 0, JSON.stringify([r.kind, r.low, r.high]));
}
const plain = await analyzeFile(file("sıcaklık = 21,5 derece\nbasınç = 1013 hPa\n".repeat(200), "ölçüm.dat"));
t("uzantısı tanınmayan metin dosyası metin gibi sayılır", plain.kind === "text" && plain.high > 1500 && plain.high < 12_000, JSON.stringify([plain.low, plain.high]));
const broken = await analyzeFile(file(rnd(2_000_000), "parolali.docx"));
t("açılamayan Word dosyası milyonluk tahmin üretmez", broken.high <= 60_000, JSON.stringify([broken.low, broken.high]));
const epub = await analyzeFile(file(fx("kitap.epub"), "kitap.epub", "application/epub+zip"));
t("EPUB metni sayılır (etiketler ve kapak hariç)", epub.kind === "office" && epub.low > 400 && epub.high < 2500, JSON.stringify([epub.low, epub.high]));
const rtf = await analyzeFile(file("{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\f0\\fs24 " + "Merhaba bu bir deneme yaz\\u305?s\\u305?d\\u305?r.\\par ".repeat(100) + "}", "not.rtf", "application/rtf"));
const rtfPlain = estimateTokens("Merhaba bu bir deneme yazısıdır.\n".repeat(100));
t("RTF biçim komutları metin sayılmaz", rtf.high < 1.6 * rtfPlain.high && rtf.high > 0.6 * rtfPlain.high, `${rtf.high} / ${rtfPlain.high}`);

// ---------- Büyük metin: örnekleme ----------
const tr = "Bugün laboratuvarda lazerin ışınını hizaladık ve ölçüm sonuçlarını tabloya geçirdik; sonra grafiği çizip yorumladık.\n", en = "The quick experiment showed that the beam was aligned and the results were written into the table.\n", code = "const x = [1, 2, 3].map((v) => v * 2); // comment\nif (x.length > 2) { return add(x[0], x[1]); }\n";
const parts = Array.from({ length: 1000 }, (_, i) => (i % 5 < 2 ? tr : i % 5 < 4 ? en : code)).join("");
const small = estimateTokens(parts), big = estimateTokens(parts.repeat(12)); // ≈ 1,2 MB
t("büyük metinde örnekleme sonucu %3'ten az saptırır", Math.abs(big.mid / (12 * small.mid) - 1) < 0.03, `${big.mid} / ${12 * small.mid}`);
const five = tr.repeat(Math.round(5e6 / tr.length)); estimateTokens(five.slice(0, 1e6));
const t0 = performance.now(); estimateTokens(five); const ms = performance.now() - t0;
t("5 MB metin sayfayı kilitlemez (< 250 ms)", ms < 250, `${ms.toFixed(0)} ms`);

// ---------- Uzun sohbet ----------
const conv = (n) => ({ chat_messages: Array.from({ length: n }, (_, i) => ({ uuid: "m" + i, sender: i % 2 ? "assistant" : "human", content: [{ type: "text", text: `${i}. ` + (i % 3 ? tr : en).repeat(60) }], created_at: new Date(1.7e12 + i * 6e4).toISOString() })) });
const C = conv(300);
let longest = 0, last = performance.now();
await warmConversation(C, {}, { pause: async () => { longest = Math.max(longest, performance.now() - last); await new Promise((r) => setImmediate(r)); last = performance.now(); } });
const t1 = performance.now(), s1 = summarizeConversation(C), first = performance.now() - t1;
const s0 = summarizeConversation(conv(300).chat_messages.map((m) => ({ ...m, uuid: undefined })).reduce((a, m) => (a.chat_messages.push(m), a), { chat_messages: [] }));
t("sohbet parça parça sayılır (tek seferde < 60 ms)", longest < 60, `${longest.toFixed(0)} ms`);
t("önceden sayılmış sohbetin özeti hızlı (< 60 ms)", first < 60, `${first.toFixed(0)} ms`);
t("parça parça sayınca sonuç aynı", JSON.stringify(s1.tokens) === JSON.stringify(s0.tokens) && JSON.stringify(s1.replies) === JSON.stringify(s0.replies), JSON.stringify(s1.tokens));

console.log(fail ? `\n${fail} test başarısız` : "\nek ve büyük metin testleri geçti");
process.exit(fail ? 1 : 0);
