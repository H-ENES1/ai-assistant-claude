// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Gerçek bir kullanım kaydından çıkan üç hata (22.12.2026):
//  1) Pro hesap "Ücretsiz" sayıldı, kullanım hiç okunmadı, eski hesabın yüzdesi güncelmiş gibi kaldı.
//  2) Geçmiş 3,4 milyon token sayıldı (pencere 1 milyon) ve bir mesaja %63 tahmin verildi.
//  3) Hiç yapılmamış web araması (25K token) kalibrasyona gerçek maliyet diye girdi.
import { pickOrg, liveUsage, USAGE_STALE_MS } from "../extension/lib/usage.js";
import { activeOrgId } from "../extension/lib/page.js";
import { capHistory, toolFromTurns, forecastMessage, tokenFactor, SYSTEM_TOKENS, MEMORY_TOKENS } from "../extension/lib/forecast.js";
import { summarizeConversation, MAX_PIECE_TOKENS } from "../extension/lib/conversation.js";
import { observe, emptyState } from "../extension/lib/calibrate.js";

let fail = 0;
const t = (name, cond, info = "") => { console.log(`${cond ? "✓" : "✗"} ${name}${info ? " — " + info : ""}`); if (!cond) fail++; };
const NOW = Date.now(), H = 3600e3;

// ---------- 1) Kuruluş ve plan ----------
const ID = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const api = { uuid: ID(1), capabilities: ["api"] }, free = { uuid: ID(2), capabilities: ["chat"] };
const pro = { uuid: ID(3), capabilities: ["chat", "claude_pro"] }, team = { uuid: ID(4), capabilities: ["chat"], raven_type: "team" };
const pick = (list, p) => pickOrg(list, p)?.uuid;
t("kuruluş: ücretsiz önce gelse de Pro seçilir", pick([api, free, pro]) === pro.uuid);
t("kuruluş: sayfanın kullandığı kuruluş her şeyden önce", pick([free, pro, team], { activeId: free.uuid, keepId: pro.uuid }) === free.uuid);
t("kuruluş: yanlış saklanmış ücretsiz, ücretli varken korunmaz", pick([free, pro], { keepId: free.uuid }) === pro.uuid);
t("kuruluş: saklanmış ücretli korunur (ilk ücretliye atlamaz)", pick([pro, team], { keepId: team.uuid }) === team.uuid);
t("kuruluş: yalnız ücretsiz varsa ücretsiz; listede olmayan kimlik yok sayılır", pick([api, free], { activeId: ID(9) }) === free.uuid);
t("kuruluş: boş / bozuk liste → null", pickOrg([]) === null && pickOrg(null) === null && pickOrg([{}, null]) === null);

const U = "https://claude.ai/api/organizations/";
const e = (...names) => names.map((name) => ({ name }));
t("aktif kuruluş: sayfanın son isteğinden", activeOrgId(e(`${U}${free.uuid}/projects?limit=30`, `${U}${pro.uuid}/chat_conversations?limit=30`, "https://claude.ai/api/bootstrap")) === pro.uuid);
t("aktif kuruluş: eklentinin kendi istekleri sayılmaz", activeOrgId(e(`${U}${pro.uuid}/projects`, `${U}${free.uuid}/usage`, `${U}${free.uuid}/chat_conversations/${ID(7)}?tree=True&rendering_mode=messages&render_all_tools=true`)) === pro.uuid);
t("aktif kuruluş: istek yoksa ya da başka alan adıysa null", activeOrgId([]) === null && activeOrgId(e(`https://example.com/api/organizations/${pro.uuid}/x`)) === null);

const usage = { fiveHour: { key: "five_hour", pct: 40, resetsAt: NOW - H }, sevenDay: { key: "seven_day", pct: 20, resetsAt: NOW + 60 * H }, extras: [] };
const empty = (source, age) => ({ fetchedAt: NOW - age, source, error: null, freePlanNoUsage: true, checkedAt: NOW });
t("/usage boşaldıysa eski yüzde gösterilmez", liveUsage(usage, empty("page", USAGE_STALE_MS + 1000), NOW) === null);
t("…ama yeni okunmuşsa ya da cevap akışından geldiyse gösterilir", liveUsage(usage, empty("page", 60000), NOW)?.sevenDay.pct === 20 && liveUsage(usage, empty("stream", 5 * H), NOW)?.sevenDay.pct === 20);

// Arka plan servisi, sahte chrome ile: kuruluş değişince eski hesabın verisi taşınmaz
const db = { consent: { v: 99, at: 1 }, orgId: free.uuid, tier: "claude_free", usage, usageHist: [{ at: NOW, p5: 40 }], usageMeta: { fetchedAt: NOW - 20 * H, source: "page", error: null } };
let onMsg; const ev = { addListener() {} };
globalThis.chrome = {
  storage: { local: { get: async (k) => structuredClone(Object.fromEntries([k].flat().filter((x) => x in db).map((x) => [x, db[x]]))), set: async (o) => { Object.assign(db, structuredClone(o)); } }, onChanged: ev },
  runtime: { id: "x", onInstalled: ev, onStartup: ev, onMessage: { addListener: (f) => { onMsg = f; } }, getURL: (p) => p },
  alarms: { onAlarm: ev, create() {}, get() {} }, notifications: { onClicked: ev, create() {} }, action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} }, tabs: {}
};
await import("../extension/background.js");
const send = (m) => new Promise((r) => onMsg(m, { id: "x" }, r));
await send({ type: "org:set", orgId: pro.uuid, tier: "claude_pro" });
t("kuruluş değişti: plan yeni, eski hesabın yüzdesi ve geçmişi silindi", db.orgId === pro.uuid && db.tier === "claude_pro" && db.usage === null && db.usageHist.length === 0);
const raw = { five_hour: { utilization: 12, resets_at: new Date(NOW + 3 * H).toISOString() }, seven_day: { utilization: 5, resets_at: new Date(NOW + 90 * H).toISOString() } };
await send({ type: "usage:report", raw, orgId: pro.uuid, tier: "claude_pro", at: NOW });
await send({ type: "org:set", orgId: pro.uuid, tier: null });
t("aynı kuruluş: kullanım korunur, okunamayan plan eskisini silmez", db.usage?.fiveHour.pct === 12 && db.tier === "claude_pro");
await send({ type: "org:set", orgId: free.uuid, tier: null });
t("kuruluş değişti, plan okunamadı: eski plan taşınmaz (okunamadı)", db.orgId === free.uuid && db.tier === null && db.usage === null);

// ---------- 2) Geçmiş ----------
const msg = (sender, text, extra = {}) => ({ uuid: Math.random().toString(36), sender, content: [{ type: "text", text }], ...extra });
const huge = "lorem ipsum dolor sit amet ".repeat(260_000); // ≈ 7M karakter
const s = summarizeConversation({ chat_messages: [msg("human", "Bu dosyaya bak", { attachments: [{ extracted_content: huge }] }), msg("assistant", "Baktım.")] });
t("geçmiş: hiçbir pencereye sığmayan parça sayılmaz", s.oversize === 1 && s.tokens.high < 100, `${s.tokens.high} token, sınır ${MAX_PIECE_TOKENS}`);
const c = capHistory({ low: 3.0e6, mid: 3.37e6, high: 3.7e6 }, "Opus 5.6", true), room = Math.round((1_000_000 - SYSTEM_TOKENS - MEMORY_TOKENS) / tokenFactor()); // tahmini token cinsinden
t("geçmiş: pencereden büyük olamaz", c.capped && c.tokens.high === room && c.tokens.low < c.tokens.mid && c.tokens.mid < room);
const small = { low: 80, mid: 100, high: 120 };
t("geçmiş: sığan geçmişe dokunulmaz", capHistory(small, "Opus 5.6", true).tokens === small && !capHistory(null, "Opus 5.6").capped);

// ---------- 3) Araç girdisi ----------
const tool = (type, content) => ({ type, ...(type === "tool_use" ? { input: { q: "x" } } : { content: [{ type: "text", text: content }] }) });
const turn = (blocks) => ({ chat_messages: [msg("human", "araştır"), { uuid: "a", sender: "assistant", content: blocks }] });
const last = (conv) => summarizeConversation(conv).lastTurn;
t("araç: kullanılmadıysa 0 çağrı, 0 token", last(turn([{ type: "text", text: "Cevap" }])).calls === 0 && last(turn([{ type: "text", text: "Cevap" }])).tool === 0);
const used = last(turn([tool("tool_use"), tool("tool_result", "sonuç metni ".repeat(500)), { type: "text", text: "Cevap" }]));
t("araç: sonuç metni sayılır, cevaba karışmaz", used.calls === 1 && used.tool > 500 && used.out < 60, JSON.stringify(used));
t("araç: önceki turdaki arama bu cevaba yazılmaz", last({ chat_messages: [...turn([tool("tool_use")]).chat_messages, msg("human", "devam"), msg("assistant", "Tamam")] }).calls === 0);
t("araç: cevap yoksa ya da sohbet boşsa null (öğrenme yok)", last({ chat_messages: [msg("human", "soru")] }) === null && last({}) === null);
const parca = last({ chat_messages: [msg("human", "yap"), msg("assistant", "Birinci adım bitti."), { uuid: "b", sender: "assistant", content: [tool("server_tool_use"), tool("web_search_tool_result", "x ".repeat(900)), { type: "text", text: "İkinci adım bitti." }] }] });
t("araç: birkaç parçalı cevap tek tur sayılır, sunucu araçları da sayılır", parca.calls === 1 && parca.tool > 300 && parca.out >= 8, JSON.stringify(parca));
const web = last(turn([{ type: "tool_use", name: "web_search", input: { query: "x" } }, { type: "text", text: "Cevap" }]));
t("araç: web araması ayrıca işaretlenir (okunan sayfalar görünmez)", web.web === 1);

// ---------- 4) Özetlenen uzun sohbet ----------
const uzun = "Uzun bir açıklama metni. ".repeat(4000);
const eski = [msg("human", uzun), msg("assistant", uzun)], yeni = [msg("human", "Devam edelim"), msg("assistant", "Olur.")];
const bos = summarizeConversation({ chat_messages: [...eski, { uuid: "ö", sender: "assistant", content: [] }, ...yeni] });
t("özetlenen sohbet: özetten öncesi sayılmaz, özet payı eklenir", bos.compacted && bos.tokens.mid < 12_000 && bos.tokens.mid > 4000, `${bos.tokens.mid} token`);
const alan = summarizeConversation({ chat_messages: [...eski, msg("human", "Devam", { compaction_summary: [{ type: "text", text: "Kısa özet." }] }), msg("assistant", "Olur.")] });
t("özetlenen sohbet: özet metni geldiyse kendisi sayılır", alan.compacted && alan.tokens.mid < 200, `${alan.tokens.mid} token`);
const ret = summarizeConversation({ chat_messages: [...eski, msg("human", "Çok uzun"), { uuid: "r", sender: "assistant", content: [] }] });
t("reddedilen (boş) cevap özetleme sanılmaz", !ret.compacted && ret.tokens.mid > 20_000);

// ---------- 5) Araçla çalışan sohbette beklenti ----------
const turnsOf = (n, k) => Array.from({ length: n }, (_, i) => ({ at: i + 1, out: 900, tool: i < k ? 30_000 : 0, calls: i < k ? 8 : 0, web: 0 }));
t("araç geçmişi yoksa araç payı yok", toolFromTurns(turnsOf(5, 0)) === null && toolFromTurns(null) === null);
t("son turların hepsi araçlıysa pay yüksek", toolFromTurns(turnsOf(4, 4)).p > 0.9 && Math.round(toolFromTurns(turnsOf(4, 4)).median) === 30_000);
const fcOf = (turns) => forecastMessage({ promptTokens: { low: 40, mid: 50, high: 60 }, model: "Opus 5.6", effort: "medium", tier: "claude_pro", cls: { type: "code_fix", confidence: "high", complexity: 0.4 }, promo: false,
  history: { messages: 8, tokens: { low: 9e4, mid: 1e5, high: 1.1e5 }, lastActivityAt: NOW - 60000, replies: [900, 900, 900], turns }, now: NOW }).pct.session;
const [az, cok] = [fcOf(turnsOf(4, 0)), fcOf(turnsOf(4, 4))];
t("araçlı sohbette tahmin belirgin büyür", cok.mid > 2.5 * az.mid, `${az.mid.toFixed(2)} → ${cok.mid.toFixed(2)}`);

// Limit sıfırlaması (Anthropic'in verdiği tek seferlik sıfırlama): düşen yüzde "eksi harcama" diye öğrenilmez
const r = observe(emptyState(), { at: NOW, tier: "claude_pro", window: "session", delta: -48, cost: 30000, predicted: { low: 0.1, mid: 0.5, high: 2 }, type: "explain", outTokens: 500, outMuNoAdj: 6 });
t("limit sıfırlanınca ölçüm reddedilir, k bozulmaz", !r.accepted && r.reason === "negative" && !r.state.k.claude_pro);

console.log(fail ? `\n${fail} test başarısız` : "\nplan / geçmiş / araç testleri geçti");
process.exit(fail ? 1 : 0);
