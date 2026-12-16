# Güvenlik sınırları

[English](SECURITY.md) · **Türkçe**

Sunucu yalnızca STDIO dinler. Uygulama metni komut satırına, kalıcı
günlüğe veya hata mesajına eklenmez. Pano, ekran görüntüsü, özel API,
oturum bilgileri ve uygulama veritabanları kullanılmaz. Skydive ekran
içeriğini işleyebilir ve kota tüketebilir. Hassas pencereleri kapatın.
MCP istemcisinin kendi kayıt politikasını ayrıca kontrol edin.

Varsayılan kipte gönderim kullanıcıya aittir. Otomatik kip yalnızca
güvenilir istemciler ve önceden yetkilendirilmiş görevler için yerel
ortam ayarıyla açılır. Otomatik kipi açmak ajana masaüstünüzde etkili
olabilecek komutlar gönderme imkânı verir. İstemci onaylarını kapatmayın.
Sunucu içerik denetleyicisi değildir. AX okumaları ve tuş gönderimi
atomik değildir. Aynı anda paneli kullanmayın. Gerekirse Stop'a basın.

Swift flock ile aynı ikilinin eşzamanlı çağrılarını engeller. Varsayılan 12 saniyelik
alarm ve 14 saniyelik Node zaman aşımı yalnızca köprüyü durdurur. Oturum başlatma ve taslak için 34 ve 36, otomatik gönderimde 50 ve 52 saniyedir. Görev
devam edebilir. MCP rezervasyonu yalnızca aynı kurulumdaki MCP süreçlerini
kapsar. Doğrudan CLI, ayrı kurulum ve insan etkileşimleri buna dahil değildir.
Etkin görev varken .build dizinini silmeyin ve --release çalıştırmayın.
Stop etkinliği görev kimliği veya sonuç değildir. Deneysel CLI stop yalnızca
kendi oturumunuzda kullanılmalıdır. Başkasının oturumunu durdurabileceğinden
MCP üzerinden çağrılamaz. Belirsiz bir gönderimi tekrar denemeyin.
