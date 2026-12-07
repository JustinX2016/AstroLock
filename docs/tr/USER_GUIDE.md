# AstroLock Kullanıcı ve Proje Kurucusu Rehberi

**AstroLock**'a hoş geldiniz — **Gno.land** üzerinde yerel olarak geliştirilmiş, güven gerektirmeyen ve gözetimsiz (non-custodial) Likidite Pozisyonu (LP NFT), GRC-20 Token ve Yerel Coin (`ugnot`) zaman kilidi platformu.

---

## 1. AstroLock Hangi Sorunu Çözer?

Gno.land üzerindeki bir DEX'te (örneğin **GnoSwap**) token veya likidite havuzu başlatırken topluluklar, LP pozisyonlarının veya ekip/hazine tokenlarının vadesinden önce çekilemeyeceğine (rug-pull koruması) dair şeffaf, zincir üstü kanıtlara ihtiyaç duyar.

AstroLock şu güvenceleri sunar:
- **Doğrulanabilir Zincir Üstü Zaman Kilitleri:** Varlıklar değiştirilemez realm mantığı içinde tutulur ve **sıfır yönetici çekim arka kapısı** içerir — protokol geliştiricisi bile kilitleri erken açamaz veya süreleri kısaltamaz.
- **Kilitliyken Swap Ücreti Toplama:** LP sağlayıcıları ana likiditeyi kilitli tutarken istedikleri zaman `CollectLPFees` çağrısıyla biriken işlem ücretlerini toplayabilir.
- **Herkese Açık GnoWeb Saklama Sertifikaları:** Her kilit otomatik olarak GnoWeb üzerinde (`:lock/<id>`) kalıcı bir kanıt sayfası ve ABCI RPC üzerinden JSON veri uç noktası üretir.

---

## 2. Desteklenen Varlık Sınıfları

| Varlık Türü | Kontrat Fonksiyonu | Açıklama |
|---|---|---|
| **DEX LP Position NFT (GRC-721)** | `LockLPPosition` | Onaylı bir `PositionAdapter` aracılığıyla yoğunlaştırılmış likidite NFT'lerini (ör. GnoSwap `r/gnoswap/gnft`) kilitler. Yakılmış veya likiditesi sıfır olan pozisyonlar reddedilir. |
| **GRC-20 Tokenları** | `LockGRC20` | `grc20reg` içinde kayıtlı tüm tokenları kilitler. Sabit Zaman Kilidi, Uçurum (Cliff) + Doğrusal Hak Ediş (Vesting), Süresiz Kilit, Miktar Ekleme (Top-Up) ve Bölme (Split Lock) destekler. |
| **Yerel Coin (`ugnot`)** | `LockCoin` | İşleme doğrudan eklenen yerel Gno.land coinlerini kilitler. Sabit Zaman Kilidi, Doğrusal Vesting ve Süresiz Kilit destekler. |

---

## 3. Başlangıç ve Cüzdan Bağlantısı

1. AstroLock uygulamasını açın ve üst menüden hedef ağı seçin:
   - **Testnet (`onyx-1`)** — Canlı Gno.land Onyx test ağı (`https://rpc.onyx.testnets.gno.land:443`).
   - **Local `gnodev`** — Yerel geliştirme düğümü (`http://127.0.0.1:26657`).
   - **Mainnet (`gnoland-1`)** — Gno.land ana ağı.
2. Üst sağdaki **Connect Adena** butonuna tıklayarak Adena Wallet bağlantısını onaylayın.
   - İmza atmadan salt okunur inceleme yapmak için **Preview Wallet** seçeneğini kullanabilirsiniz.
   - Adena cüzdanındaki aktif ağ ile AstroLock ağı farklıysa üstteki kırmızı uyarı çubuğundan **Switch Network** butonuna tıklayın.

---

## 4. DEX Likiditesi Kilitleme (LP Position NFT)

1. **Create Lock → LP Position NFT** sekmesine gidin.
2. **DEX Adapter** seçin (ör. Onyx-1 üzerinde `gnoswap` veya `astroswap`).
   - AstroLock, adaptörün zincir üstü kasa adresinin ağ için sabitlenmiş adresle (`pinnedVaults`) eşleştiğini otomatik doğrular.
3. Cüzdanınızda otomatik tespit edilen kilitsiz LP Position NFT'lerinden birini seçin (veya Token ID değerini girin).
4. Kilit stratejisini belirleyin:
   - **Fixed Timelock:** Belirli bir tarih/saate kadar %100 kilitler. Kilit süresi yalnızca uzatılabilir, asla kısaltılamaz.
   - **Perpetual + Cooldown:** Sahibi **Start Unlock Cooldown** (`TriggerInfiniteUnlock`) başlatana kadar kalıcı kilitler; başlatıldığında herkesçe görülebilen bir geri sayım (1 saat – 365 gün) başlar.
5. *(İsteğe bağlı)* Swap ücretlerini hazine veya çoklu imzalı cüzdana yönlendirmek için **Swap Fee Recipient** (`g1...`) adresi girin.
6. Kilit başlığı ve açıklamasını ekleyin, sağdaki **Transaction Manifest** bölümünü doğrulayın ve **Approve & Lock LP Position** butonuna basarak tek atomik `Approve` + `LockLPPosition` işlemini imzalayın.

---

## 5. Kilitliyken Swap Ücretlerini Toplama

1. **Your Locks** sekmesini açın.
2. Aktif bir LP NFT kilidi üzerinde (kilit süresi dolmuş olsa bile veya yalnızca **Fee Recipient Only** olarak atanmış olsanız dahi) **Claim LP Fees** butonuna tıklayın.
3. AstroLock `CollectLPFees(lockID)` çağrısını yürütür:
   - **GnoSwap** havuzlarında biriken token0/token1 ücretleri `r/gnoswap/position.CollectFee(...)` üzerinden çekilir.
   - GnoSwap kendi havuz çekim kesintisini (Onyx-1 üzerinde yaklaşık `%1`) uygular ve yerel GNOT ücretlerini sarılı **`wugnot`** olarak döndürür.
   - Elde edilen net bakiyenin %100'ü doğrudan `FeeRecipient` adresine aktarılır.

> **Önemli Bilgilendirme:** Kilitli GnoSwap LP NFT'leri GnoSwap staking kontratları yerine AstroLock adaptör kasasında tutulduğu için yalnızca havuz swap işlem ücretlerini kazanır; harici GNS emisyon ödülleri birikmez.

---

## 6. GRC-20 Token Kilitleme ve Vesting Yönetimi

1. **Create Lock → GRC-20 Token** (veya **Native GNOT**) sekmesine gidin.
2. Cüzdanınızdaki token çipini seçin veya herhangi bir `grc20reg` yolunu yapıştırın (ör. `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astro_token.ASTRO`). Sembol, ondalık basamak, bakiye ve onay limiti zincirden otomatik çekilir.
3. **Linear Vesting** seçerseniz **Unlock Duration** ve isteğe bağlı **Initial Cliff (Days)** belirleyin. Cliff öncesinde çekilebilir tutar `0`'dır; sonrasında tokenlar `unlockAt` tarihine kadar saniye bazlı doğrusal açılır.
4. **Your Locks → Manage** menüsündeki yönetim araçları:
   - **Extend Unlock Date (`ExtendLock`):** Açılma zamanını ileriye doğru uzatır.
   - **Upgrade to Perpetual (`ConvertToInfiniteLock`):** Kilidi kalıcı + bekleme süreli kilide dönüştürür (geri alınamaz; bekleme süresi kalan kilit süresinden az ve 365 günden fazla olamaz).
   - **Top-Up Principal (`AddGRC20Amount`):** Süresi dolmamış, vesting olmayan ve çekilmemiş bir GRC-20 kilidine ek token ekler.
   - **Split Lock (`SplitGRC20Lock`):** Aktif, vesting olmayan bir GRC-20 kilidinden belirli bir miktarı ayırarak yeni bir alt kasa oluşturur.
   - **Transfer Ownership (`TransferLockOwnership`):** Kilidin sahipliğini devreder. LP kilitlerinde eski ücret yönlendirmesini önlemek için `FeeRecipient` otomatik olarak yeni sahibe sıfırlanır.

---

## 7. Kanıt Doğrulama ve Paylaşma

- **Vault Explorer** üzerinden herhangi bir satıra (veya **Your Locks** içinde **Certificate** butonuna) tıklayarak Locker Realm adresini, tick aralığını, likiditeyi, birikmiş ücretleri ve hasat geçmişini görüntüleyin.
- **Copy Proof** ile özet doğrulama metnini kopyalayın veya **Open on GnoWeb** bağlantısı ile doğrudan Gno.land düğümü tarafından üretilen kalıcı Markdown sertifikasını açın.

---

## 8. Kritik Güvenlik Kuralları

- **Asla Doğrudan Transfer Yapmayın:** LP Position NFT veya GRC-20 tokenlarını kesinlikle doğrudan bir kasa adresine ya da AstroLock realm adresine göndermeyin. `LockLPPosition` / `LockGRC20` dışındaki doğrudan transferler Lock ID üretmez ve kurtarılamaz.
- **Perpetual** kilit yükseltmeleri ve **Transfer Ownership / Üçüncü Taraf Alıcı** adreslerini imzalamadan önce dikkatle doğrulayın; zincir üstünde onaylandıktan sonra geri alınamazlar.
- Bir DEX geçici olarak ücret toplamayı durdurursa ve LP kilidinizin süresi dolduysa, AstroLock V2 kontratları çekim onay penceresinde **Emergency Exit (`WithdrawWithoutFeeClaim`)** seçeneği sunarak NFT'nizi kurtarmanızı sağlar.
