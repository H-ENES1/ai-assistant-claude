// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Sınıflandırıcı ve konu alanı ifadelerini tarayıcı boştayken kurar ve derletir.
// Neden: Türkçe harfler için kelime sınırı \p{L}/\p{N} sınıflarıyla yazıldı (classify.js toUnicode, domain.js W).
// V8 bu ifadeleri ilk çalıştırmada derler, sonra bir kez daha (makine koduna); tek baytlık ve iki baytlık metin
// (ş, ğ, ı) için ayrı ayrı. Isındırılmazsa bu maliyet ilk tahmine biner (ölçüm, masaüstü Chromium: ilk
// classify + detectDomain ≈ 390 ms, ısındırınca ≈ 6 ms; 4 kat yavaş işlemcide ≈ 1,3 sn → ≈ 22 ms).
// Sonuç değişmez: yalnızca iş öne alınır. Her ifade için kurma ve her (örnek, çalıştırma) ayrı adımdır;
// adımlar kısa dilimlerle çalışır, her dilim sonunda sıra tarayıcıya geri verilir.

const SAMPLES = ["warm up the cache", "ısınma: şu ğ"]; // tek baytlık ve iki baytlık metin
const RUNS = 3; // yorumlayıcı → yükseltme işareti → makine kodu

const runOnce = (re, s) => { const li = re.lastIndex; re.lastIndex = 0; re.test(s); re.lastIndex = li; };

export function warmOne(re) { for (const s of SAMPLES) for (let k = 0; k < RUNS; k++) runOnce(re, s); }

// list: RegExp ya da RegExp döndüren işlev (ifadeyi ilk çağrıda kuran adım) dizisi.
// Dönen söz { n, ms, steps } ile çözülür (ms: dilimlerde harcanan toplam süre).
// sliceMs: bir dilimde en fazla ne kadar çalışılsın (tek adım bunu aşabilir; bölünemez).
export function warmRegexes(list, { sliceMs = 8, now = () => performance.now(), schedule = defaultSchedule } = {}) {
  const items = [...new Set(list)].filter((r) => r instanceof RegExp || typeof r === "function");
  const steps = [];
  for (const it of items) {
    let re = it instanceof RegExp ? it : null;
    if (!re) steps.push(() => { re = it(); });
    for (const s of SAMPLES) for (let k = 0; k < RUNS; k++) steps.push(() => { if (re instanceof RegExp) runOnce(re, s); });
  }
  let i = 0, ms = 0;
  return new Promise((done) => {
    const step = () => {
      const t0 = now();
      while (i < steps.length) {
        try { steps[i](); } catch (_) {}
        i++;
        if (now() - t0 >= sliceMs) break;
      }
      ms += now() - t0;
      if (i < steps.length) schedule(step); else done({ n: items.length, steps: steps.length, ms });
    };
    schedule(step);
  });
}

function defaultSchedule(fn) {
  if (typeof requestIdleCallback === "function") requestIdleCallback(fn, { timeout: 2000 });
  else setTimeout(fn, 16);
}
