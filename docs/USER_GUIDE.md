# AstroLock User & Project Founder Guide

Welcome to **AstroLock** — a trustless, non-custodial Liquidity Position (LP NFT), GRC-20 Token, and Native Coin (`ugnot`) time-locker built natively for **Gno.land**.

---

## 1. What Problem Does AstroLock Solve?

When launching a token or liquidity pool on a Gno.land DEX (such as **GnoSwap**), communities need verifiable proof that LP positions and team/treasury allocations cannot be rugged or withdrawn prematurely.

AstroLock provides:
- **Verifiable On-Chain Time Locks:** Assets are held by immutable realm logic with **zero admin withdrawal backdoors** — even the protocol deployer cannot unlock, shorten, or access user funds.
- **Swap Fee Harvesting While Locked:** LP providers keep collecting trading fees (`CollectLPFees`) anytime while their underlying liquidity remains locked.
- **Public GnoWeb Custody Certificates:** Every lock automatically renders an immutable on-chain proof page on GnoWeb (`:lock/<id>`) as well as JSON metadata queryable via ABCI RPC.

---

## 2. Supported Asset Classes

| Asset Class | Contract Method | Description |
|---|---|---|
| **DEX LP Position NFT (GRC-721)** | `LockLPPosition` | Escrows concentrated liquidity NFTs (e.g. GnoSwap `r/gnoswap/gnft`) via an approved `PositionAdapter`. Burned or zero-liquidity positions are rejected. |
| **Fungible GRC-20 Tokens** | `LockGRC20` | Escrows any token registered in `grc20reg`. Supports Fixed Timelock, Linear Vesting with Cliff, Perpetual Lock, Top-Up, and Split Lock. |
| **Native Coins (`ugnot`)** | `LockCoin` | Escrows native Gno.land coins directly attached to a transaction. Supports Fixed Timelock, Linear Vesting with Cliff, and Perpetual Lock. |

---

## 3. Getting Started

### Connecting Your Wallet
1. Open AstroLock and select your target network in the top header:
   - **Testnet (`onyx-1`)** — Live Gno.land Onyx testnet (`https://rpc.onyx.testnets.gno.land:443`).
   - **Local `gnodev`** — Local development node (`http://127.0.0.1:26657`).
   - **Mainnet (`gnoland-1`)** — Gno.land mainnet.
2. Click **Connect Adena** in the header and approve the connection in Adena Wallet.
   - If you want to browse balances and lock state without signing transactions, choose **Preview Wallet** (read-only mode).
   - If Adena is on a different chain than AstroLock, use the red **Switch Network** banner before signing.

---

## 4. Locking DEX Liquidity (LP Position NFT)

1. Navigate to **Create Lock → LP Position NFT**.
2. Select your **DEX Adapter** (e.g., `gnoswap` for GnoSwap or `astroswap` on Onyx-1).
   - AstroLock automatically verifies that the adapter's on-chain vault matches the pinned vault address configured for that network.
3. Pick an unlocked LP Position NFT detected in your wallet (or type the Token ID).
4. Choose a lock schedule:
   - **Fixed Timelock:** 100% locked until a preset duration or custom future UTC/local timestamp. Unlock dates can only be extended, never shortened.
   - **Perpetual + Cooldown:** Permanently locked until you explicitly call **Start Unlock Cooldown** (`TriggerInfiniteUnlock`), which begins a mandatory public countdown notice (between 1 hour and 365 days).
5. *(Optional)* Enter a **Swap Fee Recipient** address (`g1...`) to route trading fees to a treasury or multisig while the owner retains principal withdrawal rights.
6. Enter a clear **Vault Title** and optional description, verify the **Transaction Manifest**, and click **Approve & Lock LP Position**.
   - Adena signs a single atomic transaction containing `Approve(vaultAddress, tokenId)` + `LockLPPosition(...)`.

---

## 5. Harvesting LP Swap Fees While Locked

1. Open **Your Locks**.
2. On any active LP NFT vault (even if it has passed its unlock date or if you are designated solely as **Fee Recipient Only**), click **Claim LP Fees**.
3. AstroLock invokes `CollectLPFees(lockID)`:
   - For **GnoSwap**, accrued token0/token1 fees are harvested via `r/gnoswap/position.CollectFee(...)`.
   - GnoSwap applies its pool withdrawal fee (~1% / configurable `bps` on `r/gnoswap/pool`) and returns native GNOT fees as wrapped **`wugnot`**.
   - 100% of the net harvested tokens are forwarded immediately to `FeeRecipient`.

> **Important Note on Incentives:** Locked GnoSwap LP Position NFTs are held in AstroLock's escrow adapter rather than GnoSwap staking contracts, so they earn DEX swap fees only — external GNS emission rewards are not accrued while locked.

---

## 6. Locking & Managing GRC-20 Tokens / Vesting

1. Navigate to **Create Lock → GRC-20 Token** (or **Native GNOT**).
2. Pick a token chip from your wallet or paste any `grc20reg` key (e.g., `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astro_token.ASTRO`). AstroLock resolves on-chain symbol, decimals, balance, and allowance automatically.
3. Choose **Fixed Timelock**, **Perpetual + Cooldown**, or **Linear Vesting**:
   - **Linear Vesting:** Set **Unlock Duration** and optional **Initial Cliff (Days)**. Before the cliff timestamp, claimable balance is `0`. After the cliff, tokens unlock linearly per second until `unlockAt` (you can call `Withdraw` repeatedly to claim vested tranches).
4. Manage existing locks in **Your Locks → Manage**:
   - **Extend Unlock Date (`ExtendLock`):** Monotonically pushes `unlockAt` further into the future.
   - **Upgrade to Perpetual (`ConvertToInfiniteLock`):** Irreversibly converts a fixed lock to Perpetual + Cooldown (cooldown must be `>=` remaining lock time, max 365 days).
   - **Top-Up Principal (`AddGRC20Amount`):** Adds more tokens to an active non-vesting, non-expired, unwithdrawn GRC-20 lock.
   - **Split Lock (`SplitGRC20Lock`):** Carves part of an active non-vesting GRC-20 lock into a new vault (for example, to distribute team allocations).
   - **Transfer Ownership (`TransferLockOwnership`):** Transfers custody to a new owner. On LP locks, `FeeRecipient` automatically resets to the new owner to prevent stale fee routing.

---

## 7. Verifying & Sharing Proof

- Click any lock row in **Vault Explorer** (or **Certificate** in **Your Locks**) to inspect:
  - Locker Realm path, Asset path, Owner, Creator, Fee Recipient, and Unlock timestamp.
  - Concentrated LP pool pair, tick range `[-887220, 887220]`, liquidity, unclaimed swap fees, and harvest history.
- Click **Copy Proof** to copy a formatted verification block or **Open on GnoWeb** to view the trustless on-chain Markdown certificate rendered directly by the Gno.land node.

---

## 8. Critical Safety Checklist

- **Never send LP Position NFTs or GRC-20 tokens directly** to a vault address or the AstroLock realm address (`g1...`). Assets sent directly outside `LockLPPosition` / `LockGRC20` cannot be tracked or withdrawn.
- Always double-check **Perpetual** locks and **3rd-party Beneficiary / Transfer Ownership** addresses — both actions are irreversible once confirmed on-chain.
- If a DEX temporarily halts fee collection when an LP lock expires, AstroLock V2 contracts provide **Emergency Exit (`WithdrawWithoutFeeClaim`)** in the withdrawal confirmation dialog so you can still rescue your NFT.
