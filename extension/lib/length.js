// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Cevap uzunluğunu haber veren ipuçları. Metin burada sayılara çevrilir ve atılır; hiçbir şey saklanmaz, gönderilmez.
import { estimateTokens } from "./tokens.js";

const NUM = { bir: 1, iki: 2, "üç": 3, "dört": 4, "beş": 5, "altı": 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, a: 1, single: 1, tek: 1, half: 0.5, "yarım": 0.5 };
// Birim başına yaklaşık token (Claude): [İngilizce, Türkçe]
const UNIT = [
  [/^(?:words?|kelime\p{L}*|sözcük\p{L}*)$/u, [1.55, 2.8]], [/^(?:sentences?|cümle\p{L}*)$/u, [30, 34]], [/^(?:paragraphs?|paragraf\p{L}*)$/u, [125, 150]],
  [/^(?:pages?|sayfa\p{L}*)$/u, [700, 850]], [/^(?:lines?|satır\p{L}*)$/u, [14, 16]], [/^(?:characters?|karakter\p{L}*)$/u, [0.32, 0.45]]
];
const COUNT_RE = new RegExp(`(?<![\\p{L}\\d.])(\\d{1,3}(?:[.,]\\d{3})+|\\d{1,5}|${Object.keys(NUM).join("|")})(?:\\s*(?:-|–|to|ile|ila)\\s*(\\d{1,5}))?[\\s-]+(?:short |kısa |full |tam )?(words?|sentences?|paragraphs?|pages?|lines?|characters?|kelime\\p{L}*|sözcük\\p{L}*|cümle\\p{L}*|paragraf\\p{L}*|sayfa\\p{L}*|satır\\p{L}*|karakter\\p{L}*)(?!\\p{L})`, "giu");
const val = (s) => (s in NUM ? NUM[s] : Number(s.replace(/[.,](?=\d{3})/g, "")));

// "500 kelimelik", "in 3 sentences", "iki paragraf" → istenen uzunluk (token) ya da null. Yalnızca kısa istemlerin tamamına,
// uzun istemlerin baş ve sonuna bakılır: yapıştırılan metnin içindeki sayılar istek değildir.
export function lengthSpec(text) {
  const s = String(text || ""), t = (s.length > 900 ? s.slice(0, 450) + "\n" + s.slice(-450) : s).toLowerCase();
  let best = null;
  for (const m of t.matchAll(COUNT_RE)) {
    const tr = /^(?:kel|söz|cüm|paragraf|say|sat|kar)/u.test(m[3]), u = UNIT.find(([re]) => re.test(m[3]));
    if (!u) continue;
    const a = val(m[1]), b = m[2] ? Number(m[2]) : a, n = (a + (b >= a ? b : a)) / 2, tok = n * u[1][tr ? 1 : 0];
    if (tok >= 4 && tok <= 40000 && (!best || tok > best)) best = tok;
  }
  return best;
}
const TERSE_RE = /(?<!\p{L})(?:only (?:the )?(?:answer|code|number|result|output|word|name|return|give|reply|respond)|just (?:the )?(?:answer|code|number|result|give|say)|yes or no|one word|no explanation|without explan\p{L}+|do(?:n't| not) explain|true or false|choose the (?:correct|right|best)|sadece (?:cevab?p?\p{L}*|kod\p{L}*|sonuc?ç?\p{L}*|sayı\p{L}*|isim\p{L}*|çeviri\p{L}*)|yalnızca|tek kelime\p{L}*|açıklama (?:yapma|yazma|ekleme)|evet (?:mi|ya da) hayır)(?!\p{L})/iu;
// Web araması açıkça istenmiş mi? (yalnızca "araştırma" türünde kullanılır)
const SEARCH_RE = /(?<!\p{L})(?:araştır(?!ma yöntem)\p{L}*|internette\p{L}*|web'?de|google'?la\p{L}*|güncel\p{L}*|son dakika|son haber\p{L}*|literatür\p{L}*|kaynak(?:lar)? (?:bul|tara|göster|ver)\p{L}*|bugünkü|şu anki|fiyat(?:ı|ları|larıyla)?|search (?:for|the web|online)|look up|google|latest|news|current (?:price|version|status)|up[- ]to[- ]date|find (?:me )?(?:sources|papers|articles)|literature (?:review|search))(?!\p{L})/iu;
// Çeviri ve düzeltmede işlenecek metin: ilk ":" ya da satır sonundan sonrası (yoksa tamamı eksi kısa bir talimat payı)
function echoTokens(s, total) {
  const i = s.search(/[:\n]/);
  if (i < 0 || i > 160 || i > s.length - 3) return Math.max(4, total - 12);
  return Math.max(3, estimateTokens(s.slice(i + 1)).mid);
}
// Mesajın başındaki talimat "çevir / düzelt / özetle" mi? İş türü sınıflandırıcısı uzun yapıştırılmış metinde konuya takılabiliyor
// ("Bu metni çevir: …" → araştırma); uzunluk için talimatın kendisine bakılır. "çeviri sistemi yap" gibi konular eşleşmez.
const HEAD_ECHO = /(?<!\p{L})(?:çevir(?:ir|in|iniz|sene|ebilir|elim|iver)?|tercüme (?:et|eder)|translate|proofread|paraphrase|rephrase|(?:fix|correct|check) (?:the |my )?(?:grammar|spelling|typos)|(?:yazım|imla|dil ?bilgisi)\p{L}* (?:hata\p{L}* )?düzelt\p{L}*)(?!\p{L})/iu;
const HEAD_SUM = /(?<!\p{L})(?:özetle\p{L}*|özet(?:ini)? (?:çıkar|yaz)\p{L}*|summari[sz]e|tl;?dr|sum up)(?!\p{L})/iu;
const headOf = (s) => { const i = s.search(/[:\n]/); return i >= 0 && i <= 160 && i < s.length - 3 ? s.slice(0, i) : s.length <= 160 ? s : ""; };
const LIST_RE = /(?:^|\n)\s*(?:\d{1,2}[.)]|[-*•])\s+\S/g;

// Önceki cevaplar her mesajda değişir, metin özellikleri değişmez: ayrı eklenir (metin yeniden taranmaz)
export function withReplies(f, prev = []) {
  const pr = prev.filter((x) => x > 0).slice(-6).map((x) => Math.log(x));
  if (!f || !pr.length) return f;
  return { ...f, hasPrev: 1, prevL: pr.reduce((a, b) => a + b, 0) / pr.length - 6, prevLast: pr[pr.length - 1] - 6 };
}

// Özellik vektörü (regresyonun girdisi). prev: bu sohbette önceki cevapların token sayıları (son 6).
export function lengthFeatures(text, cls = {}, { promptTokens = null, prev = [] } = {}) {
  const s = String(text || ""), pt = promptTokens || estimateTokens(s), lp = Math.log(Math.max(4, Math.min(20000, pt.mid)));
  const spec = lengthSpec(s), code = pt.mid > 0 && pt.lang ? Math.min(1, pt.lang.code / pt.mid) : 0;
  return withReplies({
    lp: lp - 4.5, lp2: (lp - 4.5) ** 2, code, terse: TERSE_RE.test(s.length > 1200 ? s.slice(0, 600) + s.slice(-600) : s) ? 1 : 0,
    q: /\?\s*$/.test(s.trim()) ? 1 : 0, list: Math.min(1, (s.match(LIST_RE) || []).length / 8),
    short: Math.max(0, 3.2 - lp), lh: Math.log(cls.lengthHint || 1), cx: cls.complexity || 0,
    echo: cls.type === "translate" || cls.type === "rewrite" || HEAD_ECHO.test(headOf(s)) ? echoTokens(s, pt.mid) : 0,
    sum: cls.type === "summarize" || HEAD_SUM.test(headOf(s)) ? 1 : 0, search: SEARCH_RE.test(s.length > 1200 ? s.slice(0, 1200) : s) ? 1 : 0,
    specL: spec ? Math.log(spec) - 6 : 0,
    hasPrev: 0, prevL: 0, prevLast: 0
  }, prev);
}
