import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Clock,
  Copy,
  Infinity as InfinityIcon,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  formatCountdown,
  formatDateTime,
  formatDuration,
  formatFeeDisplay,
  formatFeeSummary,
  formatLiquidity,
  formatTokenAmount,
  lockProgressPercent,
  parsePoolKey,
  safeCopyText,
} from '../lib/format';
import type { GnoNetwork, LockItem } from '../types/astrolock';
import { KindBadge, StatusBadge } from './StatusBadge';

interface LockDetailModalProps {
  lock: LockItem | null;
  network: GnoNetwork;
  nowUnix: number;
  gnoswapWithdrawalFeeBps?: number;
  onClose: () => void;
}

export function LockDetailModal({
  lock,
  network,
  nowUnix,
  gnoswapWithdrawalFeeBps = 100,
  onClose,
}: LockDetailModalProps) {
  const [copiedProof, setCopiedProof] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (!lock) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [lock, onClose]);

  if (!lock) return null;

  const pct = lock.infiniteLock
    ? lock.cooldownTriggeredAt > 0
      ? lockProgressPercent(lock.cooldownTriggeredAt, lock.unlockAt, nowUnix)
      : 100
    : lockProgressPercent(lock.startTime, lock.unlockAt, nowUnix);

  const poolMeta = parsePoolKey(lock.position?.poolKey);
  const displayPoolName =
    poolMeta?.poolName && (!lock.position?.poolName || lock.position.poolName.startsWith('GnoSwap LP #'))
      ? poolMeta.poolName
      : lock.position?.poolName || lock.tokenName;
  const sym0 = poolMeta?.token0Symbol || lock.position?.token0 || '';
  const sym1 = poolMeta?.token1Symbol || lock.position?.token1 || '';
  const fee0Display = lock.position ? formatFeeDisplay(lock.position.unclaimed0, sym0) : null;
  const fee1Display = lock.position ? formatFeeDisplay(lock.position.unclaimed1, sym1) : null;
  const isGnoswap = lock.adapterId.toLowerCase().includes('gnoswap');
  const withdrawalFeePct = (gnoswapWithdrawalFeeBps / 100).toFixed(2).replace(/\.00$/, '');

  const gnowebCertUrl = `${network.gnowebUrl}/${network.lockerPkgPath.replace(/^gno\.land\//, '')}:lock/${lock.id}`;

  const copyField = async (label: string, val: string) => {
    const ok = await safeCopyText(val);
    if (!ok) return;
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const copyProofText = async () => {
    const summary = [
      `AstroLock Verified Custody Certificate #${lock.id}`,
      `Network: ${network.name} (${network.chainId})`,
      `Realm: ${network.lockerPkgPath}`,
      `Title: ${lock.title}`,
      `Status: ${lock.status.toUpperCase()}`,
      lock.kind === 'lp_nft'
        ? `LP Position: ${displayPoolName} (NFT #${lock.tokenId})`
        : `Locked Principal: ${formatTokenAmount(lock.remainingAmount, lock.tokenDecimals)} ${lock.tokenSymbol}`,
      `Owner: ${lock.owner}`,
      `Unlock: ${lock.infiniteLock && lock.cooldownTriggeredAt === 0 ? `Perpetual (${formatDuration(lock.cooldownSeconds)} cooldown)` : formatDateTime(lock.unlockAt)}`,
      `GnoWeb Proof: ${gnowebCertUrl}`,
    ].join('\n');
    const ok = await safeCopyText(summary);
    if (!ok) return;
    setCopiedProof(true);
    setTimeout(() => setCopiedProof(false), 2000);
  };

  const ledgerRows: { label: string; value: string; copyable?: boolean }[] = [
    { label: 'Locker Realm', value: network.lockerPkgPath, copyable: true },
    { label: 'Asset Path', value: lock.assetPath, copyable: true },
    { label: 'Owner', value: lock.owner, copyable: true },
    { label: 'Creator', value: lock.creator, copyable: true },
    { label: 'Fee Recipient', value: lock.feeRecipient, copyable: true },
    { label: 'Created', value: formatDateTime(lock.createdAt) },
    {
      label: 'Unlock',
      value:
        lock.infiniteLock && lock.cooldownTriggeredAt === 0
          ? `Perpetual (${formatDuration(lock.cooldownSeconds)} notice)`
          : formatDateTime(lock.unlockAt),
    },
    ...(lock.isVesting
      ? [
          { label: 'Vesting Cliff', value: formatDateTime(lock.cliffTime) },
          {
            label: 'Vested / Claimed',
            value: `${formatTokenAmount(lock.vestedAmount, lock.tokenDecimals)} / ${formatTokenAmount(lock.withdrawnAmount, lock.tokenDecimals)} ${lock.tokenSymbol}`,
          },
        ]
      : []),
    ...(lock.kind === 'lp_nft'
      ? [
          {
            label: 'Swap Fee Harvests',
            value: `${lock.feeClaimCount} claim${lock.feeClaimCount === 1 ? '' : 's'}${lock.lastFeeSummary ? ` · Last: ${formatFeeSummary(lock.lastFeeSummary, 6, sym0, sym1)}` : ''}`,
          },
        ]
      : []),
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Custody Certificate for Vault #${lock.id}`}
        onClick={(e) => e.stopPropagation()}
        className="vault-card max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[16px] border border-[#E4E4E7] bg-[#FFFFFF] p-6 shadow-2xl dark:border-white/[0.11] dark:bg-[#111116]"
      >
        {/* Institutional Header Seal */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E4E7] pb-4 dark:border-white/[0.07]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Non-Custodial On-Chain Custody Certificate
            </div>
            <h2 className="mt-1.5 text-[18px] font-semibold tracking-[-0.02em] text-[#09090B] dark:text-[#FAFAFA]">
              Vault #{lock.id} — {lock.title}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <KindBadge kind={lock.kind} />
              <StatusBadge status={lock.status} />
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close certificate"
            className="rounded-[8px] p-1.5 text-[#71717A] transition hover:bg-[#F3F4F6] hover:text-[#09090B] dark:hover:bg-white/[0.06] dark:hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {lock.description && (
          <p className="mt-4 text-[13px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
            {lock.description}
          </p>
        )}

        {/* Matte Countdown Hero */}
        <div className="mt-4 rounded-[12px] border border-[#E4E4E7] bg-[#F8F9FB] p-4 dark:border-white/[0.07] dark:bg-[#16161E]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                {lock.infiniteLock && lock.cooldownTriggeredAt === 0
                  ? 'Vault Protection'
                  : 'Time Remaining'}
              </div>
              <div className="mt-1 flex items-center gap-2 font-mono text-[20px] font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                {lock.infiniteLock && lock.cooldownTriggeredAt === 0 ? (
                  <>
                    <InfinityIcon className="h-5 w-5 text-[#60A5FA]" />
                    <span>Perpetual ({formatDuration(lock.cooldownSeconds)} notice)</span>
                  </>
                ) : lock.withdrawn ? (
                  <span>Withdrawn</span>
                ) : (
                  <>
                    <Clock className="h-4 w-4 text-[#71717A]" />
                    <span>{formatCountdown(lock.unlockAt, nowUnix)}</span>
                  </>
                )}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                {lock.kind === 'lp_nft' ? 'LP Position' : 'Locked Principal'}
              </div>
              <div className="mt-1 font-mono text-[16px] font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                {lock.kind === 'lp_nft'
                  ? `NFT #${lock.tokenId}`
                  : `${formatTokenAmount(lock.remainingAmount, lock.tokenDecimals)} ${lock.tokenSymbol}`}
              </div>
            </div>
          </div>

          <div className="mt-3.5 h-[3px] w-full overflow-hidden rounded-full bg-[#E4E4E7] dark:bg-white/[0.08]">
            <div
              className={`h-full rounded-full ${
                lock.status === 'cooldown' ? 'bg-amber-500' : 'bg-[#3B82F6]'
              }`}
              style={{ width: `${Math.max(4, pct)}%` }}
            />
          </div>
        </div>

        {/* Concentrated LP Metadata Strip */}
        {lock.position && (
          <div className="mt-4 grid grid-cols-2 divide-y divide-[#E4E4E7] overflow-hidden rounded-[12px] border border-[#E4E4E7] bg-[#FFFFFF] text-[12px] dark:divide-white/[0.06] dark:border-white/[0.07] dark:bg-[#16161E] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-3">
              <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                Pool Pair
              </div>
              <div className="mt-1 font-medium text-[#09090B] dark:text-[#FAFAFA]">
                {displayPoolName}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                Tick Range
              </div>
              <div className="mt-1 font-mono text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                [{lock.position.tickLower}, {lock.position.tickUpper}]
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                Liquidity
              </div>
              <div className="mt-1 font-mono text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                {formatLiquidity(lock.position.liquidity)}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                Unclaimed Fees
              </div>
              <div className="mt-1 space-y-0.5 font-mono text-emerald-600 tabular-nums dark:text-emerald-400">
                <div>{fee0Display?.formatted || '—'}</div>
                {fee1Display?.isAvailable && <div>{fee1Display.formatted}</div>}
              </div>
              {isGnoswap && (
                <div className="mt-1 text-[10px] leading-tight text-[#71717A] dark:text-[#6B7280]">
                  Net payout after ~{withdrawalFeePct}% GnoSwap fee · paid in wugnot
                </div>
              )}
            </div>
          </div>
        )}

        {/* Verification Ledger */}
        <div className="mt-4 divide-y divide-[#E4E4E7] rounded-[12px] border border-[#E4E4E7] bg-[#F8F9FB] text-[12px] dark:divide-white/[0.06] dark:border-white/[0.07] dark:bg-[#16161E]">
          {ledgerRows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-3 px-4 py-2.5"
            >
              <span className="shrink-0 text-[#71717A] dark:text-[#6B7280]">{row.label}</span>
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-mono text-[#09090B] dark:text-[#FAFAFA]">
                  {row.value}
                </span>
                {row.copyable && (
                  <button
                    onClick={() => copyField(row.label, row.value)}
                    aria-label={`Copy ${row.label}`}
                    className="shrink-0 rounded p-1 text-[#71717A] hover:bg-[#E4E4E7]/60 hover:text-[#09090B] dark:hover:bg-white/[0.08] dark:hover:text-[#FAFAFA]"
                  >
                    {copiedField === row.label ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Footer CTAs */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
          <button
            onClick={copyProofText}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#09090B] px-4 text-[12px] font-medium text-white transition hover:bg-[#27272A] dark:bg-[#FAFAFA] dark:text-[#09090C] dark:hover:bg-[#E4E4E7]"
          >
            {copiedProof ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedProof ? 'Copied Proof' : 'Copy Proof'}
          </button>

          <a
            href={gnowebCertUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#D4D4D8] px-4 text-[12px] font-medium text-[#09090B] transition hover:bg-[#F3F4F6] dark:border-white/[0.13] dark:text-[#FAFAFA] dark:hover:bg-white/[0.05]"
          >
            Open on GnoWeb
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
