<div align="center">

# Token Tahmini / Token Forecast

**Bir mesajın ne kadar limit harcayacağını göndermeden önce bil.**

claude.ai için ücretsiz bir tarayıcı eklentisi: yazdığın mesajın 5 saatlik ve haftalık Claude limitinden ne kadar yiyeceğini gönder tuşuna basmadan söyler, **sığmayacaksa önceden uyarır** ki uzun bir iş yarıda kalmasın. Sohbet geçmişini, ekleri, önbelleği ve yoğun saatleri hesaba katar; işe yeten daha hafif bir model ya da effort varsa onu da önerir ve zamanla planını öğrenir. Ücretsiz, Pro, Team, Max ve Ultra planlarda, Opus 5.6 ve Sonnet 5.6 ile çalışır; her şey tarayıcında hesaplanır.

**[⬇ Chrome'a ekle — ücretsiz, Chrome Web Mağazası](https://chromewebstore.google.com/detail/chbjpjhmkpgfocnfpdafkakjicdicige)**

[English README](README.md) · [Web sitesi](https://h-enes1.github.io/ai-assistant-claude/) · [Sürümler](https://github.com/H-ENES1/ai-assistant-claude/releases)

Sürüm 0.17.0 · [GNU AGPL-3.0-or-later](LICENSE)

<a href="https://h-enes1.github.io/ai-assistant-claude/"><img src="site/video/kapak-tr.jpg" alt="Tanıtım videosunun kapağı. Tıklayınca 70 saniyelik video ve canlı demo olan web sitesi açılır." width="720"></a>

<img src="site/video/kisa-limit-tr.gif" width="236" alt="100 top 5 saatlik limitini gösterir; 91'i patlar, sonraki mesaj 13 top ister."> <img src="site/video/kisa-gecmis-tr.gif" width="236" alt="Yazdığın mesaj birkaç top, baştan okunan eski sohbet 94 topluk bir çığ."> <img src="site/video/kisa-tiko-tr.gif" width="236" alt="Top kümesi Tiko, mesaj ağırsa sararır, sığmayacaksa kızarır.">

▶ [YouTube'da ayrıntılı anlatım (4 dk, eski görünüm)](https://www.youtube.com/watch?v=0c4zPDzFAXE) · [English](https://www.youtube.com/watch?v=ud46oLRb4Fw)

</div>


claude.ai'de bir mesajın 5 saatlik ve haftalık Claude limitinin ne kadarını kullanacağını **göndermeden önce** tahmin eden, hangi modelin yeteceğini gerekçesiyle söyleyen, fazla harcamanın nedenini açıklayan ve kullandıkça cihazda öğrenen tarayıcı eklentisi. 10 dil arayüzü (Türkçe, İngilizce, Almanca, Fransızca, İspanyolca, İtalyanca, Portekizce, Rusça, Japonca, Çince); mesaj analizi yalnızca Türkçe ve İngilizce mesajlarda. Chrome, Opera, Edge, Brave (Chromium 116+). Çeviriler makine çevirisidir, anadili konuşan biri gözden geçirmedi.

© 2026 Hayrettin Enes Karalı. [GNU AGPL-3.0-or-later](LICENSE) ile açık kaynak: okuyabilir, çalıştırabilir, değiştirebilir ve paylaşabilirsin; değiştirilmiş sürüm dağıtırsan aynı lisansla ve kaynak koduyla yayımlamalı, telif bildirimini korumalısın. **"Token Tahmini" / "Token Forecast" adı ve logo lisans dışındadır** ([NOTICE](NOTICE)). Bu proje Anthropic ile bağlantılı değildir.


## 0.17.0'da yeni

- **Limitini daha çabuk öğreniyor.** claude.ai yüzdeyi tam sayı gösterir; küçük mesajlar "%0" görünür. Eklenti artık görünmeyen kesri izleyip okunan sayılara uyan limit büyüklüğünü arıyor. Yapay kullanıcılarda 10 mesaj sonra limitteki hata yaklaşık %10, 20 mesaj sonra %5 (0.16'da %15 ve %8).
- **Düşünme payı ve token sayısı gerçek cevaplardan.** Yeni modeller aynı metni yaklaşık %22 daha çok token sayıyor; Orta effort'ta neredeyse hiç düşünmüyor, Maksimum'da ise sandığımızdan kat kat fazla düşünüyorlar. 4.154 gerçek Claude cevabında aralığın gerçeği içerme oranı %66'dan %80'e çıktı.
- **Claude yazarken gönderdiğin ikinci mesaj** artık ölçümü bozmuyor: iki mesaj birlikte ölçülüyor. Önceden ilki atılıyor, harcaması ikincinin üstüne kalıyordu.
- **"Kalan limitinle"** önce senin ortalamanı söylüyor: "≈ 14 mesaj daha, son mesajların gibi". Her şeye "500+" yazan liste kalktı.
- **Haftalık rapordaki toplam** okunan gerçek kullanımdan geliyor; eski sürümlerin şişkin tahminleri toplamı büyütmüyor.
- **Canlı bir Tiko.** On bir top, aynı renk diliyle: mavi her şey yolunda, sarı dikkat, kırmızı sığmaz. Her tuşta biri zıplıyor, cevap yazılırken sarı top satır boyunca yuvarlanıyor. claude.ai meşgulken de takılmadan akıyor.
- **Ekler doğru okunuyor.** LaTeX ile hazırlanan PDF'ler sıfır sayfa sayılıyordu, iPhone fotoğrafı (HEIC) yüz binlerce token görünebiliyordu. İkisi de düzeldi; çok uzun metin yapıştırınca yazı da artık takılmıyor.
- **Daha oturaklı sayı.** Bir kelime eklemek tahmini %9'a kadar oynatabiliyordu; şimdi yaklaşık %0,2 oynuyor.
- **Silinen taslak gönderilmiş sayılmıyor.** Mesaj ancak yazın sohbette görününce ya da cevap başlayınca kaydediliyor.
- **Güncellemeden sonra** açık claude.ai sekmesinde eski sayılarla duran hap yerine küçük bir "sayfayı yenile" notu çıkıyor.
- **Sıfırlama artık soruyor.** Penceredeki tek bir basış, görünür bir soru olmadan öğrenilenleri silebiliyordu.
- **Her yerde daha yumuşak.** Hap, kart, öneri, pencere ve rapor bir değerden ötekine atlamadan geçiyor; sayılar yenilenirken açık liste ya da yarım yazılmış ayar kaybolmuyor. Sisteminde animasyonları kapattıysan hiçbir şey kıpırdamaz.
- **Firefox deneme sürümü** ilk kez gerçek Firefox'ta sınandı. İki hata düzeldi: Word, Excel ve sıkıştırılmış PDF'ler okunamıyordu; güncellemeden sonra açık sayfada eski hap donmuş hâlde yeni hapın yanında kalıyordu.
- Öğrendiklerin korunuyor: eski ölçümler yeni birime çevrilir, asılları da saklanır.

## 0.16.0'da yeni

- **Ücretsiz plan desteği.** Ücretsiz hesaplarda claude.ai kullanım yüzdesini yalnızca cevabın içinde, yeni bir akış biçimiyle yolluyor. Eklenti artık onu okuyor: kalan limit, "sığmaz" uyarısı ve öğrenme ilk cevaptan sonra çalışır. Sahte sayfada denendi, gerçek bir ücretsiz hesapta henüz denenmedi: seninkinde yüzde çıkmıyorsa bize yaz.
- **Kısa sorularda daha dar aralık.** Cevap uzunluğu modeli artık ne istediğine bakıyor (açıklama, makale, sınıflandırma, kod …; Türkçe ve İngilizce) ve aralığın genişliği mesaja göre değişiyor. Gerçek sohbetlerde uzunluk aralığı 5,1 kattan 3,8 kata indi, tutma oranı %80'de kaldı.
- **Tek bilgi, tek hesap, tek şiir.** "… kim yazdı?" ya da "şu denklemi çöz" gibi isteklerde eski model 2–2,6 kat uzun cevap bekliyordu. 76 gerçek cevapta aralık gerçek uzunluğu artık yaklaşık %90 oranında içeriyor; önceden yarısıydı.
- **"Kalan limitinle" listesi** artık her mesajın en kötü hâlini değil, toplamı hesaplıyor ve her iş için gerçekçi bir örnek kullanıyor.
- **"18:40'ta dolacak."** Bu hızla 5 saatlik limit bir saat içinde dolacaksa saatiyle birlikte tek bir bildirim gelir.
- Haftalık limitten öğrenilen, 5 saatlik tahmine de yarıyor.

<details><summary>Daha eski sürümler</summary>

### 0.15.0'da yeni

Bu sürümün tek konusu var: daha dar ve daha sık tutan bir aralık.

- **Limit büyüklükleri yayımlanmış ölçümlerden başlıyor**, kaba tahminden değil. Eski Pro değeri 4–5 kat küçüktü; ilk tahminler bu yüzden 4–5 kat fazla çıkıyordu.
- **Yeni cevap uzunluğu modeli:** gerçek Claude cevaplarından bulundu. İstenen uzunluğu ("500 kelime"), kısa çevirileri ve sohbetteki önceki cevapların uzunluğunu hesaba katar.
- **Hayali web araması kalktı.** Araştırmaya benzeyen her mesaja, hem tahminde hem öğrenmede, 25.000 token ekleniyordu.
- **Uzun süren, araç kullanan cevaplar artık ölçülüyor.** Eski sürümler 10. dakikada bırakıyor ya da sonucu "aykırı" diye atıyordu; en pahalı mesajlardan hiçbir şey öğrenilmiyordu. Sohbetin son cevapları araç kullandıysa tahmin artık bunu bekler.
- **Doğru plan.** Birden çok kuruluşu olan hesap (örneğin kişisel ve Team) "Ücretsiz" sanılabiliyordu. Eklenti artık sayfanın kullandığı kuruluşu okur; pencerede planın yazar.
- **Özetlenen sohbetler:** claude.ai eski mesajları özetle değiştirdiyse o mesajlar artık sayılmaz.
- Eski ölçümlerin duruyor; içlerindeki hayali arama maliyeti çıkarılır.

### 0.14.0'da yeni

- **Opus 5.6 ve Sonnet 5.6** (21 Aralık 2026'da çıktı): İkisi de tanınır; varsayılan effort'ları ve her effort seviyesindeki düşünme payları kendilerine göre hesaplanır.
- **Tatil kampanyası hesaba katılır:** Ücretli planlarda kullanım 21 Aralık 22:00 ile 4 Ocak 03:00 arasında (Türkiye saati) limitten yarı düşer ([Anthropic](https://support.claude.com/en/articles/19096155-holiday-2026-usage-promotion)). Tahmin buna göre yapılır, kartta yazar ve olağan limitin yine doğru öğrenilir. Eski sürümlerin kampanya sırasında aldığı ölçümler bir kez düzeltilir, hiçbiri silinmez.
- **Ultra planı:** Doğrulanmış Ultra hesabında 5 saatlik limit yoktur; hap, kart, rozet ve pencere haftalık limiti gösterir. Gerçek bir Ultra hesabında henüz denenmedi.
- **Yeni görünüm:** Her nokta limitinin bir parçası; kartta 100, hapta 10 nokta. Mavi bu mesaj, sarı dikkat, kırmızı sığmaz.
- **Düzeltmeler:** Geç gelen bir kullanım okuması artık daha yeni değeri ezmez. Kısa İtalyanca, İspanyolca, Portekizce, Fransızca ve Almanca mesajlar artık İngilizce sanılmaz.

</details>

## Ekran görüntüleri

<img src="site/img/tr/kart.png" alt="Tahmin kartı: 5 saatlik limiti gösteren 100 nokta, bu mesajın payı, harcamanın dökümü ve ayrıntılar" width="360">

<img src="site/img/tr/oneri.png" alt="Çeviri isteği için öneri bildirimi: Haiku 5.5 yeter, effort Düşük; tespit edilen iş, konu, effort önerisi, ipuçları ve dayanak bölümleri" width="520"> <img src="site/img/tr/effort.png" alt="Effort önerisi bildirimi: Maksimum yerine Orta yeter, kazanılan limit miktarıyla" width="520">

<img src="site/img/tr/tuzak.png" alt="İçinde çeviri sistemi geçen bir site yaptırma isteği için Sonnet 5.6 önerisi; Haiku önerilmiyor" width="520"> <img src="site/img/tr/popup.png" alt="Eklenti penceresi: 5 saatlik oturum, haftalık limit, kalan limitle neler yapılır, haftalık rapor satırı ve kişisel kalibrasyon durumu" width="260">

<img src="site/img/tr/rapor.png" alt="Haftalık rapor sayfası: harcama kartları, öneriler, model, iş, konu ve effort dağılımı, saat haritası, öğrenme kanıtı grafiği, en pahalı mesajlar" width="760">

## Ne yapar?

**Önce**
- **Göndermeden önce tahmin:** Prompt, ekler (görsel, PDF, Word, Excel, metin), sohbet geçmişi, model, effort ve önbellek durumundan limit yüzdesini %80 aralıkla verir.
- **Gerekçeli model önerisi:** Hangi modelin yeteceğini, neye baktığını (işaretler, öğrenen modelin güveni), dayanağını ve ne kadar kazandıracağını söyler. Emin değilse hafif model önermez. 👍/👎 ve "iş türü yanlış mı?" düzeltmesiyle sana göre ayarlanır.
- **Konu alanı (yeni, 0.11):** Mesajın alanını ve alt başlığını tanır: Bilim (fizik, kimya, biyoloji, astronomi, yer bilimleri), Matematik, Mühendislik (elektrik-elektronik, makine, inşaat, kontrol), Yazılım, Veri ve yapay zekâ, Akademik yazım, Proje ve planlama, Edebiyat (şiir, kurgu, inceleme, senaryo), İş ve kariyer, Ekonomi ve finans, Hukuk, Sağlık, Ders ve sınav, Dil, Tarih-felsefe-toplum, Günlük yaşam. 173 kuralda 2.600'e yakın TR+EN terim ve kök; metin cihazdan çıkmaz.
- **Effort önerisi (yeni, 0.11):** Modelin yanında effort'u da önerir (Düşük, Orta, Yüksek, Çok yüksek, Maksimum). Mevcut ayar fazlaysa ne kadar kazandıracağını, azsa neden yükseltmek gerektiğini söyler. İş türü, alan (sağlık/hukuk/para işlerinde en az Orta; yaratıcı yazıda en fazla Orta; ispatta en az Yüksek; Opus'ta zor kodlamada Çok yüksek), karmaşıklık ve senin 👍/👎'na göre. Sayfada effort okunamazsa modelin varsayılanı (Opus 5.6, Sonnet 5.6, Opus 5.5 ve Haiku 5.5'te Orta, diğerlerinde Yüksek) kullanılır.
- **Taşınabilir hap (yeni, 0.11):** Hapı sürükleyip istediğin yere koyabilirsin (Alt + ok tuşlarıyla da); konum hatırlanır, kartta "Hapı eski yerine al" var. claude.ai'nin kendi menüsü (model/effort seçici) hapın üstüne açılınca hap kendiliğinden geri çekilir.
- **Harcamanın dökümü (yeni):** Maliyetin ne kadarı cevaptan, düşünmeden, geçmişten, eklerden geliyor.
- **Önbellek ve yoğun saat geri sayımı (yeni):** Geçmiş kaç dakika daha ücretsiz okunur, yoğun saat ne zaman biter.

**Harcarken**
- **Bu hızla ne zaman dolar? (yeni):** Son bir saatteki hıza göre 5 saatlik limitin yenilenmeden dolup dolmayacağı.
- **Devir özeti (yeni):** Uzun sohbette yeni sohbete taşımak için hazır özet istemini kopyalar.
- **Uyarılar ve bildirimler:** Sığmaz/sığmayabilir, bağlam penceresi, önbellek, yoğun saat; %50/%75/%90 eşik ve "limit yenilendi" bildirimleri, araç çubuğu rozeti.

**Sonra**
- **"Neden bu kadar harcadı?" (yeni):** Ölçülen değer tahminin çok üstündeyse olası nedenleri söyler.
- **Haftalık rapor:** Mesaj sayısı, harcanan limit, yoğun saat payı, model ve iş dağılımı, **alan ve alt başlık dağılımı, effort dağılımı ve "effort önerilenden yüksekti" tasarrufu (0.11)**, 7×24 saat haritası, en pahalı mesajlar, tahmin isabeti ve kişisel öneriler. Pazartesi sabahı bildirim, CSV dışa aktarma. Ayrıca **bu hafta kurtardığın su ve enerji**: kabul ettiğin daha hafif model ve daha düşük effort önerilerinin karşılığı, gündelik birimlerle (damla, su bardağı, telefon şarjı); her sayı aralıklı ve "tahmin" etiketli, formül ve kaynaklar bir tık uzakta.

**Öğrenir**
- **Kişisel kalibrasyon:** Her mesajdan önce ve sonra okunan kullanım yüzdesinden planın büyüklüğünü (k), yoğun saat etkisini ve cevap uzunluklarını öğrenir.
- **Cihazda öğrenen iş türü modeli (yeni):** Kurallar + küçük bir lojistik regresyon modeli (128 KB). Kullanıcı düzeltmeleri cihazda öğrenilir; metin saklanmaz, yalnızca ağırlık farkları.
- **Topluluk katkısı (yeni, isteğe bağlı):** Öğrenilen değerlerin metin içermeyen özeti kullanıcı onayıyla kopyalanır ve forma yapıştırılır; `tools/aggregate.mjs` bunları birleştirip `lib/community-priors.js`'e yazar.

## Kurulum

**[Chrome Web Mağazası'ndan ekle](https://chromewebstore.google.com/detail/chbjpjhmkpgfocnfpdafkakjicdicige)**, tek tıkla kurulur. Edge ve Brave aynı sayfadan kurabilir; Opera'da “Install Chrome Extensions” eklentisi gerekir.

### Elle kurulum (geliştirici modu)

İstersen [Sürümler](https://github.com/H-ENES1/ai-assistant-claude/releases) sayfasından zip'i indir.

1. Zip'i bir klasöre çıkar (içinde doğrudan `manifest.json` olmalı).
2. `chrome://extensions` (Opera: `opera://extensions`) → **Geliştirici modu** açık.
3. **Paketlenmemiş öğe yükle** → klasörü seç. claude.ai sekmesini yenile.

### Firefox (önizleme)

Firefox sürümü (Firefox 128+) depoda var; henüz addons.mozilla.org'da değil. Gerçek Firefox 162'de, sahte bir claude.ai sayfasıyla 19 kontrolden geçti (`npm run e2e:firefox`; kurulum, onay, tahmin, ekler, ölçüm, güncelleme, ağ); gerçek bir hesapla henüz denenmedi. Denemek için: `npm run build:firefox`, sonra `about:debugging#/runtime/this-firefox` → **Geçici Eklenti Yükle…** → `dist/firefox/unpacked/manifest.json`.

Güncellerken öğrendiklerini kaybetmemek için eskisini kaldırmadan önce Ayarlar → **Verimi dışa aktar**, yenisini kurunca **Verimi içe aktar**.

## Nasıl çalışır?

```
maliyet = w_model × [ yeni girdi + önbellekte olmayan geçmiş + araç girdisi + 5 × (cevap + düşünme) ]
limit %  = k_plan × maliyet   (yoğun saatte ayrı öğrenilen k)
```

- **Token sayımı:** TR / EN / kod için ayrı katsayılar.
- **Cevap uzunluğu:** Log-normal; [WildBench](https://github.com/allenai/WildBench) ve [AlpacaEval](https://github.com/tatsu-lab/alpaca_eval) içindeki gerçek Claude cevaplarından bulunan katsayılar (yöntem: `tests/length/OKU.md`). İş türünü, mesajının uzunluğunu ve sözlerini, önceki cevapların uzunluğunu kullanır.
- **Plan limitleri:** Başlangıç değerleri yayımlanmış ölçümlerden gelir (kaynaklar `lib/forecast.js` içinde); kendi ölçümlerin onların yerini alır.
- **İş türü:** Kurallar (12 tip, TR+EN) puan üretir; öğrenen model bu puanları ve kelime/karakter özelliklerini birlikte kullanır (`lib/learn.js`, ağırlıklar `lib/learn-weights.js`, eğitim `tests/ml/train.mjs`).
- **Belirsizlik:** Monte Carlo (1.200 örnek, tekrarlanabilir).
- **Kalibrasyon:** k için ızgara filtresi (`lib/limit-filter.js`: her aday limit büyüklüğü, tam sayı yüzdenin ardındaki kesri kendisi izler; her okuma adayları yeniden ağırlıklar), cevap uzunluğu için hiyerarşik normal; aykırı değer filtresi, 45 günlük yarı ömür.
- **Ölçüm:** claude.ai mesajı bir Web Worker'dan gönderdiği için asıl yol sayfa yapısıdır (son kullanıcı mesajı değişti = gönderim; ondan sonra gelen cevap durdu = bitti). Kullanım gönderim anında ve cevaptan 4 sn ve 30 sn sonra okunur.

## Ölçülen doğruluk (dürüst sayılar)

| | Kurallar | Kurallar + öğrenen model |
|---|---|---|
| İş türü, test 2 (120 gündelik mesaj, hiç bakılmadan yazıldı) | %64 | %88 |
| İş türü, test 1 (120 mesaj; eğitim verisi genişletilirken görüldü) | %62 | %82 |
| İş türü, **kör set 4** (350 mesaj, 250 Türkçe + 100 İngilizce; kodu ve diğer testleri hiç görmeyen alt ajanlar yazdı; 12.11.2026) | %41 | **%46** |
| Tehlikeli hata (zor işi hafif tip sanmak), iki test | 16 | 4 |
| Doğru Haiku önerisi / yanlış Haiku önerisi (iki test) | 32/80 · 0 | 66/80 · 1 |
| Öneri test seti (60 prompt): uygunluk · gerekenden hafif | %100 · 0 | %100 · 0 |

**Konu alanı (0.11, anahtar kelime):** geliştirme seti 159 istek %99; set 2 ilk ölçümde kördü, %59 (sonra sözlük buna bakarak genişletildi); set 3 sözlük bittikten sonra yazıldı, ilk ölçüm **%72 kabul edilebilir, 6 yanlış alan**; 4 yanlış tetikleme hatası düzeltildikten sonra %71, 1 yanlış alan. Hataların çoğu "Genel"e düşmek (alan yok sayılır, öneri değişmez); yanlış alana gitmek seyrek. **Kör set 4** (350 mesaj) bu son cümleyi doğrulamadı: %66 kabul edilebilir, 64 mesajda yanlış alan, 55 mesajda "Genel".

**Kör set 4 neden bu kadar zor:** mesajlar gerçek kullanıma benziyor; %45'i 20 kelimeden uzun ve birçoğunda yapıştırılmış e-posta, tablo ya da kod var. Eğitim verisinde ise 20 kelimeden uzun tek örnek yok. Önceki testleri proje, eğitim verisiyle aynı kısa üslupta yazmıştı; bu yüzden doğruluğu olduğundan yüksek gösteriyorlardı. Ayrıntı: `node tests/blind4.mjs`.

**Effort önerisi:** kural tabanlı, 29 birim testi (çeviri → Düşük, kavram açıklama → Orta, ispat → en az Yüksek, Opus'ta zor kodlama → Çok yüksek, riskli alanlarda hiç Düşük yok, sıradan işte hiç Maksimum yok). Önerilen effort'un cevap kalitesini gerçekten koruduğu ölçülmedi; dayanak Anthropic'in belgesi ve destek makalesi.

Eğitim ve test mesajlarını da proje yazdı; gerçek kullanıcı mesajlarıyla doğruluk ölçülmedi. Cevap kalitesi (önerilen model gerçekten yeterli miydi?) ölçülmedi.

## Denetim ve kalite ölçümleri

- **Tahmin aralığı sana göre ayarlanır** (`npm run stress`, 120 yapay kullanıcı × 120 mesaj, hedef %80): normal kullanıcıda aralık gerçeği %76 kapsar ve 6,0 kat geniştir (ayar olmasa %62); düzenli kullanıcıda %87 ve 2,9 kat; oynak kullanıcıda %65 ve 10,9 kat; limit yarıya inince %74. Genişlik çoğunlukla kısa sorulardan gelir: cevap uzunluğu değişir ama harcama zaten çok küçüktür. Kullanıcılar yapay, gerçek hesapta ölçülmedi.
- **0.16 ile 0.17 yarışı** (150 sanal Pro kullanıcı, gerçek mesaj ve cevap uzunlukları, `tests/length/yaris.mjs`): pahalı mesajlarda (ekli, uzun ya da Maksimum effort) 4.–10. mesajlar arasında aralık 4,4 → 3,5 kat, tipik hata 25. mesajdan sonra 1,39 → 1,25 kat; kısa sorularda aralık 7,1 → 5,9 kat, tutma %79 → %76. Limitin varsayılanın yarısıysa ilk on mesajda kısa sorularda tutma %64'te kalır (0.16'da %73), sonra düzelir.
- **4.154 gerçek Claude cevabı** (petergpt/bullshit-benchmark, API'nin bildirdiği tokenlar, `tests/length/gercek.mjs`): maliyet aralığı gerçeği %66 yerine %80 içeriyor, tipik hata 1,82 → 1,56 kat. Düşünme paylarının bir bölümü aynı cevaplara bakılarak seçildi, yani bağımsız bir sınama değil; sorular İngilizce ve tek mesajlık.
- **0.14 ile 0.16 yarışı** (150 sanal Pro kullanıcı, gerçek mesaj ve cevap uzunlukları, `tests/length/yaris.mjs`): pahalı mesajlarda 25. mesajdan sonra aralık 3,9 → 2,4 kat, tutma %71 → %83; kısa sorularda 12,4 → 6,0 kat, %70 → %79. Gerçek limitin varsayılanın yarısıysa ilk on mesajda tutma %62–73'te kalır, sonra düzelir.
- **İlk gerçek hesap** (22.12.2026, tek Pro kullanıcı, 16 ölçülen mesaj): gerçek harcama %3, eski tahminlerin toplamı %10,7, aynı veriyle yeniden oynatılan yeni motorun toplamı %1,7; aralık 29 kattan 6,9 kata indi. On altı mesaj doğruluğu kanıtlamaya yetmez.
- **Model önerisi tutuyor mu?** İlk ölçüm, 11.11.2026 (80 istek × Haiku/Sonnet/Opus, kör model hakem, `tests/quality/RAPOR.md`): kendi başına cevaplanabilir 58 istemde Haiku 13 kez önerildi ve 13'ünde cevabı 4 ya da üstü puan aldı. Gerekenden hafif öneri 5 kez (%9, aralık %4–19). Effort önerisi ve insan hakem ölçülmedi.
- **Kör set 5** (300 mesaj, %60'ı 20 kelimeden uzun; yapıştırılmış e-posta, tablo, kod): yeni sınıflandırıcı ağırlıkları doğruluğu %39'dan %67'ye çıkardı ama yanlış Haiku önerisini 3'ten 12'ye çıkardığı için, önceden yazılmış kurala göre geri alındı. Uzun mesajlar hâlâ zayıf nokta.
- **Güvenlik denetimi** (12.11.2026): mesaj metninin, eklerin ya da sohbet içeriğinin cihazdan çıktığı bir yol bulunmadı. Onaydan önce hiçbir şey okunmaz, sayfa kancası onaya kadar uykudadır, sayfadan gelen her şey doğrulanır; model, plan ya da kullanım okunamazsa tahmini sayı yerine "Okunamadı" yazar. Eklenti sayfaları yalnızca `claude.ai`'ye bağlanabilir.

## Gizlilik

İlk kurulumda bir onay sayfası eklentinin tam olarak neyi okuyup sakladığını gösterir; **onay verene kadar hiçbir şey okunmaz**. Her şey tarayıcıda hesaplanır. Mesaj metni, ek ve sohbet içeriği cihazdan çıkmaz; eklentinin sunucusu, analitiği, izlemesi yoktur. Gönderim kayıtları (haftalık rapor için) ve öğrenilen değerler metin içermez. Topluluk katkısı yalnızca kullanıcı görüp kopyalarsa paylaşılır. Ayrıntılar: [gizlilik politikası](https://h-enes1.github.io/ai-assistant-claude/privacy.html).

## Bilinen sınırlamalar

- claude.ai'nin belgelenmemiş iç yapısına dayanır; kırılgan modüller: `lib/usage.js`, `lib/page.js`, `lib/conversation.js`, `inject/hook.js`.
- Düşünme tokenları görünmez; yalnızca kullanım değişiminden dolaylı öğrenilir.
- Aynı hesap başka cihazda ya da Claude Code'da aynı anda kullanılırsa ölçüm bozulabilir (aykırı değer filtresi ve "başka yerde kullanım" açıklaması).
- Plan limit büyüklükleri ve yoğun saat çarpanı başlangıçta kaba tahmindir.

## Kaynaklar ve atıflar

- **WildBench** (Allen Institute for AI) ve **AlpacaEval** (tatsu-lab): cevap uzunluğu modeli bu verilerdeki Claude cevaplarından bulundu. Depoda veri metni yok, yalnızca katsayılar var. 0.14'e kadar **CASTILLO** (Perez-Ramirez, Kostic, Boman, https://arxiv.org/abs/2505.16881) kullanılıyordu.
- **lugia19/Claude-Usage-Extension** (GPL-3.0): claude.ai iç yapısı hakkındaki herkese açık gözlemler; kod kullanılmadı.
- **Anthropic model seçme rehberi:** https://platform.claude.com/docs/en/about-claude/models/choosing-a-model
- **Anthropic effort belgesi:** https://platform.claude.com/docs/en/build-with-claude/effort
- **Anthropic destek: model, effort ve düşünme ayarları:** https://support.claude.com/en/articles/8664678-change-the-model-effort-and-thinking-settings
- **Yoğun saat:** TechRadar (27.03.2026).

## Görünüm anahtarları (0.11.2)
Ayarlar → **Görünüm**: "Tam" (tahmin + tüm öneriler) ya da "Sade" (yalnızca tahmin ve limit/bağlam uyarıları). Altında tek tek anahtarlar: model önerisi, effort önerisi, ipuçları (önbellek, yoğun saat, uzun sohbet, devir özeti), "neden bu kadar harcadı?" açıklaması. Tahmin, limit dolma ve bağlam uyarıları her zaman görünür.

## Geliştirme
```bash
npm install     # esbuild + playwright
npm test        # birim, öğrenme, rapor, katkı, öneri, effort, konu, tuzak ve dil testleri
npm run e2e     # sahte claude.ai'ye karşı Playwright (254 kontrol)
npm run proof   # sanal kullanıcılarla öğrenme kanıtı
npm run build   # dist/ içinde küçültülmüş mağaza paketi
```
Ayrıntılı proje kuralları ve yapı için `CLAUDE.md`. Katkılar (hata bildirimi, seçici düzeltmeleri, **çeviri düzeltmeleri**, topluluk özetleri) memnuniyetle karşılanır.

Hayrettin Enes Karalı tarafından geliştirildi; geliştirme sürecinde Claude Code'dan yardım alındı.
