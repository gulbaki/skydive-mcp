# Mimari

[English](ARCHITECTURE.md) · **Türkçe**

MCP istemcisi → server.ts (resmî SDK, STDIO, Zod) → .build/skydive → macOS AX.

- main.swift çalışan Skydive sürecini ve benzersiz Launcher / Instructions
  alanını seçer. İngilizce menü etiketleri değişirse işlem durur.
- Policy.swift ve mevcut Composer soyutlaması ilk sample komutunu korur.
  Submission.swift aynı NativeComposer hazır olma kontrolünü kullanır.
  Deneysel kipte uygulama etkinleştirilir, AXRaise ve AXFocused denenir.
  Manuel taslak AXValue üzerinden yazılır. Otomatik kipte doğrulanmış alana PID hedefli Unicode tuş olayları gönderilir. Metin geri okunur. Stop etkinse en fazla 10 saniye beklenir. Odak, süreç, pencere ve metin eşleşirse
  Return down/up yalnızca Skydive PID'sine gönderilir. Genel tuş olayı yoktur.
- observe bağımsız tanı komutudur. Altı saniye boyunca AXObserver bildirim
  adlarını yazar. Bir görev izleyicisi değildir. CLI kilidi bu sürede tutulur.
- server.ts her çağrıda Swift sürecini başlatır. İstek stdin üzerinden,
  sonuç JSON olarak taşınır. STDIO sunucusu metni diske yazmaz.
  .build/task-active dizininin atomik oluşturulması istemciler arasında
  tek gönderim sağlar. Gönderim sonrası durum belirsiz kaldığından kilit
  süreç yeniden başlatıldığında da korunur. Yalnız yazma öncesi bilinen
  hatalarda otomatik kaldırılır. Kullanıcı kontrolü sonrası --release gerekir.

## Testler

npm test mevcut 81 kombinasyonu, ikinci yazma engelini, belirsiz yazma
sonucunu ve geçersiz CLI komutunu sınar. Tests/server.test.mjs gerçek SDK
istemcileriyle STDIO, sahte köprü, geçersiz girdiler, manuel mod ve eşzamanlı
çağrıları kapsar. Tests/smoke.mjs gerçek köprüyle salt okunur sağlık sorgusudur.
Canlı deneylerin sonuçları VALIDATION_TR.md dosyasındadır. Kapalı bir uygulamayı
seçin, tek istek gönderin ve uygulamanın gerçekten açıldığını gözlemleyin.
Sonuç belirsizse otomatik tekrarlamayın.
