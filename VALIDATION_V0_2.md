# v0.2.0-alpha.1 — Canlı kullanım hazırlığı

İnceleme tarihi: 18 Aralık 2026. Başlangıç sürümü:
`dc5a6314b72fcf27076113e4c3466801bda02aad`.

Bu belge mevcut adayın kapsamını ve kalan doğrulamayı kaydeder. v0.1'in gerçek
Mac sonuçları [VALIDATION_TR.md](VALIDATION_TR.md) içindedir; o sonuçlar yeni
kodun canlı test sonucu olarak kullanılamaz. Bu sürüm gözetimli kullanım
adayıdır. Otomatik gönderim deneysel kalır.

## Düzeltilen sorunlar

| Önceki durum | Yeni davranış |
|---|---|
| Görev kilidi kurulumun `.build` dizinindeydi. | Aynı kullanıcıya ait kurulumlar ortak özel durum dizinini kullanır; yeniden derleme görev kaydını kaybettirmez. |
| Native kilit, değiştirilebilir çalıştırılabilir dosyanın inode'una bağlıydı. | Ayrı `bridge.lock` dosyası üzerinde flock kullanılır. |
| Mevcut görev kaydının kimliği ve aşaması yoktu. | Rastgele `task_id`, oluşturma zamanı ve gözlenen aşama tutulur; istek metni tutulmaz. |
| Açma ve yerel bırakma, gönderimle yarışabiliyordu. | Ortak işlem kapısı açma/gönderme/Stop/bırakmayı karşılıklı dışlar. |
| Native çıktının boyutu ve başarısız çıkış kodu yeterince denetlenmiyordu. | Boyut, JSON şeması, çıkış kodu, sinyal ve süre kontrol edilir. |
| Bağlantı kesilmesi açık köprü sürecini bırakabiliyordu. | MCP iptali ve STDIO kapanışı köprü temizliğine bağlanır; belirsiz görev kaydı tutulur. |
| İmza yalnızca yeni açılışta doğrulanıyordu. | Zaten çalışan hedef de doğrulanır; değişikliklerden önce süreç kimliği yeniden kontrol edilir. |
| AX alt öğe çağrıları kök nesnenin zaman aşımını paylaşmıyordu. | Süreç genelinde AX zaman aşımı, düğüm/derinlik sınırları ve tip kontrolleri uygulanır. |
| Uzun Unicode birleşik karakterleri yazma parçalamasını durdurabiliyordu. | Unicode skaler sınırları kullanılır; Türkçe/emoji/uzun birleşik karakter testleri eklenir. |
| MCP üzerinden Stop yoktu. | Yerel görev kimliği ve mevcut oturum onayıyla Stop istenebilir; sonuç kesin iptal olarak etiketlenmez. |

## Doğrulama durumu

Çalışma ortamı Linux, Node.js 24.24.0. Son `npm run test:server` çalıştırmasında
17 testin 17'si geçti (17,04 saniye). Gerçek Mac veya Skydive oturumuna bu
ortamdan erişilmedi. `npm ci --ignore-scripts` tamamlandı. 18 Aralık denetiminde
`npm audit --omit=dev` üretim bağımlılıklarında 0 bilinen açık bildirdi; bu,
uygulamanın güvenlik garantisi değildir.

- MCP testleri: `npm run test:server`; gerçek SDK istemcileri ve sahte native köprü.
- Swift ve native kilit/girdi testleri: macOS üzerinde `npm test`.
- CI: Linux'ta Node 22/24; macOS arm64 ve Intel derlemeleri.
- Gerçek panel sağlık kontrolü: `npm run smoke` — kullanıcının Mac'inde.
- Gerçek tek görev deneyi: `npm run test:live -- --confirm 0` — kullanıcının Mac'inde.

GitHub'a gönderilen `b57191ff09a195eb06311440ed2403f6a30fc427` commit'inin
[CI çalıştırması](https://github.com/gulbaki/skydive-mcp/actions/runs/50314046194)
4/4 başarılı iş ile tamamlandı. Linux'ta Node 22 ve 24 ayrı ayrı 17/17 MCP
testini geçti. macOS'ta `arm64-apple-macosx14.0` ve `x86_64-apple-macosx14.0`
hedefleri derlendi; her iki işte 81 durum birleşimi ve yazma belirsizliği
kontrolü, 3/3 native kilit/girdi testi ve 17/17 MCP testi geçti. Atlanan native
veya MCP testi yoktu. Bunlar gerçek Skydive paneliyle yapılan kabul testi
değildir; aşağıdaki kullanıcı Mac'i adımları halen bekler.

CI veya yerel testin eklenmiş olması geçtiği anlamına gelmez. Daha sonra
çalıştırılacak CI'ın commit kimliğini ve sonucunu kontrol edin. CI, ChatGPT/Skydive
kurulumu veya AX izni olmayan bir ortamda kodu derler ve kontrollü testleri
çalıştırır; gerçek Enter, odak geçişi veya görev tamamlanmasını doğrulamaz.

## Kullanıcının Mac'inde kalan kabul adımları

1. **Kurulum ve izin:** temiz kurulumda `npm test`; izin eksikken sağlık
   kontrolünün açıklayıcı hata döndürmesi; izin sonrası gerçek panel sorgusu.
2. **Açılış:** Skydive kapalıyken sağlık kontrolü uygulamayı açmamalı;
   `skydive_start_session` yalnızca paneli açmalı. Mevcut taslak ve sesli
   oturuma müdahale etmeden durmalı.
3. **Manuel taslak:** Türkçe karakterli ve emoji içeren tek satır, panelde
   aynı metinle görünmeli. Kullanıcı Enter'a basmadan gönderilmemeli.
4. **Otomatik tek görev:** açıkça etkinleştirilen otomatik modda yalnız Saat'i
   öne getirme; hedef uygulamanın açıldığı bağımsız doğrulanmalı. Belirsiz
   sonuçta yeniden gönderim yapılmamalı.
5. **Odak değişmesi:** yazı sırasında başka uygulamaya geçildiğinde başka
   uygulamada metin oluşmamalı. Kısmi taslak veya belirsizlik kaydı korunmalı.
6. **İki istemci:** Codex ve Claude Code aynı durum dizinini kullanırken
   ikinci gönderim engellenmeli. İkinci kurulumdan aynı kontrol yapılmalı.
7. **Stop:** kontrol edilen gecikmeli görevde mevcut oturum doğrulanıp
   `skydive_stop_task` çağrılmalı. Stop'un pasifleşmesi ve hedef davranışın
   gerçekleşmemesi ayrıca gözlenmeli; bu gözlemler servis iptal kanıtı sayılmaz.
8. **Yeniden başlatma:** görev varken MCP kapanınca kayıt korunmalı. Aynı
   kimlikle kontrollü bırakma ve eski v0.1 kaydının geçişi doğrulanmalı.
9. **Tekrar edilebilirlik:** önceki rapordaki on ardışık doğrulanmış görev
   hedefi yeni sürümle tamamlanmalı; p50/p95 süre ve hata türleri kaydedilmeli.
10. **Dağıtım hedefi:** genel indirme yayını istenirse Developer ID ile imza,
    notarization ve yeni Mac'te kurulum ayrıca doğrulanmalı. Kaynaktan yerel
    kullanım testi, indirilebilir imzalı dağıtımın testi değildir.

## Sonuçların anlamı

| Alan / gözlem | Anlamı |
|---|---|
| `task_id` | Köprünün yerel kayıt kimliği; Skydive servis görev kimliği değildir. |
| `waiting_for_user` | Doğrulanmış taslak kullanıcı gönderimini bekliyor. |
| `submitted_unknown` / `draft_cleared` | Alanın temizlendiği gözlendi; görevin başarıyla bittiği bilinmiyor. |
| `delivery_unknown` | Gönderim veya köprü sonucu belirsiz; otomatik tekrar yok. |
| `stop_requested` / `stop_disabled` | Stop sonrasında pasif kontrol gözlendi; kesin iptal sonucu değil. |
| `ready=true` | Panelin hazır olma koşulları gözlendi; önceki görevin iş sonucunu kanıtlamaz. |
| `reserved=true` | Yeni görev gönderimini engelleyen kalıcı kayıt var. |

UI adaptörü kesin servis görev sonucunu, idempotency anahtarını veya gerçek
görev geçmişini okuyamaz. Bu nedenle başarılı/başarısız/iptal edildi gibi
terminal durumlar tahmin edilmez. Güncel Skydive sürümüyle gerçek Mac
doğrulaması tamamlanana kadar otomatik modu kararlı genel sürüm olarak
tanıtmamak gerekir.

## Teknik dayanaklar

- [MCP tools: girdi doğrulama, çıktı şeması ve hata bildirimi](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)
- [MCP legacy cancellation](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/cancellation)
- [Apple AX timeout kapsamı](https://developer.apple.com/documentation/applicationservices/1459345-axuielementsetmessagingtimeout)
- [Apple AXPerformAction: zaman aşımı sonrası belirsizlik](https://developer.apple.com/documentation/applicationservices/1462091-axuielementperformaction)

MCP SDK kilitli sürümü kullanılır; protokolün yeni bir sürümü yalnız sürüm
metni değiştirilerek desteklenmiş sayılmaz.
