import {
  ArrowUpRight,
  Blocks,
  BookOpen,
  Compass,
  FolderLock,
  PlusCircle,
} from 'lucide-react';
import type { ActiveTab, GnoNetwork } from '../types/astrolock';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  totalLocks: number;
  myLocksCount: number;
  adapterCount: number;
  network: GnoNetwork;
}

function AstroLockMark() {
  return (
    <div className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] text-[#09090B] dark:border-white/[0.12] dark:bg-[#16161E] dark:text-[#FAFAFA]">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="h-4.5 w-4.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Geometric orbital vault-shield mark */}
        <path d="M12 3L4.5 6.5V11.8C4.5 16.4 7.7 20.1 12 21.5C16.3 20.1 19.5 16.4 19.5 11.8V6.5L12 3Z" />
        <rect x="9.25" y="11" width="5.5" height="4.5" rx="1" />
        <path d="M10.25 11V9.5a1.75 1.75 0 0 1 3.5 0V11" />
      </svg>
    </div>
  );
}

export function Sidebar({
  activeTab,
  onSelectTab,
  totalLocks,
  myLocksCount,
  adapterCount,
  network,
}: SidebarProps) {
  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'explorer', label: 'Explorer', icon: Compass, badge: totalLocks },
    { id: 'create-lock', label: 'Create Lock', icon: PlusCircle },
    { id: 'my-locks', label: 'Your Locks', icon: FolderLock, badge: myLocksCount },
    { id: 'dex-pools', label: 'DEX & Pools', icon: Blocks, badge: adapterCount },
    { id: 'docs', label: 'Docs', icon: BookOpen },
  ];

  const gnowebUrl = `${network.gnowebUrl}/${network.lockerPkgPath.replace(/^gno\.land\//, '')}`;

  return (
    <aside className="flex w-full flex-col border-b border-[#E4E4E7] bg-[#FFFFFF]/90 backdrop-blur-xl dark:border-white/[0.07] dark:bg-[#0B0B0F]/95 lg:min-h-screen lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0">
      {/* Brand */}
      <div className="flex h-14 items-center gap-2.5 border-b border-[#E4E4E7] px-4 dark:border-white/[0.07]">
        <AstroLockMark />
        <div className="flex items-center gap-2">
          <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#09090B] dark:text-[#FAFAFA]">
            AstroLock
          </span>
          <span className="rounded-[5px] border border-[#E4E4E7] bg-[#F3F4F6] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#52525B] dark:border-white/[0.09] dark:bg-white/[0.04] dark:text-[#A1A1AA]">
            GNO
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex flex-row gap-1 overflow-x-auto p-2.5 lg:flex-1 lg:flex-col lg:overflow-visible">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`group flex shrink-0 items-center justify-between rounded-[10px] px-3 py-2 text-[13px] font-medium transition-colors ${
                active
                  ? 'border border-[#E4E4E7] bg-[#F3F4F6] text-[#09090B] dark:border-white/[0.11] dark:bg-white/[0.06] dark:text-[#FAFAFA]'
                  : 'border border-transparent text-[#52525B] hover:bg-[#F3F4F6]/70 hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:bg-white/[0.03] dark:hover:text-[#FAFAFA]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 transition-colors ${
                    active
                      ? 'text-[#2563EB] dark:text-[#60A5FA]'
                      : 'text-[#71717A] group-hover:text-[#09090B] dark:text-[#6B7280] dark:group-hover:text-[#FAFAFA]'
                  }`}
                />
                <span>{item.label}</span>
              </span>
              {typeof item.badge === 'number' && (
                <span className="ml-2 font-mono text-[11px] text-[#71717A] tabular-nums dark:text-[#6B7280]">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Quiet Vault Footer */}
      <div className="hidden border-t border-[#E4E4E7] px-4 py-3.5 dark:border-white/[0.07] lg:block">
        <a
          href={gnowebUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center justify-between text-[12px] text-[#71717A] transition-colors hover:text-[#09090B] dark:text-[#6B7280] dark:hover:text-[#FAFAFA]"
        >
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Non-Custodial Vault
          </span>
          <span className="inline-flex items-center gap-0.5 font-mono text-[11px]">
            GnoWeb
            <ArrowUpRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </a>
      </div>
    </aside>
  );
}
