// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// "Yalnızca gerektiğinde göster" (settings.pillAuto): hap claude.ai'de sessiz kalır, şu durumlarda görünür:
//   - bir uyarı var (sığmayabilir / sığmaz, bağlam doluyor, kullanım okunamadı, ek sorunu…: sev "warn" ya da "crit"),
//   - mesaj ağır: 5 saatlik limitin en az HEAVY_PCT'si (Tiko'nun "zorlanma" eşiğiyle aynı, ölçülmedi, seçildi),
//   - 5 saatlik limitin en az NEAR_PCT'si dolu (limit yaklaşırken her mesaj önemli),
//   - kullanıcı kartı açmış (yazarken kapanıp kaybolmasın).
// Bildirim kartı (model önerisi, ipuçları) bu ayardan etkilenmez; onları Görünüm ayarları yönetir.
export const PILL_AUTO = { HEAVY_PCT: 5, NEAR_PCT: 80 };

export function pillNeeded({ auto = false, open = false, empty = true, sessMid = 0, warnings = [], usedPct = null } = {}) {
  if (!auto || open) return true;
  if ((warnings || []).some((w) => w && (w.sev === "warn" || w.sev === "crit"))) return true;
  if (!empty && Number(sessMid) >= PILL_AUTO.HEAVY_PCT) return true;
  if (usedPct != null && Number(usedPct) >= PILL_AUTO.NEAR_PCT) return true;
  return false;
}
