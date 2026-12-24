// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Sayfa dünyasında (MAIN world) çalışır. claude.ai'nin mesaj gönderme isteğini ve cevap
// akışını (Server-Sent Events) dinler, ama hiçbir şeyi DEĞİŞTİRMEZ: orijinal yanıt aynen
// sayfaya döner, biz yalnızca kopyasını (clone) okuruz.
//
// Akıştan alınanlar (lugia19/Claude-Usage-Extension gözlemleri, Ağustos–Ekim 2026):
//   message_start.message.model  → bu cevabı hangi model verdi
//   content_block_delta text_delta → cevap metni (token saymak için; sayfadan dışarı çıkmaz)
//   message_limit.windows["5h"|"7d"] → { utilization (0–1), resets_at (unix sn), status }
// Akışta token sayısı ve düşünme metni YOKTUR.
//
// Yeni arayüz (Ekim 2026'dan beri) mesajı .../ConversationService/PerformAction ile yollar, cevabı .../StreamTimeline ile alır (Connect
// çerçeveleri: 1 bayt bayrak + 4 bayt uzunluk + protobuf; Aralık 2026'dan beri çerçeve başına bir SSE satırında base64). Limit yüzdeleri
// bu akışta küçük, sıkıştırılmamış bir çerçevede gelir; ücretsiz planda yüzdenin TEK kaynağı burasıdır (/usage boş döner). Cevap metni
// sıkıştırılmış çerçevelerdedir: onlar AÇILMADAN atlanır. Alan numaralarına güvenilmez; "5h" / "7d" etiketi ve sayı türü aranır.
// Bu biçimin gözlemi ve etiketle arama yöntemi Claude Monitor'dan (MIT, © 2026 Digital Advanced Solutions; NOTICE) alındı, kod buraya özgüdür.
//
// Bulunanlar aynı sayfadaki içerik betiğine window.postMessage ile iletilir.
//
// AÇIK ONAY: Bu betik sayfa açılırken (document_start) yüklenir, yani kullanıcı onay vermeden ÖNCE de sayfadadır.
// Bu yüzden "uykuda" başlar: fetch sarmalayıcısı yerine oturur ama hiçbir isteği/cevabı OKUMAZ ve hiçbir şey
// bildirmez. İçerik betiği, onay verildiğini gördüğünde "enable" komutu yollar; okuma ancak ondan sonra başlar.
// İstem (prompt) metni ve ek adları hiçbir durumda postMessage'a konmaz: içerik betiğinin onlara ihtiyacı yok.

(() => {
  if (window.__tokenForecastHook) return;
  window.__tokenForecastHook = true;

  const COMPLETION_RE = /\/api\/organizations\/([^/]+)\/chat_conversations\/([^/?#]+)\/(retry_)?completion(?:[?#]|$)/;
  const INTERESTING = /"(?:message_start|text_delta|message_limit|message_delta|message_stop)"/;
  const MAX_TEXT = 2 * 1024 * 1024;
  const nativeFetch = window.fetch;
  let origFetch = nativeFetch; // site fetch'i sonradan değiştirirse burası güncellenir (aşağıya bak)
  let seq = 0;
  let enabled = false; // onay gelene kadar hiçbir şey okunmaz (yukarıdaki nota bak)

  const post = (payload) => {
    try { window.postMessage({ __tokenForecast: 1, ...payload }, location.origin); } catch (_) {}
  };

  function summarizeBody(body) {
    if (typeof body !== "string") return null;
    try {
      const j = JSON.parse(body);
      // Yalnızca tanı için alan ADLARI ve sayılar; istem metni ve dosya adları buradan çıkmaz
      return {
        promptChars: typeof j.prompt === "string" ? j.prompt.length : 0,
        attachments: Array.isArray(j.attachments) ? j.attachments.length : 0,
        files: Array.isArray(j.files) ? j.files.length : 0,
        keys: Object.keys(j).slice(0, 40).map((k) => String(k).slice(0, 40))
      };
    } catch (_) { return null; }
  }

  async function readStream(stream, id) {
    const reader = stream.getReader();
    const dec = new TextDecoder();
    let buf = "", text = "", model = null, messageLimit = null, stopReason = null, truncated = false, aborted = false;
    const handle = (record) => {
      if (!INTERESTING.test(record)) return;
      const line = record.split("\n").find((l) => l.startsWith("data:"));
      if (!line) return;
      let j;
      try { j = JSON.parse(line.slice(5)); } catch (_) { return; }
      if (j.type === "message_start") model = j.message?.model || model;
      else if (j.type === "content_block_delta" && j.delta?.type === "text_delta") {
        if (text.length < MAX_TEXT) text += j.delta.text || ""; else truncated = true;
      } else if (j.type === "message_limit") messageLimit = j.message_limit || null;
      else if (j.type === "message_delta") stopReason = j.delta?.stop_reason || stopReason;
    };
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        if (buf.includes("\r")) buf = buf.replace(/\r\n/g, "\n"); // SSE satır sonu CRLF de olabilir
        let idx;
        while ((idx = buf.indexOf("\n\n")) >= 0) {
          handle(buf.slice(0, idx));
          buf = buf.slice(idx + 2);
        }
      }
      if (buf) handle(buf);
    } catch (_) {
      aborted = true; // kullanıcı durdurdu ya da bağlantı koptu
    }
    post({ kind: "done", id, model, text, truncated, messageLimit, stopReason, aborted, at: Date.now() });
  }

  // ---------- Yeni arayüzün akışı ----------
  const TIMELINE_RE = /\/claudeai-rpc\/[\w.]*ConversationService\/StreamTimeline(?:[?#]|$)/;
  // STREAM_MAX: akış saklanmaz, yalnızca içinden geçilir; sınır sonsuz akışa karşıdır. (8 MB'ta uzun bir sohbet günü sınıra dayanıp ücretsiz
  // planın tek kullanım kaynağını sayfa yenilenene kadar kesiyordu.)
  const STREAM_MAX = 256 * 1024 * 1024, FRAME_MAX = 16 * 1024, LINE_MAX = 32 * 1024;
  const varint = (b, i, end) => {
    let v = 0;
    for (let k = 0, m = 1; k < 10 && i < end; k++, m *= 128) { const x = b[i++]; v += (x & 127) * m; if (x < 128) return [v, i]; }
    return null;
  };
  // b[i, end) bir protobuf iletisi olarak ayrışıyorsa alanları, ayrışmıyorsa null. t: tür (0 tam sayı, 1 double, 2 iç alan)
  function protoFields(b, i, end) {
    const out = [];
    while (i < end) {
      const tag = varint(b, i, end);
      if (!tag || tag[0] < 8) return null;
      const t = tag[0] % 8; i = tag[1];
      if (t === 0) { const v = varint(b, i, end); if (!v) return null; out.push({ t, v: v[0] }); i = v[1]; }
      else if (t === 1) { if (i + 8 > end) return null; out.push({ t, v: new DataView(b.buffer, b.byteOffset + i, 8).getFloat64(0, true) }); i += 8; }
      else if (t === 5) { if (i + 4 > end) return null; i += 4; }
      else if (t === 2) { const n = varint(b, i, end); if (!n || n[1] + n[0] > end) return null; out.push({ t, s: n[1], e: n[1] + n[0] }); i = n[1] + n[0]; }
      else return null;
    }
    return out;
  }
  // Çerçevedeki limit pencereleri: { "5h": { utilization, resets_at }, "7d": … } ya da null
  function limitWindows(b) {
    const found = {}, now = Date.now() / 1000;
    const labelOf = (f) => (f.t === 2 && f.e - f.s === 2 ? { "53,104": "5h", "55,100": "7d" }[`${b[f.s]},${b[f.s + 1]}`] : null);
    const values = (fs, w, depth) => {
      for (const f of fs) {
        if (f.t === 1 && w.utilization === null && f.v >= 0 && f.v <= 1.5) w.utilization = f.v;
        else if (f.t === 0 && w.resets_at === null && f.v > now - 3600 && f.v < now + 8 * 86400) w.resets_at = f.v;
        else if (f.t === 2 && depth < 4) { const sub = protoFields(b, f.s, f.e); if (sub) values(sub, w, depth + 1); }
      }
    };
    const walk = (s, e, depth) => {
      const fs = protoFields(b, s, e);
      if (!fs) return;
      const lab = fs.find(labelOf);
      if (lab) { const w = { utilization: null, resets_at: null }; values(fs.filter((f) => f !== lab), w, 0); if (w.resets_at !== null) found[labelOf(lab)] ||= w; return; }
      if (depth < 8) for (const f of fs) if (f.t === 2 && f.e > f.s) walk(f.s, f.e, depth + 1);
    };
    walk(0, b.length, 0);
    // proto3 sıfırı yazmaz: öteki pencerenin yüzdesi okunduysa yüzdesi olmayan pencere %0'dır; hiçbiri okunmadıysa çerçeve limit değildir
    const ws = Object.values(found);
    if (!ws.some((w) => w.utilization !== null)) return null;
    for (const w of ws) w.utilization ??= 0;
    return found;
  }
  const seenFrames = [];
  function onPlainFrame(b) {
    const windows = b.length ? limitWindows(b) : null;
    if (!windows) return;
    const key = Object.entries(windows).map(([k, w]) => `${k}:${w.utilization}:${w.resets_at}`).join("|") + ":" + b.length;
    if (seenFrames[seenFrames.length - 1] === key) return; // akış yeniden bağlanınca son çerçeve yinelenir
    seenFrames.push(key); if (seenFrames.length > 8) seenFrames.shift();
    post({ kind: "limits", messageLimit: { windows }, at: Date.now() });
  }
  const join = (a, b) => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  // Ham Connect çerçeveleri. Sıkıştırılmış (bayrak 1), bitiş (2) ve büyük çerçeveler okunmadan atlanır.
  function frameReader() {
    let buf = new Uint8Array(0), skip = 0;
    return (chunk) => {
      if (skip) { const n = Math.min(skip, chunk.length); skip -= n; chunk = chunk.subarray(n); }
      buf = buf.length ? join(buf, chunk) : chunk;
      while (buf.length >= 5) {
        const len = buf[1] * 16777216 + (buf[2] << 16) + (buf[3] << 8) + buf[4];
        if (buf[0] !== 0 || len > FRAME_MAX) { const have = Math.min(buf.length - 5, len); skip = len - have; buf = buf.subarray(5 + have); if (skip) return; continue; }
        if (buf.length < 5 + len) return;
        onPlainFrame(buf.slice(5, 5 + len)); buf = buf.subarray(5 + len);
      }
    };
  }
  // SSE biçimi: her "data:" satırı bir çerçevenin base64'ü. İlk 8 karakter çerçeve başlığını verir; düz çerçeve değilse satır çözülmez.
  function sseReader() {
    const dec = new TextDecoder("latin1"); let buf = "", drop = false;
    const line = (l) => {
      if (!l.startsWith("data:")) return;
      const s = l.slice(5).trim().replace(/-/g, "+").replace(/_/g, "/");
      if (s.length < 8 || s.length > LINE_MAX || atob(s.slice(0, 8)).charCodeAt(0) !== 0) return;
      const raw = atob(s), b = Uint8Array.from(raw, (c) => c.charCodeAt(0));
      frameReader()(b);
    };
    return (chunk) => {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) { if (!drop) { try { line(buf.slice(0, i)); } catch (_) {} } drop = false; buf = buf.slice(i + 1); }
      if (buf.length > LINE_MAX) { drop = true; buf = ""; }
    };
  }
  async function readTimeline(res) {
    const ct = res.headers.get("content-type") || "";
    const feed = ct.includes("connect+proto") ? frameReader() : ct.includes("event-stream") ? sseReader() : null;
    if (!res.ok || !res.body || !feed) return;
    const reader = res.clone().body.getReader();
    let total = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        total += value.length; feed(value);
        if (total > STREAM_MAX) { reader.cancel().catch(() => {}); return; }
      }
    } catch (_) {}
  }

  let sawCompletion = 0, probes = 0, perfSeen = 0;
  const perfPaths = new Set();
  // Tanı: sayfanın açtığı Worker'lar (gönderim worker'dan yapılıyorsa fetch kancası onu göremez)
  try {
    const OW = window.Worker;
    if (OW) window.Worker = new Proxy(OW, {
      construct(t, args, target) {
        try { if (enabled) post({ kind: "worker", path: new URL(String(args[0]), location.href).pathname.slice(0, 120) }); } catch (_) {}
        return Reflect.construct(t, args, target); // target: sayfa Worker'dan türetilmiş bir sınıf kuruyorsa o sınıf bozulmasın
      }
    });
  } catch (_) {}
  // Döngü koruması: sitenin fetch'i "önceki fetch" olarak bizim sarmalayıcıyı çağırırsa, aynı adrese ait
  // iç içe çağrı doğrudan yerel fetch'e gider (sonsuz döngü olmaz, ilk çağrı zaten işlendi).
  const inflight = new Map();
  const wrapper = function (input, init) {
    let url = "";
    try { url = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url || ""; } catch (_) {}
    if (inflight.get(url) > 0) return nativeFetch.apply(window, arguments);
    inflight.set(url, (inflight.get(url) || 0) + 1);
    const release = () => { const n = (inflight.get(url) || 1) - 1; if (n > 0) inflight.set(url, n); else inflight.delete(url); };
    let out;
    try { out = wrapped(url, input, init, arguments); } catch (e) { release(); throw e; }
    Promise.resolve(out).then(release, release);
    return out;
  };
  const wrapped = function (url, input, init, args) {
    if (!enabled) return origFetch.apply(window, args); // onay yok: isteğe de cevaba da bakılmaz
    if (url && TIMELINE_RE.test(url)) {
      const p = origFetch.apply(window, args);
      p.then((res) => { try { readTimeline(res); } catch (_) {} }, () => {});
      return p;
    }
    const m = url && COMPLETION_RE.exec(url);
    if (!m) {
      // Tanı: gönderim isteği beklediğimiz adrese uymuyor olabilir. Yalnızca yol (kimlikler maskeli) bildirilir.
      if (probes < 20 && !/\/assets\//.test(url) && /completion|append_message|\/messages?\b/i.test(url)) {
        probes++;
        try { post({ kind: "probe", path: new URL(url, location.href).pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id") }); } catch (_) {}
      }
      return origFetch.apply(window, args);
    }
    sawCompletion++;

    const id = `${Date.now()}-${++seq}`;
    post({ kind: "send", id, org: m[1], conv: m[2], retry: !!m[3], body: summarizeBody(init?.body), at: Date.now() });

    const p = origFetch.apply(window, args);
    p.then((res) => {
      try {
        const ct = res.headers.get("content-type") || "";
        if (res.ok && res.body && ct.includes("event-stream")) readStream(res.clone().body, id);
        else {
          post({ kind: "done", id, error: res.status, at: Date.now() });
          // Limit dolduğu için reddedilen gönderim akış yerine küçük bir JSON döndürür; limit yüzdeleri onun içindedir
          if (!res.ok && ct.includes("json")) res.clone().json().then((j) => {
            const dig = (o, d) => (!o || typeof o !== "object" || d > 4 ? null : o.windows && typeof o.windows === "object" ? o : Object.values(o).reduce((a, v) => a || dig(typeof v === "string" && v.includes('"windows"') ? (() => { try { return JSON.parse(v); } catch (_) { return null; } })() : v, d + 1), null));
            const ml = dig(j, 0); if (ml) post({ kind: "limits", messageLimit: { windows: ml.windows }, at: Date.now() });
          }).catch(() => {});
        }
      } catch (_) {}
    }, () => post({ kind: "done", id, error: "network", at: Date.now() }));
    return p;
  };
  // claude.ai (ya da bir kütüphane) window.fetch'i sonradan kendi sürümüyle değiştirir; o zaman bizim sarmalayıcı
  // devreden çıkardı. Tanımlayıcıyla fetch'i kilitliyoruz: dışarıdan atanan her yeni fetch "içteki" fetch olur,
  // sayfanın gördüğü window.fetch hep bizim sarmalayıcı kalır ve istek yine bizden geçer.
  try {
    Object.defineProperty(window, "fetch", {
      configurable: true, enumerable: true,
      get() { return wrapper; },
      set(v) { if (typeof v === "function" && v !== wrapper) origFetch = v; }
    });
  } catch (_) { window.fetch = wrapper; }
  // Yedek tanı: fetch'i atlayan bir yol var mı? (yalnızca adres yolu, kimlikler maskeli)
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        // claude.ai'nin API adresleri (tekilleştirilmiş, en fazla 20): gönderim nereye gidiyor görmek için
        let pth = ""; try { pth = new URL(e.name).pathname; } catch (_) {}
        // Yalnızca mesaj gönderimiyle ilgili olabilecek adresler (günlüğü doldurmasın)
        if (!enabled || !pth.startsWith("/api/") || perfSeen >= 10 || !/completion|append|message|stream|retry/i.test(pth)) continue;
        const masked = pth.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id");
        if (perfPaths.has(masked)) continue;
        if (true) {
          perfPaths.add(masked); perfSeen++;
          try { post({ kind: "perf", path: new URL(e.name).pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id"), via: e.initiatorType }); } catch (_) {}
        }
      }
    }).observe({ type: "resource", buffered: false });
  } catch (_) {}
  // İçerik betiği "ping" atınca kanca durumunu bildirir (fetch başkası tarafından değiştirilmiş mi?)
  // "enable": kullanıcı onay verdi, okumaya başla. "disable": onay geri alındı.
  window.addEventListener("message", (e) => {
    if (e.source !== window || e.origin !== location.origin) return;
    const cmd = e.data?.__tokenForecastCmd;
    if (cmd === "enable") enabled = true;
    else if (cmd === "disable") enabled = false;
    else if (cmd === "ping") post({ kind: "hello", wrapped: window.fetch === wrapper, enabled, sawCompletion, at: Date.now() });
  });
  // Bazı kütüphaneler fetch.toString() ile yerel olup olmadığını kontrol eder
  try { wrapper.toString = () => origFetch.toString(); } catch (_) {}
})();
