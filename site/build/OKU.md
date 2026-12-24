# Site kaynağı

`python site/build/build.py` (kökte bir kez `npm install`; Python'da Pillow)

## Tasarım fikri (22.12.2026): her nokta bir token

Sayfada tek bir nokta bulutu var (`canvas#dots`, 5200 parçacık, WebGL; yoksa 2D). Her parçacık yay ve sönümle hedefine gider; hedef, kaydırmaya
göre iki sahne arasında karışır. Kitaplık yok, hepsi `index.src.html` içinde.

- **Sahneler** (`<section class="sc" data-k="…">`, düzenleri `LAY` nesnesinde): başlık → ne zaman dolar → bildirimler → limit (canlı demo) → modeller →
  haftalık rapor → su küpü → mesaj → cevap → düşünme → öğrenme → tarayıcı penceresi → Tiko → (beyaz sayfa) → başlık. Sıra bilinçli: önce kullanıcıya faydası,
  sonra nasıl çalıştığı. "Ne zaman dolar" sahnesinin hesabı `extension/lib/report.js` burnRate ile aynıdır (test denetler). Yeni sahne: bir `section` + `LAY`'e bir işlev.
- **Sayılar gerçek.** Mesaj, cevap ve düşünme sahnelerinde nokta sayısı = token sayısı (Sonnet 5.5, Free; motor derlemede çalışır, `#story`'ye yazılır).
  Limit sahnesinde 1000 nokta = 5 saatlik limit. Modellerde alan = göreli maliyet. Öğrenmede huninin genişliği `sim.json`'daki medyan hata.
  58 istemlik ölçüm (`tests/quality/RAPOR.md`) "Bilinen sınırlar"ın üstünde metin olarak durur. Su sahnesinde küpün hacmi `calc()`'ın orta
  tahminine eşittir (katsayılar `lib/eco.js`), yanındaki insan (1,7 m) ve bina (30 m) aynı ölçektedir. Kamera suyla birlikte uzaklaşır (görünen yükseklik
  4,4 m + 1,49 × kenar): küp ekranda **her zaman** büyür (test denetler; "kullanıcı artınca su azalıyor" şikâyeti vardı), az suda insan büyük görünür, bina sonradan kadraja girer.
  Başlıktaki kırmızı noktalar, bir sonraki sahnede mesajın tokenları olan aynı parçacıklardır.
- **Geçiş (24.12.2026): sahneler yerinde değişir.** Kaydırma yalnızca ilerlemeyi belirler; gelen ve giden sahnenin yazısı ekranda sabit kalır, noktaların üstünden geçmez,
  eksen yazıları ve balon çerçevesi noktalarla hep hizalıdır. Karşı kaydırma CSS kaydırma zaman çizelgesiyle yapılır (`@keyframes hold`, `view-timeline`): JS ile yapılsaydı bir kare
  geriden gelir, yazı titrerdi (ölçüldü: gerçek zamanlı kaydırmada 0 px oynama). Desteklemeyen tarayıcıda yazı sayfayla gelir ve ancak son düzlükte görünür (`@supports not`).
  - Zemin rengi **yarı ton noktalarla** açılır (`WF` gölgelendiricisi): öndeki noktalar küçük, arkadakiler birleşip zemin olur. WebGL yoksa düz daire (`#wipe`).
  - Noktalar rastgele değil **şeklin sırasıyla** gelir: `L.order(f, yayılım, karışıklık)`. Grafik soldan sağa çizilir, kap alttan dolar, cevap satır satır yazılır, Tiko alttan kurulur. Yeni sahnede `L.rest(…)`'ten sonra çağır.
  - Renk hiçbir zaman iki rengin ortasında beklemez (yarı yolda A'dan B'ye geçer, noktadan noktaya farklı hızda): mavi–sarı arası gri, turuncu–beyaz arası çamur olmaz.
  - `L.move(tm, lt)`: `lt` sahne yerine oturduğundan beri geçen süre (−1: henüz değil). Zil ve bildirim kartları, Tiko'nun hâlleri buna bağlı.
  - **Yarıda duran kaydırma** (`settle`, `lead`): 0,4 sn hareketsizlikten sonra sahne kendi kendine tamamlanır (yarıdan önce geri, sonra ileri). Sayfa KAYMAZ, yalnızca görünen ilerleme gider;
    kullanıcı aynı yöne sürdürürse geri sarmadan bekler. Testler ara durumu ölçerken `__dots.auto = false` yapar. Sayfada arama da bu sayede hep okunur bir sahneye iner; `hold` canlandırmasında
    dolgu (`fill`) yok ki uzaktaki sahne aramada ve sekme tuşunda doğal yerinde bulunsun.
  - Uzak bir sahneye bağlantı (`jump`): aradaki sahneler geçilmez, noktalar doğrudan yeni şekle uçar; beyaz sayfaya kısa geçiş (View Transitions).
  - Uzun sahnede (telefon) sayfa kayınca noktalar yazıyla aynı anda kayar (`cam`); yaya bırakılırsa 0,2–0,3 sn geriden gelir.
- **Tiko** (24.12.2026): sahnedeki ve üst satırdaki Tiko, eklentidekiyle aynı bedendir (`extension/lib/tiko-body.js`, `entry.js` dışarı verir). Burada ikinci bir kopya ya da ayrı bir hareket yazma.
  Sahnede `L.k` noktaları toplara sıkı bağlar (yoksa zıplayış yumuşayıp kaybolur), `SHOW` yazıda anlattığı hâlleri sırayla gösterir. `L.hit/tap/grab`: tıklama, tutup savurma (yalnızca fare; dokunmada kaydırma bozulmasın diye yalnızca dokunuş).
- **Tuzak:** `.top.solid` tam örtücü olmamalı (%97). Tam örtücü olunca Chrome altındaki WebGL tuvalinin örtülen üst kısmı yerine **alt** kısmını kırpıyor; telefonda grafiklerin alt 62 pikseli kayboluyordu.
- **Açılış:** yazı göz kırpmadan noktaya dönüşür (noktalar harflerin üstünde tam boyda başlar), sonra soldan sağa bir dalga geçer. Ekran kartı bağlamı düşerse geçişler kapanır, bütün sahneler JS'siz sayfadaki gibi okunur; bağlam gelince noktalar döner.
- **Dil önerisi şeridi** (`HINT_JS`, build.py) yalnızca sayfanın başındayken görünür: kaydırınca aşağı çekilir, başa dönünce geri gelir. Yoksa telefonda her sahnenin altını örtüyordu.
- **Safari ve Firefox:** `select` kendi okumuzla çizilir (tarayıcının kutusu WebKit'te saydam olmuyor); `text-wrap: pretty` bilmeyen Firefox'a `balance`; kaydırıcının büyümesi ve halkası `::-moz-range-thumb` için de yazılır; kenar boşluğu çentikli iPhone'u hesaba katar (`--pad`, `safe-area-inset`). WebGL yoksa noktalar 2B tuvalde, renk geçişi düz daire. Linux'ta bakmak için: `webkit2gtk-driver` (apt) ve conda-forge `firefox` + `geckodriver`.
- **Az hareket:** `html.calm`. Geçiş yok; her sahne kendi renginde sıradan bir sayfa, noktaları yazıyla birlikte kayar (`drawStill`). JS yoksa metinler ve sahne renkleri yine görünür. Yazdırmada şekiller gizlenir.
- **Telefon:** `html.phone` ilk boyamadan önce konur (gövdenin başındaki küçük betik); düğme yazısı ve notu `.np`/`.nd` ile seçilir, sonradan gelip sayfayı oynatmaz.
- **Yer ayırma** (`reserveAll`): oynatılınca değişen yazılara en uzun hâlleri kadar yer ayrılır; kaydırıcı oynarken başlık ve şekil yerinden oynamaz. Yeni bir değişken metin eklersen buraya da ekle.
- Özelliklerin resimleri 7 × 7 nokta (`data-g`: x mürekkep, b mavi, y sarı, r kırmızı, . boş); JS çizer, HTML'e yazılmaz.
- Yazı: Unbounded ve Onest (`fonts/`, SIL OFL, alt küme), siteyle birlikte sunulur; Google Fonts'a istek yok.

## Derleme

- Girdiler: `index.src.html` (sayfa + kod), `text.json` (bütün metinler, 10 dil, `data-i` anahtarlarıyla), `entry.js` (demo motoru, `extension/lib`'den
  esbuild), `msgs.json`, `sim.json`, `seo.json` (dil başına başlık, açıklama, dil önerisi), `static/` (gizlilik, robots.txt, Search Console).
- Çıktılar:
  - `docs/` — GitHub Pages: dil başına statik sayfa (`/` = tr, `/en/` … `/zh/`), ortak `app.js`, `fonts/`, WebP görseller (1x/2x),
    paylaşım görselleri (sayfanın ilk ekranından çekilir), `sitemap.xml`. Metin `prerender.cjs` ile HTML'e yazılır.
  - `site/index.html` — claude.ai artifact sürümü (tek parça, dil JS ile değişir).
  - `site/standalone.html` — görseller ve video gömülü tek dosya (git'e girmez).
- Testler: `node site/build/site-test.cjs` (sonunda "hareket" bölümü: hizalama, sıra, atlama, bağlam düşmesi, telefonda kırpılma) ve `node site/build/multilang-test.cjs`; `node site/build/shot.cjs` her sahnenin ekran görüntüsünü alır.
- Metin değiştirmek için yalnızca `text.json` düzenlenir. `|` satır sonu (yalnız `h1`), `$1` yer tutucu, `__VER__` manifest sürümüdür.

## Videolar (`site/build/video/nokta/`)

Hepsi tarayıcıda kare kare çizilir, hazır video ya da ses malzemesi yoktur. Eski piksel dönemi videolarının sahneleri (`anim4`–`anim7`) 0.17.0'da kaldırıldı; git geçmişinde duruyor.

- `veri.mjs` → `veri.js` — videolardaki bütün sayılar: eklentinin kendi motoru çalıştırılır. **Motor değişince önce bunu çalıştır.**
- `nokta.html` — yatay tanıtım (`yt`, 70 sn) ve LinkedIn (`li`, 4:5, 50 sn); durum tutmaz. Müzik `muzik.py`.
- `kisa.html` — üç dikey Shorts (1080×1920, 60 kare/sn): `limit` (100 top), `gecmis` (limit neden çabuk biter), `tiko`. Toplar gerçek bir benzetimle düşer ve çarpar;
  her çarpmanın anı `window.SES`'e yazılır, `kisa-ses.py` o anlarda tahta top sesi, patlama ve nota çalar.
- `reklam.html` — dokuz hikâyeli reklam (1080×1920, 60 kare/sn, TR + EN). Ortak parçalar `reklam-ortak.js`; `reklam-1.js`: `pil` (yarıda kalan itiraf), `kablo` (12 saniye), `menu` (fiyatı yazmayan restoran), `bardak` (topu takip et);
  `reklam-2.js`: `zihin` (sayı tut), `penalti` (havada donan top), `piramit` (eksik tepe), `terapi` (yeni sohbet), `kedi` (masanın kenarındaki bardak).
  Sayılar `reklam-veri.mjs` → `reklam-veri.js` (motor). Müzik ve sesler `reklam-ses.py`. Lokantanın yazı tipi Playfair Display (`fonts/`, SIL OFL).
- `kaydet.cjs` — `onizle`, `ses`, `sure`, `kaydet`. `kapak.cjs` — YouTube kapağı (1280×720). `../qr.py` → `../qr.js` — son karedeki QR.

```
node site/build/video/nokta/veri.mjs
cd site/build/video/nokta && O=../out/kisa && mkdir -p $O
node kaydet.cjs ses limit tr 1080 1920 $O/limit-tr.json && python3 kisa-ses.py $O/limit-tr.json limit $O/limit-tr.wav
node kaydet.cjs kaydet limit tr 1080 1920 $O/limit-tr.mp4 $O/limit-tr.wav
python3 muzik.py marimba yt ../out/yt.wav && node kaydet.cjs kaydet yt tr 1920 1080 ../out/youtube-tr.mp4 ../out/yt.wav
```

- Çıktılar `site/build/video/out/` altında kalır (git'e girmez). Depoya girenler: `site/video/tanitim-{tr,en}.mp4` (1280×720), `kapak-{tr,en}.jpg`, `kisa-*.gif` (README önizlemesi).
- Kurallar: sohbet penceresi geneldir, claude.ai'nin kopyası değildir; Anthropic logosu, yazı tipi, marka ögesi yok. Sayı elle yazılmaz; örnek olduğu ekranda yazar.
- YouTube kanal görselleri: `node tools/youtube/render.cjs` → `store/youtube/` (afiş 2560×1440, güvenli alan 1546×423; profil 1024×1024).
- Gereksinim: Node 22 + Playwright (kökte `npm install`), ffmpeg, Python'da numpy ve qrcode.
