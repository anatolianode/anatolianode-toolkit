# AnatoliaNode Benchmark Observer v1.0.0 — Türkçe

IceRoot public testnet için bağımsız, İngilizce ve Türkçe gözlem aracı. Benchmark öncesinde, sırasında ve sonrasında kısa kesinleşmiş blok örneklemlerini karşılaştırır. Yük üretmez; resmî benchmark, validator puanı veya azami ağ kapasitesi ölçümü değildir.

[English guide](README.md)

## Kullanım

Depo kökünde şu komutla statik sayfayı yerel olarak sun:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

http://127.0.0.1:8000/benchmark-observer.html adresini aç ya da GitHub Pages etkinse aynı sayfayı oradan aç. TR düğmesiyle Türkçeye geç. Sentetik demo kamu API'sine istek göndermez.

1. Etkinlikten önce **Önce** aşamasını ve 6 veya 12 ardışık blok aralığını seç, canlı veri al, JSON indir.
2. Etkinlik sırasında gerekiyorsa önceki JSON'u aç, pencere uzunluğunu değiştirmeden **Sırasında** ölçümü al.
3. Etkinlikten sonra **Sonra** ölçümü al ve JSON'u dışa aktar. Örneklemler kronolojik ve çakışmasız olmalı; sınır bloğu ortak olabilir.
4. Kartlardaki UTC zamanlarını açıklanan etkinlik saatleriyle karşılaştır. Finality gecikmesi nedeniyle etkinlik sırasında alınan örneklem, etkinlik öncesindeki blokları kapsayabilir. Aşama etiketi operatörün seçimi, zamanlama kanıtı değildir.

## Ölçümler ve güvenlik

- Gözlenen TPS, kullanıcı işlemi sayısının örneklenen zincir süresine bölümüdür; sentetik blok ödülü kayıtları dahil edilmez.
- Sekiz saniyelik belgelenmiş slot düzeninden çıkarılan kaçırılan slot, gözlenen slot başarısı, ortalama blok aralığı, payload ve blok boyutu, finality farkı, kesinleşmiş blok yaşı ve zincir ucu yaşı.
- Yalnız sabit HTTPS public testnet relay API'si, zincir 17668 ve sabit genesis kontrolü. Her manuel ölçümde 9 veya 15 sıralı istek, en az 800 ms ara; otomatik tekrar, arka plan sorgusu veya ağır indexer isteği yok.
- Senkronizasyon, kesinleşmiş blok, yükseklik, parent hash, zaman damgası ve son durum kontrol edilir. Beklenmeyen yanıt, HTTP hatası veya zincir tutarsızlığında durur.
- Sonuçlar küçük tarihsel örneklemlerdir; azami kapasite, slot boşluklarının nedeni, işlem gecikmesi veya konsensüs finality kanıtı olarak kullanılamaz.
- JSON dosyası yalnızca normalleştirilmiş public ölçüm verilerini saklar. İçe aktarılan verinin kaynağı bağımsız doğrulanmış sayılmaz; metrikler yeniden hesaplanır. Sentetik demo gerçek veriyle karıştırılmaz.
- VPS, SSH, cüzdan, özel anahtar, yerel relay, forger, servis veya yapılandırma erişimi yok. Public API okumaları az da olsa kapasite tüketir; gereksiz sık ölçüm alma.

## Test durumu

2027-01-02 tarihinde 34 çevrimdışı test başarılı. Performance Lab oturumundan önceden kaydedilmiş public API durum ve blok verileriyle okuyucu doğrulandı. Bu ortamda yeni canlı API isteği zaman aşımına uğradı. Tarayıcı duman testi hazırlandı fakat Chromium çalıştırılabilir dosyası olmadığından burada yürütülemedi.

```sh
node --test tests/benchmark-observer.test.mjs
```

İsteğe bağlı tarayıcı testi:

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/benchmark-observer-browser.py
```

Tarayıcı testi taklit API kullanır; dış ağ çağrısı yapmaz. Uygulama ek bağımlılık gerektirmez. Testnet sonuçları mainnet ödülü veya teşvik dağıtımı garantisi değildir.

## Kaynaklar

- https://docs.iceroot.com/developers/explorer-api/
- https://docs.iceroot.com/network/consensus/
