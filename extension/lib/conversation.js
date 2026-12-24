// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// claude.ai sohbet verisini (iç API) okur ve token tahmini için sadeleştirir.
// Bu uç nokta belgelenmemiştir; alan adları lugia19/Claude-Usage-Extension projesinin
// gözlemlerinden (Ekim 2026) alınmıştır. Her alan isteğe bağlı kabul edilir: bir alan yoksa
// sessizce atlanır, gerekirse sayfa (DOM) okumaya geri dönülür.

import { estimateTokens, sumRanges } from "./tokens.js";
import { imageTokens, IMAGE_TIERS, pdfTokens } from "./attachments.js";

export function conversationIdFromPath(path = location.pathname) {
  const m = String(path).match(/\/chat\/([0-9a-f-]{36})/i);
  return m ? m[1] : null;
}

export async function fetchConversation(orgId, convId, fetchFn = fetch) {
  const url = `https://claude.ai/api/organizations/${orgId}/chat_conversations/${convId}` +
    "?tree=True&rendering_mode=messages&render_all_tools=true";
  const res = await fetchFn(url, { credentials: "include" });
  if (!res.ok) throw new Error(`conversation ${res.status}`);
  return res.json();
}

// Ağaç halindeki sohbetten, görünen dalı (current_leaf_message_uuid'den köke) seçer.
export function activeBranch(conv) {
  const msgs = Array.isArray(conv?.chat_messages) ? conv.chat_messages : [];
  if (!msgs.length) return [];
  const leaf = conv.current_leaf_message_uuid;
  const byId = new Map(msgs.map((m) => [m.uuid, m]));
  if (!leaf || !byId.has(leaf) || !msgs.some((m) => "parent_message_uuid" in m)) {
    return [...msgs].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  }
  const out = [];
  const seen = new Set();
  let cur = byId.get(leaf);
  while (cur && !seen.has(cur.uuid)) {
    seen.add(cur.uuid);
    out.push(cur);
    cur = byId.get(cur.parent_message_uuid);
  }
  return out.reverse();
}

// Bir cevabın kendi yazdığı (metin + araç girdisi, dosya/artifact içeriği dahil) ile araçların döndürdüğü (arama sonucu vb.) ayrı ayrı
function splitContent(content) {
  const own = [], tool = [];
  let calls = 0, web = 0;
  const walk = (c, into) => {
    if (!c) return;
    if (typeof c === "string") { into.push(c); return; }
    if (Array.isArray(c)) { c.forEach((x) => walk(x, into)); return; }
    if (typeof c !== "object" || c.type === "thinking") return;
    if (typeof c.text === "string") into.push(c.text);
    if (/tool_use$/.test(c.type || "")) {
      calls++; if (/web_?(search|fetch)/i.test(c.name || "")) web++;
      if (c.input) into.push(JSON.stringify(c.input));
    }
    if (/tool_result$/.test(c.type || "") && c.content) walk(c.content, tool);
  };
  walk(content, own);
  return { own: own.join("\n"), tool: tool.join("\n"), calls, web };
}

function textOfContent(content) {
  const parts = [];
  const walk = (c) => {
    if (!c) return;
    if (typeof c === "string") { parts.push(c); return; }
    if (Array.isArray(c)) { c.forEach(walk); return; }
    if (typeof c !== "object") return;
    if (c.type === "thinking") return; // düşünme metni zaten verilmiyor; sayılmaz
    if (typeof c.text === "string") parts.push(c.text);
    if (/tool_use$/.test(c.type || "") && c.input) parts.push(JSON.stringify(c.input));
    if (/tool_result$/.test(c.type || "") && c.content) walk(c.content);
  };
  walk(content);
  return parts.join("\n");
}

// Görsel ve belge boyutları gerçek tokendır; geçmişin geri kalanı tahmini token (forecast.js tokenFactor, yeni modellerde ×1,22)
function fileTokens(f) { const r = realFileTokens(f), s = (x) => Math.round(x / 1.22); return { low: s(r.low), mid: s(r.mid), high: s(r.high) }; }
function realFileTokens(f) {
  const kind = f?.file_kind;
  if (kind === "image") {
    const a = f.preview_asset || f.thumbnail_asset || {};
    const w = a.image_width, h = a.image_height;
    if (w && h) {
      const low = imageTokens(w, h, IMAGE_TIERS.standard), high = imageTokens(w, h, IMAGE_TIERS.highRes);
      return { low, mid: Math.round((low + high) / 2), high };
    }
    return { low: 800, mid: 1500, high: 4784 };
  }
  if (kind === "document") {
    const d = f.document_asset || {};
    if (Number.isFinite(d.token_count)) return { low: d.token_count, mid: d.token_count, high: d.token_count };
    if (Number.isFinite(d.page_count)) {
      const r = pdfTokens(d.page_count);
      return { low: r.low, mid: 1570 * d.page_count, high: r.high };
    }
  }
  return { low: 0, mid: 0, high: 0 };
}

// Hiçbir modelin penceresine sığmayan tek parça (dev dosya, araç çıktısı) bağlamda olamaz: claude.ai onu çalışma alanında
// tutar, Claude kodla okur. Geçmişe sayılırsa tahmin kat kat şişer (gerçek kayıt: 3,4M token geçmiş, %63 tahmin).
export const MAX_PIECE_TOKENS = 1_000_000;
// Uzun sohbette claude.ai eski mesajları bir özetle değiştirir. Özet metni gelmiyorsa boyutu bilinmez; lugia19/Claude-Usage-Extension
// 2,6–9,9K token ölçmüş (ortalama ≈ 5,2K; Aralık 2026 kaynağındaki not). Yalnızca ölçüm alınmıştır.
const SUMMARY_TOKENS = { low: 2600, mid: 5200, high: 10_000 };

// Özetleme sınırı: ya özet alanı dolu mesaj ya da bir cevabın hemen ardından gelen içi boş asistan mesajı.
// Bundan öncesi artık modele gönderilmez. Döner: dal içindeki sıra ya da -1.
function compactionIndex(branch) {
  for (let i = branch.length - 1; i > 0; i--) {
    const m = branch[i];
    if (Array.isArray(m.compaction_summary) ? m.compaction_summary.length : m.compaction_summary) return i;
    if (m.sender === "assistant" && branch[i - 1].sender === "assistant" && Array.isArray(m.content) && !m.content.length && !m.text) return i;
  }
  return -1;
}

// Mesaj metni değişmez; sayımı bir kez yapılıp saklanır. Eskiden bütün sohbet her cevaptan sonra baştan sayılıyordu (0,8 MB'lık
// sohbette ≈ 0,35 sn, 4 MB'lıkta 1,3 sn boyunca sayfa kilitleniyordu). Anahtar: mesaj kimliği + uzunluk + birkaç harf (metin saklanmaz).
const counted = new Map(), COUNTED_MAX = 6000;
function countTokens(m, text, opts) {
  if (!text) return { low: 0, mid: 0, high: 0 };
  const n = text.length, key = m?.uuid ? `${m.uuid}|${n}|${text.charCodeAt(0)}|${text.charCodeAt(n >> 1)}|${text.charCodeAt(n - 1)}|${opts?.fallbackTr || 0}` : null;
  const had = key && counted.get(key);
  if (had) return had;
  const e = estimateTokens(text, opts), out = { low: e.low, mid: e.mid, high: e.high };
  if (key) { if (counted.size >= COUNTED_MAX) counted.clear(); counted.set(key, out); }
  return out;
}
// Sohbeti parça parça sayar: her ≈ 12 ms'de bir sıra tarayıcıya verilir (yazarken ve kaydırırken takılma olmaz). Ardından gelen
// summarizeConversation saklanan sayıları kullanır.
export async function warmConversation(conv, opts = {}, { budget = 12, pause = yieldToPage } = {}) {
  let t0 = performance.now();
  for (const m of activeBranch(conv)) {
    const sp = splitContent(m.content);
    for (const x of [textOfContent(m.content) || (typeof m.text === "string" ? m.text : ""), sp.own, sp.tool, ...(m.attachments || []).map((a) => a?.extracted_content)]) {
      if (typeof x === "string" && x) countTokens(m, x, opts);
      if (performance.now() - t0 > budget) { await pause(); t0 = performance.now(); }
    }
  }
}
// setTimeout arka plandaki sekmede saniyede bire düşer; ileti kanalı düşmez
function yieldToPage() {
  if (globalThis.scheduler?.yield) return globalThis.scheduler.yield();
  return new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
}

// Döner: { messages, tokens{low,mid,high}, lastActivityAt, model, lastAssistantText, lastHumanText, oversize, compacted,
//   replies: son 6 cevabın token sayısı, turns: son 6 cevap turu, lastTurn: sohbet Claude'un cevabıyla bitiyorsa o tur, değilse null }
//   tur = iki kullanıcı mesajı arasındaki bütün asistan mesajları: { at, out, tool, calls, web } (token / çağrı sayısı)
export function summarizeConversation(conv, opts = {}) {
  const branch = activeBranch(conv), cut = compactionIndex(branch);
  const parts = [];
  let oversize = 0;
  const add = (r) => { if (r.mid > MAX_PIECE_TOKENS) oversize++; else parts.push(r); };
  let lastActivityAt = 0, lastAssistantText = "", lastHumanText = "";
  let files = 0, unknownFiles = 0, turn = null;
  const turns = [];
  if (cut >= 0) {
    const t = textOfContent(branch[cut].compaction_summary);
    add(t ? estimateTokens(t, opts) : SUMMARY_TOKENS);
  }
  branch.forEach((m, i) => {
    const inContext = i > cut;
    const t = textOfContent(m.content) || (typeof m.text === "string" ? m.text : "");
    if (inContext) add(countTokens(m, t, opts));
    if (m.sender === "assistant") {
      if (t) lastAssistantText = t;
      const sp = splitContent(m.content), out = countTokens(m, sp.own || (sp.tool ? "" : t), opts).mid, at = Date.parse(m.created_at || m.updated_at || "");
      if (!turn) turns.push(turn = { at: null, out: 0, tool: 0, calls: 0, web: 0 });
      if (Number.isFinite(at)) turn.at = Math.max(turn.at || 0, at);
      const tool = sp.tool ? countTokens(m, sp.tool, opts).mid : 0;
      turn.out += out; turn.calls += sp.calls; turn.web += sp.web;
      if (tool <= MAX_PIECE_TOKENS) turn.tool += tool;
    } else { lastHumanText = t; turn = null; }
    if (inContext) {
      for (const a of m.attachments || []) {
        if (typeof a?.extracted_content === "string") { add(countTokens(m, a.extracted_content, opts)); files++; }
      }
      for (const f of [...(m.files_v2 || m.files || [])]) {
        const ft = fileTokens(f);
        if (ft.high === 0) unknownFiles++; else files++;
        add(ft);
      }
    }
    const ts = Date.parse(m.updated_at || m.created_at || "");
    if (Number.isFinite(ts)) lastActivityAt = Math.max(lastActivityAt, ts);
  });
  const done = turns.filter((x) => x.out > 0);
  return {
    messages: branch.length,
    tokens: sumRanges(...parts),
    files,
    unknownFiles,
    oversize,
    compacted: cut >= 0,
    lastActivityAt: lastActivityAt || null,
    model: conv?.model || null,
    lastAssistantText,
    lastHumanText,
    replies: done.slice(-6).map((x) => x.out),
    turns: done.slice(-6),
    lastTurn: turn
  };
}
