# Maintenance worksheet / Bakım kayıt formu

[English runbook](README.md) · [Türkçe rehber](README.tr.md)

Copy privately for each maintenance event. Do not commit completed forms containing sensitive information. / Her bakımda özel bir kopya kullanın. Hassas bilgi içeren formları depoya yüklemeyin.

| Field / Alan | Operator notes / Operatör notu |
|---|---|
| Date and timezone / Tarih ve saat dilimi | |
| Network and topology / Ağ ve kurulum | |
| Source → target release / Eski → hedef sürüm | |
| Release notes reviewed / Sürüm notları incelendi | |
| External network view and synced tip / Bağımsız ağ görünümü ve senkron tip | |
| Baseline observation height / Başlangıç ölçüm yüksekliği | |
| Baseline produced/missed / Başlangıç üretilen/kaçırılan | |
| Verified recovery backup (no path or secret) / Doğrulanmış yedek (yol veya sır yok) | |
| Latest signing record Doctor result / Güncel imza kaydı Doctor sonucu | |
| Confirmed single signer / Tek signer doğrulandı | |
| Maintenance estimate and margin / Bakım tahmini ve payı | |
| Last recheck before update / Son zamanlama kontrolü | |
| Official updater signed release result / İmzalı güncelleştirici sonucu | |
| Relay sync + forger restart verified / Relay senkron ve forger açılışı | |
| Post-update Doctor + process versions / Sonraki Doctor ve işlem sürümleri | |
| Subsequent production observation height / Sonraki üretim ölçüm yüksekliği | |
| Subsequent produced/missed / Sonraki üretilen/kaçırılan | |
| Uncertainty, failures, next follow-up / Belirsizlik, hata, sonraki kontrol | |

- [ ] Baseline + private recovery prerequisites verified / Başlangıç ve özel kurtarma koşulları doğrulandı.
- [ ] Fresh timing reviewed; update only on explicit operator decision / Taze zamanlama kontrol edildi; yalnızca açık operatör kararıyla güncelle.
- [ ] Signed updater result and service health confirmed / İmzalı güncelleştirici sonucu ve servis sağlığı doğrulandı.
- [ ] Next assigned slot observed, counters compared, unknowns noted / Sonraki atanmış slot gözlemlendi, sayaçlar karşılaştırıldı, bilinmeyenler not edildi.

If a checkpoint fails, do not mark the event successful. Never restore an older signing record or start another signer to recover. / Bir kontrol başarısızsa işlemi başarılı işaretleme. Kurtarma için eski imza kaydını geri yükleme veya ikinci signer başlatma.
