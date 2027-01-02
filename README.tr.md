# AnatoliaNode — IceRoot Testnet Araçları

Bu proje IceRoot'un resmî yazılımı değildir. Bağımsız bir topluluk çalışmasıdır.
Yerel relay üzerinden yalnızca veri okuyan kontrol aracı kullanılır:

```bash
python3 validator_status.py anatolianode
```

İlk 53 sıralaması ile gerçek koltuk farklıdır. Araç `within_cutoff` ve `seated_now` alanlarını ayrı raporlar; `blocks_produced_this_round` yalnızca gözlemlenen round içindir. API hatasında alanlar bilinmiyor (null) olabilir. `vote_weight_base_units` ağın ham sayı dizgisidir; tROOT olarak doğrudan gösterilmez. Yerel relay'in senkron olduğunu doğrula.

Araç cüzdan, anahtar, imza kaydı veya servis ayarlarına yazmaz. Python 3.9+ yeterli. Yerel port 17669 ve public testnet chain 17668 kullanılır.

```bash
python3 -m unittest discover -s tests -v
```

11 çevrimdışı senaryo testi başarılı; gerçek VPS/API üzerinde henüz denenmedi.

Güvenli güncelleme rehberi (Türkçe): [Validator Güvenli Güncelleme Rehberi](guides/safe-validator-upgrade/README.tr.md) — bakım kayıt formu, gerçek güncelleme gözlemleri ve 10 çevrimdışı prova.

Türkçe operatör rehberi: [docs/guide-tr.html](docs/guide-tr.html).
İngilizce site: [docs/index.html](docs/index.html). GitHub Pages üzerinden /docs dizini yayınlanabilir.
