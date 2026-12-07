# AstroLock 用户与项目方指南

欢迎使用 **AstroLock** —— 专为 **Gno.land** 原生构建的去信任、非托管流动性仓位（LP NFT）、GRC-20 代币与原生代币（`ugnot`）时间锁平台。

---

## 1. AstroLock 解决什么问题？

在 Gno.land DEX（例如 **GnoSwap**）上线代币或创建流动性池时，项目方和社区需要公开、不可篡改的链上证明，以确保 LP 流动性或团队/财库代币无法被提前撤出（防 Rug-Pull）。

AstroLock 提供以下核心保障：
- **链上可验证的时间锁：** 资产托管在不可变合约逻辑中，**不存在任何管理员提前解锁或提取后门**——即使是协议部署者也无法提前取出或缩短锁仓周期。
- **锁仓期间持续领取 Swap 手续费：** LP 提供者可随时调用 `CollectLPFees` 领取池内交易手续费，同时保持底层流动性本金锁定。
- **GnoWeb 公开托管证书：** 每笔锁仓都会自动生成可公开查验的 GnoWeb Markdown 证明页面（`:lock/<id>`），并支持 ABCI RPC JSON 实时查询。

---

## 2. 支持锁定的资产类型

| 资产类型 | 合约入口函数 | 说明 |
|---|---|---|
| **DEX LP Position NFT (GRC-721)** | `LockLPPosition` | 通过已审核的 `PositionAdapter` 托管集中流动性 NFT（如 GnoSwap `r/gnoswap/gnft`）。合约自动拒绝已销毁或流动性为 0 的空仓。 |
| **同质化 GRC-20 代币** | `LockGRC20` | 托管在 `grc20reg` 注册的任意代币。支持固定时间锁、带 Cliff 的线性释放 (Vesting)、永久锁 (Perpetual)、追加数量 (Top-Up) 与拆分锁仓 (Split Lock)。 |
| **原生代币 (`ugnot`)** | `LockCoin` | 直接托管随交易发送的 Gno.land 原生币。支持固定时间锁、带 Cliff 线性释放与永久锁。 |

---

## 3. 快速上手与连接钱包

1. 打开 AstroLock，在顶部栏选择目标网络：
   - **Testnet (`onyx-1`)** — Gno.land Onyx 测试网（`https://rpc.onyx.testnets.gno.land:443`）。
   - **Local `gnodev`** — 本地开发测试节点（`http://127.0.0.1:26657`）。
   - **Mainnet (`gnoland-1`)** — Gno.land 主网。
2. 点击右上角 **Connect Adena** 连接 Adena 钱包。
   - 若仅作只读浏览，可点击 **Preview Wallet** 预览状态（无法签名上链）。
   - 如果 Adena 当前所在网络与 AstroLock 不一致，页面顶部会出现红色提示条，点击 **Switch Network** 即可切换。

---

## 4. 锁定 DEX 流动性 (LP Position NFT)

1. 进入 **Create Lock → LP Position NFT**。
2. 选择 **DEX Adapter**（例如 Onyx-1 上的 `gnoswap` 或 `astroswap`）。
   - 前端会自动校验当前 Adapter 的金库地址与网络钉死地址 (`pinnedVaults`) 是否一致。
3. 从自动扫描出的钱包列表中点击您要锁定的 LP Position NFT（或手动输入 Token ID）。
4. 选择解锁策略：
   - **Fixed Timelock（固定时间锁）：** 100% 锁定至设定时间戳，之后仅可延长不可缩短。
   - **Perpetual + Cooldown（永久锁 + 冷却期）：** 永久锁定，直到所有者主动发起 **Start Unlock Cooldown** (`TriggerInfiniteUnlock`)，开启公开退出倒计时（1 小时至 365 天）。
5. *(可选)* 填写 **Swap Fee Recipient**（`g1...` 地址），可将交易手续费定向分发至财库或多签地址，同时所有者保留本金撤回权。
6. 填写证书标题与说明，核对右侧 **Transaction Manifest** 后点击 **Approve & Lock LP Position**，通过 Adena 一次性原子签名 `Approve` + `LockLPPosition`。

---

## 5. 锁仓期间领取 LP Swap 手续费

1. 进入 **Your Locks**。
2. 在任意未提取的 LP NFT 锁仓卡片上（即便已过解锁期，或您仅被设为 **Fee Recipient Only**），点击 **Claim LP Fees**。
3. AstroLock 调用 `CollectLPFees(lockID)`：
   - 对于 **GnoSwap**，合约通过 `r/gnoswap/position.CollectFee(...)` 提取两种代币的手续费。
   - GnoSwap 会扣除池提取费（Onyx-1 上约 `1%`），原生 GNOT 手续费以封装代币 **`wugnot`** 形式返还。
   - 实际到账的 100% 净费用会立即转发至 `FeeRecipient`。

> **激励说明：** 由于 LP NFT 托管在 AstroLock Adapter 金库中而非质押在 GnoSwap 激励合约里，锁仓期间只赚取池内交易 Swap 手续费，不产生额外的 GNS 挖矿排放奖励。

---

## 6. 锁定与管理 GRC-20 代币及线性释放

1. 打开 **Create Lock → GRC-20 Token**（或 **Native GNOT**）。
2. 点击钱包代币徽章，或粘贴任意 `grc20reg` 注册路径（例如 `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astro_token.ASTRO`），系统会自动读取链上符号、精度、余额和授权额度。
3. 在 **Linear Vesting（线性释放）** 模式下，可设置总解锁时长和 **Initial Cliff（悬崖期天数）**；悬崖期前可领取金额为 `0`，之后每秒线性解锁，到期前后均可分次 `Withdraw`。
4. 在 **Your Locks → Manage** 中支持：
   - **Extend Unlock Date (`ExtendLock`)：** 单调延长解锁时间。
   - **Upgrade to Perpetual (`ConvertToInfiniteLock`)：** 不可逆升级为永久锁 + 冷却期（冷却时长须大于等于剩余锁仓时长，最长 365 天）。
   - **Top-Up Principal (`AddGRC20Amount`)：** 向尚未到期且未部分提取的普通 GRC-20 锁仓追加数量。
   - **Split Lock (`SplitGRC20Lock`)：** 从普通 GRC-20 锁仓中拆分出指定数量并创建归属新接收者的子锁仓。
   - **Transfer Ownership (`TransferLockOwnership`)：** 转让锁仓所有权（LP 锁转让后，`FeeRecipient` 会自动重置为新所有者）。

---

## 7. 公开验证与分享锁仓证明

- 在 **Vault Explorer** 点击任意记录（或在 **Your Locks** 点击 **Certificate**），即可查看完整托管详情，包括 Locker Realm 路径、Tick 范围、流动性数值、待领手续费及历史领费记录。
- 点击 **Copy Proof** 复制文本证明，或点击 **Open on GnoWeb** 查看 Gno.land 节点直接渲染的公开链上证书。

---

## 8. 重要安全清单

- **切勿直接转账：** 绝对不要直接向 Escrow Vault 地址或 AstroLock Realm 地址发送 NFT 或 GRC-20 代币。不经过 `LockLPPosition` / `LockGRC20` 入口的直接转账无法生成 Lock ID，资产将无法追回。
- 提交 **Perpetual（永久锁）**、**Transfer Ownership（转让所有权）** 或设置第三方受益人前请务必二次核对地址——链上确认后不可撤回。
- 如到期后遇到外部 DEX 暂停手续费领取，V2 合约在确认弹窗中提供 **Emergency Exit (`WithdrawWithoutFeeClaim`)** 通道，允许跳过领费步骤直接取回 LP NFT。
