import type { AssetKind, LockStatus } from '../types/astrolock';

const STATUS_STYLES: Record<LockStatus, { dot: string; pill: string; label: string }> = {
  locked: {
    dot: 'bg-emerald-500',
    pill: 'border-emerald-500/20 bg-emerald-500/[0.08] text-emerald-700 dark:text-emerald-400',
    label: 'Locked',
  },
  infinite: {
    dot: 'bg-blue-400',
    pill: 'border-blue-400/25 bg-blue-500/[0.08] text-blue-700 dark:text-blue-300',
    label: 'Perpetual',
  },
  cooldown: {
    dot: 'bg-amber-500',
    pill: 'border-amber-500/25 bg-amber-500/[0.08] text-amber-700 dark:text-amber-300',
    label: 'Cooldown',
  },
  unlockable: {
    dot: 'bg-sky-400',
    pill: 'border-sky-400/25 bg-sky-500/[0.08] text-sky-700 dark:text-sky-300',
    label: 'Unlockable',
  },
  withdrawn: {
    dot: 'bg-zinc-400 dark:bg-zinc-500',
    pill: 'border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-zinc-400',
    label: 'Withdrawn',
  },
};

export function StatusBadge({ status }: { status: LockStatus | string }) {
  const s = STATUS_STYLES[status as LockStatus] ?? STATUS_STYLES.locked;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-tight ${s.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

const KIND_LABELS: Record<AssetKind, string> = {
  lp_nft: 'LP NFT',
  grc20: 'GRC-20',
  coin: 'GNOT',
};

export function KindBadge({ kind }: { kind: AssetKind }) {
  return (
    <span className="inline-flex items-center rounded-[6px] border border-[#E4E4E7] bg-[#F3F4F6] px-2 py-0.5 font-mono text-[11px] font-medium text-[#52525B] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#A1A1AA]">
      {KIND_LABELS[kind]}
    </span>
  );
}
