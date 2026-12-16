# v0.1.0-alpha · Gerçek Mac doğrulaması

[English](VALIDATION.md) · **Türkçe**

15 Aralık 2026, macOS 27.2.1 arm64, ChatGPT 26.1212.32238.
Codex global kaydı skydive, STDIO, SKYDIVE_AUTO=0. Bu sohbette araçlar
dinamik yüklenmedi. Resmî SDK Client ile aynı dist/server.js üzerinden
health_check, submit_task ve get_status çağrıldı. Test istemcisinde
SKYDIVE_AUTO=1 kullanıldı. Hiçbir istek doğrudan Swift CLI ile gönderilmedi.

## Yöntem

Tests/live.mjs yalnızca listelenen sistem uygulamalarını öne getirmeyi ister.
Tests/foreground.js, NSWorkspace aracılığıyla hedefin tam sistem yolunu ve
ön planda olup olmadığını sorgular. Başka uygulamaların adlarını veya pencere
içeriklerini kaydetmez. Yeni süreç veya zaten açık uygulamanın öne geçmesi
bağımsız sonuç sinyalidir. Zamanlar submit_task başlangıcından itibaren
saniyedir. Stop sütunu, gönderim çağrısı döndükten sonra Stop'un ilk etkin
gözlemi ile panelin ilk hazır gözlemi arasını gösterir. Bu aralık hizmetin
gerçek çalışma veya faturalandırma süresi değildir. Oturum kimliği yoktur.

## Geliştirme sırasında gözlenen sonuçlar

| Hedef | İlk sonuç | İlk ön plan | Stop aralığı | Üç hazır gözlemi |
|---|---:|---:|---:|---:|
| Clock | 14,01 | 15,03 | 4,49–20,78 | 22,48 |
| Font Book | 15,87 | 17,69 | 7,90–19,65 | 21,39 |
| Grapher | 15,39 | 16,36 | 9,54–19,90 | 21,63 |
| ColorSync Utility | 16,80 | 17,67 | 10,10–20,82 | 22,53 |
| Digital Color Meter | 15,40 | 16,32 | 9,48–20,97 | 22,75 |
| Audio MIDI Setup | 15,81 | 15,81 | 10,01–20,79 | 22,53 |
| Activity Monitor | 17,03 | 17,91 | 10,52–21,12 | 22,86 |
| Calculator | 17,35 | 17,35 | 9,34–hazır görülmedi | >45 |
| Chess | 7,72 | 7,72 | 3,38–8,63 | 10,54 |
| Dictionary | 15,01 | 15,01 | 8,57–hazır görülmedi | >45 |

Bu tabloda her hedef için ilk doğrulanmış sonuç yer alır. Birden fazla
derleme kullanıldı. Kesintisiz on başarı anlamına gelmez.

- Font Book ilk denemede 3,70 saniyede delivery_uncertain verdi. Alanın
  değişmediği ve hedefin kapalı olduğu görüldü. Klavye girişine geçince
  1,74 saniyede waiting_for_user görüldü. Stop'un geçici etkinliğini beklemek
  ve yazılan metni kontrol etmek sonrasında sonuç alındı.
- Calculator ve Dictionary öne geldi. Stop pasif olmasına karşın
  panelin hazır ölçütleri 45 saniye içinde sağlanmadı. Nedeni kesinleşmedi.
  Kilit, panel hazır olana kadar tutuldu.
- Chess ilk denemede 1,36 saniyede focus_unconfirmed döndürdü.
  Sabit uyku yerine odak koşulunu beklemek bu denemeyi düzeltti.
  Sonraki Clock tekrarında 2,81 saniyede aynı koruma devreye girdi.
- Kontrolsüz tekrar uygulanmadı. Tam eşleşen test taslakları yalnızca
  Stop pasifken temizlendi. Kullanıcıya ait içerik temizlenmedi.

## İptal deneyi

MCP üzerinden 25 saniye bekleyip Tips'i öne getirmesi istendi. Hedef
başlangıçta kapalıydı. 3,21 saniyede draft_cleared görüldü. Panel boş,
rezervasyon mevcut ve Stop etkinken 3,52 saniyede görünür Stop Skydive
düğmesine AXPress uygulandı. Sonuç kodu 0 idi. 6,33–36,58 saniye arasındaki
12 sorguda Stop pasifti ve Tips kapalı kaldı. Geri gelen test taslağı
birebir doğrulanarak temizlendi. Gözlem iptalle uyumludur. Görevin gerçekten
beklemeye başladığını veya terminal durumunu kanıtlamaz. MCP iptal aracı yoktur.

## Son sürümde kesintisiz seri

Kullanıcı süreyi kısaltmak istediğinde seri dört doğrulanmış sonuçla
durduruldu. Ön plana gelme ve ilk hazır olma süreleri saniye cinsindendir.

| Hedef | Ön plan | İlk hazır |
|---|---:|---:|
| Clock | 14,56 | 15,82 |
| Font Book | 16,57 | 18,48 |
| Grapher | 14,00 | 15,85 |
| ColorSync Utility | 16,12 | 77,88 |

Son kontrolde ready=true, reserved=false ve automatic=false.
On farklı hedef, geliştirme boyunca doğrulandı. Kesintisiz 10/10 kanıtlanmadı.
Yerel deneme için uygun. Gözetimsiz kullanım için önerilmez.
Üretim npm denetimi bilinen açık bildirmedi. Kaynak taramasında kişisel yol,
e-posta veya yaygın anahtar kalıbı eşleşmedi.

## MCP üzerinden Skydive başlatma · 16 Aralık 2026

Salt okunur sağlık kontrolü Skydive'ın kapalı olduğunu doğruladı. İlk oturum
denemesi yazı alanı belirmeden zaman aşımına uğradı. Sınırlı bekleme ve tek
panel yenilemesi eklenince `skydive_start_session` hazır döndü. Kapanışın hemen
ardından yapılan bir denemede yazmadan önce `launch_failed` alındı. Ayrı bir
testte Skydive ve Saat kapalıyken otomatik `skydive_submit_task` çağrısı
19,62 saniyede taslağın temizlendiğini bildirdi. NSWorkspace, Saat'in 30,01
saniyede açıldığını ve 31,00 saniyede öne geldiğini doğruladı. Panel 33,96
saniyede hazırdı. Test Claude yerine SDK istemcisiyle yapıldı.
