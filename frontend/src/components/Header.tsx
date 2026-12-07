import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Wallet,
} from 'lucide-react';
import { GNO_NETWORKS } from '../lib/networks';
import { safeCopyText, shortAddress } from '../lib/format';
import type { GnoNetwork } from '../types/astrolock';

interface HeaderProps {
  network: GnoNetwork;
  onSelectNetwork: (net: GnoNetwork) => void;
  mode: 'live' | 'sandbox';
  onToggleMode: (mode: 'live' | 'sandbox') => void;
  rpcConnected: boolean;
  realmAddress: string;
  loading: boolean;
  onRefresh: () => void;
  walletAddress: string;
  walletKind: 'adena' | 'demo' | null;
  onConnectAdena: () => void;
  onConnectDemo: () => void;
  onDisconnect: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
}

export function Header({
  network,
  onSelectNetwork,
  mode,
  onToggleMode,
  rpcConnected,
  realmAddress,
  loading,
  onRefresh,
  walletAddress,
  walletKind,
  onConnectAdena,
  onConnectDemo,
  onDisconnect,
  darkMode,
  onToggleDark,
}: HeaderProps) {
  const [rpcMenuOpen, setRpcMenuOpen] = useState(false);
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const [copiedRealm, setCopiedRealm] = useState(false);
  const rpcRef = useRef<HTMLDivElement>(null);
  const walletRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRpcMenuOpen(false);
        setWalletMenuOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (rpcRef.current && !rpcRef.current.contains(e.target as Node)) {
        setRpcMenuOpen(false);
      }
      if (walletRef.current && !walletRef.current.contains(e.target as Node)) {
        setWalletMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const isLive = mode === 'live' && rpcConnected;
  const gnowebUrl = `${network.gnowebUrl}/${network.lockerPkgPath.replace(/^gno\.land\//, '')}`;

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[#E4E4E7] bg-[#FFFFFF]/85 px-4 backdrop-blur-xl dark:border-white/[0.07] dark:bg-[#09090C]/80 sm:px-6">
      {/* Left: Network + Compact RPC Status Popover */}
      <div className="flex items-center gap-2">
        <div className="relative">
          <select
            aria-label="Select Gno.land Network"
            value={network.id}
            onChange={(e) => {
              const found = GNO_NETWORKS.find((n) => n.id === e.target.value);
              if (found) onSelectNetwork(found);
            }}
            className="h-8 appearance-none rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] pr-7 pl-3 text-[12px] font-medium text-[#09090B] outline-none transition hover:border-[#D4D4D8] focus:border-[#3B82F6] dark:border-white/[0.09] dark:bg-[#16161E] dark:text-[#FAFAFA] dark:hover:border-white/[0.16]"
          >
            {GNO_NETWORKS.map((net) => (
              <option key={net.id} value={net.id}>
                {net.name}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
        </div>

        {/* RPC Telemetry Pill + Popover */}
        <div className="relative" ref={rpcRef}>
          <button
            onClick={() => setRpcMenuOpen((v) => !v)}
            className="inline-flex h-8 items-center gap-2 rounded-[10px] border border-[#E4E4E7] bg-[#FFFFFF] px-2.5 text-[12px] font-medium text-[#52525B] transition hover:border-[#D4D4D8] hover:text-[#09090B] dark:border-white/[0.09] dark:bg-[#111116] dark:text-[#A1A1AA] dark:hover:border-white/[0.16] dark:hover:text-[#FAFAFA]"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isLive ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span>{isLive ? 'Live RPC' : 'Sandbox'}</span>
            <ChevronDown className="h-3 w-3 opacity-60" />
          </button>

          {rpcMenuOpen && (
            <div className="vault-card absolute left-0 mt-2 w-80 rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-4 shadow-xl dark:border-white/[0.11] dark:bg-[#111116]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                  Connection Mode
                </span>
                <div className="inline-flex rounded-[8px] border border-[#E4E4E7] bg-[#F3F4F6] p-0.5 dark:border-white/[0.08] dark:bg-[#16161E]">
                  <button
                    onClick={() => onToggleMode('live')}
                    className={`rounded-[6px] px-2 py-1 text-[11px] font-medium transition ${
                      mode === 'live'
                        ? 'bg-[#FFFFFF] text-[#09090B] shadow-xs dark:bg-white/[0.1] dark:text-[#FAFAFA]'
                        : 'text-[#71717A] hover:text-[#09090B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    Live RPC
                  </button>
                  <button
                    onClick={() => onToggleMode('sandbox')}
                    className={`rounded-[6px] px-2 py-1 text-[11px] font-medium transition ${
                      mode === 'sandbox'
                        ? 'bg-[#FFFFFF] text-[#09090B] shadow-xs dark:bg-white/[0.1] dark:text-[#FAFAFA]'
                        : 'text-[#71717A] hover:text-[#09090B] dark:text-[#A1A1AA]'
                    }`}
                  >
                    Sandbox
                  </button>
                </div>
              </div>

              <div className="mt-3 space-y-2 border-t border-[#E4E4E7] pt-3 text-[12px] dark:border-white/[0.07]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#71717A] dark:text-[#6B7280]">Endpoint</span>
                  <span className="truncate font-mono text-[11px] text-[#09090B] dark:text-[#FAFAFA]">
                    {network.rpcUrl.replace(/^https?:\/\//, '')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#71717A] dark:text-[#6B7280]">Locker Realm</span>
                  <span className="truncate font-mono text-[11px] text-[#09090B] dark:text-[#FAFAFA]">
                    {shortAddress(network.lockerPkgPath, 14, 10)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#71717A] dark:text-[#6B7280]">Vault Spender</span>
                  <button
                    onClick={async () => {
                      if (await safeCopyText(realmAddress)) {
                        setCopiedRealm(true);
                        setTimeout(() => setCopiedRealm(false), 1500);
                      }
                    }}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                  >
                    {shortAddress(realmAddress, 8, 5)}
                    {copiedRealm ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-[#E4E4E7] pt-3 dark:border-white/[0.07]">
                <a
                  href={gnowebUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                >
                  Inspect on GnoWeb
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
                <button
                  onClick={() => {
                    onRefresh();
                    setRpcMenuOpen(false);
                  }}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#52525B] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                >
                  <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
                  Sync
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          onClick={onRefresh}
          disabled={loading}
          aria-label="Refresh on-chain state"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E4E4E7] bg-[#FFFFFF] text-[#52525B] transition hover:border-[#D4D4D8] hover:text-[#09090B] disabled:opacity-40 dark:border-white/[0.09] dark:bg-[#111116] dark:text-[#A1A1AA] dark:hover:border-white/[0.16] dark:hover:text-[#FAFAFA]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Right: Theme + Wallet */}
      <div className="flex items-center gap-2">
        <button
          onClick={onToggleDark}
          aria-label="Toggle color theme"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E4E4E7] bg-[#FFFFFF] text-[#52525B] transition hover:border-[#D4D4D8] hover:text-[#09090B] dark:border-white/[0.09] dark:bg-[#111116] dark:text-[#A1A1AA] dark:hover:border-white/[0.16] dark:hover:text-[#FAFAFA]"
        >
          {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        {walletAddress ? (
          <div className="flex h-8 items-center gap-2 rounded-[10px] border border-[#E4E4E7] bg-[#FFFFFF] pr-1.5 pl-2.5 dark:border-white/[0.11] dark:bg-[#16161E]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                walletKind === 'adena' ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span className="font-mono text-[12px] font-medium text-[#09090B] dark:text-[#FAFAFA]">
              {shortAddress(walletAddress, 6, 4)}
            </span>
            <span
              className={`rounded-[5px] px-1.5 py-0.5 text-[10px] font-medium ${
                walletKind === 'adena'
                  ? 'bg-[#F3F4F6] text-[#52525B] dark:bg-white/[0.06] dark:text-[#A1A1AA]'
                  : 'border border-amber-500/25 bg-amber-500/[0.1] text-amber-700 dark:text-amber-300'
              }`}
            >
              {walletKind === 'adena' ? 'Adena' : 'Read-Only'}
            </span>
            <button
              onClick={onDisconnect}
              aria-label="Disconnect wallet"
              className="rounded-[6px] p-1 text-[#71717A] transition hover:bg-[#F3F4F6] hover:text-[#09090B] dark:text-[#6B7280] dark:hover:bg-white/[0.08] dark:hover:text-[#FAFAFA]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="relative flex items-center gap-1.5" ref={walletRef}>
            <button
              onClick={onConnectAdena}
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-[#09090B] px-3.5 text-[12px] font-medium text-[#FFFFFF] transition hover:bg-[#27272A] dark:bg-[#FAFAFA] dark:text-[#09090C] dark:hover:bg-[#E4E4E7]"
            >
              <Wallet className="h-3.5 w-3.5" />
              Connect Adena
            </button>
            <button
              onClick={() => setWalletMenuOpen((v) => !v)}
              aria-label="More wallet options"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E4E4E7] bg-[#FFFFFF] text-[#52525B] transition hover:border-[#D4D4D8] hover:text-[#09090B] dark:border-white/[0.09] dark:bg-[#111116] dark:text-[#A1A1AA] dark:hover:border-white/[0.16] dark:hover:text-[#FAFAFA]"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            {walletMenuOpen && (
              <div className="vault-card absolute top-full right-0 mt-2 w-56 rounded-[12px] border border-[#E4E4E7] bg-[#FFFFFF] p-1.5 shadow-xl dark:border-white/[0.11] dark:bg-[#111116]">
                <button
                  onClick={() => {
                    onConnectAdena();
                    setWalletMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-[12px] font-medium text-[#09090B] hover:bg-[#F3F4F6] dark:text-[#FAFAFA] dark:hover:bg-white/[0.05]"
                >
                  <span>Adena Browser Extension</span>
                  <Wallet className="h-3.5 w-3.5 text-[#71717A]" />
                </button>
                <button
                  onClick={() => {
                    onConnectDemo();
                    setWalletMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-[12px] font-medium text-[#52525B] hover:bg-[#F3F4F6] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:bg-white/[0.05] dark:hover:text-[#FAFAFA]"
                >
                  <span>Preview Testnet Wallet</span>
                  <span className="font-mono text-[10px] text-[#71717A]">g1fh3y...</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
