# Skydive Local MCP · v0.2.0-alpha.1

[English](README.md) · **Türkçe**

Yerel STDIO sunucusu, macOS'taki Skydive paneline tek bir istek yazar.
**Varsayılan modda metni kullanıcı inceler ve Enter'a basar.**
Deneysel otomatik mod yalnızca güvenilir bir istemci için açıkça etkinleştirilmelidir.
Bu proje bağımsızdır ve Skydive'ın İngilizce arayüzüne bağlıdır.

Bu sürüm gözetimli kullanım için sağlamlaştırma adayıdır. Derleme ve sahte
köprü testleri, kurulu Skydive sürümünüzde otomatik Enter'ın çalıştığını
kanıtlamaz. Önceki canlı test sonuçları v0.1.0-alpha sürümüne aittir.

[Gerçek testler](VALIDATION_TR.md) · [Fizibilite](FEASIBILITY_TR.md) · [Mimari](ARCHITECTURE_TR.md) · [Güvenlik](SECURITY_TR.md)

## Tek komutla kurulum

İngilizce Skydive, aşağıdaki izinler, Node.js 22+ ve npm gerekir.
[npm’deki skydive-mcp paketini](https://www.npmjs.com/package/skydive-mcp)
kullanmak için istemcinize uygun tek komutu çalıştırın.

**Claude Code**
```sh
claude mcp add --scope user skydive -- npx -y skydive-mcp@latest
```

**Codex**
```sh
codex mcp add skydive -- npx -y skydive-mcp@latest
```

İstemciyi yeniden başlatıp `skydive_health_check` çağırmasını isteyin.
Claude Desktop ayarları ayrıdır. Mevcut kaydı değiştirmeden önce etkin işi
bitirin ve varsa görev kaydını eski kurulumda güvenle bırakın. v0.1 ile
v0.2’yi birlikte çalıştırmayın. Güncelleme için istemciyi yeniden başlatın.
Sürümü sabitlemek için `@latest` yerine `@0.2.0-alpha.1` kullanın.
Evrensel Swift köprüsü (macOS 14+, arm64 ve x86_64) ad hoc imzalıdır.
Apple noter onayı yoktur. macOS engellerse kaynaktan derleyin.
Skydive’ın da Mac’inizi desteklemesi gerekir.

## Kaynak koddan kurulum

Skydive'ın desteklediği bir Mac, Xcode Command Line Tools, Node.js 22 veya
yenisi ve npm gerekir. Derleme mevcut Mac'in işlemci mimarisini kullanır.
Intel için derleme yapılabilmesi Skydive'ın o cihazı desteklediği anlamına
gelmez. Önceki canlı ortam [test raporunda](VALIDATION_TR.md) kayıtlıdır.
[Skydive kurulumunu](https://help.openai.com/en/articles/20001745-using-skydive-on-your-mac)
tamamlayın. ChatGPT içinden Skydive'ı açın. Sistem Ayarları → Gizlilik
ve Güvenlik bölümünde Skydive'ın ekran kaydı ve aygıt denetimi izinlerini,
köprüyü başlatan güvenilir uygulamanın Erişilebilirlik veya Aygıt Denetimi
ve Veri Erişimi iznini kontrol edin. Metin girişi için mikrofon gerekmez.

Proje kökünde çalıştırın.

```sh
npm ci --ignore-scripts
npm test
node Tests/smoke.mjs
```

Son komut gerçek MCP bağlantısı üzerinden yalnızca paneli sorgular. Boş
ve hazır panelde ready=true, reserved=false beklenir. accessibility_required
alırsanız komutu çalıştıran uygulamanın iznini kontrol edin. skydive_unavailable
durumunda ilk kurulumdan sonra `skydive_start_session` çağırın. Sağlık
kontrolü uygulamayı açmaz. Oturum başlatma ve görev gönderme gerektiğinde
Skydive'ı açar veya gizli paneli gösterir. Oturum başlatma görev göndermez.

**Açılışta ses modu kısa süreliğine etkinleşebilir.** Köprü kendi açtığı
uygulamayı yazılı moda geçirmeyi dener. Mikrofon kullanılmasını istemiyorsanız
açılıştan önce Skydive mikrofon iznini kapatın. Mevcut sesli oturum veya
taslak gönderimi engeller. Başlatma başarısızsa paneli kontrol edin ve
Skydive'ı ChatGPT'den açın. Teslimi belirsiz isteği tekrar göndermeyin.

Güncellemek için MCP istemcilerini durdurun ve proje kökünde
`git pull --ff-only && npm ci --ignore-scripts && npm run build` çalıştırın.
Aynı masaüstünü yöneten tüm kurulumları yükseltip istemcileri yeniden başlatın;
eski sunucular yeni ortak kilidi kullanmaz. Mevcut kayıt korunur.
Kilidi bırakmadan önce önceki görevin bittiğini doğrulayın.

## Codex

Aynı isimde sunucu kayıtlıysa önce `codex mcp get skydive` ile yolu kontrol edin.
Yeni kurulumda proje dizininde şu komutları çalıştırın.

```sh
codex mcp add skydive --env SKYDIVE_AUTO=0 -- "$(command -v node)" "$PWD/dist/server.js"
codex mcp get skydive
```

Yeni Codex oturumunda araç listesini kontrol edin. Kaldırmak için
`codex mcp remove skydive` kullanın. Proje taşınırsa kaydı güncelleyin.

## Claude Code ve diğer STDIO istemcileri

Claude Code için proje kökündeki `.mcp.json` dosyasına aşağıdaki kaydı
ekleyin. Yolları `command -v node` ve `pwd` sonuçlarıyla değiştirin.
Hermes gibi diğer istemcilerde aynı command, args ve env değerlerini kullanın.

```json
{
  "mcpServers": {
    "skydive": {
      "command": "/opt/homebrew/bin/node",
      "args": ["/ABSOLUTE/SKYDIVEMCP/dist/server.js"],
      "env": {"SKYDIVE_AUTO": "0"}
    }
  }
}
```

## Örnek oturum

1. Ajana “skydive_health_check ile paneli kontrol et” deyin.
   `skydive_start_session` Skydive'ı açar veya gizli paneli gösterir.
2. Ajana “Skydive üzerinden yalnızca Saat uygulamasını öne getir” deyin.
   skydive_submit_task için testte kullanılan örnek aşağıdadır.

   ```json
   {"prompt":"Bring macOS Clock to the foreground. Do nothing else."}
   ```
3. waiting_for_user gelirse taslağı kontrol edin. Göndermek istiyorsanız
   yalnızca Skydive alanında Enter'a basın. Otomatik modda draft_cleared
   gelirse tekrar Enter'a basmayın. Saat'in öne geldiğini kontrol edin.
4. skydive_get_status ile paneli denetleyin. Görevin gerçekten bittiğini
   ayrıca doğrulayın. Panel boş ve Stop pasif olduğunda kilidi yerel olarak
   `node dist/server.js --release <task_id>` ile bırakın. Görev gönderiminden
   dönen kimliği kullanın. Bu komut görevi iptal etmez. Mevcut kaydı görmek
   için `node dist/server.js --reservation` çalıştırın.
5. İkinci örnek olarak “Skydive ile yalnızca Font Book'u öne getir” deyin.

## Araçlar ve hata sonrası toparlanma

| Araç | Davranış |
|---|---|
| `skydive_health_check` | Paneli ve görev kaydını okur; Skydive'ı açmaz. |
| `skydive_get_status` | Aynı gözlemleri ve yerel görev kimliğini döndürür; işin bittiğini varsaymaz. |
| `skydive_start_session` | Paneli açar veya gösterir; başka işlem ya da görev kaydı varken engellenir. |
| `skydive_submit_task` | Tek isteği hazırlar ve yerel `task_id` döndürür; otomatik mod ayrıca açılır. |
| `skydive_stop_task` | Eşleşen `task_id` ve `confirm_current_session: true` ile mevcut Skydive oturumuna Stop gönderir. |

Görev kimliği bu köprüye aittir. Skydive arayüzü gerçek servis görev kimliğini
sunmaz. Stop mevcut oturumu etkileyebilir; onaylamadan önce paneli kontrol
edin. `stop_disabled` yalnızca gözlemdir, iptal kanıtı değildir. Stop sonrasında
görev kaydı tutulur.

Kayıtlar artık `~/Library/Application Support/skydive-mcp` altında tutulur.
Aynı macOS kullanıcısının farklı kurulumları bu dizini paylaşır. MCP yeniden
başlatılsa veya `.build` yeniden derlense de kayıt korunur. İstek metni bu
dosyalara yazılmaz. Yalıtılmış test için `SKYDIVE_STATE_DIR` ile mutlak ve
yalnızca kullanıcıya açık bir dizin seçilebilir; aynı Skydive oturumunu yöneten
tüm istemciler aynı dizini kullanmalıdır.

Eski `.build/task-active` varsa önce önceki görevi inceleyin. Panel boş ve
Stop pasifken `node dist/server.js --release-legacy` çalıştırın. Komut paneli
kontrol eder ve yeni ortak görev kaydını silmez. Sunucu çöktükten sonra işlem
kilidi kalırsa `node dist/server.js --recover-operation` kullanılabilir.
Kayıtlı sahip süreç kapanmış ve panel boşta olmalıdır; görev kaydı tutulur.
`--release-corrupt`, aynı panel kontrolünden sonra eksik/bozuk görev
metadatasını kurtarabilir; geçerli kimlik veya tanımadığı dosya varsa reddeder.
İşlem sahipliği eksik/bozuksa veya kurtarma işareti yarıda kalmışsa tüm
istemcileri durdurup yerel inceleme gerekir; otomatik kilit silinmez.

## Geliştirme testleri

`npm run test:server`, MCP katmanını sahte köprüyle Linux veya macOS'ta test
eder. `npm test`, macOS'ta Swift derlemesini ve politika testlerini de çalıştırır.
GitHub Actions bu kontrolleri ve arm64/Intel derlemelerini tanımlar. Bu testler
Skydive'ı açmaz veya gerçek masaüstü görevi göndermez.

Tek bir canlı test için Saat uygulamasını kapatın ya da arka plana alın ve
Mac'te `npm run test:live -- --confirm 0` çalıştırın. Test gerçek bir görev
gönderir; hedef uygulamayı bağımsız olarak kontrol eder ve üç boşta panel
gözleminden sonra yalnızca kendi görev kaydını bırakır. Belirsiz sonuçta
tekrar denemeden durur. Kalan kabul adımları [v0.2 raporundadır](VALIDATION_V0_2.md).

## Bilinen kısıtlamalar

- Bir istekte en çok 500 UTF-16 birimi ve tek satır kabul edilir.
- Otomatik mod için sunucu ortamında SKYDIVE_AUTO=1 gerekir. Odak veya
  boşta durumu doğrulanamazsa manuel kontrol gerekebilir. Başka bir uygulamaya
  geçerseniz kısmi metin kalabilir. Göndermeden önce kontrol edin.
- status=unknown belirsiz sonuçtur. ready, Stop ve draft_cleared kesin
  tamamlanma veya iptal kanıtı sağlamaz. Belirsiz isteği tekrar göndermeyin.
- Görev kilidi aynı kullanıcı durum dizinini kullanan istemcileri kapsar.
  Süre aşımı Skydive'ı durdurmaz.
  Stop'u kullanın veya bir saniye içinde iki kez Esc'ye basın.
  [Skydive kılavuzu](https://learn.chatgpt.com/docs/features/skydive)
- Stop aracı vardır; servis görev sonucunu okuma, geri bildirim ve oturumu
  kapatma aracı yoktur. Onaylar kullanıcıya
  aittir. Skydive ekran içeriğini işleyebilir ve kota tüketir.
- Claude Code ve Hermes örnekleri gerçek istemcilerde doğrulanmadı.
  Tests/live.mjs canlı görev gönderir; `--confirm` ve açık uygulama indeksi gerekir.

## Lisans

Bu proje [MIT Lisansı](LICENSE) kapsamında yayımlanmıştır.
