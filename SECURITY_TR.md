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

Swift, ortak kullanıcı durum dizinindeki bridge.lock dosyasına flock uygulayarak
farklı kurulumların eşzamanlı köprü çağrılarını engeller. Varsayılan 12 saniyelik
alarm ve 14 saniyelik Node zaman aşımı yalnızca köprüyü durdurur. Oturum başlatma ve taslak için 34 ve 36, otomatik gönderimde 50 ve 52 saniyedir. Görev
devam edebilir. MCP kaydı aynı özel kullanıcı dizinini kullanan süreçleri kapsar.
Tüm kurulumları yükseltip yeniden başlatın; eski sunucular ortak kilidi kullanmaz.
Doğrudan yerel CLI ve insan etkileşimleri kalıcı görev kaydına uymaz.
SKYDIVE_STATE_DIR farklı bir kilit alanı seçer; aynı masaüstünü yöneten
istemcileri bu şekilde ayırmayın. Etkin görev varken durum dosyalarını silmeyin
ve --release çalıştırmayın.

Durum dizini mevcut kullanıcıya ait ve grup/diğer erişimine kapalı olmalıdır.
Sembolik bağlantı olan kilit dosyaları reddedilir. İstek metni kalıcı kayda
yazılmaz. Süreç kapanması kaydı silmez. Yerel bırakma eşleşen görev kimliği,
işlem kilidi ve boş/boşta panel gerektirir. Bozuk sahiplik verisi tahmin edilmez.

Stop etkinliği servis görev kimliği veya kesin sonuç değildir.
skydive_stop_task eşleşen yerel kimlik ve mevcut oturumun açık onayını ister.
O anda Skydive'ı kullanan kişinin işini etkileyebilir. Görev kaydı tutulur ve
yalnız gözlem raporlanır. Belirsiz bir gönderimi tekrar denemeyin.

Yeni açılan ve zaten çalışan hedeflerde beklenen Skydive imzası denetlenir.
Bu kontroller AX okumasını ve tuş gönderimini atomik hale getirmez.
Köprü deneysel bir arayüz adaptörüdür. İmzalı/noter onaylı dağıtım ve güncel
sürümle gerçek Mac testi, ayrı yayın aşamalarıdır.
