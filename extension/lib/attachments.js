// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Ek dosyaların token maliyetini tahmin eder. Dosyalar tamamen yerelde, tarayıcıda
// incelenir; hiçbir yere gönderilmez.
//
// Kaynaklar (Anthropic belgeleri, Ekim 2026):
// - Görsel: token = ⌈genişlik/28⌉ × ⌈yükseklik/28⌉. Standart modellerde uzun kenar 1568 px,
//   en fazla 1568 token; Claude 4.7 ve sonrasında uzun kenar 2576 px, en fazla 4784 token.
//   https://platform.claude.com/docs/en/build-with-claude/vision
// - PDF: sayfa başına tipik olarak 1.500–3.000 metin tokenı + sayfanın görüntü maliyeti.
//   https://platform.claude.com/docs/en/build-with-claude/pdf-support

import { estimateTokens } from "./tokens.js";

const MAX_READ_BYTES = 50 * 1024 * 1024;
const MAX_TEXT_BYTES = 5 * 1024 * 1024;

export const IMAGE_TIERS = {
  standard: { edge: 1568, tokens: 1568 },
  highRes: { edge: 2576, tokens: 4784 }
};

export function imageTokens(w, h, tier) {
  if (!(w > 0 && h > 0)) return 0;
  let s = Math.min(1, tier.edge / Math.max(w, h));
  let W = w * s, H = h * s;
  const count = () => Math.ceil(W / 28) * Math.ceil(H / 28);
  let t = count();
  if (t > tier.tokens) {
    const s2 = Math.sqrt((tier.tokens * 784) / (W * H));
    W *= s2; H *= s2; t = count();
    while (t > tier.tokens) { W *= 0.99; H *= 0.99; t = count(); }
  }
  return t;
}

// PDF sayfası başına aralık.
// Claude.ai: 100 sayfa ve altı → metin + görseller; 101–1000 sayfa → yalnızca metin;
// 1000 sayfa üstü yüklenemez. https://support.claude.com/en/articles/8241126
const PDF_PAGE = { low: 1000, high: 3000 + IMAGE_TIERS.standard.tokens };
const PDF_PAGE_TEXT_ONLY = { low: 400, high: 2500 };
export const PDF_VISUAL_MAX_PAGES = 100;
export const PDF_MAX_PAGES = 1000;

export function pdfTokens(pages) {
  const per = pages > PDF_VISUAL_MAX_PAGES ? PDF_PAGE_TEXT_ONLY : PDF_PAGE;
  return { low: pages * per.low, high: pages * per.high, textOnly: pages > PDF_VISUAL_MAX_PAGES, tooLarge: pages > PDF_MAX_PAGES };
}

const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|xml|html?|css|js|mjs|cjs|ts|tsx|jsx|py|ipynb|java|c|h|cpp|hpp|cs|go|rs|rb|php|sh|bat|ps1|sql|yaml|yml|toml|ini|cfg|log|tex|bib|r|m|swift|kt|lua|pl|srt|vtt|svg|rtf)$/i;
const OFFICE_EXT = /\.(docx|xlsx|pptx|odt|ods|odp|epub)$/i;
// Boyutu okunamayan görsel (ör. iPhone'un HEIC'i: tarayıcı açamaz): dosya boyutu token hakkında bir şey söylemez, görselin
// tavanı bellidir. Tanınmayan ikili dosya (zip, video…): içeriği bağlama metin olarak girmez, yalnızca adı ve kısa bir not girer.
const IMAGE_UNKNOWN = { low: 800, mid: 1500, high: IMAGE_TIERS.highRes.tokens };
const BINARY_FILE = { low: 60, mid: 250, high: 1500 };

export function classify(file) {
  const name = file.name || "";
  const type = file.type || "";
  if (type.startsWith("image/svg")) return "text"; // SVG görsel olarak kabul edilmez, kod olarak okunur
  if (type.startsWith("image/") || /\.(hei[cf]|avif)$/i.test(name)) return "image";
  if (type === "application/pdf" || /\.pdf$/i.test(name)) return "pdf";
  if (OFFICE_EXT.test(name)) return "office";
  if (type.startsWith("text/") || TEXT_EXT.test(name) || type === "application/json") return "text";
  return "other";
}

async function imageSize(file) {
  if (typeof createImageBitmap === "function") {
    const bmp = await createImageBitmap(file);
    const size = { w: bmp.width, h: bmp.height };
    bmp.close?.();
    return size;
  }
  return null;
}

// Firefox'ta içerik betiğine gelen ArrayBuffer sayfanın bölmesine aittir: üstüne kurulan dizide subarray ve TextDecoder
// "Permission denied" verir (sıkıştırılmış PDF, Word, Excel okunamıyordu). O durumda baytlar kendi dizimize kopyalanır.
function ownBytes(buf) {
  const a = new Uint8Array(buf);
  try { a.subarray(0, 0); return a; } catch (_) { const b = new Uint8Array(a.length); b.set(a); return b; }
}

async function inflate(data, format) {
  const ds = new DecompressionStream(format);
  return ownBytes(await new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer());
}

// Bir PDF parçasındaki sayfalar. tree: sayfa ağacının (/Type /Pages) kök /Count değeri; pages: tek tek /Type /Page nesneleri.
function pdfCounts(s) {
  let tree = 0;
  for (const m of s.matchAll(/\/Type\s*\/Pages(?![A-Za-z])/g)) {
    // Aynı sözlüğün sınırları: geriye ve ileriye doğru dengeli << >>
    let a = m.index, depth = 0;
    for (let i = m.index; i > 0 && i > m.index - 400_000; i--) {
      if (s[i] === ">" && s[i - 1] === ">") { depth++; i--; } else if (s[i] === "<" && s[i - 1] === "<") { if (!depth) { a = i + 1; break; } depth--; i--; }
    }
    let z = m.index; depth = 0;
    for (let i = m.index; i < s.length && i < m.index + 400_000; i++) {
      if (s[i] === "<" && s[i + 1] === "<") { depth++; i++; } else if (s[i] === ">" && s[i + 1] === ">") { if (!depth) { z = i; break; } depth--; i++; }
    }
    const c = /\/Count\s+(\d+)/.exec(s.slice(a, z));
    if (c) tree = Math.max(tree, Number(c[1]));
  }
  return { tree, pages: (s.match(/\/Type\s*\/Page(?![A-Za-z])/g) || []).length };
}

// Sayfa sayısı. LaTeX ve yeni Word çıktıları sayfa sözlüklerini sıkıştırılmış nesne akışlarında (/ObjStm) saklar: onlar açılır.
// Önce ağacın /Count değeri (artımlı kaydedilmiş dosyada aynı sayfa iki kez geçebilir), sonra doğrusal PDF'in /N'i, sonra nesne sayımı.
export async function countPdfPages(bytes) {
  const s = new TextDecoder("latin1").decode(bytes);
  let { tree, pages } = pdfCounts(s);
  if (!tree) {
    const t0 = Date.now();
    for (const m of s.matchAll(/\/Type\s*\/ObjStm(?![A-Za-z])/g)) {
      const at = s.indexOf("stream", m.index), end = s.indexOf("endstream", at + 6);
      if (at < 0 || end < 0 || Date.now() - t0 > 1500) break;
      let from = at + 6; if (s[from] === "\r") from++; if (s[from] === "\n") from++;
      const head = s.slice(Math.max(0, s.lastIndexOf("obj", m.index)), at), len = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(head);
      let to = len ? from + Number(len[1]) : end;
      if (to > end || to <= from) to = end;
      if (!len || to === end) { if (s[to - 1] === "\n") to--; if (s[to - 1] === "\r") to--; }
      try {
        const c = pdfCounts(new TextDecoder("latin1").decode(await inflate(bytes.subarray(from, to), "deflate")));
        tree = Math.max(tree, c.tree); pages += c.pages;
      } catch (_) {} // şifreli ya da başka süzgeçle sıkıştırılmış: atla
    }
  }
  const lin = /\/Linearized\s[^>]{0,400}?\/N\s+(\d+)/.exec(s.slice(0, 4096));
  return tree || (lin ? Number(lin[1]) : 0) || pages;
}

// --- Office dosyaları (zip içindeki XML'lerden metni çıkarır) ---
const inflateRaw = (data) => inflate(data, "deflate-raw");

export async function readZipEntries(bytes, wanted) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("zip: no end record");
  const entries = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = [];
  const dec = new TextDecoder();
  for (let n = 0; n < entries; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const compSize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!wanted.test(name)) continue;
    const lNameLen = dv.getUint16(local + 26, true);
    const lExtraLen = dv.getUint16(local + 28, true);
    const start = local + 30 + lNameLen + lExtraLen;
    const raw = bytes.subarray(start, start + compSize);
    const data = method === 0 ? raw : method === 8 ? await inflateRaw(raw) : null;
    if (data) out.push({ name, text: dec.decode(data) });
  }
  return out;
}

const XML_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export function xmlText(xml) {
  const parts = [];
  for (const m of xml.matchAll(/<(?:w:t|a:t|t|v|text:p|text:span)(?:\s[^>]*)?>([^<]*)</g)) {
    if (m[1]) parts.push(m[1]);
  }
  return unescapeXml(parts.join(" "));
}
const unescapeXml = (t) => t.replace(/&(\w+);/g, (_, e) => XML_ENTITIES[e] ?? " ");
const htmlText = (h) => unescapeXml(h.replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " "));
// RTF biçim komutları (\par, \fs24, {\fonttbl …}) modele gitmez
const rtfText = (r) => r.replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|\*)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, "").replace(/\\par[d]?\b ?/g, "\n")
  .replace(/\\u(-?\d+) ?\??/g, (_, c) => String.fromCharCode((Number(c) + 65536) % 65536)).replace(/\\'[0-9a-f]{2}/gi, "ç").replace(/\\[a-z]+-?\d* ?|[{}]/gi, "");

async function officeText(bytes, name = "") {
  if (/\.epub$/i.test(name)) return (await readZipEntries(bytes, /\.x?html?$/i)).map((f) => htmlText(f.text)).join("\n");
  const files = await readZipEntries(
    bytes,
    /^(word\/document\.xml|word\/(header|footer|footnotes)\d*\.xml|ppt\/slides\/slide\d+\.xml|xl\/sharedStrings\.xml|xl\/worksheets\/sheet\d+\.xml|content\.xml)$/
  );
  return files.map((f) => xmlText(f.text)).join("\n");
}

// Dosyanın başı metne benziyor mu? (sıfır bayt ya da çok sayıda denetim karakteri → ikili)
async function looksTextual(file) {
  const b = ownBytes(await file.slice(0, 8192).arrayBuffer());
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) return true; // UTF-16
  let odd = 0;
  for (const c of b) { if (c === 0) return false; if (c < 9 || (c > 13 && c < 32 && c !== 27)) odd++; }
  if (odd > b.length * 0.01) return false;
  const s = new TextDecoder().decode(b.subarray(0, Math.max(0, b.length - 3))); // sondaki harf yarım kalmış olabilir
  return (s.match(/\ufffd/g) || []).length <= s.length * 0.02;
}

async function textOf(file, name) {
  const text = await file.slice(0, MAX_TEXT_BYTES).text();
  return /\.rtf$/i.test(name) ? rtfText(text) : text;
}

// --- Ana fonksiyon ---
// Dönüş: { kind, name, low, mid?, high, detail, confidence }
export async function analyzeFile(file, { fallbackTr = 0 } = {}) {
  const kind = classify(file), name = file.name || "";
  const base = { kind, name, size: file.size };
  try {
    if (kind === "image") {
      const sz = await imageSize(file).catch(() => null);
      if (!sz) return { ...base, ...IMAGE_UNKNOWN, detail: {}, confidence: "low" };
      return {
        ...base,
        low: imageTokens(sz.w, sz.h, IMAGE_TIERS.standard),
        high: imageTokens(sz.w, sz.h, IMAGE_TIERS.highRes),
        detail: sz,
        confidence: "high"
      };
    }
    if (kind === "pdf") {
      const bytes = ownBytes(await file.slice(0, MAX_READ_BYTES).arrayBuffer());
      let pages = await countPdfPages(bytes);
      let confidence = "medium";
      if (!pages) { pages = Math.max(1, Math.min(PDF_MAX_PAGES, Math.round(file.size / 60000))); confidence = "low"; }
      const pt = pdfTokens(pages);
      return { ...base, low: pt.low, high: pt.high, detail: { pages, textOnly: pt.textOnly, tooLarge: pt.tooLarge }, confidence };
    }
    if (kind === "office") {
      const bytes = ownBytes(await file.slice(0, MAX_READ_BYTES).arrayBuffer());
      const text = await officeText(bytes, name);
      const e = estimateTokens(text, { fallbackTr });
      return { ...base, low: e.low, high: Math.ceil(e.high * 1.15), detail: { chars: text.length }, confidence: "medium" };
    }
    if (kind === "text" || await looksTextual(file)) {
      const text = await textOf(file, name);
      const e = estimateTokens(text, { fallbackTr });
      const scale = file.size > MAX_TEXT_BYTES ? file.size / MAX_TEXT_BYTES : 1;
      return { ...base, kind: "text", low: Math.round(e.low * scale), high: Math.round(e.high * scale), detail: { chars: text.length }, confidence: "high" };
    }
    return { ...base, ...BINARY_FILE, detail: { binary: true }, confidence: "low" };
  } catch (e) {
    console.debug("[Token Forecast] ek incelenemedi:", e?.message || e);
  }
  // Açılamayan belge (parolalı, bozuk): sıkıştırılmış dosyanın çoğu metin değildir; boyut yalnızca kaba bir üst sınır verir
  return { ...base, kind: "other", low: Math.max(100, Math.min(2000, Math.round(file.size / 100))), high: Math.max(500, Math.min(50_000, Math.round(file.size / 10))), detail: {}, confidence: "low" };
}

export function analyzePastedText(text, { fallbackTr = 0 } = {}) {
  const e = estimateTokens(text, { fallbackTr });
  return { kind: "pasted", name: text.slice(0, 40), size: text.length, low: e.low, high: e.high, detail: { chars: text.length }, confidence: "high" };
}
