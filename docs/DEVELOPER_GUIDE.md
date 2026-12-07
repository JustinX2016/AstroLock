# AstroLock Developer & DEX Integration Guide

This guide covers AstroLock's Gno 0.9 smart contract architecture, custom DEX `PositionAdapter` implementation, contract APIs, ABCI RPC queries, Adena Wallet integration, and deployment workflows.

---

## 1. Architecture & Gno 0.9 Security Model

AstroLock separates core lock accounting (`locker`) from DEX-specific NFT custody & fee harvesting (`PositionAdapter` realms) via a shared interface package (`types`).

### Core Packages
- **`gno.land/p/astrolock/types`** (Onyx: `astrolock_types`): `AssetKind`, `LockStatus`, `PositionMeta`, `PositionAdapter` interface, `ValidateAdapterID`, `ValidateText`, `EscapeJSON`, `TruncateTitle`.
- **`gno.land/r/astrolock/locker`** (Onyx: `astrolock`): Non-custodial escrow ledger, AVL indices (`locks`, `ownerLocks`, `assetLocks`, `activeLPPositions`, `adapters`, `pendingAdapters`), `MsgCall` actions, JSON `vm/qeval` queries, and GnoWeb `Render`.
- **Adapter Realms** (e.g., `gnoswap_adapter` / `gnoswap_bridge`, `mockdex` / `astroswap`): Hold escrowed GRC-721 LP NFTs at their own `vaultAddr = cur.Address()` and expose fee harvesting to `locker`.

### Key V2 Security Invariants
1. **Capability-Safe Cross-Realm Calls:** `locker` calls adapter mutating methods using `cross(cur)` without ever handing its own `cur` capability down. Adapters strictly check `cur.Previous().Address() == lockerAddr`.
2. **Pinned Adapter Governance:** `ProposeAdapter` stores a static `pendingAdapterRecord` snapshot (`vaultAddr`, `collectionPath`, `dexName`). `ApproveAdapter(cur, adapterID, expectedVault, expectedCollection)` verifies exact equality before activating an immutable slot (`adapters` entries cannot be overwritten).
3. **Fail-Closed Balance-Delta Forwarding (`CollectFees`):** Adapters measure `tok.BalanceOf(vaultAddr)` before and after calling the DEX's fee-collection entrypoint and verify both `delta >= netReturned` and successful `RealmTeller(0, cur).Transfer(0, cur, recipient, delta)`.
4. **Canonical GRC-20 Tellers & Delta Measurement:** `LockGRC20` resolves tokens exclusively from `grc20reg`, invokes `token.RealmTeller(0, cur).TransferFrom`, and credits exact post-minus-pre vault balance deltas.
5. **No `OriginSend` Misuse:** Non-payable functions enforce `requireNoOriginSend()`. Payable functions (`LockCoin`, `CollectProtocolFee`) consume coins via `banker.NewBanker(banker.BankerTypeOriginSend, cur)`, refund excess `ugnot` to `caller`, and enforce `cur.Previous().IsUserCall()` on `LockCoin`.
6. **Monotonic Schedules & Escape Hatch:** `ExtendLock` never decreases `unlockAt`; `WithdrawWithoutFeeClaim` lets V2 LP owners reclaim expired NFTs even if the external DEX pauses fee collection.

---

## 2. Deployed Network & Package Reference

| Network | Chain ID | Locker Package | Live Notes |
|---|---|---|---|
| **Onyx Testnet** | `onyx-1` | `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolock` | Live V1 deployed realms (`gnoswap_bridge`, `astroswap`, `astro_token`). V2 sources live in `deploy/onyx/`. |
| **Local `gnodev`** | `dev` | `gno.land/r/astrolock/locker` | Uses `contracts/gno.land/r/astrolock/mockdex` + `types`. |
| **Mainnet** | `gnoland-1` | `gno.land/r/astrolock/locker` | Target production deployment (`deploy/gnoswap-adapter/`). |

### Onyx-1 Pinned Escrow Vaults (Verified)
- `gnoswap` (`gno.land/r/gnoswap/gnft`): `g13cll657z83684w2458gv7ha0wgkjl82v93qed4`
- `astroswap`: `g1nksw459xj98x6w9k78hts6rhhdlk0ru7lx32k8`

---

## 3. Implementing a Custom DEX `PositionAdapter`

Any GnoSwap-compatible or GRC-721 LP DEX on Gno.land can integrate with AstroLock by implementing `types.PositionAdapter`:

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

### Mandatory Implementation Checklist
1. **Caller Guard:** On `TransferIn`, `TransferOut`, and `CollectFees`, panic unless `cur.Previous().Address() == lockerAddr`.
2. **Burned / Empty LP Rejection:** In `TransferIn`, panic if the position is burned or has `liquidity == "0"`.
3. **Destination Guard:** In `TransferOut` and `CollectFees`, reject invalid addresses (`!addr.IsValid()`), `vaultAddr`, and `lockerAddr`.
4. **Strict Fee Delta Accounting:** In `CollectFees`, query pool tokens via `grc20reg.Get`, record `before := tok.BalanceOf(vaultAddr)`, harvest DEX fees, record `after := tok.BalanceOf(vaultAddr)`, verify `delta := after - before`, and transfer 100% of `delta` to `recipient` (return `"0"` when both deltas are `0`).
5. **Register Proposal in `init`:** Call `locker.ProposeAdapter(cross(cur), AdapterID, instance)` during realm `init(cur realm)`.

See [`deploy/gnoswap-adapter/gno.land/r/astrolock/gnoswap_adapter/adapter.gno`](../deploy/gnoswap-adapter/gno.land/r/astrolock/gnoswap_adapter/adapter.gno) and [`deploy/onyx/.../gnoswap_bridge/bridge.gno`](../deploy/onyx/gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/gnoswap_bridge/bridge.gno) for complete reference implementations.

### Approving a Proposed Adapter (Admin)
On **V2** locker realms, admins pin the expected vault address and GRC-721 collection path:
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

## 4. Locker Smart Contract API Reference

### Mutating Entrypoints (`vm.m_call`)
| Function | Key Parameters | Notes |
|---|---|---|
| `LockLPPosition` | `adapterID, tokenID, unlockTimestamp, infiniteLock, cooldownSeconds, feeRecipient, title, description` | Rejects burned/0-liquidity positions & active duplicates. Sends protocol fee if `lockFeeUgnot > 0`. |
| `LockGRC20` | `tokenKey, amount, unlockTimestamp, isVesting, cliffTimestamp, infiniteLock, cooldownSeconds, beneficiary, title, description` | Requires prior `Approve(realmAddr, amount)` on token realm. |
| `LockCoin` | `unlockTimestamp, isVesting, cliffTimestamp, infiniteLock, cooldownSeconds, beneficiary, title, description` | Requires `cur.Previous().IsUserCall()` and attached coins via `--send`. |
| `CollectLPFees` | `lockID` | Callable by `Owner` or `FeeRecipient`. |
| `Withdraw` | `lockID` | Claims unlocked principal or vested tranche; LP locks flush pending fees first. |
| `WithdrawWithoutFeeClaim` | `lockID` | *(V2)* Owner-only escape hatch returning LP NFT without calling adapter `CollectFees`. |
| `ExtendLock` | `lockID, newUnlockTimestamp` | Strictly monotonic (`newUnlockTimestamp > UnlockAt`). |
| `ConvertToInfiniteLock` | `lockID, cooldownSeconds` | Permanent upgrade (`cooldownSeconds >= remaining` and `1h..365d`). |
| `TriggerInfiniteUnlock` | `lockID` | Starts public cooldown countdown (`UnlockAt = now + CooldownSeconds`). |
| `CancelInfiniteUnlock` | `lockID` | Restores active `StatusInfinite` before withdrawal. |
| `AddGRC20Amount` | `lockID, additionalAmount` | Active non-vesting, unwithdrawn, non-expired GRC-20 locks only. |
| `SplitGRC20Lock` | `lockID, splitAmount, newOwner, newUnlockTimestamp` | Carves `splitAmount` into a child vault with `ParentLockID`. |
| `SetFeeRecipient` | `lockID, newRecipient` | *(V2)* Auto-flushes existing fees to previous recipient before updating. |
| `TransferLockOwnership` | `lockID, newOwner` | Transfers ownership and resets `FeeRecipient = newOwner`. |
| `ProposeLockOwnershipTransfer` / `AcceptLockOwnership` / `CancelLockOwnershipTransfer` | `lockID[, newOwner]` | *(V2)* Safe 2-step ownership handoff. |

### Read Queries (`vm/qeval`)
- `GetOverviewJSON()` → `contractVersion`, `realmPath`, `realmAddress`, `admin`, `pendingAdmin`, `feeCollector`, `lockFeeUgnot`, `totalProtocolFeesUgnot`, `chainTime`, `totalLocks`, `activeLocks`, breakdown counters.
- `GetLocksJSON(offset, limit, filterKind, filterStatus)` → `{ total, chainTime, items }`.
- `GetLockJSON(lockID)` → single vault JSON (`safePositionInfo` protects against external adapter panics).
- `GetLocksByOwnerPaginatedJSON(ownerAddr, offset, limit)` & `GetLocksByAssetPaginatedJSON(assetPath, offset, limit)`.
- `GetAdaptersJSON()` & `GetPendingAdaptersJSON()`.

### GnoWeb Markdown Routes (`vm/qrender`)
- `:` (Home explorer), `:adapters`, `:lock/<id>`, `:owner/<g1...>`, `:api/overview`, `:api/locks`.

### Emitted Events
`AstroLockCreated`, `AstroLockExtended`, `AstroLockAmountAdded`, `AstroLockSplit`, `AstroLockOwnershipTransfer`, `AstroLockOwnershipProposed`, `AstroLockOwnershipCancelled`, `AstroLockFeeRecipientSet`, `AstroLockLPFeesCollected`, `AstroLockInfiniteConverted`, `AstroLockInfiniteTriggered`, `AstroLockInfiniteCancelled`, `AstroLockWithdrawn`, `AstroLockMetadataUpdated`, `AstroLockAdapterProposed`, `AstroLockAdapterRegistered`, `AstroLockAdapterRejected`, `AstroLockProtocolFeeUpdated`, `AstroLockAdminTransferProposed`, `AstroLockAdminTransferAccepted`, `AstroLockAdminTransferCancelled`.

---

## 5. Frontend & Wallet Integration

### Querying Tendermint ABCI (`vm/qeval`)
```ts
// Helpers in frontend/src/lib/gnoRpc.ts handle base64 encoding and full Go string literal unescaping
const overview = await fetchOverview(network);
const allLocks = await fetchAllLocks(network, 500);
const userPositions = await fetchGnoSwapUserPositions(network, userAddress);
```

### Atomic 1-Transaction Adena Signing
Use `executeAdenaMessages` from `frontend/src/lib/adena.ts` with explicit `expectedChainId` and `expectedCaller` guards so wallet account/network switches are caught pre-signature:

```ts
await executeAdenaMessages(
  [
    buildVmCall(caller, 'gno.land/r/gnoswap/gnft', 'Approve', [pinnedVaultAddr, tokenId]),
    buildVmCall(caller, lockerPkgPath, 'LockLPPosition', [
      'gnoswap',
      tokenId,
      String(unlockTimestamp),
      'false',
      '0',
      feeRecipient,
      title,
      description,
    ], lockFeeUgnot > 0 ? `${lockFeeUgnot}ugnot` : ''),
  ],
  {
    memo: 'AstroLock: Approve & Lock LP',
    expectedChainId: network.chainId,
    expectedCaller: caller,
  },
);
```

> **Note:** When extracting package paths from `grc20reg` keys (e.g., `gno.land/r/gnoland/wugnot.wugnot`), always use `extractPkgPathFromTokenKey()` from `frontend/src/lib/format.ts` (never `.split('.')[0]`, which truncates `gno.land`).

---

## 6. Local Development & Testing

```powershell
# 1. Sync $GNOROOT dependencies & run all 12 contract unit/integration tests
.\scripts\test-contracts.ps1

# 2. Launch local gnodev with AstroLock + mockdex realms (:26657 RPC, :8888 GnoWeb)
.\scripts\start-gnodev.ps1

# 3. Approve local mockdex adapter (V2 3-arg signature)
gnokey maketx call -pkgpath "gno.land/r/astrolock/locker" -func "ApproveAdapter" -args "gnoswap" -args "<MOCKDEX_VAULT_ADDR>" -args "gno.land/r/astrolock/mockdex" -gas-fee 1000000ugnot -gas-wanted 5000000 -broadcast -chainid dev -remote http://127.0.0.1:26657 test1

# 4. Run frontend dev server & build checks
cd frontend
npm install
npm run dev
npm run build
```
