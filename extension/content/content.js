// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// İçerik betiği: claude.ai sayfasında çalışır ve her şeyi birbirine bağlar.
//
//  sayfa ──(prompt, ekler, model, effort)──┐
//  sohbet API'si ──(geçmiş, son etkinlik)──┼─→ tahmin motoru ─→ panel
//  depo ──(kullanım, plan, kalibrasyon)────┘
//  sayfa kancası (inject/hook.js) ──(gönderim, cevap, message_limit)─→ kalibrasyon gözlemi
//
// Hiçbir metin cihazdan çıkmaz: tüm hesaplar burada, yerelde yapılır.

(() => {
  if (window.__tokenForecastLoaded) return;
  window.__tokenForecastLoaded = true;
  // Firefox, eklenti güncellenince yeni betiği açık sekmelere kendisi koyar: ölen betiğin hapı ve Tiko'su donmuş hâlde yanında kalırdı
  for (const e of document.querySelectorAll("[data-token-forecast], [data-token-forecast-tiko], #token-forecast-updated, #token-forecast-consent")) e.remove();

  // Eklenti güncellenince ya da kaldırılınca açık sayfadaki bu betik yetim kalır: depoya ve arka plana ulaşamaz.
  const BASE = chrome.runtime.getURL("");
  const alive = () => { try { return !!chrome.runtime?.id; } catch (_) { return false; } };

  // Karşılama sayfası sorar: eklenti bu sekmede çalışıyor mu? (kurulumdan önce açılmış sekmede çalışmaz)
  chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m?.type === "tab:ping") reply({ ok: true }); return false; });

  // Sağ altta duran küçük düğme (onay bekleniyor / eklenti güncellendi, sayfayı yenile)
  function chipButton(id, text, onClick) {
    const host = document.createElement("div");
    host.id = id;
    host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483646";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = '<style>button{font:650 13px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;background:#0d0e16;border:0;border-radius:99px;padding:11px 18px;cursor:pointer;box-shadow:0 0 0 1px rgba(255,255,255,.18),0 6px 18px rgba(13,14,22,.2);transition:background .15s;animation:in .32s cubic-bezier(.2,.9,.3,1.2)}button:hover{background:#1d4dff}button:focus-visible{outline:3px solid #7f9bff;outline-offset:2px}i{display:inline-block;width:9px;height:9px;border-radius:50%;background:#7f9bff;margin-right:9px}@keyframes in{from{opacity:0;transform:translateY(8px) scale(.96)}}@media (prefers-reduced-motion:reduce){button{animation:none;transition:none}}</style><button type="button"><i></i></button>';
    const b = root.querySelector("button");
    b.append(text);
    b.addEventListener("click", onClick);
    (document.body || document.documentElement).append(host);
    return host;
  }

  // Onay kapısı: kullanıcı karşılama sayfasında onay vermeden sayfada hiçbir şey okunmaz (lib/consent.js).
  const gate = async (start) => {
    const { isConsented } = await import(chrome.runtime.getURL("lib/consent.js"));
    const { consent, settings } = await chrome.storage.local.get(["consent", "settings"]);
    if (isConsented(consent)) { start(); return; }
    let chip = null;
    try {
      const { makeI18n } = await import(chrome.runtime.getURL("lib/i18n.js"));
      const I = await makeI18n(settings?.language || "auto");
      // Eklenti bu arada güncellendiyse düğme arka plana ulaşamaz: sayfayı yenilemek yeni sürümü yükler
      chip = chipButton("token-forecast-consent", I.t("consentChip"), () => { if (!alive()) { location.reload(); return; } try { chrome.runtime.sendMessage({ type: "consent:open" }); } catch (_) {} });
    } catch (_) {}
    const onCh = (ch, area) => {
      if (area !== "local" || !ch.consent || !isConsented(ch.consent.newValue)) return;
      chrome.storage.onChanged.removeListener(onCh);
      chip?.remove();
      start();
    };
    chrome.storage.onChanged.addListener(onCh);
  };

  gate(() => {

  // Sayfa kancası (inject/hook.js) onay gelene kadar uykudadır; buraya ancak onaydan sonra gelinir.
  const hookCmd = (cmd) => { try { window.postMessage({ __tokenForecastCmd: cmd }, location.origin); } catch (_) {} };
  hookCmd("enable");

  const L = {};
  // Düzenli işler: betik yetim kalınca (retire) hepsi durur
  let gone = false;
  const timers = [], every = (fn, ms) => timers.push(setInterval(() => { if (!gone) fn(); }, ms));
  const loading = (async () => {
    const mod = (p) => import(chrome.runtime.getURL(p));
    [L.usage, L.tokens, L.page, L.att, L.ctx, L.cls, L.fc, L.cal, L.conv, L.i18n, L.panel, L.adv, L.rep, L.learn, L.dom, L.eco, L.len] = await Promise.all([
      mod("lib/usage.js"), mod("lib/tokens.js"), mod("lib/page.js"), mod("lib/attachments.js"), mod("lib/context.js"),
      mod("lib/classify.js"), mod("lib/forecast.js"), mod("lib/calibrate.js"), mod("lib/conversation.js"),
      mod("lib/i18n.js"), mod("lib/panel.js"), mod("lib/advisor.js"), mod("lib/report.js"), mod("lib/learn.js"), mod("lib/domain.js"), mod("lib/eco.js"), mod("lib/length.js")
    ]);
    L.pill = await mod("lib/pill-mode.js").catch(() => null);
    // Tiko süs: yüklenemezse eklentinin geri kalanı etkilenmez
    [L.tiko, L.tikoState] = await Promise.all([mod("lib/tiko.js"), mod("lib/tiko-state.js")]).catch(() => [null, null]);
    // Sınıflandırıcı ve konu alanı ifadelerini boşta derlet; yoksa ilk tuş vuruşları ≈ 0,2 sn takılır (lib/warm.js)
    mod("lib/warm.js").then((w) => w.warmRegexes([...L.cls.warmList(), ...L.dom.warmList()])).catch(() => {});
  })().catch((e) => { console.debug("[Token Forecast] yüklenemedi", e); try { chrome.runtime.sendMessage({ type: "trace", step: "load:error", info: { message: String(e?.message || e).slice(0, 160) }, at: Date.now() }); } catch (_) {} });

  // ---------- Durum ----------
  const S = {
    settings: { language: "auto", thresholds: [50, 75, 90], notifications: true, panel: true, memory: "auto", advisor: true, effortAdvice: true, tips: true, explain: true, tiko: true, pillAuto: false },
    recPrefs: null, bannerHidden: null, pillOffset: null, tikoPark: null, tikoHintSeen: false,
    i18n: null, usage: null, usageMeta: null, tier: null, orgId: null, orgTried: false, calib: null,
    conv: { id: null, summary: null, fetchedAt: 0, error: null },
    activity: {}, // sohbet → son gönderim zamanı (bu cihazda görülen)
    pending: [], limbo: null, nextId: 1,
    snapshots: new Map(), // hook id → gönderim anındaki tahmin
    last: null
  };
  const store = chrome.storage.local;

  async function loadState() {
    const r = await store.get(["settings", "usage", "usageMeta", "tier", "orgId", "calib", "convActivity", "recPrefs", "lastSurprise", "learnPersonal", "pillOffset", "tikoPark", "tikoHintSeen", "usageHist", "sends"]);
    S.pillOffset = r.pillOffset || null;
    S.tikoPark = r.tikoPark || null; S.tikoHintSeen = !!r.tikoHintSeen;
    S.learnPersonal = r.learnPersonal || null;
    S.recPrefs = r.recPrefs || null;
    S.surprise = r.lastSurprise || null;
    S.settings = { ...S.settings, ...(r.settings || {}) };
    S.usageHist = r.usageHist || []; S.sends = r.sends || []; S.usage = r.usage || null; S.usageMeta = r.usageMeta || null; S.tier = r.tier || null; S.orgId = r.orgId || null;
    S.calib = L.cal.makeCalib(r.calib);
    S.activity = r.convActivity || {};
    S.i18n = await L.i18n.makeI18n(S.settings.language);
  }

  chrome.storage.onChanged.addListener(async (ch, area) => {
    if (area !== "local" || gone) return;
    await loading;
    if (ch.usage) S.usage = ch.usage.newValue || null;
    if (ch.usageHist) S.usageHist = ch.usageHist.newValue || [];
    if (ch.sends) S.sends = ch.sends.newValue || [];
    if (ch.usageMeta) S.usageMeta = ch.usageMeta.newValue || null;
    if (ch.tier) S.tier = ch.tier.newValue || null;
    if (ch.orgId) S.orgId = ch.orgId.newValue || null;
    if (ch.calib) S.calib = L.cal.makeCalib(ch.calib.newValue);
    if (ch.recPrefs) S.recPrefs = ch.recPrefs.newValue || null;
    if (ch.lastSurprise) S.surprise = ch.lastSurprise.newValue || null;
    if (ch.learnPersonal) { S.learnPersonal = ch.learnPersonal.newValue || null; memo = null; }
    if (ch.pillOffset) { S.pillOffset = ch.pillOffset.newValue || null; const cur = panel?.getOffset?.(); if (panel && JSON.stringify(cur) !== JSON.stringify(S.pillOffset)) panel.setOffset(S.pillOffset); }
    if (ch.tikoPark) { S.tikoPark = ch.tikoPark.newValue || null; if (JSON.stringify(S.tikoPark) !== tikoParkSaved) { tikoParkSaved = JSON.stringify(S.tikoPark); tiko?.setPark(S.tikoPark); } }
    if (ch.tikoHintSeen) { S.tikoHintSeen = !!ch.tikoHintSeen.newValue; tiko?.setHintSeen(S.tikoHintSeen); }
    if (ch.settings) {
      S.settings = { ...S.settings, ...(ch.settings.newValue || {}) };
      S.i18n = await L.i18n.makeI18n(S.settings.language);
    }
    schedule(50);
  });

  const send = (msg) => new Promise((res) => {
    try { chrome.runtime.sendMessage(msg, (r) => { void chrome.runtime.lastError; res(r); }); } catch (_) { res(null); }
  });

  // Tanı günlüğü: ölçüm hattının her adımını kaydeder (yalnızca adım adları ve sayılar; metin yok).
  const trace = (step, info) => send({ type: "trace", step, info: info || null, at: Date.now() });

  // ---------- Kullanım (adım 3) ----------
  const ORG_TTL_MS = 6 * 3600e3;
  let orgRun = null; // aynı anda gelen çağrılar tek okumayı paylaşır
  const ensureOrg = () => (orgRun ||= readOrg().finally(() => { orgRun = null; }));
  async function readOrg() {
    // Depodaki plan sonsuza kadar geçerli değildir (yükseltme, süre bitimi, başka hesap): her sayfa açılışında ve
    // 6 saatte bir yeniden okunur; sayfa başka bir kuruluş kullanıyorsa hemen.
    const active = L.page.activeOrgId();
    const other = !!active && active !== S.orgId && active !== S.orgUnlisted;
    if (S.orgId && S.tier && !other && Date.now() - (S.orgReadAt || 0) < ORG_TTL_MS) return S.orgId;
    try {
      const o = await L.usage.fetchOrg(fetch, { activeId: active, keepId: S.orgId });
      // Plan tanınmadıysa (null) aynı kuruluşun eski değeri silinmez; kuruluş değiştiyse eski plan taşınmaz.
      // S.tier boş kalırsa tahmin "okunamadı" olur
      if (o.tier || o.orgId !== S.orgId) S.tier = o.tier;
      S.orgId = o.orgId; S.orgReadAt = Date.now();
      S.orgUnlisted = active && active !== o.orgId ? active : null; // listede olmayan kimlik için her seferinde sorma
      await send({ type: "org:set", orgId: o.orgId, tier: o.tier });
      return S.orgId;
    } catch (e) {
      if (S.orgId && S.tier) return S.orgId; // yeniden okuma başarısız: bilinen değerle devam, sonraki çağrıda yine dene
      throw e;
    } finally {
      // Deneme bitti (başarılı ya da değil): plan hâlâ yoksa artık "yükleniyor" değil "okunamadı"
      if (!S.orgTried) { S.orgTried = true; schedule(0); }
    }
  }
  async function readUsageNow() {
    const orgId = await ensureOrg(), at = Date.now();
    const raw = await L.usage.fetchRawUsage(orgId);
    send({ type: "usage:report", raw, orgId, tier: S.tier, at });
    return L.usage.normalizeUsage(raw);
  }
  async function periodicUsage() {
    try { await loading; await readUsageNow(); } catch (e) { console.debug("[Token Forecast] kullanım:", e?.message || e); }
  }
  every(() => document.visibilityState === "visible" && periodicUsage(), 5 * 60 * 1000);

  // ---------- Sohbet verisi ----------
  // Okunamazsa kendiliğinden yeniden denenir. Eskiden tek bir ağ hatası, bir sonraki mesaja kadar "geçmiş eksik" demekti.
  const CONV_RETRY_MS = [12_000, 40_000, 120_000], CONV_STALE_MS = 5 * 60000;
  let convTimer = null;
  function refreshConversation(delay = 0, tries = 0) {
    clearTimeout(convTimer);
    if (gone) return;
    convTimer = setTimeout(async () => {
      const id = L.conv.conversationIdFromPath();
      if (!id) { S.conv = { id: null, summary: null, fetchedAt: 0, error: null }; schedule(0); return; }
      try {
        const orgId = await ensureOrg();
        const json = await L.conv.fetchConversation(orgId, id);
        await L.conv.warmConversation(json, opts());
        if (L.conv.conversationIdFromPath() !== id || gone) return; // bu arada sayfa değişti
        S.conv = { id, summary: L.conv.summarizeConversation(json, opts()), fetchedAt: Date.now(), error: null };
      } catch (e) {
        if (L.conv.conversationIdFromPath() !== id) return;
        // Bu sohbetin daha önce okunmuş özeti varsa silinmez: biraz eski bir geçmiş, hiç geçmiş olmamasından iyidir
        S.conv = { id, summary: S.conv.id === id ? S.conv.summary : null, fetchedAt: Date.now(), error: String(e?.message || e) };
        if (tries < CONV_RETRY_MS.length) refreshConversation(CONV_RETRY_MS[tries], tries + 1);
      }
      schedule(0);
    }, delay);
  }
  // Sekmeye dönülünce: sohbet başka bir cihazda sürmüş olabilir ya da son okuma başarısızdı
  function revisitConversation() {
    if (gone || document.hidden || !L.conv || DOMW.pending) return;
    const id = L.conv.conversationIdFromPath();
    if (id && S.conv.id === id && (S.conv.error || Date.now() - S.conv.fetchedAt > CONV_STALE_MS)) refreshConversation(0);
  }
  document.addEventListener("visibilitychange", revisitConversation);
  // Az önce biten cevap (sohbet verisinden): gerçek uzunluğu (dosya/artifact içeriği dahil) ve araçların okuduğu miktar.
  // Sayfadaki metinde bunlar görünmez. Okunamazsa null: sayfadaki metin ve beklenen araç payı kullanılır.
  async function finishedTurn(snap) {
    const id = snap?.conv;
    if (!id || L.conv.conversationIdFromPath() !== id) return null;
    try {
      const json = await L.conv.fetchConversation(await ensureOrg(), id);
      await L.conv.warmConversation(json, opts());
      const summary = L.conv.summarizeConversation(json, opts());
      if (L.conv.conversationIdFromPath() === id) { S.conv = { id, summary, fetchedAt: Date.now(), error: null }; schedule(0); }
      const x = summary.lastTurn; // cevabın bütün parçaları (araç adımları dahil)
      return x && x.out > 0 && x.at && x.at > (snap.prevTurnAt || 0) ? x : null;
    } catch (_) { return null; }
  }
  let lastPath = location.pathname;
  every(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      S.pending = []; S.limbo = null;
      refreshConversation(400);
    }
  }, 700);

  const opts = () => ({ fallbackTr: S.i18n?.lang === "tr" ? 0.5 : 0 });

  // ---------- Ekler (adım 4) ----------
  const PASTE_ATTACH_CHARS = 2000;
  async function addFiles(files) {
    if (!files?.length || gone) return;
    await loading;
    for (const file of files) {
      const item = { id: S.nextId++, name: file.name || "", status: "analyzing", low: 0, mid: 0, high: 0, addedAt: Date.now() };
      S.pending.push(item);
      schedule(50);
      L.att.analyzeFile(file, opts()).then((r) => {
        Object.assign(item, r, { status: "done", mid: r.mid ?? Math.round(Math.sqrt(Math.max(1, r.low) * Math.max(1, r.high))) });
        schedule(50);
      }, () => { item.status = "done"; item.failed = true; schedule(50); }); // "inceleniyor…" sonsuza kadar kalmasın
    }
  }
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el instanceof HTMLInputElement && el.type === "file") addFiles([...el.files]);
  }, true);
  document.addEventListener("drop", (e) => {
    const files = [...(e.dataTransfer?.files || [])];
    if (files.length) addFiles(files);
  }, true);
  document.addEventListener("paste", async (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) { addFiles(files); return; }
    const text = e.clipboardData?.getData("text/plain") || "";
    if (text.length >= PASTE_ATTACH_CHARS) {
      await loading;
      const r = L.att.analyzePastedText(text, opts());
      S.pending.push({ id: S.nextId++, ...r, mid: Math.round((r.low + r.high) / 2), status: "done", pastedHead: text.slice(0, 60), addedAt: Date.now() });
    }
    schedule(300);
  }, true);

  function reconcileAttachments(chipCount, promptText) {
    S.pending = S.pending.filter((p) => !(p.kind === "pasted" && p.pastedHead && promptText.includes(p.pastedHead.slice(0, 40))));
    const settled = S.pending.filter((p) => Date.now() - p.addedAt > 1500);
    if (chipCount >= S.pending.length || settled.length === 0) return;
    if (chipCount === 0) { S.pending = []; return; }
    const composerText = L.page.getComposer()?.innerText || "";
    const byName = S.pending.filter((p) => p.name && composerText.includes(p.name.slice(0, 12)));
    S.pending = byName.length === chipCount ? byName : S.pending.slice(-chipCount);
  }

  // ---------- Hesap ----------
  let domHistCache = { key: "", est: null, count: 0 };
  function domHistory() {
    const h = L.page.readHistory();
    const all = [...h.user, ...h.assistant];
    const key = all.length + ":" + all.reduce((s, x) => s + x.length, 0);
    if (key !== domHistCache.key) domHistCache = { key, est: L.tokens.estimateConversation(all, opts()), count: all.length, replies: h.assistant.slice(-6).map((x) => L.tokens.estimateTokens(x, opts()).mid).filter((x) => x > 0) };
    return domHistCache;
  }

  function historyInput() {
    const id = L.conv.conversationIdFromPath();
    const local = id ? S.activity[id] || null : null;
    const s = id && S.conv.id === id ? S.conv.summary : null;
    // API cevabı kullanılabilir mi? Biçim değişirse mesaj listesi boş ya da metinsiz gelir (0 token): o zaman
    // geçmişi sessizce "yok" saymak yerine sayfadan okuruz.
    if (s && s.messages > 0 && s.tokens?.high > 0) {
      return { source: "api", messages: s.messages, tokens: s.tokens, lastActivityAt: Math.max(s.lastActivityAt || 0, local || 0) || null, files: s.files, model: s.model, replies: s.replies || [], turns: s.turns || [] };
    }
    const d = domHistory();
    // Sohbet API'si denendi ama okunamadı (hata ya da boş cevap) ve sayfada mesaj var: sayfadaki mesajlar sayılır.
    // claude.ai uzun sohbetlerde eski mesajları sayfadan kaldırdığı için bu sayı EKSİK olabilir → kullanıcıya söylenir.
    // (Yeni açılmış sohbette API bir an boş dönebilir: yalnızca hata varsa ya da sayfada 3+ mesaj varken uyar.)
    const tried = !!id && S.conv.id === id && S.conv.fetchedAt > 0;
    return { source: "dom", partial: tried && d.count > 0 && (!!S.conv.error || d.count >= 3), messages: d.count, tokens: d.est || { low: 0, mid: 0, high: 0 }, lastActivityAt: local, files: 0, model: s?.model || null, replies: d.replies || [] };
  }

  let memo = null;
  // given: { text } → mesaj kutusu yerine bu metin (sayfada görünen, kutudan gelmeyen gönderim: düzenlenip yeniden gönderilen
  // mesaj gibi). O zaman taslağa ait hiçbir şey (ekler, taslak izi, son tahmin) okunmaz ve değiştirilmez.
  function compute(given = null) {
    if (!S.i18n || !S.calib) return null;
    if (!L.page.isConversationPage()) return null;
    const prompt = given ? { found: true, text: String(given.text || "").trim() } : L.page.readPrompt();
    if (!given) reconcileAttachments(L.page.readAttachments().count, prompt.text);
    const pending = given ? [] : S.pending;
    const attKey = pending.map((p) => `${p.id}:${p.status}`).join(",");
    // Metin ve ekler değişmediyse token sayımı ve sınıflandırma tekrarlanmaz
    let m = given ? null : memo;
    if (!m || m.text !== prompt.text || m.attKey !== attKey || m.lang !== S.i18n.lang) {
      let cls0 = L.cls.classify(prompt.text, { attachments: pending, personal: S.learnPersonal });
      // Mesaj Türkçe ya da İngilizce değilse iş türü ve alan tespiti güvenilmez: nötr varsayım kullan, öneri gösterme
      const langLimited = ["other", "cyrillic", "cjk"].includes(L.tokens.textLanguage(prompt.text));
      let dom0 = L.dom.detectDomain(prompt.text, cls0);
      if (langLimited) { cls0 = { ...cls0, type: "explain", confidence: "low", complexity: Math.min(cls0.complexity || 0, 0.15), langLimited: true }; dom0 = { domain: "general" }; }
      m = {
        text: prompt.text, attKey, lang: S.i18n.lang,
        pt: L.tokens.estimateTokens(prompt.text, opts()),
        cls: cls0,
        dom: dom0
      };
      m.len = L.len.lengthFeatures(prompt.text, cls0, { promptTokens: m.pt });
      if (!given) memo = m;
    }
    const pt = m.pt, cls = m.cls, dom = m.dom;
    const analyzing = pending.some((x) => x.status === "analyzing");
    let hist = historyInput();
    // Model: önce sayfadaki seçici; okunamazsa sohbetin kendi modeli (API). İkisi de yoksa bir model VARSAYILMAZ:
    // yanlış ağırlıkla hesaplanmış sayı göstermek (ve kalibrasyona yazmak) hiç göstermemekten kötüdür.
    const pageModel = L.page.detectModel();
    const convModel = !pageModel && hist.model && L.fc.resolveModel(hist.model).info ? hist.model : null;
    const model = pageModel || convModel;
    // Görsel ve PDF boyutu gerçek tokendır (belgedeki formül); motor tahmini token bekler ve modelin katsayısıyla çarpar (forecast.js tokenFactor)
    const tf = L.fc.tokenFactor(L.fc.resolveModel(model).info), att = L.tokens.sumRanges(...pending.map((x) => (x.kind === "image" || x.kind === "pdf" ? { low: x.low / tf, mid: x.mid / tf, high: x.high / tf } : x)));
    const modelSeen = pageModel; // su/enerji taslak izi yalnızca sayfadan okunan modelle tutulur
    const effort = L.page.detectEffort();
    // Plan henüz hiç denenmediyse (sayfa yeni açıldı) bekle; denendi ve yoksa "okunamadı"
    if (!S.tier && !S.orgTried) return null;
    const unread = [];
    if (!model || !L.fc.resolveModel(model).info) unread.push("model");
    if (!S.tier) unread.push("plan");
    const tier = S.tier || "claude_pro";
    // Kullanım: yenilenme zamanı geçmiş pencere ya da bayat veri gösterilmez (lib/usage.js liveUsage)
    const usage = L.usage.liveUsage(S.usage, S.usageMeta);
    const usageLost = !!S.usage && !usage;
    const memoryOn = S.settings.memory === "auto" ? true : !!S.settings.memory;
    const cap = L.fc.capHistory(hist.tokens, model, memoryOn);
    hist = { ...hist, tokens: cap.tokens, capped: cap.capped };
    const input = { promptTokens: pt, attachmentTokens: att, history: hist, model, effort, tier, cls, calib: S.calib, memoryOn, len: L.len.withReplies(m.len, hist.replies) };
    const fc = L.fc.forecastMessage(input);
    const fit = L.fc.fitCheck(fc, usage);
    // Yalnızca haftalık limiti olan hesap (doğrulanmış Ultra): gösterilen yüzdeler haftalık limite göre. Ölçüm r.fc'yi kullanır.
    const weeklyOnly = tier === "claude_max_20x" && !!S.usage && !S.usage.fiveHour && !!usage?.sevenDay;
    const view = weeklyOnly ? { ...fc, pct: { session: fc.pct.weekly, weekly: fc.pct.weekly } } : fc;
    const rec = L.fc.recommendModel(fc, L.cls.recommendTier(cls), input);
    // Pencereye indirilmiş geçmiş (claude.ai eskiyi özetler) tek başına "sığmaz" dedirtmez: alt sınıra katılmaz
    const ctxLevel = L.ctx.contextLevel({ low: fc.context.usedLow - (hist.capped ? hist.tokens.low * fc.tokenFactor : 0), high: fc.context.used }, fc.context.window);
    const empty = !prompt.text && !pending.length;
    let adv = null;
    try {
      adv = L.adv.advise({ cls, dom, fc: view, currentModel: model, effort: fc.effort, effortAssumed: fc.effortAssumed,
        historyTokens: hist.tokens?.mid || 0, cacheWarm: fc.cache === "warm",
        attachmentTokens: att.mid || 0, prefs: S.recPrefs, analyzing, emptyPrompt: empty });
    } catch (e) { console.debug("[Token Forecast] öneri", e); }
    if (cls.langLimited || unread.length) adv = null; // bu dilde (ya da model/plan okunamadıysa) öneri yok
    if (adv && S.settings.effortAdvice === false) adv = { ...adv, effort: null }; // effort önerisi kapalı
    // Fable seçiliyken ve claude.ai Fable'a özel haftalık pencere döndürüyorsa (yoksa null: hiçbir şey gösterilmez)
    const fam = L.fc.resolveModel(model).info?.family;
    const fw = fam === "fable" ? L.usage.familyWindow(usage, "fable") : null;
    const fableShare = fw ? { pct: fw.pct, resetsAt: fw.resetsAt, near: fw.pct >= L.usage.FAMILY_SHARE_WARN_PCT } : null;
    // Taslak izi ("kurtarılan su ve enerji" için, lib/eco.js): mesaj kutusu doluyken sayfadan ilk okunan ayar
    // (model + effort) ve bu taslakta "daha hafif model / daha düşük effort" önerisi gösterildi mi. Metin tutulmaz.
    if (given) { /* taslak değil */ }
    else if (empty) S.draft = null;
    else if (modelSeen && fam) {
      const d0 = (S.draft ||= { model, tier: fam, effort: fc.effort, effRead: !fc.effortAssumed, save: false, lower: false });
      const ef = adv?.effort;
      const shown = S.settings.panel !== false, modelAdv = shown && S.settings.advisor !== false;
      if (adv?.kind === "save" && modelAdv) d0.save = true;
      if (shown && (ef?.kind === "lower" || (ef?.kind === "with_switch" && modelAdv && L.eco.effortBelow(ef.to, d0.effort)))) d0.lower = true;
    }
    const draft = !given && S.draft && modelSeen ? { ...S.draft } : null;
    const r = { at: Date.now(), prompt, pt, att, analyzing, hist, cls, dom, input, fc, view, weeklyOnly, fit, rec, ctxLevel, adv, empty, langLimited: !!cls.langLimited, fableShare,
      unread, usage, usageLost, modelFrom: pageModel ? "page" : convModel ? "chat" : null, draft };
    if (given) return r;
    S.last = r;
    window.__tokenForecastLast = r;
    if (!unread.length) rememberContext(model, effort, tier);
    return r;
  }

  let ctxSavedAt = 0, ctxSaved = "";
  function rememberContext(model, effort, tier) {
    const k = `${model}|${effort}|${tier}`;
    if (k === ctxSaved && Date.now() - ctxSavedAt < 60000) return;
    ctxSaved = k; ctxSavedAt = Date.now();
    store.set({ lastContext: { model, effort, tier, at: Date.now(), memoryOn: S.settings.memory !== false } });
  }

  // ---------- Panel görünümü ----------
  let panel = null;
  // Model ya da plan okunamadı: sayı yok, neyin okunamadığı yazar (yanlış sayı göstermektense)
  function unreadVM(r) {
    const { t } = S.i18n;
    const used = (r.weeklyOnly ? r.usage?.sevenDay : r.usage?.fiveHour)?.pct ?? null;
    const warnings = r.unread.map((k) => ({ sev: "crit", text: t(k === "model" ? "unreadModel" : "unreadPlan") + " " + t("unreadHint") }));
    if (r.usageLost) warnings.push({ sev: "warn", text: t("usageUnread") });
    return {
      level: "crit", unread: true,
      head: t("pillUnread"), sub: r.unread.map((k) => t(k === "model" ? "rowModel" : "rowPlan")).join(" · "),
      title: t("extName"), cardTitle: t("cardTitle"), big: t("pillUnread"), bigSub: "",
      bar: used !== null ? { used, est: 0, ...dotLegend(used, 0, r.weeklyOnly) } : null,
      warnings, rows: [], detail: [], foot: "", breakdown: null,
      closeLabel: t("close"), moreLabel: t("moreDetails"), dragTitle: t("pillDragTitle"), resetLabel: t("pillReset")
    };
  }
  // Kartın nokta alanının açıklaması: harcanan / bu mesaj / kalan (100 nokta = 5 saatlik limit)
  function dotLegend(used, est, weekly = false) {
    const { t, pct } = S.i18n;
    const legend = [{ k: "u", text: t("dotUsed", [pct(used)]) }];
    if (est > 0) legend.push({ k: "m", text: t("dotMsg", [pct(est)]) });
    const over = est > 0 ? used + est - 100 : 0; // limitin dışında kalan kısım: ayrı, kırmızı satır
    legend.push(over > 0 ? { k: "o", text: t("dotOver", [pct(over)]) } : { k: "f", text: t("dotFree", [pct(Math.max(0, 100 - used - est))]) });
    return { legend, over, key: t(weekly ? "dotKeyW" : "dotKey") };
  }
  function viewModel(r) {
    if (r.unread.length) return unreadVM(r);
    const { t, num, pct } = S.i18n;
    const fc = r.view, W = r.weeklyOnly ? "W" : ""; // W: haftalık metinler (pillSubW …)
    const sess = fc.pct.session, week = fc.pct.weekly;
    const range = (p) => (p.high < 0.1 ? t("lessThan", [pct(0.1)]) : `${pct(p.low)}–${pct(p.high)}`);
    const upTo = (p) => (p.high < 0.1 ? t("lessThan", [pct(0.1)]) : t("upTo", [pct(p.high)])); // %90 olasılıkla bunu aşmaz
    const warnings = [];

    // 1) Sığar mı?
    for (const w of r.fit.windows) {
      if (w.status === "ok") continue;
      const name = w.window === "session" ? t("sessionLimit") : t("weeklyLimit");
      const when = w.resetsAt ? t("resetsIn", [L.i18n.duration(t, w.resetsAt - Date.now()), L.i18n.clock(w.resetsAt, S.i18n.locale)]) : "";
      warnings.push({ sev: w.status === "no" ? "crit" : "warn", text: t(w.status === "no" ? "warnNoFit" : "warnMaybeFit", [name, pct(w.remaining)]) + (when ? " " + when + "." : "") });
    }
    // 2) Bağlam penceresi
    if (r.ctxLevel.level !== "ok") {
      const big = S.pending.some((p) => p.high > 100_000);
      warnings.push({ sev: r.ctxLevel.level === "over" ? "crit" : "warn", text: t(r.ctxLevel.level === "over" ? "ctxOver" : "ctxNear") + (big && S.tier !== "claude_free" ? " " + t("ctxWorkspace") : "") });
    }
    // 2b) Okunamayan girdiler: kullanım yüzdesi ve sohbet geçmişi
    if (r.usageLost) warnings.push({ sev: "warn", text: t("usageUnread") });
    if (r.hist.partial && !r.empty) warnings.push({ sev: "warn", text: t("histPartial") });
    for (const it of S.pending) {
      if (it.detail?.tooLarge) warnings.push({ sev: "crit", text: t("pdfTooLarge") });
      else if (it.detail?.textOnly) warnings.push({ sev: "info", text: t("pdfTextOnly") });
    }
    // 3) Önbellek ve sohbet ipuçları (Ayarlar → "İpuçları"; kapalıysa gösterilmez)
    const tipsOn = S.settings.tips !== false;
    const histMid = r.hist.tokens.mid || 0;
    if (!tipsOn) { /* ipuçları kapalı */ } else if (fc.cache === "cold" && histMid > 5000) {
      warnings.push({ sev: "warn", text: t("warnCacheCold", [String(Math.round(fc.minutesSince)), num(histMid)]) });
    } else if (fc.cache === "unknown" && histMid > 20000) {
      warnings.push({ sev: "info", text: t("warnCacheUnknown", [num(histMid)]) });
    }
    if (tipsOn && histMid > 150_000) warnings.push({ sev: "info", text: t("tipNewChat", [num(histMid)]) });
    // 3b) Devir özeti: uzun sohbette yeni sohbete geçmek için Claude'dan kısa özet iste (metin yerelde kopyalanır)
    if (tipsOn && histMid > 60_000 && !r.empty) {
      warnings.push({ sev: "tip", text: t(fc.cache === "warm" ? "tipHandoffWarm" : "tipHandoff", [num(histMid)]), action: { label: t("btnHandoff"), copy: t("handoffPrompt"), done: t("hCopied") } });
    }
    // 4) Yoğun saat
    if (tipsOn && fc.peak) {
      // Yoğun saatler hafta içi 05:00–11:00 Pasifik; kullanıcının yerel saatine çevrilir
      const pw = L.fc.peakWindow();
      const d0 = new Date(pw.start), d1 = new Date(pw.end);
      const hm = (d) => d.toLocaleTimeString(S.i18n.locale, { hour: "2-digit", minute: "2-digit" });
      const leftMs = pw.end - Date.now();
      warnings.push({ sev: "info", text: t("warnPeak", [hm(d0), hm(d1)]) + (leftMs > 0 ? " " + t("peakLeft", [L.i18n.duration(t, leftMs)]) : "") });
    }
    // 4a) Süreli kampanya (tatil 2026: kullanım limitten yarı düşer): tahmine katıldığını söyle
    if (tipsOn && fc.promo) warnings.push({ sev: "info", text: t("promoHalf", [new Date(fc.promo.to).toLocaleString(S.i18n.locale, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })]) });
    // 4b) Son mesaj beklenenden çok fazla harcadıysa nedenini açıkla (30 dk gösterilir)
    const sp = S.surprise;
    if (S.settings.explain !== false && sp && Date.now() - sp.at < 30 * 60000) {
      const why = (sp.reasons || []).map((k) => t(`cr_${k}`)).filter(Boolean).join("; ");
      warnings.push({ sev: "warn", text: t("warnSurprise", [pct(sp.d), `${pct(sp.lo)}–${pct(sp.hi)}`, why]) });
    }
    if (r.langLimited && !r.empty) warnings.push({ sev: "info", text: t("warnLangLimited") });
    // 5) Model ve effort önerisi. Fable payı dolmak üzereyse uyarı her zaman görünür (limit uyarısı sayılır).
    const fs = r.fableShare;
    if (fs?.near) warnings.push({ sev: fs.pct >= 100 ? "crit" : "warn", text: t("fableShareNear", [pct(fs.pct), L.fc.RECOMMEND_LABEL.opus]) });
    const a = r.adv;
    const modelAdvOn = S.settings.advisor !== false;
    if (!modelAdvOn) { /* model önerisi kapalı */ }
    else if (a?.kind === "save") warnings.push({ sev: "tip", text: t("advSave", [a.suggested]) + " · " + t("advSaveDetail", [pct(a.curPct), a.suggested, pct(a.sugPct), String(Math.round(a.savingFrac * 100))]) });
    else if (a?.kind === "save_next") warnings.push({ sev: "info", text: t("advSaveNext", [a.suggested]) });
    else if (a?.kind === "upgrade") warnings.push({ sev: "info", text: t("advUpgrade", [a.current, a.suggested]) });
    // Aynı ailenin daha yeni, daha pahalı olmayan sürümü (Opus 5.5 → Opus 5.6)
    const nw = tipsOn && modelAdvOn && a?.kind === "ok" && !r.empty ? L.adv.newerModel(fc.model) : null;
    if (nw) warnings.push({ sev: "info", text: t("advNewer", [nw.from, nw.to]) });
    const ef = a?.effort;
    if (ef?.kind === "lower") warnings.push({ sev: "tip", text: t("effLowerX", [t(`eff_${ef.to}`), ef.savedPct > 0 ? pct(ef.savedPct) : "–"]) + (ef.assumed ? " " + t("effAssumedNote", [t(`eff_${ef.from}`)]) : "") });
    else if (ef?.kind === "raise") warnings.push({ sev: "info", text: t("effRaiseX", [t(`eff_${ef.to}`)]) });

    const level = warnings.some((w) => w.sev === "crit") ? "crit" : warnings.some((w) => w.sev === "warn") ? "warn" : "ok";
    const used = (r.weeklyOnly ? r.usage?.sevenDay : r.usage?.fiveHour)?.pct ?? null;
    const typeName = t(`type_${r.cls.type}`);
    const conf = t(fc.confidence === "high" ? "confidenceHigh" : fc.confidence === "medium" ? "confidenceMedium" : "confidenceLow");
    const tokRange = (x) => (Math.round(x.low) === Math.round(x.high) ? num(x.high * fc.tokenFactor) : `${num(x.low * fc.tokenFactor)}–${num(x.high * fc.tokenFactor)}`);
    const inTokens = { low: r.pt.low + r.att.low, high: r.pt.high + r.att.high };

    const rows = [
      r.weeklyOnly ? null : [t("rowWeekly"), range(week)],
      [t("rowType"), r.langLimited ? t("typeNA") : `${typeName} · ${conf}`],
      ...(r.langLimited ? [] : [[t("rowDomain"), domainLabel(r.dom)]]),
      [t("rowModel"), `${fc.model ? S.i18n.t("modelName", [cap(fc.model)]) : "?"}${r.modelFrom === "chat" ? " " + t("modelFromChat") : ""}${fc.modelApprox ? " " + t("modelApproxMark") : ""}${fc.effort !== "auto" ? " · " + t(`effort_${fc.effort}`) + (fc.effortAssumed ? " " + t("effDefaultMark") : "") : ""}`],
      [t("rowInput"), tokRange(inTokens) + " " + t("dbgTokens")],
      [t("rowOutput"), `${num(fc.output.low * fc.tokenFactor)}–${num(fc.output.high * fc.tokenFactor)} ${t("dbgTokens")}`]
    ];
    const fableRow = fs ? [[t("rowFableShare"), pct(fs.pct)]] : [];
    const detail = [];
    if (r.att.high > 0 || r.analyzing) detail.push([t("dbgAttachments"), r.analyzing ? t("dbgAnalyzing") : `${S.pending.length} · ${tokRange(r.att)}`]);
    if (r.hist.messages) {
      detail.push([t("dbgHistory"), `${t("dbgMessages", [String(r.hist.messages)])} · ${tokRange(r.hist.tokens)}`]);
      const left = fc.cache === "warm" && fc.minutesSince !== null ? Math.max(1, Math.round(60 - fc.minutesSince)) : null;
      detail.push([t("rowCache"), left !== null ? t("cacheWarmLeft", [String(left)]) : fc.cache === "cold" && fc.minutesSince !== null ? t("cacheColdAgo", [L.i18n.duration(t, fc.minutesSince * 60000)]) : t(`cache_${fc.cache}`)]);
    }
    detail.push([t("rowContext"), `${pct(100 * r.ctxLevel.highPct)} / ${num(fc.context.window / 1000)}K`]);
    const cs = S.calib.summary();
    const foot = cs.measurements >= 3
      ? t("footCalibrated", [String(cs.measurements), cs.inRangePct === null ? "–" : String(cs.inRangePct)])
      : t("footLearning");

    return {
      level,
      head: r.empty ? t("pillIdle") : `≈ ${pct(sess.mid)}`,
      sub: r.empty ? [used !== null ? (W ? `${t("weeklyLimit")}: ${pct(used)}` : t("pillUsed", [pct(used)])) : "", fs ? t("fableSharePill", [pct(fs.pct)]) : ""].filter(Boolean).join(" · ") : `${upTo(sess)} · ${t("pillSub" + W)}`,
      title: t("extName"),
      cardTitle: r.empty ? t(W ? "weeklyLimit" : "sessionLimit") : t("cardTitle"),
      big: r.empty ? (used !== null ? pct(used) : "–") : `≈ ${pct(sess.mid)}`,
      bigSub: r.empty ? t("cardIdleSub" + W) : t("cardSub" + W, [range(sess)]),
      bar: used !== null ? { used, est: r.empty ? 0 : sess.mid, ...dotLegend(used, r.empty ? 0 : sess.mid, r.weeklyOnly) } : null,
      warnings, rows: (r.empty ? rows.slice(0, 1).concat(fableRow, rows.slice(3, 4)) : rows.slice(0, 1).concat(fableRow, rows.slice(1))).filter(Boolean), detail, foot,
      breakdown: r.empty ? null : {
        label: t("bdTitle"),
        parts: ["output", "thinking", "input", "history", "tool"].map((k) => ({ key: k, share: fc.breakdown?.[k] || 0, label: t(`bd_${k}`), pctText: t("pct", [String(Math.round(100 * (fc.breakdown?.[k] || 0)))]) })).filter((p) => p.share >= 0.005)
      },
      closeLabel: t("close"),
      moreLabel: t("moreDetails"),
      dragTitle: t("pillDragTitle"),
      resetLabel: t("pillReset")
    };
  }
  const cap = (s) => String(s).replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  // "Bilim · Fizik" (+ ikinci alan)
  function domainLabel(d) {
    const { t } = S.i18n;
    if (!d || d.domain === "general") return t("dom_general");
    let s = t(`dom_${d.domain}`) + (d.sub ? " · " + t(`sub_${d.domain}_${d.sub}`) : "");
    if (d.second) s += " + " + t(`dom_${d.second}`);
    return s;
  }

  // ---------- Model + effort önerisi bildirimi ----------
  const advKey = (a) => `${a.type}|${a.kind}|${a.tier}|${a.curTier}|${a.effort?.kind || ""}|${a.effort?.to || ""}`;
  function bannerVM(r) {
    const a = r.adv;
    if (!a || S.settings.advisor === false || r.empty) return null;
    if (S.bannerHidden && S.bannerHidden === advKey(a)) return null;
    const { t, pct, num } = S.i18n;
    const ef = a.effort || null;
    const effName = (l) => t(`eff_${l}`);
    let tone = { save: "save", save_next: "next", upgrade: "up", ok: "ok" }[a.kind];
    let icon = { save: "↓", save_next: "i", upgrade: "↑", ok: "✓" }[a.kind];
    let title, detail = "", target = a.kind === "ok" ? null : "model";
    if (a.kind === "save") { title = t("advSave", [a.suggested]); detail = t("advSaveDetail", [pct(a.curPct), a.suggested, pct(a.sugPct), String(Math.round(a.savingFrac * 100))]); }
    else if (a.kind === "save_next") { title = t("advSaveNext", [a.suggested]); detail = t("advSaveNextDetail", [num(a.switchExtraTokens), a.suggested]); }
    else if (a.kind === "upgrade") { title = t("advUpgrade", [a.current, a.suggested]); detail = t("advUpgradeDetail", [a.suggested, (1 + a.extraFrac).toFixed(1).replace(/\.0$/, ""), a.current]); }
    else { title = t("advOk", [a.current]); detail = a.tinySaving ? t("advOkTiny", [a.tinySaving.model, pct(a.tinySaving.savedPct)]) : ""; }
    // Effort: model uygunsa effort önerisi başlığa çıkar; model değişecekse önerilen effort başlığa eklenir
    if (ef?.kind === "with_switch") title += " · " + t("advEffWith", [effName(ef.to)]);
    else if (a.kind === "ok" && ef?.kind === "lower") {
      tone = "save"; icon = "↓"; target = "effort";
      title = t("advEffLowerTitle", [effName(ef.to), ef.savedPct > 0 ? pct(ef.savedPct) : "–"]);
      detail = t("advEffLowerDetail", [effName(ef.from) + (ef.assumed ? " " + t("effDefaultMark") : ""), effName(ef.to), ef.saving != null ? String(Math.round(ef.saving * 100)) : "–"]);
    } else if (a.kind === "ok" && ef?.kind === "raise") {
      tone = "up"; icon = "↑"; target = "effort";
      title = t("advEffRaiseTitle", [effName(ef.to)]);
      detail = t("advEffRaiseDetail", [effName(ef.from) + (ef.assumed ? " " + t("effDefaultMark") : ""), effName(ef.to), ef.extra != null ? String(Math.round(ef.extra * 100)) : "–"]);
    } else if (a.kind === "ok" && ef?.kind === "ok") title += " · " + t("advEffWith", [effName(ef.to)]);
    else if (a.kind !== "ok" && ef?.kind === "lower") detail += (detail ? " " : "") + t("advEffAlsoLower", [effName(ef.to)]);
    // Fable payı dolmak üzere: "Fable uygun" desek bile kullanıcı Opus'a geçmeli
    if (r.fableShare?.near) detail = t("fableShareNear", [pct(r.fableShare.pct), L.fc.RECOMMEND_LABEL.opus]) + (detail ? " " + detail : "");

    const conf = t(a.confidence === "high" ? "confidenceHigh" : a.confidence === "medium" ? "confidenceMedium" : "confidenceLow");
    const fixOpts = L.cls.TYPES.filter((x) => x !== a.type).map((x) => ({ value: x, label: t(`type_${x}`) }));
    const sections = [
      { label: t("advDetected"), text: t("advDetectedVal", [t(`type_${a.type}`), t(`level_${a.level}`), conf]), fix: S.fixDone === advKey(a) ? { done: true, thanks: t("advRelabelThanks") } : { label: t("advRelabel"), now: t(`type_${a.type}`), options: fixOpts, thanks: t("advRelabelThanks") } }
    ];
    if (a.domain && a.domain.domain !== "general") sections.push({ label: t("advDomain"), text: domainLabel(a.domain) + ". " + t(`dbasis_${a.domain.domain}`) });
    sections.push({ label: t("advSignals"), chips: a.evidence.map((e) => t(e.key, e.params.map((x) => (typeof x === "number" ? num(x) : x)))) });
    if (ef) {
      const cur = ef.kind === "with_switch" ? t("advEffForModel", [ef.model]) : t("advEffNow", [effName(ef.from) + (ef.assumed ? " " + t("effDefaultMark") : "")]);
      sections.push({ label: t("advEffort"), text: `${t("advEffortVal", [effName(ef.to)])} ${cur}`, chips: (ef.why || []).map((k) => t(`ewhy_${k}`)) });
    }
    sections.push(
      { label: t("advBasis"), text: [t(a.typeBasisKey), t(a.basisKey), ...a.why.map((w) => t(`why_${w}`))].join(" ") + (ef ? " " + t("effBasis") : "") },
      { label: t("advWhen"), text: t(a.whenKey) }
    );
    // Şu an / öneri karşılaştırması (nokta satırları). Yalnızca iki sayı da biliniyorsa.
    let compare = null;
    const nowPct = a.curPct;
    // İki yüzde yuvarlanınca aynı yazıyorsa ("%0,2 ↔ %0,2") fark görünsün diye bir basamak daha
    const pair = (x, y) => (pct(x) !== pct(y) ? [pct(x), pct(y)] : [x, y].map((v) => t("pct", [v.toLocaleString(S.i18n.locale, { maximumSignificantDigits: v < 10 ? 2 : 3 })])));
    if (target === "model" && a.kind !== "save_next" && nowPct > 0 && a.sugPct > 0) { const [x, y] = pair(nowPct, a.sugPct); compare = [{ label: a.current, pct: nowPct, text: x }, { label: a.suggested, pct: a.sugPct, text: y }]; }
    else if (target === "effort" && nowPct > 0) {
      const to = ef.kind === "lower" ? nowPct - (ef.savedPct || 0) : nowPct + (ef.extraPct || 0);
      if (to > 0 && to !== nowPct) { const [x, y] = pair(nowPct, to); compare = [{ label: effName(ef.from), pct: nowPct, text: x }, { label: effName(ef.to), pct: to, text: y }]; }
    }
    return {
      key: advKey(a), tone, icon, title, detail, sections, compare,
      caveat: t("advCaveat"), source: t("advSource"), whyLabel: t("advWhy"), hideLabel: t("advHide"), fbThanks: t("advFbThanks"),
      feedback: !target ? null : (S.fbDone === advKey(a) ? { done: true } : { q: t(target === "effort" ? "advFbQEff" : "advFbQ"), good: t("advFbGood"), bad: t("advFbBad") }),
      adv: { type: a.type, kind: a.kind, tier: a.tier, curTier: a.curTier, target, ekind: ef?.kind || null }
    };
  }

  // ---------- Tiko (minik maskot) ----------
  // Tiko mesaj metnini görmez: buradan yalnızca hazır sinyaller gider (tahmin ağır mı, hafif model önerildi mi,
  // haftalık yüzde) ve tıklanınca göstereceği kısa durum satırı. Konum için koordinatları kendisi okur (lib/tiko.js).
  let tikoStatus = "";
  let tiko = null, tikoParkSaved = "null", tikoAvoidEl = null, tikoFails = 0, tikoLastUsed = null, tikoLastR = null;
  // Tıklanınca sırayla söylenecek satırlar (yalnızca sayılar): tahmin → kalan limitle kaç kısa soru → kullanım
  function tikoLines(status) {
    const { t, pct } = S.i18n, out = [status];
    try {
      const r = tikoLastR, U = L.usage.liveUsage(S.usage, S.usageMeta), used = U?.fiveHour?.pct, week = U?.sevenDay?.pct;
      if (r && !r.unread?.length && U) {
        const memoryOn = S.settings.memory === "auto" ? true : !!S.settings.memory;
        const row = L.fc.capacity(U, { model: r.fc.model, effort: r.fc.effort, tier: S.tier || "claude_pro", calib: S.calib, memoryOn }).find((x) => x.key === "short_qa");
        const mine = L.rep.similarLeft(S.usageHist, S.sends, U, S.tier);
        if (mine) out.push(t("tikoMine", [mine.left >= 500 ? "500+" : String(mine.left)]));
        else if (row) out.push(t("tikoCap", [row.count >= 100 ? "100+" : String(row.count)]));
      }
      const u = [Number.isFinite(used) ? t("pillUsed", [pct(used)]) : "", Number.isFinite(week) ? `${t("weeklyLimit")}: ${pct(week)}` : ""].filter(Boolean).join(" · ");
      if (u && u !== status) out.push(u);
    } catch (_) {}
    return out.filter(Boolean);
  }
  function syncTiko(r) {
    try {
      if (S.settings.tiko === false || !L.tiko || !S.i18n) { tiko?.destroy(); tiko = null; return; }
      const { t, pct } = S.i18n;
      // Tiko beklenmedik bir hatada kendini kaldırır. Üç kez olduysa bu sayfada bir daha kurulmaz (sessizce yok).
      if (tiko?.dead) { tiko = null; tikoFails++; }
      if (tikoFails >= 3) return;
      if (!tiko) {
        tikoParkSaved = JSON.stringify(S.tikoPark);
        tiko = L.tiko.createTiko({
          getInput: () => L.page.getInputElement(),
          getComposer: () => L.page.getComposer(),
          getComposerTop: () => L.page.composerTop(),
          getObstacles: () => panel?.rects?.() || [],
          getAvoid: () => (tikoAvoidEl?.isConnected ? tikoAvoidEl.getBoundingClientRect() : null),
          isBusy: (el) => L.page.isBusySpot(el),
          park: S.tikoPark, hintSeen: S.tikoHintSeen,
          onPark: (p) => { S.tikoPark = p; tikoParkSaved = JSON.stringify(p); store.set({ tikoPark: p }); },
          onHintShown: () => { S.tikoHintSeen = true; store.set({ tikoHintSeen: true }); },
          getLines: () => tikoLines(tikoStatus)
        });
      }
      const U = L.usage.liveUsage(S.usage, S.usageMeta), used = U?.fiveHour?.pct ?? null, week = U?.sevenDay?.pct ?? null;
      const sess = r && !r.empty && !r.unread.length ? r.view.pct.session : null;
      const heavy = !!sess && (sess.mid >= L.tikoState.TIKO.HEAVY_PCT || r.fit.windows.some((w) => w.status !== "ok"));
      const light = !!sess && S.settings.advisor !== false && r.adv?.kind === "save";
      const status = sess ? `≈ ${pct(sess.mid)} ${t(r.weeklyOnly ? "pillSubW" : "pillSub")}` + (light ? ` · ${t("advSave", [r.adv.suggested])}` : "")
        : [used !== null ? t("pillUsed", [pct(used)]) : "", week !== null ? `${t("weeklyLimit")}: ${pct(week)}` : ""].filter(Boolean).join(" · ");
      const nofit = !!sess && r.fit.worst?.status === "no";
      tikoStatus = status; tikoLastR = r;
      tiko.setTexts({ hint: t("tikoHint"), title: t("tikoTitle") });
      tiko.sync({ composer: !!r && !!L.page.getInputElement(), heavy, light, nofit, weeklyPct: Math.max(week ?? 0, r?.fableShare?.pct ?? 0), status });
      // 5 saatlik limit yenilendi (kullanım ≥ %30'dan %10'un altına düştü): Tiko kutlar
      if (used !== null) {
        if (tikoLastUsed !== null && tikoLastUsed >= 30 && used < 10 && used <= tikoLastUsed - 25) tiko.celebrate(t("tikoReset"));
        tikoLastUsed = used;
      }
    } catch (_) { try { tiko?.destroy(); } catch (_e) {} tiko = null; tikoFails++; }
  }
  // Cevap yazılıyor mu? (domTick ile aynı 700 ms'lik saat; sekme gizliyken bakılmaz)
  function tikoTick() {
    if (!tiko || document.hidden) return;
    const s = L.page.streamingReply();
    if (s.streaming) tikoAvoidEl = L.page.lastUserEl(); // cevabın üstüne otururken örtmemesi gereken kutu (kare başına aranmaz)
    tiko.stream(s.streaming, s.el);
  }

  function render(r) {
    syncTiko(r);
    if (!S.settings.panel || !r) { panel?.update(null); panel?.updateBanner(null); return; }
    if (!panel) panel = L.panel.createPanel({
      getAnchor: () => L.page.getComposer(),
      getAnchorTop: () => L.page.composerTop(),
      onMore: () => send({ type: "open:details" }),
      onToggle: () => syncTiko(tikoLastR),
      initialOffset: S.pillOffset,
      onMoved: (o) => { S.pillOffset = o; store.set({ pillOffset: o }); trace("pill:moved", o ? { dx: o.dx, dy: o.dy } : { reset: true }); },
      onBannerFeedback: (b, good) => { S.fbDone = b?.key || null; if (b?.adv) { send({ type: "advisor:feedback", adv: b.adv, good }); trace("advisor:feedback", { ...b.adv, good }); } },
      onBannerHide: (b) => { S.bannerHidden = b?.key || null; },
      onBannerRelabel: (b, label) => {
        S.fixDone = b?.key || null;
        // Kişisel öğrenme: mevcut mesajın özellik vektörü (metin değil, sayı dizisi) + doğru etiket
        const text = S.last?.prompt?.text || "";
        if (!text) return;
        const feats = L.learn.featurize(text, S.last.cls.scores);
        send({ type: "learn:label", feats, label, from: b?.adv?.type || null });
        trace("learn:label", { from: b?.adv?.type || null, to: label, n: feats.length });
        memo = null; schedule(300);
      }
    });
    const vm = viewModel(r);
    if (S.settings.pillAuto && L.pill && !r.unread.length) {
      const sess = r.empty ? null : r.fc.pct.session;
      const full = [r.usage?.fiveHour?.pct, r.usage?.sevenDay?.pct].filter(Number.isFinite); // yalnızca haftalık limiti olan hesapta da çalışsın
      vm.hidden = !L.pill.pillNeeded({ auto: true, open: !!panel.isOpen?.(), empty: !!r.empty, sessMid: sess?.mid ?? 0, warnings: vm.warnings, usedPct: full.length ? Math.max(...full) : null });
    }
    panel.update(vm);
    panel.updateBanner(bannerVM(r));
  }

  // ---------- Kalibrasyon gözlemi (adım 10) ----------
  // Sayfa dünyasından gelen her şey GÜVENİLMEZDİR: aynı pencerede çalışan her betik (claude.ai'nin kendi kodu,
  // sayfaya sızmış bir betik, başka bir eklentinin MAIN world betiği) bu mesajları taklit edebilir; source/origin
  // denetimi bunu engellemez. Bu yüzden yalnızca beklenen alanlar, beklenen türde ve sınırlı uzunlukta alınır.
  // İç alanlar (estimate, prePromise, via) dışarıdan KABUL EDİLMEZ: onları yalnızca domTick doğrudan verir.
  const sStr = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
  const sId = (v) => (typeof v === "string" && /^[\w:.-]{1,64}$/.test(v) ? v : null);
  const sAt = (v) => (Number.isFinite(v) && Math.abs(v - Date.now()) < 5 * 60000 ? v : Date.now());
  // Tanı günlüğü hata bildirimi için panoya kopyalanabilir: sayfanın verdiği serbest metin oraya girmemeli.
  // Yalnızca kısa tanımlayıcılar; yolda her parça ayrı denetlenir, uymayan ya da kimlik benzeri parça "*" olur.
  const sTok = (v, n = 24) => (typeof v === "string" && new RegExp(`^[A-Za-z_][\\w.-]{0,${n - 1}}$`).test(v) ? v : "");
  const sPath = (v) => {
    if (typeof v !== "string" || v[0] !== "/" || v.length > 300) return "";
    const segs = v.split("?")[0].split("/").slice(1, 9).map((s) => (s === ":id" ? s : /^[a-z_][a-z0-9_.-]{0,31}$/i.test(s) && !/\d{4}|[0-9a-f]{12}/i.test(s) ? s : "*"));
    return "/" + segs.join("/");
  };
  function cleanLimit(ml) {
    const ws = ml && typeof ml === "object" && ml.windows && typeof ml.windows === "object" ? ml.windows : null;
    if (!ws) return null;
    const out = {};
    for (const k of ["5h", "7d"]) {
      const w = ws[k];
      if (!w || typeof w !== "object" || typeof w.utilization !== "number" || !Number.isFinite(w.utilization)) continue;
      out[k] = { utilization: w.utilization, resets_at: Number.isFinite(w.resets_at) ? w.resets_at : typeof w.resets_at === "string" ? w.resets_at.slice(0, 40) : null, status: sTok(w.status) };
    }
    return Object.keys(out).length ? { windows: out } : null;
  }
  function cleanHookMessage(d) {
    if (!d || typeof d !== "object" || d.__tokenForecast !== 1) return null;
    switch (d.kind) {
      case "send": {
        const id = sId(d.id), conv = sId(d.conv);
        if (!id || !conv) return null;
        const keys = Array.isArray(d.body?.keys) ? d.body.keys.map((k) => sTok(k, 40)).filter(Boolean).slice(0, 40) : null;
        return { kind: "send", id, conv, retry: !!d.retry, at: sAt(d.at), body: keys ? { keys } : null };
      }
      case "done": {
        const id = sId(d.id);
        if (!id) return null;
        return { kind: "done", id, text: sStr(d.text, 2 * 1024 * 1024), messageLimit: cleanLimit(d.messageLimit),
          error: typeof d.error === "number" ? d.error : d.error ? "network" : null, aborted: !!d.aborted, at: sAt(d.at) };
      }
      case "limits": { const ml = cleanLimit(d.messageLimit); return ml ? { kind: "limits", messageLimit: ml, at: sAt(d.at) } : null; }
      case "hello": return { kind: "hello", wrapped: !!d.wrapped, sawCompletion: Number.isFinite(d.sawCompletion) ? Math.max(0, Math.min(1e6, Math.round(d.sawCompletion))) : 0 };
      case "perf": return { kind: "perf", path: sPath(d.path), via: sTok(d.via, 20) };
      case "worker": case "probe": return { kind: d.kind, path: sPath(d.path) };
    }
    return null;
  }
  window.addEventListener("message", (e) => {
    if (gone || e.source !== window || e.origin !== location.origin) return;
    const d = cleanHookMessage(e.data);
    if (!d) return;
    if (d.kind === "limits") onLimits(d);
    else if (d.kind === "send") onSend(d);
    else if (d.kind === "done") onDone(d);
    else if (d.kind === "hello") {
      // Yalnızca durum değişince günlüğe yaz (her odaklanmada aynı satır birikmesin)
      const sig = `${d.wrapped}|${d.sawCompletion}`;
      if (sig !== S.lastHello) { S.lastHello = sig; trace("hook:hello", { wrapped: d.wrapped, seen: d.sawCompletion }); }
      else send({ type: "health:hook", at: Date.now(), wrapped: d.wrapped, seen: d.sawCompletion });
    }
    else if (d.kind === "perf") trace("hook:perf", { path: d.path, via: d.via });
    else if (d.kind === "worker") trace("hook:worker", { path: d.path });
    else if (d.kind === "probe") trace("hook:probe", { path: d.path });
  });

  // Limit yüzdeleri cevap akışından geldi (ücretsiz planda tek kaynak). Akış yeniden bağlanınca eski değer yinelenebilir:
  // aynı pencerede küçük değer büyüğün yerine geçmez (background mergeSse).
  let streamWait = [];
  async function onLimits(d) {
    await loading;
    const u = L.usage.normalizeSse(d.messageLimit);
    if (!u) return;
    S.stream = { usage: u, at: d.at };
    trace("stream:limits", { five: u.fiveHour?.pct ?? null, week: u.sevenDay?.pct ?? null });
    streamWait.splice(0).forEach((f) => f());
    await send({ type: "usage:sse", messageLimit: d.messageLimit });
  }
  // Gönderimden sonra akıştan gelen yüzde. Cevabın bitişine yakın gelir; en çok 6 sn beklenir.
  async function streamAfter(at) {
    if (!(S.stream?.at >= at)) await new Promise((res) => { const t = setTimeout(res, 6000); streamWait.push(() => { clearTimeout(t); res(); }); });
    return S.stream?.at >= at ? S.stream.usage : null;
  }

  async function preUsage() {
    // Ücretli planlarda /usage anlık okunur. Ücretsiz planda (/usage boş) son akış değeri kullanılır.
    try {
      const u = await readUsageNow();
      if (u) return { usage: u, at: Date.now() };
    } catch (_) {}
    const { usage, usageMeta } = await store.get(["usage", "usageMeta"]);
    if (usage ? usageMeta?.source !== "stream" : S.tier !== "claude_free") return null;
    // Son akış değeri, penceresi yenilenmediği sürece geçerlidir (bu tarayıcıdaki her mesaj onu günceller). Yenilenmiş 5 saatlik pencere
    // ilk mesajla başlar: başlangıcı %0'dır. fresh: bunu, cevaptan sonra gelen yenilenme zamanı doğrulamalı (onDone)
    const five = usage?.fiveHour && usage.fiveHour.resetsAt > Date.now() ? usage.fiveHour : { key: "five_hour", pct: 0, resetsAt: null, fresh: true };
    const week = usage?.sevenDay && usage.sevenDay.resetsAt > Date.now() ? usage.sevenDay : null;
    return { usage: { ...(usage || {}), fiveHour: five, sevenDay: week }, at: Date.now(), stream: true };
  }

  // Gönderim anındaki tahmin (r) için: taslağın ilk ayarıyla gönderilen ayar arasındaki maliyet farkı (lib/eco.js draftDelta)
  function ecoOf(r, fam) {
    const dr = r.draft;
    if (!dr || !fam || r.empty) return null;
    const a = r.adv;
    const histMid = r.hist?.tokens?.mid || 0;
    return L.eco.draftDelta({
      base: dr,
      cur: { model: r.input.model, tier: fam, effort: r.fc.effort, effRead: !r.fc.effortAssumed },
      floor: a ? { tier: a.tier, model: a.suggested, effort: a.effort?.to || null } : null,
      saw: dr,
      costOf: (model, effort) => L.fc.forecastMessage({ ...r.input, model, effort }).cost.mid,
      // Sohbet ortasında model değişirse geçmiş yeni modelin önbelleğinde yoktur, baştan okunur (advisor.js ile aynı varsayım)
      switchUnits: (model) => (r.fc.cache === "warm" && histMid > 0 ? L.fc.modelWeight(L.fc.resolveModel(model).info, r.fc.context?.usedLow || 0) * histMid : 0)
    });
  }

  async function onSend(d) {
    await loading;
    if (Date.now() - flewAt > 4000) tiko?.send();
    if (d.via !== "dom") {
      S.hookSends = (S.hookSends || 0) + 1; S.hookSendAt = Date.now(); S.hookConv = d.conv;
      // Sayfa yolu bu gönderimi bir an önce yakaladıysa onu iptal et: kanca daha ayrıntılı veri verir
      if (DOMW.pending && Date.now() - DOMW.pending.at < 10000) { S.snapshots.delete(DOMW.pending.id); DOMW.pending = null; DOMW.consumed = S.hookSends; }
    }
    // DOM yolunda mesaj kutusu çoktan boşalmış olur: gönderimden hemen önceki tahmini kullan
    let r = d.estimate || compute();
    if (!r || r.empty) r = (d.via !== "dom" && DOMW.armed?.r && Date.now() - DOMW.armed.at < ARM_MS ? DOMW.armed.r : null) || r || S.last;
    const conv = d.conv;
    trace("send:seen", { via: d.via || "hook", estimate: !!r, retry: !!d.retry, bodyKeys: d.body ? d.body.keys : null });
    if (typeof conv === "string" && conv) {
      S.activity[conv] = d.at;
      store.set({ convActivity: trimActivity(S.activity) });
    }
    if (!r) return;
    // Tahmini alınamamış gönderim (kutu boş okunmuş): boş mesajın tahmini kaydedilmez ve ölçülmez
    if (r.empty) { trace("send:empty"); S.pending = []; schedule(100); return; }
    // Model ya da plan okunamadıysa bu gönderim ölçülmez: yanlış ağırlıkla hesaplanan maliyet kalibrasyonu bozar
    if (r.unread?.length) { trace("send:unread", { what: r.unread }); S.pending = []; schedule(100); return; }
    const zero = { outputAdjust: () => ({ mean: 0, sd: 0 }) };
    const base = L.fc.outputPrior(r.cls, { promptTokens: r.pt, attachmentTokens: r.att, len: r.input.len }, zero);
    const snap = {
      at: d.at, conv, retry: d.retry, cls: r.cls, tier: S.tier || "claude_pro",
      model: r.fc.model, weight: r.fc.weight, effort: r.fc.effort, peak: r.fc.peak, promoMul: r.fc.promo?.mul || 1,
      newInput: r.pt.mid + r.att.mid, attTokens: r.att.mid, history: r.hist.tokens.mid || 0, cold: r.fc.cache === "cold",
      cacheKnown: r.fc.cache !== "unknown", histPartial: !!(r.hist.partial || r.hist.capped), attPartial: !!r.analyzing || !!d.guess, // guess: metin sayfadan okundu, ekleri bilinmiyor
      toolMedian: base.tool ? base.tool.median * (base.tool.p ?? 1) : 0,
      prevTurnAt: S.conv.id === conv ? S.conv.summary?.lastTurn?.at || S.conv.summary?.lastActivityAt || 0 : 0,
      carry: d.carry || null, predicted: r.fc.pct, outMuNoAdj: base.mu, outSdNoAdj: base.sd, pre: null, logId: `${d.at}-${d.id}`
    };
    S.snapshots.set(d.id, snap);
    // Haftalık rapor için gönderim kaydı (metin yok; yalnızca tahmin, model, tip, öneri)
    const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
    const fam = L.fc.resolveModel(r.fc.model || "").info?.family || null;
    snap.log = {
      id: snap.logId, at: d.at, conv: String(conv || "").slice(0, 8), fam, model: r.fc.model, type: r.cls.type, eff: r.fc.effort,
      peak: !!r.fc.peak, cache: r.fc.cache, hist: Math.round(r.hist.tokens.mid || 0),
      pred: r3(r.fc.pct.session.mid), predLo: r3(r.fc.pct.session.low), predHi: r3(r.fc.pct.session.high), predW: r3(r.fc.pct.weekly.mid),
      adv: r.adv ? { k: r.adv.kind, t: r.adv.tier } : null, save: r.adv?.kind === "save" ? r3(r.adv.savedPct) : 0,
      dom: r.dom?.domain || null, sub: r.dom?.sub || null,
      effRec: r.adv?.effort?.to || null, effAs: !!r.fc.effortAssumed,
      effSave: r.adv?.effort?.kind === "lower" && r.adv.effort.savedPct > 0 ? r3(r.adv.effort.savedPct) : 0,
      outHi: Math.round(r.fc.output.high || 0)
    };
    // Kaçınılan (ya da fazladan) işlem: taslağın başındaki ayar ↔ gönderilen ayar (yalnızca iki sayı/etiket; metin yok)
    try {
      const eco = ecoOf(r, fam);
      if (eco) { snap.log.ecoU = Math.round(eco.u) || 0; if (eco.k) snap.log.ecoK = eco.k; }
    } catch (e) { console.debug("[Token Forecast] eco", e); }
    S.draft = null;
    send({ type: "log:send", entry: snap.log });
    S.pending = [];
    // Önceki değeri hemen iste; cevap bundan önce biterse onDone bu sözü bekler
    // "Önce" değeri: gönderim tuşuna basıldığı an alınmış okuma varsa o (istek sunucuya ulaşmadan önce), yoksa şimdi oku
    const armedPre = DOMW.armed && Date.now() - DOMW.armed.at < ARM_MS ? DOMW.armed.pre : null;
    snap.prePromise = (d.prePromise || armedPre || preUsage()).then((p) => { snap.pre = p; trace("send:pre", p ? { five: p.usage?.fiveHour?.pct ?? null } : { usage: "none" }); return p; });
    // Çok eski anlık görüntüleri temizle
    for (const [k, v] of S.snapshots) if (Date.now() - v.at > TURN_MAX_MS + 10 * 60000) S.snapshots.delete(k);
    schedule(100);
  }

  async function onDone(d) {
    await loading;
    const snap = S.snapshots.get(d.id);
    S.snapshots.delete(d.id);
    trace("done:seen", { via: d.via || "hook", snap: !!snap, error: d.error || null, aborted: !!d.aborted, sse: !!d.messageLimit, chars: (d.text || "").length });
    let post = null;
    if (d.messageLimit) {
      post = L.usage.normalizeSse(d.messageLimit);
      send({ type: "usage:sse", messageLimit: d.messageLimit });
    }
    if (!post) {
      await new Promise((res) => setTimeout(res, d.via === "dom" ? 4000 : 1500));
      try { post = await readUsageNow(); } catch (_) {}
    }
    // Ücretsiz plan: /usage boş döner, yüzde yalnızca cevap akışında gelir
    let fromStream = false;
    if (!post && snap) { post = await streamAfter(snap.at); fromStream = !!post; }
    // Yedek yolda kullanım geç işlenebilir: 30 sn sonra bir kez daha oku ve büyük olanı al
    // (bu arada yeni bir mesaj gönderildiyse ikinci okuma o mesajı da içereceği için yapılmaz).
    if (d.via === "dom" && post && !fromStream) {
      const doneAt = Date.now();
      await new Promise((res) => setTimeout(res, 26000));
      const newer = DOMW.pending && DOMW.pending.at > doneAt;
      if (!newer) {
        try {
          const late = await readUsageNow();
          for (const k of ["fiveHour", "sevenDay"]) if (late?.[k] && post[k] && late[k].pct > post[k].pct && Math.abs((late[k].resetsAt || 0) - (post[k].resetsAt || 0)) < 120000) post = { ...post, [k]: late[k] };
          trace("done:late", { five: late?.fiveHour?.pct ?? null });
        } catch (_) {}
      }
    }
    const turn = await finishedTurn(snap);
    if (!turn) refreshConversation(1500);
    if (snap?.prePromise) await snap.prePromise.catch(() => null);
    if (!snap || !post || d.error || d.aborted) { trace("done:skip", { reason: !snap ? "no-snapshot" : !post ? "no-usage-after" : d.error ? "http-error" : "aborted" }); return; }
    // Bu mesajdan önce, cevabı bitmeden gönderilmiş mesajlar varsa hepsi birlikte ölçülür: "önce" değeri ilkinin, maliyet toplamın
    const first = snap.carry?.snaps[0] || snap, group = snap.carry ? [...snap.carry.snaps, snap] : [snap];
    if (snap.carry) {
      await first.prePromise?.catch(() => null);
      const bad = snap.carry.broken ? "no-estimate" : !turn ? "chat-unread" : group.some((x) => x.weight !== snap.weight || x.effort !== snap.effort || x.peak !== snap.peak || x.promoMul !== snap.promoMul || x.attPartial || (!x.cacheKnown && x.history > 5000)) ? "mixed" : null;
      if (bad) { trace("done:skip", { reason: "superseded", why: bad }); return; }
    }
    if (!snap.cacheKnown && snap.history > 5000) { trace("done:skip", { reason: "cache-unknown", history: snap.history }); return; } // önbellek durumu bilinmiyorsa maliyet belirsiz → öğrenme
    if (snap.histPartial && snap.cold) { trace("done:skip", { reason: "history-partial" }); return; } // geçmiş eksik sayıldı ve soğuk okundu: maliyet düşük hesaplanır → öğrenme

    const since = snap.carry ? (S.conv.summary?.turns || []).filter((x) => x.at > (first.prevTurnAt || 0)) : null, sumOf = (k) => since.reduce((a, x) => a + (x[k] || 0), 0);
    const seen = L.tokens.estimateTokens(d.text || "", opts()).mid, outTokens = Math.max(seen, since ? sumOf("out") : turn?.out || 0), toolTokens = since ? sumOf("tool") : turn ? turn.tool : snap.toolMedian;
    // Limit katsayısı yalnızca maliyeti gerçekten görülen mesajdan öğrenilir. Görülmeyenler: araç beklenip sohbet okunamadıysa araç payı,
    // web aramasının okuduğu sayfalar (sohbet verisinde yalnızca başlık ve adres var), incelemesi bitmeden gönderilen ek.
    // Cevap uzunluğu bunlarda da öğrenilir.
    const unseen = !turn && snap.toolMedian > 0 ? "tools-unread" : (since ? sumOf("web") : turn?.web) > 0 ? "web-pages" : snap.attPartial ? "attachment" : null;
    trace("done:turn", { seen, out: turn?.out ?? null, tool: turn?.tool ?? null, calls: turn?.calls ?? null, unseen, merged: group.length });
    const parts = { weight: snap.weight, newInput: group.reduce((a, x) => a + x.newInput, 0), attachment: group.reduce((a, x) => a + (x.attTokens || 0), 0), history: first.history, cold: first.cold, outTokens, effort: snap.effort, toolMedian: toolTokens, model: snap.model };
    const cost = L.fc.realizedCost(parts), sd = L.fc.costNoise(parts);
    const list = [];
    for (const [win, key] of [["session", "fiveHour"], ["weekly", "sevenDay"]]) {
      const a = first.pre?.usage?.[key], b = post[key];
      if (!a || !b) { trace("done:window", { win, reason: !a ? "no-before" : "no-after" }); continue; }
      // Yeni başlayan 5 saatlik pencere: gerçekten bu mesajla mı başladı? (yenilenme − 5 saat ≈ gönderim anı; başlangıç 10 dk'ya yuvarlanabilir)
      if (a.fresh && !(b.resetsAt && Math.abs(b.resetsAt - 5 * 3600e3 - first.at) < 12 * 60000)) { trace("done:window", { win, reason: "fresh-mismatch" }); continue; }
      if (a.resetsAt && b.resetsAt && Math.abs(a.resetsAt - b.resetsAt) > 2 * 60000) { trace("done:window", { win, reason: "reset-mismatch", diffMin: Math.round(Math.abs(a.resetsAt - b.resetsAt) / 60000) }); continue; } // pencere yenilendi
      if (Math.abs(first.at - first.pre.at) > 15 * 60000) { trace("done:window", { win, reason: "before-too-old" }); continue; }
      list.push({
        at: Date.now(), tier: snap.tier, window: win, delta: Math.round((b.pct - a.pct) * 100) / 100, p0: a.pct, p1: b.pct, r: b.resetsAt || null, zero: a.pct === 0 && (!a.resetsAt || !!a.fresh), cost, sd,
        peakMul: snap.promoMul, peak: win === "session" && !!snap.peak,
        predicted: snap.carry ? null : snap.predicted[win], type: snap.carry ? null : snap.cls.type, outTokens, outMuNoAdj: snap.outMuNoAdj, outSdNoAdj: snap.outSdNoAdj, model: snap.model
      });
    }
    const learn = unseen ? [] : list;
    if (!learn.length && outTokens > 0 && !snap.carry) {
      // Kullanım farkı ölçülemedi ama cevap uzunluğu yine de öğrenilebilir
      learn.push({ at: Date.now(), tier: snap.tier, window: null, type: snap.cls.type, outTokens, outMuNoAdj: snap.outMuNoAdj, outSdNoAdj: snap.outSdNoAdj, model: snap.model });
    }
    // Gönderim kaydını ölçülen değerlerle tamamla; beklenenden çok fazlaysa açıklama üret
    if (snap.log && !snap.carry) {
      const sess = list.find((x) => x.window === "session"), week = list.find((x) => x.window === "weekly");
      const patch = { out: outTokens || null, d: sess ? sess.delta : null, dw: week ? week.delta : null, t1: d.t1 ?? null, t2: d.t2 ?? null };
      send({ type: "log:done", id: snap.logId, patch });
      const sp = L.rep.surprise({ ...snap.log, ...patch });
      if (sp) { send({ type: "surprise", surprise: sp }); trace("done:surprise", { d: sp.d, hi: sp.hi, reasons: sp.reasons }); }
    }
    if (learn.length) {
      const res = await send({ type: "calib:observe", list: learn });
      trace("done:observed", { n: learn.length, deltas: learn.map((x) => x.delta ?? null), results: Array.isArray(res) ? res.map((x) => x.reason) : res });
    } else trace("done:skip", { reason: "nothing-to-observe", outTokens });
  }

  // Veri azaltma: önbellek en çok 1 saat yaşar; 7 günden eski sohbet kimliği tutmanın faydası yok (en çok 300 kalır)
  function trimActivity(a, now = Date.now()) {
    for (const k of Object.keys(a)) if (!(a[k] > now - 7 * 864e5)) delete a[k];
    const keys = Object.keys(a);
    if (keys.length <= 300) return a;
    keys.sort((x, y) => a[x] - a[y]).slice(0, keys.length - 300).forEach((k) => delete a[k]);
    return a;
  }

  // ---------- Yedek gönderim/cevap tespiti (sayfa yapısından) ----------
  // claude.ai gönderimi bir Web Worker içinden yapabiliyor (completionGzipWorker); o zaman sayfadaki fetch kancası
  // isteği hiç görmez. Bu yedek yol, kullanıcı mesajı sayısının artmasından gönderimi, son asistan mesajının
  // yazılmasının bitmesinden cevabı anlar. Kanca çalışırsa bu yol devreye girmez (çift sayım yok).
  const DOMW = { conv: undefined, since: 0, first: false, lastEl: null, lastKey: "", armed: null, seq: 0, pending: null, consumed: 0 };
  const ARM_MS = 20_000; // gönderim tuşuna basmak bu süre boyunca "az önce" sayılır
  const grabPre = () => {
    try {
      if (gone || (DOMW.armed && Date.now() - DOMW.armed.at < 1500)) return; // aynı gönderim için ikinci olay
      const r = compute();
      // Kullanımın "önce" değerini gönderim anında iste (cevap başladıktan sonra okumak farkı küçültür)
      const pre = preUsage().catch(() => null);
      // r: kutu bu anda boşsa null. (Kutudaki model seçiciye basmak da buraya gelir; taslak yoksa gönderilen bir şey de yoktur.)
      DOMW.armed = { r: r && !r.empty ? r : null, at: Date.now(), pre };
      if (DOMW.armed.r && tiko) for (const ms of [80, 200, 420]) setTimeout(flyIfSent, ms);
    } catch (_) {}
  };
  // Tiko gönderimle birlikte uçsun: basıştan hemen sonra kutu boşaldıysa mesaj gitmiştir. (Asıl algılama sayfadaki mesajı bekler ve
  // yarım saniye geriden gelir; bu yalnızca harekettir, hiçbir şey kaydedilmez.)
  let flewAt = 0;
  function flyIfSent() {
    if (gone || !tiko || Date.now() - flewAt < 4000) return;
    try { if (!L.page.readPrompt().text) { flewAt = Date.now(); tiko.send(); } } catch (_) {}
  }
  // Sayfada görünen mesaj, az önce kutuda duran metin mi? Sayfa biçimlendirmeyi değiştirebildiği için yalnızca harf ve rakamlar,
  // uzun metinde ilk 80'i karşılaştırılır.
  const plain = (x) => String(x || "").slice(0, 2000).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 80);
  const sameText = (x, y) => { const a = plain(x), b = plain(y); return a === b || (Math.min(a.length, b.length) >= 20 && (a.startsWith(b) || b.startsWith(a))); };
  const alike = (x, y) => { const a = String(x || "").trim().length, b = String(y || "").trim().length; return Math.min(a, b) >= 0.7 * Math.max(a, b); };
  const follows = (a, b) => !!(a?.isConnected && b && a !== b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && L.page?.getInputElement?.()?.contains(e.target)) grabPre();
  }, true);
  document.addEventListener("pointerdown", (e) => {
    const b = e.target?.closest?.("button");
    if (b && L.page?.getComposer?.()?.contains(b)) grabPre();
  }, true);

  // Araç kullanan işler (kod, dosya, araştırma) dakikalarca, bazen bir saatten uzun sürer. Eskiden 10. dakikada vazgeçiliyordu:
  // limiti en çok harcayan mesajlar hiç ölçülmüyor, eklenti de onları hiç öğrenmiyordu. Artık süre, son hareketten sayılır.
  const TURN_IDLE_MS = 10 * 60000, TURN_MAX_MS = 3 * 3600e3;
  function domTick() {
    if (!L.page?.lastUserMessage) return;
    const convId = (location.pathname.match(/\/chat\/([^/?#]+)/) || [])[1] || null;
    const u = L.page.lastUserMessage(), now = Date.now();
    const armed = DOMW.armed && now - DOMW.armed.at < ARM_MS ? DOMW.armed : null;
    if (DOMW.conv !== convId) {
      // first: adresi olmayan yeni sohbetten geliniyor (/new → /chat/…). Kanca bu sohbetin gönderimini az önce gördüyse onu tüketme.
      DOMW.first = DOMW.conv === null && !!convId; DOMW.conv = convId; DOMW.since = now; DOMW.pending = null; DOMW.lastEl = null; DOMW.lastKey = "";
      DOMW.consumed = (S.hookSends || 0) - (S.hookConv === convId && now - (S.hookSendAt || 0) < 15000 ? 1 : 0);
    }
    // Yeni bir mesaj mı? Son mesajın değişmesi tek başına gönderim demek DEĞİLDİR: eski bir sohbet açılmış, yukarı kaydırılmış
    // (claude.ai uzun sohbette görünmeyen mesajları sayfadan kaldırır), mesaj başka bir cihazdan gönderilmiş olabilir. Kanıt aranır:
    //   sent      görünen metin, az önce gönderim tuşuna basılırken kutuda duran metin
    //   answered  bu mesaja şu an cevap yazılıyor (düzenlenip yeniden gönderilen mesajda kutudan hiçbir şey geçmez)
    let isNew = false;
    const sent = !!(armed?.r && u.el && u.el !== DOMW.lastEl && sameText(armed.r.prompt.text, u.text));
    if (u.el && u.el !== DOMW.lastEl) {
      const rep = L.page.streamingReply();
      const answered = rep.streaming && !DOMW.pending && !S.snapshots.size && follows(u.el, rep.el);
      if (DOMW.lastKey === "") {
        // Bu sohbette ilk kez mesaj görülüyor
        const only = DOMW.first && !!armed?.r && L.page.countUserMessages() === 1; // yeni sohbetin tek mesajı, metni sayfada farklı görünüyor olabilir
        isNew = sent || (only && answered);
        if (!isNew && !only) { DOMW.lastEl = u.el; DOMW.lastKey = u.key; }
      } else if (u.key === DOMW.lastKey) {
        // Aynı metin: ya aynı mesaj yeniden çizildi ya da art arda iki kez gönderildi ("devam et", "devam et")
        isNew = sent && follows(DOMW.lastEl, u.el);
        if (!isNew) DOMW.lastEl = u.el;
      } else isNew = sent || (now - DOMW.since > 4000 && (answered || (!!armed?.r && follows(DOMW.lastEl, u.el))));
    }
    if (isNew) {
      DOMW.lastEl = u.el; DOMW.lastKey = u.key; DOMW.first = false;
      // Bu basış kullanıldı: 20 sn içinde açılan başka bir sohbet ikinci bir gönderim sanılmasın
      DOMW.armed = null;
      // Claude cevap yazarken yeni mesaj: önceki mesajın harcaması yeni mesajın ölçümüne karışır. İkisi TEK ölçüm sayılır (onDone).
      let carry = null;
      if (DOMW.pending) {
        const old = S.snapshots.get(DOMW.pending.id);
        carry = { snaps: [...(old?.carry?.snaps || []), ...(old ? [old] : [])].slice(-6), broken: !old || !!old.carry?.broken || (old.carry?.snaps.length || 0) >= 5 };
        trace("done:merge", { n: carry.snaps.length, broken: carry.broken });
        S.snapshots.delete(DOMW.pending.id); DOMW.pending = null;
      }
      const hookCaught = (S.hookSends || 0) > (DOMW.consumed || 0) && now - (S.hookSendAt || 0) < 15000;
      DOMW.consumed = S.hookSends || 0;
      if (hookCaught) { const cur = [...S.snapshots.values()].at(-1); if (carry && cur) cur.carry = carry; return; } // kanca zaten yakaladı
      // Tahmin: gönderilen metin taslaksa taslağınki (ekler dahil), değilse sayfada görünen metinden hesaplanır
      const own = armed?.r && (sent || alike(armed.r.prompt.text, u.text)) ? armed.r : null;
      const est = own || compute({ text: u.text });
      const id = `dom-${now}-${++DOMW.seq}`;
      const a0 = L.page.lastAssistant();
      DOMW.pending = { id, at: now, activeAt: now, stableSince: 0, lastText: "", startText: a0.text, startEl: a0.el, userEl: u.el, userKey: u.key };
      onSend({ kind: "send", via: "dom", id, conv: convId, retry: false, at: now, estimate: est, guess: !own, prePromise: armed?.pre || null, carry });
      if (!est) trace("send:no-estimate");
      return;
    }
    const p = DOMW.pending;
    if (!p) return;
    const a = L.page.lastAssistant();
    if (a.streaming || a.text !== p.lastText) p.activeAt = Date.now();
    if (Date.now() - p.activeAt > TURN_IDLE_MS || Date.now() - p.at > TURN_MAX_MS) { DOMW.pending = null; onDone({ kind: "done", via: "dom", id: p.id, aborted: true, at: Date.now() }); return; }
    // Cevap, gönderilen mesajdan SONRA gelen yeni bir asistan mesajı olmalı. Gönderim anında ekranda olan eski
    // cevap (yeni cevap henüz çizilmeden "durmuş" görünür) asla bitmiş cevap sayılmaz.
    const userEl = p.userEl && p.userEl.isConnected ? p.userEl : (L.page.lastUserMessage().key === p.userKey ? L.page.lastUserMessage().el : null);
    const after = a.el && userEl ? !!(userEl.compareDocumentPosition(a.el) & Node.DOCUMENT_POSITION_FOLLOWING) : null;
    const isNewReply = after === true || (after === null && a.el && a.el !== p.startEl && a.text !== p.startText);
    if (isNewReply && a.text && !p.firstAt) p.firstAt = Date.now();
    if (!isNewReply || a.streaming || !a.text) { p.stableSince = 0; p.lastText = a.text; return; }
    if (a.text !== p.lastText || !p.stableSince) { p.lastText = a.text; p.stableSince = Date.now(); return; }
    // Yazılıyor göstergesi kapalı ve metin 4 sn değişmedi → bitti (araç kullanan cevaplarda ara duraklamalar olur)
    if (Date.now() - p.stableSince >= 4000) {
      DOMW.pending = null;
      onDone({ kind: "done", via: "dom", id: p.id, text: a.text, messageLimit: null, at: Date.now(), t1: p.firstAt ? (p.firstAt - p.at) / 1000 : null, t2: (p.stableSince - p.at) / 1000 });
    }
  }
  every(() => { if (!alive()) { retire(); return; } try { domTick(); } catch (_) {} try { tikoTick(); } catch (_) {} }, 700);

  // ---------- Tetikleyiciler ----------
  // Yazarken her tuş hesabı geri iter (yazma bitince hesapla) ama en çok 1 sn; sayfa değişiklikleri ise (keep) bekleyen daha erken
  // bir hesabı ASLA geri itmez. Eskiden Claude yazarken her satır sayacı sıfırlıyor, yeni mesajın tahmini cevap bitene kadar gelmiyordu.
  let timer = null, due = 0, asked = 0;
  function schedule(ms = 300, keep = false) {
    if (gone) return;
    const now = Date.now();
    if (timer && keep && due <= now + ms) return;
    if (!timer) asked = now;
    due = Math.max(now, Math.min(now + ms, asked + Math.max(ms, 1000)));
    clearTimeout(timer);
    timer = setTimeout(async () => {
      timer = null;
      try { await loading; if (!S.i18n) await loadState(); if (!gone) render(compute()); } catch (e) { console.debug("[Token Forecast]", e); }
    }, due - now);
  }
  document.addEventListener("input", () => schedule(250), true);
  document.addEventListener("keyup", (e) => { if (e.key === "Backspace" || e.key === "Delete") schedule(250); }, true);
  const mo = new MutationObserver((muts) => {
    if (panel && muts.every((m) => panel.host.contains(m.target))) return;
    schedule(900, true);
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
  every(() => { if (S.pending.length) schedule(0); }, 3000);

  // Yetim betik: hap son bildiği sayıda donar, düğmeleri çalışmaz. Bayat sayı göstermek yerine her şey kaldırılır; eklenti hâlâ
  // kuruluysa (yani güncellendiyse) sayfayı yenilemesi söylenir. Kaldırıldıysa ya da kapatıldıysa sessizce yok olur.
  function retire() {
    if (gone) return;
    gone = true;
    timers.forEach(clearInterval); clearTimeout(timer); clearTimeout(convTimer); mo.disconnect(); hookCmd("disable");
    try { panel?.destroy(); } catch (_) {}
    try { tiko?.destroy(); } catch (_) {}
    panel = tiko = null;
    const text = S.i18n?.t("updatedChip");
    const look = (tries) => fetch(BASE + "lib/consent.js", { cache: "no-store" }).then((r) => { if (r.ok && text) chipButton("token-forecast-updated", text, () => location.reload()); else throw 0; })
      .catch(() => { if (tries > 0) setTimeout(look, 2500, tries - 1); });
    look(4);
  }

  (async () => {
    await loading;
    await loadState();
    periodicUsage();
    refreshConversation(300);
    schedule(400);
    // Sağlık: sayfa öğeleri bulundu mu, kanca yerinde mi?
    const pingHook = () => { hookCmd("enable"); hookCmd("ping"); };
    const report = () => {
      send({ type: "health", at: Date.now(), page: {
        composer: !!L.page.getComposer(), model: L.page.detectModel(), effort: L.page.detectEffort(), url: location.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id")
      } });
    };
    setTimeout(() => { pingHook(); report(); }, 2500);
    setTimeout(() => { pingHook(); report(); }, 12000);
    window.addEventListener("focus", () => { pingHook(); report(); });
    trace("content:ready");
  })();
  });
})();
