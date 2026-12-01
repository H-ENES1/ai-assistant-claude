# Ar-Ge raporu: 1–2 Aralık 2026

Hayrettin Enes Karalı · Token Forecast. Bu rapor iki gecelik Ar-Ge'nin sonuçlarını, dayandığı kaynakları ve ölçümleri özetler. Ayrıntılı teknik notlar CLAUDE.md'nin son bölümlerinde.

## 1. Literatür: neyi aradık, ne bulduk

**Cevap uzunluğu baştan tahmin edilebilir mi?** Tahmin hatasının en büyük kaynağı Claude'un cevabının ne kadar uzun olacağı. Literatürde iki yaklaşım var:
- *Modelin içinden okumak:* Xie ve ark. (ICLR 2026), uzunluğu modelin kendi iç durumlarından tahmin ediyor. Merzouk ve ark. (NeurIPS 2026), toplam uzunluğun cevap başlamadan istemin son gizli durumundan doğrusal olarak okunabildiğini gösteriyor. Bunlar modelin içine erişim ister; eklentide yok.
- *Yalnız istem metninden tahmin:* CASTILLO (2025), aynı istem ve aynı ayarlarla bile cevap uzunluğunun hem modeller arasında hem aynı model içinde çok değiştiğini, bu yüzden yalnız istem metninden tahminin sınırlı kaldığını raporluyor.

Bizim için sonuç: tek bir sayı yerine **dürüst bir aralık** göstermek doğru yol. Asıl iş, o aralığın doğru genişlikte olması.

**Aralık nasıl doğru genişlikte tutulur?** Conformal prediction, dağılım varsayımı olmadan sonlu örnekte geçerli aralık verir (Vovk ve ark. 2005). Veri zamanla değiştiğinde *uyarlamalı conformal çıkarım* (Gibbs ve Candès 2021) eşiği her gözlemde günceller ve uzun vadede hedef kapsamayı tutturur. Hesap çok hafif: tek bir sayı ve ölçüm başına bir toplama. Cihaz içinde, internetsiz çalışır ve eklentinin gizlilik kuralına uyar.

**Önbellek modeli doğru mu?** Anthropic'in belgelerine göre önbellekten okuma girdi fiyatının 0,1'i, varsayılan ömür 5 dakika ve önbellek her kullanımda yenileniyor. Eklentinin "önbellek soğuk" varsayımı bu yapıyla uyumlu. claude.ai'nin kendi önbellek ömrü belgelenmemiş; eklenti şu an 60 dakika varsayıyor (`forecast.js CACHE_TTL_MS`). Bu varsayım gerçek ölçümle doğrulanmalı (bkz. 5. bölüm).

**Model yönlendirme** (hangi işe hangi model): bu alandaki yöntemler kalite etiketli büyük veri ister. Eklentinin kör kalite ölçümü (`tests/quality/RAPOR.md`) eşikleri değiştirmeye yetecek kanıt vermediği için bu gece öneri eşiklerine dokunulmadı.

## 2. Bulgu: aralık ölçülüyordu ama ayarlanmıyordu

Motor, gösterdiği %80 aralığın gerçekleşen kullanımı kapsayıp kapsamadığını zaten sayıyordu (`stats.inRange`), ama bu bilgiyi kullanmıyordu. Ayrıca cevap uzunluğunun *ortalamasını* kişiye göre öğreniyor, *oynaklığını* sabit varsayıyordu. Sonuç:
- düzenli yazan kullanıcıda aralık gereksiz geniş kalıyor (videodaki "%3,9–%41" türü aralık),
- oynak kullanıcıda dar kalıyor, gerçek değer aralığın dışına sık düşüyor.

## 3. Yapılan: kişiye göre ayarlanan tahmin aralığı (dal `aralik-uyarlamali`)

İki uyarlamalı çarpan eklendi (`lib/calibrate.js`):
1. **Cevap uzunluğu oynaklığı:** her mesajda cevabın gerçek uzunluğu tahminin aralığına düştü mü diye bakılır. Kaçırınca çarpan büyür, tutunca yavaşça küçülür. Hedef %85, 10 ölçümden sonra devreye girer.
2. **Oturum yüzdesi aralığı:** yalnızca yuvarlamaya rağmen karar verilebilen ölçümlerde çalışır. Hedef %80, 15 ölçümden sonra devreye girer.

Çarpanlar 0,5–3 arasında sınırlı. Eski kalibrasyon verisi bozulmaz: alan yoksa çarpan 1 sayılır.

**Ölçüm** (`npm run stress`; 120 yapay kullanıcı × 120 mesaj, son 60 mesaj, kapsama hedefi %80):

| senaryo | kapsama (önce → sonra) | aralık genişliği (önce → sonra) |
|---|---|---|
| normal kullanıcı | %78 → %78 | 11,2 kat → 9,9 kat |
| oynak kullanıcı | %58 → %73 | 11,1 kat → 26,9 kat |
| düzenli kullanıcı | %90 → %87 | 11,4 kat → 5,2 kat |
| limit yarıya iniyor | %75 → %76 | 11,1 kat → 10,0 kat |

Hiçbir senaryoda kapsama kötüleşmedi. Düzenli kullanıcıda aralık 2 kattan fazla daraldı, oynak kullanıcıda kapsama hedefe yaklaştı. Cevap uzunluğu için önce %80 hedefi denendi; normal kullanıcıda kapsama %79'dan %76'ya düştüğü için %85'e çekildi (oturum aralığında başka belirsizlik kaynakları da var). Mevcut öğrenme simülasyonu (`npm run proof`) geçmeye devam ediyor (son blokta kapsama %79'dan %77'ye).

**Sınırlar:** kullanıcılar yapay; gerçek hesapta ölçülmedi. Pro'da mesajların yalnız ≈ %20'si oturum aralığı için karar verilebilir büyüklükte, o çarpan yavaş devreye giriyor. Limit değişikliğine uyum hâlâ yavaş (limit katsayısının 45 günlük yarı ömrü).

## 4. Yapılan: Tiko etkileşimleri (dal `tiko-etkilesim`)

Tiko'ya eklenen her davranış ya eklentinin asıl işine bağlı bir sinyale ya da kullanıcının hareketine dayanıyor; rastgele sürpriz sayısı (4) değişmedi.

| davranış | ne zaman | neden |
|---|---|---|
| **Dur!** (iki kol havada) | mesaj kalan limite sığmayacaksa, yazma durunca | asıl iş: iş yarıda kalmasın |
| **Kutlama** (zıplama, konfeti, baloncuk) | 5 saatlik limit yenilenince | "artık yazabilirsin" haberi |
| **Tıklama sırası** | her tıklamada sıradaki bilgi | tahmin → "kalan limitinle ≈ N kısa soru" → kullanım |
| **Sevilme** (kalpler) | imleç üstünde ileri geri gezdirilince | bağ kurma |
| **İmleci izleme** | imleç 180 px içindeyse göz bebekleri döner | canlılık |
| **Heyecan** | hızlı yazınca anten ve süzülme hızlanır | canlılık |

Kurallar korundu: Tiko metin okumuyor, imleci izlerken sayfadan ölçüm yapmıyor (test denetliyor), hareket azaltmada animasyon yok, sekme gizliyken hiçbir şey çalışmıyor. Yeni metinler 10 dilde.

## 5. Önerilen sonraki adımlar (öncelik sırasıyla)

1. **Gerçek hesapta doğrulama:** popup'taki "aralıkta" yüzdesi birkaç gün sonra ≈ %80'e yaklaşıyor mu? Çarpanları popup'ın sağlık ekranında göstermek, bu kontrolü kolaylaştırır.
2. **Limit değişikliğini algılama:** gözlenen ve beklenen kullanım arasındaki fark birkaç mesaj üst üste aynı yöne kayarsa (değişim noktası tespiti) limit katsayısının belirsizliğini artırmak. Anthropic limitleri değiştirdiğinde uyum, şu anki haftalar yerine günlerde olur.
3. **claude.ai önbellek ömrünü ölçmek:** aynı sohbete 5, 15, 30 ve 60 dakika aralarla yazıp kullanım farkına bakmak. API'de varsayılan 5 dakika; eklenti 60 dakika varsayıyor.
4. **Talimat penceresi:** uzun yapıştırılmış metinlerde iş türünü yalnız talimat kısmından okumak. Kör set 5'teki en büyük hata kaynağı bu; yeni bir kör setle ölçülmeli.
5. **Site ve mağaza:** Tiko'nun yeni davranışlarını (özellikle "dur!" ve kutlama) sitede ve mağaza görsellerinde göstermek.

## Kaynaklar

- Xie, H. ve ark. (2026). *Predicting LLM Output Length via Entropy-Guided Representations.* ICLR 2026. https://arxiv.org/abs/2602.11812
- Merzouk, M. A. ve ark. (2026). *How Much is Left? LLMs Linearly Encode Their Remaining Output Length.* NeurIPS 2026. https://arxiv.org/abs/2607.05316
- *CASTILLO: Characterizing Response Length Distributions of Large Language Models* (2025). https://arxiv.org/abs/2505.16881
- Gibbs, I. ve Candès, E. (2021). *Adaptive Conformal Inference Under Distribution Shift.* NeurIPS 2021.
- Vovk, V., Gammerman, A. ve Shafer, G. (2005). *Algorithmic Learning in a Random World.* Springer.
- Angelopoulos, A., Candès, E. ve Tibshirani, R. (2023). *Conformal PID Control for Time Series Prediction.* NeurIPS 2023.
- Anthropic. *Prompt caching* belgeleri. https://platform.claude.com/docs/en/build-with-claude/prompt-caching
