# Firefox sürümü (dal `firefox`, 30.11.2026)

Kod Chrome sürümüyle aynıdır; yalnızca manifest Firefox MV3'e uyarlanır. Paket `tools/build-firefox.mjs` ile üretilir:

```
npm run build:firefox        # → dist/firefox/unpacked/ ve dist/firefox/token-tahmin-firefox-<sürüm>.zip
```

## Ne değişti

| | Chrome | Firefox |
|---|---|---|
| Arka plan | `background.service_worker` | `background.scripts` (olay sayfası), `type: "module"` |
| Kimlik | yok | `browser_specific_settings.gecko.id` = `token-forecast@h-enes1.github.io` |
| En düşük sürüm | Chrome 116 | Firefox 128 (`content_scripts` içinde `"world": "MAIN"` 128'de geldi; kanca buna dayanıyor) |
| Veri toplama beyanı | — | `data_collection_permissions: { required: ["none"] }` (AMO yeni eklentilerde ister; eklenti veri toplamaz) |
| Site izni | kurulumda verilir | Firefox MV3'te kurulumda kapalı gelebilir → karşılama sayfasındaki onay düğmesi `chrome.permissions.request` ile ister (`popup/welcome.js`; izin reddedilirse `welNeedSite` metni, 10 dil) |
| Kod küçültme | `build-release.mjs` küçültür | küçültülmez: AMO küçültülmüş koda ayrıca kaynak yüklemesi ister, düz kodla gerek kalmaz |

`chrome.*` ad alanı Firefox MV3'te de var ve söz (Promise) döndürür; kodda tarayıcıya özel dal yok.

## Denetim

- `npx web-ext lint --source-dir dist/firefox/unpacked`: **0 hata, 4 uyarı**. Uyarıların hepsi `innerHTML` ataması (`lib/panel.js` 3, `lib/tiko.js` 1). Hepsi sabit şablon + `esc()` ile kaçırılmış değerler; `tests/privacy.test.mjs` bu sayıları zaten denetliyor. AMO inceleme notuna yazılacak (aşağıda).
- `tests/firefox.test.mjs` (`npm run test` içinde): dönüşümün doğru alanları ürettiği, izinlerin ve CSP'nin Chrome ile aynı kaldığı, onay düğmesinin izni ilk `await` olarak istediği.
- Chrome tarafı değişmedi: e2e 93/93 (onay akışı yeni izin isteğiyle de geçiyor; Chrome'da zorunlu izin için istek sessizce `true` döner).

## Doğrulanmadı (gerçek Firefox'ta denenecek)

Playwright Firefox'a eklenti yükleyemediği için otomatik test yok. İlk denemede bakılacaklar:

1. **Kullanım okuma:** içerik betiğinin `fetch`'i claude.ai çerezleriyle gidiyor mu (MV3'te içerik betiği istekleri sayfa bağlamında yapılır; MV2'de böyle değildi). Popup'ta "5 saatlik oturum" yüzdesi geliyorsa tamam.
2. **Arka plan okuması:** olay sayfasındaki `fetch` claude.ai çerezlerini gönderiyor mu (Firefox'un çerez yalıtımı farklı). Gelmiyorsa rozet "?" kalır ama içerik betiği yolu yine çalışır.
3. **MAIN kanca** (`inject/hook.js`): Firefox 128+'da yükleniyor mu; konsolda `[Token Forecast]` hatası var mı.
4. **Tiko ve hap** Shadow DOM içinde doğru çiziliyor mu.
5. **Bildirimler** (Firefox yalnız "basic" türü destekler; kullandığımız da o).

## Elle deneme

1. `npm run build:firefox`
2. Firefox → `about:debugging#/runtime/this-firefox` → "Geçici Eklenti Yükle…" → `dist/firefox/unpacked/manifest.json`
3. claude.ai'yi aç, karşılama sayfasında onay ver (site izni istenirse izin ver), bir mesaj yaz.

## AMO'ya gönderme (addons.mozilla.org)

1. https://addons.mozilla.org/developers/ → "Submit a New Add-on" → "On this site" (listelensin).
2. `dist/firefox/token-tahmin-firefox-<sürüm>.zip` yükle. Kod küçültülmediği için kaynak kodu sorusuna "Hayır" denebilir.
3. Açıklamalar: `store/descriptions/*.txt` (Chrome ile aynı metin), gizlilik politikası: https://h-enes1.github.io/ai-assistant-claude/privacy.html
4. Gözden geçiren için not (önerilen metin):
   > All processing is local. The extension only talks to claude.ai with the user's own session (usage percentages), nothing else. innerHTML assignments in lib/panel.js and lib/tiko.js use constant templates; every dynamic value goes through esc() (HTML-escaped). Source: https://github.com/H-ENES1/ai-assistant-claude (AGPL-3.0).
5. Kimlik (`gecko.id`) bir kez yayımlandıktan sonra değiştirilmez.
