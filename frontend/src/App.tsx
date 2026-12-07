import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import {
  buildVmCall,
  connectAdena,
  executeAdenaMessages,
  isAdenaInstalled,
  switchAdenaNetwork,
  type AdenaVmCallMessage,
} from './lib/adena';
import { extractPkgPathFromTokenKey } from './lib/format';
import {
  fetchAdapters,
  fetchAllLocks,
  fetchDEXPools,
  fetchGnoSwapUserPositions,
  fetchGnoSwapWithdrawalFeeBps,
  fetchLocksByOwner,
  fetchOverview,
  fetchPendingAdapters,
  fetchUserMockPositions,
  fetchUserMockTokens,
} from './lib/gnoRpc';
import {
  createInitialSandboxLocks,
  DEMO_REALM_ADDRESS,
  DEMO_WALLET_ADDRESS,
  deriveSandboxOverview,
  SANDBOX_ADAPTERS,
  SANDBOX_POOLS,
  SANDBOX_WALLET_POSITIONS,
  SANDBOX_WALLET_TOKENS,
} from './lib/mockData';
import { DEFAULT_NETWORK } from './lib/networks';
import type {
  ActiveTab,
  AssetKind,
  DEXAdapterInfo,
  DEXPoolInfo,
  GnoNetwork,
  LockItem,
  OverviewStats,
  WalletGRC20Token,
  WalletPositionNFT,
} from './types/astrolock';
import { AdaptersView } from './components/AdaptersView';
import { DocsView } from './components/DocsView';
import { ExplorerView } from './components/ExplorerView';
import { Header } from './components/Header';
import { LockDetailModal } from './components/LockDetailModal';
import { LockWizard, type CreateLockPayload } from './components/LockWizard';
import { MyLocksView } from './components/MyLocksView';
import { Sidebar } from './components/Sidebar';
import { StatsBanner } from './components/StatsBanner';

interface Toast {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('explorer');
  const [createInitialKind, setCreateInitialKind] = useState<AssetKind>('lp_nft');
  const [network, setNetwork] = useState<GnoNetwork>(DEFAULT_NETWORK);
  const [mode, setMode] = useState<'live' | 'sandbox'>('live');
  const [rpcConnected, setRpcConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sandboxNoticeDismissed, setSandboxNoticeDismissed] = useState(false);

  // Wallet
  const [walletAddress, setWalletAddress] = useState<string>('');
  const [walletKind, setWalletKind] = useState<'adena' | 'demo' | null>(null);
  const [adenaChainId, setAdenaChainId] = useState<string>('');

  // Live chain state
  const [liveOverview, setLiveOverview] = useState<OverviewStats | null>(null);
  const [liveLocks, setLiveLocks] = useState<LockItem[]>([]);
  const [liveOwnerLocks, setLiveOwnerLocks] = useState<LockItem[]>([]);
  const [liveAdapters, setLiveAdapters] = useState<DEXAdapterInfo[]>([]);
  const [livePendingAdapters, setLivePendingAdapters] = useState<DEXAdapterInfo[]>([]);
  const [livePools, setLivePools] = useState<DEXPoolInfo[]>([]);
  const [livePositions, setLivePositions] = useState<WalletPositionNFT[]>([]);
  const [liveTokens, setLiveTokens] = useState<WalletGRC20Token[]>([]);
  const [gnoswapWithdrawalFeeBps, setGnoswapWithdrawalFeeBps] = useState<number>(100);

  // Interactive sandbox state
  const [sandboxLocks, setSandboxLocks] = useState<LockItem[]>(() => createInitialSandboxLocks());
  const [sandboxPositions, setSandboxPositions] = useState<WalletPositionNFT[]>(
    () => SANDBOX_WALLET_POSITIONS,
  );
  const [sandboxTokens, setSandboxTokens] = useState<WalletGRC20Token[]>(
    () => SANDBOX_WALLET_TOKENS,
  );
  const [sandboxNextPosId, setSandboxNextPosId] = useState(601);

  const [localNow, setLocalNow] = useState(() => Math.floor(Date.now() / 1000));
  const [chainOffset, setChainOffset] = useState<number>(0);
  const nowUnix = localNow + chainOffset;
  const [inspectedLockId, setInspectedLockId] = useState<number | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const requestIdRef = useRef(0);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const notify = useCallback((kind: Toast['kind'], text: string) => {
    setToast({ id: Date.now(), kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  useEffect(() => {
    const id = setInterval(() => setLocalNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (walletKind !== 'adena' || !window.adena?.On) return;
    const syncAdena = async () => {
      try {
        const res = await window.adena?.GetAccount();
        if (res?.data?.address) {
          setWalletAddress(res.data.address);
          setAdenaChainId(res.data.chainId || '');
        }
      } catch {
        // ignore listener sync errors
      }
    };
    window.adena.On('changedAccount', () => {
      void syncAdena();
    });
    window.adena.On('changedNetwork', (chain: string) => {
      if (chain) setAdenaChainId(chain);
      void syncAdena();
    });
  }, [walletKind]);

  const refreshLiveState = useCallback(
    async (targetNet: GnoNetwork, autoFallback = false, preserveSandbox = false) => {
      const reqId = ++requestIdRef.current;
      setLoading(true);
      try {
        const [ov, lockRes, adp, pending, pools, feeBps] = await Promise.all([
          fetchOverview(targetNet),
          fetchAllLocks(targetNet, 500),
          fetchAdapters(targetNet),
          fetchPendingAdapters(targetNet).catch(() => []),
          fetchDEXPools(targetNet).catch(() => []),
          fetchGnoSwapWithdrawalFeeBps(targetNet).catch(() => 100),
        ]);
        if (reqId !== requestIdRef.current) return;

        setLiveOverview(ov);
        setLiveLocks(lockRes.items);
        setLiveAdapters(adp);
        setLivePendingAdapters(pending);
        setLivePools(pools);
        setGnoswapWithdrawalFeeBps(feeBps);
        setRpcConnected(true);
        if (lockRes.chainTime > 0) {
          setChainOffset(lockRes.chainTime - Math.floor(Date.now() / 1000));
        } else if (ov.chainTime > 0) {
          setChainOffset(ov.chainTime - Math.floor(Date.now() / 1000));
        }
        if (!preserveSandbox) {
          setMode('live');
        }

        if (walletAddress) {
          const activeRealmAddr = ov.realmAddress || DEMO_REALM_ADDRESS;
          const [ownerLocks, mockPos, gnoPos, toks] = await Promise.all([
            fetchLocksByOwner(targetNet, walletAddress),
            fetchUserMockPositions(targetNet, walletAddress),
            fetchGnoSwapUserPositions(targetNet, walletAddress),
            fetchUserMockTokens(targetNet, walletAddress, activeRealmAddr),
          ]);
          if (reqId !== requestIdRef.current) return;

          const mergedPosMap = new Map<string, WalletPositionNFT>();
          for (const p of mockPos) mergedPosMap.set(p.tokenId, p);
          for (const p of gnoPos) mergedPosMap.set(p.tokenId, p);

          setLiveOwnerLocks(ownerLocks);
          setLivePositions(Array.from(mergedPosMap.values()));
          setLiveTokens(toks);
        } else {
          setLiveOwnerLocks([]);
          setLivePositions([]);
          setLiveTokens([]);
        }
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        setRpcConnected(false);
        if (autoFallback) {
          setMode('sandbox');
        } else {
          notify(
            'error',
            `Unable to reach AstroLock on ${targetNet.name}: ${(err as Error).message}`,
          );
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [walletAddress, notify],
  );

  useEffect(() => {
    refreshLiveState(network, true, modeRef.current === 'sandbox');
  }, [network, refreshLiveState]);

  const handleConnectAdena = async () => {
    if (!isAdenaInstalled()) {
      notify(
        'error',
        'Adena Wallet extension not found. Install Adena Wallet, or click "Preview Wallet" to inspect read-only.',
      );
      return;
    }
    try {
      const acc = await connectAdena();
      await switchAdenaNetwork(network.chainId);
      const latest = await window.adena?.GetAccount().catch(() => null);
      setAdenaChainId(latest?.data?.chainId || acc.chainId || '');
      setWalletAddress(acc.address);
      setWalletKind('adena');
      notify('success', `Connected Adena: ${acc.address}`);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleConnectDemo = () => {
    setWalletAddress(DEMO_WALLET_ADDRESS);
    setWalletKind('demo');
    setAdenaChainId('');
    notify('info', `Previewing wallet ${DEMO_WALLET_ADDRESS.slice(0, 10)}...${DEMO_WALLET_ADDRESS.slice(-5)}`);
  };

  const handleDisconnect = () => {
    setWalletAddress('');
    setWalletKind(null);
    setAdenaChainId('');
    setLivePositions([]);
    setLiveTokens([]);
    setLiveOwnerLocks([]);
  };

  const isLive = mode === 'live' && rpcConnected;
  const locks = useMemo(() => {
    if (!isLive) return sandboxLocks;
    if (liveOwnerLocks.length === 0) return liveLocks;
    const seen = new Set(liveLocks.map((l) => l.id));
    const extras = liveOwnerLocks.filter((l) => !seen.has(l.id));
    return [...liveLocks, ...extras];
  }, [isLive, liveLocks, liveOwnerLocks, sandboxLocks]);

  const overview = useMemo(
    () => (isLive && liveOverview ? liveOverview : deriveSandboxOverview(sandboxLocks)),
    [isLive, liveOverview, sandboxLocks],
  );
  const adapters = isLive ? liveAdapters : SANDBOX_ADAPTERS;
  const pendingAdapters = isLive ? livePendingAdapters : [];
  const pools = isLive ? livePools : SANDBOX_POOLS;
  const walletPositions = isLive ? livePositions : sandboxPositions;
  const walletTokens = isLive ? liveTokens : sandboxTokens;
  const realmAddress = overview.realmAddress || DEMO_REALM_ADDRESS;
  const isAdmin = Boolean(walletAddress && overview.admin && walletAddress === overview.admin);
  const contractVersion = overview.contractVersion ?? 1;

  const inspectedLock = useMemo(
    () =>
      inspectedLockId === null
        ? null
        : locks.find((l) => l.id === inspectedLockId) || null,
    [inspectedLockId, locks],
  );

  const chainMismatch = Boolean(
    walletKind === 'adena' && adenaChainId && adenaChainId !== network.chainId,
  );

  const myLocksCount = useMemo(
    () =>
      walletAddress
        ? locks.filter(
            (l) =>
              l.owner === walletAddress ||
              (l.kind === 'lp_nft' && l.feeRecipient === walletAddress),
          ).length
        : 0,
    [locks, walletAddress],
  );

  const openCreateLock = (kind: AssetKind = 'lp_nft') => {
    setCreateInitialKind(kind);
    setActiveTab('create-lock');
  };

  // ---------------------------------------------------------------------------
  // Action Dispatchers
  // ---------------------------------------------------------------------------

  const execAdena = useCallback(
    (messages: AdenaVmCallMessage[], memo: string) =>
      executeAdenaMessages(messages, {
        memo,
        expectedChainId: network.chainId,
        expectedCaller: walletAddress,
      }),
    [network.chainId, walletAddress],
  );

  const handleSubmitLock = async (payload: CreateLockPayload) => {
    if (isLive) {
      if (walletKind !== 'adena') {
        notify('info', 'Connect Adena Wallet to broadcast real transactions, or switch to Sandbox mode to simulate.');
        return;
      }
      try {
        await execAdena(payload.messages, `AstroLock: ${payload.title}`);
        notify('success', `Vault lock confirmed on ${network.name}.`);
        await refreshLiveState(network, false);
        setActiveTab('my-locks');
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    const now = nowUnix;
    const nextId = Math.max(0, ...sandboxLocks.map((l) => l.id)) + 1;
    const chosenAdapter = adapters.find((a) => a.id === payload.adapterId) || adapters[0];
    const newLock: LockItem = {
      id: nextId,
      kind: payload.kind,
      status: payload.infiniteLock ? 'infinite' : 'locked',
      owner: payload.kind === 'lp_nft' ? walletAddress : payload.beneficiaryOrFeeRecipient,
      creator: walletAddress,
      feeRecipient: payload.beneficiaryOrFeeRecipient,
      adapterId: payload.adapterId || '',
      assetPath:
        payload.kind === 'lp_nft'
          ? chosenAdapter?.collectionPath || network.gnoswapGnftPkgPath
          : payload.tokenKey || 'ugnot',
      tokenId: payload.tokenId || '',
      tokenName: payload.tokenName || 'Locked Asset',
      tokenSymbol: payload.tokenSymbol || 'LP',
      tokenDecimals: payload.tokenDecimals ?? 6,
      amount: payload.amountRaw || '1',
      withdrawnAmount: '0',
      vestedAmount: '0',
      claimableAmount: '0',
      remainingAmount: payload.amountRaw || '1',
      createdAt: now,
      startTime: now,
      cliffTime: payload.cliffTimestamp,
      unlockAt: payload.infiniteLock ? 0 : payload.unlockTimestamp,
      isVesting: payload.isVesting,
      infiniteLock: payload.infiniteLock,
      cooldownSeconds: payload.cooldownSeconds,
      cooldownTriggeredAt: 0,
      withdrawn: false,
      withdrawnAt: 0,
      feeClaimCount: 0,
      lastFeeClaimedAt: 0,
      lastFeeSummary: '',
      title: payload.title,
      description: payload.description,
      parentLockId: 0,
      position:
        payload.kind === 'lp_nft'
          ? {
              dexName: chosenAdapter?.dexName || 'AstroSwap DEX',
              poolName: payload.positionSnapshot?.poolName || `LP Position #${payload.tokenId}`,
              poolKey: payload.positionSnapshot?.poolKey || `pool:${payload.tokenId}`,
              token0: payload.positionSnapshot?.token0 || 'wugnot',
              token1: payload.positionSnapshot?.token1 || 'ASTRO',
              feeTier: payload.positionSnapshot?.feeTier || '0.3%',
              tickLower: payload.positionSnapshot?.tickLower ?? -887220,
              tickUpper: payload.positionSnapshot?.tickUpper ?? 887220,
              liquidity: payload.positionSnapshot?.liquidity || '500000000',
              unclaimed0: payload.positionSnapshot?.unclaimed0 || '12500 wugnot',
              unclaimed1: payload.positionSnapshot?.unclaimed1 || '450000 ASTRO',
            }
          : null,
    };

    setSandboxLocks((prev) => [newLock, ...prev]);
    if (payload.kind === 'lp_nft' && payload.tokenId) {
      setSandboxPositions((prev) => prev.filter((p) => p.tokenId !== payload.tokenId));
    }
    if (payload.kind === 'grc20' && payload.tokenKey && payload.amountRaw) {
      setSandboxTokens((prev) =>
        prev.map((t) =>
          t.key === payload.tokenKey
            ? { ...t, balance: String(Math.max(0, Number(t.balance) - Number(payload.amountRaw))) }
            : t,
        ),
      );
    }

    notify('success', `Vault #${nextId} created in Sandbox mode.`);
    setActiveTab('my-locks');
  };

  const guardPreviewWrite = () => {
    if (isLive && walletKind !== 'adena') {
      notify('info', 'Connect Adena Wallet to sign live on-chain transactions on ' + network.name + '.');
      return true;
    }
    return false;
  };

  const handleCollectFees = async (lock: LockItem) => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        await execAdena(
          [buildVmCall(walletAddress, network.lockerPkgPath, 'CollectLPFees', [String(lock.id)])],
          `AstroLock Collect LP Fees #${lock.id}`,
        );
        notify('success', `Harvested LP swap fees from Vault #${lock.id}.`);
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    const summary = lock.position
      ? `${lock.position.unclaimed0} + ${lock.position.unclaimed1}`
      : '12500 wugnot + 450000 ASTRO';
    setSandboxLocks((prev) =>
      prev.map((l) =>
        l.id === lock.id
          ? {
              ...l,
              feeClaimCount: l.feeClaimCount + 1,
              lastFeeClaimedAt: nowUnix,
              lastFeeSummary: summary,
              position: l.position
                ? { ...l.position, unclaimed0: `0 ${l.position.token0}`, unclaimed1: `0 ${l.position.token1}` }
                : null,
            }
          : l,
      ),
    );
    notify('success', `Claimed ${summary} while LP remains locked.`);
  };

  const handleWithdraw = async (lock: LockItem) => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        await execAdena(
          [buildVmCall(walletAddress, network.lockerPkgPath, 'Withdraw', [String(lock.id)])],
          `AstroLock Withdraw #${lock.id}`,
        );
        notify('success', `Withdrew unlocked balance from Vault #${lock.id}.`);
        await refreshLiveState(network, false);
      } catch (err) {
        const msg = (err as Error).message;
        notify(
          'error',
          lock.kind === 'lp_nft' && contractVersion >= 2
            ? `${msg} (If DEX fee collection is halted, use Emergency Exit in Your Locks.)`
            : msg,
        );
      }
      return;
    }

    setSandboxLocks((prev) =>
      prev.map((l) => {
        if (l.id !== lock.id) return l;
        const claim = Number(l.claimableAmount || l.remainingAmount);
        const newWithdrawn = Number(l.withdrawnAmount) + claim;
        const fully = newWithdrawn >= Number(l.amount);
        return {
          ...l,
          withdrawnAmount: String(newWithdrawn),
          claimableAmount: '0',
          remainingAmount: String(Math.max(0, Number(l.amount) - newWithdrawn)),
          withdrawn: fully,
          withdrawnAt: fully ? nowUnix : 0,
          status: fully ? 'withdrawn' : l.status,
        };
      }),
    );
    notify('success', `Withdrew unlocked balance from Vault #${lock.id}.`);
  };

  const handleWithdrawWithoutFeeClaim = async (lock: LockItem) => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        await execAdena(
          [
            buildVmCall(walletAddress, network.lockerPkgPath, 'WithdrawWithoutFeeClaim', [
              String(lock.id),
            ]),
          ],
          `AstroLock Emergency Withdraw #${lock.id}`,
        );
        notify('success', `Withdrew LP Position from Vault #${lock.id} without fee claim.`);
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }
    await handleWithdraw(lock);
  };

  const handleExtend = async (lock: LockItem, newUnlockUnix: number) => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        await execAdena(
          [buildVmCall(walletAddress, network.lockerPkgPath, 'ExtendLock', [String(lock.id), String(newUnlockUnix)])],
          `AstroLock Extend #${lock.id}`,
        );
        notify('success', `Extended Vault #${lock.id}.`);
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    setSandboxLocks((prev) =>
      prev.map((l) => (l.id === lock.id ? { ...l, unlockAt: newUnlockUnix, status: 'locked' } : l)),
    );
    notify('success', `Extended Vault #${lock.id}.`);
  };

  const handleConvertToInfinite = async (lock: LockItem, cooldownSeconds: number) => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        await execAdena(
          [
            buildVmCall(walletAddress, network.lockerPkgPath, 'ConvertToInfiniteLock', [
              String(lock.id),
              String(cooldownSeconds),
            ]),
          ],
          `AstroLock Perpetual Upgrade #${lock.id}`,
        );
        notify('success', `Upgraded Vault #${lock.id} to Perpetual lock.`);
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    setSandboxLocks((prev) =>
      prev.map((l) =>
        l.id === lock.id
          ? { ...l, infiniteLock: true, cooldownSeconds, cooldownTriggeredAt: 0, unlockAt: 0, status: 'infinite' }
          : l,
      ),
    );
    notify('success', `Upgraded Vault #${lock.id} to Perpetual lock.`);
  };

  const handleTriggerInfiniteUnlock = async (lock: LockItem) => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        await execAdena(
          [buildVmCall(walletAddress, network.lockerPkgPath, 'TriggerInfiniteUnlock', [String(lock.id)])],
          `AstroLock Trigger Cooldown #${lock.id}`,
        );
        notify('info', `Public cooldown countdown initiated for Vault #${lock.id}.`);
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    const unlockAt = nowUnix + lock.cooldownSeconds;
    setSandboxLocks((prev) =>
      prev.map((l) =>
        l.id === lock.id ? { ...l, cooldownTriggeredAt: nowUnix, unlockAt, status: 'cooldown' } : l,
      ),
    );
    notify('info', `Public cooldown countdown initiated for Vault #${lock.id}.`);
  };

  const handleCancelInfiniteUnlock = async (lock: LockItem) => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        await execAdena(
          [buildVmCall(walletAddress, network.lockerPkgPath, 'CancelInfiniteUnlock', [String(lock.id)])],
          `AstroLock Cancel Cooldown #${lock.id}`,
        );
        notify('success', `Cooldown cancelled — Vault #${lock.id} restored to Perpetual lock.`);
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    setSandboxLocks((prev) =>
      prev.map((l) =>
        l.id === lock.id ? { ...l, cooldownTriggeredAt: 0, unlockAt: 0, status: 'infinite' } : l,
      ),
    );
    notify('success', `Cooldown cancelled — Vault #${lock.id} restored to Perpetual lock.`);
  };

  const handleTransferOwnership = async (lock: LockItem, newOwner: string) => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        await execAdena(
          [buildVmCall(walletAddress, network.lockerPkgPath, 'TransferLockOwnership', [String(lock.id), newOwner])],
          `AstroLock Transfer Ownership #${lock.id}`,
        );
        notify('success', `Transferred Vault #${lock.id} ownership.`);
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    setSandboxLocks((prev) =>
      prev.map((l) =>
        l.id === lock.id
          ? { ...l, owner: newOwner, feeRecipient: newOwner }
          : l,
      ),
    );
    notify('success', `Transferred Vault #${lock.id} ownership.`);
  };

  const handleSetFeeRecipient = async (lock: LockItem, newRecipient: string) => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        await execAdena(
          [buildVmCall(walletAddress, network.lockerPkgPath, 'SetFeeRecipient', [String(lock.id), newRecipient])],
          `AstroLock Set Fee Recipient #${lock.id}`,
        );
        notify('success', `Updated swap fee recipient for Vault #${lock.id}.`);
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    setSandboxLocks((prev) =>
      prev.map((l) => (l.id === lock.id ? { ...l, feeRecipient: newRecipient } : l)),
    );
    notify('success', `Updated swap fee recipient for Vault #${lock.id}.`);
  };

  const handleTopUpGRC20 = async (lock: LockItem, additionalRaw: string) => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        const tok = liveTokens.find((t) => t.key === lock.assetPath);
        const approvePkg =
          network.id === 'dev' && tok ? network.mockDexPkgPath : extractPkgPathFromTokenKey(lock.assetPath);
        const approveFn = tok?.approveFunc || 'Approve';
        await execAdena(
          [
            buildVmCall(walletAddress, approvePkg, approveFn, [realmAddress, additionalRaw]),
            buildVmCall(walletAddress, network.lockerPkgPath, 'AddGRC20Amount', [String(lock.id), additionalRaw]),
          ],
          `AstroLock Top-Up #${lock.id}`,
        );
        notify('success', `Topped up Vault #${lock.id}.`);
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    setSandboxLocks((prev) =>
      prev.map((l) =>
        l.id === lock.id
          ? {
              ...l,
              amount: String(BigInt(l.amount) + BigInt(additionalRaw)),
              remainingAmount: String(BigInt(l.remainingAmount) + BigInt(additionalRaw)),
            }
          : l,
      ),
    );
    notify('success', `Topped up Vault #${lock.id}.`);
  };

  const handleSplitGRC20 = async (
    lock: LockItem,
    splitRaw: string,
    newOwner: string,
    newUnlockUnix: number,
  ) => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        await execAdena(
          [
            buildVmCall(walletAddress, network.lockerPkgPath, 'SplitGRC20Lock', [
              String(lock.id),
              splitRaw,
              newOwner,
              String(newUnlockUnix),
            ]),
          ],
          `AstroLock Split #${lock.id}`,
        );
        notify('success', `Split Vault #${lock.id}.`);
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    const splitBi = BigInt(splitRaw);
    if (splitBi <= 0n || splitBi >= BigInt(lock.remainingAmount || lock.amount)) {
      notify('error', 'Split amount must be strictly less than locked principal.');
      return;
    }
    const childId = Math.max(0, ...sandboxLocks.map((l) => l.id)) + 1;
    const child: LockItem = {
      ...lock,
      id: childId,
      owner: newOwner,
      feeRecipient: newOwner,
      amount: splitRaw,
      remainingAmount: splitRaw,
      unlockAt: newUnlockUnix,
      title: `${lock.title} (Split)`,
      parentLockId: lock.id,
    };
    setSandboxLocks((prev) => [
      child,
      ...prev.map((l) =>
        l.id === lock.id
          ? {
              ...l,
              amount: String(BigInt(l.amount) - splitBi),
              remainingAmount: String(BigInt(l.remainingAmount) - splitBi),
            }
          : l,
      ),
    ]);
    notify('success', `Split Vault #${lock.id} → Vault #${childId}.`);
  };

  const handleApproveAdapter = async (adapter: DEXAdapterInfo) => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        const args =
          contractVersion >= 2
            ? [adapter.id, adapter.vaultAddress, adapter.collectionPath]
            : [adapter.id];
        await execAdena(
          [buildVmCall(walletAddress, network.lockerPkgPath, 'ApproveAdapter', args)],
          `Approve DEX Adapter ${adapter.id}`,
        );
        notify('success', `Approved adapter '${adapter.id}'.`);
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }
    notify('info', `Adapter '${adapter.id}' is already active in Sandbox mode.`);
  };

  const handleMintSamplePosition = async () => {
    if (isLive) {
      if (walletKind !== 'adena' || network.id !== 'dev' || !network.mockDexPkgPath) {
        notify('info', 'Sample LP NFT minting is only available in local gnodev or Sandbox mode.');
        return;
      }
      try {
        await execAdena(
          [
            buildVmCall(walletAddress, network.mockDexPkgPath, 'MintPosition', [
              'GNOT',
              'GNS',
              '0.3%',
              '-887220',
              '887220',
              '50000000000',
            ]),
          ],
          'Mint Sample LP Position',
        );
        notify('success', 'Minted sample LP Position NFT.');
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    const tid = String(sandboxNextPosId);
    setSandboxNextPosId((n) => n + 1);
    setSandboxPositions((prev) => [
      {
        tokenId: tid,
        poolName: 'wugnot / ASTRO (0.3%)',
        poolKey: SANDBOX_POOLS[0].key,
        token0: 'wugnot',
        token1: 'ASTRO',
        feeTier: '0.3%',
        tickLower: -887220,
        tickUpper: 887220,
        liquidity: '650000000',
        unclaimed0: '15000 wugnot',
        unclaimed1: '720000 ASTRO',
      },
      ...prev,
    ]);
    notify('success', `Minted LP Position NFT #${tid} in Sandbox mode.`);
  };

  const handleFaucetTokens = async () => {
    if (guardPreviewWrite()) return;
    if (isLive) {
      try {
        if (network.id === 'onyx-1') {
          const astroPkg = network.lockerPkgPath.replace(/\/astrolock$/, '/astro_token');
          await execAdena(
            [buildVmCall(walletAddress, astroPkg, 'Faucet', [])],
            'Faucet 10,000 ASTRO on Onyx-1',
          );
          notify('success', 'Minted 10,000 ASTRO on Onyx-1 testnet.');
          await refreshLiveState(network, false);
          return;
        }
        if (network.mockDexPkgPath) {
          await execAdena(
            [buildVmCall(walletAddress, network.mockDexPkgPath, 'FaucetTokens', [])],
            'Faucet Test Tokens',
          );
          notify('success', 'Minted test tokens on local gnodev.');
          await refreshLiveState(network, false);
          return;
        }
        notify('info', 'No testnet faucet is configured for this network.');
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    setSandboxTokens((prev) =>
      prev.map((t) => ({ ...t, balance: String(BigInt(t.balance) + 10_000_000_000n) })),
    );
    notify('success', 'Credited test tokens in Sandbox mode.');
  };

  const handleAccrueFees = async () => {
    if (isLive) {
      if (walletKind !== 'adena' || network.id !== 'dev' || !network.mockDexPkgPath) {
        notify('info', 'Fee simulation is only available in local gnodev or Sandbox mode.');
        return;
      }
      const lp = liveLocks.find((l) => l.kind === 'lp_nft' && !l.withdrawn);
      if (!lp) {
        notify('info', 'Lock an LP Position NFT first before simulating swap fees.');
        return;
      }
      try {
        await execAdena(
          [buildVmCall(walletAddress, network.mockDexPkgPath, 'AccrueSwapFees', [lp.tokenId, '250000', '1200000'])],
          'Simulate Swap Fees',
        );
        notify('success', `Accrued swap fees onto LP #${lp.tokenId}.`);
        await refreshLiveState(network, false);
      } catch (err) {
        notify('error', (err as Error).message);
      }
      return;
    }

    setSandboxLocks((prev) =>
      prev.map((l) =>
        l.kind === 'lp_nft' && !l.withdrawn && l.position
          ? {
              ...l,
              position: {
                ...l.position,
                unclaimed0: `38000 ${l.position.token0}`,
                unclaimed1: `1950000 ${l.position.token1}`,
              },
            }
          : l,
      ),
    );
    notify('success', 'Simulated swap volume — unclaimed LP fees updated.');
  };

  return (
    <div
      className={`min-h-screen transition-colors ${
        darkMode
          ? 'obsidian-canvas text-[#FAFAFA]'
          : 'daylight-canvas text-[#09090B]'
      }`}
    >
      <div className="flex flex-col lg:flex-row">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          totalLocks={overview.totalLocks}
          myLocksCount={myLocksCount}
          adapterCount={adapters.length}
          network={network}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <Header
            network={network}
            onSelectNetwork={async (net) => {
              setNetwork(net);
              setSandboxNoticeDismissed(false);
              if (walletKind === 'adena') {
                await switchAdenaNetwork(net.chainId);
                const acc = await window.adena?.GetAccount().catch(() => null);
                setAdenaChainId(acc?.data?.chainId || '');
              }
            }}
            mode={mode}
            onToggleMode={(m) => {
              setMode(m);
              if (m === 'live') refreshLiveState(network, false, false);
            }}
            rpcConnected={rpcConnected}
            realmAddress={realmAddress}
            loading={loading}
            onRefresh={() => refreshLiveState(network, false, false)}
            walletAddress={walletAddress}
            walletKind={walletKind}
            onConnectAdena={handleConnectAdena}
            onConnectDemo={handleConnectDemo}
            onDisconnect={handleDisconnect}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((v) => !v)}
          />

          <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 p-4 sm:p-6">
            {/* Red Adena Chain Mismatch Banner */}
            {chainMismatch && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-[12px] text-rose-700 dark:text-rose-300">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
                  <span>
                    Adena Wallet is connected to <strong className="font-mono">{adenaChainId}</strong>, but AstroLock is viewing{' '}
                    <strong className="font-mono">{network.chainId}</strong>. Switch Adena network before signing.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await switchAdenaNetwork(network.chainId);
                    const acc = await window.adena?.GetAccount().catch(() => null);
                    setAdenaChainId(acc?.data?.chainId || (ok ? network.chainId : adenaChainId));
                  }}
                  className="rounded-[8px] bg-rose-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-rose-700"
                >
                  Switch Network
                </button>
              </div>
            )}

            {/* Slim, dismissible Sandbox fallback strip (only shown when NOT live and initial sync has finished) */}
            {!isLive && !loading && !sandboxNoticeDismissed && (
              <div className="flex items-center justify-between gap-3 rounded-[10px] border border-amber-500/20 bg-amber-500/[0.06] px-3.5 py-2 text-[12px] text-amber-800 dark:text-amber-300">
                <div className="flex items-center gap-2">
                  <Info className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Sandbox simulation active. Use the <strong>Sandbox ▾</strong> menu in the header to reconnect to live {network.name} RPC.
                  </span>
                </div>
                <button
                  onClick={() => setSandboxNoticeDismissed(true)}
                  aria-label="Dismiss sandbox notice"
                  className="rounded p-0.5 opacity-70 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Explorer Tab (includes scoped KPI strip) */}
            {activeTab === 'explorer' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#09090B] dark:text-[#FAFAFA]">
                      Vault Explorer
                    </h2>
                    <p className="mt-0.5 text-[13px] text-[#71717A] dark:text-[#6B7280]">
                      Publicly verifiable on-chain liquidity locks and vesting vaults on {network.name}.
                    </p>
                  </div>
                  <button
                    onClick={() => openCreateLock('lp_nft')}
                    className="inline-flex h-9 items-center rounded-[10px] bg-[#09090B] px-4 text-[12px] font-medium text-white transition hover:bg-[#27272A] dark:bg-[#FAFAFA] dark:text-[#09090C] dark:hover:bg-[#E4E4E7]"
                  >
                    Create Lock
                  </button>
                </div>

                <StatsBanner stats={overview} />

                <ExplorerView
                  locks={locks}
                  nowUnix={nowUnix}
                  onInspectLock={(l) => setInspectedLockId(l.id)}
                  onGoCreateLock={() => openCreateLock('lp_nft')}
                />
              </div>
            )}

            {/* Create Lock Tab */}
            {activeTab === 'create-lock' && (
              <LockWizard
                key={`create-${createInitialKind}`}
                initialKind={createInitialKind}
                network={network}
                realmAddress={realmAddress}
                walletAddress={walletAddress}
                adapters={adapters}
                walletPositions={walletPositions}
                walletTokens={walletTokens}
                lockFeeUgnot={overview.lockFeeUgnot}
                nowUnix={nowUnix}
                gnoswapWithdrawalFeeBps={gnoswapWithdrawalFeeBps}
                onConnectWallet={handleConnectAdena}
                onSubmitLock={handleSubmitLock}
                onMintDemoPosition={handleMintSamplePosition}
              />
            )}

            {/* Your Locks Tab */}
            {activeTab === 'my-locks' && (
              <MyLocksView
                locks={locks}
                walletAddress={walletAddress}
                realmAddress={realmAddress}
                adapters={adapters}
                nowUnix={nowUnix}
                gnoswapWithdrawalFeeBps={gnoswapWithdrawalFeeBps}
                contractVersion={contractVersion}
                onConnectWallet={handleConnectAdena}
                onInspectLock={(l) => setInspectedLockId(l.id)}
                onGoCreateLock={() => openCreateLock('lp_nft')}
                onCollectFees={handleCollectFees}
                onWithdraw={handleWithdraw}
                onWithdrawWithoutFeeClaim={handleWithdrawWithoutFeeClaim}
                onExtend={handleExtend}
                onConvertToInfinite={handleConvertToInfinite}
                onTriggerInfiniteUnlock={handleTriggerInfiniteUnlock}
                onCancelInfiniteUnlock={handleCancelInfiniteUnlock}
                onTransferOwnership={handleTransferOwnership}
                onSetFeeRecipient={handleSetFeeRecipient}
                onTopUpGRC20={handleTopUpGRC20}
                onSplitGRC20={handleSplitGRC20}
              />
            )}

            {/* DEX & Pools Tab */}
            {activeTab === 'dex-pools' && (
              <AdaptersView
                network={network}
                adapters={adapters}
                pendingAdapters={pendingAdapters}
                pools={pools}
                realmAddress={realmAddress}
                isAdmin={isAdmin}
                adminAddress={overview.admin}
                walletAddress={walletAddress}
                onGoLockLP={() => openCreateLock('lp_nft')}
                onApproveAdapter={handleApproveAdapter}
                onMintSamplePosition={handleMintSamplePosition}
                onFaucetTokens={handleFaucetTokens}
                onAccrueFees={handleAccrueFees}
              />
            )}

            {/* Documentation Tab */}
            {activeTab === 'docs' && (
              <DocsView
                network={network}
                realmAddress={realmAddress}
                adapters={adapters}
                lockFeeUgnot={overview.lockFeeUgnot}
                contractVersion={contractVersion}
                gnoswapWithdrawalFeeBps={gnoswapWithdrawalFeeBps}
                onNavigateTab={(tab, createKind) => {
                  if (createKind) setCreateInitialKind(createKind);
                  setActiveTab(tab);
                }}
              />
            )}
          </main>
        </div>
      </div>

      {/* Custody Certificate Modal */}
      <LockDetailModal
        lock={inspectedLock}
        network={network}
        nowUnix={nowUnix}
        gnoswapWithdrawalFeeBps={gnoswapWithdrawalFeeBps}
        onClose={() => setInspectedLockId(null)}
      />

      {/* Minimal Toast */}
      {toast && (
        <div className="vault-card fixed right-5 bottom-5 z-50 flex max-w-md items-start gap-2.5 rounded-[12px] border border-[#E4E4E7] bg-[#FFFFFF] px-4 py-3 text-[12px] text-[#09090B] shadow-2xl dark:border-white/[0.12] dark:bg-[#16161E] dark:text-[#FAFAFA]">
          {toast.kind === 'success' && (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          )}
          {toast.kind === 'error' && (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          )}
          {toast.kind === 'info' && (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3B82F6]" />
          )}
          <span className="leading-relaxed">{toast.text}</span>
          <button
            onClick={() => setToast(null)}
            aria-label="Close notification"
            className="ml-1 text-[#71717A] hover:text-[#09090B] dark:hover:text-[#FAFAFA]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
