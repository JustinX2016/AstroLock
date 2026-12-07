import { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  CalendarPlus,
  ChevronDown,
  Coins,
  FolderLock,
  Infinity as InfinityIcon,
  PlusCircle,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
  Wallet,
} from 'lucide-react';
import {
  formatCountdown,
  formatDateTime,
  formatDuration,
  formatFeeDisplay,
  formatTokenAmount,
  isValidGnoAddress,
  isValidPositiveAmount,
  parsePoolKey,
  shortAddress,
  toRawAmount,
} from '../lib/format';
import type { DEXAdapterInfo, LockItem } from '../types/astrolock';
import { KindBadge, StatusBadge } from './StatusBadge';

export interface LockActionHandlers {
  onCollectFees: (lock: LockItem) => Promise<void>;
  onWithdraw: (lock: LockItem) => Promise<void>;
  onWithdrawWithoutFeeClaim?: (lock: LockItem) => Promise<void>;
  onExtend: (lock: LockItem, newUnlockUnix: number) => Promise<void>;
  onConvertToInfinite: (lock: LockItem, cooldownSeconds: number) => Promise<void>;
  onTriggerInfiniteUnlock: (lock: LockItem) => Promise<void>;
  onCancelInfiniteUnlock: (lock: LockItem) => Promise<void>;
  onTransferOwnership: (lock: LockItem, newOwner: string) => Promise<void>;
  onSetFeeRecipient: (lock: LockItem, newRecipient: string) => Promise<void>;
  onTopUpGRC20: (lock: LockItem, additionalRaw: string) => Promise<void>;
  onSplitGRC20: (
    lock: LockItem,
    splitRaw: string,
    newOwner: string,
    newUnlockUnix: number,
  ) => Promise<void>;
}

interface MyLocksViewProps extends LockActionHandlers {
  locks: LockItem[];
  walletAddress: string;
  realmAddress: string;
  adapters: DEXAdapterInfo[];
  nowUnix: number;
  gnoswapWithdrawalFeeBps?: number;
  contractVersion?: number;
  onConnectWallet: () => void;
  onInspectLock: (lock: LockItem) => void;
  onGoCreateLock: () => void;
}

type ModalAction =
  | null
  | { type: 'extend'; lock: LockItem }
  | { type: 'transfer'; lock: LockItem }
  | { type: 'fee-recipient'; lock: LockItem }
  | { type: 'topup'; lock: LockItem }
  | { type: 'split'; lock: LockItem }
  | { type: 'infinite'; lock: LockItem }
  | { type: 'trigger-cooldown'; lock: LockItem }
  | { type: 'withdraw'; lock: LockItem };

export function MyLocksView({
  locks,
  walletAddress,
  realmAddress,
  adapters,
  nowUnix,
  gnoswapWithdrawalFeeBps = 100,
  contractVersion = 1,
  onConnectWallet,
  onInspectLock,
  onGoCreateLock,
  onCollectFees,
  onWithdraw,
  onWithdrawWithoutFeeClaim,
  onExtend,
  onConvertToInfinite,
  onTriggerInfiniteUnlock,
  onCancelInfiniteUnlock,
  onTransferOwnership,
  onSetFeeRecipient,
  onTopUpGRC20,
  onSplitGRC20,
}: MyLocksViewProps) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const [modal, setModal] = useState<ModalAction>(null);

  const [extendDays, setExtendDays] = useState(90);
  const [targetAddr, setTargetAddr] = useState('');
  const [addrError, setAddrError] = useState('');
  const [modalError, setModalError] = useState('');
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [amountInput, setAmountInput] = useState('500');
  const [cooldownDays, setCooldownDays] = useState(30);

  const openModal = (nextModal: NonNullable<ModalAction>) => {
    setAddrError('');
    setModalError('');
    setConfirmChecked(false);
    setModal(nextModal);
  };

  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
        setModal(null);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  if (!walletAddress) {
    return (
      <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] px-6 py-14 text-center dark:border-white/[0.07] dark:bg-[#111116]">
        <Wallet className="mx-auto h-9 w-9 text-[#71717A]" />
        <h3 className="mt-4 text-[16px] font-semibold tracking-[-0.01em] text-[#09090B] dark:text-[#FAFAFA]">
          Connect Your Gno.land Wallet
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-[13px] text-[#71717A] dark:text-[#6B7280]">
          Connect Adena Wallet to manage your liquidity vaults, harvest swap fees, extend lock durations, split vesting locks, or withdraw unlocked assets.
        </p>
        <button
          onClick={onConnectWallet}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#09090B] px-5 text-[13px] font-medium text-white hover:bg-[#27272A] dark:bg-[#FAFAFA] dark:text-[#09090C] dark:hover:bg-[#E4E4E7]"
        >
          <Wallet className="h-4 w-4" />
          Connect Adena
        </button>
      </div>
    );
  }

  const myLocks = locks.filter(
    (l) => l.owner === walletAddress || (l.kind === 'lp_nft' && l.feeRecipient === walletAddress),
  );

  const runDirect = async (id: number, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  const validateCustodyAddress = (raw: string, allowOwner: boolean, lockOwner: string): string => {
    const addr = raw.trim();
    if (!isValidGnoAddress(addr)) {
      return 'Enter a valid 40-character Gno.land bech32 address starting with g1 (checksum verified).';
    }
    if (realmAddress && addr === realmAddress) {
      return 'Destination cannot be the AstroLock locker realm address.';
    }
    if (adapters.some((a) => a.vaultAddress && a.vaultAddress === addr)) {
      return 'Destination cannot be a DEX escrow vault address.';
    }
    if (!allowOwner && addr === lockOwner) {
      return 'New owner must be different from the current vault owner.';
    }
    return '';
  };

  const submitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    const lock = modal.lock;
    setAddrError('');
    setModalError('');

    if (modal.type === 'transfer' || modal.type === 'fee-recipient') {
      const err = validateCustodyAddress(targetAddr, modal.type === 'fee-recipient', lock.owner);
      if (err) {
        setAddrError(err);
        return;
      }
    }
    if (modal.type === 'transfer' && !confirmChecked) {
      setModalError('Confirm that transferring ownership is irreversible and resets FeeRecipient.');
      return;
    }
    if (modal.type === 'split' && targetAddr.trim()) {
      const err = validateCustodyAddress(targetAddr, true, lock.owner);
      if (err) {
        setAddrError(err);
        return;
      }
    }
    if (modal.type === 'extend') {
      if (!Number.isInteger(extendDays) || extendDays < 1 || extendDays > 3650) {
        setModalError('Extension must be a whole number between 1 and 3,650 days.');
        return;
      }
    }
    if (modal.type === 'infinite') {
      const minDaysNeeded = Math.ceil(Math.max(0, lock.unlockAt - nowUnix) / 86400);
      if (!Number.isInteger(cooldownDays) || cooldownDays < 1 || cooldownDays > 365) {
        setModalError('Cooldown notice must be a whole number between 1 and 365 days.');
        return;
      }
      if (cooldownDays * 86400 < Math.max(0, lock.unlockAt - nowUnix)) {
        setModalError(
          `Cooldown must be at least remaining lock duration (${Math.max(1, minDaysNeeded)} days).`,
        );
        return;
      }
      if (!confirmChecked) {
        setModalError('Acknowledge that upgrading to Perpetual Lock cannot be undone.');
        return;
      }
    }
    if (modal.type === 'topup' || modal.type === 'split') {
      if (!isValidPositiveAmount(amountInput, lock.tokenDecimals)) {
        setModalError('Enter a valid positive token amount within int64 bounds.');
        return;
      }
      if (modal.type === 'split') {
        const splitRaw = BigInt(toRawAmount(amountInput, lock.tokenDecimals));
        const remRaw = BigInt(lock.remainingAmount || lock.amount || '0');
        if (splitRaw <= 0n || splitRaw >= remRaw) {
          setModalError('Split amount must be strictly less than the remaining locked balance.');
          return;
        }
      }
    }

    setBusyId(lock.id);
    try {
      if (modal.type === 'extend') {
        const base = Math.max(lock.unlockAt, nowUnix);
        await onExtend(lock, base + extendDays * 86400);
      } else if (modal.type === 'transfer') {
        await onTransferOwnership(lock, targetAddr.trim());
      } else if (modal.type === 'fee-recipient') {
        await onSetFeeRecipient(lock, targetAddr.trim());
      } else if (modal.type === 'topup') {
        await onTopUpGRC20(lock, toRawAmount(amountInput, lock.tokenDecimals));
      } else if (modal.type === 'split') {
        const raw = toRawAmount(amountInput, lock.tokenDecimals);
        await onSplitGRC20(lock, raw, targetAddr.trim() || lock.owner, lock.unlockAt);
      } else if (modal.type === 'infinite') {
        await onConvertToInfinite(lock, cooldownDays * 86400);
      } else if (modal.type === 'trigger-cooldown') {
        await onTriggerInfiniteUnlock(lock);
      } else if (modal.type === 'withdraw') {
        await onWithdraw(lock);
      }
      setModal(null);
      setTargetAddr('');
      setConfirmChecked(false);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#09090B] dark:text-[#FAFAFA]">
            Your Locks
          </h2>
          <p className="mt-0.5 text-[12px] text-[#71717A] dark:text-[#6B7280]">
            <span className="font-mono">{walletAddress}</span> · {myLocks.length} vault
            {myLocks.length === 1 ? '' : 's'}
          </p>
        </div>
        <button
          onClick={onGoCreateLock}
          className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#09090B] px-4 text-[12px] font-medium text-white hover:bg-[#27272A] dark:bg-[#FAFAFA] dark:text-[#09090C] dark:hover:bg-[#E4E4E7]"
        >
          <PlusCircle className="h-3.5 w-3.5" />
          New Lock
        </button>
      </div>

      {myLocks.length === 0 ? (
        <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] px-6 py-14 text-center dark:border-white/[0.07] dark:bg-[#111116]">
          <FolderLock className="mx-auto h-8 w-8 text-[#71717A]" />
          <h3 className="mt-3 text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
            No vaults owned by this wallet
          </h3>
          <p className="mt-1 text-[13px] text-[#71717A] dark:text-[#6B7280]">
            Create an LP Position lock or GRC-20 token lock to manage it here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {myLocks.map((l) => {
            const isOwner = l.owner === walletAddress;
            const isFeeRecipientOnly = !isOwner && l.kind === 'lp_nft' && l.feeRecipient === walletAddress;
            const isExpired = l.withdrawn
              ? false
              : l.infiniteLock
                ? l.cooldownTriggeredAt > 0 && nowUnix >= l.unlockAt
                : l.unlockAt > 0 && nowUnix >= l.unlockAt;
            const canClaimFees =
              l.kind === 'lp_nft' && !l.withdrawn && (isOwner || l.feeRecipient === walletAddress);
            const canWithdraw =
              isOwner &&
              !l.withdrawn &&
              (isExpired || l.status === 'unlockable' || BigInt(l.claimableAmount || '0') > 0n);
            const isBusy = busyId === l.id;
            const menuOpen = openMenuId === l.id;

            const poolMeta = parsePoolKey(l.position?.poolKey);
            const poolLabel =
              poolMeta?.poolName && (!l.position?.poolName || l.position.poolName.startsWith('GnoSwap LP #'))
                ? poolMeta.poolName
                : l.position?.poolName || l.tokenName;
            const sym0 = poolMeta?.token0Symbol || l.position?.token0 || '';
            const sym1 = poolMeta?.token1Symbol || l.position?.token1 || '';
            const u0 = formatFeeDisplay(l.position?.unclaimed0, sym0);
            const u1 = formatFeeDisplay(l.position?.unclaimed1, sym1);
            const bothFeesZero = u0.isAvailable && u1.isAvailable && u0.isZero && u1.isZero;
            const hasUnclaimedFees = u0.rawInt > 0n || u1.rawInt > 0n;
            const isGnoswap = l.adapterId.toLowerCase().includes('gnoswap');
            const withdrawalFeePct = (gnoswapWithdrawalFeeBps / 100).toFixed(2).replace(/\.00$/, '');

            return (
              <div
                key={l.id}
                className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 transition-colors hover:border-[#D4D4D8] dark:border-white/[0.07] dark:bg-[#111116] dark:hover:border-white/[0.13]"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-[#71717A] tabular-nums dark:text-[#6B7280]">
                        #{l.id}
                      </span>
                      <KindBadge kind={l.kind} />
                      <StatusBadge status={l.status} />
                      {isFeeRecipientOnly && (
                        <span className="inline-flex items-center gap-1 rounded-[6px] border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                          Fee Recipient Only
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-[15px] font-semibold tracking-[-0.01em] text-[#09090B] dark:text-[#FAFAFA]">
                      {l.title}
                    </h3>
                    <p className="mt-1 font-mono text-[12px] text-[#71717A] tabular-nums dark:text-[#6B7280]">
                      {l.kind === 'lp_nft'
                        ? `${poolLabel} · NFT #${l.tokenId} · Unclaimed: ${u0.formatted} · ${u1.formatted}`
                        : `Locked: ${formatTokenAmount(l.remainingAmount, l.tokenDecimals)} ${l.tokenSymbol} / ${formatTokenAmount(l.amount, l.tokenDecimals)} ${l.tokenSymbol}`}
                    </p>
                    {l.kind === 'lp_nft' && (
                      <p className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#6B7280]">
                        Fees → <span className="font-mono">{shortAddress(l.feeRecipient, 6, 4)}</span>
                        {isGnoswap ? ` · after ~${withdrawalFeePct}% GnoSwap fee · paid in wugnot` : ''}
                      </p>
                    )}
                  </div>

                  <div className="text-right">
                    <div className="font-mono text-[14px] font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                      {l.infiniteLock && l.cooldownTriggeredAt === 0
                        ? `Perpetual (${formatDuration(l.cooldownSeconds)} notice)`
                        : l.withdrawn
                          ? 'Withdrawn'
                          : formatCountdown(l.unlockAt, nowUnix)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#6B7280]">
                      {l.unlockAt > 0 ? formatDateTime(l.unlockAt) : 'No expiry timestamp'}
                    </div>
                  </div>
                </div>

                {/* Clean Action Row: Withdraw + Companion Claim LP Fees + Certificate + Manage Popover */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E7] pt-4 dark:border-white/[0.06]">
                  <div className="flex flex-wrap items-center gap-2">
                    {canWithdraw && (
                      <button
                        disabled={isBusy}
                        onClick={() => {
                          if (l.kind === 'lp_nft' && hasUnclaimedFees) {
                            openModal({ type: 'withdraw', lock: l });
                          } else {
                            runDirect(l.id, () => onWithdraw(l));
                          }
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[9px] bg-[#2563EB] px-3.5 text-[12px] font-medium text-white transition hover:bg-[#1D4ED8] disabled:opacity-50 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        {l.isVesting
                          ? `Claim Vested (${formatTokenAmount(l.claimableAmount, l.tokenDecimals)} ${l.tokenSymbol})`
                          : 'Withdraw Unlocked'}
                      </button>
                    )}

                    {canClaimFees && (
                      <button
                        disabled={isBusy || bothFeesZero}
                        title={bothFeesZero ? 'No unclaimed swap fees to harvest yet' : 'Harvest accrued LP swap fees'}
                        onClick={() => runDirect(l.id, () => onCollectFees(l))}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-[9px] px-3.5 text-[12px] font-medium transition disabled:cursor-not-allowed disabled:opacity-45 ${
                          canWithdraw
                            ? 'border border-[#D4D4D8] bg-transparent text-[#09090B] hover:bg-[#F3F4F6] dark:border-white/[0.13] dark:text-[#FAFAFA] dark:hover:bg-white/[0.05]'
                            : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {bothFeesZero ? 'No Fees Yet' : 'Claim LP Fees'}
                      </button>
                    )}

                    {!canWithdraw && !canClaimFees && isOwner && !l.withdrawn && !l.infiniteLock && (
                      <button
                        disabled={isBusy}
                        onClick={() => {
                          setExtendDays(90);
                          openModal({ type: 'extend', lock: l });
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-[#D4D4D8] bg-transparent px-3.5 text-[12px] font-medium text-[#09090B] transition hover:bg-[#F3F4F6] dark:border-white/[0.13] dark:text-[#FAFAFA] dark:hover:bg-white/[0.05]"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        Extend Lock
                      </button>
                    )}

                    {/* Manage Overflow Menu for Owner */}
                    {isOwner && !l.withdrawn && (
                      <div
                        className="relative"
                        ref={menuOpen ? menuContainerRef : undefined}
                      >
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(menuOpen ? null : l.id);
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-[#D4D4D8] px-3 text-[12px] font-medium text-[#52525B] transition hover:text-[#09090B] dark:border-white/[0.12] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                        >
                          Manage
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>

                        {menuOpen && (
                          <div className="vault-card absolute left-0 z-30 mt-1.5 w-56 rounded-[12px] border border-[#E4E4E7] bg-[#FFFFFF] p-1.5 shadow-xl dark:border-white/[0.12] dark:bg-[#16161E]">
                            {!l.infiniteLock && (
                              <button
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setExtendDays(90);
                                  openModal({ type: 'extend', lock: l });
                                }}
                                className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12px] font-medium text-[#09090B] hover:bg-[#F3F4F6] dark:text-[#FAFAFA] dark:hover:bg-white/[0.06]"
                              >
                                <CalendarPlus className="h-3.5 w-3.5 text-[#71717A]" />
                                Extend Unlock Date
                              </button>
                            )}

                            {!l.infiniteLock && !l.isVesting && (
                              <button
                                onClick={() => {
                                  setOpenMenuId(null);
                                  const remDays = Math.max(7, Math.ceil((l.unlockAt - nowUnix) / 86400));
                                  setCooldownDays(Math.min(365, remDays));
                                  openModal({ type: 'infinite', lock: l });
                                }}
                                className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12px] font-medium text-[#09090B] hover:bg-[#F3F4F6] dark:text-[#FAFAFA] dark:hover:bg-white/[0.06]"
                              >
                                <InfinityIcon className="h-3.5 w-3.5 text-[#71717A]" />
                                Upgrade to Perpetual
                              </button>
                            )}

                            {l.infiniteLock && l.cooldownTriggeredAt === 0 && (
                              <button
                                onClick={() => {
                                  setOpenMenuId(null);
                                  openModal({ type: 'trigger-cooldown', lock: l });
                                }}
                                className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12px] font-medium text-amber-600 hover:bg-amber-500/10 dark:text-amber-400"
                              >
                                <ShieldAlert className="h-3.5 w-3.5" />
                                Start Unlock Cooldown
                              </button>
                            )}

                            {l.infiniteLock && l.cooldownTriggeredAt > 0 && (
                              <button
                                onClick={() => {
                                  setOpenMenuId(null);
                                  runDirect(l.id, () => onCancelInfiniteUnlock(l));
                                }}
                                className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12px] font-medium text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
                              >
                                <InfinityIcon className="h-3.5 w-3.5" />
                                Cancel Cooldown (Re-Lock)
                              </button>
                            )}

                            {l.kind === 'grc20' && (
                              <>
                                {!l.isVesting && BigInt(l.withdrawnAmount || '0') === 0n && !isExpired && (
                                  <button
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setAmountInput('500');
                                      openModal({ type: 'topup', lock: l });
                                    }}
                                    className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12px] font-medium text-[#09090B] hover:bg-[#F3F4F6] dark:text-[#FAFAFA] dark:hover:bg-white/[0.06]"
                                  >
                                    <Coins className="h-3.5 w-3.5 text-[#71717A]" />
                                    Top-Up Principal
                                  </button>
                                )}
                                {!l.isVesting && !l.infiniteLock && BigInt(l.withdrawnAmount || '0') === 0n && !isExpired && (
                                  <button
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setAmountInput('500');
                                      setTargetAddr('');
                                      openModal({ type: 'split', lock: l });
                                    }}
                                    className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12px] font-medium text-[#09090B] hover:bg-[#F3F4F6] dark:text-[#FAFAFA] dark:hover:bg-white/[0.06]"
                                  >
                                    <Scissors className="h-3.5 w-3.5 text-[#71717A]" />
                                    Split Lock
                                  </button>
                                )}
                              </>
                            )}

                            {l.kind === 'lp_nft' && (
                              <button
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setTargetAddr(l.feeRecipient);
                                  openModal({ type: 'fee-recipient', lock: l });
                                }}
                                className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12px] font-medium text-[#09090B] hover:bg-[#F3F4F6] dark:text-[#FAFAFA] dark:hover:bg-white/[0.06]"
                              >
                                <Sparkles className="h-3.5 w-3.5 text-[#71717A]" />
                                Fee Recipient ({shortAddress(l.feeRecipient, 5, 4)})
                              </button>
                            )}

                            <div className="my-1 border-t border-[#E4E4E7] dark:border-white/[0.07]" />

                            <button
                              onClick={() => {
                                setOpenMenuId(null);
                                setTargetAddr('');
                                openModal({ type: 'transfer', lock: l });
                              }}
                              className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12px] font-medium text-[#09090B] hover:bg-[#F3F4F6] dark:text-[#FAFAFA] dark:hover:bg-white/[0.06]"
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5 text-[#71717A]" />
                              Transfer Ownership
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => onInspectLock(l)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-[#E4E4E7] bg-[#F8F9FB] px-3 text-[12px] font-medium text-[#52525B] transition hover:text-[#09090B] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Certificate
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Clean Matte Action Modal */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setModal(null)}
        >
          <form
            onSubmit={submitModal}
            onClick={(e) => e.stopPropagation()}
            className="vault-card w-full max-w-md space-y-4 rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-6 shadow-2xl dark:border-white/[0.12] dark:bg-[#111116]"
          >
            <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-[#09090B] dark:text-[#FAFAFA]">
              {modal.type === 'extend' && `Extend Vault #${modal.lock.id}`}
              {modal.type === 'transfer' && `Transfer Vault Ownership (#${modal.lock.id})`}
              {modal.type === 'fee-recipient' && `Update Swap Fee Recipient (#${modal.lock.id})`}
              {modal.type === 'topup' && `Top-Up Principal (#${modal.lock.id})`}
              {modal.type === 'split' && `Split Lock (#${modal.lock.id})`}
              {modal.type === 'infinite' && `Upgrade Vault #${modal.lock.id} to Perpetual`}
              {modal.type === 'trigger-cooldown' && `Start Unlock Cooldown (#${modal.lock.id})`}
              {modal.type === 'withdraw' && `Confirm LP Withdrawal (#${modal.lock.id})`}
            </h3>

            {modal.type === 'extend' && (
              <div className="space-y-3">
                <p className="text-[12px] text-[#71717A] dark:text-[#6B7280]">
                  Add days beyond the current unlock date. Unlock times are strictly monotonic.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[30, 90, 180, 365].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setExtendDays(d)}
                      className={`rounded-[8px] border px-3 py-1.5 font-mono text-[12px] font-medium ${
                        extendDays === d
                          ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                          : 'border-[#E4E4E7] bg-[#F3F4F6] text-[#52525B] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#A1A1AA]'
                      }`}
                    >
                      +{d}d
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={extendDays}
                  onChange={(e) => setExtendDays(Number(e.target.value))}
                  className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 font-mono text-[13px] dark:border-white/[0.08] dark:bg-[#16161E]"
                />
              </div>
            )}

            {(modal.type === 'transfer' || modal.type === 'fee-recipient') && (
              <div className="space-y-3">
                {modal.type === 'transfer' && (
                  <div className="rounded-[10px] border border-amber-500/25 bg-amber-500/[0.07] p-3 text-[12px] text-amber-800 dark:text-amber-300">
                    Transferring ownership gives full custody and withdrawal rights to the new address, and automatically resets{' '}
                    <code className="font-mono font-semibold">FeeRecipient</code> to the new owner.
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    {modal.type === 'transfer'
                      ? 'New Owner Address (g1...)'
                      : 'New Swap Fee Recipient (g1...)'}
                  </label>
                  <input
                    type="text"
                    required
                    value={targetAddr}
                    onChange={(e) => {
                      setTargetAddr(e.target.value);
                      setAddrError('');
                    }}
                    placeholder="g1..."
                    className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 font-mono text-[12px] dark:border-white/[0.08] dark:bg-[#16161E]"
                  />
                  {addrError && <p className="mt-1 text-[11px] text-rose-500">{addrError}</p>}
                </div>
                {modal.type === 'transfer' && (
                  <label className="flex cursor-pointer items-start gap-2 text-[12px] text-[#52525B] dark:text-[#A1A1AA]">
                    <input
                      type="checkbox"
                      checked={confirmChecked}
                      onChange={(e) => setConfirmChecked(e.target.checked)}
                      className="mt-0.5 rounded border-[#D4D4D8]"
                    />
                    <span>I understand this transfer is irreversible and resets FeeRecipient to the new owner.</span>
                  </label>
                )}
              </div>
            )}

            {(modal.type === 'topup' || modal.type === 'split') && (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    Amount ({modal.lock.tokenSymbol})
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0.0"
                    className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 font-mono text-[13px] dark:border-white/[0.08] dark:bg-[#16161E]"
                  />
                </div>
                {modal.type === 'split' && (
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      Child Lock Recipient (optional, defaults to owner)
                    </label>
                    <input
                      type="text"
                      value={targetAddr}
                      onChange={(e) => {
                        setTargetAddr(e.target.value);
                        setAddrError('');
                      }}
                      placeholder={modal.lock.owner}
                      className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 font-mono text-[12px] dark:border-white/[0.08] dark:bg-[#16161E]"
                    />
                    {addrError && <p className="mt-1 text-[11px] text-rose-500">{addrError}</p>}
                  </div>
                )}
              </div>
            )}

            {modal.type === 'infinite' && (
              <div className="space-y-3">
                <p className="text-[12px] text-[#71717A] dark:text-[#6B7280]">
                  Upgrading converts this vault into a permanent lock with a mandatory notice period (must be &ge; remaining lock duration, max 365 days). This cannot be downgraded.
                </p>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={cooldownDays}
                  onChange={(e) => setCooldownDays(Number(e.target.value))}
                  className="h-10 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 font-mono text-[13px] dark:border-white/[0.08] dark:bg-[#16161E]"
                />
                <label className="flex cursor-pointer items-start gap-2 text-[12px] text-[#52525B] dark:text-[#A1A1AA]">
                  <input
                    type="checkbox"
                    checked={confirmChecked}
                    onChange={(e) => setConfirmChecked(e.target.checked)}
                    className="mt-0.5 rounded border-[#D4D4D8]"
                  />
                  <span>I understand converting to Perpetual Lock is permanent.</span>
                </label>
              </div>
            )}

            {modal.type === 'trigger-cooldown' && (
              <div className="space-y-2">
                <div className="rounded-[10px] border border-amber-500/25 bg-amber-500/[0.07] p-3 text-[12px] text-amber-800 dark:text-amber-300">
                  Starting unlock cooldown will make your perpetual status{' '}
                  <span className="font-semibold">visible publicly on-chain</span> and begins a{' '}
                  <span className="font-mono font-semibold">{formatDuration(modal.lock.cooldownSeconds)}</span> countdown to{' '}
                  <span className="font-mono">{formatDateTime(nowUnix + modal.lock.cooldownSeconds)}</span>.
                </div>
              </div>
            )}

            {modal.type === 'withdraw' && (
              <div className="space-y-3">
                <div className="rounded-[10px] border border-amber-500/25 bg-amber-500/[0.07] p-3 text-[12px] text-amber-800 dark:text-amber-300">
                  This LP Position still has unclaimed swap fees ({modal.lock.position?.unclaimed0 || '0'} · {modal.lock.position?.unclaimed1 || '0'}). Normal{' '}
                  <code className="font-mono font-semibold">Withdraw</code> will harvest &amp; forward pending fees before returning your NFT.
                </div>
                {contractVersion >= 2 && onWithdrawWithoutFeeClaim && (
                  <button
                    type="button"
                    disabled={busyId === modal.lock.id}
                    onClick={async () => {
                      const targetLock = modal.lock;
                      setBusyId(targetLock.id);
                      try {
                        await onWithdrawWithoutFeeClaim(targetLock);
                        setModal(null);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="w-full rounded-[9px] border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[12px] font-medium text-rose-600 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-400"
                  >
                    Emergency Exit (WithdrawWithoutFeeClaim — Skip Fee Collect)
                  </button>
                )}
              </div>
            )}

            {modalError && <p className="text-[11px] text-rose-500">{modalError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="h-9 rounded-[9px] border border-[#D4D4D8] px-4 text-[12px] font-medium text-[#52525B] hover:text-[#09090B] dark:border-white/[0.12] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === modal.lock.id}
                className="h-9 rounded-[9px] bg-[#2563EB] px-4 text-[12px] font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-50 dark:bg-[#3B82F6] dark:hover:bg-[#2563EB]"
              >
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
