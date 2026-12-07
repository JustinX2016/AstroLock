import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Copy,
  Layers,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { formatTokenAmount, safeCopyText, shortAddress } from '../lib/format';
import type { DEXAdapterInfo, DEXPoolInfo, GnoNetwork } from '../types/astrolock';

interface AdaptersViewProps {
  network: GnoNetwork;
  adapters: DEXAdapterInfo[];
  pendingAdapters: DEXAdapterInfo[];
  pools: DEXPoolInfo[];
  realmAddress: string;
  isAdmin: boolean;
  adminAddress: string;
  walletAddress: string;
  onGoLockLP: () => void;
  onApproveAdapter: (adapter: DEXAdapterInfo) => Promise<void>;
  onMintSamplePosition: () => Promise<void>;
  onFaucetTokens: () => Promise<void>;
  onAccrueFees: () => Promise<void>;
}

function formatFeeBps(bps: number): string {
  const pct = bps / 100;
  return `${pct}%`;
}

export function AdaptersView({
  network,
  adapters,
  pendingAdapters,
  pools,
  realmAddress,
  isAdmin,
  adminAddress,
  walletAddress,
  onGoLockLP,
  onApproveAdapter,
  onMintSamplePosition,
  onFaucetTokens,
  onAccrueFees,
}: AdaptersViewProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [devOpen, setDevOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmPending, setConfirmPending] = useState<DEXAdapterInfo | null>(null);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  const cliReference =
    network.id === 'onyx-1'
      ? `# Onyx-1 Testnet Realms\nLocker:    ${network.lockerPkgPath}\nDEX:       ${network.mockDexPkgPath}\nGnoSwap:   ${network.gnoswapGnftPkgPath}\n\n# Claim 10,000 ASTRO test tokens\ngnokey maketx call -pkgpath "${network.lockerPkgPath.replace(/\/astrolock$/, '/astro_token')}" -func "Faucet" -gas-fee 1000000ugnot -gas-wanted 10000000 -broadcast -chainid onyx-1 -remote ${network.rpcUrl} <key>`
      : `# Start local gnodev node\n.\\scripts\\start-gnodev.ps1\n\n# Approve local DEX adapter\ngnokey maketx call -pkgpath "${network.lockerPkgPath}" -func "ApproveAdapter" -args "gnoswap" -gas-fee 1000000ugnot -gas-wanted 5000000 -broadcast -chainid dev -remote http://127.0.0.1:26657 test1`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#09090B] dark:text-[#FAFAFA]">
            DEX &amp; Pools
          </h2>
          <p className="mt-0.5 text-[13px] text-[#71717A] dark:text-[#6B7280]">
            Live on-chain liquidity pools and approved cross-realm position custody adapters on {network.name}.
          </p>
        </div>
        <span className="rounded-[8px] border border-[#E4E4E7] bg-[#F3F4F6] px-2.5 py-1 font-mono text-[11px] text-[#52525B] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#A1A1AA]">
          Vault: {shortAddress(realmAddress, 8, 5)}
        </span>
      </div>

      {/* Live AMM Liquidity Pools */}
      <div className="space-y-3">
        <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
          Active Liquidity Pools ({pools.length})
        </div>

        {pools.length === 0 ? (
          <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-6 text-[13px] text-[#71717A] dark:border-white/[0.07] dark:bg-[#111116] dark:text-[#6B7280]">
            No pools indexed on this network yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {pools.map((pool) => (
              <div
                key={pool.key}
                className="vault-card overflow-hidden rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] dark:border-white/[0.07] dark:bg-[#111116]"
              >
                <div className="flex items-center justify-between gap-3 px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span className="text-[15px] font-semibold tracking-[-0.01em] text-[#09090B] dark:text-[#FAFAFA]">
                      {pool.token0Symbol} / {pool.token1Symbol}
                    </span>
                    <span className="rounded-[6px] border border-[#E4E4E7] bg-[#F3F4F6] px-2 py-0.5 font-mono text-[11px] font-medium text-[#52525B] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#A1A1AA]">
                      {formatFeeBps(pool.feeBps)}
                    </span>
                  </div>
                  <button
                    onClick={onGoLockLP}
                    className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-[#D4D4D8] px-3 text-[12px] font-medium text-[#09090B] transition hover:bg-[#F3F4F6] dark:border-white/[0.13] dark:text-[#FAFAFA] dark:hover:bg-white/[0.05]"
                  >
                    Lock LP
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-3 divide-x divide-[#E4E4E7] border-t border-[#E4E4E7] bg-[#F8F9FB] dark:divide-white/[0.06] dark:border-white/[0.06] dark:bg-[#16161E]">
                  <div className="px-4 py-3">
                    <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                      Reserves
                    </div>
                    <div className="mt-1 font-mono text-[12px] font-medium text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                      {formatTokenAmount(pool.reserve0, 6)} {pool.token0Symbol}
                    </div>
                    <div className="font-mono text-[11px] text-[#71717A] tabular-nums dark:text-[#6B7280]">
                      {formatTokenAmount(pool.reserve1, 6)} {pool.token1Symbol}
                    </div>
                  </div>
                  <div className="px-4 py-3">
                    <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                      Swaps
                    </div>
                    <div className="mt-1 font-mono text-[14px] font-semibold text-[#09090B] tabular-nums dark:text-[#FAFAFA]">
                      {pool.swapCount}
                    </div>
                    <div className="font-mono text-[11px] text-[#71717A] tabular-nums dark:text-[#6B7280]">
                      Liq {Number(pool.totalLiquidity).toLocaleString()}
                    </div>
                  </div>
                  <div className="px-4 py-3">
                    <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
                      Fees Earned
                    </div>
                    <div className="mt-1 font-mono text-[12px] font-medium text-emerald-600 tabular-nums dark:text-emerald-400">
                      {formatTokenAmount(pool.totalFees0, 6)} {pool.token0Symbol}
                    </div>
                    <div className="font-mono text-[11px] text-[#71717A] tabular-nums dark:text-[#6B7280]">
                      {formatTokenAmount(pool.totalFees1, 6)} {pool.token1Symbol}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Registered DEX Position Adapters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A] dark:text-[#6B7280]">
            Approved DEX Custody Adapters ({adapters.length})
          </div>
          {adminAddress && (
            <span className="font-mono text-[11px] text-[#71717A] dark:text-[#6B7280]">
              Admin: {shortAddress(adminAddress, 6, 4)}
              {walletAddress && isAdmin ? ' (You)' : ''}
            </span>
          )}
        </div>

        <div className="flex items-start gap-2 rounded-[10px] border border-amber-500/25 bg-amber-500/[0.06] px-3.5 py-2.5 text-[12px] text-amber-800 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <span>
            Never send LP Position NFTs or GRC-20 tokens directly to an escrow vault address — assets sent directly without{' '}
            <code className="font-mono font-semibold">LockLPPosition</code> cannot be recovered.
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {adapters.map((a) => (
            <div
              key={a.id}
              className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-4 dark:border-white/[0.07] dark:bg-[#111116]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span className="text-[14px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    {a.dexName}
                  </span>
                </div>
                <span className="rounded-[6px] border border-[#E4E4E7] bg-[#F3F4F6] px-2 py-0.5 font-mono text-[11px] text-[#52525B] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#A1A1AA]">
                  {a.id}
                </span>
              </div>
              <div className="mt-3 space-y-1 font-mono text-[11px] text-[#71717A] dark:text-[#6B7280]">
                <div className="truncate">Collection: {a.collectionPath}</div>
                <div className="truncate">Escrow Vault: {a.vaultAddress}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Pending Adapters awaiting Admin Approval */}
        {pendingAdapters.length > 0 && (
          <div className="space-y-2 pt-2">
            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-amber-600 dark:text-amber-400">
              Pending Approval ({pendingAdapters.length})
            </div>
            {pendingAdapters.map((p) => {
              const collectionUrl = `${network.gnowebUrl}/${p.collectionPath.replace(/^gno\.land\//, '')}`;
              return (
                <div
                  key={`${p.id}-${p.vaultAddress}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-amber-500/25 bg-amber-500/[0.06] p-3.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[13px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      {p.dexName} <span className="font-mono text-[11px]">({p.id})</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[#71717A] dark:text-[#6B7280]">
                      <span>Collection: {p.collectionPath}</span>
                      <a
                        href={collectionUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                      >
                        Inspect
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="truncate font-mono text-[11px] text-[#71717A] dark:text-[#6B7280]">
                      Vault Address: {p.vaultAddress || '—'}
                    </div>
                  </div>
                  {isAdmin ? (
                    <button
                      type="button"
                      disabled={busy === `approve-${p.id}`}
                      onClick={() => setConfirmPending(p)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-[#2563EB] px-3 text-[12px] font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-50 dark:bg-[#3B82F6]"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Approve Adapter
                    </button>
                  ) : (
                    <span className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#E4E4E7] bg-[#F3F4F6] px-3 text-[11px] font-medium text-[#71717A] dark:border-white/[0.08] dark:bg-[#16161E] dark:text-[#6B7280]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Admin only ({shortAddress(adminAddress, 6, 4)})
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Collapsed Testnet & Dev Tools Accordion */}
      <div className="vault-card overflow-hidden rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] dark:border-white/[0.07] dark:bg-[#111116]">
        <button
          type="button"
          onClick={() => setDevOpen((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left transition hover:bg-[#F8F9FB] dark:hover:bg-white/[0.02]"
        >
          <span className="flex items-center gap-2 text-[13px] font-medium text-[#09090B] dark:text-[#FAFAFA]">
            <Terminal className="h-4 w-4 text-[#71717A]" />
            Testnet &amp; Developer Tools
          </span>
          {devOpen ? (
            <ChevronUp className="h-4 w-4 text-[#71717A]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#71717A]" />
          )}
        </button>

        {devOpen && (
          <div className="space-y-4 border-t border-[#E4E4E7] p-5 dark:border-white/[0.07]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                disabled={busy === 'faucet'}
                onClick={() => run('faucet', onFaucetTokens)}
                className="flex flex-col items-start rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-3.5 text-left transition hover:border-[#D4D4D8] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#16161E] dark:hover:border-white/[0.16]"
              >
                <Coins className="h-4 w-4 text-[#71717A]" />
                <span className="mt-2 text-[13px] font-medium text-[#09090B] dark:text-[#FAFAFA]">
                  Faucet ASTRO Tokens
                </span>
                <span className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#6B7280]">
                  Mints test GRC-20 tokens for locking &amp; LP testing.
                </span>
              </button>

              {network.id === 'dev' && (
                <>
                  <button
                    disabled={busy === 'mint'}
                    onClick={() => run('mint', onMintSamplePosition)}
                    className="flex flex-col items-start rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-3.5 text-left transition hover:border-[#D4D4D8] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#16161E] dark:hover:border-white/[0.16]"
                  >
                    <Layers className="h-4 w-4 text-[#71717A]" />
                    <span className="mt-2 text-[13px] font-medium text-[#09090B] dark:text-[#FAFAFA]">
                      Mint Sample LP NFT
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#6B7280]">
                      Creates a local devnet LP Position NFT in your wallet.
                    </span>
                  </button>

                  <button
                    disabled={busy === 'fees'}
                    onClick={() => run('fees', onAccrueFees)}
                    className="flex flex-col items-start rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-3.5 text-left transition hover:border-[#D4D4D8] disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#16161E] dark:hover:border-white/[0.16]"
                  >
                    <Sparkles className="h-4 w-4 text-[#71717A]" />
                    <span className="mt-2 text-[13px] font-medium text-[#09090B] dark:text-[#FAFAFA]">
                      Simulate Swap Fees
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#71717A] dark:text-[#6B7280]">
                      Accrues test fees onto local locked LP positions.
                    </span>
                  </button>
                </>
              )}
            </div>

            <div className="rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-4 dark:border-white/[0.08] dark:bg-[#0D0D12]">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  CLI Reference ({network.chainId})
                </span>
                <button
                  onClick={async () => {
                    const ok = await safeCopyText(cliReference);
                    if (!ok) return;
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-[6px] border border-[#E4E4E7] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium text-[#09090B] dark:border-white/[0.1] dark:bg-[#16161E] dark:text-[#FAFAFA]"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-[#09090B] dark:text-[#93C5FD]">
                {cliReference}
              </pre>
            </div>
          </div>
        )}
      </div>

      {/* Confirm Adapter Approval Modal */}
      {confirmPending && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setConfirmPending(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm DEX Adapter Approval"
            onClick={(e) => e.stopPropagation()}
            className="vault-card w-full max-w-md rounded-[16px] border border-[#E4E4E7] bg-[#FFFFFF] p-6 shadow-2xl dark:border-white/[0.12] dark:bg-[#111116]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
                <h3 className="text-[16px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  Approve DEX Adapter
                </h3>
              </div>
              <button
                onClick={() => setConfirmPending(null)}
                aria-label="Close approval confirmation"
                className="rounded-[8px] p-1 text-[#71717A] hover:bg-[#F3F4F6] dark:hover:bg-white/[0.06]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-[12px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
              Approved adapters become permanent on-chain custody targets. Verify the exact pinned vault and NFT collection before signing.
            </p>

            <div className="mt-4 space-y-2 rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-3 font-mono text-[11px] dark:border-white/[0.08] dark:bg-[#16161E]">
              <div className="flex justify-between gap-2">
                <span className="text-[#71717A]">Adapter ID</span>
                <span className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">{confirmPending.id}</span>
              </div>
              <div className="break-all">
                <div className="text-[#71717A]">Escrow Vault</div>
                <div className="text-[#09090B] dark:text-[#FAFAFA]">{confirmPending.vaultAddress}</div>
              </div>
              <div className="break-all">
                <div className="text-[#71717A]">Collection Path</div>
                <div className="text-[#09090B] dark:text-[#FAFAFA]">{confirmPending.collectionPath}</div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPending(null)}
                className="h-9 rounded-[10px] border border-[#D4D4D8] px-3.5 text-[12px] font-medium text-[#09090B] dark:border-white/[0.12] dark:text-[#FAFAFA]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy === `approve-${confirmPending.id}`}
                onClick={() =>
                  run(`approve-${confirmPending.id}`, async () => {
                    await onApproveAdapter(confirmPending);
                    setConfirmPending(null);
                  })
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#2563EB] px-4 text-[12px] font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {busy === `approve-${confirmPending.id}` ? 'Signing...' : 'Confirm & Approve'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
