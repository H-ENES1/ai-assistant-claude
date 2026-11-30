// lib/pill-mode.js: "yalnızca gerektiğinde göster" kararı
import { pillNeeded, PILL_AUTO } from "../extension/lib/pill-mode.js";
let ok = 0, bad = 0;
const check = (name, cond) => { if (cond) ok++; else { bad++; console.log("✗", name); } };
const base = { auto: true, open: false, empty: false, sessMid: 0.4, warnings: [], usedPct: 30 };

check("ayar kapalıyken hep görünür", pillNeeded({ ...base, auto: false }) === true);
check("varsayılan argümanla görünür", pillNeeded() === true);
check("hafif mesaj, uyarı yok: gizli", pillNeeded(base) === false);
check("boş kutu: gizli", pillNeeded({ ...base, empty: true, sessMid: 0 }) === false);
check("kart açık: görünür", pillNeeded({ ...base, open: true }) === true);
check("ağır mesaj (eşik): görünür", pillNeeded({ ...base, sessMid: PILL_AUTO.HEAVY_PCT }) === true);
check("eşiğin hemen altı: gizli", pillNeeded({ ...base, sessMid: PILL_AUTO.HEAVY_PCT - 0.01 }) === false);
check("boşken ağırlık sayılmaz", pillNeeded({ ...base, empty: true, sessMid: 50 }) === false);
check("sığmayabilir uyarısı: görünür", pillNeeded({ ...base, warnings: [{ sev: "warn", text: "x" }] }) === true);
check("sığmaz uyarısı: görünür", pillNeeded({ ...base, warnings: [{ sev: "crit", text: "x" }] }) === true);
check("bilgi notu tek başına göstermez", pillNeeded({ ...base, warnings: [{ sev: "info", text: "x" }] }) === false);
check("limit %80 dolu: görünür", pillNeeded({ ...base, usedPct: PILL_AUTO.NEAR_PCT }) === true);
check("limit %79: gizli", pillNeeded({ ...base, usedPct: 79 }) === false);
check("kullanım bilinmiyor: gizli", pillNeeded({ ...base, usedPct: null }) === false);
check("bozuk uyarı listesi çökmez", pillNeeded({ ...base, warnings: [null, undefined] }) === false);

console.log(`pill: ${ok} geçti, ${bad} kaldı`);
if (bad) process.exit(1);
