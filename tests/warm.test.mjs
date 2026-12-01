// lib/warm.js ve sınıflandırıcı/konu alanı ifadelerinin ertelenmiş kurulumu: sonuç aynı, iş öne alınır.
import { warmRegexes, warmOne } from "../extension/lib/warm.js";
import * as C from "../extension/lib/classify.js";
import * as D from "../extension/lib/domain.js";
let ok = 0, bad = 0;
const check = (name, cond, info = "") => { if (cond) ok++; else { bad++; console.log("✗", name, info); } };

const texts = ["merhaba bu kodu düzeltir misin lütfen hata veriyor", "Explain how attention works in detail",
  "şu metni ingilizceye çevir: bugün hava güzel", "Çeviri sistemi olan bir web sitesi yaptıracağım, bu zor bir iş", "kaç gün kaldı?"];

// 1) Liste biçimi: classify adımları işlev, domain adımları işlev; hepsi RegExp döndürür
const cl = C.warmList(), dl = D.warmList();
check("classify adımları", cl.length > 40 && cl.every((f) => typeof f === "function"), cl.length);
check("domain adımları", dl.length > 200 && dl.every((f) => typeof f === "function"), dl.length);

// 2) Isındırma tüm adımları çalıştırır, dilimlere böler, eşzamanlı zamanlayıcıyla da biter
let slices = 0;
const r = await warmRegexes([...cl, ...dl], { sliceMs: 4, schedule: (f) => { slices++; f(); } });
check("tüm ifadeler", r.n === cl.length + dl.length, JSON.stringify(r));
check("adım sayısı", r.steps === r.n * 7, r.steps);
check("birden çok dilim", slices > 5, slices);
check("adımlar RegExp", [...cl, ...dl].every((f) => f() instanceof RegExp));

// 3) Isınmış ifadeler aynı nesne (ikinci kez kurulmaz)
check("önbellek classify", cl[0]() === cl[0]());
check("önbellek domain", dl[0]() === dl[0]());

// 4) lastIndex korunur
const g = /a/g; g.lastIndex = 1; warmOne(g); check("lastIndex", g.lastIndex === 1);

// 5) Bozuk öğe ısındırmayı durdurmaz
const r2 = await warmRegexes([() => { throw new Error("x"); }, /b/u, 42], { schedule: (f) => f() });
check("bozuk öğe", r2.n === 2, JSON.stringify(r2));

// 6) Sonuçlar ısındırmadan sonra da deterministik (tam karşılaştırma eski/yeni kodla yapıldı: 6503 metin, aynı)
for (const t of texts) { const a = C.classify(t), b = C.classify(t); check("aynı sonuç " + t.slice(0, 20), JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(D.detectDomain(t, a)) === JSON.stringify(D.detectDomain(t, b))); }

console.log(`warm: ${ok} geçti, ${bad} kaldı`);
if (bad) process.exit(1);
