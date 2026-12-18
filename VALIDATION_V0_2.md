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

## Önceki Linux ve CI sonuçları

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
değildir; gerçek Mac gözlemleri aşağıda ayrı kaydedildi.

CI veya yerel testin eklenmiş olması geçtiği anlamına gelmez. Daha sonra
çalıştırılacak CI'ın commit kimliğini ve sonucunu kontrol edin. CI, ChatGPT/Skydive
kurulumu veya AX izni olmayan bir ortamda kodu derler ve kontrollü testleri
çalıştırır; gerçek Enter, odak geçişi veya görev tamamlanmasını doğrulamaz.

### Bu turdaki GitHub Actions sonuçları

Kod commit'i `babda8d` için [PR denetimi](https://github.com/gulbaki/skydive-mcp/actions/runs/50321500694)
ve [dal denetimi](https://github.com/gulbaki/skydive-mcp/actions/runs/50321487801)
ayrı ayrı 4/4 PASS. Her çalıştırmada Linux Node 22 ve 24 ile macOS 15
Apple Silicon ve Intel işleri başarılıydı. Bu işler canlı paneli kullanmadı.

## Gerçek Mac kabulü · 18 Aralık 2026

Başlangıç commit'i `52a6cae5cea37603218c295e6bcf9581ba6cd09d`.
macOS 27.2.1 (26B131), Apple Silicon arm64, Node.js 26.5.0, Swift 6.4.4,
Skydive 26.1214.1002552. Testler PR dalının ayrı Git çalışma ağacında
yapıldı. Canlı çağrılar varsayılan ortak kullanıcı dizinini kullandı.
İstemciler resmî SDK ile STDIO üzerinden bağlandı.

| Senaryo | Sonuç | Kanıt ve sınır |
|---|---|---|
| İzin yok | PASS | AX izni olmayan korumalı süreçte native `status` önce `bridge_lock_unavailable` verdi. İzin denetimi kilitten önceye alınınca `accessibility_required`, `mutationPossible=false` döndü. Sistem ayarları değiştirilmedi. |
| Kapalıyken sağlık | PASS | `npm run smoke` ve MCP sağlık çağrısı `skydive_unavailable` döndürdü. Süreç açılmadı. Bu durumda smoke sıfırdan farklı kodla çıkar. |
| Panel açılışı | PASS | İlk çağrılarda AX menüsü ve alt öğe okumaları zaman aşımına uğradı. Açılışı ve olay döngüsünü bekleyen sürümde kapalıdan `start_session` ve sonraki sorgu boş, hazır, Stop pasif ve kayıtsız döndü. Gizli giriş alanı da ayrı kontrolde toparlandı. |
| Eski kayıt | PASS | Kullanıcı önceki işin sona erdiğini doğruladı. Claude'un v0.1 kurulumundaki eski kaydı v0.2 yerel `--release-legacy` komutu boş panel kontrolüyle bıraktı. |
| Manuel taslak | PASS | “Saat uygulamasını öne getir. Başka işlem yapma. 🕒” metni bağımsız AX karşılaştırmasında birebir eşleşti. İstemciler yeniden başlatıldığında taslak hâlâ alandaydı. Saat kapalı kaldı. |
| İki kurulum ve yeniden başlatma | PASS | Aynı anda iki manuel istekten yalnız biri yazıldı. Diğeri `operation_busy` aldı. Her iki süreç kapatılınca yeni istemci aynı kimliği ve `waiting_for_user` aşamasını okudu. Canlı test iki SDK istemcisiyle yapıldı. |
| Yanlış kimlik | PASS | Yanlış UUID ile Stop `task_id_mismatch` döndürdü. Kayıt korundu. Doğru kimlik ve boş panelle yerel bırakma başarılı oldu. |
| Otomatik Enter | PASS | İlk çağrı `npm run test:live -- --confirm 0`. Saat ve Font Defteri başlangıçta kapalıydı. Saat, teslim girişiminden sonra bağımsız NSWorkspace gözleminde öne geldi. |
| Odak kaybı | PASS | Üç kesinti denemesinde `typing_interrupted` ve `delivery_unknown` görüldü. İlk iki gözlemci odak kanıtı üretemedi. Son denemede 20 UTF-16 birimi sonrası teste özel pencere ön planda, klavye odağında ve düzenleme modundaydı. Kutusu üç saniye boyunca boş kaldı. Yalnız test öneki doğrulanarak temizlendi ve kendi kaydı bırakıldı. |
| Stop | PASS | Aşağıdaki kontrollü oturumda Stop etkisi gözlendi. Servis sonucu bilinmiyor. |
| On ardışık hedef sonucu | PASS | Araya başka görev girmeden on ayrı teslim, on bağımsız ön plan doğrulaması. İkinci gözlem ayrı tamamlandı. |
| Tek çalıştırmada kesintisiz on ölçüm | FAIL | İkinci görevde gözlemci durdu. Düzeltmeden sonra tek çalıştırmada sekiz görev ölçüldü. |
| Codex ve Claude Code arayüzlerinin birlikte denenmesi | SKIPPED | Gerçek köprüler iki ayrı dizinden SDK istemcileriyle sınandı. Kurulu kullanıcı istemcilerinin ayarları değiştirilmedi. |
| Kesin servis iptal durumu | BLOCKED | Skydive AX arayüzünde servis görev kimliği ve kesin iptal sonucu yok. |
| İmzalı dağıtım, notarization, yeni Mac | SKIPPED | Kapsam yerel kaynak doğrulamasıyla sınırlı. |

### Canlı görev ölçümleri

Saat ve Font Defteri sırayla hedeflendi. Birimler saniye. Başlangıç
`submit_task` çağrısıdır. İlk sütun çağrının dönüşü, ikinci sütun hedefin
ön planda gözlendiği an, üçüncü sütun panelin ilk hazır gözlemi, son sütun
üçüncü boşta kontrolüdür. Son sütun yerel bırakma komutunu içermez.
İlk ölçümde ön plan zamanı aynı döngüdeki durum sorgusunun dönüşünü de
içerir. Sonraki ölçümlerde hedef ve panel ayrı zamanlandı.

| # | Hedef | Çağrı | Ön plan | Hazır | 3. kontrol |
|---|---|---:|---:|---:|---:|
| 1 | Saat | 9,57 | 20,63 | 28,19 | 30,33 |
| 2 | Font Defteri | 8,76 | ≈38 | ≈38 | ayrı kontrol |
| 3 | Saat | 8,58 | 10,46 | 72,93 | 74,73 |
| 4 | Font Defteri | 3,09 | 15,19 | 16,29 | 18,05 |
| 5 | Saat | 7,81 | 11,66 | 72,83 | 74,63 |
| 6 | Font Defteri | 3,17 | 9,87 | 10,93 | 12,67 |
| 7 | Saat | 7,91 | 10,67 | 72,07 | 73,87 |
| 8 | Font Defteri | 3,13 | 10,25 | 71,35 | 73,15 |
| 9 | Saat | 3,26 | 9,65 | 21,61 | 23,41 |
| 10 | Font Defteri | 7,86 | 10,69 | 11,74 | 13,55 |

İkinci istekte 3 saniyelik `osascript` gözlem süresi doldu. Görev yeniden
gönderilmedi. Yaklaşık 38. saniyede başlayan bağımsız sorgu hedefi önde,
paneli hazır buldu. Ardından üç boşta kontrolü ve kimlikli bırakma yapıldı.
Kesin süre yakalanamadığı için bu örnek dağılıma alınmadı. Diğer dokuz
örnekte en yakın sıra yöntemiyle ön plan p50 **10,67 s**, p95 **20,63 s**.
Üç boşta kontrolüne kadar p50 **30,33 s**, p95 **74,73 s**.
Bunlar istemci gözlemleridir. Servis çalışma süresi veya faturalama ölçülmedi.

### Kontrollü durdurma

İki uygulama da arka plandayken 25 saniye sonra Saat'i öne getirme isteği
gönderildi. Alan boşaldı. Aynı Skydive süreç oturumu, yerel kimlik,
`submitted_unknown`, etkin Stop ve hedefin hâlâ arkada olduğu kontrol edildi.
8,45 saniye sonra `confirm_current_session=true` ile Stop çağrıldı.
10,11 saniyede `stop_disabled` ve `stop_requested` gözlendi. 10,34–45,25
saniye arasındaki 24 kontrolde Saat öne gelmedi. Kayıt korundu ve son
kontrolden sonra doğru kimlikle bırakıldı. Başarı veya iptal tahmin edilmedi.

### Yerel düzeltmeler ve regresyonlar

- AX iznini durum kilidinden önce denetledik. Soğuk açılışta menü ve alt
  öğelerin geçici `cannotComplete` hatasını yeniden ürettik. Artık yalnızca
  okuma tekrarlanıyor. Başlatma süresi sınırlı. Geçersiz öğe, imza, izin
  ve odak hataları gönderime izin vermiyor. AX eylemleri tekrarlanmıyor.
- İki istemci yarıştığında yazılmakta olan kayıt yanlışlıkla bozuk
  görünebiliyordu. İşlem sürerken bozukluk teşhisi erteleniyor, rezervasyon
  blokajı korunuyor. İki gerçek kurulumla tekrar denemede ikinci süreç
  `operation_busy` aldı ve yanlış uyarı görülmedi.
- Canlı gözlemci yalnızca ön planı sayıyor, görev kimliğini izliyor ve
  gözlem zaman aşımını başarı saymadan kararlı kontrol sayacını sıfırlıyor.
- İlk `npm test` çalıştırmasında 250 ms dolmadan Node yardımcısı PID
  yazamadı. İkinci çalıştırmada test CLI süresi köprüden önce doldu.
  SIGTERM işleyicisini önce kuran küçük bir test yardımcısı ve köprü
  süresini kapsayan CLI test sınırı kullanıldı. SIGTERM ve süreç çıkışı
  ayrıca doğrulanıyor. Üretim zaman aşımı ve mutasyon kontrolleri korunuyor.
- `npm ci --ignore-scripts` başarılı. Son `npm test` çalıştırmasında
  politika ve Unicode kontrolleri, 3/3 native ve 18/18 Node testi geçti.
  Son `npm run smoke` çıktısında `ready=true`, `reserved=false`,
  `operation_busy=false`, `stopEnabled=false` ve `automatic=false` görüldü.

Gözetimli deneme için uygun. Gözetimsiz günlük kullanım önerilmez.
Aynı sürümde kesintisiz on ölçüm ve gerçek istemcilerle doğrulama açık.
Son commit'in CI sonuçları [PR #1 kontrollerinde](https://github.com/gulbaki/skydive-mcp/pull/1/checks) izlenir.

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

## npm paketi · 18 Aralık 2026

- Temiz kurulumda `npm test` başarılı. 81 durum birleşimi, yazma
  belirsizliği, 3 native ve 18 MCP testi geçti.
- `npm run pack:mac` yalnızca dağıtım dosyalarını içeren sekiz dosyalık
  arşiv oluşturdu. Arşivden çıkarılan Swift köprüsünün arm64 ve x86_64
  dilimleri, ad hoc imzası ve çalıştırma izinleri doğrulandı.
- Yerel arşiv doğrudan komut yolu olarak çalıştırılamadı. Temiz önbellekle
  `npx -y --package=<arşiv.tgz> skydive-mcp` üzerinden resmî SDK bağlandı.
  Sürüm 0.2.0-alpha.1, beş araç, automatic=false, reserved=false,
  ready=false, stopEnabled=false. Panel hazır olmadığı için yeni görev
  gönderilmedi. Yukarıdaki kesintisiz seri ve istemci sınırlamaları sürüyor.
- `npm publish <arşiv.tgz> --access public --tag latest --dry-run` başarılı.
  Bu prova kayıt defterinden kurulum veya gerçek yayın kanıtı değildir.
