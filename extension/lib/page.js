// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// claude.ai sayfasından prompt kutusunu, sohbet geçmişini ve ekleri okur.
// Claude.ai'nin sayfa yapısı değişebilir; bu yüzden her şey için birden çok seçici denenir.
// Sayfa değişirse düzeltilecek tek yer bu dosya.

const INPUT_SELECTORS = [
  'div.ProseMirror[contenteditable="true"]',
  '[contenteditable="true"][role="textbox"]',
  'fieldset [contenteditable="true"]',
  "textarea"
];

const USER_MSG_SELECTORS = [
  '[data-testid="user-message"]',
  '[data-testid="user-human-turn"]'
];

const ASSISTANT_MSG_SELECTORS = [
  ".font-claude-response",
  "[data-is-streaming]",
  '[data-testid="assistant-message"]'
];

const ATTACHMENT_SELECTORS = [
  '[data-testid="file-thumbnail"]',
  '[data-testid*="attachment"]',
  'fieldset img[alt]'
];

function firstMatch(selectors, root = document) {
  for (const s of selectors) {
    const el = root.querySelector(s);
    if (el) return el;
  }
  return null;
}

// Eşleşen ilk seçicinin öğeleri; iç içe eşleşmeler (aynı mesajın iki katmanı) ayıklanır, dıştaki kalır.
// Ayıklama her öğenin yalnızca kendi atalarına bakar (closest): uzun sohbette (500+ mesaj) liste × liste
// karşılaştırması 700 ms'de bir çalışan domTick'i yavaşlatıyordu (tests/perf.cjs ile ölçüldü).
function outermostMatches(selectors, root = document) {
  for (const s of selectors) {
    const list = root.querySelectorAll(s);
    if (!list.length) continue;
    const out = [];
    for (const el of list) {
      const up = el.parentElement?.closest(s);
      if (!up || !(root === document || root.contains(up))) out.push(el);
    }
    return out;
  }
  return [];
}

export function getInputElement() {
  return firstMatch(INPUT_SELECTORS);
}

export function readPrompt() {
  const el = getInputElement();
  if (!el) return { found: false, text: "" };
  const text = el.tagName === "TEXTAREA" ? el.value : el.innerText;
  return { found: true, text: (text || "").replace(/ /g, " ").trim() };
}

export function readHistory() {
  const user = outermostMatches(USER_MSG_SELECTORS).map((e) => e.innerText || "");
  const assistant = outermostMatches(ASSISTANT_MSG_SELECTORS).map((e) => e.innerText || "");
  return {
    found: user.length + assistant.length > 0,
    user,
    assistant
  };
}

export function readAttachments() {
  const composer = getInputElement()?.closest("fieldset, form") || document;
  const items = outermostMatches(ATTACHMENT_SELECTORS, composer);
  return { count: items.length };
}

// Mesaj kutusunun yakınındaki model seçiciden model adını okur ("Opus 5.5" gibi).
const MODEL_RE = /\b(Fable|Opus|Sonnet|Haiku)\s+\d+(?:\.\d+)?\b/;
export function detectModel() {
  const composer = getInputElement()?.closest("fieldset, form") || document;
  // Önce adında "model" geçen öğeler, sonra diğer düğmeler: "Opus 4 notları.pdf" gibi bir ek çipi
  // model seçiciden önce gelip yanlış modele yol açmasın.
  const candidates = [
    ...composer.querySelectorAll('[data-testid*="model"]'),
    ...document.querySelectorAll('[data-testid*="model-selector"]'),
    ...composer.querySelectorAll("button")
  ];
  for (const el of candidates) {
    const m = (el.innerText || el.textContent || "").match(MODEL_RE);
    if (m) return m[0];
  }
  return null;
}

// Effort / düşünme seviyesi seçicisi ("Orta", "High" gibi). Bulunamazsa null.
const EFFORT_RE = /(?:^|[\s·|()])(çok yüksek|ekstra yüksek|extra high|x-?high|düşük|orta|yüksek|maksimum|maks|low|medium|high|max)(?=$|[\s·|()])/i;
export function detectEffort() {
  const composer = getComposer() || document;
  for (const el of composer.querySelectorAll("button, [role='button'], [data-testid*='effort']")) {
    const text = (el.innerText || el.textContent || "").trim();
    if (!text || text.length > 40) continue;
    const m = text.toLocaleLowerCase("tr").match(EFFORT_RE);
    if (m) return m[1];
  }
  return null;
}

// Panelin yapışacağı kutu: mesaj kutusunu saran fieldset / form.
export function getComposer() {
  const input = getInputElement();
  if (!input) return null;
  return input.closest("fieldset") || input.closest("form") || input.parentElement;
}

export function isConversationPage() {
  // Claude Code'un web sayfası sohbet değildir: iş uzak bir ortamda, onlarca adımda yapılır ve buradan ölçülemez
  if (/^\/code(\/|$)/.test(location.pathname)) return false;
  // Mesaj kutusu olan her sayfa (sohbet, yeni sohbet, proje)
  if (getInputElement()) return true;
  return /^\/chat\//.test(location.pathname) || location.pathname === "/new";
}

// Sayfanın o an kullandığı kuruluş: claude.ai'nin kendi isteklerinin adresindeki kimlik (en son istek geçerli).
// Yalnızca kimlik alınır. Eklentinin kendi yaptığı iki istek (kullanım, açık sohbet) sayılmaz; yoksa yanlış
// seçilmiş kuruluş kendini doğrular. Bulunamazsa null.
const ORG_RE = /^https:\/\/claude\.ai\/api\/organizations\/([0-9a-f-]{36})\/(.+)$/i;
const OWN_REQUEST_RE = /^(?:usage(?:[?#]|$)|chat_conversations\/[0-9a-f-]{36}\?tree=True&rendering_mode=messages&render_all_tools=true$)/i;
export function activeOrgId(entries = performance.getEntriesByType("resource")) {
  for (let i = entries.length - 1; i >= 0; i--) {
    const m = ORG_RE.exec(entries[i]?.name || "");
    if (m && !OWN_REQUEST_RE.test(m[2])) return m[1];
  }
  return null;
}

// Gönderim/cevap tespiti için hafif sayımlar (metin okumadan).
export function countUserMessages() {
  return outermostMatches(USER_MSG_SELECTORS).length;
}
// Son asistan mesajı: metni ve hâlâ yazılıyor mu (data-is-streaming="true")
export function lastAssistant() {
  const list = outermostMatches(ASSISTANT_MSG_SELECTORS);
  const el = list[list.length - 1];
  const streaming = !!document.querySelector('[data-is-streaming="true"]');
  return { count: list.length, text: el ? (el.innerText || "") : "", streaming, el: el || null };
}
// Son kullanıcı mesajı ve kısa bir kimlik (metnin başı + uzunluğu). claude.ai uzun sohbetlerde eski mesajları
// sayfadan kaldırdığı için mesaj SAYISI güvenilir değil; yeni gönderim, son mesajın değişmesinden anlaşılır.
export function lastUserMessage() {
  const list = outermostMatches(USER_MSG_SELECTORS);
  const el = list[list.length - 1] || null;
  const text = el ? (el.innerText || "") : "";
  return { el, text, key: el ? `${text.length}|${text.slice(0, 200)}` : "" };
}

// Tiko için: metne dokunmadan yalnızca öğe döndürür (Tiko bunların kutu koordinatını okur).
// Yazılmakta olan cevap (claude.ai yazarken data-is-streaming="true" koyar).
export function streamingReply() {
  const el = document.querySelector('[data-is-streaming="true"]');
  return { streaming: !!el, el: el || null };
}
// Son kullanıcı mesajının öğesi.
export function lastUserEl() {
  const list = outermostMatches(USER_MSG_SELECTORS);
  return list[list.length - 1] || null;
}

// Tiko'nun önünde durmaması gereken yerler: sohbet mesajları ve tıklanabilir öğeler.
// Yalnızca seçici eşleşmesine bakar (öğe bir mesajın ya da düğmenin içinde mi); içerik okunmaz.
const BUSY_SELECTOR = [...USER_MSG_SELECTORS, ...ASSISTANT_MSG_SELECTORS,
  "button", "a[href]", '[role="button"]', "input", "textarea", "select", '[contenteditable="true"]'].join(",");
export function isBusySpot(el) {
  try { return !!el?.closest?.(BUSY_SELECTOR); } catch (_) { return false; }
}

// Mesaj kutusunun hemen üstünde claude.ai'nin kendi uyarısı (ör. kullanım bildirimi) varsa,
// bizim bildirimimiz onun üstüne yerleşsin diye en üst sınırı verir.
export function composerTop() {
  const c = getComposer();
  if (!c) return null;
  const r = c.getBoundingClientRect();
  let top = r.top, el = c;
  for (let depth = 0; depth < 3 && el; depth++) {
    let prev = el.previousElementSibling;
    while (prev) {
      if (!prev.hasAttribute?.("data-token-forecast")) {
        const pr = prev.getBoundingClientRect();
        const visible = pr.height > 0 && pr.width > 0;
        const overlapsX = pr.right > r.left && pr.left < r.right;
        if (visible && overlapsX && pr.bottom >= top - 12 && pr.bottom <= top + 2 && pr.height < 180) top = Math.min(top, pr.top);
        else if (visible && pr.bottom < top - 12) break;
      }
      prev = prev.previousElementSibling;
    }
    el = el.parentElement;
  }
  return top;
}
