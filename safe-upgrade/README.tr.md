# AnatoliaNode Safe Upgrade Assistant v1.0.0

IceRoot Public Testnet için bağımsız ve deneysel bakım aralığı hesaplayıcısı ve isteğe bağlı güncelleme aracı. [English guide](README.md)

## Kapsam ve riskler

Linux, Python 3.9+, aynı sunucuda varsayılan `heartwood` kullanıcı systemd örneği, çalışır durumda bir relay ve bir forger, tek validator kimliği ve indexer olmaması gerekir. Root erişimi ve ek Python paketi gerekmez. Güncelleme modu yalnızca **v0.2.2-testnet.1 veya v0.2.3-testnet.1 → v0.2.4-testnet.1** geçişini destekler. Başka sürümlerde veya mainnet, kurtarma, birden fazla signer/instance/validator ve ayrı sunucu kurulumlarında kullanmayın.

Hesaplanan bakım aralığı kesin güvence değildir. İndirme, yeniden başlatma veya senkronizasyon beklenenden uzun sürebilir. Yerel relay ağdan farklı veri gösterebilir. 30 dakikalık senkronizasyon zaman aşımı duruş süresi sınırı değildir. Araç farklı makinelerde aynı anahtarla çalışan signer bulunmadığını kanıtlayamaz, harici yedekleri doğrulayamaz ve blok kaçırılmayacağını garanti etmez.

## 1. Sadece oku (önerilen)

Depodan bu klasörü indirin; normal node kullanıcısıyla çalıştırın. Kendi **herkese açık** testnet validator adresinizi girin; özel anahtar veya kurtarma kelimeleri girmeyin.

```sh
cd safe-upgrade
read -r -p "Validator public address (tice1): " ADDRESS
python3 safe_upgrade.py --address "$ADDRESS"
```

Araç NTP senkronizasyonunu, yerel API'nin doğru ağı ve güncel turu gösterdiğini, slot sırasını ve blok üretimini kontrol eder. Slot öncesi veya tamamlandığı doğrulanan slot sonrası, 10 saniye ek pay çıkararak tahmini süreyi gösterir. Varsayılan eşik 300 saniyedir. Çıkış kodları: 0 = eşik sağlandı, 2 = bekle, 1 = hata/desteklenmeyen durum. Bu mod hiçbir servis ayarını değiştirmez ve güncelleme yapmaz. Gösterilen pencere tek başına güncelleme onayı değildir.

## 2. Yalnızca açık onayla güncelle (deneysel)

Önce [resmi v0.2.4 güncelleme talimatlarını](https://docs.iceroot.com/network/upgrade-to-0-2-4/) ve eski sürüm geçiş notlarını okuyun. Şunları bizzat doğrulayın:

- Aynı validator kimliğiyle hiçbir başka signer çalışmıyor; girilen adres çalışır durumdaki forger'ın gerçekten yapılandırılmış adresi. Araç bunu farklı sunucularda doğrulayamaz.
- Her iki servis sağlıklı, senkronize; güncel özel imza kaydı mevcut. İlk başlangıç/kurtarma bayrağı gerekmiyor.
- Yapılandırma, şifreli anahtarlar ve kurtarma materyalleri için ayrı güvenli yedeğiniz mevcut. Eski imza kaydını güncel kaydın üstüne geri yüklemeyin.
- Terminal başındasınız, ağ görünümünü bağımsız bir kaynaktan kontrol ettiniz, yeniden başlatma riskini anladınız. Paralel güncelleme çalıştırmayın.

Yukarıdakilerin tamamını doğruladıktan ve kaynak kodu inceledikten sonra:

```sh
python3 safe_upgrade.py --address "$ADDRESS" --apply \
  --confirm ONE_FORGER_ADDRESS_MATCHES_BACKUP_READY \
  --minimum-seconds 300 --wait-seconds 1800
```

Sürüm, servisler, çalışan işlemler, ilk başlangıç/kurtarma bayrakları ve Doctor kontrolleri doğrulanır. Çalıştırılabilir dosya ile servis tanımlarının SHA-256 doğrulamalı özel yedeği alınır; bu tek başına tam kurtarma yedeği değildir. Bekleme süresi sınırlıdır. Tüm kontrollerden sonra zaman bilgisi tekrar alınır ve resmi imzalı güncelleştirici yalnızca bir defa çağrılır. Hata halinde otomatik tekrar, geri alma veya imza kaydı işlemi yapılmaz. Kilit sadece aynı kullanıcıdaki bu aracın başka örneğini engeller. Yedek, servis tanımlarında hassas bilgiler barındırabilir; paylaşmayın.

## 3. Güncelleme sonrası

```sh
heartwood version --verbose
heartwood status --network testnet
heartwood doctor --network testnet --validator "$ADDRESS" \
  --check version.floor --check version.installed --check forger.signing-record
```

Bir sonraki üretilecek bloğu ve kaçırılan slot sayısının değişmediğini ayrıca doğrulayın. Hata durumunda otomatik yeniden başlatma veya eski imza kaydını geri yükleme yapmayın. Resmi talimatlara dönün.

## 4. Testler ve kanıt

```sh
python3 -m unittest -v
```

27 çevrimdışı test geçti: tur/slot sınırları, eski/eksik API verisi, yanlış ağ, senkronizasyon, eksik roster, açık onay, yedek bütünlüğü, süre dolması, hedef sürüm ve başarısız güncellemede tekrar çalıştırmama. Testler canlı node'a bağlanmaz.

2 Ocak 2027 tarihinde AnatoliaNode, önceki sunucuya özel bir zamanlama kontrolüyle v0.2.2'den v0.2.4'e geçti. Doctor dört başarılı kontrol bildirdi. Sonraki ölçümlerde blok sayısı 29'dan 30'a yükseldi, kaçırılan slot sayısı 0 kaldı. Bu depodaki sürüm yeniden yazılmış, daha kısıtlayıcı bir araçtır; henüz canlı node veya güncelleştirici üzerinde denenmemiştir. Uygulama modu öncesinde bağımsız inceleme ve izole doğrulama gereklidir. Her kurulumda aynı sonucu garanti etmez.

Resmi referanslar: [Güncelleme](https://docs.iceroot.com/network/upgrade-to-0-2-4/), [CLI](https://docs.iceroot.com/network/node-commands/), [Consensus](https://docs.iceroot.com/network/consensus/), [İmza kayıtları](https://docs.iceroot.com/network/finality/), [Doctor](https://docs.iceroot.com/validators/doctor/).
