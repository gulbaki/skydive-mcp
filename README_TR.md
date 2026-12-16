# Skydive Local MCP · v0.1.0-alpha

[English](README.md) · **Türkçe**

Yerel STDIO sunucusu, macOS'taki Skydive paneline tek bir istek yazar.
**Varsayılan modda metni kullanıcı inceler ve Enter'a basar.**
Deneysel otomatik mod yalnızca güvenilir bir istemci için açıkça etkinleştirilmelidir.
Bu proje bağımsızdır ve Skydive'ın İngilizce arayüzüne bağlıdır.

[Gerçek testler](VALIDATION_TR.md) · [Fizibilite](FEASIBILITY_TR.md) · [Mimari](ARCHITECTURE_TR.md) · [Güvenlik](SECURITY_TR.md)

## Kurulum

Apple Silicon, Xcode Command Line Tools, Node.js ve npm gerekir.
Test ortamı macOS 27.2.1, Swift 5.10 ve Node 26.5 idi.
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

Güncellemek için proje kökünde `git pull --ff-only && npm run build`
çalıştırın ve MCP istemcisini yeniden başlatın. Mevcut kilit korunur.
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
   `node dist/server.js --release` ile bırakın. Bu komut görevi iptal etmez.
5. İkinci örnek olarak “Skydive ile yalnızca Font Book'u öne getir” deyin.

## Bilinen kısıtlamalar

- Bir istekte en çok 500 UTF-16 birimi ve tek satır kabul edilir.
- Otomatik mod için sunucu ortamında SKYDIVE_AUTO=1 gerekir. Odak veya
  boşta durumu doğrulanamazsa manuel kontrol gerekebilir. Başka bir uygulamaya
  geçerseniz kısmi metin kalabilir. Göndermeden önce kontrol edin.
- status=unknown belirsiz sonuçtur. ready, Stop ve draft_cleared kesin
  tamamlanma veya iptal kanıtı sağlamaz. Belirsiz isteği tekrar göndermeyin.
- Kilit aynı dizindeki istemcileri kapsar. Süre aşımı Skydive'ı durdurmaz.
  Stop'u kullanın veya bir saniye içinde iki kez Esc'ye basın.
  [Skydive kılavuzu](https://learn.chatgpt.com/docs/features/skydive)
- İptal, geri bildirim ve oturumu kapatma MCP aracı yoktur. Onaylar kullanıcıya
  aittir. Skydive ekran içeriğini işleyebilir ve kota tüketir.
- Claude Code ve Hermes örnekleri gerçek istemcilerde doğrulanmadı.
  Tests/live.mjs canlı görev gönderir ve yalnız kontrollü test için tasarlanmıştır.

## Lisans

Bu proje [MIT Lisansı](LICENSE) kapsamında yayımlanmıştır.
