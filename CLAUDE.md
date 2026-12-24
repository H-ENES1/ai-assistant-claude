# CLAUDE.md — Token Tahmini / Token Forecast

Chromium (Chrome/Opera) Manifest V3 eklentisi. claude.ai'de bir mesajı göndermeden önce 5 saatlik/haftalık limitin ne kadarının harcanacağını tahmin eder, uygun model/effort önerir, limit bitmeden uyarır. Türkçe + İngilizce. Sahibi: Üstad (öğrenci, sıfır bütçe, ücretli API yok). Kullanıcıyla Türkçe konuş.

## Yapı

```
extension/              ← tarayıcıya yüklenen klasör (manifest.json burada)
  background.js         service worker; kullanım okuma, bildirim, rozet, kalibrasyonun TEK yazıcısı
  inject/hook.js        MAIN world; fetch'i sarar, cevap akışından (SSE) kullanımı okur
  content/content.js    sayfa mantığı: prompt/ek okuma, tahmin, panel (hap), onSend/onDone
  popup/                popup + tam sayfa "Ayrıntılar" (popup.html?view=tab)
  lib/                  usage, tokens, classify, forecast, calibrate, conversation,
                        attachments, context, page, i18n, panel, advisor (model önerisi), config (bağlantılar),
                        report (haftalık rapor, harcama hızı, "neden bu kadar"), learn + learn-weights (öğrenen model),
                        contrib (topluluk katkısı + birleştirme), community-priors (topluluk önselleri; aggregate üretir),
                        tiko-state (maskotun durum makinesi, saf) + tiko-body (yaylı beden, saf; site de kullanır) + tiko (ölçüm ve çizim, Shadow DOM)
  popup/report.*        haftalık rapor sayfası
  lib/eco.js            kurtarılan su ve enerji: kaçınılan işlem → token → Wh → mL, birim seçimi (rapor-su)
  _locales/{en,tr}/     tüm kullanıcı metinleri
tests/                  unit, learn, report, contrib, advisor (+rec-cases.json), denetim, privacy, tiko, eco testleri;
                        e2e.cjs + tiko.e2e.cjs + rapor-su.e2e.cjs (Playwright, sahte claude.ai)
tests/quality/          öneri kalitesi ölçümü: RAPOR.md (sonuç), run.md (yeniden çalıştırma), build-prompts/blind/analyze betikleri
tests/ml/               train.tsv (600 kısa), train2.tsv (633 uzun/yapıştırılmış içerikli; train2.meta.tsv: dil, alan, kaynak),
                        test.tsv + test2.tsv (120+120, ayrı yazılmış), test3.tsv (350, set 4: YANMIŞ, bilgi amaçlı),
                        test4.tsv (300, KÖR SET 5), train.mjs (eğit + karşılaştır; ağırlığı yalnız --write ile yazar)
tests/blind4.mjs        set 4 ölçümü (domain-cases4.json + ml/test3.tsv): iş türü, alan, model/effort; eşik yok, yalnız set bütünlüğü denetlenir
tests/blind5.mjs        kör set 5 ölçümü (domain-cases5.json + ml/test4.tsv); --base=<klasör> ile "önce" sürümü yan yana; --check yalnız bütünlük
tools/                  build-release.mjs (küçültülmüş mağaza paketi), aggregate.mjs (topluluk katkılarını birleştir),
                        domain-dict.mjs (+domain-dict/sozluk.json: kör yazılmış alan sözlüğünü eleyip lib/domain.js'e yazar)
.github/ISSUE_TEMPLATE/ katki.yml (topluluk verisi), anket.yml, hata.yml
site/                   index.html (artifact sürümü, tek dosya) + build/ (kaynak; `python site/build/build.py` → docs/, ayrıntı build/OKU.md)
docs/                   GitHub Pages çıktısı (elle düzenlenmez, build.py üretir): / = tr, /en/ … /zh/, app.js, sitemap.xml
```

## Testler (her değişiklikten sonra çalıştır)

```
npm install   # kökte: esbuild + playwright
npm run test   # birim + öğrenme + rapor + katkı + model önerisi (72 prompt: uygunluk ≥ %96, "gerekenden hafif öneri" = 0 olmalı)
               # + denetim, gizlilik, Tiko, su/enerji testleri + set 4 ve set 5 bütünlük denetimi (set 5 burada ÖLÇÜLMEZ)
node tests/ml/train.mjs   # sınıflandırıcıyı eğit ve karşılaştır; ağırlık YAZMAZ. Yazmak için --write (test2'de doğruluk düşmemeli,
                          # tehlikeli hata artmamalı) VE yazılan ağırlık yeni bir kör setle ölçülmeden yayımlanmaz (aşağıda kör set 5 notu)
npm run blind5            # kör set 5 ölçümü; sonuca bakarak ayar yapılırsa set 5 yanar
npm run e2e    # Playwright, sahte claude.ai: e2e.cjs (96 kontrol) + tiko.e2e.cjs (56) + rapor-su.e2e.cjs (33) + models56.e2e.cjs (16).
               # PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS=1 şart (0.12.2'den beri e2e.cjs kendisi ayarlar);
               # yoksa arka plan servisinin istekleri sahte sunucuya gitmez ve 4-5 kontrol yanlışlıkla kırmızı olur.
               # Tiko uykusu 2 dk bekleyiş ister, varsayılan koşuda atlanır: cd tests && TIKO_SLEEP=1 node tiko.e2e.cjs (58 kontrol).
npm run perf   # ölçüm (test değil): 60 ve 600 mesajlık sohbette boşta ve tuş başına sayfa maliyeti
```

## Kurallar

- **TR ve EN birlikte:** Her yeni metin `_locales/en` ve `_locales/tr` dosyalarına aynı anahtarla eklenir. Anahtar sayıları eşit kalmalı.
- **Gizlilik (pazarlık yok):** Mesaj metni, ek ve sohbet içeriği cihazdan çıkmaz. Dışarı hiçbir istek atma; yalnızca claude.ai'nin kendi API'lerine kullanıcının oturumuyla istek.
- **Hafif model önerme hatası en kötü hata:** Tip belirsizse (confidence low) ve 8 kelimeden uzunsa Haiku önerilmez. Öneri değişikliğinde `rec-cases.json` yeni örneklerle genişlet.
- **Kalibrasyon verisi kutsaldır:** `calib`, ayarlar, sohbet etkinliği `chrome.storage.local`'da. Şema değişirse `CALIB_VERSION` artır ve eski veriyi taşı; sessizce silme.
- **Belgelenmemiş API:** claude.ai iç API'leri ve seçiciler değişebilir. Kırılgan yerler: `lib/usage.js`, `lib/page.js`, `lib/conversation.js`, `inject/hook.js`. Seçici ekleme/çıkarma yaparken listeleri koru, tek seçiciye bağlama.
- **Kopya yok:** lugia19/Claude-Usage-Extension GPL-3.0'dır; koddan kopyalama. Yalnızca ölçümler kaynak gösterilerek kullanılır (README'deki atıflar kalsın).
- Sürümü `manifest.json`'da artır, README'nin başlığıyla eşle. Minimum Chrome 116.
- Sayı biçimi: `lib/i18n.js` (`pct`, `num`); yüzde gösteriminde `!(x>0)→0`, küçük değerler 2 ondalık.

## Bilinen durum

- Gerçek claude.ai'de (Ekim 2026) doğrulandı: mesaj kutusu, model ve effort seçicileri, kullanım okuma, sayfa yoluyla ölçüm (v0.9.5'te 3 ölçüm). claude.ai mesajı bir Web Worker'dan gönderiyor; fetch kancası gönderimi görmez, asıl ölçüm yolu sayfa yapısıdır (content.js domTick). Uzun sohbetlerde eski mesajlar sayfadan kaldırılır: mesaj SAYISINA güvenme.
- Öneri kalitesi ilk kez ölçüldü (11.11.2026, `tests/quality/RAPOR.md`; 80 istem × Haiku/Sonnet/Opus, kör model hakem). Kendi başına cevaplanabilir 58 istemde: Haiku önerilen 13'ün 13'ünde Haiku cevabı ≥ 4; gerekenden hafif öneri 5 (%9, aralık %4–19); gereksiz ağır öneri 33 (%57; cevaplar 400 kelimeyle sınırlı olduğu için üst sınır). Eşikler değişmedi (kanıt yetersiz). Ölçülmeyenler: effort önerisi, Fable kademesi, uzun cevap isteyen işler, insan hakem. Yeniden çalıştırma: `tests/quality/run.md` (abonelik limitini harcar, `npm run test`'e dahil değil).
- Plan limit büyüklükleri (k) kaba önsel (topluluk önselleri gelene kadar).
- Lisans (22.10.2026 kararı): GNU AGPL-3.0-or-later (LICENSE, NOTICE). Kod açık kaynak; ad ve logo lisans dışı (AGPL madde 7(e), NOTICE). Derlenmiş JS dosya başlığında SPDX ve kaynak adresi var (https://github.com/H-ENES1/ai-assistant-claude; depo 23.10.2026 tarihinde ai-assistant-claude olarak yeniden adlandırıldı). Önceki "tüm hakları saklı" kararı ve BSL fikri terk edildi.
- Sınıflandırıcı: test2 (gündelik dil) kurallar %64 → karma %88. Gerçek kullanıcı mesajlarıyla ölçülmedi.
- **Kör set 4 (12.11.2026, 250 TR + 100 EN):** depoyu görmeyen alt ajanlar yazdı (`tests/ml/test3.tsv`, `tests/domain-cases4.json`; ölçüm `npm run blind`). İş türü: kurallar %41, yalnız metin %50, karma %50, ürün %49 (test/test2'de ürün %92/%89). Konu alanı: %66 kabul edilebilir, 64 yanlış alan, 55 "genel". Ana neden: train.tsv'de 20 kelimeden uzun örnek yok, kör setin %45'i 20 kelimeden uzun; uzun ve yapıştırılmış içerikli mesajlar `code_fix`'e kayıyor. Güven işe yarıyor: high %75, medium %60, low %23 doğru. **Bu sete bakarak kural, ağırlık ya da sözlük EKLEME**; iyileştirme yapılacaksa önce ayrı eğitim verisi yaz, sonra yeni bir kör setle ölç. (Aynı gün yapıldı: aşağıdaki kör set 5 notu; set 4 artık yanmıştır.)
- **Kör set 5 ve "uzun mesaj" denemesi (12.11.2026, dal `egitim-uzun`):**
  - **Set 4 yanmıştır:** train2.tsv onun toplu sonuçlarına göre yazıldı; artık yalnız "önce" değeri, tablolarda "bilgi amaçlı".
  - **Kör set 5** (200 TR + 100 EN, %60'ı 20–150 kelime, yapıştırılmış e-posta/tablo/makale/kod/hata çıktısı): depoyu görmeyen alt ajanlar yazdı, bağımsız ikinci etiketleyiciyle anlaşma iş türü %95,7, alan %94,3, model ailesi %85,3, effort %72,7 (model ve effort etiketleri tahmindir). Mühür commit'inden sonra içeriğine bakılmadı, **tek kez ölçüldü**, sonuca göre ayar yapılmadı. **Bu sete bakarak kural, ağırlık ya da sözlük EKLEME.**
  - Yapılanlar: train2.tsv (633 örnek), yeniden eğitim, hafif tür koruması (`classify.js` LIGHT_*: uzun mesajda model tek başına hafif tür diyemez; "yapım işi kısa soru olamaz"), Haiku kapısı `rules_heavy` (`advisor.js`: kurallar güvenle ağır tür diyorsa Haiku yok), sözlük 2 (`domain.js` SOZLUK2 bloğu, 64 kural satırı, `tools/domain-dict.mjs` üretir).
  - Sonuç (ürün; iş türü katı doğruluk · tehlikeli hata | hafif-öneri [iki etiketleyiciden de hafif] · Haiku yanlış öneri · riskli alanda Haiku · (Haiku toplam)):

    | sürüm | test | test2 | set 4 (bilgi amaçlı) | set 5 (kör) |
    |---|---|---|---|---|
    | önce (kor-set-4) | %91,7 · 2 \| 1 [1] · 1 | %89,2 · 2 \| 0 · 0 | %49,1 · 10 \| 21 [12] · 5 · 4 · (24) | %38,7 · 5 \| 26 [15] · 3 · 1 · (12) |
    | yeni ağırlık + yeni kod (**geri alındı**) | %89,2 · 1 \| 0 · 0 | %89,2 · 1 \| 0 · 0 | %63,4 · 14 \| 27 [16] · 9 · 3 · (37) | %67,3 · 5 \| 37 [26] · **12** · 1 · (34) |
    | **eski ağırlık + yeni kod (dalda kalan)** | %81,7 · 1 \| 0 · 0 | %88,3 · 0 \| 0 · 0 | %46,0 · 0 \| 18 [9] · 2 · 2 · (15) | %36,3 · 2 \| 26 [15] · 2 · 1 · (10) |

    Konu alanı (kabul edilebilir · yanlış alan · "genel"): set 5 %79,7 · 44 · 17 → %84,0 · 37 · 11; set 4 %66,0 · 64 · 55 → %72,3 · 55 · 42; set 3 %71 → %78; set 1–2 aynı ya da daha iyi.
  - **Karar (ölçümden önce yazılmış kuralla):** yeni ağırlıklar set 5'te doğruluğu %39 → %67 yaptı ama Haiku yanlış öneriyi 3 → 12, hafif-öneri hatasını 15 → 26 çıkardı; tek yönlü güvenlik kuralı gereği **ağırlıklar geri alındı** (`learn-weights.js` = kor-set-4). Koruma, kapı ve sözlük güvenlik sayılarını kötüleştirmediği için kaldı. Bedeli: koruma eski ağırlıklarla kısa mesajlarda bazı hafif işleri ağır türe itiyor (test %91,7 → %81,7; Haiku önerilen 34 → 25), yani uzun mesaj sorunu ÇÖZÜLMEDİ, ürün yalnızca daha temkinli oldu. main'e birleştirilmedi.
  - Dersler: (1) test2 yazma ölçütü tek başına yetmiyor, yeni ağırlık kör sette Haiku'yu 12 → 34 kez önerdi ve bunların 12'si yanlıştı; ağırlık değiştirirken ölçüt "Haiku yanlış öneri" olmalı. (2) Koruma eşikleri yeni ağırlıkların olasılıklarına göre seçilmişti; eski ağırlıklarla yeniden ayarlanmadı (ayarlanırsa yeni kör set gerekir). (3) Aynı model ailesinden yazarlar benzer örneklere yakınsıyor (train2'den 13 yakın kopya atıldı); kör set sonuçları gerçek kullanıcıya göre iyimser olabilir. (4) Ham model geliştirme verisinde tehlikeli hatayı 70'e çıkarıyordu; doğruluk kazancı hafif türleri (çeviri, özet, yeniden yazım) tanımaktan geliyor ve aynı şey riski de getiriyor.
  - Sonraki adım fikirleri (kodlanmadı): talimat penceresi (yapıştırılan gövdeyi ayırıp türü talimattan okumak), Haiku kararı için ayrı "hafif mi" ölçütü/olasılık kalibrasyonu, alan tespitini talimat kısmına ağırlıklandırmak.
- `tests/ml/train.mjs`: "kurallar" satırı `useModel:false` ile ölçülür (classify() öğrenen modeli kullanmaya başladığından beri bu satır yanlışlıkla ürünün karma kararını ölçüyordu; betik ayrıca eski `ext/` yolu yüzünden çalışmıyordu); "ürün" satırı yayındaki ağırlıklardır. Ağırlık yazma ölçütü test2 olarak kaldı, test3 karara karışmaz.
- Topluluk verisi: claude.ai artifact veritabanına kuruluş dışı ziyaretçi yazamıyor; bu yüzden GitHub konu formu (katki.yml) + tools/aggregate.mjs. Katkı metin içermez (contrib.test.mjs bunu denetler).

## Yapılacaklar (öncelik sırasıyla; her biri ayrı commit/PR)

1. ~~Sağlık ekranı~~ (0.9.2) · ~~Verimi içe aktar~~ (0.9.6) · ~~Gerekçeli model önerisi~~ (0.9.6)
2. Mağaza hazırlığı (Chrome Web Store, Firefox), GitHub sürümleri; config.js'e SUPPORT_URL / PROJECT_URL.
3. ~~Devir özeti~~ (0.10.0: kartta "Devir özeti istemini kopyala").
4. **Kör kalite testi sayfası:** Aynı promptun farklı model cevaplarını kullanıcı etiketsiz değerlendirsin; sonuç öneri eşiklerini ayarlamak için yerel kaydedilsin.
5. ~~Öneriden öğrenme~~ (0.9.6: 👍/👎 → tip başına taban/tavan, lib/advisor.js applyFeedback)
6. ~~Haftalık rapor~~ (0.10.0) · ~~Hapı gizleme seçeneği~~ (dal `hap-gerektiginde`: "yalnızca gerektiğinde göster").
7. Fikirler: model başına haftalık tavan (Max'te Fable) önerinin içinde; kullanım kredisi (extra usage) gösterimi; saatlik kullanım ısı haritası; yoğun saat dışına "sonra gönder" hatırlatıcısı.
8. Tek tıkla model değiştirme: kırılgan, en sona; yapılırsa seçici yoksa sessizce gizle.

## 0.11.0 (22.10.2026)
- **Konu alanı** `lib/domain.js`: 17 alan + alt başlıklar, 173 kural (TR kökler başta sınırlı, EN tam sınırlı). İş türü ipucu yalnızca kurallar ve öğrenen model aynı türdeyse. Test: `tests/domain.test.mjs` (set 1 geliştirme, set 2 görüldü, set 3 neredeyse kör: ilk ölçüm %72 kabul edilebilir / 6 yanlış alan; 4 tetikleme hatası düzeltildi → %71 / 1). Yeni sözlük eklerken set 3'e ya da set 4'e bakarak ekleme YAPMA; yeni kör set yaz.
- **Effort** `lib/effort.js`: öneri (iş türü + alan profili + karmaşıklık + kişisel effOff), `compareEffort` (düşür/yükselt, tasarruf = düşünme payı × (1 − oran)), `applyEffortFeedback`. Model desteği `forecast.js` MODELS[].eff (def, x). Okunamayan effort → modelin varsayılanı (`fc.effortAssumed`). Kaynaklar: Anthropic effort belgesi + destek makalesi 8664678.
- **Hap** sürüklenebilir (`pillOffset`, varsayılan yere göre fark), Alt+ok, kartta sıfırlama; claude.ai menüsü üstüne açılınca `.yield` ile gizlenir.
- **Rapor**: alan/alt başlık/effort dağılımı, `tip_effort_over`, `tip_domain_save`, `tip_domain_stakes`; CSV'de domain, subdomain, effort_suggested.
- Bilinen eksik: alan sözlüğü "genel"e düşmede zayıf (set 3'te %21). Sonraki adım: alan için de öğrenen model (learn.js altyapısı) ya da kullanıcı düzeltmesi.

## 0.11.1 (22.10.2026)
- **Görev–konu koruması** `lib/classify.js`: "site yaptırıcam, zor iş, cümlede çeviri geçiyor" gibi cümlelerde konu kelimesi (çeviri/özet) iş türünü belirlemesin. BUILD/FEATURE/DIRECT kalıpları, hafif tür skorları ×0.15, code_write +2.6. Test: `tests/traps.test.mjs` (15 tuzak cümle Haiku olmamalı, 5 gerçek çeviri/özet Haiku kalmalı).
- **Öğrenme kanıtı**: `lib/report.js learningCurve` (ilk 10 vs son 20 ölçüm, ≥30 ölçüm gerekir, eşikler 0,87/1,15) + rapor sayfasında "Öğrenme kanıtı" bölümü. Simülasyon: `npm run proof` (200 sanal kullanıcı; öğrenen 2,04→1,40 kat blok hatası, öğrenmeyen ~2,1–2,2, kusursuz-bilgi tabanı 1,67→1,37). Tek mesaj hatası ~1,7 katın altına inemiyor. `npm run proof:classifier`: kişisel sınıflandırıcı düzeltmesi ölçülebilir kazanç vermedi.
- **Site**: TR/EN ekran görüntüleri `site/img/{tr,en}` (`tests/site-shots.cjs` üretir), dil değişince görseller değişir; demoda alan ve effort; kanıt grafiği; Tiko botu (turuncu piksel bot, fareyle bloğa konar). Site derleme: `site/build/build.py`. Tanıtım videosu 47 sn, TR/EN, kare ve dikey (site/build/video, anim3.html + rec3.cjs). standalone.html görselleri (WebP) ve videoyu gömer, tek başına açılır.

## 0.11.2 (22.10.2026)
- **Görünüm anahtarları**: ayar anahtarları `advisor` (model önerisi), `effortAdvice`, `tips` (önbellek/yoğun saat/uzun sohbet/devir özeti), `explain` (harcama açıklaması); hepsi varsayılan açık. Popup'ta "Görünüm: Tam / Sade / Özel" bunları toplu değiştirir. Limit, bağlam ve ek uyarıları her zaman görünür. Not: `advisor` kapalıyken artık pill içindeki model öneri satırları da gizlenir (önceden yalnızca bildirim kartı gizleniyordu).
- e2e'ye ağ denetimi eklendi: yalnızca claude.ai'ye GET, tek POST sayfanın kendi /completion isteği.

## 0.12.0 (22.10.2026) — 10 dil
- Arayüz dilleri: tr, en, de, fr, es, it, pt (pt_BR), ru, ja, zh (zh_CN). Eklenti: `extension/_locales/<dir>/messages.json` (477 anahtar), `lib/i18n.js` içindeki `LANGS`. Site: `site/build/l10n/<dil>.json` (build.py `/*SITEL10N*/` ile gömer), kaynak çeviriler `tools/i18n/`.
- Mesaj analizi (iş türü, konu, model/effort önerisi) yalnızca TR ve EN için; diğer dillerde `textLanguage()` → other/cyrillic/cjk, eklenti nötr sınıf kullanır, öneri yok, "dil sınırlı" uyarısı gösterir. Token tahmini dile göre ayarlı (OTHER_LATIN 1.22, CYRILLIC 1.54, CJK 0.73 token/karakter; az örnekle ölçüldü).
- Video ve ekran görüntüleri yalnızca TR/EN; diğer diller İngilizcesini görür.
- Mağaza açıklaması (extDescription) ≤ 132 karakter, tüm dillerde (tests/lang.test.mjs denetler).
- Çeviriler makine çevirisidir, anadili konuşan biri gözden geçirmedi.
- Site hatası düzeltildi: İngilizce SSS a1–a5 yerine ekran görüntüsü alt metni görünüyordu (anahtar çakışması → alt1–alt5).
- Lisans AGPL-3.0'a geçti (yukarıdaki not). Site SSS a7 ve altbilgi 10 dilde güncellendi.

## 0.12.1 (23.10.2026) — Mağaza hazırlığı
- **Açık onay** (`lib/consent.js`, `popup/welcome.*`): Chrome Web Store 2026 kuralı, veri cihazda işlense bile ne okunduğunu eklenti içinde gösterip onay almayı şart koşuyor. Kurulumda (ve onaysız güncellemede) karşılama sayfası açılır; onay yokken content.js yalnızca "aç" düğmesi gösterir, arka plan kullanım okumaz. Okunan veri türleri değişirse `CONSENT_VERSION` artır. e2e bunu denetler (64 kontrol).
- Bağlantılar dolduruldu: PROJECT_URL, CONTRIB_URL (katki.yml), FEEDBACK_URL (new/choose), PRIVACY_URL; sitede CONTRIB_URL, SURVEY_URL (anket.yml), RELEASES_URL. manifest `homepage_url`.
- Gizlilik politikası: `site/build/static/privacy.html` → Pages'te `/privacy.html`.
- Mağaza metinleri ve görselleri: `store/`.

## Chrome Web Store (28.10.2026)
- Yayında: https://chromewebstore.google.com/detail/chbjpjhmkpgfocnfpdafkakjicdicige ("Token Forecast for Claude", 0.12.1). Sitedeki "Chrome'a ekle" düğmeleri (10 dil), README'ler ve yapısal veri (installUrl) bu adrese gider; elle kurulum (zip) ikinci seçenek olarak kaldı.
- Güncelleme: manifest sürümünü artır → main'e gönder (GitHub sürümü otomatik) → `tools/build-release.mjs` mağaza zip'i → geliştirici panelinde Paket → Yeni paket yükle → İncelemeye gönder.

## 0.12.2 (11.11.2026) — Fable 5.2
- **Fable 5.2** (`claude-fable-5-2`, 1M bağlam, Opus 4.7 tokenizer'ı): `forecast.js` MODELS, aile varsayılanı ve öneri etiketi; `advisor.js`, `context.js`. Ağırlık 10 = 5.1 ile aynı **varsayım** (API fiyatı $8/$40, 5.1 $10/$50; abonelik limitindeki ağırlığı yayımlanmadı, kalibrasyon düzeltir). claude.ai'de varsayılan effort medium (API'de high).
- **Fable payı** `lib/usage.js familyWindow`: claude.ai Fable'a özel haftalık pencere döndürürse (anahtar adı bilinmiyor: seven_day_fable, seven_day_fable_models, seven_day_fable_5_2 ya da adında "fable" geçen her seven_day_*; alt nesnedeki pencereler düzleştirilir) Fable seçiliyken hapta ve popup'ta "Fable payı: %X"; %80'i (`FAMILY_SHARE_WARN_PCT`) geçince "Fable payın dolmak üzere, Opus 5.5'e geç" (limit uyarısı sayılır). Pencere yoksa hiçbir şey gösterilmez. `seven_day_opus` Fable sayılmaz.
- Kaynak notu: "Pro'da Fable haftalık limitin %50'si" kuralı anthropic.com'da "**up to** 50%" ve destek makalesi 17506494'e göre **9–16 Kasım 2026 lansman promosyonu** (Pro + standart Team). Bu yüzden metinlerde oran ve plan adı yok; gösterge yalnızca claude.ai'nin döndürdüğü pencereye bağlı.
- Gerçek claude.ai cevabında Fable penceresinin anahtar adı **doğrulanmadı**: ilk fırsatta Pro hesapla /usage cevabına bak, farklıysa `FAMILY_WINDOW_KEYS`'e ekle.
- `tokens.js`: CJK_PER_CHAR (0,73) o200k ile ölçülmüş (b789b13); CLAUDE_FACTOR CJK'ya uygulanmaya devam.
- e2e: sahte /usage `seven_day_fable` %85; 5 yeni kontrol (toplam 69). `PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS` artık e2e.cjs içinde ayarlanıyor: Windows'ta npm betikleri cmd.exe ile çalıştığı için `VAR=1 node …` önekli betik orada bozuluyordu.
- Ortam: Node 22 LTS kullan. Node 26'da Playwright 1.56'nın tarayıcı kurulumu bozuluyor (`fs.rmdir` `recursive` seçeneği kaldırıldı).

## Denetim (12.11.2026, dal `denetim`)
- **Onaydan önce okuma yok, kanca dahil:** `inject/hook.js` `enabled = false` ile uykuda başlar; içerik betiği onaydan sonra `__tokenForecastCmd: "enable"` yollar. Kanca istem metnini ve dosya adlarını asla yaymaz (yalnızca sayılar).
- **Sayfadan gelen her mesaj güvenilmez:** `content.js cleanHookMessage` sınırda doğrular (alan, tür, uzunluk; yol/etiket yalnızca tanımlayıcı biçiminde); `estimate`, `prePromise`, `via` dışarıdan alınmaz. Arka planda `report.js cleanSend/cleanDonePatch` ikinci süzgeç. Yeni mesaj alanı eklerken ikisini de güncelle.
- **Yanlış sayı yerine "Okunamadı":** model, plan, kullanım ya da geçmiş okunamazsa varsayım yapma (Sonnet/Pro/free yok). `compute()` `unread` döndürür; okunamadıyken gönderim kaydı ve kalibrasyon gözlemi üretilmez. Kullanım yalnızca `usage.js liveUsage` üzerinden gösterilir (yenilenme zamanı geçmiş ya da 20 dk'dır okunamayan veri gösterilmez, rozet "?").
- **Kalibrasyon taşıma:** her okuma `calibrate.js migrateCalib` üzerinden; okunamayan/yeni sürüm veri `calibBackup`'a yedeklenir, silinmez. Şema değişirse `MIGRATIONS`'a adım ekle ve `tests/fixtures/calib-*.json` (eski sürümlerin gerçek koduyla üretildi) testini genişlet.
- **CSP:** eklenti sayfaları yalnızca `https://claude.ai`'ye bağlanabilir (manifest). Yeni bir uç nokta ya da `fetch` eklemek = `tests/privacy.test.mjs` listesi + gizlilik politikası (`site/build/static/privacy.html` ve `docs/privacy.html`, aynı kalmalı) + onay metinleri.
- Testler: `tests/denetim.test.mjs` (taşıma, okunamadı, süzgeçler), `tests/privacy.test.mjs` (statik gizlilik denetimi + politika–kod eşleşmesi), e2e'de metin sızıntısı (adres/gövde/depo), WebSocket, onay öncesi kanca, sahte mesaj, CSP.
- `CONSENT_VERSION` artırılmadı (okunan veri türleri aynı, yalnızca metin düzeltildi).
## Site ve arama motoru (12.11.2026, dal site-seo)
- Dil başına statik sayfa: `/` = tr, `/en/` … `/zh/`; metin HTML'de hazır (prerender.cjs), hreflang + x-default=/en/, dile özel title/description (`site/build/seo.json`), OG/Twitter, JSON-LD SoftwareApplication + FAQPage. Tarayıcı diline göre yönlendirme YOK (yalnızca öneri şeridi).
- Site metni değişince: `python site/build/build.py`, sonra `node site/build/site-test.cjs` ve `node site/build/multilang-test.cjs`.
- Proje sitesinde `robots.txt` alan kökünde değil, tarayıcılar okumaz; site haritası Search Console'dan gönderilir.
## Tiko mini (dal: tiko-mini, 13.11.2026; 0.13.0'a girecek, sürüm numarası değişmedi)
- **Ne:** Sitedeki piksel Tiko'nun 28 px'lik sürümü claude.ai'de mesaj kutusunun yanında yaşar; eklentinin zaten bildiği üç şeyi gösterir: tahmin, öneri, limit. Çizim `site/build/index.src.html` ile aynı ızgara ve renkler (`tests/tiko.test.mjs` karşılaştırır); yeni Tiko çizme, yalnızca yüz/poz ekle.
- **İki dosya:** `lib/tiko-state.js` saf durum makinesi (DOM, saat, rastlantı yok; hepsi dışarıdan gelir), `lib/tiko.js` çizim + yay + sürükleme. Davranış değişikliği önce durum makinesinde ve `tiko.test.mjs`'te yapılır.
- **Davranış:** yazarken imlecin biraz üstünde süzülür ve yay gibi geç kalarak izler · yazma durunca etrafa bakınır; tahmin ağırsa (5 saatlik limitin ≥ %5'i ya da "sığmayabilir" uyarısı; `TIKO.HEAVY_PCT`, seçilmiş eşik, ölçülmedi) zorlanır, hafif model önerildiyse (`adv.kind === "save"`) bir kez baş sallar · gönderince zarfla yukarı uçar · cevap yazılırken cevabın üst kenarına oturur, ayak sallar, okur · bitince alkışlar/gerinir, mesaj kutusuna döner · 2 dk hareketsizlikte uyur · haftalık (ya da Fable payı) ≥ %80 endişeli · tıklanınca el sallar ve tahmini baloncukta söyler · sürükleyince park eder (`tikoPark`, ekran oranı), çift tıkla ya da evine yakın bırak: geri döner.
- **Nadir sürprizler (en fazla 4, yenisi için birini çıkar):** boşta dans, 5 hızlı tıkta baş dönmesi, 1 dakikadan uzun cevap bitince "oh be", uyanınca esneme.
- **Kurallar (testler denetler):** Tiko metin okumaz, yalnızca kutu koordinatı (imleç = seçim aralığının kutusu, mesaj kutusu, hap/bildirim, cevabın üst kenarı); sinyaller content.js'ten hazır gelir. Yeni izin yok. Shadow DOM, her şey `pointer-events:none`, yalnız gövde tıklanabilir. rAF yalnız yer değiştirirken (ve olaydan sonra tek seferlik ölçüm için); duruşlar CSS animasyonu; sekme gizliyken kare, zamanlayıcı ve animasyon yok. `prefers-reduced-motion`: animasyonsuz, %75 boyutta, imleci izlemeyen ikon (yalnızca bildirim çıkınca üstüne tek adımda geçer). Mesaj kutusu bulunamazsa ya da beklenmedik hata olursa sessizce gizlenir/kaldırılır.
- **Örtmeme:** yazının üstüne inmez (çok satırda kutunun üst kenarında kalır, yalnızca yatayda izler); hap ve bildirimin üstüne biner gibi durur, içine girmez; claude.ai menüsü üstüne açılırsa gizlenir; cevabın üstünde kullanıcı mesajını örtecekse sağ uca, o da olmazsa mesaj kutusuna oturup yukarı bakar. Yine de altında sohbet mesajı ya da tıklanabilir bir öğe kalırsa (sayfa kayınca olur) saydamlaşır ve tıklamayı alttakine geçirir (`page.isBusySpot`: yalnızca seçici eşleşmesi, içerik okunmaz; park edilmişken uygulanmaz, kullanıcı oraya kendi koymuştur).
- **Ayar:** `settings.tiko` (varsayılan açık), popup → Ayarlar → "Tiko'yu göster". İlk görünüşte bir kez baloncuk (`tikoHintSeen`).
- **Ölçüm:** e2e'de kare başına ortalama ≈ 0,09 ms (başsız Chromium, bu makine, ölçüm kareleri dahil ~420 kare; `performance.now` çözünürlüğü 0,1 ms olduğu için kaba bir ortalama). Sınır 1 ms, e2e denetler.
- **Doğrulanmadı:** gerçek claude.ai'de denenmedi (yalnızca sahte sayfa). Bakılacaklar: cevabın üst kenarı gerçekte nerede (`[data-is-streaming="true"]` kutusu), mesaj kutusunun üstünde ek/dosya satırı varken konum, koyu tema, dar pencere.
## rapor-su: "Bu hafta kurtardığın su ve enerji" (14.11.2026, dal: rapor-su; sürüm Prompt C'de 0.13.0 ile)
- **Ne:** Haftalık raporda (`popup/report.*`, çizim `popup/report-eco.js`) kabul edilen daha hafif model / daha düşük effort önerileriyle kaçınılan işlemin su ve enerji karşılığı; "kurduğundan beri" toplamı ayrı. Hesap `lib/eco.js` (saf fonksiyonlar), test `tests/eco.test.mjs` (79 kontrol) + `tests/rapor-su.e2e.cjs` (33 kontrol, `npm run e2e` içinde), ekran görüntüleri `tests/shots/rapor-su/` (`git add -f`).
- **Formül:** `token = kaçınılan işlem ÷ 10` (Sonnet 5.5 çıktı tokenı eşdeğeri; 1 çıktı tokenı = ağırlık 2 × 5 = 10 maliyet birimi), `E = token × e_token`, `W = E × WUE`. Her sayı DÜŞÜK / ORTA / YÜKSEK aralıklı ve "tahmin" etiketli. Model başına enerjinin limit ağırlığıyla (API fiyatı) orantılı olduğu **varsayım**dır; Anthropic, Claude için enerji/su rakamı yayımlamıyor.
- **Katsayılar ve kaynakları** (değiştirirsen `lib/eco.js`, rapor dipnotu `ecoSources` (10 dil), sitedeki `ecF` (10 dil) ve bu liste birlikte değişir):
  - `e_token` 0,6 / 1,3 / 3,0 mWh. Düşük: Epoch AI, J. You, 7.2.2025, "How much energy does ChatGPT use?" (GPT-4o, 500 çıktı tokenı ≈ 0,3 Wh). Yüksek: Jegham ve ark. 2025, arXiv:2505.09598v5, Tablo 4 (Claude 3.7 Sonnet: 0,950 Wh @ 100/300 token, 2,989 Wh @ 1.000/1.000). Orta: ikisinin geometrik ortası, ölçüm değil. Karşılaştırma: Google 2025, arXiv:2508.15734 (medyan Gemini istemi 0,24 Wh; token sayısı açıklanmadı).
  - `WUE` 3,6 / 4,2 / 5,3 L/kWh = yerinde ÷ PUE + elektrik üretimi. Düşük: Li ve ark. 2023, arXiv:2304.03271 (CACM 2025), ABD ortalaması 0,55 + 3,14. Orta: Google yerinde 1,15 (PUE 1,09; arXiv:2508.15734) + 3,14. Yüksek: Jegham ve ark. Tablo 1, Anthropic/AWS 0,18 (PUE 1,14) + 5,11.
  - Karşılıklar: damla 0,05 mL (metrik damla, 20 damla/mL); çay kaşığı 5 mL (ABD 21 CFR 101.9(b)(5)(viii)); su bardağı 250 mL, şişe 0,5 L, kova 10 L (anma boyutu, tanım); küvet 136 L (USGS Water Science School, "full tub" 36 galon); telefon şarjı 19 Wh (US EPA Greenhouse Gas Equivalencies Calculator, 0,019 kWh/şarj); LED 9 W ≈ 800 lümen (US FTC, "Shopping for Light Bulbs", 8.2023); çaydanlık 93 Wh = 1 L suyu 20→100 °C ısıtmak (c = 4,186 kJ/kg·K, kayıpsız).
- **Kaçınılan işlem nasıl bulunur** (`eco.js draftDelta`, `content.js ecoOf`): mesaj kutusu doluyken sayfadan ilk okunan model + effort ("taslağın başı") ile gönderilen ayar arasındaki tahmini maliyet farkı (aynı tahmin motoru, iki ayarla). Daha hafife geçiş yalnızca o taslakta eklenti bunu önerdiyse ve **önerilen seviyeye kadar** sayılır (önerilenden hafife inmek kutlanmaz: hafif model önermek en kötü hata); daha ağıra geçiş her zaman düşülür (negatif). Sohbet ortasında model değişince baştan okunan geçmiş düşülür (advisor.js ile aynı varsayım). Yalnızca ayarın değiştiği mesaj sayılır, sonraki mesajlar sayılmaz (temkinli). Model sayfadan okunamadıysa kayıt sayılmaz; effort okunamadıysa effort farkı sayılmaz.
- **Veri:** gönderim kaydına iki alan eklendi: `ecoU` (işaretli maliyet birimi) ve `ecoK` (`model` / `effort` / `both`); yeni depo anahtarı `eco` = kurulumdan beri sayaç `{ v, since, n, gainU, gainN, extraU, extraN }` (gönderim kayıtları 70 günde silindiği için ayrı; yedeğe girer). Metin yok, yeni okunan veri yok, `CONSENT_VERSION` ve `CALIB_VERSION` değişmedi. Alanı olmayan eski kayıtlar "sayılmamış"tır; sayım bu sürümle başlar ve raporda başlangıç tarihi yazar.
- **CSV:** `avoided_tokens_eq, avoided_by, energy_wh_low/mid/high, water_ml_low/mid/high` (işaretli; sayılmamış satırda boş).
- **Site "Doğa" düzeltmesi:** dipnot "≈ 1–5 mL su (Google'ın Gemini ölçümü, santral suyu dahil)" diyordu; Google'ın rakamı 0,26 mL ve yalnızca yerinde soğutma suyudur (santral suyu yok). Enerji aralığı (mesaj başına 0,24–1,2 Wh) aynı kaldı: = ≈ 400 token × 0,6–3 mWh. Su artık rapordaki WUE aralığıyla hesaplanıyor: mesaj başına ≈ 0,9–6 mL, 1 milyon kişi senaryosunda 40–200 ton → **35–250 ton**; LED 10 W → 9 W (kaynaklı değer). Site `build.py` bu makinede çalışmadığı için (Linux yolları) kaynaklar ve üretilmiş `site/index.html`, `docs/index.html` aynı betikle birlikte yamalandı.
- **Bilinen sınırlar:** e_token ve WUE başka şirketlerin modelleri/altyapısı için yayımlanmış değerlerdir, Claude 5 ailesi için ölçüm yok. "Kabul" doğrudan ölçülmez, taslak içindeki ayar değişikliğinden çıkarılır: kullanıcı öneriyi görüp bir sonraki mesajda uygularsa sayılmaz. Gerçek claude.ai'de denenmedi (yalnızca sahte sayfa e2e'si).

## 0.13.0 (14.11.2026, dal `yayin-0-13`) — birleşik sürüm
- Birleşen dallar (sırayla): fable-5-2, kalite-olcumu, kor-set-4, egitim-uzun, denetim, site-seo, tanitim, tiko-mini, rapor-su. Ayrıntılar yukarıdaki dal notlarında.
- Birleştirmede düzeltilenler: `page.js lastUserEl` denetimin yeniden adlandırdığı yardımcıyı kullanıyor (Tiko cevabın üstüne oturamıyordu); `report.js cleanSend` su/enerji alanlarını (`ecoU`, `ecoK`) koruyor; yedekten gelen `eco` sayacı yalnız bilinen sayı alanlarıyla alınır; gizlilik testi SVG ad alanını ve Tiko'nun sabit şablonunu tanıyor.
- `CONSENT_VERSION` 2: onay metni ve gizlilik politikası denetimde yeniden yazıldı; güncelleyen kullanıcı karşılama sayfasını bir kez daha görür.
- Windows: `tools/build-release.mjs` zip'i Node içinde üretir (`tools/zip.mjs`, PATH'te zip gerekmez), `build-release` ve `aggregate` yolları `fileURLToPath` ile; `site/build/build.py` esbuild'i Linux/macOS'ta da doğru çağırır.
- Testler (birleşik dalda): `npm run test` geçti; `npm run e2e` → e2e 93/93, tiko 48/48, rapor-su 33/33 (Türkçe tarayıcı diliyle; e2e'deki popup metin kontrolü Türkçe arayüz bekler).
- Henüz yapılmadı: gerçek claude.ai'de Tiko ve su raporu denemesi. Site tasarımı ve videolar yapıldı (aşağıdaki not).

## Site yeniden tasarımı ve videolar (14.11.2026, dal `yayin-0-13`; sürüm numarası değişmedi)
- **Site** (`site/build/index.src.html`): canlı kahraman sahnesi (temsili sohbette mesaj yazılır, hap çıkar, Tiko cevabın üstüne oturur; fare sahnedeyken Tiko fareyi izler), kaydırma hikâyesi (yaz → tahmin → model önerisi → Tiko → haftalık rapor → Doğa), "Ölçüm" bölümü (`tests/quality/RAPOR.md` ve kör set sonuçları olduğu gibi; eski testlerin neden yüksek göründüğü de yazıyor). Çerçeve yok. Sahnedeki sayılar derlemede eklentinin kendi motorundan hesaplanır. `prefers-reduced-motion`'da sahne durağan; dokunmatik ekranda gezen Tiko'nun karşılama balonu yok.
- **Sınırlar (testler ve ölçüm denetler):** eklenen betik < 100 KB (`site-test.cjs`; şu an ≈ +25 KB), Lighthouse puanları düşmez, LCP < 2,5 sn. Son ölçüm: mobil performans 98–100, masaüstü 100, öteki üç kategori her dilde 100, mobil LCP ≤ 1,7 sn. Yeniden ölçmek: `site/build/lighthouse.cjs` (başındaki yoruma bak).
- **Performans tuzakları (ilk hâlinde mobil puan 76–92'ye düşmüştü):** blokları döngüde `getBoundingClientRect` ile ölçüp arada stil yazma (yerleşim her seferinde yeniden hesaplanır; `IntersectionObserver` kullan); yeni bölümü `content-visibility: auto` dışında bırakma; sahne kutusundan `contain: strict`'i kaldırma; yazı tipi gelince satır sayısı değişebilen ve alttaki bölümü iten metin (sahne notuna bu yüzden 3 satırlık yer ayrıldı).
- **Videolar** (`site/build/video/`, ayrıntı `site/build/OKU.md`): tek sahne dosyası `anim4.html` (`window.render(t)`, durum tutmaz; yatay, dikey, 4:5 ve kare yerleşim), `render4.cjs` hepsini üretir. Ana tanıtım 75 sn (16:9, TR+EN), üç Shorts (9:16, 24–27 sn, TR+EN: Tiko, su raporu, model önerisi), LinkedIn (4:5, 56 sn, TR+EN), 30 sn'lik İngilizce demo (1920×1080 ve 1080×1080 + 800 px GIF).
  - Sayılar `data.mjs` ile eklentinin kendi tahmin, öneri ve su/enerji kodundan gelir. Ölçüm sahnesindeki sayılar (13/13, 5/58, %36, 82–88) RAPOR.md ve yukarıdaki kör set tablosundan **elle** yazılmıştır: o sayılar değişirse `anim4.html`'deki `m1`–`m3` ve `mL` de değişir.
  - Sohbet penceresi geneldir, claude.ai'nin kopyası değildir, üstünde "claude.ai'de · temsili arayüz" yazar; Anthropic logosu, yazı tipi, marka ögesi yok. Tiko sitedeki ızgaranın aynısı. Ses yok; müzik `music.py` ile sentezlenir. Her videonun son karesinde mağaza bağlantısı ve QR (`python qr.py kare.png` doğrular).
  - Büyük çıktılar `site/build/video/out/` altında kalır (git'e girmez). Depoda: `site/video/tanitim-{tr,en}.mp4` (1280×720) + kapak, `promo/video/` altında iki demo MP4'ü; GIF yerelde kalır (`.gitignore`).
  - Eski 47 sn'lik kare video ve hattı (`anim3.html`, `rec3.cjs`, `render3.sh`) kaldırıldı.
- **`tests/site-shots.cjs` onarıldı:** açık onay (0.12.1) geldiğinden beri zaman aşımına düşüyordu; artık onayı depoya yazıyor. `site/img/{tr,en}` yeniden üretildi.
- **Mağaza açıklamaları** (`store/descriptions/*.txt`, 10 dil, ve `store/LISTING.md`): Tiko ve "kurtarılan su ve enerji" bölümleri eklendi; metinler sitedeki özellik kartlarıyla aynı.
- **Doğrulanmadı:** müziği insan dinlemedi (yalnız ses düzeyi ölçüldü: ortalama ≈ −16…−17 dB, tepe ≈ −2 dB); videolar bu makinenin sistem yazı tipleriyle (Segoe UI Variable, Cascadia Mono) çizildi, başka makinede görünüm biraz değişir; Lighthouse laboratuvar ölçümüdür, gerçek telefonda ölçülmedi.

## Site görünümü: Yön A "Ölç, sonra gönder" (23.11.2026, dal `yayin-0-13`)
- Üç tasarım yönü arasından seçildi. Yalnız görünüm katmanı: `index.src.html` `<style>` sonundaki "Yön A" bloğu (renk belirteçleri, kareli kâğıt zemin, 2 px çerçeve + düz gölge, cetvel çentikli ölçer, büyük sayılar IBM Plex Mono'da, bölüm başlıklarında "01 /" sırası). Yerleşim ve metinler değişmedi, 10 dil etkilenmedi.
- Başlık yazı tipi Newsreader → Space Grotesk (`index.src.html`, `build.py` yazı tipi alt kümesi, `prerender.cjs` paylaşım görseli; paylaşım görseli de açık renkli kareli kâğıda geçti).
- Bölüm sırası CSS sayacıyla değil `nth-of-type` kurallarıyla: `content-visibility: auto` stil sınırlaması sayacı bölüm içine hapsediyor. Bölüm ekleyip çıkarırsan numaralar kendiliğinden kayar.
- Testler: site-test ve multilang-test geçti; site-test'teki "5 görsel yüklendi" kontrolü yavaş makinede zaman aşımıyla kırmızı olabiliyor (görseller daha uzun beklemeyle yükleniyor, bu değişiklikle ilgisiz). Lighthouse yeniden ölçülmedi.
- Okuma ölçeri (30.11.2026): sayfanın üstünde, okunan kısmı gösteren 4 px turuncu, %10 çentikli çubuk; yalnız CSS (`animation-timeline: scroll()`), desteklemeyen tarayıcıda hiç görünmez.
- Test onarımları (30.11.2026): yeni Chromium karşılama sekmesini önce `about:blank` açıp sonra yönlendirdiği için e2e/tiko/rapor-su'da onay sayfası olay beklemek yerine adres yoklanarak bulunuyor; site-test'te tembel görseller tek tek görünüme getirilip yüklenmeleri bekleniyor (sayfa ≈ 23.000 px olunca hızlı kaydırma yetişmiyordu). İkisi de üründe değil testte bir yarıştı.

## Tanıtım videosu 2 (30.11.2026): "Ölç, sonra gönder", 54 sn
- Eski 75 sn'lik video donuk görünüyordu: 2250 karenin yalnız ≈ 160'ı birbirinden farklıydı (mpdecimate), yani çoğu an durağan bir slayttı. Yenisi `site/build/video/anim5.html` + `rec5.cjs`: tek sürekli sahne, her karede bir şey hareket eder (zemin kayar, kamera nefes alır, Tiko kıpırdar, ibre titrer); 1605 karenin hepsi farklı, 0,5 sn'den uzun donma yok (`freezedetect`).
- Akış: kanca (limit doldu) → 01 yaz (eklentinin ne olduğu tek cümle; Tiko imleci izler, tahmin hapı) → 02 ölç (log ölçekli gösterge, aralık bandı) → 03 öner (Opus → Haiku, hap ve kart aynı iki tahminle: %0,2 → %0,02) → 04 tasarruf (aynı 5 saatlik limite bu mesajdan kaç tane sığar: ≈ 400 → ≈ 6.000, "15 kat"; `data.mjs` `light.fit` ve `after.fit`, orta tahmin) → 05 kanıt (13/13, %9, %84: RAPOR.md ve kör set 5, elle yazıldı) → 06 doğa (bardak dolar, data.js'teki su tahmini) → kapanış (QR). Tiko sahneler arasında kaybolmaz, yay çizerek uçar.
- Sayılar `data.js`'ten (eklentinin motoru). Yazı tipleri `video/fonts/` (Space Grotesk, IBM Plex Mono; OFL, lisansları yanında): video makineden bağımsız aynı görünür.
- Üretim: `python3 music.py 53.5 out/v5-tr.wav && node rec5.cjs kaydet main tr 1920 1080 out/yeni-tanitim-tr.mp4 out/v5-tr.wav` (en için aynı), sonra 1280×720'ye küçültülüp `site/video/tanitim-{tr,en}.mp4`, kapak 25,2. saniyeden. Önizleme: `node rec5.cjs onizle main tr 1920 1080 <klasör> 4.9,12.8,25`.
- Sitedeki altyazı (vidC, 10 dil) "54 saniyelik". Eski anim4/rec4/render4 Shorts ve LinkedIn sürümleri için duruyor; onlar da eski tarzda, yenilenmedi.
- 30.11.2026 akşam düzeltmesi: (1) tuzak sahnesi ("emin değilse Haiku demez") kafa karıştırdığı için çıkarıldı, yerine tasarruf sahnesi; (2) Tiko'nun yazı takibi kasıyordu: imleç harf harf sıçrıyor ve Tiko bu sıçramaların ortalamasını alıyordu. Artık imleç konumu harf içinde sürekli, Tiko kritik sönümlü yayla izler (1/240 sn adımla sahne başından yeniden hesaplanır, durum tutmaz) ve ivmesi 5200 px/sn² ile sınırlı; satır atlayınca süzülür. Ölçüm (`/tmp`'de değil, kolay tekrarlanır: kareler arası x farkının farkı): en büyük ivme 162 → 11 px/kare², tuzak sahnesindeki hız uyumsuzluğu da gitti.

## Tanıtım videosu 3 (30.11.2026 gece): asıl iş öne alındı, 56 sn
- Kullanıcı geri bildirimi: video model önerisine (çeviri → Haiku → tasarruf) yaslanıyordu, sanki her işe Haiku önerip tasarruf ettiriyormuşuz gibi. Asıl iş: **göndermeden ne kadar limit gideceğini tahmin etmek, sığmayacaksa uyarıp işin yarıda kalmasını önlemek, sohbet uzunluğunu / ekleri / önbelleği / saati hesaba katmak**. Model önerisi ikincil.
- Yeni sahne dosyası `site/build/video/anim6.html` + `rec6.cjs` (anim5'in altyapısı: sürekli hareket, Tiko yayı, durum tutmayan render). Sayılar `story.mjs` → `data.mjs` `VDATA[dil].story`: eklentinin kendi `forecastMessage`, `fitCheck`, `capacity`, `peakWindow` fonksiyonları ve uyarı metinleri `_locales`'tan birebir.
- Senaryo (videoda "Örnek" diye yazar): **ücretsiz plan**, Sonnet 5.5, 30 mesajlık sohbet (~45 bin token), son mesaj 95 dk önce (önbellek soğuk), 8 sayfalık PDF, Çarşamba 17:30 (yoğun saat), 5 saatlik limitin %72'si dolu.
- Akış: kanca (limit doldu, iş yarıda) → 01 tahmin (eklentinin ne olduğu; hap ≈ %62, aralık %22–%228) → 02 neden (harcama dökümü: geçmiş %55, önbellek soğuk) → 03 sığar mı (oturum çubuğu taşar; `warnNoFit` + yenilenme saati; bekle / böl / yeni sohbet) → 04 uzun sohbet (devir özeti düğmesi; bu sohbette ≈ %62, yeni sohbette ≈ %21) → 05 saat (gün şeridi, yoğun 16:00–22:00 TSİ; şimdi ≈ %62, 23:30'da ≈ %42; `warnPeak`) → 06 kalan (kalan limitle 4 kısa soru, 3 açıklama, 3 kod düzeltme, 2 yazı; planına göre öğrenir, model önerisi, haftalık rapor) → kapanış ("Ücretsiz, Pro ve Max planlarda çalışır").
- Ücretsiz planın küçük limiti yüzünden yüzdeler büyük çıkar ve üst uç %100'ü geçer (%228); bu motorun dürüst sonucu, "sığmaz" uyarısının nedeni de bu.
- Üretim: `node site/build/video/data.mjs`, sonra `python3 music.py 56 out/v6-tr.wav && node rec6.cjs kaydet main tr 1920 1080 out/yeni-tanitim-tr.mp4 out/v6-tr.wav` (en aynı); 1280×720'ye küçültülüp `site/video/`, kapak 27. saniyeden. Altyazı (vidC, 10 dil) "56 saniyelik". anim5 (öneri odaklı sürüm) yedek olarak duruyor.
- 30.11.2026 gece 2: senaryo **Pro plana** geçti (ücretsiz planın %22–%228 aralığı absürt görünüyordu): Sonnet 5.5, 40 mesaj (~90 bin token), 12 sayfalık PDF, %91 dolu. Motor: ≈ %13 (%3,9–%41), sığmaz (kalan %9); maliyetin %70'i geçmiş; yeni sohbette ≈ %3,2; 23:30'da ≈ %8,5; kalan limitle 11 kısa soru, 8 açıklama, 7 kod düzeltme, 6 yazı. Hapta aralık küçük ve soluk; döküm sahnesi yüzde payı gösterir ("pay %70").

## Site: asıl iş öne alındı (30.11.2026 gece)
- Giriş metni (lede, 10 dil): önce "ne kadar yiyeceğini söyler", sonra "sığmayacaksa önceden uyarır, iş yarıda kalmaz", sonra geçmiş/ek/önbellek/yoğun saat. Model önerisi giriş metninden çıktı.
- Hikâyeye **3 · Sığar mı?** bölümü eklendi (`syF*`, `fit*` anahtarları; sahne yalnız CSS, `--f` kaydırma ilerlemesiyle çubuk taşar, uyarı ve seçenekler belirir; sayılar video senaryosundan: %91 dolu, ≈ %13, kalan %9). Sonraki bölümler 4–7 oldu.
- Özellikler: iki yeni kart **Sığmayacaksa önceden söyler** (`fA*`) ve **Kalan limitinle ne yapabilirsin** (`fB*`); kartlar öneme göre sıralandı (tahmin, uyarı, döküm, önbellek/yoğun saat, devir özeti, hız, kalan, neden, rapor, Tiko, kalibrasyon, sonra model/effort önerileri).
- SSS'ye **Ücretsiz planda da çalışır mı?** (`q13`/`a13`) eklendi; SSS 13 soru, hikâye 7 bölüm (testler buna göre).
- Metinlerin tamamı `site/build/tx-fit.py` içinde (10 dil; TR/EN index.src.html'e, diğerleri l10n/*.json'a yazıldı). Diğer 8 dil makine kalitesinde çeviridir.
- site-test: "kaydırınca Tiko seninle indi" kontrolü, imleç iki kart arasındaki boşluğa düşünce Tiko'nun yandaki kartın tepesine konmasını da doğru sayar (kart sırası değişince ja'da böyle oldu).

## Mağaza ve README: asıl iş öne alındı (30.11.2026 gece)
- `store/descriptions/*.txt` (10 dil): başlık "Mesajın limitine sığar mı? Göndermeden önce bil.", giriş paragrafı yeni (tahmin → sığmazsa uyarı → geçmiş/ek/önbellek/yoğun saat → Free/Pro/Team/Max), "önce" bölümünün başına iki madde (sığmazsa uyarı, kalan limitle). Kaynak: `store/tx-store.py`.
- Eklentinin kısa açıklaması `extDescription` (10 dil, ≤ 132 karakter) aynı mesaja geçti → mağaza paketi yeniden üretildi (`dist/token-tahmin-0.13.0.zip`, sürüm numarası aynı).
- README (EN/TR) giriş paragrafı aynı sırayla yeniden yazıldı; video süresi 56 sn.

## Firefox (30.11.2026, dal `firefox`)
- `tools/build-firefox.mjs` (`npm run build:firefox`): extension/ → dist/firefox/, manifest dönüşümü `toFirefox` (background.scripts + module, gecko id `token-forecast@h-enes1.github.io`, min 128, data_collection_permissions none, minimum_chrome_version yok). Kod küçültülmez.
- `popup/welcome.js`: onay düğmesi önce `chrome.permissions.request({ origins: ["https://claude.ai/*"] })` (Firefox MV3'te site izni kurulumda kapalı gelebilir; istek tıklamanın içinde, ilk await olmalı). Reddedilirse `welNeedSite` (10 dil). Chrome'da davranış aynı (e2e 93/93).
- `tests/firefox.test.mjs` npm test içinde. `web-ext lint`: 0 hata, 4 innerHTML uyarısı (bilinen, kaçırılmış şablonlar).
- Gerçek Firefox'ta denenmedi: kullanım okuma (çerezler), MAIN kanca, Tiko, bildirimler.
## Hız: ifade ısındırma (1.12.2026, dal `hiz-isinma`)
- `classify.js` / `domain.js` Unicode ifadeleri artık ilk kullanımda kurulur (`warmList()` kuran adımları verir); `lib/warm.js` bunları boşta 8 ms'lik dilimlerle kurar ve derletir. Eklenti: content.js modüller yüklenince; site: ilk kullanıcı hareketinde. Sonuç aynı (6.503 metin bayt bayt karşılaştırıldı), `tests/warm.test.mjs`.
- Yeni bir Unicode ifade eklersen `warmList()`'e girdiğinden emin ol (RULES içindeyse kendiliğinden girer).
- Etki: ilk tahmin ≈ 390 ms → ≈ 6 ms (masaüstü), sitede mobil Lighthouse tr/en/ja 90/91/82 → 95/97/93 (bulut makinesi; aynı makinede eski site de ≈ 90 alıyordu).
## Hap: "yalnızca gerektiğinde göster" (1.12.2026, dal `hap-gerektiginde`)
- Ayar `settings.pillAuto` (varsayılan kapalı), popup → Ayarlar, "claude.ai'de tahmini göster"in altında (o kapalıyken devre dışı). Metin `setPillAuto` (10 dil).
- Karar `lib/pill-mode.js pillNeeded` (saf, `tests/pill.test.mjs`): uyarı (warn/crit) varsa, mesaj 5 saatlik limitin ≥ %5'iyse (`PILL_AUTO.HEAVY_PCT`, Tiko eşiğiyle aynı, ölçülmedi) ya da limit ≥ %80 doluysa (`NEAR_PCT`) ya da kart açıksa görünür. Okunamadı durumunda hep görünür.
- Panel: `vm.hidden` → hap `display:none`, konumu hesaplanmaya devam eder; bildirim kartı (öneri/ipucu) bu ayardan etkilenmez, onu Görünüm ayarları yönetir. e2e 3 yeni kontrol (96).
## Tanıtım videosu 3: dikey ve 4:5 (1.12.2026, dal `video-dikey`)
- `anim6.html` boyuta göre yerleşim seçer (dikey 1080×1920, 4:5 1080×1350); metin üstte, kartlar altta, Tiko bölgeye göre eşlenir (`z` alanı, `mapPt`). Ayrıntı ve komutlar: `site/build/OKU.md` "Asıl tanıtım (anim6)".
- Çıktılar `promo/video/dikey-{tr,en}.mp4` (Shorts/Reels/TikTok) ve `promo/video/kare45-{tr,en}.mp4` (LinkedIn/Instagram). Eski anim4 Shorts'ları (Tiko/su/model) eski tarzda duruyor; anim6 dikeyi onların yerine kullanılabilir.

## 0.13.1 (1.12.2026) — birleşik sürüm
- Birleşen dallar: firefox, hiz-isinma, hap-gerektiginde, video-dikey (ayrıntılar yukarıdaki notlarda). Eski PR'lar #5–9 kapatıldı (0.13.0 ile girmişlerdi).
- Kullanıcıya görünen değişiklikler: ilk tahmin takılmıyor (ifade ısındırma), "yalnızca gerektiğinde göster" ayarı, Firefox önizleme paketi (README'de). Okunan veri türleri aynı: `CONSENT_VERSION` ve `CALIB_VERSION` değişmedi.

## Uyarlamalı tahmin aralığı (1.12.2026, dal `aralik-uyarlamali`; 0.13.1 üstüne)
- Sorun: motor %80 aralığın tuttuğunu sayıyordu (`stats.inRange`) ama aralığı buna göre ayarlamıyordu; cevap uzunluğunun ortalamasını kişiye göre öğrenip oynaklığını sabit varsayıyordu. Sonuç: düzenli kullanıcıda gereksiz geniş, oynak kullanıcıda dar aralık.
- Yöntem: uyarlamalı conformal çıkarım (Gibbs ve Candès 2021). `calibrate.js` iki çarpan tutar: `ivOut` (cevap uzunluğu oynaklığı, her mesaj ölçüm, hedef %85, `outputScale()`, 10 ölçümden sonra) ve `iv` (oturum yüzdesi aralığı, yalnız yuvarlamaya rağmen karar verilebilen ölçümler, hedef %80, `intervalScale()`, 15 ölçümden sonra). Çarpan sınırları 0,5–3. `forecast.js` `outputPrior` ve `scaleInterval` uygular.
- Veri: gözleme `outSdNoAdj` eklendi (content.js anlık görüntüsü, `validObservation`); calib durumuna `iv`, `ivOut` ek alanları (eski veride yoksa çarpan 1; `CALIB_VERSION` değişmedi, ek alan önceki `session_peak` emsali gibi).
- Ölçüm `npm run stress` (`tests/interval-stress.mjs`, yapay kullanıcı, son 60 mesaj, kapsama kapalı → açık, genişlik): normal %78 → %78, 11,2 → 9,9 kat; oynak %58 → %73; düzenli %90 → %87, 11,4 → 5,2 kat; limit yarıya inince %75 → %76. `npm run proof` geçiyor (son blok kapsama %79 → %77). Test: `tests/interval.test.mjs`. Gerçek kullanıcıda ölçülmedi.
- Bilinen: oturum aralığı çarpanı Pro'da nadiren devreye girer (mesajların ≈ %20'si karar verilebilir); limit değişikliğine uyum yavaş (k'nın 45 günlük yarı ömrü).

## Tiko etkileşimleri (1.12.2026, dal `tiko-etkilesim`; `aralik-uyarlamali` üstüne)
- **Sevilme:** imleç düğmeye basılmadan gövdenin üstünde 1,2 sn içinde 3 kez yön değiştirirse (`tiko.js petMove`) olay `pet` → poz `pet`, yüz `love`, kalpler (`.hrt`). 2,5 sn bekleme. Uçarken ve sürüklerken yok.
- **Dur:** `signals.nofit` (content.js: `fitCheck` en kötü durum "no") → yazma durunca poz `stop` (iki kol havada, ara ara sallanır), yüz `alarm`. "Sığmayabilir" (maybe) eskisi gibi zorlanma (`heavy`).
- **Kutlama:** 5 saatlik kullanım ≥ %30'dan %10'un altına (ve en az 25 puan) düşünce content.js `tiko.celebrate(t("tikoReset"))` → olay `party`, konfeti (`.cf`), baloncuk.
- **İmleci izleme:** imleç 180 px içindeyse göz bebekleri ona döner (`onPtr`; yalnızca Tiko'nun kendi `pos`'u ve olay koordinatı, sayfadan ölçüm yok; test denetler). Duruş: stand, hover, sit, stop.
- **Hızlı yazı:** 1,5 sn'de 9+ giriş → `.fast` (anten ve süzülme hızlanır, 0,9 sn).
- **Tıklama sırası:** `opt.getLines` (content.js `tikoLines`): tahmin → "Kalan limitinle ≈ N kısa soru" (`capacity`, yalnız tıklanınca hesaplanır) → kullanım. Baloncuk açıkken tıklamak sıradakine geçer.
- Hepsi sinyale ya da kullanıcı hareketine bağlı; nadir sürpriz sayısı (4) değişmedi. Hareket azaltmada animasyon yok, kalp ve konfeti gizli. Yeni metinler `tikoCap`, `tikoReset` (10 dil).
- Testler: `tiko.test.mjs` 93 (16 yeni), `tiko.e2e.cjs` 53 (5 yeni; görüntüler `tests/shots/tiko/10-sevilme`, `11-dur-sigmayacak`, `12-limit-yenilendi`). Not: e2e.cjs'teki "popup: okuma başarısız + veri eski" kontrolü zamanlamaya bağlı ara sıra kırmızı olabiliyor (tekrarda geçiyor).

## 0.13.2 (1.12.2026)
- Birleşen dallar: aralik-uyarlamali, tiko-etkilesim (PR #12). Kullanıcıya görünen: kişiye göre ayarlanan tahmin aralığı; Tiko'nun "dur", kutlama, sevilme, imleci izleme, hızlı yazı heyecanı ve tıklama sırası.

## Site yeniden tasarımı (22.12.2026)
- Sıfırdan yazıldı: her nokta bir token. Tek nokta bulutu kaydırdıkça 12 sahneye dönüşür; sayılar gerçek motordan. Ayrıntı `site/build/OKU.md`. Yukarıdaki eski site notları (Yön A, kahraman sahnesi, hikâye, gezen Tiko, Doğa hesaplayıcısı yerleşimi) artık geçerli değil.
- Metinler tek dosyada: `site/build/text.json` (10 dil; yeni metinler makine çevirisi). `l10n/`, `learn.json`, `tx-fit.*`, `tools/i18n/mk.py` ve site TSV'leri kaldırıldı.
- Siteden çıkan bölümler: karşılaştırma tablosu, formül, 16 konu alanı, effort tablosu, öğrenme kanıtı grafiği, topluluk, yol haritası. Ölçümler README'de duruyor.
- Bilinen sorun (eklenti): `lib/tokens.js` `textLanguage()` bazı İtalyanca cümleleri İngilizce sanıyor, o zaman öneri çıkıyor.

## 0.14.0 (22.12.2026) — Yeni tasarım dili ("her nokta limitin bir parçası")
- **Dil:** nokta = limitin payı. Kart ve popup'ta 100 nokta (1 nokta = %1), hapta 10 nokta (1 nokta = %10), dökümde 20 nokta (%5), raporda 40 nokta (%2,5) ve haftada 1 nokta = 1 mesaj (alan = harcadığı limit). Renklerin işi sabit: mavi `#1d4dff` bilgi / bu mesaj, sarı `#ffd02f` dikkat, kırmızı `#ff4b2b` sığmaz, mürekkep `#0d0e16` harcanan. Yeni bir öğede bu anlamları bozma.
- **Nokta çizimi:** tek öğe, CSS maskesi (`.dots`, `--n` sütun, `--u` dolu %, `--e` bu mesajla birlikte %). 100 ayrı öğe yok. Mesajın payı çok küçükse en az yarım nokta çizilir (`seg()` min), yazılı sayı gerçek değerdir. Limiti aşan kısım kırmızı ayrı satır (`bar.over`, `dotOver`).
- **Sayfa içi (`lib/panel.js`):** yazı tipi sistemin (claude.ai CSP'si dış yazı tipini engelleyebilir). Hap iki temada da koyu, "sığmaz"da kırmızı. Kart yüksekliği ekranda kalan yere göre (`place()`; yer azsa aşağı açılır). Bildirimde `compare`: şu an / öneri nokta satırları (content.js `bannerVM`).
- **Eklenti sayfaları:** ortak `popup/theme.css` (renkler, Unbounded + Onest, düğmeler, `.dots`), yazı tipleri `extension/fonts/` (SIL OFL). Popup üst bloğunun rengi en dolu genel limite göre: mavi, %75 sarı, %90 kırmızı. Onay kutuları anahtar görünümünde ama hâlâ `input[type=checkbox]`. `report.html` artık popup.css kullanmaz.
- **Rapor:** `weeklyReport().days` (gün gün mesajlar), saat haritasında daire alanı ∝ mesaj sayısı, sarı zemin yoğun saat.
- **Simge:** 3 × 3 nokta (mavi zemin). Rozet renkleri de aynı dilde.
- Yeni metinler (10 dil): `dotUsed`, `dotMsg`, `dotFree`, `dotOver`, `dotKey`, `rpDots`; `rpHeatPeak` ve `rpOpenBtn` değişti. Boşta kart başlığı artık "5 saatlik oturum" (önceden "Bu mesaj harcayacak" yazıp o ana kadarki kullanımı gösteriyordu).
- Testler: e2e 96, Tiko 53, su/enerji 33, `npm test` geçti. e2e'yi `LANGUAGE=tr` ile çalıştır; yoksa "auto" dil İngilizce okunur ve iki kontrol yanlışlıkla kırmızı olur. Gerçek claude.ai'de henüz denenmedi (sahte sayfada denendi).
- Ekran görüntüleri: `tests/site-shots.cjs` (yeni: `kart.png`). Mağaza görselleri: `tests/ekran-saydam.cjs` (saydam zeminli gerçek ekranlar → `site/ekran/`) + `tools/webp.py` + `tools/store-images/render.cjs` → `store/`. Yükleme adımları `store/LISTING.md` başında.
- Dil algılayıcı (`textLanguage`): İtalyanca, İspanyolca, Portekizce, Fransızca ve Almanca işlev sözcükleri genişletildi; kısa İtalyanca cümleler artık İngilizce sanılmıyor (`lang.test.mjs`, 17 yeni örnek).

## 0.14.0 eki (22.12.2026) — Opus 5.6, Sonnet 5.6, tatil kampanyası, Ultra
- **Modeller** (21.12.2026'da çıktı): `claude-opus-5-6` ve `claude-sonnet-5-6`, 1M bağlam, token fiyatı 5.5 ile aynı ($4/$20, $2/$10) → ağırlık 4 ve 2. İkisinde de varsayılan effort Orta (Sonnet 5.5'te Yüksek'ti), beş seviyenin hepsi var, düşünme kapatılamaz. `FAMILY_DEFAULT` tek kaynak: advisor.js de oradan okur.
- **Düşünme oranı artık modele özel** (`MODELS[].think`, `effortStats(model, seviye)`): Artificial Analysis'in görev başına çıktı tokenı ölçümü ile eski genel önselin geometrik ortalaması. **Varsayım:** ölçüm çok adımlı ajan görevlerinden, sohbet mesajından değil. `realizedCost`, `compareEffort`, `forecastMessage` aynı fonksiyonu kullanır.
- **Süreli kampanya** (`forecast.js PROMOS`, `promoAt`): 21 Aralık 11:00 PT – 3 Ocak 16:00 PT arasında ücretli planlarda kullanım iki limitten de yarı düşer (destek makalesi 19096155). Tahmin `× 0,5`; gözlem `peakMul: 0,5` ile işlenir, yani k olağan değerinde kalır. Gönderim anındaki katsayı anlık görüntüde saklanır. Kampanyayı bilmeyen sürümün 21 Aralık'tan beri yazdığı ölçümler `calibrate.js fixPromo` ile bir kez düzeltilir (günlük satırına `pm` yazılır; hiçbir ölçüm silinmez, `CALIB_VERSION` değişmedi). Yeni kampanya: `PROMOS`'a satır ekle, `promoHalf` metni "yarı" der, katsayı 0,5 değilse metni de değiştir.
- Bilinmeyen: 21 Aralık 10:00 PT'den sonra AÇILAN hesap kampanya dışı ama hesap yaşı okunmuyor (okumak yeni veri türü = onay metni). Böyle bir hesapta ilk tahminler yarı kalır, ölçtükçe düzelir. Kampanya erken bitirilirse `to` değerini düzeltip sürüm çıkar.
- **Ultra** (eski adı Max 20x): haftalık önsel 600M → 300M (Pro'nun 10 katı). Doğrulanmış Ultra'da 5 saatlik pencere yok: `weeklyOnly` durumunda hap, kart, rozet ve popup haftalık limite göre yazar (`pillSubW`, `cardSubW`, `cardIdleSubW`, `dotKeyW`). Ultra hesabının /usage ve /organizations cevabı **görülmedi**; `tierFromOrg` `claude_ultra*` yeteneğini de tanır.
- **Yeni sürüm ipucu** `advisor.js newerModel` + `advNewer`: Opus 5.5 seçiliyken "Opus 5.6 seçebilirsin". Daha pahalı sürüme asla götürmez.
- `basis_*` metinleri Anthropic'in 22.12.2026 model listesindeki tanımlardır (platform.claude.com/docs/en/models/overview); model değişince adı değiştirmekle yetinme, alıntıyı yeniden doğrula.
- **Testler:** `tests/models56.test.mjs` (59, `npm test` içinde), `tests/models56.e2e.cjs` (16, `npm run e2e` içinde). `tests/ext-copy.cjs`: tarayıcı testleri ve ekran görüntüleri kampanya tarihleri çıkarılmış kopyada çalışır, sonuç güne bağlı değildir. Site motoru (`entry.js`) kampanyasız olağan değeri gösterir.
- **Site kararı (22.12.2026):** kullanıcı "Nokta" sitesini seçti (PR #18). SSS 14 soru (`q14`: 5.6 desteği). Demodaki plan listesinde Ultra yok, çünkü doğrulanmış Ultra'da 5 saatlik limit yok ve sayfa 5 saatlik limiti anlatıyor. Diğer örnekler yayında değil: `bes-site`, `hava`.
- **Okuma yarışı düzeltildi** (`background.js saveUsage`): gönderimden önce başlayan bir kullanım okuması, cevap akışından gelen daha yeni yüzdeyi eskisiyle ezebiliyordu (e2e'de ara sıra kırmızı çıkan "akıştan kullanım birleştirildi" kontrolünün nedeni). Artık okuma başlangıç zamanı (`at`) taşınır.

## 0.15.0 (22–23.12.2026) — Tahmin aralığı
- **Neden:** aralık 10–25 kat genişti ve ilk tahminler 4–5 kat fazlaydı. Kullanıcının gerçek yedeği (16 ölçüm) ve gerçek Claude cevaplarıyla (WildBench, AlpacaEval) incelendi. Ayrıntı ve tekrar: `tests/length/OKU.md`.
- **Plan önselleri** (`PLAN_CAPS`): yayımlanmış ölçümlerden; kaynaklar kodun üstünde. Pro 5 saatlik limit HÂLÂ belirsiz: tek gerçek yedek ≈ 6M'yi işaret ediyor (%95: 2–30M), önsel 14M. Yeni gerçek yedek geldikçe güncelle.
- **Cevap uzunluğu** `lib/length.js` + `LENGTH`: istem özellikleri (yalnızca sayılar), istenen uzunluk, önceki cevaplar. "Bunu çevir" → bir önceki cevabın ya da ekin uzunluğu.
- **Kalibrasyon şeması 2:** ölçüm zincirleri (`ch`), önsel–ölçüm çelişkisi (`posterior`), kişisel oynaklık (`outVar`). Taşımada eski `out`/`iv`/`ivOut`/`k`, `v1` altında durur; k'nın paydasından hayali arama payı çıkarılır.
- **Aykırı değer kuralı** mesajın GERÇEKLEŞEN maliyetine göre (önceden yalnızca tahmine göreydi; pahalı araçlı işler atılıyordu).
- **Uzun cevap:** bitiş süresi son hareketten sayılır (`TURN_IDLE_MS` 10 dk, `TURN_MAX_MS` 3 saat). Eskiden 10. dakikada bırakılıyordu.
- **Araçlı sohbet:** `summarizeConversation().turns` + `toolFromTurns`; oynaklık (σ 1,1) varsayım. Web aramasında okunan sayfalar sohbet verisinde yok: o mesajdan k öğrenilmez (`unseen`).
- **Özetlenen sohbet** (`compactionIndex`): özetten öncesi sayılmaz. Tek parça > 1M token sayılmaz; toplam `capHistory` ile pencereye iner.
- **Kuruluş ve plan** (`usage.js pickOrg`, `page.js activeOrgId`, `background.js adoptOrg`): sayfanın kullandığı kuruluş → saklanmış ücretli → ilk ücretli; plan 6 saatte bir yeniden okunur. Kullanımı yazan her iş `inUsageQueue`'dan geçer. Bu bölüm ile dev parça / web araması fikri, kullanıcının getirdiği ayrı bir yamadan (Claude, 22.12.2026) alındı.
- Hap artık "≈ X, en çok Y" yazar; tam aralık kartta. `/code` sayfasında hap yok. Sayfa değişikliği bekleyen hesabı geri itmez (`schedule(ms, keep)`).
- **Testler:** `narrow.test.mjs`, `plan.test.mjs`, `uzun-is.e2e.cjs`. `report.test.mjs` saat dilimini kendisi sabitler (UTC'de kırılıyordu).
- **Bilinmeyenler:** (1) Yeni sohbetin ilk mesajında kişisel sistem metni (bellek, beceriler) önbellekte değilse maliyet görünenden büyüktür; gerçek yedekteki üç %1 artışın ikisi ilk mesajdaydı, veri az. (2) Ücretsiz planda kanca gönderimi görmüyorsa kullanım hiç okunamıyor olabilir; gerçek ücretsiz hesapta dene. (3) Haftalık raporun "aralıkta kaldı" sayısı ±1 yuvarlama payı içerir; pencere yalnızca karar verdiren ölçümleri sayar.

## 0.16.0 (23.12.2026) — Ücretsiz plan, daha dar aralık, dolum bildirimi
- **Yeni arayüzün akışı** (`inject/hook.js` readTimeline): `ConversationService/StreamTimeline`, Connect çerçeveleri (ikili ya da base64 SSE). Yalnızca küçük, sıkıştırılmamış çerçeve ayrıştırılır; "5h"/"7d" etiketi aranır, alan numarasına güvenilmez. Cevap metni (sıkıştırılmış) AÇILMAZ. Yöntem Claude Monitor'dan (MIT, NOTICE).
- **Ücretsiz plan ölçümü** (`content.js` onLimits, streamAfter, preUsage): "önce" = son akış değeri; pencere yenilenmişse %0 kabul edilir ve yenilenme zamanı ≈ gönderim + 5 saat olmalıdır (`fresh`). Eski akış değeri yenisini ezmez (`mergeSseNow` pick). **Gerçek ücretsiz hesapta denenmedi.**
- **Cevap uzunluğu:** `length.js` CONCEPTS (TR + EN), `forecast.js` LENGTH.v (mesaja göre belirsizlik, `lengthSd`). Katsayıları elle değiştirme; `tests/length/fit.py`. Tek istisna `s_fact`, `s_calc`, `s_mini` (tek bilgi / hesap / küçük metin, `length.js shortAsk`): veri az olduğu için ağırlıkları elle seçildi, dayanağı OKU.md'de.
- **Kalan limitle kaç mesaj** (`capacity`, `messagesThatFit`): n mesajın toplamı %80 olasılıkla sığmalı. Temsilci görevlerin metni var (`text`); metinsiz bırakılırsa bütün türler aynı sayıyı verir (0.15'te olan hata).
- **Dolum bildirimi:** `report.js etaAlert` (≥ %50, 1 saat içinde, yenilenmeden ≥ 20 dk önce; pencere başına bir kez).
- **Süre kaydı** `t1`, `t2` (sends): düşünme payını süreden ölçme fikri için veri toplanıyor, tahminde KULLANILMIYOR.
- **Haftalık → 5 saatlik** bağ `WEEK_LINK` 0,7 varsayım. Pro 5 saatlik önsel 14M → 12M.
- **Denenip bırakılan:** "Hızlı ayar" (geçmiş sohbetlerden öğrenme) ve "kısa cevap iste" ipucu; nedenleri `tests/length/OKU.md`.
- Testler: `ucretsiz.e2e.cjs`.
- **Site, telefon:** Chrome, taşan bir yazı yüzünden sayfayı uzaklaştırıyor, `innerHeight` 2,5 kat okunuyor ve noktalar eziliyordu (883a07e'de vardı). Çözüm: `main { overflow-x: clip }` + `viewH()`. Telefonda "Chrome'a ekle" yerine "Bilgisayarıma gönder" (`U().mob`, paylaşım menüsü ya da kopyalama). `site-test.cjs` ikisini de denetler.
- **Videolar** (`site/build/video/nokta/`): sayılar elle yazılmaz; motor değişince `node site/build/video/nokta/veri.mjs`, sonra `kaydet.cjs` ve `kapak.cjs`.

## 0.17.0 (23.12.2026) — Limit filtresi, gerçek düşünme payları, yüzsüz Tiko
- **Limit filtresi** (`lib/limit-filter.js`, saf): ln k için 161 adaylı ızgara; her aday, tam sayı yüzdenin ardındaki kesri (ortalama, varyans) izler. Kova artık `{ n, at, f }` (`a`, `b`, `ch` yok). Önsel filtrede durmaz, `posteriorOf` çarpar (Student t, kalın kuyruk). `lose()`: aykırı ya da negatif ölçümde öğrenilen kalır, konum sıfırlanır. `calib.round`: claude.ai yüzdeyi aşağı mı, yakına mı, yukarı mı yuvarlıyor (boş pencerenin ilk mesajlarından öğrenilir; gerçekte hangisi olduğu BİLİNMİYOR).
- **Maliyet birimi değişti:** `tokenFactor` (yeni sözcükleyici ×1,22, eski ×0,9) `modelWeight`'in içinde; `tokens.js` değişmedi. Görsel, PDF ve belge boyutu gerçek tokendır, motora verilmeden katsayıya bölünür. Ekranda gösterilen token = tahmin × `fc.tokenFactor`.
- **Düşünme payları** (`MODELS[].think`, `EFFORT`): dayanağı `tests/length/OKU.md`. Sözcükleyici ve düşünme payını BİRLİKTE değiştir; varsayılan effort'ta hataları birbirini götürüyor.
- **Kalibrasyon şeması 3:** eski toplamlar günlükten bulunan oranla (`unitRatio`) yeni birime çevrilip filtreye aktarılır; asılları ve `iv` `v2` altında. `fixPromo` yalnızca 2 → 3 taşımasında çalışır.
- **Üst üste gönderilen mesajlar:** Claude yazarken gönderilen mesajda önceki anlık görüntü `carry` olur, hepsi tek ölçüm sayılır (`merged`); cevap uzunluğu bundan öğrenilmez. Sohbet okunamazsa ya da model/effort değiştiyse `superseded` diye atlanır.
- **Okunan kullanım geçmişi** (`report.js` pushHist, realSpend): 8 gün, seyreltilmiş. `similarLeft` ("son mesajların gibi ≈ N mesaj daha") ve haftalık toplam buradan; `weeklyReport(sends, now, hist)` ölçülmeyen mesajların tahminini okunan harcamaya ölçekler.
- **Tiko:** 11 top. YÜZÜ YOK (kullanıcı kararı): göz, ağız, kol, ayak ekleme. Renk nokta dilinde: mavi, sarı (zorlanma, endişe), kırmızı (sığmaz). Hareketi için aşağıdaki "Tiko'nun bedeni" notuna bak.
- **Ölçüm:** `gercek.mjs` (4.154 gerçek cevap: %66 → %80), `yaris.mjs` (0.16 ile yarış; `DUNYA=eski` yeni motorun kendi varsayımıyla kayrılmadığı koşu), `limit-filter.test.mjs`, `ust-uste.e2e.cjs`. Önsel çok yanlışsa ilk 5 mesajda filtre hâlâ fazla emin (kapsama %30–50).
- **Doğrulanmadı:** gerçek claude.ai'de 0.17 denemesi, gerçek ücretsiz hesap.
- **Videolar:** piksel dönemi sahneleri (`anim4`–`anim7`, `rec*`, `render4`, `data.mjs`, `music.py`, `video/fonts/`) silindi; yukarıdaki eski video notları artık geçerli değil. Güncel hat `site/build/video/nokta/` (`site/build/OKU.md`): `nokta.html` (YouTube, LinkedIn) ve `kisa.html` (üç Shorts, top benzetimi + anında ses). YouTube afişi ve profili `tools/youtube/` → `store/youtube/`.
- **Hikâyeli reklamlar** (23.12.2026, `site/build/video/nokta/reklam.html` + `reklam-ortak.js` + `reklam-1.js`, `reklam-2.js` + `reklam-ses.py` + `reklam-veri.mjs`): dokuz dikey video (`pil`, `kablo`, `menu`, `bardak`, `zihin`, `penalti`, `piramit`, `terapi`, `kedi`; TR + EN). Kural: önce bambaşka bir hikâye, eklenti şakanın içinden çıkar; dil gündelik. Sayılar motordan (`node reklam-veri.mjs`), sahneler ve adlar uydurma, kapanışta "Sahneler temsilidir, sayılar örnek tahmindir" yazar. `bardak`ta top gerçekten 4. saniyede masanın altına düşer (son karedeki "4. saniyeye geri sar" doğru kalmalı: `BARDAK.steal`). `zihin`deki numara gerçek: ((n × 2) + 8) ÷ 2 − n = 4; adımların sırası ve sayıları değişirse sonuç da değişir. İnsan ve hayvanların yüzü var, Tiko'nun yok.

## 0.17.0 eki (24.12.2026) — Bütün kod tarandı: gönderim kanıtı, ekler, arka plan, hareketler
- **Gönderim kanıta dayanır** (`content.js` domTick): "gönder"e basmak yetmez; ya sohbette görünen metin kutudakiyle aynı olmalı (`sameText`) ya da o mesajdan sonra cevap akmalı. Silinen taslak kayıt üretmez. Düzenlenip yeniden yollanan mesaj kendi metninden tahmin edilir (`guess`; k öğrenilmez).
- **Eski sekme:** eklenti güncellenince o sekmedeki betik yetim kalır (`alive()`), hap ve Tiko'yu kaldırıp yalnızca "sayfayı yenile" düğmesi bırakır (`retire()`); eklenti kapatıldıysa ya da kaldırıldıysa sessizce çekilir. Yeni zamanlayıcıyı `every()` ile kur ki o anda dursun.
- **`lib/morph.js`:** kart, öneri ve pencere içeriği yenilenirken var olan öğeler korunur (odak, açık liste, kaydırma, süren geçiş kaybolmaz). `style` niteliği `cssText` ile yazılır: `setAttribute("style")` eklenti sayfalarının CSP'sine takılıp sessizce yok sayılıyordu. İçerik betiğinde `innerHTML` yerine şablon + `morph` kullan.
- **Nokta satırlarının geçişi:** `--u`, `--e` kayıtlı özelliktir (eklenti sayfalarında `@property`, claude.ai içinde `CSS.registerProperty` ile `--tf-u`, `--tf-e`; gölge DOM'da `@property` çalışmaz).
- **Hapın eni** `resizeFrom` ile sağ kenarı yerinde kalarak değişir; `restW` geçiş sürerken hedef endir, konum hesabı onu kullanır.
- **Tahmin titremesi:** `forecast.js sampleGrid` sabit ve dengeli bir örneklemdir (Latin hiperküp, 1200 örnek); rastgele örneklem tek kelimede tahmini %9'a kadar oynatıyordu.
- **Ekler** (`attachments.js`): PDF sayfa sayısı sayfa ağacından (sıkıştırılmış nesne akışları dahil), HEIC ve açılamayan görsel 800–4784 token, ikili dosya metin sanılmaz. Örnek dosyalar `tests/fixtures/ekler/`.
- **Uzun metin:** 200.000 karakterin üstünde token sayımı örneklemeyle (`tokens.js sampledTokens`), sohbet sayımı mesaj başına saklanır ve boşta ısınır (`conversation.js warmConversation`).
- **Arka plan:** alarmlar her açılışta denetlenir (`ensureAlarms`), haftalık rapor alarmı her seferinde yeniden kurulur (yaz saati), yenilenme zamanı olmayan ya da oynayan pencerede aynı eşik iki kez bildirilmez, içe aktarma ve sıfırlama kuyruktan geçer.
- **`CONTRIB_VERSION` 3:** maliyet birimi 0.17'de değişti; eski katkılar yeni ölçekle karıştırılmaz.
- **Testler:** `algilama.e2e.cjs` (gönderim ve güncelleme), `pencere.e2e.cjs` (açılır pencere), `arkaplan.test.mjs`, `ekler.test.mjs`. Bütün tarayıcı testleri ölü bir vekille açılır (`--proxy-server=127.0.0.1:9`): eklentinin açtığı sekme gerçek claude.ai'ye gidemez. `pencere.e2e` ve diğerleri `LANGUAGE=tr` ister.
- **Firefox ilk kez gerçekten denendi** (162, sahte claude.ai): `npm run e2e:firefox` (`tests/firefox.e2e.mjs` 20 kontrol + `tests/webdriver.mjs`; `FIREFOX_BIN` ve `GECKODRIVER` ister, yoksa atlanır; `npm run e2e`'ye dahil değil). Bulunan iki hata: (1) içerik betiğinde `file.arrayBuffer()` sayfanın bölmesinden gelir, üstünde `subarray`/`TextDecoder` "Permission denied" verir → bayt okuyan her yer `attachments.js ownBytes` kullanır; (2) Firefox güncellemeden sonra yeni betiği açık sekmelere kendisi koyar, eskisini öldürür → `content.js` başında kalan hap ve Tiko silinir. Çerezler, site izni, MAIN kanca, bildirim ve alarmlar çalışıyor. conda-forge'daki `firefox` ve `geckodriver` paketleri kurulum istemeden açılıp kullanılabilir.
- **Paket testi:** tarayıcı testlerinin hepsi küçültülmüş mağaza paketinde de çalışır: `TF_EXT=$PWD/dist/unpacked node tests/<ad>.e2e.cjs`. Yayından önce bir kez koş.
- **Mağaza metinleri:** açıklamaların tek kaynağı `store/descriptions/` (10 dil), yükleme adımları `store/LISTING.md`. `store/tx-store.py` kaldırıldı (bir kerelikti, çalışmıyordu). Yeni bir bildirim türü eklersen `notifications` izninin gerekçesini de yenile.
- **Site Safari motorunda ve Firefox'ta da bakıldı** (WebKitGTK 2.52, Firefox 162): sahneler 0 px sapmayla yerinde. Açılır listeler kendi okumuzla çizilir (`select { appearance: none }`), yoksa WebKit koyu sahnede beyaz kutuda beyaz yazı gösteriyordu. Gerçek Safari ve iPhone'da bakılmadı.
- **Site:** sahneler artık yerinde değişiyor, yarıda kalan kaydırma kendi kendine tamamlanıyor, renkler yarı ton noktalarla açılıyor. Tasarım kuralları ve tuzaklar `site/build/OKU.md`'de; sahnelere dokunmadan önce oku. Sayfada bir şey değişince `site-test.cjs`'in "hareket" bölümü de geçmeli.

## Tiko'nun bedeni (24.12.2026, 0.17.0'a dahil) — "kasıyor, cansız" şikâyeti
- **Neden kasıyordu (ölçüldü):** topların CSS animasyonları SVG çocuklarındaydı; Chrome bunları ana iş parçacığında çiziyor (iz kaydında `compositeFailed`). claude.ai yazarken ve cevap akarken meşgul olunca toplar ve imleç takibi donuyordu. Duruş değişince döngüler yarıda kesildiği için toplar tek karede 9 px ışınlanıyordu. Boşta toplar saniyede yalnızca 1,8 px yol alıyordu.
- **`lib/tiko-body.js` (saf):** 11 topun yayları, yerçekimi, yer ve birbirini itmesi. Duruş = `POSES` (diziliş + ritim), boşta kendiliğinden yaptıkları = `ACTS`. Yeni hareket eklemek: bir `ACTS` satırı + `IDLE_ACTS`. Hareket her zaman o anki yerden VE hızdan sürer; `tests/tiko-beden.test.mjs` bütün duruş çiftlerinde ışınlanma olmadığını denetler.
- **`lib/tiko.js`:** rAF döngüsü yok. Bir olaydan sonra tek karede ölçer, önündeki 2–10 saniyeyi hesaplatır (`record`), en az kareyle anlatır (`thin`) ve `Element.animate` ile birleştiriciye verir. Yalnızca `translate`, `scale`, `opacity` kullan: başka özellik ana iş parçacığına düşer (e2e iz kaydıyla denetler). Yeni hareket iki kare sonrasından devralır (`LEAD`); sayfa kayınca pay yok (`cut`). `dataset.move` = yer değiştiriyor mu, `dataset.go` = nasıl gitti, `dataset.us` = olay başına ortalama maliyet.
- **Ölçüm (aynı makine):** boşta ana iş parçacığı %5,4 → %0,9; yazarken ≈ aynı (%9–10). Sayfa bilerek yorulunca (her 130 ms'nin 105'i kilitli) yazıyı izlerken eskisi karelerin %54'ünde duruyor, tek karede 37 px'e kadar sıçrıyordu; yenisi %1'inde duruyor, en çok 11 px.
- **Davranış:** yazarken her tuşta bir top zıplar (hangi tuş olduğuna bakılmaz) · uzağa çöküp sıçrayarak gider · cevabın üstünde sarı top satır satır yuvarlanır · gönderimden sonra yukarıdan iner · boşta atıp tutma, bakınma, yuvarlanma, kule, tekerlek… (12 sn'den sonra seyrekleşir) · ara ara mesaj kutusunun üstünde birkaç adım gezinir · imlece doğru uzanır · tıklamaya üç ayrı karşılık · uykuya dalalı 5 dakika olunca nefesi de durur (pil).
- **Site:** Tiko sahnesi (`LAY.tik`) aynı bedeni kare kare yürütür; tıklanır, fareyle tutulup savrulur. Üst satırdaki logo da aynı beden (`logo()`).
- Doğrulanmadı: gerçek claude.ai'de 0.17 denemesi.
