# Chrome Web Store — mağaza kaydı / store listing

Yüklenecek paket: `token-tahmin-0.17.0.zip` (küçültülmüş; `npm run build` → `dist/`).
Görseller bu klasörde: `icon-128.png`, `en/` ve `tr/` altında 5 ekran görüntüsü (1280×800), küçük tanıtım görseli (440×280) ve büyük tanıtım görseli (1400×560). Açıklamalar `descriptions/` altında, dil başına bir dosya.

### 0.17.0 güncellemesi: sırayla yapılacaklar (yaklaşık 10 dakika)

1. Geliştirici paneli → Token Forecast for Claude → **Paket → Yeni paket yükle** → `token-tahmin-0.17.0.zip`.
2. **Mağaza kaydı → English**: açıklamayı silip `descriptions/en.txt` dosyasının tamamını yapıştır. Eski 5 ekran görüntüsünü ve iki tanıtım görselini sil, `en/` klasöründekileri yükle. Mağaza simgesi: `icon-128.png`.
3. **Mağaza kaydı → Türkçe**: aynı işi `descriptions/tr.txt` ve `tr/` klasörüyle yap. Öbür 8 dilin kaydı açıksa açıklamaları `descriptions/` altından yenilenir (görseller İngilizcedir).
4. **Gizlilik**: yeni izin ve yeni veri türü yok, işaretler aynı kalır. Yalnızca `notifications` izninin gerekçesi değişti (bu hızla limitin dolacağı saati de bildiriyor); aşağıdaki metni yapıştır.
5. **İncelemeye gönder**.

---

## 1. Store listing (Mağaza kaydı) sekmesi

**Name / Ad** (manifest'ten otomatik gelir): `Token Forecast for Claude` · TR: `Claude için Token Tahmini`

**Summary / Özet** (manifest'ten otomatik gelir, ≤132 karakter):
- EN: See how much of your Claude limit a message will use before you send it, and get warned if it won't fit. Chat and time aware.
- TR: Claude'a göndermeden önce mesajın limitinden ne kadar yiyeceğini gösterir, sığmayacaksa uyarır; sohbeti ve saati hesaba katar.

**Category / Kategori:** Productivity → Tools (Verimlilik → Araçlar)

**Language / Dil:** English (varsayılan). Türkçe için "Add localized listing / Yerelleştirilmiş kayıt ekle" → Türkçe, `descriptions/tr.txt` ve `tr/` görselleri.

### Description / Açıklama

Metinler tek yerde durur: `descriptions/en.txt`, `descriptions/tr.txt` ve öbür 8 dil. Dosyanın tamamı olduğu gibi yapıştırılır; değişiklik de orada yapılır.

**Graphic assets / Görseller**
- Store icon: `icon-128.png`
- Screenshots (1280×800, bu sırayla): `screenshot-1-forecast`, `-2-will-it-fit`, `-3-suggestion`, `-4-window`, `-5-report` (`en/`; TR kaydı için `tr/`). Panelde eski görselleri silip bunları yükle. Hepsi eklentinin gerçek ekranlarından (0.17.0).
- Small promo tile (440×280, zorunlu): `en/promo-small-440x280.png`
- Marquee promo tile (1400×560, isteğe bağlı): `en/promo-marquee-1400x560.png`

**Additional fields / Ek alanlar**
- Official URL: (boş bırak; doğrulanmış alan adı gerekir)
- Homepage URL: `https://h-enes1.github.io/ai-assistant-claude/`
- Support URL: `https://github.com/H-ENES1/ai-assistant-claude/issues`
- Mature content: No

---

## 2. Privacy practices (Gizlilik uygulamaları) sekmesi

**Single purpose / Tek amaç** (EN olarak yapıştır):
```
Token Forecast helps claude.ai users manage their own Claude usage limits. On claude.ai it estimates, before a message is sent, how much of the user's 5-hour and weekly limit the message will use, suggests a model and effort level that are sufficient for the task, and shows usage reports. All processing happens locally in the browser. It does not bypass, change or extend any limit and does not automate any action on claude.ai.
```

**Permission justifications / İzin gerekçeleri:**
- `storage`:
  ```
  Stores the user's settings, learned calibration numbers and a text-free log of sends (numbers and labels only) locally in chrome.storage.local, so forecasts improve over time and the weekly report can be shown. Nothing is synced or sent anywhere.
  ```
- `alarms`:
  ```
  Periodically refreshes the user's usage percentages from claude.ai (every few minutes) and schedules the weekly report notification and limit-reset notifications.
  ```
- `notifications`:
  ```
  Shows optional notifications when the user's usage reaches the thresholds they set (50/75/90%), when the 5-hour limit is about to run out at the current pace, when a limit resets, and when the weekly report is ready. Can be turned off in settings.
  ```
- Host permission `https://claude.ai/*`:
  ```
  The extension only works on claude.ai. It shows the forecast next to the message box, reads the text and attachments in the message box locally to count tokens, reads the open chat's history length for cache/context calculations, and reads the user's usage percentages from claude.ai using the user's own session. No other site is accessed.
  ```

**Remote code / Uzak kod:** `No, I am not using remote code.` (Tüm JavaScript paketin içinde; dışarıdan kod yüklenmiyor.)

**Data usage / Veri kullanımı** — Chrome'un tanımına göre veri cihazda işlense bile "handled" sayılıyor ve bildirilmesi gerekiyor. İşaretlenecekler:
- ✅ **Personal communications** (kişisel iletişim): mesaj kutusundaki metin ve sohbet geçmişi, yalnızca token saymak için yerelde okunur.
- ✅ **Website content** (web sitesi içeriği): claude.ai sayfasındaki model/effort seçici ve kullanım yüzdeleri.
- ⬜ Diğerleri (kişisel bilgi, sağlık, finans, kimlik doğrulama, konum, web geçmişi, kullanıcı etkinliği) işaretlenmez.

Üç beyanın üçünü de işaretle:
- ✅ I do not sell or transfer user data to third parties, outside of the approved use cases
- ✅ I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- ✅ I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** `https://h-enes1.github.io/ai-assistant-claude/privacy.html`

---

## 3. Distribution (Dağıtım) sekmesi
- Payments: Free
- Visibility: Public (ilk yayında istersen "Unlisted" seçip yalnızca bağlantıyla paylaşabilirsin)
- Regions: All regions

## 4. Test instructions (İnceleyiciye notlar)
"Test instructions" alanı varsa:
```
The extension only runs on https://claude.ai and requires a logged-in Claude account (a free account works). After installing, a consent page opens; click "Agree and start". Then open claude.ai, start typing in the message box: a small pill with the forecast appears above the box; click it for details. The toolbar popup shows the usage limits. No test credentials are needed from us; any Claude account can be used. The source code is public: https://github.com/H-ENES1/ai-assistant-claude
```
