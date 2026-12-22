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

## Videolar (`site/build/video/`)

Tanıtım videolarının hepsi tek sahne dosyasından çıkar; kare kare çizilir, hazır video ya da ses malzemesi kullanılmaz.

- `anim4.html` — sahneler. `window.render(t)` sayfayı t. saniyeye getirir (durum tutmaz). `?v=main|tiko|water|model|linkedin|demo&lang=tr|en&w=…&h=…`.
  Dört yerleşim: yatay (16:9), dikey (9:16), 4:5 ve kare. Tarayıcıda açıp konsoldan `render(12.5)` ile bakılabilir.
- `data.mjs` → `data.js` — videodaki bütün sayılar: eklentinin kendi tahmin, öneri ve su/enerji kodu çalıştırılır (Pro planı, yeni kurulum varsayımı).
  Ölçüm sahnesindeki sayılar `tests/quality/RAPOR.md` ve CLAUDE.md'deki kör set tablosundan elle yazılmıştır; o belgeler değişirse `anim4.html`'deki `m1`–`m3` ve `mL` metinleri de değişir.
- `qr.py` → `qr.js` — son karedeki QR (mağaza adresi). `python qr.py kare.png` bir karedeki QR'ı okuyup adresi doğrular.
- `music.py` — müzik: numpy ile sentezlenir (Am–F–C–G, 100 vuruş/dk), telifli malzeme yok.
- `rec4.cjs` — `onizle` (seçilen saniyelerin PNG'si) ve `kaydet` (kareleri ffmpeg'e akıtır: H.264, veryfast, CRF 20, AAC).
- `render4.cjs` — hepsini üretir ve depoya giren küçük sürümleri yazar.

```
node site/build/video/data.mjs
python site/build/video/qr.py
FFMPEG=<ffmpeg yolu> node site/build/video/render4.cjs          # hepsi; ad süzgeci verilebilir: render4.cjs shorts
python site/build/build.py                                       # site videoyu site/video/'dan alır
```

- Çıktılar `site/build/video/out/` altında kalır (git'e girmez): `tanitim-{tr,en}.mp4` (1920×1080, 75 sn), `shorts-{tiko,su,model}-{tr,en}.mp4`
  (1080×1920, 24–27 sn), `linkedin-{tr,en}.mp4` (1080×1350, 56 sn), `demo-en-1920x1080.mp4`, `demo-en-1080x1080.mp4` (30 sn).
- Depoya girenler: `site/video/tanitim-{tr,en}.mp4` (1280×720) ve `kapak-{tr,en}.jpg`; `promo/video/` altında iki demo MP4'ü.
  800 px GIF (`promo/video/demo-en-800.gif`, 8 MB'ın altına inene kadar kare hızı ve renk sayısı düşürülür) aynı klasöre yazılır ama depoya girmez (`.gitignore`).
- Kurallar: sohbet penceresi geneldir, claude.ai'nin kopyası değildir ve üstünde "claude.ai'de · temsili arayüz" yazar; Anthropic logosu, yazı tipi, marka ögesi yok.
  Tiko sitedeki ızgaranın aynısıdır (yeni çizim yok). Yazı tipleri sistemden gelir (Segoe UI, Cascadia Mono); başka makinede görünüm biraz değişir.
- Gereksinim: Node 22 + Playwright (kökte `npm install`), ffmpeg (`pip install imageio-ffmpeg` de olur), Python'da numpy, qrcode (doğrulama için opencv-python).
- Eski hat (`anim3.html`, `rec3.cjs`, `render3.sh`: 47 sn'lik kare video) kaldırıldı; gerekirse git geçmişinde.

### Asıl tanıtım (anim6) — yatay, dikey, 4:5

`anim6.html` + `rec6.cjs` güncel ana videodur (56 sn, Pro senaryosu; ayrıntı CLAUDE.md "Tanıtım videosu 3"). Aynı sahne dosyası boyuta göre yerleşim seçer:
`w > h` → yatay (1920×1080 tasarım); `h/w ≥ 1,6` → dikey (1080×1920 tasarım); daha az → 4:5 (1200×1500 tasarım, 0,9 ölçekle 1080×1350).
Dikeyde sol metin sütunu üstte, sağdaki kartlar altta: kart katmanlarına CSS `translate` verilir (her karede yazılan `transform`'a dokunmaz)
ve katmanlar yerleşimde 1920 genişliğinde tutulur (yoksa sağdaki öğeler daralır). Tiko ve konuşma balonu bölgeye göre eşlenir
(`z`: `H` kanca, `R` kartlar, `E` kapanış; `mapPt`). Yeni bir sahne eklersen `tk`'ye bölgesini yaz.

```
node site/build/video/rec6.cjs onizle main tr 1080 1920 <klasör> 3,9.5,17.5,27,35.5,40,47,53   # önce kareler
python3 site/build/video/music.py 56 site/build/video/out/v6-tr.wav
node site/build/video/rec6.cjs kaydet main tr 1080 1920 site/build/video/out/dikey-tr.mp4 site/build/video/out/v6-tr.wav   # Shorts / Reels / TikTok
node site/build/video/rec6.cjs kaydet main tr 1080 1350 site/build/video/out/kare45-tr.mp4 site/build/video/out/v6-tr.wav  # LinkedIn / Instagram akışı
```
Depoya giren küçük sürümler: `promo/video/dikey-{tr,en}.mp4` ve `promo/video/kare45-{tr,en}.mp4`.
