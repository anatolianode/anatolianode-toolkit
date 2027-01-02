# Validator Güvenli Güncelleme Rehberi — operatör kontrol listesi

[🇬🇧 English](README.md) · [Safe Upgrade Assistant](../../safe-upgrade/README.tr.md)

AnatoliaNode tarafından, 2 Ocak 2027 tarihindeki v0.2.2 → v0.2.4 bakım deneyimine dayanarak hazırlanan bağımsız IceRoot **public testnet** rehberi. Yeni bir güncelleştirici değil, operatörün adım adım uygulayacağı bir kılavuzdur. Önce çevrimdışı provayı yapın: validator, cüzdan, API veya çalışan servis gerektirmez.

**Kapsam:** Linux, varsayılan Heartwood kullanıcı-systemd örneği, tek validator, çalışan tek forger ve relay, indexer yok. Özel instance/token, ayrı sunucular, yedek signer, veri geçişi ve mainnet için ilgili resmî prosedürü izleyin. Bakım aralığı zamanlama riskini azaltır fakat kesintisiz çalışma veya sıfır kaçırılan slot garantisi değildir.

## 1. Hazırlık ve başlangıç ölçümü

[Resmî v0.2.4 talimatlarını][upgrade] (eski sürümlerden geçiş bölümü dahil) ve [v0.2.3 ön koşullarını][previous] okuyun. Hedef sürümü, yayın imzasını, yapılandırma değişikliklerini ve güncelleme son tarihini kontrol edin. Ocak 2027 duyurusunda benchmark hazırlığı için v0.2.4'e 4 Ocak saat 11:00 UTC'ye kadar geçilmesi istenmişti; bu tarih yalnızca ilgili sürüm içindir.

Kendi sunucunuzda, normal operatör kullanıcısıyla şu tanı komutlarını çalıştırın:

```bash
heartwood version --verbose
heartwood status --network testnet
heartwood update --check --network testnet
timedatectl show -p NTPSynchronized --value
df -h "$HOME"
```

Aşağıdaki isteme kendi herkese açık validator adresinizi girin. Seed phrase veya özel anahtar girmeyin.

```bash
read -r -p "Public testnet validator address: " ADDRESS
heartwood doctor --network testnet --validator "$ADDRESS" \
  --check forger.signing-record --check version.floor --check version.installed
```

İki servisin de çalıştığını, yüklü sürüm ile çalışan işlem sürümünün uyuştuğunu, saat, zincir ve relay uç yüksekliğinin senkron olduğunu doğrulayın. Güvenilir bağımsız ağ görünümüyle karşılaştırın. Mevcut turu, varsa kesinleşmiş blok yüksekliğini ve tutarlı bir kaynaktan üretilen blok/kaçırılan slot sayaçlarını not edin. Ağ yüksekliği, sıralama ve mevcut tur üyeliği farklıdır. İlk 53'te olmak tek başına slot zamanını göstermez.

## 2. Validator kimliğini ve kurtarma materyalini koruyun

- Aynı validator kimliğiyle başka hiçbir forger çalışmadığını ve genel adresin gerçek forger yapılandırmasıyla eşleştiğini doğrulayın. Çakışan güncelleme görevlerini engelleyin; yedek signer başlatmayın.
- Şifreli, çevrimdışı kurtarma materyalinizi ve yapılandırma yedeğinizi bağımsız olarak doğrulayın. [Resmî güvenlik rehberini][hardening] izleyin. Cüzdan/hesap kurtarma materyalini ayrı tutun; anahtarları, yapılandırmayı, parolaları ve imza kayıtlarını GitHub'a yüklemeyin.
- Mevcut çalıştırılabilir dosya ve servis tanımlarının özel, doğrulanmış kopyasını alın; eski yapılandırma ve sürüm bilgisini saklayın. Bu tek başına tam kurtarma yedeği **değildir**. Yeni sürüm tutarlı veritabanı yedeği istiyorsa çalışan veri dizinini gelişigüzel kopyalamak yerine desteklenen prosedürü kullanın.
- Güncel imza kaydını, mevcut anahtarları ve anchor bilgilerini koruyun. İmza kaydını silmeyin, eski kopyayla değiştirmeyin veya imzalamaya devam etmek için eski veri dizinini geri yüklemeyin. Daha önce imza atmış validator'da `--never-signed` kullanmayın. İmza kaydı eksik veya şüpheliyse durun ve resmî kurtarma talimatlarına dönün.

## 3. Bakım aralığını seçin

Mevcut yardımcının test ettiği zamanlama profilinde 53 koltuk × 8 saniye = 424 saniyelik tur vardır. Pozisyonlar sıfırdan başlar; yeni turda sıralama değişebilir. Bu değerleri sabit kabul etmek yerine gerçek ağ yapılandırmasını okuyun.

Toolkit ana klasöründe mevcut hesaplayıcıyı **uygulama modu olmadan** çalıştırın:

```bash
python3 safe-upgrade/safe_upgrade.py --address "$ADDRESS"
```

Araç yerel tur, roster ve zaman damgalarının tutarlılığını denetler. Sıradaki kendi slotuna veya mevcut slot tamamlanıp üretim doğrulanmışsa sonraki tur başlangıcına kalan süreyi tahmin eder. 10 saniyelik ek pay çıkartır. Bu örnekte eşik, pay çıkarıldıktan sonra 300 saniyedir; resmî bir zorunlu bakım süresi değildir.

| Karar | Anlam | Operatör adımı |
|---|---|---|
| REVIEW | Tahmin ≥ 300 sn | Ön koşulları ve saati yeniden doğrula; sürüm prosedürü ve beklenen süre uygunsa manuel karar ver. |
| WAIT | Kısa aralık, tur geçişi, eski veri veya tamamlanması doğrulanmamış slot | Değişiklik yapma; taze veri bekle. |
| STOP | Desteklenmeyen kurulum, yanlış zincir, senkronizasyon yok, eksik roster veya çözülmemiş imza/yedek sorunu | Önce sorunu teşhis et; güvenlik koşulunu atlama. |

Sıralamadan slot tahmin etmeyin, tur geçişinde eski slotu kabul etmeyin; güncelleştiriciyi döngüyle çalıştırmayın. İndirme, kontrol, açılış ve senkronizasyon sürelerini hesaba katın. Güncelleştiricinin sync timeout değeri kesinti süresi sınırı değildir. Uzayan güncelleme bir sonraki göreve sarkabilir. Uygun pencere bulunamazsa eşiği körü körüne düşürmek yerine sürüm son tarihini ve resmî operatör talimatlarını dikkate alın.

## 4. Resmî prosedürü bir defa uygulayın (canlı operatör adımı)

Bu bölüm **çevrimdışı testin parçası değildir**. Tarihsel sürüm geçişini anlatır; kullanmadan önce [resmî sürüm talimatlarını][upgrade] tekrar okuyun. Duyurulan ve hedeflenen sürümün `v0.2.4-testnet.1` olduğunu doğrulayın, gerekli seçenekleri `heartwood update --help` ile kontrol edin ve onaylamadan hemen önce zamanlama verisini yenileyin. Başka bir signer varsa veya durdurulmuş forger'ın kapalı kalması gerekiyorsa devam etmeyin. Bu sürümde restart seçeneği kapalı forger'ı da başlatabilir.

Desteklenen tek-instance kurulum için üreticinin imzalı güncelleştiricisini resmî sürüm sayfasındaki talimatlarla çalıştırın; onaydan önce hedefi ve yeniden başlatılacak rolleri inceleyin. Önce forger, sonra relay durmalı; relay açılıp senkronize olduktan sonra forger başlamalı. Resmî prosedürdeki 30 dakikalık sync timeout tahmini pencereden uzun sürebilir. Güncelleme sürerken ikinci rolü elle başlatmayın, sırf pencere doldu diye işlemi kesmeyin veya hata sonrası otomatik tekrar çalıştırmayın.

Relay senkronize olamazsa veya güncelleştirici bir servisi kapalı bırakırsa sebebi inceleyin. Sürümün kurtarma talimatlarını izleyin; yeniden başlatma öncesi zincir, tip, finality ve tek signer koşulunu doğrulayın. Rollback için eski imza kaydı kullanmayın. Geri dönüş yolu sürüm ve şemaya bağlıdır; eski dosyaları veya verileri körü körüne geri kopyalamayın.

## 5. Servisleri ve sonraki blok üretimini doğrulayın

Başlangıçta kullanılan version/status/Doctor komutlarını tekrar çalıştırın. Tanı aracına yeni işlemleri tespit etmesi için zaman tanıyın. Her iki rolün hedef sürümde çalıştığını, version-floor, installed-version ve signing-record kontrollerinin geçtiğini doğrulayın. Relay senkronizasyonu, tip, attestation ve finality durumunu kontrol edin. En az bir sonraki atanmış slottan sonra yeniden ölçün. Blok ve kaçırılan slot sayaçlarını tutarlı indexer yüksekliklerinde karşılaştırın; kurulum mesajı tek başına yeterli değildir. Veri eskiyse sonucu sağlıklı değil, bilinmiyor olarak işaretleyin.

### AnatoliaNode gözlemi — 2 Ocak 2027

Aşağıdaki veriler operatörün kaydettiği terminal ölçümleridir; yeni bir canlı deney veya ağ genelinde benchmark değildir. Sunucuya özel önceki zamanlama kontrolü kısa pencerelerde değişiklik yapmadı, 308 saniyelik aralık buldu ve imzalı güncellemeden önce 307 saniye olarak yeniden ölçtü. İki rol bağımlılık sırasıyla yeniden başlatıldı. Güncelleme sonrası hedefli Doctor raporunda 4 başarılı kontrol, 0 uyarı ve 0 hata görüldü (iki rolün sürümleri dahil).

| Gözlem (telefon saati; saat dilimi doğrulanmadı) | Üretilen blok | Kaçırılan slot | Raporlanan başarı |
|---|---:|---:|---:|
| 07:39 — güncelleme öncesi | 26 | 0 | %100 |
| 07:56 — güncelleme sonrası tanı | 29 | 0 | %100 |
| 08:07 — sonraki gözlem | 30 | 0 | %100 |

Tanıdan sonra bir blok daha görülmesi, üretimin devam ettiğine dair kanıttır. Sayaç örnekleri tek başına aradaki tüm ağ olaylarının gözlemlendiğini kanıtlayamaz. Bu örneklerde kaçırılan slot raporlanmadı; farklı kurulumlar veya sonraki sürümler için garanti değildir. Önceki sunucuya özel zamanlama kontrolü, depodaki genelleştirilmiş yardımcıyla aynı uygulama değildir.

## 6. Çevrimdışı prova (validator olmayan bilgisayarda)

Toolkit ana klasöründe, Linux ve Python 3.9+ ile:

```bash
python3 guides/safe-validator-upgrade/rehearse.py
(cd safe-upgrade && python3 -m unittest -v)
```

İlk komut saf hesaplayıcıyı örnek yapay verilerle çalıştırır. Güncelleştirme çağırmaz ve ağ isteği göndermez. REVIEW yalnızca zamanlama eşiğinin karşılandığını gösterir. Mevcut yardımcının diğer testleri denetimleri ve taklit edilmiş güncelleme işlemini kapsar. Yayın doğrulaması: 10/10 prova senaryosu ve mevcut 27/27 birim testi çevrimdışı başarılı.

| ID | Yapay test senaryosu | Beklenen |
|---|---|---|
| S01 | Atanmış blok üretildi; düzeltilmiş süre 354 sn | REVIEW |
| S02 | Düzeltilmiş süre tam 300 sn | REVIEW |
| S03 | Düzeltilmiş süre 299 sn | WAIT |
| S04 | Kendi slotu devam ediyor | WAIT |
| S05 | Kendi slotu geçmiş; üretim doğrulanmadı | WAIT |
| S06 | Roster zaman damgası eski | WAIT |
| S07 | Tur örnekleri uyuşmuyor | WAIT |
| S08 | Relay senkron değil | STOP |
| S09 | Yanlış zincir | STOP |
| S10 | Roster eksik | STOP |

Diğer operatör kontrolleri için üç masa başı alıştırması: başka signer çalışıyor olabilir → STOP; doğrulanmış kurtarma materyali yok → STOP; güncelleme yarıda başarısız → otomatik tekrar yok, resmî kurtarma prosedürünü incele. Bunlar simülatörün kanıtlayabileceği koşullar değil, insanın vermesi gereken kararlardır.

## 7. Bakım kayıt formu

Her güncellemede [boş kayıt formunu](worksheet.md) kopyalayın. Ayrıntılı logları özel tutun; sadece hassas bilgilerden arındırılmış değerleri ve doğrulama kapsamını yayınlayın. Bu katkı mevcut Safe Upgrade Assistant'ı tamamlar; onu değiştirmez, yazılım yüklemez veya çalışan validator'a dokunmaz.

## Kaynaklar

- [IceRoot v0.2.4 sürüm talimatı][upgrade]
- [IceRoot v0.2.3 sürüm talimatı][previous]
- [Testnet node işletimi][node]
- [Validator güvenlik ve kurtarma rehberi][hardening]
- [Doctor kontrolleri][doctor]

[upgrade]: https://docs.iceroot.com/network/upgrade-to-0-2-4/
[previous]: https://docs.iceroot.com/network/upgrade-to-0-2-3/
[node]: https://docs.iceroot.com/network/run-a-testnet-node/
[hardening]: https://docs.iceroot.com/validators/hardening/
[doctor]: https://docs.iceroot.com/validators/doctor/
