import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  Infinity as InfinityIcon,
  Layers,
  LayoutGrid,
  List,
  Search,
} from 'lucide-react';
import {
  formatCountdown,
  formatDateTime,
  formatDuration,
  formatFeeDisplay,
  formatTokenAmount,
  lockProgressPercent,
  parsePoolKey,
  shortAddress,
} from '../lib/format';
import type { AssetKind, LockItem } from '../types/astrolock';
import { KindBadge, StatusBadge } from './StatusBadge';

function resolveDisplayPoolName(l: LockItem): string {
  const parsed = parsePoolKey(l.position?.poolKey);
  if (parsed?.poolName && (!l.position?.poolName || l.position.poolName.startsWith('GnoSwap LP #'))) {
    return parsed.poolName;
  }
  return l.position?.poolName || l.tokenName;
}

function resolveFeeSummaryLine(l: LockItem): string | null {
  if (l.kind !== 'lp_nft' || !l.position) return null;
  const parsed = parsePoolKey(l.position.poolKey);
  const sym0 = parsed?.token0Symbol || l.position.token0;
  const sym1 = parsed?.token1Symbol || l.position.token1;
  const f0 = formatFeeDisplay(l.position.unclaimed0, sym0);
  const f1 = formatFeeDisplay(l.position.unclaimed1, sym1);
  if (!f0.isAvailable && !f1.isAvailable) return null;
  if (f0.isAvailable && f1.isAvailable) return `${f0.formatted} · ${f1.formatted}`;
  return f0.isAvailable ? f0.formatted : f1.formatted;
}

interface ExplorerViewProps {
  locks: LockItem[];
  nowUnix: number;
  onInspectLock: (lock: LockItem) => void;
  onGoCreateLock: () => void;
}

type SortKey = 'newest' | 'soonest' | 'largest';

export function ExplorerView({
  locks,
  nowUnix,
  onInspectLock,
  onGoCreateLock,
}: ExplorerViewProps) {
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | AssetKind>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'infinite' | 'unlockable' | 'withdrawn'
  >('all');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = locks.filter((l) => {
      if (kindFilter !== 'all' && l.kind !== kindFilter) return false;
      if (statusFilter === 'active' && l.status === 'withdrawn') return false;
      if (statusFilter !== 'all' && statusFilter !== 'active' && l.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(l.id) === q ||
        l.title.toLowerCase().includes(q) ||
        l.tokenName.toLowerCase().includes(q) ||
        l.tokenSymbol.toLowerCase().includes(q) ||
        l.assetPath.toLowerCase().includes(q) ||
        l.owner.toLowerCase().includes(q) ||
        l.tokenId.toLowerCase().includes(q) ||
        resolveDisplayPoolName(l).toLowerCase().includes(q)
      );
    });

    const toBigInt = (s: string | number | undefined) => {
      const clean = String(s ?? '0').trim();
      return /^\d+$/.test(clean) ? BigInt(clean) : 0n;
    };

    return [...list].sort((a, b) => {
      if (sortBy === 'soonest') {
        const ta = a.infiniteLock && a.cooldownTriggeredAt === 0 ? Number.MAX_SAFE_INTEGER : a.unlockAt || Number.MAX_SAFE_INTEGER;
        const tb = b.infiniteLock && b.cooldownTriggeredAt === 0 ? Number.MAX_SAFE_INTEGER : b.unlockAt || Number.MAX_SAFE_INTEGER;
        return ta - tb;
      }
      if (sortBy === 'largest') {
        const va = toBigInt(a.position?.liquidity || a.remainingAmount);
        const vb = toBigInt(b.position?.liquidity || b.remainingAmount);
        return vb > va ? 1 : vb < va ? -1 : 0;
      }
      return b.id - a.id;
    });
  }, [locks, query, kindFilter, statusFilter, sortBy]);

  const progressFor = (l: LockItem) =>
    l.infiniteLock
      ? l.cooldownTriggeredAt > 0
        ? lockProgressPercent(l.cooldownTriggeredAt, l.unlockAt, nowUnix)
        : 100
      : lockProgressPercent(l.startTime, l.unlockAt, nowUnix);

  return (
    <div className="space-y-4">
      {/* Single-Row Clean Toolbar */}
      <div className="vault-card flex flex-wrap items-center gap-2.5 rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-2.5 dark:border-white/[0.07] dark:bg-[#111116]">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pool, symbol, lock #ID, or g1... owner"
            className="h-9 w-full rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] pr-3 pl-9 text-[13px] text-[#09090B] placeholder:text-[#71717A] outline-none transition focus:border-[#3B82F6] dark:border-white/[0.07] dark:bg-[#16161E] dark:text-[#FAFAFA] dark:placeholder:text-[#6B7280]"
          />
        </div>

        {/* Inline Asset Filter Pills */}
        <div className="inline-flex rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] p-0.5 dark:border-white/[0.07] dark:bg-[#16161E]">
          {(
            [
              ['all', 'All'],
              ['lp_nft', 'LP NFT'],
              ['grc20', 'GRC-20'],
              ['coin', 'GNOT'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setKindFilter(k)}
              className={`rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium transition ${
                kindFilter === k
                  ? 'bg-[#FFFFFF] text-[#09090B] shadow-xs dark:bg-white/[0.1] dark:text-[#FAFAFA]'
                  : 'text-[#52525B] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Status Select */}
        <div className="relative">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="h-9 appearance-none rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] pl-3 pr-7 text-[12px] font-medium text-[#09090B] outline-none focus:border-[#3B82F6] dark:border-white/[0.07] dark:bg-[#16161E] dark:text-[#FAFAFA]"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="infinite">Perpetual</option>
            <option value="unlockable">Unlockable</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
        </div>

        {/* Sort Select */}
        <div className="relative">
          <select
            aria-label="Sort locks"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="h-9 appearance-none rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] pl-3 pr-7 text-[12px] font-medium text-[#09090B] outline-none focus:border-[#3B82F6] dark:border-white/[0.07] dark:bg-[#16161E] dark:text-[#FAFAFA]"
          >
            <option value="newest">Sort: Newest</option>
            <option value="soonest">Sort: Soonest Unlock</option>
            <option value="largest">Sort: Largest</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
        </div>

        {/* Desktop Table | Cards View Toggle */}
        <div className="hidden rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] p-0.5 dark:border-white/[0.07] dark:bg-[#16161E] md:inline-flex">
          <button
            onClick={() => setViewMode('table')}
            aria-label="Table view"
            className={`rounded-[8px] p-1.5 transition ${
              viewMode === 'table'
                ? 'bg-[#FFFFFF] text-[#09090B] shadow-xs dark:bg-white/[0.1] dark:text-[#FAFAFA]'
                : 'text-[#71717A] hover:text-[#09090B] dark:text-[#6B7280] dark:hover:text-[#FAFAFA]'
            }`}
          >
            <List className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode('cards')}
            aria-label="Cards view"
            className={`rounded-[8px] p-1.5 transition ${
              viewMode === 'cards'
                ? 'bg-[#FFFFFF] text-[#09090B] shadow-xs dark:bg-white/[0.1] dark:text-[#FAFAFA]'
                : 'text-[#71717A] hover:text-[#09090B] dark:text-[#6B7280] dark:hover:text-[#FAFAFA]'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] px-6 py-14 text-center dark:border-white/[0.07] dark:bg-[#111116]">
          <Layers className="mx-auto h-8 w-8 text-[#71717A]" />
          <h3 className="mt-3 text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
            No matching vaults found
          </h3>
          <p className="mt-1 text-[13px] text-[#71717A] dark:text-[#6B7280]">
            Adjust your filter or deploy a new liquidity or token lock.
          </p>
          <button
            onClick={onGoCreateLock}
            className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] bg-[#09090B] px-4 py-2 text-[12px] font-medium text-[#FFFFFF] hover:bg-[#27272A] dark:bg-[#FAFAFA] dark:text-[#09090C] dark:hover:bg-[#E4E4E7]"
          >
            Create Lock
          </button>
        </div>
      ) : (
        <>
          {/* Institutional Data Table (Desktop when Table mode active) */}
          {viewMode === 'table' && (
            <div className="vault-card hidden overflow-hidden rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] dark:border-white/[0.07] dark:bg-[#111116] md:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="h-10 border-b border-[#E4E4E7] text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:border-white/[0.06] dark:text-[#6B7280]">
                      <th className="px-4 font-medium">Vault</th>
                      <th className="px-3 font-medium">Type</th>
                      <th className="px-3 text-right font-medium">Principal / Pool</th>
                      <th className="px-3 font-medium">Status</th>
                      <th className="px-3 text-right font-medium">Unlock Countdown</th>
                      <th className="px-3 font-medium">Owner</th>
                      <th className="px-4 text-right font-medium">Proof</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7]/70 dark:divide-white/[0.06]">
                    {filtered.map((l) => {
                      const pct = progressFor(l);
                      return (
                        <tr
                          key={l.id}
                          onClick={() => onInspectLock(l)}
                          className="group h-[60px] cursor-pointer transition-colors hover:bg-[#F3F4F6]/60 dark:hover:bg-white/[0.025]"
                        >
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="font-mono text-[11px] text-[#71717A] tabular-nums dark:text-[#6B7280]">
                                #{l.id}
                              </span>
                              <div className="min-w-0">
                                <div className="truncate text-[13px] font-medium text-[#09090B] group-hover:text-[#2563EB] dark:text-[#FAFAFA] dark:group-hover:text-[#60A5FA]">
                                  {l.title}
                                </div>
                                <div className="truncate text-[11px] text-[#71717A] dark:text-[#6B7280]">
                                  {l.kind === 'lp_nft'
                                    ? `${l.position?.dexName || l.adapterId} · NFT #${l.tokenId}${l.feeClaimCount > 0 ? ` · ${l.feeClaimCount} fee harvest${l.feeClaimCount === 1 ? '' : 's'}` : ''}`
                                    : l.isVesting
                                      ? 'Linear Vesting Schedule'
                                      : shortAddress(l.assetPath, 18, 8)}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <KindBadge kind={l.kind} />
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="font-mono text-[13px] font-medium text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                              {l.kind === 'lp_nft'
                                ? resolveDisplayPoolName(l)
                                : `${formatTokenAmount(l.remainingAmount, l.tokenDecimals)} ${l.tokenSymbol}`}
                            </div>
                            {(() => {
                              const feeLine = resolveFeeSummaryLine(l);
                              return feeLine ? (
                                <div className="font-mono text-[11px] text-[#71717A] tabular-nums dark:text-[#6B7280]">
                                  Fees: {feeLine}
                                </div>
                              ) : null;
                            })()}
                          </td>
                          <td className="px-3 py-2.5">
                            <StatusBadge status={l.status} />
                          </td>
                          <td
                            className="px-3 py-2.5 text-right"
                            title={l.unlockAt > 0 ? formatDateTime(l.unlockAt) : 'No fixed expiry'}
                          >
                            <div className="font-mono text-[12px] font-medium text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                              {l.infiniteLock && l.cooldownTriggeredAt === 0 ? (
                                <span className="inline-flex items-center gap-1">
                                  <InfinityIcon className="h-3.5 w-3.5 text-[#60A5FA]" />
                                  {formatDuration(l.cooldownSeconds)} notice
                                </span>
                              ) : l.withdrawn ? (
                                <span className="text-[#71717A]">Withdrawn</span>
                              ) : (
                                formatCountdown(l.unlockAt, nowUnix)
                              )}
                            </div>
                            <div className="mt-1.5 ml-auto h-[2px] w-24 overflow-hidden rounded-full bg-[#E4E4E7] dark:bg-white/[0.08]">
                              <div
                                className={`h-full rounded-full ${
                                  l.status === 'cooldown'
                                    ? 'bg-amber-500'
                                    : l.status === 'infinite'
                                      ? 'bg-[#60A5FA]'
                                      : l.status === 'withdrawn'
                                        ? 'bg-zinc-500'
                                        : 'bg-[#3B82F6]'
                                }`}
                                style={{ width: `${Math.max(4, pct)}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[12px] text-[#52525B] dark:text-[#A1A1AA]">
                            {shortAddress(l.owner, 6, 4)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#52525B] transition group-hover:text-[#2563EB] dark:text-[#A1A1AA] dark:group-hover:text-[#60A5FA]">
                              Verify
                              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Compact Cards View (Always shown on Mobile; optional on Desktop) */}
          <div
            className={`grid grid-cols-1 gap-3.5 lg:grid-cols-2 ${
              viewMode === 'table' ? 'md:hidden' : ''
            }`}
          >
            {filtered.map((l) => {
              const pct = progressFor(l);
              return (
                <div
                  key={l.id}
                  onClick={() => onInspectLock(l)}
                  className="vault-card group cursor-pointer rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-4 transition-colors hover:border-[#D4D4D8] dark:border-white/[0.07] dark:bg-[#111116] dark:hover:border-white/[0.15]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-[#71717A] tabular-nums dark:text-[#6B7280]">
                          #{l.id}
                        </span>
                        <KindBadge kind={l.kind} />
                      </div>
                      <h3 className="mt-1.5 truncate text-[15px] font-semibold tracking-[-0.01em] text-[#09090B] group-hover:text-[#2563EB] dark:text-[#FAFAFA] dark:group-hover:text-[#60A5FA]">
                        {l.title}
                      </h3>
                    </div>
                    <StatusBadge status={l.status} />
                  </div>

                  <div className="mt-3.5 grid grid-cols-2 gap-3 rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-3 dark:border-white/[0.06] dark:bg-[#16161E]">
                    <div>
                      <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                        {l.kind === 'lp_nft' ? 'Pool Position' : 'Locked Balance'}
                      </div>
                      <div className="mt-1 font-mono text-[13px] font-medium text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                        {l.kind === 'lp_nft'
                          ? resolveDisplayPoolName(l)
                          : `${formatTokenAmount(l.remainingAmount, l.tokenDecimals)} ${l.tokenSymbol}`}
                      </div>
                      {(() => {
                        const feeLine = resolveFeeSummaryLine(l);
                        return feeLine ? (
                          <div className="mt-0.5 font-mono text-[11px] text-[#71717A] tabular-nums dark:text-[#6B7280]">
                            Fees: {feeLine}
                          </div>
                        ) : null;
                      })()}
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                        {l.infiniteLock && l.cooldownTriggeredAt === 0 ? 'Protection' : 'Countdown'}
                      </div>
                      <div className="mt-1 font-mono text-[13px] font-medium text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                        {l.infiniteLock && l.cooldownTriggeredAt === 0
                          ? `${formatDuration(l.cooldownSeconds)} notice`
                          : l.withdrawn
                            ? 'Withdrawn'
                            : formatCountdown(l.unlockAt, nowUnix)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 h-[2px] w-full overflow-hidden rounded-full bg-[#E4E4E7] dark:bg-white/[0.07]">
                    <div
                      className={`h-full rounded-full ${
                        l.status === 'cooldown' ? 'bg-amber-500' : 'bg-[#3B82F6]'
                      }`}
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[12px] text-[#71717A] dark:text-[#6B7280]">
                    <span className="font-mono">{shortAddress(l.owner, 6, 4)}</span>
                    <span className="inline-flex items-center gap-1 font-medium text-[#52525B] group-hover:text-[#2563EB] dark:text-[#A1A1AA] dark:group-hover:text-[#60A5FA]">
                      Verify Proof
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
