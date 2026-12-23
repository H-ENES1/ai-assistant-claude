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
  tahminine eşittir (katsayılar `lib/eco.js`), yanındaki insan (1,7 m) ve bina (30 m) aynı ölçektedir; nokta aralığı sabit olduğu için su arttıkça nokta da artar.
  Başlıktaki kırmızı noktalar, bir sonraki sahnede mesajın tokenları olan aynı parçacıklardır.
- **Geçiş:** yeni sahnenin rengi, noktaların toplandığı yerden büyüyen bir daire olarak açılır (`#wipe`).
- Az hareket tercihinde noktalar kıpırdamaz. JS yoksa metinler ve sahne renkleri yine görünür.
- Yazı: Unbounded ve Onest (`fonts/`, SIL OFL, alt küme), siteyle birlikte sunulur; Google Fonts'a istek yok.

## Derleme

- Girdiler: `index.src.html` (sayfa + kod), `text.json` (bütün metinler, 10 dil, `data-i` anahtarlarıyla), `entry.js` (demo motoru, `extension/lib`'den
  esbuild), `msgs.json`, `sim.json`, `seo.json` (dil başına başlık, açıklama, dil önerisi), `static/` (gizlilik, robots.txt, Search Console).
- Çıktılar:
  - `docs/` — GitHub Pages: dil başına statik sayfa (`/` = tr, `/en/` … `/zh/`), ortak `app.js`, `fonts/`, WebP görseller (1x/2x),
    paylaşım görselleri (sayfanın ilk ekranından çekilir), `sitemap.xml`. Metin `prerender.cjs` ile HTML'e yazılır.
  - `site/index.html` — claude.ai artifact sürümü (tek parça, dil JS ile değişir).
  - `site/standalone.html` — görseller ve video gömülü tek dosya (git'e girmez).
- Testler: `node site/build/site-test.cjs` ve `node site/build/multilang-test.cjs`; `node site/build/shot.cjs` her sahnenin ekran görüntüsünü alır.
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
