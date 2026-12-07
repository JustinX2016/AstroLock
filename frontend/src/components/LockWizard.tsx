import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Copy,
  Infinity as InfinityIcon,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wallet,
  X,
} from 'lucide-react';
import { buildGnokeyCli, buildVmCall, type AdenaVmCallMessage } from '../lib/adena';
import {
  extractPkgPathFromTokenKey,
  extractSymbolFromTokenKey,
  formatFeeDisplay,
  formatTokenAmount,
  isValidGnoAddress,
  isValidPkgPath,
  isValidPositiveAmount,
  parsePoolKey,
  safeCopyText,
  shortAddress,
  toRawAmount,
} from '../lib/format';
import { fetchGRC20Metadata } from '../lib/gnoRpc';
import type {
  AssetKind,
  DEXAdapterInfo,
  GnoNetwork,
  WalletGRC20Token,
  WalletPositionNFT,
} from '../types/astrolock';

export interface CreateLockPayload {
  kind: AssetKind;
  adapterId?: string;
  tokenId?: string;
  tokenKey?: string;
  tokenName?: string;
  tokenSymbol?: string;
  tokenDecimals?: number;
  amountRaw?: string;
  unlockTimestamp: number;
  isVesting: boolean;
  cliffTimestamp: number;
  infiniteLock: boolean;
  cooldownSeconds: number;
  beneficiaryOrFeeRecipient: string;
  title: string;
  description: string;
  messages: AdenaVmCallMessage[];
  positionSnapshot?: WalletPositionNFT;
}

interface LockWizardProps {
  initialKind?: AssetKind;
  network: GnoNetwork;
  realmAddress: string;
  walletAddress: string;
  adapters: DEXAdapterInfo[];
  walletPositions: WalletPositionNFT[];
  walletTokens: WalletGRC20Token[];
  lockFeeUgnot: number;
  nowUnix: number;
  gnoswapWithdrawalFeeBps?: number;
  onConnectWallet: () => void;
  onSubmitLock: (payload: CreateLockPayload) => Promise<void>;
  onMintDemoPosition?: () => Promise<void>;
}

const DURATION_PRESETS = [
  { label: '30d', days: 30 },
  { label: '90d', days: 90 },
  { label: '180d', days: 180 },
  { label: '1y', days: 365 },
  { label: '3y', days: 1095 },
];

const COOLDOWN_PRESETS = [
  { label: '7 days', seconds: 7 * 86400 },
  { label: '14 days', seconds: 14 * 86400 },
  { label: '30 days', seconds: 30 * 86400 },
  { label: '90 days', seconds: 90 * 86400 },
];

export function LockWizard({
  initialKind = 'lp_nft',
  network,
  realmAddress,
  walletAddress,
  adapters,
  walletPositions,
  walletTokens,
  lockFeeUgnot,
  nowUnix,
  gnoswapWithdrawalFeeBps = 100,
  onConnectWallet,
  onSubmitLock,
  onMintDemoPosition,
}: LockWizardProps) {
  const [activeKind, setActiveKind] = useState<AssetKind>(initialKind);

  // LP NFT state
  const [adapterId, setAdapterId] = useState<string>(adapters[0]?.id || 'astroswap');
  const [tokenId, setTokenId] = useState<string>(walletPositions[0]?.tokenId || '');
  const [feeRecipient, setFeeRecipient] = useState<string>('');

  // GRC-20 / Native state
  const [tokenKey, setTokenKey] = useState<string>(walletTokens[0]?.key || '');
  const [humanAmount, setHumanAmount] = useState<string>('1000');
  const [beneficiary, setBeneficiary] = useState<string>('');
  const [customTokenMeta, setCustomTokenMeta] = useState<WalletGRC20Token | null>(null);
  const [metaLoading, setMetaLoading] = useState(false);

  // Schedule state
  const [lockStrategy, setLockStrategy] = useState<'timed' | 'vesting' | 'infinite'>('timed');
  const [durationDays, setDurationDays] = useState<number>(180);
  const [customDate, setCustomDate] = useState<string>('');
  const [cliffDays, setCliffDays] = useState<number>(30);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(30 * 86400);

  // Label state
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');

  // UI / Confirmation state
  const [submitting, setSubmitting] = useState(false);
  const [showCli, setShowCli] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);
  const [formError, setFormError] = useState('');
  const [reviewModal, setReviewModal] = useState(false);
  const [ackChecked, setAckChecked] = useState(false);

  // Sync async adapters/tokens/positions when switching networks or loading Onyx-1 state
  useEffect(() => {
    if (adapters.length > 0 && !adapters.some((a) => a.id === adapterId)) {
      setAdapterId(adapters[0].id);
    }
  }, [adapters, adapterId]);

  useEffect(() => {
    if (walletTokens.length > 0 && !tokenKey) {
      setTokenKey(walletTokens[0].key);
    }
  }, [walletTokens, tokenKey]);

  useEffect(() => {
    if (!tokenId && walletPositions.length > 0) {
      setTokenId(walletPositions[0].tokenId);
    }
  }, [walletPositions, tokenId]);

  // LP NFT cannot combine with linear vesting
  useEffect(() => {
    if (activeKind === 'lp_nft' && lockStrategy === 'vesting') {
      setLockStrategy('timed');
    }
  }, [activeKind, lockStrategy]);

  const selectedAdapter = adapters.find((a) => a.id === adapterId) || adapters[0];
  const selectedPosition = walletPositions.find((p) => p.tokenId === tokenId);
  const selectedWalletToken = walletTokens.find((t) => t.key === tokenKey);

  // Dynamic GRC-20 metadata lookup when user enters a custom token registry path
  useEffect(() => {
    if (activeKind !== 'grc20' || selectedWalletToken) {
      setCustomTokenMeta(null);
      setMetaLoading(false);
      return;
    }
    const cleanKey = tokenKey.trim();
    const pkgPath = extractPkgPathFromTokenKey(cleanKey);
    if (!cleanKey || !isValidPkgPath(pkgPath)) {
      setCustomTokenMeta(null);
      setMetaLoading(false);
      return;
    }

    let cancelled = false;
    setMetaLoading(true);
    const timer = setTimeout(() => {
      fetchGRC20Metadata(network, cleanKey, walletAddress, realmAddress)
        .then((meta) => {
          if (!cancelled) setCustomTokenMeta(meta);
        })
        .finally(() => {
          if (!cancelled) setMetaLoading(false);
        });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeKind, network, realmAddress, selectedWalletToken, tokenKey, walletAddress]);

  const activeWalletToken = selectedWalletToken || customTokenMeta;
  const decimals = activeKind === 'coin' ? 6 : activeWalletToken?.decimals ?? 6;

  const expectedPinnedVault = selectedAdapter ? network.pinnedVaults?.[selectedAdapter.id] : undefined;
  const vaultMismatch = Boolean(
    activeKind === 'lp_nft' &&
      selectedAdapter &&
      expectedPinnedVault &&
      selectedAdapter.vaultAddress !== expectedPinnedVault,
  );

  const customDateError = useMemo(() => {
    if (lockStrategy === 'infinite' || !customDate) return '';
    const parsed = Math.floor(new Date(customDate).getTime() / 1000);
    if (!Number.isFinite(parsed) || parsed <= nowUnix + 60) {
      return 'Custom unlock timestamp must be more than 1 minute in the future.';
    }
    return '';
  }, [lockStrategy, customDate, nowUnix]);

  const unlockTimestamp = useMemo(() => {
    if (lockStrategy === 'infinite') return 0;
    if (customDate) {
      const parsed = Math.floor(new Date(customDate).getTime() / 1000);
      if (Number.isFinite(parsed) && parsed > nowUnix + 60) return parsed;
      return 0;
    }
    return nowUnix + durationDays * 86400;
  }, [lockStrategy, customDate, durationDays, nowUnix]);

  const cliffTimestamp = useMemo(() => {
    if (lockStrategy !== 'vesting' || activeKind === 'lp_nft') return 0;
    if (!Number.isFinite(cliffDays) || cliffDays <= 0) return 0;
    const raw = nowUnix + cliffDays * 86400;
    return unlockTimestamp > 0 ? Math.min(raw, unlockTimestamp) : raw;
  }, [lockStrategy, activeKind, nowUnix, cliffDays, unlockTimestamp]);

  const feeUgnot = BigInt(Math.max(0, Math.floor(lockFeeUgnot || 0)));
  const amountRaw = toRawAmount(humanAmount, decimals);
  const caller = walletAddress || 'g1YOUR_ADDRESS';

  const rawRecipientInput = (activeKind === 'lp_nft' ? feeRecipient : beneficiary).trim();
  const recipientError = useMemo(() => {
    if (!rawRecipientInput) return '';
    if (!isValidGnoAddress(rawRecipientInput)) {
      return 'Enter a valid 40-character Gno.land bech32 address starting with g1.';
    }
    if (realmAddress && rawRecipientInput === realmAddress) {
      return 'Recipient cannot be the AstroLock locker realm address.';
    }
    if (
      (selectedAdapter?.vaultAddress && rawRecipientInput === selectedAdapter.vaultAddress) ||
      adapters.some((a) => a.vaultAddress && a.vaultAddress === rawRecipientInput)
    ) {
      return 'Recipient cannot be a DEX escrow vault address.';
    }
    return '';
  }, [adapters, rawRecipientInput, realmAddress, selectedAdapter]);

  const generatedMessages = useMemo<AdenaVmCallMessage[]>(() => {
    const recipient = rawRecipientInput || caller;
    const isInf = lockStrategy === 'infinite';
    const isVest = lockStrategy === 'vesting' && activeKind !== 'lp_nft';
    const resolvedTitle =
      title.trim() ||
      (activeKind === 'lp_nft'
        ? `${selectedPosition?.poolName || (selectedAdapter?.dexName || 'DEX') + ' LP #' + (tokenId || '1')} Lock`
        : activeKind === 'coin'
          ? 'GNOT Treasury Lock'
          : `${activeWalletToken?.symbol || extractSymbolFromTokenKey(tokenKey) || 'GRC-20'} Token Lock`);
    const feeSend = feeUgnot > 0n ? `${feeUgnot}ugnot` : '';

    if (activeKind === 'lp_nft') {
      const collectionPath = selectedAdapter?.collectionPath || network.gnoswapGnftPkgPath;
      const vaultAddr = selectedAdapter?.vaultAddress || '';
      const msgs: AdenaVmCallMessage[] = [];
      if (vaultAddr && tokenId.trim()) {
        msgs.push(buildVmCall(caller, collectionPath, 'Approve', [vaultAddr, tokenId.trim()]));
      }
      msgs.push(
        buildVmCall(
          caller,
          network.lockerPkgPath,
          'LockLPPosition',
          [
            adapterId || 'astroswap',
            tokenId.trim() || '1',
            String(unlockTimestamp),
            String(isInf),
            String(isInf ? cooldownSeconds : 0),
            recipient,
            resolvedTitle,
            description.trim(),
          ],
          feeSend,
        ),
      );
      return msgs;
    }

    if (activeKind === 'grc20') {
      const msgs: AdenaVmCallMessage[] = [];
      const approvePkg =
        network.id === 'dev' && activeWalletToken
          ? network.mockDexPkgPath
          : extractPkgPathFromTokenKey(tokenKey);
      const approveFn = activeWalletToken?.approveFunc || 'Approve';
      if (approvePkg && realmAddress) {
        msgs.push(buildVmCall(caller, approvePkg, approveFn, [realmAddress, amountRaw]));
      }
      msgs.push(
        buildVmCall(
          caller,
          network.lockerPkgPath,
          'LockGRC20',
          [
            tokenKey.trim(),
            amountRaw,
            String(unlockTimestamp),
            String(isVest),
            String(isVest ? cliffTimestamp : 0),
            String(isInf),
            String(isInf ? cooldownSeconds : 0),
            recipient,
            resolvedTitle,
            description.trim(),
          ],
          feeSend,
        ),
      );
      return msgs;
    }

    const coinTotal = (BigInt(amountRaw || '0') > 0n ? BigInt(amountRaw) : 0n) + feeUgnot;
    return [
      buildVmCall(
        caller,
        network.lockerPkgPath,
        'LockCoin',
        [
          String(unlockTimestamp),
          String(isVest),
          String(isVest ? cliffTimestamp : 0),
          String(isInf),
          String(isInf ? cooldownSeconds : 0),
          recipient,
          resolvedTitle,
          description.trim(),
        ],
        `${coinTotal}ugnot`,
      ),
    ];
  }, [
    activeKind,
    activeWalletToken,
    adapterId,
    amountRaw,
    caller,
    cliffTimestamp,
    cooldownSeconds,
    description,
    feeUgnot,
    lockStrategy,
    network.gnoswapGnftPkgPath,
    network.id,
    network.lockerPkgPath,
    network.mockDexPkgPath,
    rawRecipientInput,
    realmAddress,
    selectedAdapter,
    selectedPosition,
    title,
    tokenId,
    tokenKey,
    unlockTimestamp,
  ]);

  const cliScript = useMemo(
    () => buildGnokeyCli(generatedMessages, network.chainId, network.rpcUrl),
    [generatedMessages, network.chainId, network.rpcUrl],
  );

  const executeSubmitLock = async () => {
    setSubmitting(true);
    try {
      const recipient = rawRecipientInput || walletAddress;
      const isInf = lockStrategy === 'infinite';
      const isVest = lockStrategy === 'vesting' && activeKind !== 'lp_nft';
      const resolvedTitle =
        title.trim() ||
        (activeKind === 'lp_nft'
          ? `${selectedPosition?.poolName || (selectedAdapter?.dexName || 'DEX') + ' LP #' + tokenId.trim()} Lock`
          : activeKind === 'coin'
            ? 'GNOT Treasury Lock'
            : `${activeWalletToken?.symbol || extractSymbolFromTokenKey(tokenKey) || 'GRC-20'} Lock`);

      await onSubmitLock({
        kind: activeKind,
        adapterId: activeKind === 'lp_nft' ? adapterId : undefined,
        tokenId: activeKind === 'lp_nft' ? tokenId.trim() : undefined,
        tokenKey: activeKind === 'grc20' ? tokenKey.trim() : activeKind === 'coin' ? 'ugnot' : undefined,
        tokenName:
          activeKind === 'lp_nft'
            ? selectedPosition?.poolName || `${selectedAdapter?.dexName || 'DEX'} LP #${tokenId.trim()}`
            : activeKind === 'coin'
              ? 'Gno.land Native Token'
              : activeWalletToken?.name || tokenKey.trim(),
        tokenSymbol:
          activeKind === 'lp_nft'
            ? 'LP-NFT'
            : activeKind === 'coin'
              ? 'GNOT'
              : activeWalletToken?.symbol || extractSymbolFromTokenKey(tokenKey) || 'GRC-20',
        tokenDecimals: decimals,
        amountRaw: activeKind === 'lp_nft' ? '1' : amountRaw,
        unlockTimestamp,
        isVesting: isVest,
        cliffTimestamp,
        infiniteLock: isInf,
        cooldownSeconds: isInf ? cooldownSeconds : 0,
        beneficiaryOrFeeRecipient: recipient,
        title: resolvedTitle,
        description: description.trim(),
        messages: generatedMessages,
        positionSnapshot: selectedPosition,
      });

      setTitle('');
      setDescription('');
      setReviewModal(false);
      setAckChecked(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!walletAddress) {
      onConnectWallet();
      return;
    }
    if (vaultMismatch) {
      setFormError('Selected adapter vault address failed pinned-vault verification.');
      return;
    }
    if (recipientError) {
      setFormError(recipientError);
      return;
    }
    if (customDateError || (lockStrategy !== 'infinite' && unlockTimestamp <= nowUnix + 60)) {
      setFormError(customDateError || 'Unlock date must be at least 1 minute in the future.');
      return;
    }
    if (activeKind === 'lp_nft' && !tokenId.trim()) {
      setFormError('Enter an LP Position NFT Token ID.');
      return;
    }
    if (activeKind === 'grc20' && !isValidPkgPath(extractPkgPathFromTokenKey(tokenKey))) {
      setFormError('Enter a valid GRC-20 registry path (e.g. gno.land/r/.../token.SYMBOL).');
      return;
    }
    if (activeKind !== 'lp_nft') {
      if (!isValidPositiveAmount(humanAmount, decimals) || BigInt(amountRaw || '0') <= 0n) {
        setFormError('Enter a valid positive lock amount within int64 limits.');
        return;
      }
    }

    const recipient = rawRecipientInput || walletAddress;
    if (lockStrategy === 'infinite' || recipient !== walletAddress) {
      setAckChecked(false);
      setReviewModal(true);
      return;
    }

    await executeSubmitLock();
  };

  return (
    <div className="space-y-5">
      {/* Clean Page Title + 3-Way Asset Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#09090B] dark:text-[#FAFAFA]">
            Create Vault Lock
          </h2>
          <p className="mt-0.5 text-[13px] text-[#71717A] dark:text-[#6B7280]">
            Lock DEX liquidity positions, GRC-20 tokens, or native GNOT in a non-custodial Gno.land vault.
          </p>
        </div>

        <div className="inline-flex rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] p-1 dark:border-white/[0.08] dark:bg-[#111116]">
          {(
            [
              ['lp_nft', 'LP Position NFT', Layers],
              ['grc20', 'GRC-20 Token', Sparkles],
              ['coin', 'Native GNOT', Coins],
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              onClick={() => setActiveKind(k)}
              className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[12px] font-medium transition ${
                activeKind === k
                  ? 'bg-[#FFFFFF] text-[#09090B] shadow-xs dark:bg-white/[0.1] dark:text-[#FAFAFA]'
                  : 'text-[#52525B] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Step Rail */}
      <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
        <span className="text-[#09090B] dark:text-[#FAFAFA]">01 Asset</span>
        <span className="h-px w-6 bg-[#E4E4E7] dark:bg-white/[0.1]" />
        <span className="text-[#09090B] dark:text-[#FAFAFA]">02 Schedule</span>
        <span className="h-px w-6 bg-[#E4E4E7] dark:bg-white/[0.1]" />
        <span className="text-[#09090B] dark:text-[#FAFAFA]">03 Certificate</span>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* Left Main Form */}
        <form
          onSubmit={handleSubmit}
          className="vault-card space-y-6 rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-6 dark:border-white/[0.07] dark:bg-[#111116] xl:col-span-8"
        >
          {/* 01 Asset */}
          <div className="space-y-4">
            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
              01 · Select Asset
            </div>

            {activeKind === 'lp_nft' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      DEX Adapter
                    </label>
                    <select
                      value={adapterId}
                      onChange={(e) => setAdapterId(e.target.value)}
                      className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 text-[13px] text-[#09090B] outline-none focus:border-[#3B82F6] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#FAFAFA]"
                    >
                      {adapters.length > 0 ? (
                        adapters.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.dexName} ({a.id})
                          </option>
                        ))
                      ) : (
                        <option value="astroswap">AstroSwap DEX (astroswap)</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      Position NFT Token ID
                    </label>
                    <input
                      type="text"
                      required
                      value={tokenId}
                      onChange={(e) => setTokenId(e.target.value)}
                      placeholder="e.g. 1"
                      className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 font-mono text-[13px] text-[#09090B] outline-none focus:border-[#3B82F6] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#FAFAFA]"
                    />
                  </div>
                </div>

                {/* Detected Wallet LP Positions */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[12px] text-[#71717A] dark:text-[#6B7280]">
                      Wallet LP Positions
                    </span>
                    {onMintDemoPosition && network.id === 'dev' && (
                      <button
                        type="button"
                        onClick={onMintDemoPosition}
                        className="text-[12px] font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                      >
                        + Mint Sample Position
                      </button>
                    )}
                  </div>

                  {walletPositions.length > 0 ? (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {walletPositions.map((pos) => {
                        const picked = tokenId === pos.tokenId;
                        const parsed = parsePoolKey(pos.poolKey);
                        const poolLabel = parsed?.poolName || pos.poolName;
                        const fee0 = formatFeeDisplay(pos.unclaimed0, parsed?.token0Symbol || pos.token0);
                        const fee1 = formatFeeDisplay(pos.unclaimed1, parsed?.token1Symbol || pos.token1);
                        return (
                          <button
                            key={pos.tokenId}
                            type="button"
                            onClick={() => {
                              setTokenId(pos.tokenId);
                              if (!title) setTitle(`${poolLabel} Liquidity Lock`);
                            }}
                            className={`rounded-[10px] border p-3 text-left transition ${
                              picked
                                ? 'border-[#3B82F6] bg-[#3B82F6]/[0.06]'
                                : 'border-[#E4E4E7] bg-[#F8F9FB] hover:border-[#D4D4D8] dark:border-white/[0.07] dark:bg-[#16161E] dark:hover:border-white/[0.15]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[13px] font-medium text-[#09090B] dark:text-[#FAFAFA]">
                                {poolLabel}
                              </span>
                              <span className="font-mono text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
                                #{pos.tokenId}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[11px] text-[#71717A] dark:text-[#6B7280]">
                              <span>
                                [{pos.tickLower}, {pos.tickUpper}]
                              </span>
                              <span className="truncate">
                                Fees: {fee0.formatted}
                                {fee1.isAvailable ? ` · ${fee1.formatted}` : ''}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-[10px] border border-dashed border-[#D4D4D8] px-3.5 py-3 text-[12px] text-[#71717A] dark:border-white/[0.1] dark:text-[#6B7280]">
                      No unlocked LP Position NFTs detected for this wallet. Enter any valid Token ID above or add liquidity in DEX &amp; Pools first.
                    </div>
                  )}
                </div>

                {vaultMismatch && (
                  <div className="flex items-start gap-2 rounded-[10px] border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-[12px] text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                    <span>
                      Security block: adapter <code className="font-mono">{selectedAdapter?.id}</code> vault{' '}
                      <code className="font-mono">{selectedAdapter?.vaultAddress}</code> does not match pinned vault{' '}
                      <code className="font-mono">{expectedPinnedVault}</code>.
                    </span>
                  </div>
                )}

                <div className="flex items-start gap-2 rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#52525B] dark:border-white/[0.07] dark:bg-[#16161E] dark:text-[#A1A1AA]">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
                  <span>
                    {adapterId.toLowerCase().includes('gnoswap') || network.id === 'onyx-1'
                      ? `Locked LPs earn GnoSwap swap fees only (net after ~${(gnoswapWithdrawalFeeBps / 100).toFixed(2).replace(/\.00$/, '')}% withdrawal fee · no GNS emission rewards). Never send LP NFTs directly to a vault address.`
                      : 'Never send LP Position NFTs directly to the vault address without calling LockLPPosition.'}
                  </span>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    Swap Fee Recipient{' '}
                    <span className="font-normal text-[#71717A]">
                      (Optional · claims swap fees while principal stays locked)
                    </span>
                  </label>
                  <input
                    type="text"
                    value={feeRecipient}
                    onChange={(e) => setFeeRecipient(e.target.value)}
                    placeholder={walletAddress || 'g1...'}
                    className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 font-mono text-[12px] text-[#09090B] outline-none focus:border-[#3B82F6] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#FAFAFA]"
                  />
                  {recipientError && <p className="mt-1 text-[11px] text-rose-500">{recipientError}</p>}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {activeKind === 'grc20' && (
                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      GRC-20 Registry Path
                    </label>
                    <input
                      type="text"
                      required
                      value={tokenKey}
                      onChange={(e) => setTokenKey(e.target.value)}
                      placeholder="gno.land/r/.../token.SYMBOL"
                      className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 font-mono text-[12px] text-[#09090B] outline-none focus:border-[#3B82F6] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#FAFAFA]"
                    />
                    {walletTokens.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {walletTokens.map((t) => (
                          <button
                            key={t.key}
                            type="button"
                            onClick={() => setTokenKey(t.key)}
                            className={`rounded-[8px] border px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                              tokenKey === t.key
                                ? 'border-[#3B82F6] bg-[#3B82F6]/[0.08] text-[#2563EB] dark:text-[#93C5FD]'
                                : 'border-[#E4E4E7] bg-[#F8F9FB] text-[#52525B] hover:border-[#D4D4D8] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#A1A1AA]'
                            }`}
                          >
                            {t.symbol} · {formatTokenAmount(t.balance, t.decimals)}
                          </button>
                        ))}
                      </div>
                    )}
                    {!selectedWalletToken && (metaLoading || customTokenMeta) && (
                      <div className="mt-2 font-mono text-[11px] text-[#71717A] dark:text-[#6B7280]">
                        {metaLoading
                          ? 'Resolving on-chain GRC-20 metadata...'
                          : customTokenMeta
                            ? `Resolved: ${customTokenMeta.symbol} (${customTokenMeta.decimals} decimals) · Bal: ${formatTokenAmount(customTokenMeta.balance, customTokenMeta.decimals)} · Allow: ${formatTokenAmount(customTokenMeta.allowance, customTokenMeta.decimals)}`
                            : null}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-[12px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                        Amount ({activeKind === 'coin' ? 'GNOT' : activeWalletToken?.symbol || 'Tokens'})
                      </label>
                      {activeKind === 'grc20' && activeWalletToken && (
                        <div className="flex gap-1">
                          {(
                            [
                              ['25%', 2500n],
                              ['50%', 5000n],
                              ['100%', 10000n],
                            ] as const
                          ).map(([label, bps]) => (
                            <button
                              key={label}
                              type="button"
                              onClick={() => {
                                const rawBal = BigInt(activeWalletToken.balance || '0');
                                const rawSlice = (rawBal * bps) / 10000n;
                                setHumanAmount(formatTokenAmount(rawSlice, decimals).replace(/,/g, ''));
                              }}
                              className="rounded-[5px] border border-[#E4E4E7] bg-[#F3F4F6] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#52525B] hover:text-[#09090B] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={humanAmount}
                      onChange={(e) => setHumanAmount(e.target.value)}
                      placeholder="0.0"
                      className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 font-mono text-[13px] font-medium text-[#09090B] outline-none focus:border-[#3B82F6] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#FAFAFA]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      Beneficiary <span className="font-normal text-[#71717A]">(Defaults to caller)</span>
                    </label>
                    <input
                      type="text"
                      value={beneficiary}
                      onChange={(e) => setBeneficiary(e.target.value)}
                      placeholder={walletAddress || 'g1...'}
                      className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 font-mono text-[12px] text-[#09090B] outline-none focus:border-[#3B82F6] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#FAFAFA]"
                    />
                    {recipientError && <p className="mt-1 text-[11px] text-rose-500">{recipientError}</p>}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 02 Schedule */}
          <div className="space-y-4 border-t border-[#E4E4E7] pt-5 dark:border-white/[0.07]">
            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
              02 · Unlock Schedule
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setLockStrategy('timed')}
                className={`rounded-[10px] border p-3.5 text-left transition ${
                  lockStrategy === 'timed'
                    ? 'border-[#3B82F6] bg-[#3B82F6]/[0.06]'
                    : 'border-[#E4E4E7] bg-[#F8F9FB] hover:border-[#D4D4D8] dark:border-white/[0.07] dark:bg-[#16161E] dark:hover:border-white/[0.15]'
                }`}
              >
                <div className="flex items-center gap-2 text-[13px] font-medium text-[#09090B] dark:text-[#FAFAFA]">
                  <Lock className="h-3.5 w-3.5 text-[#52525B] dark:text-[#A1A1AA]" />
                  Fixed Timelock
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#71717A] dark:text-[#6B7280]">
                  100% locked until exact timestamp. Extendable anytime.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setLockStrategy('infinite')}
                className={`rounded-[10px] border p-3.5 text-left transition ${
                  lockStrategy === 'infinite'
                    ? 'border-[#3B82F6] bg-[#3B82F6]/[0.06]'
                    : 'border-[#E4E4E7] bg-[#F8F9FB] hover:border-[#D4D4D8] dark:border-white/[0.07] dark:bg-[#16161E] dark:hover:border-white/[0.15]'
                }`}
              >
                <div className="flex items-center gap-2 text-[13px] font-medium text-[#09090B] dark:text-[#FAFAFA]">
                  <InfinityIcon className="h-3.5 w-3.5 text-[#52525B] dark:text-[#A1A1AA]" />
                  Perpetual + Cooldown
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#71717A] dark:text-[#6B7280]">
                  Permanent lock with mandatory public cooldown notice timer.
                </p>
              </button>

              {activeKind !== 'lp_nft' && (
                <button
                  type="button"
                  onClick={() => setLockStrategy('vesting')}
                  className={`rounded-[10px] border p-3.5 text-left transition ${
                    lockStrategy === 'vesting'
                      ? 'border-[#3B82F6] bg-[#3B82F6]/[0.06]'
                      : 'border-[#E4E4E7] bg-[#F8F9FB] hover:border-[#D4D4D8] dark:border-white/[0.07] dark:bg-[#16161E] dark:hover:border-white/[0.15]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-[13px] font-medium text-[#09090B] dark:text-[#FAFAFA]">
                    <Sparkles className="h-3.5 w-3.5 text-[#52525B] dark:text-[#A1A1AA]" />
                    Linear Vesting
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#71717A] dark:text-[#6B7280]">
                    Cliff gate followed by continuous linear release.
                  </p>
                </button>
              )}
            </div>

            {lockStrategy === 'infinite' ? (
              <div className="rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-4 dark:border-white/[0.07] dark:bg-[#16161E]">
                <label className="mb-2 block text-[12px] font-medium text-[#09090B] dark:text-[#FAFAFA]">
                  Mandatory Public Notice Cooldown
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {COOLDOWN_PRESETS.map((p) => (
                    <button
                      key={p.seconds}
                      type="button"
                      onClick={() => setCooldownSeconds(p.seconds)}
                      className={`rounded-[8px] border px-3 py-1.5 font-mono text-[12px] font-medium transition ${
                        cooldownSeconds === p.seconds
                          ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                          : 'border-[#E4E4E7] bg-[#FFFFFF] text-[#52525B] hover:border-[#D4D4D8] dark:border-white/[0.08] dark:bg-[#111116] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2.5 text-[12px] text-[#71717A] dark:text-[#6B7280]">
                  Assets stay locked indefinitely until the owner invokes{' '}
                  <code className="text-[#09090B] dark:text-[#FAFAFA]">TriggerInfiniteUnlock</code>, broadcasting an on-chain event and starting the{' '}
                  {Math.round(cooldownSeconds / 86400)}-day notice period.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {DURATION_PRESETS.map((p) => (
                    <button
                      key={p.days}
                      type="button"
                      onClick={() => {
                        setDurationDays(p.days);
                        setCustomDate('');
                      }}
                      className={`rounded-[8px] border px-3 py-1.5 font-mono text-[12px] font-medium transition ${
                        !customDate && durationDays === p.days
                          ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                          : 'border-[#E4E4E7] bg-[#F3F4F6] text-[#52525B] hover:border-[#D4D4D8] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      Custom Unlock Date
                    </label>
                    <input
                      type="datetime-local"
                      value={customDate}
                      onChange={(e) => setCustomDate(e.target.value)}
                      className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 text-[12px] text-[#09090B] outline-none focus:border-[#3B82F6] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#FAFAFA]"
                    />
                    {customDateError && <p className="mt-1 text-[11px] text-rose-500">{customDateError}</p>}
                  </div>

                  {lockStrategy === 'vesting' && activeKind !== 'lp_nft' && (
                    <div>
                      <label className="mb-1.5 block text-[12px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                        Initial Cliff (Days)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={durationDays}
                        value={cliffDays}
                        onChange={(e) => setCliffDays(Number(e.target.value))}
                        className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 font-mono text-[13px] text-[#09090B] outline-none focus:border-[#3B82F6] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#FAFAFA]"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 03 Certificate Label */}
          <div className="space-y-3 border-t border-[#E4E4E7] pt-5 dark:border-white/[0.07]">
            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
              03 · Public Certificate Metadata
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Vault title (e.g. wugnot / ASTRO Genesis LP)"
                className="h-10 rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 text-[13px] text-[#09090B] outline-none focus:border-[#3B82F6] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#FAFAFA]"
              />
              <input
                type="text"
                maxLength={280}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Public verification note (optional)"
                className="h-10 rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 text-[13px] text-[#09090B] outline-none focus:border-[#3B82F6] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#FAFAFA]"
              />
            </div>
          </div>

          {formError && (
            <div className="rounded-[10px] border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-[12px] text-rose-600 dark:text-rose-400">
              {formError}
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] pt-4 dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => setShowCli((v) => !v)}
              className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[#D4D4D8] px-3.5 text-[12px] font-medium text-[#52525B] transition hover:text-[#09090B] dark:border-white/[0.12] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
            >
              <Terminal className="h-3.5 w-3.5" />
              gnokey CLI
              {showCli ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            {walletAddress ? (
              <button
                type="submit"
                disabled={submitting || vaultMismatch || Boolean(customDateError) || Boolean(recipientError)}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#2563EB] px-5 text-[13px] font-medium text-white transition hover:bg-[#1D4ED8] disabled:opacity-50 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
              >
                <Lock className="h-3.5 w-3.5" />
                {submitting
                  ? 'Broadcasting...'
                  : activeKind === 'lp_nft'
                    ? 'Approve & Lock LP Position'
                    : activeKind === 'grc20'
                      ? 'Approve & Lock Tokens'
                      : 'Lock Native GNOT'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectWallet}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#09090B] px-5 text-[13px] font-medium text-white transition hover:bg-[#27272A] dark:bg-[#FAFAFA] dark:text-[#09090C] dark:hover:bg-[#E4E4E7]"
              >
                <Wallet className="h-3.5 w-3.5" />
                Connect Wallet
              </button>
            )}
          </div>

          {showCli && (
            <div className="rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-4 dark:border-white/[0.08] dark:bg-[#0D0D12]">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  gnokey CLI ({network.chainId})
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await safeCopyText(cliScript);
                    if (!ok) return;
                    setCopiedCli(true);
                    setTimeout(() => setCopiedCli(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-[6px] border border-[#E4E4E7] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium text-[#09090B] dark:border-white/[0.1] dark:bg-[#16161E] dark:text-[#FAFAFA]"
                >
                  {copiedCli ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {copiedCli ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mb-2 text-[11px] text-amber-700 dark:text-amber-400">
                Note: gnokey executes each message as a separate transaction (non-atomic). If step #2 fails, your Approve stays active until consumed or revoked.
              </p>
              <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed text-[#09090B] dark:text-[#93C5FD]">
                {cliScript}
              </pre>
            </div>
          )}
        </form>

        {/* Right Sticky Transaction Manifest */}
        <div className="xl:sticky xl:top-20 xl:col-span-4">
          <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              Transaction Manifest
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-[#71717A] dark:text-[#6B7280]">
              All messages execute atomically in one Adena transaction.
            </p>

            <div className="mt-4 space-y-2">
              {generatedMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className="rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-3 dark:border-white/[0.06] dark:bg-[#16161E]"
                >
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-mono font-medium text-[#09090B] dark:text-[#FAFAFA]">
                      {idx + 1}. {msg.value.func}
                    </span>
                    <span className="font-mono text-[10px] text-[#71717A] dark:text-[#6B7280]">
                      /vm.m_call
                    </span>
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] text-[#71717A] dark:text-[#6B7280]">
                    {msg.value.pkg_path}
                  </div>
                  {msg.value.send && (
                    <div className="mt-1 font-mono text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA]">
                      send: {msg.value.send}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-2.5 border-t border-[#E4E4E7] pt-4 text-[12px] dark:border-white/[0.07]">
              <div className="flex justify-between">
                <span className="text-[#71717A] dark:text-[#6B7280]">Vault Spender</span>
                <span className="font-mono text-[#09090B] dark:text-[#FAFAFA]">
                  {shortAddress(
                    activeKind === 'lp_nft' ? selectedAdapter?.vaultAddress || realmAddress : realmAddress,
                    7,
                    5,
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A] dark:text-[#6B7280]">Protocol Fee</span>
                <span className="font-mono text-[#09090B] dark:text-[#FAFAFA]">
                  {feeUgnot > 0n ? `${formatTokenAmount(feeUgnot, 6)} GNOT` : '0 GNOT'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A] dark:text-[#6B7280]">Admin Backdoor</span>
                <span className="font-medium text-emerald-600 dark:text-emerald-400">None</span>
              </div>
              {activeKind === 'lp_nft' && (
                <div className="flex justify-between">
                  <span className="text-[#71717A] dark:text-[#6B7280]">Swap Fees While Locked</span>
                  <span className="font-medium text-[#2563EB] dark:text-[#60A5FA]">Claimable</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Pre-Sign Confirmation Modal for Perpetual / Third-Party Beneficiary */}
      {reviewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setReviewModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Review Custody Terms Before Signing"
            onClick={(e) => e.stopPropagation()}
            className="vault-card w-full max-w-md space-y-4 rounded-[16px] border border-[#E4E4E7] bg-[#FFFFFF] p-6 shadow-2xl dark:border-white/[0.12] dark:bg-[#111116]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <h3 className="text-[16px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  Review Lock Custody Terms
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewModal(false)}
                className="rounded-[8px] p-1 text-[#71717A] hover:bg-[#F3F4F6] dark:hover:bg-white/[0.06]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 rounded-[10px] border border-amber-500/25 bg-amber-500/[0.07] p-3 text-[12px] text-amber-800 dark:text-amber-300">
              {lockStrategy === 'infinite' && (
                <p>
                  • You selected <strong>Perpetual + Cooldown</strong>. Assets remain permanently locked until you trigger a public{' '}
                  <span className="font-mono">{Math.round(cooldownSeconds / 86400)}d</span> cooldown countdown.
                </p>
              )}
              {(rawRecipientInput || walletAddress) !== walletAddress && (
                <p>
                  • {activeKind === 'lp_nft' ? 'Swap fees' : 'Full vault ownership'} will go to third-party address{' '}
                  <code className="font-mono font-semibold">{rawRecipientInput}</code>.
                </p>
              )}
            </div>

            <label className="flex cursor-pointer items-start gap-2 text-[12px] text-[#52525B] dark:text-[#A1A1AA]">
              <input
                type="checkbox"
                checked={ackChecked}
                onChange={(e) => setAckChecked(e.target.checked)}
                className="mt-0.5 rounded border-[#D4D4D8]"
              />
              <span>I have verified all custody terms and wish to sign this transaction.</span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewModal(false)}
                className="h-9 rounded-[9px] border border-[#D4D4D8] px-4 text-[12px] font-medium text-[#52525B] dark:border-white/[0.12] dark:text-[#A1A1AA]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!ackChecked || submitting}
                onClick={executeSubmitLock}
                className="h-9 rounded-[9px] bg-[#2563EB] px-4 text-[12px] font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                {submitting ? 'Broadcasting...' : 'Confirm & Sign'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
