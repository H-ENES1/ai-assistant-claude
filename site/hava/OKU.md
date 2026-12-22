# Üçüncü site örneği: hava tahmini

`node site/hava/build.mjs` → `site/hava/out/` (tek `index.html` + `img/`; git'e girmez). Yayında değil, seçilirse 10 dile ve `docs/`'a taşınır.

- **Fikir:** limit gökyüzüdür. Boşken açık, doldukça bulutlu, mesaj sığmayabilirse fırtına. Girişteki kutu eklentinin gerçek tahmin motorunu
  çalıştırır (`site/build/entry.js`, `extension/lib`). Eşikler `main.js` `skyLevel` / `nameOf`: mesajdan sonra doluluk < %50 açık, < %75 parçalı,
  < %90 kapalı, üstü yağmurlu; kötü durum (aralığın üstü) kalan limiti aşarsa fırtına.
- **Gökyüzü:** tek parça gölgelendirici (`sky.glsl`, WebGL2), serigrafi gibi düz renkli katmanlar. Durumlar `main.js` `SK`: öğle, fırtına, üç sütun
  (model karşılaştırması), sis, bulutsuz, gün batımı, gece, şafak. Kaydırma iki durumu karıştırır. WebGL yoksa düz geçişli zemin.
- **Saat grafiği:** aynı mesaj, hafta içi bir günün 24 saati, ziyaretçinin saatiyle (`isPeak`, 1,5 kat varsayımı).
- **Sis:** `site/build/sim.json` (300 sanal plan). **Tiko:** ufukta yürür, kutunun ve sütunların üstüne çıkar, havaya göre giyinir, tıklanınca konuşur.
- **Görüntüler:** `img/{tr,en}` gerçek eklentiden, saydam zeminle. Yazı tipleri: Sofia Sans ve Sofia Sans Extra Condensed (SIL OFL, `fonts/`).
- Denenmedi: gerçek telefon ve zayıf ekran kartı. Kare süresi uzarsa çözünürlük kendiliğinden düşer (`budget`).
