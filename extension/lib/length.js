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

// İstenen işin uzunluğunu ele veren kavramlar (İngilizce | Türkçe). Mesajın baş ve son 700 karakterinde aranır; sonuç yalnızca 0/1'dir.
// Ağırlıklar gerçek Claude cevaplarından bulundu (tests/length); Türkçe karşılıklar aynı ağırlığı kullanır (ayrıca ölçülmedi).
const W = (en, tr) => new RegExp(`(?<!\\p{L})(?:(?:${en})(?!\\p{L})|(?:${tr}))`, "u");
export const CONCEPTS = {
  label: W("classif(?:y|ies)|categori[sz]e|label (?:the|each|this)|(?:which|what|into one of the|a|one) categor(?:y|ies)|true or false|identify the|determine (?:if|whether|the)|is (?:it|this) (?:correct|right|true)|spam or", "sınıflandır\\p{L}*|kategori(?:sin|ler|ye|si)\\p{L}*|etiketle\\p{L}*|doğru mu yanlış mı|hangi (?:tür|kategori|sınıf)\\p{L}*|olup olmadığını|tespit et\\p{L}*"),
  given: W("(?:the|this|these|a) (?:given|provided|following) (?:sentence|text|word|words|input|phrase|statement|description|question|passage|conversation|chat|title|news)|given (?:a|an|the)|convert|extract|rearrange|fill in|count the|find the|replace|reverse|capitali[sz]e", "verilen (?:cümle|metin|kelime|soru)\\p{L}*|(?:dönüştür|ayıkla|sırala|yerleştir|boşlu\\p{L}* doldur|bul(?:ur|un)? (?:musun|mu))\\p{L}*"),
  tiny: W("(?:a|the|one|good|catchy|short|suitable) (?:name|title|headline|slogan|tagline|caption|tweet|bio|subject line|hashtag|quote|joke|haiku|emoji|sub-?heading)s?|names? for|word for|synonyms?|rhym\\p{L}+|one[- ]liner|text message", "(?:isim|başlık|slogan|altyazı|tweet|biyografi|hashtag|espri|şaka|fıkra) (?:öner|bul|yaz|söyle|yap)\\p{L}*|eş ?anlaml\\p{L}*|tek (?:cümle|kelime)\\p{L}*"),
  chat: W("hello|hi|hey|thanks?|thank you|how are you|are you|who are you|do you (?:think|know|like|have)|what do you think|your (?:name|opinion|favou?rite)|good (?:morning|evening|night)|call you|chatgpt", "merhaba|selam\\p{L}*|teşekkür\\p{L}*|sağ ?ol|nasılsın|naber|kimsin|sence|ne düşünüyorsun|günaydın|iyi geceler|tamam(?:dır)?(?!\\p{L})"),
  fact: W("how (?:many|much|old|long|far|tall)|who (?:is|was|are|were|won|wrote|invented)|when (?:is|was|did|does|will)|where (?:is|was|are|did)|what (?:is|was) the (?:name|capital|date|year|number|population|distance|height|price|temperature|result|value|answer)", "kaç(?!\\p{L}{2})\\p{L}?|ne kadar|ne zaman|kim(?:dir)?(?!\\p{L})|nerede\\p{L}*|hangi (?:yıl|tarih|gün|ülke|şehir)\\p{L}*|sonucu (?:ne|kaç)"),
  mail: W("e-?mail|reply to|respond to|message to|letter", "e-?posta\\p{L}*|mail(?:e|i|ine|ini)?(?!\\p{L})|mesaj(?:ına|a) cevap\\p{L}*|dilekçe\\p{L}*|mektup\\p{L}*"),
  essay: W("essay|article|report|thesis|dissertation|proposal|blog(?: post)?|paper|white ?paper|lesson plan|business plan|guide|tutorial|documentation|speech", "makale\\p{L}*|rapor\\p{L}*|kompozisyon\\p{L}*|deneme yaz\\p{L}*|tez(?:i|im|imi)?(?!\\p{L})|blog\\p{L}*|ders plan\\p{L}*|iş plan\\p{L}*|rehber\\p{L}*|kılavuz\\p{L}*|konuşma metn\\p{L}*|proje öner\\p{L}*"),
  story: W("story|chapter|novel|screenplay|scene|episode|fan ?fic(?:tion)?|plot", "hik[aâ]ye\\p{L}*|bölüm(?:ü)? yaz\\p{L}*|roman\\p{L}*|senaryo\\p{L}*|masal\\p{L}*|sahne\\p{L}*"),
  deep: W("detail(?:s|ed)?|comprehensive(?:ly)?|in[- ]depth|step[- ]by[- ]step|thorough(?:ly)?|complete|full|extensive(?:ly)?|exhaustive|as (?:many|much) as|elaborate|at least", "detay\\p{L}*|ayrıntı\\p{L}*|kapsamlı\\p{L}*|adım adım|eksiksiz|baştan sona|derinlemesine|uzun uzun|en az|enine boyuna|tam (?:kod|metin|hal)\\p{L}*"),
  brief: W("brief(?:ly)?|short|concise(?:ly)?|quick(?:ly)?|simple|simply|succinct(?:ly)?|summary|in (?:a|one|1) (?:sentence|word|line)", "kısa\\p{L}*|öz(?:et)?\\p{L}*|basitçe|hızlıca|tek cümle\\p{L}*|uzatma\\p{L}*"),
  each: W("for each|each|every|all (?:of )?the(?:se)?|respectively", "her bir\\p{L}*|hepsi\\p{L}*|tümü\\p{L}*|bütün\\p{L}*|her (?:madde|soru|konu|şık)\\p{L}*|ayrı ayrı|tek tek"),
  explain: W("explain|why|how (?:to|do|does|can|would|could|should)|discuss|compare|analy[sz]e|analysis|describe|difference|evaluate|pros and cons|advantages", "açıkla\\p{L}*|anlat\\p{L}*|neden|niye|niçin|nasıl|tartış\\p{L}*|karşılaştır\\p{L}*|analiz\\p{L}*|incele\\p{L}*|değerlendir\\p{L}*|fark(?:ı|ları|lar)\\p{L}*|yorumla\\p{L}*"),
  build: W("implement|program|function|script|app|application|algorithm|class|website|web ?page|game|code|python|javascript|java|html|css|c\\+\\+|sql|api", "kod(?:u|la|unu|lar)?(?!\\p{L}{3})\\p{L}*|program(?:ı|la|ını)?\\p{L}*|fonksiyon\\p{L}*|uygulama(?:sı)?(?:nı)? (?:yap|yaz|geliştir)\\p{L}*|algoritma\\p{L}*|site(?:si|sini)? (?:yap|kur|yaz|tasarla)\\p{L}*|oyun(?:u|unu)? (?:yap|yaz)\\p{L}*"),
  cite: W("references?|citations?|sources|academic|scholarly|literature", "kaynakça\\p{L}*|akademik\\p{L}*|kaynak göster\\p{L}*|atıf\\p{L}*|literatür\\p{L}*"),
  ideas: W("ideas|tips|ways|examples|suggestions|recommendations|options|benefits|steps|questions|list of|list the|plan", "fikir\\p{L}*|öneri\\p{L}*|ipucu\\p{L}*|ipuçları\\p{L}*|yollar\\p{L}*|örnek(?:ler)\\p{L}*|liste\\p{L}*|faydalar\\p{L}*|adımlar\\p{L}*|sorular\\p{L}*|plan(?:ı|la|ını)?\\p{L}*"),
  role: W("act as|you are (?:a|an|the)|pretend|imagine|role ?play|play the (?:role|part)", "gibi davran\\p{L}*|rolün\\p{L}*|sen bir|rol yap\\p{L}*|hayal et\\p{L}*"),
  table: W("table|csv|json|markdown|spreadsheet", "tablo\\p{L}*|csv|json|markdown")
};
const CONCEPT_KEYS = Object.keys(CONCEPTS);
// "10 fikir", "5 soru yaz": istenen madde sayısı (3'ten çoksa) → ln(n / 3), en çok ln(20)
const ITEMS_RE = /(?<![\p{L}\d.,$€₺%])(\d{1,3}|five|six|seven|eight|nine|ten|twenty|fifty|beş|altı|yedi|sekiz|dokuz|on|yirmi|elli)\s+(?:(?!word|kelime|sentence|cümle|line|satır|char|karakter|page|sayfa|year|yıl|yaş|day|gün|hour|saat|minute|dakika|dollar|lira|tl|percent|kg|cm|km|m\b)[\p{L}-]+)(?:\s+[\p{L}-]+)?/u;
const BIG = { five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, fifty: 50, "beş": 5, "altı": 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, yirmi: 20, elli: 50 };
export function conceptFeatures(text) {
  const s = String(text || ""), t = (s.length > 1500 ? s.slice(0, 700) + "\n" + s.slice(-700) : s).toLowerCase(), out = {};
  for (const k of CONCEPT_KEYS) out["c_" + k] = CONCEPTS[k].test(t) ? 1 : 0;
  const m = ITEMS_RE.exec(t), n = m ? BIG[m[1]] || Number(m[1]) : 0;
  out.items = n > 3 && n <= 200 ? Math.min(3, Math.log(n / 3)) : 0;
  out.ands = Math.log1p((t.match(/(?<!\p{L})(?:and|ve|with|ile|also|ayrıca)(?!\p{L})/gu) || []).length);
  out.qs = Math.log1p((t.match(/\?/g) || []).length);
  return out;
}
// Kısa cevaplı üç istek: tek bilgi sorusu, tek hesap, tek küçük metin (şiir, fıkra, alıntı). Genel model bunları 2–4 kat uzun sanıyordu.
// Ağırlıklar elle seçildi: AlpacaEval (Claude 3/3.5) ve tests/quality (Claude 5.5) cevaplarının ikisini de aralıkta tutacak kadar.
const CALC_RE = /(?<!\p{L})(?:solve|calculate|compute|evaluate the|hesapla\p{L}*|çöz(?!üm)\p{L}*|kaç eder|what is [\d(√∫])/iu;
const DERIVE_RE = /(?<!\p{L})(?:prove|proof|derive|derivation|show that|türet\p{L}*|kanıt\p{L}*|ispat\p{L}*)/iu;
const MINI_RE = /(?<!\p{L})(?:poems?|haiku|limerick|riddle|joke|quote|slogan|tagline|tweet|caption|headline|şiir\p{L}*|bilmece\p{L}*|fıkra\p{L}*|espri\p{L}*|slogan\p{L}*|tweet\p{L}*)(?!\p{L})/iu;
function shortAsk(s, n, type, c) {
  const big = c.c_essay || c.c_build || c.c_deep || c.items > 0 || type.startsWith("code");
  const fact = !big && n < 25 && c.c_fact && !c.c_explain ? 1 : 0, calc = !big && !fact && n < 60 && CALC_RE.test(s) && !DERIVE_RE.test(s) && !c.c_explain ? 1 : 0;
  return { s_fact: fact, s_calc: calc, s_mini: !big && !fact && !calc && n < 60 && MINI_RE.test(s) && !c.c_story ? 1 : 0 };
}
// Özellik vektörü (regresyonun girdisi). prev: bu sohbette önceki cevapların token sayıları (son 6).
export function lengthFeatures(text, cls = {}, { promptTokens = null, prev = [] } = {}) {
  const s = String(text || ""), pt = promptTokens || estimateTokens(s), lp = Math.log(Math.max(4, Math.min(20000, pt.mid)));
  const c = conceptFeatures(s), spec = lengthSpec(s), code = pt.mid > 0 && pt.lang ? Math.min(1, pt.lang.code / pt.mid) : 0;
  return withReplies({
    lp: lp - 4.5, lp2: (lp - 4.5) ** 2, code, terse: TERSE_RE.test(s.length > 1200 ? s.slice(0, 600) + s.slice(-600) : s) ? 1 : 0,
    q: /\?\s*$/.test(s.trim()) ? 1 : 0, list: Math.min(1, (s.match(LIST_RE) || []).length / 8),
    short: Math.max(0, 3.2 - lp), lh: Math.log(cls.lengthHint || 1), cx: cls.complexity || 0,
    echo: cls.type === "translate" || cls.type === "rewrite" || HEAD_ECHO.test(headOf(s)) ? echoTokens(s, pt.mid) : 0,
    sum: cls.type === "summarize" || HEAD_SUM.test(headOf(s)) ? 1 : 0, search: SEARCH_RE.test(s.length > 1200 ? s.slice(0, 1200) : s) ? 1 : 0,
    specL: spec ? Math.log(spec) - 6 : 0, spec: spec ? 1 : 0, specBig: spec ? Math.max(0, Math.log(spec) - 5.1) : 0,
    ...c, ...shortAsk(s, pt.mid, cls.type || "", c),
    hasPrev: 0, prevL: 0, prevLast: 0
  }, prev);
}
