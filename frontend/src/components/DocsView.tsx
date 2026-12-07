import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Blocks,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Coins,
  Copy,
  FileCode2,
  Globe,
  HelpCircle,
  Infinity as InfinityIcon,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Terminal,
  UserCheck,
} from 'lucide-react';
import { DOC_LANG_OPTIONS, getDocsCopy, type DocLang } from '../lib/docsI18n';
import { formatTokenAmount, safeCopyText, shortAddress } from '../lib/format';
import type { ActiveTab, AssetKind, DEXAdapterInfo, GnoNetwork } from '../types/astrolock';

interface DocsViewProps {
  network: GnoNetwork;
  realmAddress: string;
  adapters: DEXAdapterInfo[];
  lockFeeUgnot: number;
  contractVersion: number;
  gnoswapWithdrawalFeeBps: number;
  onNavigateTab: (tab: ActiveTab, createKind?: AssetKind) => void;
}

type DocSection = 'overview' | 'user-guide' | 'developer' | 'security-faq';

function CopyBlock({
  id,
  label,
  code,
  copiedId,
  onCopy,
}: {
  id: string;
  label: string;
  code: string;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}) {
  const isCopied = copiedId === id;
  return (
    <div className="overflow-hidden rounded-[12px] border border-[#E4E4E7] bg-[#F8F9FB] dark:border-white/[0.08] dark:bg-[#0D0D12]">
      <div className="flex items-center justify-between border-b border-[#E4E4E7] px-3.5 py-2 dark:border-white/[0.07]">
        <span className="font-mono text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
          {label}
        </span>
        <button
          type="button"
          onClick={() => onCopy(id, code)}
          className="inline-flex items-center gap-1 rounded-[6px] border border-[#E4E4E7] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium text-[#09090B] transition hover:bg-[#F3F4F6] dark:border-white/[0.1] dark:bg-[#16161E] dark:text-[#FAFAFA] dark:hover:bg-white/[0.08]"
        >
          {isCopied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
          {isCopied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[11.5px] leading-relaxed text-[#09090B] dark:text-[#93C5FD]">
        {code}
      </pre>
    </div>
  );
}

const WRITE_SIGNATURES = [
  'LockLPPosition(adapterID, tokenID, unlockAt, infiniteLock, cooldownSecs, feeRecipient, title, desc)',
  'LockGRC20(tokenKey, amount, unlockAt, isVesting, cliffAt, infiniteLock, cooldownSecs, beneficiary, title, desc)',
  'LockCoin(unlockAt, isVesting, cliffAt, infiniteLock, cooldownSecs, beneficiary, title, desc)',
  'CollectLPFees(lockID)',
  'Withdraw(lockID) / WithdrawWithoutFeeClaim(lockID)',
  'ExtendLock(lockID, newUnlockAt)',
  'ConvertToInfiniteLock(lockID, cooldownSecs) / TriggerInfiniteUnlock(lockID) / CancelInfiniteUnlock(lockID)',
  'AddGRC20Amount(lockID, extra) / SplitGRC20Lock(lockID, splitAmount, newOwner, newUnlockAt)',
  'SetFeeRecipient(lockID, addr) / TransferLockOwnership(lockID, newOwner)',
];

const READ_SIGNATURES = [
  'GetOverviewJSON()',
  'GetLocksJSON(offset, limit, filterKind, filterStatus)',
  'GetLockJSON(lockID)',
  'GetLocksByOwnerPaginatedJSON(ownerAddr, offset, limit)',
  'GetAdaptersJSON() / GetPendingAdaptersJSON()',
];

export function DocsView({
  network,
  realmAddress,
  adapters,
  lockFeeUgnot,
  contractVersion,
  gnoswapWithdrawalFeeBps,
  onNavigateTab,
}: DocsViewProps) {
  const [section, setSection] = useState<DocSection>('overview');
  const [lang, setLang] = useState<DocLang>('en');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleCopy = async (id: string, text: string) => {
    const ok = await safeCopyText(text);
    if (!ok) return;
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
  };

  const withdrawalFeePct = (gnoswapWithdrawalFeeBps / 100).toFixed(2).replace(/\.00$/, '');
  const typesPkgPath = network.lockerPkgPath.replace(/\/r\//, '/p/').replace(/\/(locker|astrolock)$/, '/astrolock_types');
  const gnowebRealmUrl = `${network.gnowebUrl}/${network.lockerPkgPath.replace(/^gno\.land\//, '')}`;

  const copy = useMemo(
    () =>
      getDocsCopy(lang, {
        withdrawalFeePct,
        shortRealmAddr: shortAddress(realmAddress, 7, 5),
        contractVersion,
        networkName: network.name,
      }),
    [contractVersion, lang, network.name, realmAddress, withdrawalFeePct],
  );

  const snippets = useMemo(() => {
    const adapterSnippet = `package mydex_adapter

import (
\t"chain"

\ttypes "${typesPkgPath}"
\t"gno.land/p/nt/grc721/v0"
\t"gno.land/r/nt/grc20reg/v0"
\t"${network.lockerPkgPath}"
\t"gno.land/r/mydex/gnft"
\t"gno.land/r/mydex/position"
)

const AdapterID = "mydex"

type myDexAdapter struct{}

var (
\tvaultAddr  address
\tlockerAddr address
\tinstance   = &myDexAdapter{}
)

func init(cur realm) {
\tvaultAddr = cur.Address()
\tlockerAddr = chain.PackageAddress("${network.lockerPkgPath}")
\tastrolock.ProposeAdapter(cross(cur), AdapterID, instance)
}

func (a *myDexAdapter) DEXName() string        { return "MyDEX" }
func (a *myDexAdapter) CollectionPath() string { return "gno.land/r/mydex/gnft" }
func (a *myDexAdapter) VaultAddress() address  { return vaultAddr }

func (a *myDexAdapter) OwnerOf(tokenID string) (address, error) {
\treturn gnft.OwnerOf(grc721.TokenID(tokenID))
}

func (a *myDexAdapter) TransferIn(cur realm, from address, tokenID string) error {
\tif cur.Previous().Address() != lockerAddr {
\t\tpanic("unauthorized: locker only")
\t}
\t// Reject burned or 0-liquidity positions before custody transfer
\treturn gnft.TransferFrom(cross(cur), from, vaultAddr, grc721.TokenID(tokenID))
}

func (a *myDexAdapter) TransferOut(cur realm, to address, tokenID string) error {
\tif cur.Previous().Address() != lockerAddr {
\t\tpanic("unauthorized: locker only")
\t}
\tif !to.IsValid() || to == vaultAddr {
\t\tpanic("invalid destination")
\t}
\treturn gnft.TransferFrom(cross(cur), vaultAddr, to, grc721.TokenID(tokenID))
}

func (a *myDexAdapter) CollectFees(cur realm, tokenID string, recipient address) (string, error) {
\tif cur.Previous().Address() != lockerAddr {
\t\tpanic("unauthorized: locker only")
\t}
\t// Measure pre/post BalanceOf(vaultAddr) delta via grc20reg.Get(tokenPath)
\t// and forward 100% net received tokens via tok.RealmTeller(0, cur).Transfer(...)
\treturn position.CollectFee(cross(cur), tokenID, recipient)
}`;

    const rpcSnippet = `import { qevalJSON } from './lib/gnoRpc';

// 1. Fetch protocol overview (realmAddress, lockFeeUgnot, active counters)
const overview = await fetchOverview(network);

// 2. Fetch paginated vaults (newest first)
const { total, chainTime, items } = await qevalJSON(
  network,
  '${network.lockerPkgPath}',
  'GetLocksJSON(0, 50, "", "")',
);

// 3. Direct Tendermint ABCI curl inspection (vm/qeval)
// base64("${network.lockerPkgPath}.GetOverviewJSON()")
curl -s -X POST ${network.rpcUrl} \\
  -H 'Content-Type: application/json' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"abci_query","params":{"path":"vm/qeval","data":"'$(printf '${network.lockerPkgPath}.GetOverviewJSON()' | base64)'"}}'`;

    const adenaSnippet = `const lockerPkg = '${network.lockerPkgPath}';
const gnftPkg = '${network.gnoswapGnftPkgPath || 'gno.land/r/gnoswap/gnft'}';
const vaultAddr = '${adapters[0]?.vaultAddress || realmAddress}';

await window.adena.DoContract({
  gasFee: 100_000,
  gasWanted: 15_000_000,
  memo: 'AstroLock: Approve & Lock LP Position',
  messages: [
    {
      type: '/vm.m_call',
      value: { caller: userAddress, send: '', pkg_path: gnftPkg, func: 'Approve', args: [vaultAddr, tokenId] },
    },
    {
      type: '/vm.m_call',
      value: {
        caller: userAddress,
        send: '${lockFeeUgnot > 0 ? `${lockFeeUgnot}ugnot` : ''}',
        pkg_path: lockerPkg,
        func: 'LockLPPosition',
        args: ['gnoswap', tokenId, String(unlockUnix), 'false', '0', userAddress, 'Pool Lock', ''],
      },
    },
  ],
});`;

    const cliSnippet = `# 1. Harvest accrued swap fees while LP stays locked
gnokey maketx call \\
  -pkgpath "${network.lockerPkgPath}" \\
  -func "CollectLPFees" \\
  -args "5" \\
  -gas-fee 1000000ugnot -gas-wanted 15000000 \\
  -broadcast -chainid ${network.chainId} -remote ${network.rpcUrl} <key_name>

# 2. Query any single vault proof JSON via gnokey
gnokey query vm/qeval -remote ${network.rpcUrl} -data "${network.lockerPkgPath}.GetLockJSON(5)"`;

    return { adapterSnippet, rpcSnippet, adenaSnippet, cliSnippet };
  }, [adapters, lockFeeUgnot, network, realmAddress, typesPkgPath]);

  const sectionTabs: { id: DocSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: copy.tabs.overview, icon: BookOpen },
    { id: 'user-guide', label: copy.tabs.userGuide, icon: UserCheck },
    { id: 'developer', label: copy.tabs.developer, icon: Code2 },
    { id: 'security-faq', label: copy.tabs.securityFaq, icon: ShieldCheck },
  ];

  const overviewIcons = [Layers, Sparkles, Coins];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-6 dark:border-white/[0.07] dark:bg-[#111116]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA]">
                <BookOpen className="h-3 w-3" />
                {copy.badge}
              </span>
              <span className="rounded-[6px] border border-[#E4E4E7] bg-[#F3F4F6] px-2 py-0.5 font-mono text-[11px] text-[#52525B] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#A1A1AA]">
                {network.chainId} · Contract V{contractVersion}
              </span>
            </div>
            <h2 className="mt-2.5 text-[22px] font-semibold tracking-[-0.02em] text-[#09090B] dark:text-[#FAFAFA]">
              {copy.title}
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
              {copy.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* EN | VI | 中文 | TR Switcher */}
            <div className="inline-flex rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] p-1 dark:border-white/[0.08] dark:bg-[#16161E]">
              {DOC_LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLang(opt.code)}
                  className={`inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                    lang === opt.code
                      ? 'bg-[#FFFFFF] text-[#09090B] shadow-xs dark:bg-white/[0.12] dark:text-[#FAFAFA]'
                      : 'text-[#71717A] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  <Globe className="h-3 w-3" />
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('create-lock', 'lp_nft')}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#09090B] px-3.5 text-[12px] font-medium text-white transition hover:bg-[#27272A] dark:bg-[#FAFAFA] dark:text-[#09090C] dark:hover:bg-[#E4E4E7]"
            >
              {copy.createCta}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Sub-section Tabs */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-[#E4E4E7] pt-4 dark:border-white/[0.07]">
          {sectionTabs.map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-[9px] border px-3.5 py-2 text-[12px] font-medium transition ${
                  active
                    ? 'border-[#3B82F6]/40 bg-[#3B82F6]/10 text-[#2563EB] dark:text-[#60A5FA]'
                    : 'border-[#E4E4E7] bg-[#F8F9FB] text-[#52525B] hover:border-[#D4D4D8] hover:text-[#09090B] dark:border-white/[0.07] dark:bg-[#16161E] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: OVERVIEW & ARCHITECTURE */}
      {section === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {copy.overviewCards.map((card, idx) => {
              const Icon = overviewIcons[idx] || Layers;
              return (
                <div
                  key={card.title}
                  className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]"
                >
                  <Icon className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" />
                  <h3 className="mt-3 text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                    {card.desc}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-6 dark:border-white/[0.07] dark:bg-[#111116]">
            <h3 className="text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              {copy.archTitle}
            </h3>
            <p className="mt-1 text-[12px] text-[#71717A] dark:text-[#6B7280]">{copy.archDesc}</p>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
              {copy.archSteps.map((step, idx) => (
                <div
                  key={step.title}
                  className="rounded-[12px] border border-[#E4E4E7] bg-[#F8F9FB] p-4 dark:border-white/[0.07] dark:bg-[#16161E]"
                >
                  <div className="font-mono text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                    STEP 0{idx + 1}
                  </div>
                  <div className="mt-1 text-[13px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    {step.title}
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: USER GUIDE */}
      {section === 'user-guide' && (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-[14px] border border-amber-500/30 bg-amber-500/[0.07] p-4 text-[12.5px] text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div className="space-y-1">
              <div className="font-semibold">{copy.safetyTitle}</div>
              <p className="leading-relaxed">{copy.safetyDesc}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="vault-card space-y-3 rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
              <div className="flex items-center gap-2 text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                <Lock className="h-4 w-4 text-[#2563EB]" />
                {copy.userLockTitle}
              </div>
              <ol className="list-decimal space-y-2 pl-4 text-[12.5px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                {copy.userLockSteps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </div>

            <div className="vault-card space-y-3 rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
              <div className="flex items-center gap-2 text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                <Sparkles className="h-4 w-4 text-emerald-500" />
                {copy.userManageTitle}
              </div>
              <ul className="list-disc space-y-2 pl-4 text-[12.5px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                {copy.userManageBullets.map((b) => (
                  <li key={b.strong}>
                    <strong>{b.strong}</strong> {b.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateTab('create-lock', 'lp_nft')}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#2563EB] px-4 text-[12px] font-medium text-white hover:bg-[#1D4ED8]"
            >
              {copy.openWizardBtn}
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('explorer')}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#D4D4D8] px-4 text-[12px] font-medium text-[#09090B] hover:bg-[#F3F4F6] dark:border-white/[0.12] dark:text-[#FAFAFA] dark:hover:bg-white/[0.05]"
            >
              {copy.openExplorerBtn}
            </button>
          </div>
        </div>
      )}

      {/* SECTION 3: DEVELOPER & DEX API */}
      {section === 'developer' && (
        <div className="space-y-5">
          <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Blocks className="h-4 w-4 text-[#2563EB]" />
                <h3 className="text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  {copy.devNetworkTitle}
                </h3>
              </div>
              <a
                href={gnowebRealmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline dark:text-[#60A5FA]"
              >
                GnoWeb Realm
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="mt-3 divide-y divide-[#E4E4E7] rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] text-[12px] dark:divide-white/[0.06] dark:border-white/[0.07] dark:bg-[#16161E]">
              {[
                { label: 'Chain ID', val: network.chainId },
                { label: 'RPC Endpoint', val: network.rpcUrl },
                { label: 'Locker Realm Path', val: network.lockerPkgPath },
                { label: 'Locker Realm Address', val: realmAddress },
                { label: 'Types Package Path', val: typesPkgPath },
                {
                  label: 'Protocol Fee',
                  val: `${lockFeeUgnot} ugnot (${formatTokenAmount(lockFeeUgnot, 6)} GNOT)`,
                },
                ...adapters.map((a) => ({
                  label: `Adapter (${a.id}) Vault`,
                  val: `${a.vaultAddress} → ${a.collectionPath}`,
                })),
              ].map((row) => (
                <div key={row.label} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <span className="text-[#71717A] dark:text-[#6B7280]">{row.label}</span>
                  <div className="flex items-center gap-2">
                    <code className="font-mono text-[11.5px] text-[#09090B] dark:text-[#FAFAFA]">
                      {row.val}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy(`row-${row.label}`, row.val)}
                      aria-label={`Copy ${row.label}`}
                      className="rounded p-1 text-[#71717A] hover:bg-[#E4E4E7]/70 hover:text-[#09090B] dark:hover:bg-white/[0.08] dark:hover:text-[#FAFAFA]"
                    >
                      {copiedId === `row-${row.label}` ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                <FileCode2 className="h-4 w-4 text-[#2563EB]" />
                {copy.devWriteTitle}
              </div>
              <div className="mt-3 space-y-2.5">
                {WRITE_SIGNATURES.map((fn, idx) => (
                  <div
                    key={fn}
                    className="rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-3 dark:border-white/[0.06] dark:bg-[#16161E]"
                  >
                    <div className="break-all font-mono text-[11.5px] font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                      {fn}
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#52525B] dark:text-[#A1A1AA]">
                      {copy.writeEntrypointNotes[idx]}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  <Terminal className="h-4 w-4 text-emerald-500" />
                  {copy.devReadTitle}
                </div>
                <div className="mt-3 space-y-2">
                  {READ_SIGNATURES.map((fn, idx) => (
                    <div
                      key={fn}
                      className="rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-3 dark:border-white/[0.06] dark:bg-[#16161E]"
                    >
                      <div className="font-mono text-[11.5px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        {fn}
                      </div>
                      <p className="mt-1 text-[11.5px] text-[#52525B] dark:text-[#A1A1AA]">
                        {copy.readQueryNotes[idx]}
                      </p>
                    </div>
                  ))}
                  <div className="rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-3 font-mono text-[11px] text-[#52525B] dark:border-white/[0.06] dark:bg-[#16161E] dark:text-[#A1A1AA]">
                    GnoWeb: <span className="text-[#09090B] dark:text-[#FAFAFA]">:lock/&lt;id&gt;</span> ·{' '}
                    <span className="text-[#09090B] dark:text-[#FAFAFA]">:owner/&lt;g1...&gt;</span> ·{' '}
                    <span className="text-[#09090B] dark:text-[#FAFAFA]">:adapters</span> ·{' '}
                    <span className="text-[#09090B] dark:text-[#FAFAFA]">:api/overview</span>
                  </div>
                </div>
              </div>

              <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
                <div className="text-[14px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  {copy.devGovTitle}
                </div>
                {copy.devGovSteps.map((s) => (
                  <p key={s} className="mt-1.5 text-[12px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                    {s}
                  </p>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <CopyBlock
              id="adapter-tpl"
              label={copy.snippetLabels.adapter}
              code={snippets.adapterSnippet}
              copiedId={copiedId}
              onCopy={handleCopy}
            />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <CopyBlock
                id="adena-tx"
                label={copy.snippetLabels.adena}
                code={snippets.adenaSnippet}
                copiedId={copiedId}
                onCopy={handleCopy}
              />
              <CopyBlock
                id="rpc-qeval"
                label={copy.snippetLabels.rpc}
                code={snippets.rpcSnippet}
                copiedId={copiedId}
                onCopy={handleCopy}
              />
            </div>
            <CopyBlock
              id="cli-ref"
              label={`gnokey CLI — ${network.chainId}`}
              code={snippets.cliSnippet}
              copiedId={copiedId}
              onCopy={handleCopy}
            />
          </div>
        </div>
      )}

      {/* SECTION 4: SECURITY & FAQ */}
      {section === 'security-faq' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {copy.securityCards.map((item) => (
              <div
                key={item.title}
                className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]"
              >
                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  <InfinityIcon className="h-4 w-4 text-[#2563EB]" />
                  {item.title}
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>

          <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              <HelpCircle className="h-4 w-4 text-[#2563EB]" />
              {copy.faqTitle}
            </div>

            <div className="mt-3 divide-y divide-[#E4E4E7] dark:divide-white/[0.07]">
              {copy.faqs.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={faq.q} className="py-3 first:pt-1 last:pb-0">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-3 text-left text-[13px] font-medium text-[#09090B] dark:text-[#FAFAFA]"
                    >
                      <span>{faq.q}</span>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-[#71717A]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[#71717A]" />
                      )}
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-[12.5px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                        {faq.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
