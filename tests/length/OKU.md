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

**Kısa cevaplı istekler (`s_fact`, `s_calc`, `s_mini`).** Tek bilgi sorusu ("Who wrote …?"), tek hesap ("denklemi çöz") ve tek küçük metin (şiir, fıkra) WildBench'te neredeyse yok (5 örnek), o yüzden regresyon bunları göremedi ve 2–2,6 kat uzun bekledi. AlpacaEval ile `tests/quality` (Claude 5.5) cevaplarında ölçüldü:

| | cevap | %80 aralığın tutması: önce → sonra | tipik sapma: önce → sonra |
|---|---|---|---|
| tek bilgi | 32 | %56 → %94 | 2,3 → 1,5 kat |
| tek hesap | 20 | %55 → %90 | 2,3 → 1,6 kat |
| küçük metin | 24 | %33 → %88 | 3,0 → 1,9 kat |

Ağırlıklar elle ve aynı cevaplara bakılarak seçildi (bağımsız bir sınama değil); farklı istem sayısı 40'ın altında. `tests/quality` cevaplarında "en fazla 400 kelime" sınırı var, bu yüzden uzun cevap yönünde bir düzeltme bilerek yapılmadı.

**Denenip bırakılan: "Hızlı ayar".** Kullanıcının son sohbetlerini cihazda sayıp limiti ve cevap uzunluğunu ilk günden öğrenmek. Ağır kullanan 80 sanal kullanıcıda ilk 3 mesajın aralığı 6,5 → 5,7 kat, 4. mesajdan sonra fark ≈ 0. Buna karşılık claude.ai'den bir anda 100'den fazla sohbet çekmek gerekiyordu. Eklenmedi.

**Eski ve yeni motor yarışı (0.17):** `ESKI=<0.15+ eklenti klasörü> USERS=150 node yaris.mjs`. İstemler ve cevap uzunlukları gerçek, kullanıcılar ve limitler sanal. `CAP`: gerçek limitin önsele oranı, `BASKA`: başka cihazdan harcama olasılığı, `DUNYA=eski`: gerçek düşünme payları 0.16'nın varsaydığı gibi.

| 0.16 → 0.17, 150 kullanıcı | 4–10. mesaj | 11–25 | 26–80 |
|---|---|---|---|
| pahalı mesaj: aralık (kat) · tutma | 4,4 → 3,5 · %83 → %85 | 3,3 → 2,8 · %81 → %83 | 3,1 → 2,7 · %81 → %87 |
| pahalı mesaj: tipik hata | 1,45 → 1,43 | 1,43 → 1,30 | 1,39 → 1,25 |
| kısa soru: aralık · tutma | 7,1 → 5,9 · %79 → %76 | 6,3 → 5,6 · %77 → %77 | 6,1 → 5,5 · %79 → %77 |

`DUNYA=eski`de (60 kullanıcı) pahalı mesajlarda 0.17 yine daha dar (4,0 → 3,3 kat), kısa sorularda tutma 3–5 puan düşük. `CAP=0,45`te ilk 10 mesajda kısa soruların tutması %64 (0.16'da %73).

**Düşünme payı ve sözcükleyici** (`gercek.mjs`; `VERI` içinde `bb/` = [petergpt/bullshit-benchmark](https://github.com/petergpt/bullshit-benchmark), `GIT_LFS_SKIP_SMUDGE=1` ile klonla): API'nin bildirdiği çıktı tokenı ile cevabın metni karşılaştırıldı.
- Metnin token sayısı: yeni modellerde tahminimizin 1,20–1,26 katı, 4.6 ve öncesinde 0,85 katı.
- Düşünme ÷ görünen cevap: Düşük 0,03–0,5; Orta ≈ 0–0,3; Yüksek 0,1–1,35 (sohbette az, kodlamada çok); Maks. 2,5–17. Ara değerler Anthropic'in effort belgesindeki örneklerden, herkese açık kodlama ölçümlerinden ve Artificial Analysis'in görev başına token oranlarından.
- 4.154 cevapta maliyet aralığının tutması %66 → %80, tipik hata 1,82 → 1,56 kat. Payların bir bölümü aynı cevaplara bakılarak seçildi (bağımsız sınama değil); sorular tek mesajlık ve İngilizce. Türkçe metin için gerçek token ölçümü yok.

**Sınırlar**
- Cevapların çoğu eski modellerden (Claude 3 / 3.5); 5.6'nın daha uzun ya da kısa yazması ilk mesajlarda hata olarak kalır, ölçtükçe düzelir.
- Veride araç kullanan (dosya, kod, arama) çok adımlı işler yok. Onlar için `toolFromTurns` son turlara bakar; oynaklığı varsayımdır.
- Türkçe kavramlar İngilizce karşılıklarının ağırlığını kullanır; Türkçe istemle ayrıca ölçülmedi.
