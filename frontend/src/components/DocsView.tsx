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
type DocLang = 'en' | 'vi';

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
  const isVi = lang === 'vi';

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

  const sectionTabs: { id: DocSection; labelEn: string; labelVi: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', labelEn: 'Overview & Architecture', labelVi: 'Tổng quan & Kiến trúc', icon: BookOpen },
    { id: 'user-guide', labelEn: 'User Guide', labelVi: 'Hướng dẫn Người dùng', icon: UserCheck },
    { id: 'developer', labelEn: 'Developer & DEX API', labelVi: 'Tài liệu Dev & Tích hợp', icon: Code2 },
    { id: 'security-faq', labelEn: 'Security & FAQ', labelVi: 'Bảo mật & FAQ', icon: ShieldCheck },
  ];

  const writeEntrypoints = [
    {
      fn: 'LockLPPosition(adapterID, tokenID, unlockAt, infiniteLock, cooldownSecs, feeRecipient, title, desc)',
      notesEn: 'Locks non-burned, non-empty GRC-721 LP NFT via approved PositionAdapter.',
      notesVi: 'Khóa LP Position NFT (chưa burn, liquidity > 0) qua PositionAdapter đã duyệt.',
    },
    {
      fn: 'LockGRC20(tokenKey, amount, unlockAt, isVesting, cliffAt, infiniteLock, cooldownSecs, beneficiary, title, desc)',
      notesEn: 'Locks grc20reg token using canonical RealmTeller + pre/post delta check.',
      notesVi: 'Khóa token GRC-20 qua grc20reg với RealmTeller chuẩn và kiểm tra delta số dư.',
    },
    {
      fn: 'LockCoin(unlockAt, isVesting, cliffAt, infiniteLock, cooldownSecs, beneficiary, title, desc)',
      notesEn: 'Direct EOA (IsUserCall) native ugnot or 2-coin lock attached via --send.',
      notesVi: 'Khóa native ugnot (chỉ nhận EOA call trực tiếp qua --send).',
    },
    {
      fn: 'CollectLPFees(lockID)',
      notesEn: 'Callable by owner or FeeRecipient anytime while LP stays locked.',
      notesVi: 'Owner hoặc FeeRecipient gọi bất kỳ lúc nào để thu phí swap khi LP vẫn đang khóa.',
    },
    {
      fn: 'Withdraw(lockID) / WithdrawWithoutFeeClaim(lockID)',
      notesEn: 'Returns unlocked asset; LP Withdraw flushes fees or use V2 rescue hatch.',
      notesVi: 'Rút tài sản khi hết hạn; bản V2 có WithdrawWithoutFeeClaim phòng trường hợp DEX dừng collect.',
    },
    {
      fn: 'ExtendLock(lockID, newUnlockAt)',
      notesEn: 'Monotonically increases unlock timestamp (cannot shorten).',
      notesVi: 'Gia hạn mốc mở khóa (chỉ tăng, không bao giờ rút ngắn được).',
    },
    {
      fn: 'ConvertToInfiniteLock(lockID, cooldownSecs) / TriggerInfiniteUnlock(lockID) / CancelInfiniteUnlock(lockID)',
      notesEn: 'Permanent lock lifecycle with public on-chain exit notice timer (1h–365d).',
      notesVi: 'Khóa vĩnh viễn kèm đồng hồ đếm ngược công khai (1 giờ – 365 ngày) khi xin mở khóa.',
    },
    {
      fn: 'AddGRC20Amount(lockID, extra) / SplitGRC20Lock(lockID, splitAmount, newOwner, newUnlockAt)',
      notesEn: 'Top-up or carve non-vesting active GRC-20 locks before expiry.',
      notesVi: 'Nạp thêm hoặc tách phần GRC-20 lock (áp dụng cho lock thường chưa hết hạn/chưa rút).',
    },
    {
      fn: 'SetFeeRecipient(lockID, addr) / TransferLockOwnership(lockID, newOwner)',
      notesEn: 'Routes LP swap fees (auto-flushes first in V2) or transfers lock ownership.',
      notesVi: 'Đổi ví nhận phí swap (tự flush phí cũ ở V2) hoặc chuyển quyền sở hữu vault.',
    },
  ];

  const readQueries = [
    {
      fn: 'GetOverviewJSON()',
      descEn: 'O(1) stats: contractVersion, realmAddress, admin, lockFeeUgnot, totalLocks, active counters.',
      descVi: 'Thống kê O(1): contractVersion, realmAddress, admin, lockFeeUgnot, tổng và số vault active.',
    },
    {
      fn: 'GetLocksJSON(offset, limit, filterKind, filterStatus)',
      descEn: 'Newest-first paginated locks + live chainTime.',
      descVi: 'Danh sách vault mới nhất có phân trang và chainTime đồng bộ chuỗi.',
    },
    {
      fn: 'GetLockJSON(lockID)',
      descEn: 'Single vault full proof JSON with live PositionInfo fallback.',
      descVi: 'Chi tiết 1 vault kèm PositionInfo live (hoặc snapshot fallback nếu đã rút).',
    },
    {
      fn: 'GetLocksByOwnerPaginatedJSON(ownerAddr, offset, limit)',
      descEn: 'Paginated locks owned by an address (also GetLocksByAssetPaginatedJSON).',
      descVi: 'Danh sách lock theo địa chỉ ví owner (hỗ trợ cả GetLocksByAssetPaginatedJSON).',
    },
    {
      fn: 'GetAdaptersJSON() / GetPendingAdaptersJSON()',
      descEn: 'Lists approved immutable adapters and pending adapter proposals awaiting governance.',
      descVi: 'Liệt kê DEX adapter đã duyệt và danh sách chờ Admin xác nhận.',
    },
  ];

  const faqs = [
    {
      qEn: 'Can the AstroLock admin or contract deployer unlock or steal locked LP/tokens early?',
      qVi: 'Admin hoặc người deploy AstroLock có thể mở khóa sớm hoặc rút tài sản của người dùng không?',
      aEn: 'No. Admin permissions are strictly scoped to adapter governance (ProposeAdapter/ApproveAdapter), SetProtocolFee (hard-capped at 10 GNOT), and Admin transfer. There is zero emergency withdrawal or unlock-shortening function for user assets.',
      aVi: 'Không. Quyền Admin chỉ giới hạn ở duyệt adapter mới, chỉnh phí giao thức (trần tối đa 10 GNOT) và chuyển quyền Admin 2 bước. Hoàn toàn không tồn tại hàm rút hộ hay rút ngắn thời gian khóa của người dùng.',
    },
    {
      qEn: 'Can I still earn and claim GnoSwap LP swap fees while my Position NFT is locked?',
      qVi: 'Khi khóa LP Position NFT của GnoSwap trên AstroLock, tôi có còn nhận được phí giao dịch (swap fee) không?',
      aEn: `Yes. AstroLock holds your NFT in the adapter escrow vault and exposes CollectLPFees(lockID), which calls GnoSwap's position.CollectFee(...) and forwards 100% of the net harvested tokens directly to your designated FeeRecipient. Note that GnoSwap charges its pool withdrawal fee (~${withdrawalFeePct}% on Onyx-1) and returns GNOT fees wrapped as wugnot.`,
      aVi: `Có. Adapter vault giữ NFT thay bạn và hàm CollectLPFees(lockID) gọi thẳng position.CollectFee(...) trên GnoSwap để chuyển 100% net phí thu được về ví FeeRecipient. Lưu ý GnoSwap trừ phí rút pool (~${withdrawalFeePct}% trên Onyx-1) và phần GNOT được trả ở dạng wrapped token (wugnot).`,
    },
    {
      qEn: 'Do locked GnoSwap LP Positions earn external GNS farming emissions while escrowed?',
      qVi: 'LP Position NFT khi đem khóa trên AstroLock có nhận thêm phần thưởng staking GNS hay không?',
      aEn: 'No. Locking an LP NFT in AstroLock transfers GRC-721 custody to the AstroLock adapter vault rather than GnoSwap staker contracts, so the position earns DEX trading/swap fees only—not external farming emissions.',
      aVi: 'Không. Khi khóa LP NFT trên AstroLock, quyền lưu ký NFT nằm ở vault của AstroLock chứ không stake vào contract thưởng của GnoSwap, nên vị thế chỉ sinh lợi từ phí swap của pool.',
    },
    {
      qEn: 'What happens if someone transfers an NFT or GRC-20 directly to the realm or vault address?',
      qVi: 'Nếu lỡ chuyển thẳng NFT hoặc token GRC-20 vào địa chỉ vault thay vì gọi hàm Lock thì sao?',
      aEn: 'Never send assets directly. AstroLock tracks custody via LockLPPosition / LockGRC20 / LockCoin ledger entries; direct transfers cannot create a Lock ID and cannot be withdrawn.',
      aVi: 'Tuyệt đối không chuyển thẳng vào địa chỉ vault hoặc realm. AstroLock chỉ ghi nhận quyền sở hữu khi đi qua LockLPPosition / LockGRC20 / LockCoin; tài sản gửi thẳng không thể tạo Lock ID để rút ra.',
    },
    {
      qEn: 'What if GnoSwap pauses fee collection when my lock expires and I need to withdraw?',
      qVi: 'Nếu đến hạn mở khóa mà DEX tạm ngưng hàm thu phí khiến lệnh Withdraw bị lỗi thì xử lý thế nào?',
      aEn: 'AstroLock V2 contracts include WithdrawWithoutFeeClaim(lockID), an owner-only escape hatch that bypasses adapter CollectFees and returns your LP Position NFT safely. (Note: Onyx-1 deployed realms may run V1 or V2 depending on network upgrade status; check Overview contractVersion).',
      aVi: 'Smart contract AstroLock V2 bổ sung hàm WithdrawWithoutFeeClaim(lockID) cho phép chủ lock bỏ qua bước thu phí để rút thẳng NFT về ví nếu phía DEX gặp sự cố. (Kiểm tra Overview contractVersion trên mạng đang kết nối).',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-6 dark:border-white/[0.07] dark:bg-[#111116]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA]">
                <BookOpen className="h-3 w-3" />
                {isVi ? 'Tài liệu Chính thức' : 'Protocol Docs'}
              </span>
              <span className="rounded-[6px] border border-[#E4E4E7] bg-[#F3F4F6] px-2 py-0.5 font-mono text-[11px] text-[#52525B] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#A1A1AA]">
                {network.chainId} · Contract V{contractVersion}
              </span>
            </div>
            <h2 className="mt-2.5 text-[22px] font-semibold tracking-[-0.02em] text-[#09090B] dark:text-[#FAFAFA]">
              {isVi ? 'Hướng dẫn Sử dụng & Tích hợp AstroLock' : 'AstroLock Documentation & Developer Reference'}
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
              {isVi
                ? 'Tài liệu chi tiết dành cho nhà sáng lập dự án, người cung cấp thanh khoản (LP) và lập trình viên muốn tích hợp DEX adapter hoặc đọc dữ liệu khóa thanh khoản trên Gno.land.'
                : 'Complete guide for liquidity providers, token founders, and Gno.land builders integrating custom DEX PositionAdapters, Adena transactions, or on-chain proof queries.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* EN | VI Switcher */}
            <div className="inline-flex rounded-[10px] border border-[#E4E4E7] bg-[#F3F4F6] p-1 dark:border-white/[0.08] dark:bg-[#16161E]">
              {(['en', 'vi'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1 font-mono text-[11px] font-medium uppercase transition ${
                    lang === code
                      ? 'bg-[#FFFFFF] text-[#09090B] shadow-xs dark:bg-white/[0.12] dark:text-[#FAFAFA]'
                      : 'text-[#71717A] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  <Globe className="h-3 w-3" />
                  {code}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('create-lock', 'lp_nft')}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#09090B] px-3.5 text-[12px] font-medium text-white transition hover:bg-[#27272A] dark:bg-[#FAFAFA] dark:text-[#09090C] dark:hover:bg-[#E4E4E7]"
            >
              {isVi ? 'Tạo Lock ngay' : 'Create Lock'}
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
                {isVi ? tab.labelVi : tab.labelEn}
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: OVERVIEW & ARCHITECTURE */}
      {section === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
              <Layers className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" />
              <h3 className="mt-3 text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                {isVi ? 'Khóa LP NFT Thanh khoản tập trung' : 'Concentrated LP Position NFTs'}
              </h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                {isVi
                  ? 'Khóa GRC-721 Position NFT của GnoSwap và các DEX trên Gno.land qua kiến trúc PositionAdapter có kiểm chứng.'
                  : 'Time-lock GnoSwap & AMM GRC-721 LP NFTs via audited PositionAdapter vaults while continuing to harvest swap fees.'}
              </p>
            </div>

            <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
              <Sparkles className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" />
              <h3 className="mt-3 text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                {isVi ? 'Vesting & Khóa Token GRC-20' : 'GRC-20 Locks & Linear Vesting'}
              </h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                {isVi
                  ? 'Khóa token dự án từ grc20reg với lịch mở tuyến tính theo cliff, Top-Up nạp thêm và Split tách quyền cho thành viên.'
                  : 'Lock any grc20reg token with cliff + 128-bit overflow-safe linear vesting, Top-Up refills, and Split Lock sub-vaults.'}
              </p>
            </div>

            <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
              <Coins className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA]" />
              <h3 className="mt-3 text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                {isVi ? 'Khóa Native GNOT & Chứng chỉ GnoWeb' : 'Native GNOT & GnoWeb Proofs'}
              </h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                {isVi
                  ? 'Khóa GNOT trực tiếp qua Banker và tự động tạo trang chứng chỉ Markdown công khai trực tiếp trên GnoWeb.'
                  : 'Escrow native ugnot via Gno Banker with verifiable on-chain Markdown custody certificates rendered by GnoWeb.'}
              </p>
            </div>
          </div>

          {/* Custody & Fee Architecture Flow */}
          <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-6 dark:border-white/[0.07] dark:bg-[#111116]">
            <h3 className="text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              {isVi ? 'Luồng Lưu ký & Thu phí Swap (Non-Custodial)' : 'Custody & Swap Fee Harvesting Architecture'}
            </h3>
            <p className="mt-1 text-[12px] text-[#71717A] dark:text-[#6B7280]">
              {isVi
                ? 'Locker sử dụng cross(cur) để ủy quyền chuyển NFT sang Adapter Vault, đồng thời ghi nhận Ledger riêng để đảm bảo không ai rút sớm trước mốc UnlockAt.'
                : 'AstroLock uses Gno 0.9 cross(cur) calls to escrow LP NFTs inside verified DEX Adapter vaults while tracking owner, schedule, and FeeRecipient on-chain.'}
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
              {[
                {
                  step: '01',
                  title: isVi ? 'Approve + LockLPPosition' : '1-Tx Approve & Lock',
                  desc: isVi
                    ? 'Người dùng ký 1 giao dịch Adena: Approve NFT cho VaultAddress và gọi LockLPPosition.'
                    : 'User approves adapter VaultAddress on gnft & invokes LockLPPosition atomically.',
                },
                {
                  step: '02',
                  title: isVi ? 'Kiểm tra LP & Lưu ký' : 'Pre-Check & Escrow',
                  desc: isVi
                    ? 'Contract xác nhận NFT chưa burn, liquidity > 0 và xác minh vault nắm giữ NFT.'
                    : 'Locker rejects burned or 0-liquidity NFTs and asserts post-transfer vault ownership.',
                },
                {
                  step: '03',
                  title: isVi ? 'Thu phí qua CollectLPFees' : 'Harvest Swap Fees',
                  desc: isVi
                    ? 'Gọi CollectFee trên GnoSwap và chuyển 100% delta token về ví FeeRecipient.'
                    : 'Owner or FeeRecipient calls CollectLPFees anytime; net balance deltas forward 100%.',
                },
                {
                  step: '04',
                  title: isVi ? 'Withdraw sau UnlockAt' : 'Verified Withdrawal',
                  desc: isVi
                    ? 'Chỉ Owner mới rút được NFT về ví khi block.Time >= UnlockAt (hoặc hết Cooldown).'
                    : 'Only Owner can call Withdraw after unlockAt (or after public cooldown expires).',
                },
              ].map((card) => (
                <div
                  key={card.step}
                  className="rounded-[12px] border border-[#E4E4E7] bg-[#F8F9FB] p-4 dark:border-white/[0.07] dark:bg-[#16161E]"
                >
                  <div className="font-mono text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                    STEP {card.step}
                  </div>
                  <div className="mt-1 text-[13px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    {card.title}
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                    {card.desc}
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
          {/* Critical Safety Alert */}
          <div className="flex items-start gap-3 rounded-[14px] border border-amber-500/30 bg-amber-500/[0.07] p-4 text-[12.5px] text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div className="space-y-1">
              <div className="font-semibold">
                {isVi ? 'Quy tắc an toàn bắt buộc trước khi khóa tài sản' : 'Critical Safety Rules Before Locking Assets'}
              </div>
              <p className="leading-relaxed">
                {isVi
                  ? 'Không bao giờ chuyển thẳng LP NFT hay GRC-20 vào địa chỉ Escrow Vault bằng ví thường. Luôn khóa qua giao diện AstroLock (Create Lock) để hợp đồng tạo Lock ID hợp lệ cho bạn.'
                  : 'Never transfer LP NFTs or GRC-20 tokens directly to a vault or realm address outside LockLPPosition / LockGRC20. Direct sends do not mint a vault record and cannot be recovered.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Locking LP NFTs */}
            <div className="vault-card space-y-3 rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
              <div className="flex items-center gap-2 text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                <Lock className="h-4 w-4 text-[#2563EB]" />
                {isVi ? '1. Khóa thanh khoản DEX (LP Position NFT)' : '1. Locking DEX Liquidity (LP Position NFT)'}
              </div>
              <ol className="list-decimal space-y-2 pl-4 text-[12.5px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                <li>
                  {isVi
                    ? 'Kết nối ví Adena Wallet ở góc phải trên và đảm bảo mạng khớp với chuỗi đang chọn (ví dụ onyx-1).'
                    : 'Connect Adena Wallet in the top header and verify the wallet network matches the active chain (e.g. onyx-1).'}
                </li>
                <li>
                  {isVi
                    ? 'Mở tab Create Lock → chọn LP Position NFT. Hệ thống tự động quét các vị thế GnoSwap/DEX đang có trong ví bạn (kèm số Token ID, khoảng tick và phí chưa nhận).'
                    : 'Open Create Lock → LP Position NFT. AstroLock auto-discovers unlocked LP positions in your wallet with Token ID, tick bounds, and accrued fees.'}
                </li>
                <li>
                  {isVi
                    ? 'Chọn chế độ: Fixed Timelock (mở khóa đúng ngày) hoặc Perpetual + Cooldown (khóa vĩnh viễn, chỉ mở khi kích hoạt đếm ngược công khai).'
                    : 'Choose Fixed Timelock (exact unlock timestamp) or Perpetual + Cooldown (permanent lock with public exit countdown notice).'}
                </li>
                <li>
                  {isVi
                    ? 'Nhập Swap Fee Recipient (tùy chọn, mặc định là ví của bạn) và tiêu đề chứng chỉ, sau đó nhấn Approve & Lock LP Position để ký 1 giao dịch duy nhất.'
                    : 'Optionally set a Swap Fee Recipient, enter a certificate title, and sign the atomic Approve + LockLPPosition transaction in Adena.'}
                </li>
              </ol>
            </div>

            {/* Harvesting Fees & Managing Locks */}
            <div className="vault-card space-y-3 rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
              <div className="flex items-center gap-2 text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                <Sparkles className="h-4 w-4 text-emerald-500" />
                {isVi ? '2. Thu phí Swap & Quản lý Vault' : '2. Harvesting Swap Fees & Managing Locks'}
              </div>
              <ul className="list-disc space-y-2 pl-4 text-[12.5px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                <li>
                  <strong>{isVi ? 'Claim LP Fees bất kỳ lúc nào:' : 'Claim LP Fees Anytime:'}</strong>{' '}
                  {isVi
                    ? `Vào Your Locks và bấm Claim LP Fees. Phí từ GnoSwap (trừ ~${withdrawalFeePct}% phí rút pool, phần GNOT ở dạng wugnot) được chuyển 100% về ví FeeRecipient.`
                    : `In Your Locks, click Claim LP Fees whenever unclaimed fees > 0. GnoSwap net payouts (after ~${withdrawalFeePct}% withdrawal fee, with GNOT wrapped as wugnot) go directly to FeeRecipient.`}
                </li>
                <li>
                  <strong>{isVi ? 'Gia hạn / Chuyển nhượng / Perpetual:' : 'Extend / Transfer / Perpetual:'}</strong>{' '}
                  {isVi
                    ? 'Dùng menu Manage để Extend Lock (chỉ tăng thêm ngày), Upgrade to Perpetual, hoặc Transfer Ownership (lưu ý: chuyển chủ sở hữu sẽ reset FeeRecipient về chủ mới).'
                    : 'Use the Manage menu to Extend Unlock Date, Upgrade to Perpetual, or Transfer Ownership (note: transferring ownership resets FeeRecipient to the new owner).'}
                </li>
                <li>
                  <strong>{isVi ? 'Vesting, Top-Up & Split:' : 'Vesting, Top-Up & Split:'}</strong>{' '}
                  {isVi
                    ? 'Với lock GRC-20 thường còn hạn chưa rút, bạn có thể nạp thêm token (Top-Up) hoặc tách ra một lock mới (Split) để phân bổ cho nhiều ví.'
                    : 'For active non-vesting GRC-20 locks prior to expiry, you can add tokens (Top-Up) or Split part of the balance into a separate recipient vault.'}
                </li>
                <li>
                  <strong>{isVi ? 'Chia sẻ Chứng chỉ Công khai:' : 'Public Custody Proof:'}</strong>{' '}
                  {isVi
                    ? 'Bấm Certificate trên bất kỳ lock nào ở Explorer để sao chép bằng chứng hoặc mở trực tiếp đường dẫn GnoWeb bất biến.'
                    : 'Click any row in Explorer to open its Custody Certificate modal, copy proof text, or open the permanent on-chain GnoWeb URL.'}
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateTab('create-lock', 'lp_nft')}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#2563EB] px-4 text-[12px] font-medium text-white hover:bg-[#1D4ED8]"
            >
              {isVi ? 'Mở Create Lock Wizard' : 'Open Create Lock Wizard'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('explorer')}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#D4D4D8] px-4 text-[12px] font-medium text-[#09090B] hover:bg-[#F3F4F6] dark:border-white/[0.12] dark:text-[#FAFAFA] dark:hover:bg-white/[0.05]"
            >
              {isVi ? 'Xem Vault Explorer' : 'Browse Vault Explorer'}
            </button>
          </div>
        </div>
      )}

      {/* SECTION 3: DEVELOPER & DEX API */}
      {section === 'developer' && (
        <div className="space-y-5">
          {/* Live Network Deployment Table */}
          <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Blocks className="h-4 w-4 text-[#2563EB]" />
                <h3 className="text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  {isVi ? `Thông số Mạng & Realm Đang kết nối (${network.name})` : `Active Network & Realm Endpoints (${network.name})`}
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

          {/* Smart Contract API Tables */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                <FileCode2 className="h-4 w-4 text-[#2563EB]" />
                {isVi ? 'Hàm Ghi Trạng thái (MsgCall Entrypoints)' : 'State-Mutating Entrypoints (MsgCall)'}
              </div>
              <div className="mt-3 space-y-2.5">
                {writeEntrypoints.map((item) => (
                  <div
                    key={item.fn}
                    className="rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-3 dark:border-white/[0.06] dark:bg-[#16161E]"
                  >
                    <div className="break-all font-mono text-[11.5px] font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                      {item.fn}
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#52525B] dark:text-[#A1A1AA]">
                      {isVi ? item.notesVi : item.notesEn}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  <Terminal className="h-4 w-4 text-emerald-500" />
                  {isVi ? 'Hàm Truy vấn JSON & GnoWeb (vm/qeval)' : 'Read Queries (vm/qeval) & GnoWeb Routes'}
                </div>
                <div className="mt-3 space-y-2">
                  {readQueries.map((q) => (
                    <div
                      key={q.fn}
                      className="rounded-[10px] border border-[#E4E4E7] bg-[#F8F9FB] p-3 dark:border-white/[0.06] dark:bg-[#16161E]"
                    >
                      <div className="font-mono text-[11.5px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        {q.fn}
                      </div>
                      <p className="mt-1 text-[11.5px] text-[#52525B] dark:text-[#A1A1AA]">
                        {isVi ? q.descVi : q.descEn}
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
                  {isVi ? 'DEX Adapter Governance (Gno 0.9)' : 'DEX Adapter Governance Flow (V2 Pinned)'}
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                  {isVi
                    ? '1. Realm adapter gọi astrolock.ProposeAdapter(cross(cur), adapterID, instance) trong init() để chụp snapshot tĩnh (vaultAddr, collectionPath).'
                    : '1. Adapter realm calls astrolock.ProposeAdapter(cross(cur), adapterID, instance) in init(), snapshotting vaultAddr & collectionPath.'}
                </p>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                  {isVi
                    ? '2. Admin đối chiếu và gọi ApproveAdapter(adapterID, expectedVault, expectedCollection) ở V2 (hoặc ApproveAdapter(adapterID) trên bản V1) để khóa cố định vĩnh viễn.'
                    : '2. Admin pins and approves via ApproveAdapter(adapterID, expectedVault, expectedCollection) on V2 realms (1-arg ApproveAdapter on V1).'}
                </p>
              </div>
            </div>
          </div>

          {/* Code Snippets */}
          <div className="space-y-4">
            <CopyBlock
              id="adapter-tpl"
              label={
                isVi
                  ? 'Gno 0.9 — Mẫu triển khai PositionAdapter cho DEX mới'
                  : 'Gno 0.9 — Custom DEX PositionAdapter Realm Template'
              }
              code={snippets.adapterSnippet}
              copiedId={copiedId}
              onCopy={handleCopy}
            />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <CopyBlock
                id="adena-tx"
                label={isVi ? 'TypeScript — Ký Approve + LockLPPosition qua Adena' : 'TypeScript — Atomic Adena Approve & LockLPPosition'}
                code={snippets.adenaSnippet}
                copiedId={copiedId}
                onCopy={handleCopy}
              />
              <CopyBlock
                id="rpc-qeval"
                label={isVi ? 'TypeScript / cURL — Truy vấn Tendermint ABCI (vm/qeval)' : 'TypeScript / cURL — Tendermint ABCI RPC Query'}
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
            {[
              {
                titleEn: 'Capability-Safe Gno 0.9 Cross-Realm Custody',
                titleVi: 'Bảo mật Capability Cross-Realm chuẩn Gno 0.9',
                descEn:
                  'AstroLock never passes its own cur realm object down to adapters. Mutations use cross(cur), while adapters assert cur.Previous().Address() == lockerAddr.',
                descVi:
                  'Locker không bao giờ rò rỉ capability cur của chính mình. Mọi lệnh cross-realm gọi qua cross(cur) và adapter bắt buộc kiểm tra cur.Previous().Address() == lockerAddr.',
              },
              {
                titleEn: 'Pinned Adapter Governance & Immutable Slots',
                titleVi: 'Duyệt Adapter Gắn cứng Vault & Bất biến',
                descEn:
                  'ProposeAdapter stores static snapshots of vaultAddr and collectionPath. ApproveAdapter V2 requires matching expectedVault/expectedCollection, and approved slots cannot be overwritten.',
                descVi:
                  'ProposeAdapter chụp cứng vaultAddr và collectionPath. ApproveAdapter V2 đối khớp 3 tham số và không cho phép ghi đè adapter đang hoạt động.',
              },
              {
                titleEn: 'Pre/Post Balance Deltas & Fail-Closed Fees',
                titleVi: 'Đo Delta Số dư Thực nhận (Fail-Closed)',
                descEn:
                  'Both GRC-20 locks and GnoSwap CollectFees measure BalanceOf before and after transfers via grc20reg so fee-on-transfer tokens or mismatched deltas never silently trap value.',
                descVi:
                  'Cả khóa GRC-20 lẫn CollectFees trên GnoSwap đều đo BalanceOf trước/sau qua grc20reg, panic hoàn tác nếu sai lệch delta để không kẹt phí trong vault.',
              },
              {
                titleEn: 'V1 Live Compatibility & V2 Upgrade Path',
                titleVi: 'Tương thích Onyx-1 V1 & Hợp đồng V2',
                descEn: `Live realm ${shortAddress(realmAddress, 7, 5)} currently reports contractVersion=${contractVersion}. Full V2 source packages are verified with 12/12 local Gno tests and ready under deploy/.`,
                descVi: `Realm đang chạy (${shortAddress(realmAddress, 7, 5)}) báo contractVersion=${contractVersion}. Bộ source V2 hoàn chỉnh đã pass 12/12 Gno test và sẵn sàng tại thư mục deploy/.`,
              },
            ].map((item) => (
              <div
                key={item.titleEn}
                className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]"
              >
                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  <InfinityIcon className="h-4 w-4 text-[#2563EB]" />
                  {isVi ? item.titleVi : item.titleEn}
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                  {isVi ? item.descVi : item.descEn}
                </p>
              </div>
            ))}
          </div>

          <div className="vault-card rounded-[14px] border border-[#E4E4E7] bg-[#FFFFFF] p-5 dark:border-white/[0.07] dark:bg-[#111116]">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
              <HelpCircle className="h-4 w-4 text-[#2563EB]" />
              {isVi ? 'Câu hỏi Thường gặp (FAQ)' : 'Frequently Asked Questions'}
            </div>

            <div className="mt-3 divide-y divide-[#E4E4E7] dark:divide-white/[0.07]">
              {faqs.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={faq.qEn} className="py-3 first:pt-1 last:pb-0">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-3 text-left text-[13px] font-medium text-[#09090B] dark:text-[#FAFAFA]"
                    >
                      <span>{isVi ? faq.qVi : faq.qEn}</span>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-[#71717A]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[#71717A]" />
                      )}
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-[12.5px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                        {isVi ? faq.aVi : faq.aEn}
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
