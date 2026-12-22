# Cevap uzunluğu modeli: veri ve yöntem (0.15.0)

`extension/lib/forecast.js` içindeki `LENGTH` katsayıları buradaki betiklerle bulundu. Veri setleri depoya konmadı; yalnızca katsayılar kullanılıyor.

| Kaynak | Ne | Sayı |
|---|---|---|
| [WildBench v2](https://github.com/allenai/WildBench) | gerçek kullanıcı sohbetleri (çoğu geçmişli), Claude 3.5 Sonnet cevapları | 1.024 |
| [AlpacaEval](https://github.com/tatsu-lab/alpaca_eval) | tek mesaj, Claude 3.5 Sonnet ve Claude 3 Opus cevapları | 805 + 805 |
| `tests/quality/answers` | bu depodaki Claude 5.5 cevapları (400 kelimeyle sınırlı istendi) | 144 |

**Tekrar:** `VERI=<klasör> node veri.mjs && node ozellik.mjs && node k55.mjs && python3 fit.py` (klasörde `wb/` = WildBench deposu, `ae/results/` = AlpacaEval sonuçları).

**Sonuç** (log uzunlukta kalan sapma, 5 katlı çapraz doğrulama; küçük olan iyi):

| | sabit sayı | 0.14 (CASTILLO) | 0.15 |
|---|---|---|---|
| tek mesaj | 0,63–0,76 | 0,88–0,95 | 0,60–0,69 |
| geçmişli sohbet | 0,84 | | 0,55 |

Eski model, "her cevap aynı uzunlukta" demekten bile kötüydü.

**Eski ve yeni motor yarışı:** `ESKI=<0.14 eklenti klasörü> USERS=150 CAP=1 node yaris.mjs`. İstemler ve cevap uzunlukları gerçek, kullanıcılar ve limitler sanal.
`CAP`: gerçek limitin yeni önsele oranı. 0,25 ve 0,45 ile de bakıldı: önsel yanlışsa ilk 3–10 mesajda aralık gerçeği hedeften az kapsar, sonra düzelir.

**Sınırlar**
- Cevapların çoğu eski modellerden (Claude 3 / 3.5); 5.6'nın daha uzun ya da kısa yazması ilk mesajlarda hata olarak kalır, ölçtükçe düzelir.
- Veride araç kullanan (dosya, kod, arama) çok adımlı işler yok. Onlar için `toolFromTurns` son turlara bakar; oynaklığı varsayımdır.
- Türkçe istem az; dil etkisi ayrıca ölçülmedi.
