# Cevap uzunluğu modeli: veri ve yöntem (0.15.0)

`extension/lib/forecast.js` içindeki `LENGTH` katsayıları buradaki betiklerle bulundu. Veri setleri depoya konmadı; yalnızca katsayılar kullanılıyor.

| Kaynak | Ne | Sayı |
|---|---|---|
| [WildBench v2](https://github.com/allenai/WildBench) | gerçek kullanıcı sohbetleri (çoğu geçmişli), Claude 3.5 Sonnet cevapları | 1.024 |
| [AlpacaEval](https://github.com/tatsu-lab/alpaca_eval) | tek mesaj, Claude 3.5 Sonnet ve Claude 3 Opus cevapları | 805 + 805 |
| `tests/quality/answers` | bu depodaki Claude 5.5 cevapları (yalnızca 0.15 ve yarış) | 144 |

**Tekrar:** `VERI=<klasör> node veri.mjs && node ozellik.mjs && python3 fit.py` (klasörde `wb/` = WildBench deposu, `ae/results/` = AlpacaEval sonuçları). `fit.py` katsayıları `length.json` olarak yazar.

**0.16 modeli.** Özellikler: mesajın ve istenen cevabın uzunluğu, önceki cevaplar ve `CONCEPTS` (17 kavram: makale, açıklama, sınıflandırma, kod, kısa/ayrıntılı isteği …). Belirsizlik de mesaja göre değişir. Hedef kitle WildBench (gerçek kullanıcılar); AlpacaEval 0,6 ağırlıkla ve ayrı bir kaynak terimiyle girer.

| gerçek sohbetler, 5 katlı çapraz doğrulama | %80 aralığın genişliği | tutma |
|---|---|---|
| 0.15 | 5,1 kat | %80 |
| 0.16 | 3,8 kat | %80 |

Kavramların yerine bütün sözcükler (TF-IDF) kullanılsa sapma biraz daha küçülürdü (0,66'ya karşı 0,68) ama yalnızca İngilizcede çalışır ve eklentiyi büyütürdü.

**Denenip bırakılan: "Hızlı ayar".** Kullanıcının son sohbetlerini cihazda sayıp limiti ve cevap uzunluğunu ilk günden öğrenmek. Ağır kullanan 80 sanal kullanıcıda ilk 3 mesajın aralığı 6,5 → 5,7 kat, 4. mesajdan sonra fark ≈ 0. Buna karşılık claude.ai'den bir anda 100'den fazla sohbet çekmek gerekiyordu. Eklenmedi.

**Eski ve yeni motor yarışı:** `ESKI=<0.14 eklenti klasörü> USERS=150 CAP=1 node yaris.mjs`. İstemler ve cevap uzunlukları gerçek, kullanıcılar ve limitler sanal.
`CAP`: gerçek limitin yeni önsele oranı. 0,25 ve 0,45 ile de bakıldı: önsel yanlışsa ilk 3–10 mesajda aralık gerçeği hedeften az kapsar, sonra düzelir.

**Sınırlar**
- Cevapların çoğu eski modellerden (Claude 3 / 3.5); 5.6'nın daha uzun ya da kısa yazması ilk mesajlarda hata olarak kalır, ölçtükçe düzelir.
- Veride araç kullanan (dosya, kod, arama) çok adımlı işler yok. Onlar için `toolFromTurns` son turlara bakar; oynaklığı varsayımdır.
- Türkçe kavramlar İngilizce karşılıklarının ağırlığını kullanır; Türkçe istemle ayrıca ölçülmedi.
