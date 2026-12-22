# Beş site örneği (22.12.2026)

Beşi de aynı ürünü, beş ayrı fikirle anlatır. Hiçbiri yayında değil; birini seçince tek komutla `docs/` klasörüne konur.

| Klasör | Fikir | Yazı tipi | Renk |
|---|---|---|---|
| `sohbet` | Sayfanın kendisi bir sohbet. Sorular alttaki gerçek kutuda yazılır, balon olup yukarı çıkar, fiyatını eklentinin hapı söyler. | Wix Madefor Display | nane, koyu yeşil, mercan |
| `ekranlar` | Aynı beş saat ikiye bölünmüş ekranda: solda eklentisiz, sağda eklentiyle. | Jost | gri, sarı |
| `agirlik` | Mesaj limitine ne kadar yükse harfleri o kadar kalın ve geniş. | Roboto Flex | pembe, bordo |
| `fis` | Mesajın fişi basılır; "sığar / sığmaz" damgası, indirim satırı, indirilebilir görsel. | Martian Mono | petrol yeşili, turuncu |
| `yakin` | Ürünün makro çekimi: haptan mesaj kutusuna, katmanlarına ayrılan karta, renk değiştiren pencereye. | Geologica | lila, turuncu, mavi/sarı/kırmızı |

## Gerçek olan ne?
- Hap, kart ve öneri şeridi **taklit değildir**: `core/entry.js` eklentinin tahmin motorunu (`extension/lib`), panelini (`lib/panel.js`) ve `content.js`'teki `viewModel`/`bannerVM` kodunu (build sırasında `core/view.gen.js` olarak çıkarılır) aynen çalıştırır. Eklentide görünüm değişince siteler de değişir.
- Sayılar motorun orta değerleridir, kampanyasız (`promo: false`). `ekranlar`'daki sekiz iş senaryosunun varsayımları sayfada yazar.
- Rapor ve pencere görüntüleri `site/ekran/` altındaki gerçek ekran görüntüleridir.

## Komutlar
```
python3 site/yeni/build.py              # hepsi → out/<ad>/ (yayına hazır, 10 dil) + onizleme/<ad>/ (tek sayfa)
python3 site/yeni/build.py fis --docs   # seçilen siteyi docs/ klasörüne koyar; main'e gidince yayına girer
node site/yeni/test.cjs                 # 10 dil × masaüstü + telefon denetimi (AXE=axe.min.js yolu verilirse erişilebilirlik de)
node site/yeni/core/og.cjs              # paylaşım görselleri (sonra build.py)
node site/yeni/core/shot.cjs fis 1440x900 tr /tmp/x n:8   # kaydırarak ekran görüntüsü
```
- Metinler: siteye özel olanlar `<ad>/metin.json` (sıra: tr en de fr es it pt ru ja zh), ortak olanlar `site/build/text.json`. Türkçe ve İngilizce dışındakiler makine çevirisidir.
- `--docs` eski sitenin `docs/video` klasörünü kaldırır (yeni siteler videoya YouTube bağlantısı verir).
- Yazı tipleri SIL OFL, lisansları klasörlerinde.
- Son ölçüm (yerel sunucu, gzip, Lighthouse 12): mobil hız 86–94, masaüstü 91–99; erişilebilirlik, en iyi uygulamalar, SEO 100. Gerçek telefonda ve GitHub Pages üzerinde ölçülmedi.
