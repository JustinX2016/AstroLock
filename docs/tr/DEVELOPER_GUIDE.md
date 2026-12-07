# AstroLock Geliştirici ve DEX Entegrasyon Rehberi

Bu doküman AstroLock V2'nin (`Gno 0.9`) akıllı kontrat mimarisini, özel DEX `PositionAdapter` uygulamasını, kontrat API'lerini, ABCI RPC sorgularını, Adena Wallet entegrasyonunu ve dağıtım iş akışlarını kapsar.

---

## 1. Mimari ve Gno 0.9 Güvenlik Modeli

AstroLock, temel kilit muhasebesini (`locker`) DEX'e özgü NFT saklama ve ücret toplama mantığından (`PositionAdapter` realmleri) ortak tip paketi (`types`) aracılığıyla ayırır.

### Çekirdek Paketler
- **`gno.land/p/astrolock/types`** (Onyx: `astrolock_types`): `AssetKind`, `LockStatus`, `PositionMeta`, `PositionAdapter` arayüzü, `ValidateAdapterID`, `ValidateText`, `EscapeJSON` ve `TruncateTitle`.
- **`gno.land/r/astrolock/locker`** (Onyx: `astrolock`): Gözetimsiz kasa defteri, AVL indeks ağaçları (`locks`, `ownerLocks`, `assetLocks`, `activeLPPositions`, `adapters`, `pendingAdapters`), `MsgCall` fonksiyonları, `vm/qeval` JSON sorguları ve GnoWeb `Render`.
- **Adapter Realmleri** (`gnoswap_adapter` / `gnoswap_bridge`, `mockdex` / `astroswap`): GRC-721 LP NFT'lerini kendi `vaultAddr = cur.Address()` adreslerinde tutar ve yalnızca `lockerAddr` üzerinden gelen `cross(cur)` çağrılarına yanıt verir.

### Temel V2 Güvenlik Değişmezleri (Invariants)
1. **Capability Güvenli Çapraz Realm Çağrıları:** `locker`, adaptörlerde durum değiştiren metodları asla kendi `cur` yetkisini devretmeden `cross(cur)` ile çağırır. Adaptörler mutlaka `cur.Previous().Address() == lockerAddr` kontrolü uygular.
2. **Sabitlenmiş Adaptör Yönetişimi:** `ProposeAdapter` statik `pendingAdapterRecord` anlık görüntüsü (`vaultAddr`, `collectionPath`, `dexName`) kaydeder. V2 `ApproveAdapter(cur, adapterID, expectedVault, expectedCollection)` birebir eşleşme doğrulamadan kalıcı ve üzerine yazılamayan `adapters` yuvasını etkinleştirmez.
3. **Fail-Closed Bakiye Farkı ile Ücret Aktarımı (`CollectFees`):** Adaptörler DEX ücret hasadı öncesi ve sonrası `tok.BalanceOf(vaultAddr)` ölçümü yapar; `delta >= netReturned` ve `RealmTeller(0, cur).Transfer(0, cur, recipient, delta)` başarısını zorunlu kılar.
4. **Standart GRC-20 Teller ve Delta Ölçümü:** `LockGRC20` tokenları yalnızca `grc20reg` üzerinden çözer ve transfer ücretli tokenlara karşı ön/son kasa bakiye farkını kaydeder.
5. **Sıkı `OriginSend` Koruması:** Ödeme kabul etmeyen tüm çağrılar `requireNoOriginSend()` uygular. `LockCoin` yalnızca doğrudan EOA (`cur.Previous().IsUserCall()`) çağrılarını kabul eder ve fazla `ugnot` protokol ücretini otomatik iade eder.
6. **Monotonik Zamanlama & Acil Çıkış:** `ExtendLock` hiçbir zaman `unlockAt` değerini azaltamaz; `WithdrawWithoutFeeClaim` ise harici DEX ücret toplamayı durdurursa V2 sahiplerine NFT kurtarma imkânı tanır.

---

## 2. Ağ ve Paket Referansı

| Ağ | Chain ID | Locker Paketi | Durum Notu |
|---|---|---|---|
| **Onyx Testnet** | `onyx-1` | `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolock` | Zincirde canlı V1 realmleri (`gnoswap_bridge`, `astroswap`, `astro_token`). V2 kaynak kodları `deploy/onyx/` içindedir. |
| **Yerel `gnodev`** | `dev` | `gno.land/r/astrolock/locker` | `contracts/gno.land/r/astrolock/mockdex` + `types` kullanır. |
| **Mainnet** | `gnoland-1` | `gno.land/r/astrolock/locker` | `deploy/gnoswap-adapter/` ile üretim hedefi. |

### Onyx-1 Sabitlenmiş Kasa Adresleri (Pinned Vaults)
- `gnoswap` (`gno.land/r/gnoswap/gnft`): `g13cll657z83684w2458gv7ha0wgkjl82v93qed4`
- `astroswap`: `g1nksw459xj98x6w9k78hts6rhhdlk0ru7lx32k8`

---

## 3. Özel Bir DEX `PositionAdapter` Uygulaması

Gno.land üzerindeki herhangi bir GRC-721 LP DEX protokolü `types.PositionAdapter` arayüzünü uygulayarak entegre olabilir:

```go
type PositionAdapter interface {
	DEXName() string
	CollectionPath() string
	VaultAddress() address
	OwnerOf(tokenID string) (address, error)
	TransferIn(cur realm, from address, tokenID string) error
	TransferOut(cur realm, to address, tokenID string) error
	CollectFees(cur realm, tokenID string, recipient address) (string, error)
	PositionInfo(tokenID string) PositionMeta
}
```

### Zorunlu Güvenlik Kontrol Listesi
1. **Çağrı Sahibi Koruması:** `TransferIn`, `TransferOut` ve `CollectFees` girişlerinde `cur.Previous().Address() == lockerAddr` şartını zorunlu kılın.
2. **Yakılmış / Boş LP Reddi:** `TransferIn` içinde pozisyonun yakılmadığını ve `liquidity > 0` olduğunu doğrulayın.
3. **Hedef Adres Kontrolü:** `TransferOut` ve `CollectFees` içinde geçersiz adresleri, `vaultAddr` ve `lockerAddr` adreslerini reddedin.
4. **Sıkı Bakiye Farkı Muhasebesi:** `CollectFees` içinde `grc20reg.Get` ile havuz tokenlarını çözün, önce/sonra `vaultAddr` bakiyelerini ölçün ve net farkın %100'ünü `recipient` adresine aktarın (0/0 durumda `"0"` döndürün).
5. **`init` İçinde Öneri Gönderimi:** `init(cur realm)` içinde `locker.ProposeAdapter(cross(cur), AdapterID, instance)` çağırın.

Tam referans örnekleri için [`deploy/gnoswap-adapter/.../adapter.gno`](../../deploy/gnoswap-adapter/gno.land/r/astrolock/gnoswap_adapter/adapter.gno) ve [`deploy/onyx/.../bridge.gno`](../../deploy/onyx/gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/gnoswap_bridge/bridge.gno) dosyalarına bakın.

### Önerilen Adaptörü Onaylama (V2 Yönetici)
```bash
gnokey maketx call \
  -pkgpath "gno.land/r/astrolock/locker" \
  -func "ApproveAdapter" \
  -args "gnoswap" \
  -args "<EXPECTED_VAULT_ADDR>" \
  -args "gno.land/r/gnoswap/gnft" \
  -gas-fee 1000000ugnot -gas-wanted 10000000 \
  -broadcast -chainid <chain_id> -remote <rpc_url> <admin_key>
```

---

## 4. Locker Akıllı Kontrat API Referansı

### Durum Değiştiren Çağrılar (`vm.m_call`)
| Fonksiyon | Başlıca Parametreler | Notlar |
|---|---|---|
| `LockLPPosition` | `adapterID, tokenID, unlockTimestamp, infiniteLock, cooldownSeconds, feeRecipient, title, description` | Yakılmış/boş pozisyonları ve çift kilitlemeyi reddeder. |
| `LockGRC20` | `tokenKey, amount, unlockTimestamp, isVesting, cliffTimestamp, infiniteLock, cooldownSeconds, beneficiary, title, description` | Token kontratında önceden `realmAddr` için `Approve` gerektirir. |
| `LockCoin` | `unlockTimestamp, isVesting, cliffTimestamp, infiniteLock, cooldownSeconds, beneficiary, title, description` | `IsUserCall()` ve `--send` gerektirir. |
| `CollectLPFees` | `lockID` | `Owner` veya `FeeRecipient` tarafından çağrılabilir. |
| `Withdraw` / `WithdrawWithoutFeeClaim` | `lockID` | Açılan bakiyeyi çeker; V2 LP acil çıkışını içerir. |
| `ExtendLock` | `lockID, newUnlockTimestamp` | Yalnızca ileriye doğru uzatma. |
| `ConvertToInfiniteLock` / `TriggerInfiniteUnlock` / `CancelInfiniteUnlock` | `lockID[, cooldownSeconds]` | Kalıcı kilit ve 1 saat–365 gün arası bekleme süresi yönetimi. |
| `AddGRC20Amount` / `SplitGRC20Lock` | `lockID, ...` | Aktif, süresi dolmamış, vesting olmayan GRC-20 kilitleri için. |
| `SetFeeRecipient` / `TransferLockOwnership` | `lockID, addr` | Ücret alıcısını günceller (V2 önce mevcut ücretleri aktarır) veya sahipliği devreder. |
| `ProposeLockOwnershipTransfer` / `AcceptLockOwnership` | `lockID[, newOwner]` | *(V2)* 2 adımlı güvenli sahiplik devri. |

### Salt Okunur Sorgular (`vm/qeval`) ve GnoWeb Rotaları (`vm/qrender`)
- `GetOverviewJSON()`, `GetLocksJSON(offset, limit, filterKind, filterStatus)`, `GetLockJSON(lockID)`
- `GetLocksByOwnerPaginatedJSON(ownerAddr, offset, limit)`, `GetLocksByAssetPaginatedJSON(assetPath, offset, limit)`
- `GetAdaptersJSON()`, `GetPendingAdaptersJSON()`
- GnoWeb yolları: `:`, `:adapters`, `:lock/<id>`, `:owner/<g1...>`, `:api/overview`, `:api/locks`

---

## 5. Frontend ve Cüzdan Entegrasyon Notları

- Sayfalama, Go dizge kaçış çözümü ve GnoSwap NFT keşfi için [`frontend/src/lib/gnoRpc.ts`](../../frontend/src/lib/gnoRpc.ts) yardımcılarını kullanın.
- `grc20reg` anahtarlarından paket yolu çıkarırken `gno.land` önekini bozmayan `extractPkgPathFromTokenKey()` fonksiyonunu ([`frontend/src/lib/format.ts`](../../frontend/src/lib/format.ts)) kullanın.
- Adena imzalamalarında `executeAdenaMessages(..., { expectedChainId, expectedCaller })` geçirerek zincir/hesap uyumsuzluklarını imza öncesi engelleyin.

---

## 6. Yerel Geliştirme ve Testler

```powershell
# 1. $GNOROOT bağımlılıklarını eşitle ve 12 kontrat testini çalıştır
.\scripts\test-contracts.ps1

# 2. Yerel gnodev düğümünü başlat (RPC :26657, GnoWeb :8888)
.\scripts\start-gnodev.ps1

# 3. Frontend geliştirme sunucusu & üretim derlemesi
cd frontend
npm install
npm run dev
npm run build
```
