import { Infinity as InfinityIcon, Layers, Lock, Sparkles } from 'lucide-react';
import { formatTokenAmount } from '../lib/format';
import type { OverviewStats } from '../types/astrolock';

export function StatsBanner({ stats }: { stats: OverviewStats }) {
  const metrics = [
    {
      label: 'Active Vault Locks',
      value: stats.activeLocks.toLocaleString(),
      sub: `${stats.totalLocks} created`,
      icon: Lock,
    },
    {
      label: 'Locked LP Positions',
      value: stats.activeLPLocks.toLocaleString(),
      sub: `${stats.activeGRC20Locks} GRC-20 · ${stats.activeCoinLocks} GNOT`,
      icon: Layers,
    },
    {
      label: 'Perpetual Vaults',
      value: stats.infiniteLocks.toLocaleString(),
      sub: 'Cooldown-protected',
      icon: InfinityIcon,
    },
    {
      label: 'Fee Harvests',
      value: stats.totalFeesClaimedCount.toLocaleString(),
      sub:
        stats.lockFeeUgnot === 0
          ? '0 GNOT lock fee'
          : `${formatTokenAmount(stats.lockFeeUgnot, 6)} GNOT fee`,
      icon: Sparkles,
    },
  ];

  return (
    <section className="vault-card grid grid-cols-2 divide-y divide-[#E4E4E7] overflow-hidden rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] dark:divide-white/[0.06] dark:border-white/[0.07] dark:bg-[#111116] lg:grid-cols-4 lg:divide-x lg:divide-y-0">
      {metrics.map((m) => {
        const Icon = m.icon;
        return (
          <div key={m.label} className="flex items-center justify-between px-5 py-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                {m.label}
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-[24px] font-semibold tracking-[-0.02em] text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                  {m.value}
                </span>
                <span className="text-[11px] text-[#71717A] dark:text-[#6B7280]">{m.sub}</span>
              </div>
            </div>
            <Icon className="h-4 w-4 shrink-0 text-[#71717A] dark:text-[#6B7280]" />
          </div>
        );
      })}
    </section>
  );
}
