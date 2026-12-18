# Mimari

[English](ARCHITECTURE.md) · **Türkçe**

MCP istemcisi → server.ts (resmi SDK, STDIO, Zod) → bridge.ts → .build/skydive → macOS AX.
state.ts görev kaydını ve işlemler arasındaki kilidi yönetir.

- İstek, uygulama açılmadan veya panel değiştirilmeden önce doğrulanır.
  Startup.swift hem yeni açılan hem zaten çalışan Skydive'ın imzasını denetler.
  main.swift benzersiz Launcher / Instructions alanını seçer. İngilizce menü
  etiketleri değişirse veya sınırlandırılmış AX taraması tek eşleşme olduğunu
  doğrulayamazsa işlem durur. AX zaman aşımı alt kontrolleri de kapsar.
  Hedef süreç kimliği değişikliklerden önce yeniden denetlenir.
- Policy.swift ve mevcut Composer soyutlaması ilk sample komutunu korur.
  Submission.swift aynı NativeComposer hazır olma kontrolünü kullanır.
  Deneysel kipte uygulama etkinleştirilir, AXRaise ve AXFocused denenir.
  Manuel taslak AXValue üzerinden yazılır. Otomatik kipte doğrulanmış alana PID hedefli Unicode tuş olayları gönderilir. Metin geri okunur. Stop etkinse en fazla 10 saniye beklenir. Odak, süreç, pencere ve metin eşleşirse
  Return down/up yalnızca Skydive PID'sine gönderilir. Genel tuş olayı yoktur.
- observe bağımsız tanı komutudur. Altı saniye boyunca AXObserver bildirim
  adlarını yazar. Bir görev izleyicisi değildir. CLI kilidi bu sürede tutulur.
- bridge.ts her çağrıda Swift sürecini başlatır. İstek stdin üzerinden,
  sonuç JSON olarak taşınır. Çıktı boyutu ve süre sınırlıdır; takılan süreç
  sonlandırılır. STDIO sunucusu metni diske yazmaz. MCP iptali veya bağlantı
  kapanışı köprüyü sonlandırır; bu, Skydive görevinin durduğu anlamına gelmez.

## Kalıcı görev kaydı ve kilitler

Varsayılan durum dizini `~/Library/Application Support/skydive-mcp` olur.
Aynı kullanıcının farklı kurulumları bunu paylaşır. Yalıtılmış testler için
`SKYDIVE_STATE_DIR` kullanılabilir. LocalState.swift, `bridge.lock` dosyasını
flock ile kilitler; derleme sırasında ikilinin değişmesi kilidi kaldırmaz.

`operation-active` kapısı açma, gönderme, Stop ve yerel kilit bırakmayı
karşılıklı dışlar; meşgul durumda çağrı hata döndürür.
`task-active/task.json` ayrı ve kalıcıdır. Yalnız rastgele yerel kimlik,
oluşturma zamanı ve gözlenen köprü aşaması tutulur. İstek metni tutulmaz.
Bu aşamalar Skydive servis görev sonucu değildir.

Köprünün hiç başlatılamadığı veya hiçbir arayüz değişikliği yapmadan durduğu kanıtlanırsa yeni
kayıt bırakılabilir. İptal, bozuk yanıt ve belirsiz teslimde kayıt korunur.
Zamana göre otomatik silme veya yeniden gönderim yoktur. `--release <task_id>`
aynı kimliği ve işlem kilidi altında boşta/boş paneli doğrular. Eski/bozuk
kayıt kurtarma yerel ve açık bir işlemdir. Çökme sonrası işlem kilidi kurtarma
sahip sürecin kapalı ve panelin boşta olmasını gerektirir; görev kaydı kalır.

`skydive_stop_task`, onaylanan mevcut oturumda Stop ister. Görev kaydını
bırakmaz ve iptalin tamamlandığını iddia etmez. Komutlar README_TR.md içindedir.

## Testler

npm test macOS üzerinde Swift derlemesini, politika/Unicode/girdi kontrollerini
ve MCP testlerini çalıştırır. npm run test:server, gerçek SDK istemcileri ve
sahte köprüyle farklı kurulumların kilit paylaşımını, iptali ve süreç hatalarını
sınar. Tests/smoke.mjs gerçek köprüyle salt okunur sağlık sorgusudur.
Önceki canlı deneyler VALIDATION_TR.md, yeni adayın durumu VALIDATION_V0_2.md
dosyasındadır. Kapalı bir uygulamayı
seçin, tek istek gönderin ve uygulamanın gerçekten açıldığını gözlemleyin.
Sonuç belirsizse otomatik tekrarlamayın.
