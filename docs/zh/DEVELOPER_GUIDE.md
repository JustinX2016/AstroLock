# AstroLock 开发者与 DEX 集成指南

本文档面向 Gno.land 智能合约开发者、DEX 构建者与前端/运维工程师，详细说明 AstroLock V2（`Gno 0.9`）的跨合约安全架构、`PositionAdapter` 接入规范、完整合约接口、ABCI RPC 查询与 Adena Wallet 签名集成。

---

## 1. 架构与 Gno 0.9 安全模型

AstroLock 通过共享类型包 `types` 将核心锁仓账本（`locker`）与不同 DEX 的 NFT 托管及领费逻辑（`PositionAdapter` Realms）解耦。

### 核心包结构
- **`gno.land/p/astrolock/types`**（Onyx：`astrolock_types`）：定义 `AssetKind`、`LockStatus`、`PositionMeta`、`PositionAdapter` 接口，以及 `ValidateAdapterID`、`ValidateText`、`EscapeJSON`、`TruncateTitle`。
- **`gno.land/r/astrolock/locker`**（Onyx：`astrolock`）：非托管托管账本、AVL 索引树（`locks`、`ownerLocks`、`assetLocks`、`activeLPPositions`、`adapters`、`pendingAdapters`）、`MsgCall` 操作方法、`vm/qeval` JSON 查询与 GnoWeb `Render`。
- **Adapter Realms**（如 `gnoswap_adapter` / `gnoswap_bridge`、`mockdex` / `astroswap`）：各自以 `vaultAddr = cur.Address()` 独立保管 GRC-721 LP NFT，并仅响应来自 `lockerAddr` 的 `cross(cur)` 调用。

### V2 核心安全不变量
1. **Capability 安全的跨合约调用：** `locker` 仅通过 `cross(cur)` 调用 Adapter，绝不向下游泄漏自身的 `cur` realm capability。所有 Adapter 状态修改函数强制断言 `cur.Previous().Address() == lockerAddr`。
2. **钉死地址的 Adapter 治理：** `ProposeAdapter` 静态快照 `vaultAddr` 与 `collectionPath`；V2 `ApproveAdapter(cur, adapterID, expectedVault, expectedCollection)` 校验三者完全匹配后方写入不可覆盖的 `adapters` 树。
3. **Fail-Closed 余额增量领费 (`CollectFees`)：** Adapter 在调用 DEX 领费前/后分别读取 `tok.BalanceOf(vaultAddr)`，严格校验证明 `delta >= netReturned` 并通过 `tok.RealmTeller(0, cur).Transfer(0, cur, recipient, delta)` 转出 100% 净收益；如代币缺失或转账失败直接 `panic`。
4. **规范 GRC-20 Teller 与增量记账：** `LockGRC20` 仅从 `grc20reg` 解析代币，通过 `RealmTeller` 执行转账并以实际前后余额差额入账（兼容带转账手续费代币）。
5. **严格的 Native Coin 边界：** 非付费方法强制 `requireNoOriginSend()`；`LockCoin` 强制 `cur.Previous().IsUserCall()` 并通过 `banker.NewBanker(banker.BankerTypeOriginSend, cur)` 自动退还多余协议费 `ugnot`。
6. **时间单调性与 V2 紧急出口：** `ExtendLock` 只允许增大 `unlockAt`；`WithdrawWithoutFeeClaim` 允许 LP 所有者在 DEX 暂停领费时绕过 `CollectFees` 安全赎回过期 NFT。

---

## 2. 网络与部署路径参考

| 网络 | Chain ID | Locker Package 路径 | 说明 |
|---|---|---|---|
| **Onyx 测试网** | `onyx-1` | `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolock` | 链上现运行 V1（`gnoswap_bridge`、`astroswap`、`astro_token`）；V2 源码位于 `deploy/onyx/`。 |
| **本地 `gnodev`** | `dev` | `gno.land/r/astrolock/locker` | 配合 `contracts/gno.land/r/astrolock/mockdex` + `types`。 |
| **Gno 主网** | `gnoland-1` | `gno.land/r/astrolock/locker` | 生产部署目标，配套 `deploy/gnoswap-adapter/`。 |

### Onyx-1 已验证的钉死金库地址 (Pinned Vaults)
- `gnoswap` (`gno.land/r/gnoswap/gnft`)：`g13cll657z83684w2458gv7ha0wgkjl82v93qed4`
- `astroswap`：`g1nksw459xj98x6w9k78hts6rhhdlk0ru7lx32k8`

---

## 3. 为新 DEX 实现自定义 `PositionAdapter`

任何支持 GRC-721 LP 仓位 NFT 的 DEX 只需实现 `types.PositionAdapter` 接口即可接入 AstroLock：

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

### 必查安全清单
1. **调用方鉴权：** 在 `TransferIn`、`TransferOut`、`CollectFees` 开头校验 `cur.Previous().Address() == lockerAddr`。
2. **禁止空仓/已销毁 NFT：** `TransferIn` 中必须验证仓位未被 burn 且 `liquidity > 0`。
3. **目标地址校验：** `TransferOut` 与 `CollectFees` 必须拒绝无效地址、`vaultAddr` 及 `lockerAddr`。
4. **严格的余额增量转发：** `CollectFees` 需使用 `grc20reg.Get` 解析池代币，对比调用前后 `vaultAddr` 余额差并 100% 转给 `recipient`（双零手续费时返回 `"0"`）。
5. **`init` 自动提案：** 在 `init(cur realm)` 调用 `locker.ProposeAdapter(cross(cur), AdapterID, instance)`。

完整生产级模板请参考 [`deploy/gnoswap-adapter/.../adapter.gno`](../../deploy/gnoswap-adapter/gno.land/r/astrolock/gnoswap_adapter/adapter.gno) 与 [`deploy/onyx/.../bridge.gno`](../../deploy/onyx/gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/gnoswap_bridge/bridge.gno)。

### 管理员批准 Adapter (V2 三参数)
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

## 4. Locker 核心合约 API 参考

### 状态修改入口 (`vm.m_call`)
| 函数 | 主要参数 | 说明 |
|---|---|---|
| `LockLPPosition` | `adapterID, tokenID, unlockTimestamp, infiniteLock, cooldownSeconds, feeRecipient, title, description` | 校验非空/未销毁仓位并防重锁定。 |
| `LockGRC20` | `tokenKey, amount, unlockTimestamp, isVesting, cliffTimestamp, infiniteLock, cooldownSeconds, beneficiary, title, description` | 需提前在代币合约对 `realmAddr` 执行 `Approve`。 |
| `LockCoin` | `unlockTimestamp, isVesting, cliffTimestamp, infiniteLock, cooldownSeconds, beneficiary, title, description` | 必须为 EOA 直接调用并附带 `--send`。 |
| `CollectLPFees` | `lockID` | `Owner` 或 `FeeRecipient` 均可随时调用。 |
| `Withdraw` / `WithdrawWithoutFeeClaim` | `lockID` | 赎回解锁本金或已释放份额；V2 提供跳过领费的紧急出口。 |
| `ExtendLock` | `lockID, newUnlockTimestamp` | 仅允许严格向后延期。 |
| `ConvertToInfiniteLock` / `TriggerInfiniteUnlock` / `CancelInfiniteUnlock` | `lockID[, cooldownSeconds]` | 永久锁升级及公开冷却倒计时（1 小时–365 天）。 |
| `AddGRC20Amount` / `SplitGRC20Lock` | `lockID, ...` | 仅限活跃、未到期、非 Vesting、未提取的 GRC-20 锁仓。 |
| `SetFeeRecipient` / `TransferLockOwnership` | `lockID, addr` | 修改费用接收地址（V2 自动结算历史未领费用）或转让所有权。 |
| `ProposeLockOwnershipTransfer` / `AcceptLockOwnership` | `lockID[, newOwner]` | *(V2)* 两步式安全所有权移交。 |

### 只读查询 (`vm/qeval`) 与 GnoWeb 路由 (`vm/qrender`)
- `GetOverviewJSON()`、`GetLocksJSON(offset, limit, filterKind, filterStatus)`、`GetLockJSON(lockID)`
- `GetLocksByOwnerPaginatedJSON(ownerAddr, offset, limit)`、`GetLocksByAssetPaginatedJSON(assetPath, offset, limit)`
- `GetAdaptersJSON()`、`GetPendingAdaptersJSON()`
- GnoWeb 路径：`:`、`:adapters`、`:lock/<id>`、`:owner/<g1...>`、`:api/overview`、`:api/locks`

---

## 5. 前端 RPC 与 Adena Wallet 集成要点

- 使用 [`frontend/src/lib/gnoRpc.ts`](../../frontend/src/lib/gnoRpc.ts) 中的 `fetchOverview`、`fetchAllLocks`、`fetchGnoSwapUserPositions` 进行分页查询与完整的 Go 字符串转义解码。
- 解析 `grc20reg` Token Key 包路径时请务必使用 `extractPkgPathFromTokenKey()`（位于 [`frontend/src/lib/format.ts`](../../frontend/src/lib/format.ts)），切勿使用 `.split('.')[0]`（会导致 `gno.land` 被误截断为 `gno`）。
- 签名请使用 `executeAdenaMessages(..., { expectedChainId, expectedCaller })` 自动阻止网络不匹配或切换账号误签。

---

## 6. 本地测试与开发命令

```powershell
# 1. 同步 $GNOROOT 依赖并运行全部 12 项智能合约测试
.\scripts\test-contracts.ps1

# 2. 启动本地 gnodev（RPC :26657，GnoWeb :8888）
.\scripts\start-gnodev.ps1

# 3. 启动前端与构建检查
cd frontend
npm install
npm run dev
npm run build
```
