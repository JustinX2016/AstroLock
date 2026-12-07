# AstroLock — Liquidity & Token Time-Locker on Gno.land

**AstroLock** is a trustless, non-custodial Liquidity Pool & Token Locker dApp built natively for **Gno.land** (`Gno 0.9`), purpose-built for **GnoSwap** (concentrated-liquidity GRC-721 Position NFTs) as well as any Gno.land AMM DEX (GRC-721 or GRC-20 LP tokens).

---

## Key Features (Gno.land / GnoSwap Native)

| Capability | AstroLock (Gno.land) |
|---|---|
| **DEX Liquidity Locking** | **GnoSwap & AMM GRC-721 LP Position NFTs** (via pluggable `PositionAdapter`) **+ Fungible GRC-20 LP Tokens** |
| **Earn Rewards While Locked** | **Claim LP swap fees anytime (`CollectLPFees`)** to any designated `FeeRecipient` without touching locked liquidity |
| **Perpetual Lock + Cooldown** | **`InfiniteLock` + public cooldown (`TriggerInfiniteUnlock` / `CancelInfiniteUnlock`)** with on-chain event alerts |
| **Token & Team Vesting** | **GRC-20 (`grc20reg`) & Native `ugnot` Locker** with cliff unlocks, 128-bit overflow-safe linear vesting, **Top-Up**, and **Split Lock** |
| **Lock Transfers & Extensions** | **`TransferLockOwnership`**, strictly monotonic **`ExtendLock`**, and **`ConvertToInfiniteLock`** |
| **Public Proof & Verification** | **React Web3 dApp (Adena Wallet)** **+** verifiable on-chain **GnoWeb Markdown Certificates** (`/r/astrolock/locker:lock/<id>`) |
| **Security Invariant** | **Zero admin withdrawal backdoor** — even the deployer cannot unlock, shorten, or access user funds |

---

## Documentation

- **In-App Docs:** Open the **Docs** tab inside the AstroLock web dApp (interactive **EN / VI / 中文 / TR** language switcher, live network endpoints, user walkthroughs, and copyable Gno / Adena / CLI snippets).

| Language | User & Founder Guide | Developer & DEX Integration Guide |
|---|---|---|
| **English** | [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | [docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md) |
| **简体中文 (Chinese)** | [docs/zh/USER_GUIDE.md](docs/zh/USER_GUIDE.md) | [docs/zh/DEVELOPER_GUIDE.md](docs/zh/DEVELOPER_GUIDE.md) |
| **Türkçe (Turkish)** | [docs/tr/USER_GUIDE.md](docs/tr/USER_GUIDE.md) | [docs/tr/DEVELOPER_GUIDE.md](docs/tr/DEVELOPER_GUIDE.md) |

---

## Repository Structure

```text
AstroLock/
├── contracts/                                     # Gno 0.9 workspace (V2 local & unit tests)
│   └── gno.land/
│       ├── p/astrolock/types/                     # Shared lock types, PositionAdapter interface, UTF-8/JSON validators
│       └── r/astrolock/
│           ├── locker/                            # Core AstroLock V2 Locker Realm (LP NFT, GRC-20, Coin, JSON RPC + GnoWeb Render)
│           └── mockdex/                           # Local GnoSwap-compatible Position GNFT + GRC-20 tokens for gnodev
├── deploy/
│   ├── gnoswap-adapter/                           # Mainnet/standard V2 GnoSwap adapter package
│   └── onyx/                                      # Onyx-1 (p/nt/*, r/nt/*) V2 deployment packages (locker, types, gnoswap_bridge)
├── docs/
│   ├── USER_GUIDE.md                              # English user & founder manual
│   ├── DEVELOPER_GUIDE.md                         # English developer & DEX integration reference
│   ├── zh/                                        # 简体中文文档 (USER_GUIDE.md, DEVELOPER_GUIDE.md)
│   └── tr/                                        # Türkçe dokümantasyon (USER_GUIDE.md, DEVELOPER_GUIDE.md)
├── frontend/                                      # React 19 + TypeScript + Vite dApp (Vault Explorer, Lock Wizard, Docs, Sandbox)
└── scripts/
    ├── sync-gno-deps.ps1                          # Syncs $GNOROOT/examples deps locally for offline `gno test`
    ├── test-contracts.ps1                         # Runs all 12 Gno smart contract unit & integration tests
    ├── start-gnodev.ps1                           # Launches local gnodev (RPC :26657, GnoWeb :8888) with AstroLock realms
    └── deploy-testnet.ps1                         # Deploys AstroLock packages via gnokey to onyx-1 / gnoland-1
```

---

## Quick Start

### 1. Run Gno Smart Contract Tests
```powershell
.\scripts\test-contracts.ps1
```

### 2. Start Local Gno.land Node (`gnodev`)
```powershell
.\scripts\start-gnodev.ps1
```
- Local RPC: `http://127.0.0.1:26657`
- On-Chain GnoWeb Explorer: `http://127.0.0.1:8888/r/astrolock/locker`

Activate the local GnoSwap adapter (`mockdex` proposes itself during `init`) using the V2 pinned 3-arg signature:
```powershell
gnokey maketx call -pkgpath "gno.land/r/astrolock/locker" -func "ApproveAdapter" -args "gnoswap" -args "<VAULT_ADDR>" -args "gno.land/r/astrolock/mockdex" -gas-fee 1000000ugnot -gas-wanted 5000000 -broadcast -chainid dev -remote http://127.0.0.1:26657 test1
```

### 3. Run the AstroLock Web dApp
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.
- If `gnodev` is running locally, AstroLock connects automatically in **Live RPC** mode (using Adena Wallet for atomic 1-tx `Approve + Lock`).
- Without a local node or Adena Wallet, switch to **Sandbox** mode + **Demo Account** to test every flow interactively in the browser.

---

## Deploying to Gno.land Testnet (`onyx-1`) or Mainnet (`gnoland-1`)

```powershell
# Deploy core types + locker (+ GnoSwap production adapter when r/gnoswap/* is live on target chain)
.\scripts\deploy-testnet.ps1 -KeyName <your-gnokey-name> -ChainId onyx-1 -Remote https://rpc.onyx.testnets.gno.land:443 -DeployGnoSwapAdapter
```

## Security Architecture Notes (Gno 0.9)
- **Capability-Safe Cross-Realm Calls:** `locker` invokes `PositionAdapter` state-mutating methods exclusively via `cross(cur)`, never exposing its own `cur` realm capability. Each adapter verifies `cur.Previous().Address() == lockerAddr`.
- **Canonical GRC-20 Tellers:** Fungible locks resolve tokens via `grc20reg` and use canonical `token.RealmTeller(0, cur)` while measuring exact pre/post balance deltas (safe against fee-on-transfer tokens).
- **Direct EOA Guard for Native Coins:** `LockCoin` strictly enforces `cur.Previous().IsUserCall()` before reading `unsafe.OriginSend()`.
- **No Early Unlock Backdoor:** Admin functions are strictly limited to `ApproveAdapter` / `RegisterAdapter`, `SetProtocolFee` (hard-capped at 10 GNOT), and `TransferAdmin`.
