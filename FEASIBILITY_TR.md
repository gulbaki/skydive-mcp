# Skydive fizibilitesi · 15 Aralık 2026

[English](FEASIBILITY.md) · **Türkçe**

macOS 27.2.1 (26B131), Apple Silicon arm64, Swift 5.10 (SDK 14.4), Node 26.5.0.
ChatGPT 26.1212.32238 ve ChatGPT Classic 1.2026.160 kurulu.
NSWorkspace, ChatGPT ile com.openai.sky.dive ve yardımcı sürecini gördü.
Skydive arayüzünde Session → Stop Skydive ve Stop Skydive and Hide Composer
gözlendi. Hesapta komut çalıştırabilmek ayrıca sınanmalı.

[OpenAI duyurusu](https://openai.com/index/meet-skydive/),
[kılavuz](https://learn.chatgpt.com/docs/features/skydive) ve
[yardım](https://help.openai.com/en/articles/20001745-using-skydive-on-your-mac)
kullanıcı arayüzünü tarif ediyor. Görev gönderen resmi API, CLI veya URL
rotası bulamadım. PATH içinde skydive yok. ChatGPT codex şemasını,
Classic chatgpt, openai ve com.openai.chat şemalarını kaydediyor.
Bunlar Skydive desteği kanıtı değil. ChatGPT NSAppleScriptEnabled=false.
AppleScript ve JXA ile System Events kullanmak ek otomasyon izni
gerektirebilir ve aynı erişilebilirlik ağacına bağımlıdır.

Tercih Swift AXUIElement. Süreç ve kontrol doğrulaması yapılabilir.
Arayüz değişirse durmalı. İlk AXIsProcessTrusted sonucu sandbox içinde ve
dışında false. Skydive'ın ekran kaydı ve aygıt denetimi ayrı izinlerdir.
Yazılı kullanım için mikrofon gerekmez. Varsayılan Control-Space değişebilir.
Command-D mod değiştirir. Küçültme iptal kanıtı değildir. Bir saniyede
iki Esc oturumu sonlandırır. Kullanım ChatGPT/Codex kotasını tüketebilir.

Karar koşullu. Gerçek Notlar testi ve güvenilir kontrol doğrulanana kadar
MCP araçları sunulmayacak. Sonuç kanıtı yoksa durum unknown.

## Deney sonucu

Sistem Ayarları'nda ChatGPT ve Skydive aygıt denetimi açık görüldü.
Sandbox dışındaki son Swift kontrolünde AXIsProcessTrusted ve
CGPreflightPostEventAccess true döndü. Skydive ekran kaydı anahtarı ayrıca
okunmadı. Bu hesapta gerçek görev çalıştı.

1. Launcher → Instructions boştu. AXValue ile Türkçe istek yazıldı ve
   birebir geri okundu. Notlar bu sırada çalışmıyordu.
2. PID hedefli Return sonrasında taslak kaldı. Kullanıcı Enter'a bastığını
   bildirdi. Ardından Notlar açıldı. Açık düzenleyicide alışveriş başlığı
   ve beş ayrı ürün satırı salt okunur doğrulandı. Test kodu Notlar'a
   yazmadı. Gönderim kullanıcı yardımı gerektirdi.
3. Ayrı, yalnızca metin yanıtı isteyen denemede PID hedefli Return taslağı
   göndermedi. AXConfirm -25206 döndürdü. Bu test taslağı aynı olduğu
   doğrulanarak temizlendi. AXFocused false iken görsel imleç vardı.
   Genel Return güvenli bir seçenek değil. Stop Skydive taslak aşamasında
   da etkinleşebildiğinden kabul veya tamamlanma sinyali sayılamaz.
4. Son CLI ile status → hide → open sırasında ready sırasıyla true, false,
   true oldu. Boşta stop no_enabled_stop verdi. Etkin iptal denenmedi.

Tam otomatik PoC geçmedi. Sonraki deney, Skydive'a özgü güvenilir bir
gönderme eylemi ve bağımsız kabul sinyali bulmalı. Her denemede tek bir
zararsız istek kullanılmalı. Yeni not oluşturmayı tekrar denemeyin.

## İkinci tur · 15 Aralık 2026

Bu bölüm ilk turdaki otomatik gönderim kararını günceller. Swift deney
aracında otomatik gönderim gözlendi. Kesintisiz çalışma garantisi yoktur.

| Deney | Gözlem ve sınır |
|---|---|
| Boş ve dolu AX ağacı | Skydive Launcher içinde AXTextArea, AXDescription Instructions, boş AXIdentifier, AXShowMenu ve AXPress. AXButton açıklamaları Stop Skydive ve Speak to Skydive, kimlikleri boş, eylemleri AXPress. Gönderme düğmesi bulunmadı. |
| AX eylemleri | Gönder düğmesine AXPress uygulanamadı. Metin alanında AXPress ve AXConfirm ayrı ayrı -25206 döndürdü. |
| First responder | 58 UTF-16 birimlik ilk metinde AXSelectedTextRange (58,0) iken AXFocused false, uygulama ve sistem odağı okunamadı. activate true, AXRaise ve AXFocused yazımı 0 dönse bile odak hemen değişmedi. Bazı denemelerde bekleyince AXFocused, AXFocusedUIElement ve pencere doğrulandı. Sistem çapındaki odak bazen nil kaldı. Cocoa firstResponder doğrudan okunmadı. |
| CGEvent | Süreç hedefli keyDown ve 65 ms sonra keyUp kullanıldı. Odaksız Return (36) ve sayısal Enter (76) taslağı değiştirmedi. Odaklı düz Return ve U+0003 içeren sayısal Enter ayrı denemelerde alanı temizledi. Bunlar tek başına yanıt kanıtı değil. U+000D içeren Return ile bağımsız uygulama açılışları görüldü. |
| AppleScript | İlk deneme etkin görev riski nedeniyle otomatik incelemede engellendi. Boşta kontrolleri eklendi. İlk izinli çalışmanın çıktısı kaydedilemedi. Sonraki System Events deneyi öndeki süreç eşleşince key code 36 için posted verdi. Sözlük taslağı yerinde kaldı. Gönderim doğrulanmadı. Ürün kodunda kullanılmıyor. |
| AXValue ve klavye | AXValue okuması doğruyken odak sonrasında normal boşluk girişi bir denemede taslağın tamamını tek boşluğa çevirdi. Başka bir denemede boşluk metne eklendi. Bu, okumanın uygulamanın giriş durumunu tek başına kanıtlamadığını gösterir. PID hedefli Unicode klavye girişiyle 68 birimlik test metni doğrulandı. Pano kullanılmadı. |
| Fare | İlk turdaki dolu panel görüntüsünde mikrofon vardı, gönderme simgesi görünmedi. İkinci turda AX vuruş testiyle doğrulanan metin alanına standart fare tıklaması imleci 2. konuma getirdi, AXFocused false kaldı. Gönderme için tıklanacak doğrulanmış bir hedef bulunmadı. |
| AXObserver | AXValueChanged, AXWindowCreated, AXFocusedUIElementChanged, AXUIElementDestroyed, AXAnnouncementRequested ve AXLayoutChanged kayıtları 0 döndü. İlk beşten duyuru dışındakiler ve düzen değişimi gözlendi. Bildirimler yazım ve pencere değişiminde de geliyor. |

### Görev kanıtı ve iptal

Swift deneyi yalnızca Skydive'a yazdı. Hedefleri başlatan başka bir komut
kullanılmadı. Başlangıçta üç süreç de kapalıydı. NSWorkspace gözlemleri
sırayla Calculator, Chess, Dictionary süreçlerinin açıldığını doğruladı.
İlk ikisi doğrudan açıldı. Üçüncüde odak kaybı, başarısız Return ve
AppleScript denemeleri sonrası test metni odaklı alana yeniden yazıldı.
Etkinlik sona erdikten sonra doğrulanmış taslağa PID hedefli Return
gönderildi ve Dictionary açıldı. Üç farklı sonuç doğrulandı ancak tek
geçişte üç başarı sağlanmadı. Bu denemeler son MCP ikilisiyle yapılmadı.

20 saniye bekleme isteğinde taslak temizlendi ve Stop etkinleşti.
Stop Skydive menüsüne AXPress sonrası Stop devre dışı kaldı, test metni
geri geldi. Yalnızca birebir eşleşen test metni AXSelectedText ile temizlendi.
İptal sonucu bağımsız olarak doğrulanamadı. Son sürümle Clock denemesinde
alan hazırlık sırasında değişti ve changed koruması yazmadan durdu.
Tanımlanamayan taslak korunuyor. Gerçek MCP sağlık çağrısı ready=false,
stopEnabled=false döndürdü.

| Durum | Karar |
|---|---|
| waiting_for_user | Yalnızca doğrulanan taslakta, Return gönderilmediyse. Skydive içindeki onay ekranlarını sınıflandırmaz. |
| running | Stop yazarken de etkin olabiliyor. Güvenilir değil. |
| completed, failed, cancelled | Güvenilir terminal sinyali gözlenmedi. Bağlantı uyarısı da tek başına hata kanıtı değil. |
| unknown | Gönderim denemesinden sonra ve bağımsız durum sorgularında. |

Kaynaklar: [Apple CGEvent](https://developer.apple.com/documentation/coregraphics/cgevent),
[Apple UI scripting](https://developer.apple.com/library/archive/documentation/LanguagesUtilities/Conceptual/MacAutomationScriptingGuide/AutomatetheUserInterface.html).

## Üçüncü tur · MCP üzerinden ölçüm

[Alpha doğrulama raporu](VALIDATION_TR.md) önceki doğrudan Swift deneylerinden
sonraki değişiklikleri, gerçek MCP görevlerini ve kalan kısıtları içerir.
