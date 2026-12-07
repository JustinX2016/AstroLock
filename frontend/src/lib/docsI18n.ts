export type DocLang = 'en' | 'vi' | 'zh' | 'tr';

export const DOC_LANG_OPTIONS: { code: DocLang; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'vi', label: 'VI' },
  { code: 'zh', label: '中文' },
  { code: 'tr', label: 'TR' },
];

export interface DocsCopyParams {
  withdrawalFeePct: string;
  shortRealmAddr: string;
  contractVersion: number;
  networkName: string;
}

export interface DocsCopy {
  badge: string;
  title: string;
  subtitle: string;
  createCta: string;
  tabs: {
    overview: string;
    userGuide: string;
    developer: string;
    securityFaq: string;
  };
  overviewCards: { title: string; desc: string }[];
  archTitle: string;
  archDesc: string;
  archSteps: { title: string; desc: string }[];
  safetyTitle: string;
  safetyDesc: string;
  userLockTitle: string;
  userLockSteps: string[];
  userManageTitle: string;
  userManageBullets: { strong: string; text: string }[];
  openWizardBtn: string;
  openExplorerBtn: string;
  devNetworkTitle: string;
  devWriteTitle: string;
  writeEntrypointNotes: string[];
  devReadTitle: string;
  readQueryNotes: string[];
  devGovTitle: string;
  devGovSteps: string[];
  snippetLabels: {
    adapter: string;
    adena: string;
    rpc: string;
  };
  securityCards: { title: string; desc: string }[];
  faqTitle: string;
  faqs: { q: string; a: string }[];
}

export function getDocsCopy(lang: DocLang, p: DocsCopyParams): DocsCopy {
  if (lang === 'vi') {
    return {
      badge: 'Tài liệu Chính thức',
      title: 'Hướng dẫn Sử dụng & Tích hợp AstroLock',
      subtitle:
        'Tài liệu chi tiết dành cho nhà sáng lập dự án, người cung cấp thanh khoản (LP) và lập trình viên muốn tích hợp DEX adapter hoặc đọc dữ liệu khóa thanh khoản trên Gno.land.',
      createCta: 'Tạo Lock ngay',
      tabs: {
        overview: 'Tổng quan & Kiến trúc',
        userGuide: 'Hướng dẫn Người dùng',
        developer: 'Tài liệu Dev & Tích hợp',
        securityFaq: 'Bảo mật & FAQ',
      },
      overviewCards: [
        {
          title: 'Khóa LP NFT Thanh khoản tập trung',
          desc: 'Khóa GRC-721 Position NFT của GnoSwap và các DEX trên Gno.land qua kiến trúc PositionAdapter có kiểm chứng.',
        },
        {
          title: 'Vesting & Khóa Token GRC-20',
          desc: 'Khóa token dự án từ grc20reg với lịch mở tuyến tính theo cliff, Top-Up nạp thêm và Split tách quyền cho thành viên.',
        },
        {
          title: 'Khóa Native GNOT & Chứng chỉ GnoWeb',
          desc: 'Khóa GNOT trực tiếp qua Banker và tự động tạo trang chứng chỉ Markdown công khai trực tiếp trên GnoWeb.',
        },
      ],
      archTitle: 'Luồng Lưu ký & Thu phí Swap (Non-Custodial)',
      archDesc:
        'Locker sử dụng cross(cur) để ủy quyền chuyển NFT sang Adapter Vault, đồng thời ghi nhận Ledger riêng để đảm bảo không ai rút sớm trước mốc UnlockAt.',
      archSteps: [
        {
          title: 'Approve + LockLPPosition',
          desc: 'Người dùng ký 1 giao dịch Adena: Approve NFT cho VaultAddress và gọi LockLPPosition.',
        },
        {
          title: 'Kiểm tra LP & Lưu ký',
          desc: 'Contract xác nhận NFT chưa burn, liquidity > 0 và xác minh vault nắm giữ NFT.',
        },
        {
          title: 'Thu phí qua CollectLPFees',
          desc: 'Gọi CollectFee trên GnoSwap và chuyển 100% delta token về ví FeeRecipient.',
        },
        {
          title: 'Withdraw sau UnlockAt',
          desc: 'Chỉ Owner mới rút được NFT về ví khi block.Time >= UnlockAt (hoặc hết Cooldown).',
        },
      ],
      safetyTitle: 'Quy tắc an toàn bắt buộc trước khi khóa tài sản',
      safetyDesc:
        'Không bao giờ chuyển thẳng LP NFT hay GRC-20 vào địa chỉ Escrow Vault bằng ví thường. Luôn khóa qua giao diện AstroLock (Create Lock) để hợp đồng tạo Lock ID hợp lệ cho bạn.',
      userLockTitle: '1. Khóa thanh khoản DEX (LP Position NFT)',
      userLockSteps: [
        'Kết nối ví Adena Wallet ở góc phải trên và đảm bảo mạng khớp với chuỗi đang chọn (ví dụ onyx-1).',
        'Mở tab Create Lock → chọn LP Position NFT. Hệ thống tự động quét các vị thế GnoSwap/DEX đang có trong ví bạn (kèm số Token ID, khoảng tick và phí chưa nhận).',
        'Chọn chế độ: Fixed Timelock (mở khóa đúng ngày) hoặc Perpetual + Cooldown (khóa vĩnh viễn, chỉ mở khi kích hoạt đếm ngược công khai).',
        'Nhập Swap Fee Recipient (tùy chọn, mặc định là ví của bạn) và tiêu đề chứng chỉ, sau đó nhấn Approve & Lock LP Position để ký 1 giao dịch duy nhất.',
      ],
      userManageTitle: '2. Thu phí Swap & Quản lý Vault',
      userManageBullets: [
        {
          strong: 'Claim LP Fees bất kỳ lúc nào:',
          text: `Vào Your Locks và bấm Claim LP Fees. Phí từ GnoSwap (trừ ~${p.withdrawalFeePct}% phí rút pool, phần GNOT ở dạng wugnot) được chuyển 100% về ví FeeRecipient.`,
        },
        {
          strong: 'Gia hạn / Chuyển nhượng / Perpetual:',
          text: 'Dùng menu Manage để Extend Lock (chỉ tăng thêm ngày), Upgrade to Perpetual, hoặc Transfer Ownership (lưu ý: chuyển chủ sở hữu sẽ reset FeeRecipient về chủ mới).',
        },
        {
          strong: 'Vesting, Top-Up & Split:',
          text: 'Với lock GRC-20 thường còn hạn chưa rút, bạn có thể nạp thêm token (Top-Up) hoặc tách ra một lock mới (Split) để phân bổ cho nhiều ví.',
        },
        {
          strong: 'Chia sẻ Chứng chỉ Công khai:',
          text: 'Bấm Certificate trên bất kỳ lock nào ở Explorer để sao chép bằng chứng hoặc mở trực tiếp đường dẫn GnoWeb bất biến.',
        },
      ],
      openWizardBtn: 'Mở Create Lock Wizard',
      openExplorerBtn: 'Xem Vault Explorer',
      devNetworkTitle: `Thông số Mạng & Realm Đang kết nối (${p.networkName})`,
      devWriteTitle: 'Hàm Ghi Trạng thái (MsgCall Entrypoints)',
      writeEntrypointNotes: [
        'Khóa LP Position NFT (chưa burn, liquidity > 0) qua PositionAdapter đã duyệt.',
        'Khóa token GRC-20 qua grc20reg với RealmTeller chuẩn và kiểm tra delta số dư.',
        'Khóa native ugnot (chỉ nhận EOA call trực tiếp qua --send).',
        'Owner hoặc FeeRecipient gọi bất kỳ lúc nào để thu phí swap khi LP vẫn đang khóa.',
        'Rút tài sản khi hết hạn; bản V2 có WithdrawWithoutFeeClaim phòng trường hợp DEX dừng collect.',
        'Gia hạn mốc mở khóa (chỉ tăng, không bao giờ rút ngắn được).',
        'Khóa vĩnh viễn kèm đồng hồ đếm ngược công khai (1 giờ – 365 ngày) khi xin mở khóa.',
        'Nạp thêm hoặc tách phần GRC-20 lock (áp dụng cho lock thường chưa hết hạn/chưa rút).',
        'Đổi ví nhận phí swap (tự flush phí cũ ở V2) hoặc chuyển quyền sở hữu vault.',
      ],
      devReadTitle: 'Hàm Truy vấn JSON & GnoWeb (vm/qeval)',
      readQueryNotes: [
        'Thống kê O(1): contractVersion, realmAddress, admin, lockFeeUgnot, tổng và số vault active.',
        'Danh sách vault mới nhất có phân trang và chainTime đồng bộ chuỗi.',
        'Chi tiết 1 vault kèm PositionInfo live (hoặc snapshot fallback nếu đã rút).',
        'Danh sách lock theo địa chỉ ví owner (hỗ trợ cả GetLocksByAssetPaginatedJSON).',
        'Liệt kê DEX adapter đã duyệt và danh sách chờ Admin xác nhận.',
      ],
      devGovTitle: 'DEX Adapter Governance (Gno 0.9)',
      devGovSteps: [
        '1. Realm adapter gọi astrolock.ProposeAdapter(cross(cur), adapterID, instance) trong init() để chụp snapshot tĩnh (vaultAddr, collectionPath).',
        '2. Admin đối chiếu và gọi ApproveAdapter(adapterID, expectedVault, expectedCollection) ở V2 (hoặc ApproveAdapter(adapterID) trên bản V1) để khóa cố định vĩnh viễn.',
      ],
      snippetLabels: {
        adapter: 'Gno 0.9 — Mẫu triển khai PositionAdapter cho DEX mới',
        adena: 'TypeScript — Ký Approve + LockLPPosition qua Adena',
        rpc: 'TypeScript / cURL — Truy vấn Tendermint ABCI (vm/qeval)',
      },
      securityCards: [
        {
          title: 'Bảo mật Capability Cross-Realm chuẩn Gno 0.9',
          desc: 'Locker không bao giờ rò rỉ capability cur của chính mình. Mọi lệnh cross-realm gọi qua cross(cur) và adapter bắt buộc kiểm tra cur.Previous().Address() == lockerAddr.',
        },
        {
          title: 'Duyệt Adapter Gắn cứng Vault & Bất biến',
          desc: 'ProposeAdapter chụp cứng vaultAddr và collectionPath. ApproveAdapter V2 đối khớp 3 tham số và không cho phép ghi đè adapter đang hoạt động.',
        },
        {
          title: 'Đo Delta Số dư Thực nhận (Fail-Closed)',
          desc: 'Cả khóa GRC-20 lẫn CollectFees trên GnoSwap đều đo BalanceOf trước/sau qua grc20reg, panic hoàn tác nếu sai lệch delta để không kẹt phí trong vault.',
        },
        {
          title: 'Tương thích Onyx-1 V1 & Hợp đồng V2',
          desc: `Realm đang chạy (${p.shortRealmAddr}) báo contractVersion=${p.contractVersion}. Bộ source V2 hoàn chỉnh đã pass 12/12 Gno test và sẵn sàng tại thư mục deploy/.`,
        },
      ],
      faqTitle: 'Câu hỏi Thường gặp (FAQ)',
      faqs: [
        {
          q: 'Admin hoặc người deploy AstroLock có thể mở khóa sớm hoặc rút tài sản của người dùng không?',
          a: 'Không. Quyền Admin chỉ giới hạn ở duyệt adapter mới, chỉnh phí giao thức (trần tối đa 10 GNOT) và chuyển quyền Admin 2 bước. Hoàn toàn không tồn tại hàm rút hộ hay rút ngắn thời gian khóa của người dùng.',
        },
        {
          q: 'Khi khóa LP Position NFT của GnoSwap trên AstroLock, tôi có còn nhận được phí giao dịch (swap fee) không?',
          a: `Có. Adapter vault giữ NFT thay bạn và hàm CollectLPFees(lockID) gọi thẳng position.CollectFee(...) trên GnoSwap để chuyển 100% net phí thu được về ví FeeRecipient. Lưu ý GnoSwap trừ phí rút pool (~${p.withdrawalFeePct}% trên Onyx-1) và phần GNOT được trả ở dạng wrapped token (wugnot).`,
        },
        {
          q: 'LP Position NFT khi đem khóa trên AstroLock có nhận thêm phần thưởng staking GNS hay không?',
          a: 'Không. Khi khóa LP NFT trên AstroLock, quyền lưu ký NFT nằm ở vault của AstroLock chứ không stake vào contract thưởng của GnoSwap, nên vị thế chỉ sinh lợi từ phí swap của pool.',
        },
        {
          q: 'Nếu lỡ chuyển thẳng NFT hoặc token GRC-20 vào địa chỉ vault thay vì gọi hàm Lock thì sao?',
          a: 'Tuyệt đối không chuyển thẳng vào địa chỉ vault hoặc realm. AstroLock chỉ ghi nhận quyền sở hữu khi đi qua LockLPPosition / LockGRC20 / LockCoin; tài sản gửi thẳng không thể tạo Lock ID để rút ra.',
        },
        {
          q: 'Nếu đến hạn mở khóa mà DEX tạm ngưng hàm thu phí khiến lệnh Withdraw bị lỗi thì xử lý thế nào?',
          a: 'Smart contract AstroLock V2 bổ sung hàm WithdrawWithoutFeeClaim(lockID) cho phép chủ lock bỏ qua bước thu phí để rút thẳng NFT về ví nếu phía DEX gặp sự cố. (Kiểm tra Overview contractVersion trên mạng đang kết nối).',
        },
      ],
    };
  }

  if (lang === 'zh') {
    return {
      badge: '官方文档',
      title: 'AstroLock 使用指南与开发者文档',
      subtitle:
        '面向项目创始人、流动性提供者 (LP) 与 Gno.land 开发者的完整文档，涵盖资产锁仓、交易手续费领取、自定义 DEX Adapter 接入及链上证明查询。',
      createCta: '立即创建锁仓',
      tabs: {
        overview: '概览与架构',
        userGuide: '用户指南',
        developer: '开发者与 DEX API',
        securityFaq: '安全模型与常见问题',
      },
      overviewCards: [
        {
          title: '集中流动性 LP Position NFT 锁仓',
          desc: '通过经过安全审计的 PositionAdapter 架构锁定 GnoSwap 及其他 Gno.land DEX 的 GRC-721 LP NFT，并在锁仓期间继续领取交易手续费。',
        },
        {
          title: 'GRC-20 代币锁仓与线性释放',
          desc: '支持锁定 grc20reg 注册的任意 GRC-20 代币，提供悬崖期 (Cliff) + 128 位防溢出线性解锁、Top-Up 追加及 Split 拆分功能。',
        },
        {
          title: '原生 GNOT 锁仓与 GnoWeb 链上证明',
          desc: '通过 Gno Banker 直接托管原生 ugnot，并由节点自动渲染公开可验证的 GnoWeb Markdown 托管证书。',
        },
      ],
      archTitle: '非托管锁仓与手续费提取架构',
      archDesc:
        'AstroLock 使用 Gno 0.9 cross(cur) 跨合约机制将 LP NFT 托管至对应的 DEX Adapter 金库，同时在主账本中严格校验解锁时间戳与归属权。',
      archSteps: [
        {
          title: '单笔原子 Approve + Lock',
          desc: '用户通过 Adena 签名单笔交易：授权 gnft 给 Adapter VaultAddress 并调用 LockLPPosition。',
        },
        {
          title: '状态校验与托管确认',
          desc: '主合约拒绝已销毁或流动性为 0 的空仓 NFT，并在转账后验证金库持有该 NFT。',
        },
        {
          title: '随时领取 Swap 手续费',
          desc: '所有者或 FeeRecipient 可随时调用 CollectLPFees；净收益 100% 自动转发至 FeeRecipient。',
        },
        {
          title: '到期或冷却期后提取',
          desc: '仅 Vault 所有者可在 block.Time >= unlockAt（或永久锁冷却倒计时结束后）调用 Withdraw 取回资产。',
        },
      ],
      safetyTitle: '锁仓前的重要安全规范',
      safetyDesc:
        '切勿直接向 Escrow Vault 或主合约地址转账发送 LP NFT 或 GRC-20 代币。必须通过 AstroLock 页面的 LockLPPosition / LockGRC20 / LockCoin 入口操作，直接转账无法生成 Lock ID 且无法找回。',
      userLockTitle: '1. 锁定 DEX 流动性 (LP Position NFT)',
      userLockSteps: [
        '在页面右上角连接 Adena Wallet，并确认钱包网络与当前选定网络一致（例如 onyx-1）。',
        '打开 Create Lock → LP Position NFT。系统会自动扫描钱包中未锁定的 GnoSwap/DEX LP NFT，展示 Token ID、Tick 区间与待领手续费。',
        '选择锁仓策略：Fixed Timelock（固定解锁时间，只可延长不可提前）或 Perpetual + Cooldown（永久锁仓，发起退出冷却倒计时后才可解锁）。',
        '按需填写 Swap Fee Recipient（默认本人地址）和锁仓标题，在右侧核对 Transaction Manifest 后点击 Approve & Lock LP Position 完成单笔交易签名。',
      ],
      userManageTitle: '2. 领取 Swap 手续费与管理锁仓',
      userManageBullets: [
        {
          strong: '随时领取 LP 手续费：',
          text: `进入 Your Locks 点击 Claim LP Fees。GnoSwap 会扣除约 ${p.withdrawalFeePct}% 池提取费，并以封装代币 wugnot 形式返还 GNOT 手续费，净收入 100% 转入 FeeRecipient。`,
        },
        {
          strong: '延期 / 转让人 / 升级永久锁：',
          text: '在 Manage 菜单中可选择 Extend Lock、Upgrade to Perpetual 或 Transfer Ownership（注意：转移所有权会将 FeeRecipient 重置为新所有者）。',
        },
        {
          strong: '线性释放、追加 (Top-Up) 与拆分 (Split)：',
          text: '对于未到期且未提取的普通 GRC-20 锁仓，支持继续追加代币数量 (Top-Up) 或拆分部分份额创建子锁仓分配给其他地址。',
        },
        {
          strong: '公开验证链上证明：',
          text: '在 Explorer 点击任意锁仓记录打开 Custody Certificate 弹窗，可一键复制证明文本或跳转至永久 GnoWeb 链上页面。',
        },
      ],
      openWizardBtn: '打开锁仓向导',
      openExplorerBtn: '浏览锁仓浏览器',
      devNetworkTitle: `当前网络与合约地址 (${p.networkName})`,
      devWriteTitle: '状态写入接口 (MsgCall Entrypoints)',
      writeEntrypointNotes: [
        '通过已审核的 PositionAdapter 锁定未销毁且 liquidity > 0 的 GRC-721 LP NFT。',
        '通过 grc20reg 规范接口锁定 GRC-20 代币，并校验转账前后真实余额增量 (Delta)。',
        '仅限外部用户直接调用 (IsUserCall) 锁定随交易发送的原生 ugnot。',
        '锁仓所有者或 FeeRecipient 可随时调用，在不解锁本金的前提下收取池交易手续费。',
        '到期提取本金或已释放份额；V2 版本提供 WithdrawWithoutFeeClaim 作为 DEX 停服时的紧急逃生通道。',
        '单调递增解锁时间戳（绝不允许缩短锁仓期）。',
        '永久锁生命周期：升级为永久锁、发起公开退出倒计时 (1小时–365天) 或取消倒计时重新锁定。',
        '对未到期、未提取的普通 GRC-20 锁仓追加数量或拆分为子锁仓。',
        '更新 LP 手续费接收地址（V2 自动结算历史手续费）或转移锁仓所有权。',
      ],
      devReadTitle: '只读查询接口 (vm/qeval) 与 GnoWeb 路由',
      readQueryNotes: [
        'O(1) 概览统计：contractVersion、realmAddress、admin、lockFeeUgnot 及活跃/总锁仓数。',
        '按时间倒序分页获取锁仓列表及最新链上时间戳 chainTime。',
        '查询单个 Vault 完整 JSON 证明，包含 PositionInfo 及异常处理降级快照。',
        '按所有者或资产路径分页查询锁仓（GetLocksByAssetPaginatedJSON）。',
        '查询已正式批准与待管理员治理批准的 DEX Adapter 列表。',
      ],
      devGovTitle: 'DEX Adapter 治理流程 (V2 地址固定校验)',
      devGovSteps: [
        '1. Adapter 合约在 init() 中调用 astrolock.ProposeAdapter(cross(cur), adapterID, instance)，静态记录 vaultAddr 与 collectionPath 快照。',
        '2. 管理员核对无误后在 V2 调用 3 参数 ApproveAdapter(adapterID, expectedVault, expectedCollection)（V1 为单参数 ApproveAdapter），激活后插槽永久不可覆盖。',
      ],
      snippetLabels: {
        adapter: 'Gno 0.9 — 自定义 DEX PositionAdapter 合约模板',
        adena: 'TypeScript — Adena 单笔原子 Approve + LockLPPosition 示例',
        rpc: 'TypeScript / cURL — Tendermint ABCI (vm/qeval) 查询示例',
      },
      securityCards: [
        {
          title: 'Gno 0.9 Capability 跨合约隔离',
          desc: 'Locker 绝不向下游泄漏自身的 cur 权限，统一使用 cross(cur) 调用；Adapter 强制校验 cur.Previous().Address() == lockerAddr。',
        },
        {
          title: 'Adapter 静态快照与 3 参数钉死授权',
          desc: 'ProposeAdapter 保存静态 vaultAddr 与 collectionPath 快照，V2 ApproveAdapter 严格比对期望金库与 NFT 集合路径且禁止覆盖已启用插槽。',
        },
        {
          title: '严格余额增量记账 (Fail-Closed)',
          desc: 'GRC-20 锁仓与 GnoSwap CollectFees 均在调用前后对比 BalanceOf(vaultAddr)，遇不匹配或转发失败立即 panic 回滚，防止资金滞留。',
        },
        {
          title: 'Onyx-1 V1 线上兼容与 V2 升级包',
          desc: `当前节点合约 (${p.shortRealmAddr}) 版本为 contractVersion=${p.contractVersion}。完整 V2 合约已通过 12/12 本地 Gno 单元测试并保存在 deploy/ 目录。`,
        },
      ],
      faqTitle: '常见问题 (FAQ)',
      faqs: [
        {
          q: 'AstroLock 管理员或部署者能否提前解锁或动用用户的资金？',
          a: '不能。管理员权限严格限定于治理审核新 DEX Adapter、调整协议固定费（上限硬编码为 10 GNOT）及两步式管理员移交，合约内没有任何用户资产提取或提前解锁后门。',
        },
        {
          q: '将 GnoSwap LP Position NFT 锁在 AstroLock 后，还能继续赚取并领取交易手续费吗？',
          a: `可以。Adapter 金库代为持有 NFT 并通过 CollectLPFees(lockID) 调用 GnoSwap position.CollectFee(...)，将 100% 净收益转发至您设置的 FeeRecipient。请注意 GnoSwap 会扣除其池提取费（Onyx-1 上约 ${p.withdrawalFeePct}%），且原生 GNOT 手续费以封装代币 wugnot 形式返还。`,
        },
        {
          q: '锁在 AstroLock 的 GnoSwap LP NFT 还能额外获得 GNS 挖矿奖励吗？',
          a: '不能。锁仓期间 NFT 托管于 AstroLock Adapter 金库而非质押在 GnoSwap 激励合约中，因此仅赚取交易池本身的 Swap 手续费。',
        },
        {
          q: '如果不小心用钱包直接把 NFT 或代币转进了 Vault 地址怎么办？',
          a: '请绝对不要直接转账！只有通过 LockLPPosition / LockGRC20 / LockCoin 执行才会写入 Vault 账本并生成可提取的 Lock ID，直接转入的资产无法被合约识别或提取。',
        },
        {
          q: '如果锁仓到期时外部 DEX 暂停了手续费领取接口导致 Withdraw 报错怎么办？',
          a: 'AstroLock V2 合约提供 WithdrawWithoutFeeClaim(lockID) 紧急提取方法，允许所有者跳过手续费结算直接取回 LP NFT（请先确认网络 Overview 中的 contractVersion）。',
        },
      ],
    };
  }

  if (lang === 'tr') {
    return {
      badge: 'Resmi Dokümantasyon',
      title: 'AstroLock Kullanıcı & Geliştirici Dokümantasyonu',
      subtitle:
        'Gno.land üzerinde likidite sağlayıcıları (LP), proje kurucuları ve özel DEX PositionAdapter veya Web3 entegrasyonu geliştiren yazılımcılar için kapsamlı rehber.',
      createCta: 'Kilit Oluştur',
      tabs: {
        overview: 'Genel Bakış & Mimari',
        userGuide: 'Kullanıcı Rehberi',
        developer: 'Geliştirici & DEX API',
        securityFaq: 'Güvenlik & SSS',
      },
      overviewCards: [
        {
          title: 'Yoğunlaştırılmış Likidite LP NFT Kilidi',
          desc: 'GnoSwap ve Gno.land DEX platformlarındaki GRC-721 LP Position NFT varlıklarını denetlenmiş PositionAdapter kasaları üzerinden kilitleyin.',
        },
        {
          title: 'GRC-20 Kilitleme & Doğrusal Hak Ediş',
          desc: 'grc20reg üzerinde kayıtlı tüm GRC-20 tokenları uçurum (cliff) süresi, taşma korumalı doğrusal vesting, Top-Up ekleme ve Split bölme desteğiyle kilitleyin.',
        },
        {
          title: 'Yerel GNOT & GnoWeb Zincir Üstü Kanıt',
          desc: 'Yerel ugnot varlıklarını Banker aracılığıyla kilitleyin ve GnoWeb üzerinde herkese açık, doğrulanabilir Markdown saklama sertifikası oluşturun.',
        },
      ],
      archTitle: 'Gözetimsiz (Non-Custodial) Saklama ve Komisyon Hasat Mimarisi',
      archDesc:
        'AstroLock, LP NFT varlıklarını yetkili DEX Adapter kasalarında tutmak için Gno 0.9 cross(cur) çağrılarını kullanır; sahip, zaman kilidi ve FeeRecipient kayıtlarını ayrı defterde güvenceye alır.',
      archSteps: [
        {
          title: 'Tek İşlemde Approve + Lock',
          desc: 'Kullanıcı Adena cüzdanıyla atomik olarak gnft Approve ve LockLPPosition işlemini imzalar.',
        },
        {
          title: 'Ön Kontrol & Kasa Doğrulama',
          desc: 'Kontrat yakılmış veya likiditesi 0 olan NFT varlıklarını reddeder; transfer sonrası kasa sahipliğini doğrular.',
        },
        {
          title: 'Kilitliyken Swap Ücreti Hasadı',
          desc: 'Sahip veya FeeRecipient dilediği zaman CollectLPFees çağırabilir; net ücretlerin %100\'ü FeeRecipient adresine aktarılır.',
        },
        {
          title: 'Süre Dolunca Güvenli Çekim',
          desc: 'Yalnızca kilit sahibi block.Time >= unlockAt olduğunda (veya süresiz kilit geri sayımı bitince) Withdraw yapabilir.',
        },
      ],
      safetyTitle: 'Varlık Kilitlemeden Önce Kritik Güvenlik Kuralları',
      safetyDesc:
        'Kasanın veya ana realm adresinin içine asla doğrudan LP NFT ya da GRC-20 göndermeyin. Her zaman AstroLock arayüzündeki LockLPPosition / LockGRC20 / LockCoin çağrılarını kullanın; doğrudan gönderimler Lock ID üretmez ve geri alınamaz.',
      userLockTitle: '1. DEX Likiditesini Kilitleme (LP Position NFT)',
      userLockSteps: [
        'Sağ üstten Adena Wallet bağlantısını yapın ve cüzdan ağının seçili ağla (ör. onyx-1) eşleştiğinden emin olun.',
        'Create Lock → LP Position NFT sekmesini açın. Cüzdanınızdaki kilitsiz GnoSwap/DEX pozisyonları Token ID, tick aralığı ve birikmiş ücretlerle otomatik listelenir.',
        'Kilit türünü seçin: Fixed Timelock (tarih yalnızca uzatılabilir, kısaltılamaz) veya Perpetual + Cooldown (kalıcı kilit; herkese açık geri sayım başlatılmadan açılmaz).',
        'İsteğe bağlı Swap Fee Recipient ve sertifika başlığı girip Transaction Manifest kontrolünden sonra Approve & Lock LP Position ile tek atomik işlemi imzalayın.',
      ],
      userManageTitle: '2. Swap Ücreti Toplama ve Kasa Yönetimi',
      userManageBullets: [
        {
          strong: 'İstediğiniz An LP Ücreti Toplayın:',
          text: `Your Locks sekmesinde Claim LP Fees butonuna basın. GnoSwap havuz çekim kesintisinden (~%${p.withdrawalFeePct}) sonra GNOT ücretleri sarılı wugnot olarak net %100 şekilde FeeRecipient adresine gönderilir.`,
        },
        {
          strong: 'Uzatma / Devir / Süresiz Yükseltme:',
          text: 'Manage menüsünden Extend Lock, Upgrade to Perpetual veya Transfer Ownership kullanabilirsiniz (Not: Sahiplik devrinde FeeRecipient otomatik olarak yeni sahibe sıfırlanır).',
        },
        {
          strong: 'Vesting, Top-Up ve Split:',
          text: 'Henüz süresi dolmamış ve kısmi çekim yapılmamış standart GRC-20 kilitlerine Top-Up ile bakiye ekleyebilir veya Split ile yeni alıcılı alt kilit bölebilirsiniz.',
        },
        {
          strong: 'Herkese Açık Saklama Sertifikası:',
          text: 'Explorer üzerinden herhangi bir kilide tıklayarak kanıt özetini kopyalayın veya kalıcı GnoWeb sayfasını açın.',
        },
      ],
      openWizardBtn: 'Kilit Sihirbazını Aç',
      openExplorerBtn: 'Vault Explorer\'ı Aç',
      devNetworkTitle: `Aktif Ağ ve Realm Uç Noktaları (${p.networkName})`,
      devWriteTitle: 'Durum Değiştiren Çağrılar (MsgCall Entrypoints)',
      writeEntrypointNotes: [
        'Onaylı PositionAdapter üzerinden yakılmamış ve liquidity > 0 olan GRC-721 LP NFT kilitler.',
        'grc20reg tokenlarını standart RealmTeller ve transfer öncesi/sonrası bakiye farkı kontrolüyle kilitler.',
        'Yalnızca doğrudan kullanıcı çağrısı (IsUserCall) ile işleme eklenen yerel ugnot kilitler.',
        'Sahip veya FeeRecipient tarafından kilit bozulmadan swap ücretlerini hasat etmek için çağrılır.',
        'Kilit açılınca ana varlığı çeker; V2 kontratlarda DEX ücret toplama durursa WithdrawWithoutFeeClaim acil çıkışı mevcuttur.',
        'Kilit açılma zamanını yalnızca ileriye doğru uzatır (asla kısaltmaz).',
        'Süresiz kilit yaşam döngüsü: kalıcıya yükseltme, herkese açık bekleme süresini (1 saat–365 gün) başlatma veya iptal etme.',
        'Süresi dolmamış, vesting olmayan GRC-20 kilitlere miktar ekler veya alt kilide böler.',
        'LP ücret alıcısını günceller (V2\'de bekleyen ücretleri otomatik aktarır) veya kasa sahipliğini devreder.',
      ],
      devReadTitle: 'Salt Okunur Sorgular (vm/qeval) & GnoWeb Rotaları',
      readQueryNotes: [
        'O(1) genel protokol istatistikleri: contractVersion, realmAddress, admin, lockFeeUgnot ve kilit sayaçları.',
        'En yeniden eskiye sayfalanmış kilit listesi ve zincir zaman damgası (chainTime).',
        'Tek bir kasa için canlı PositionInfo ve hata kurtarmalı tam JSON kanıtı.',
        'Sahip veya varlık yoluna göre sayfalanmış kilit listesi (GetLocksByAssetPaginatedJSON).',
        'Onaylanmış ve yönetici onayı bekleyen DEX adaptörlerini listeler.',
      ],
      devGovTitle: 'DEX Adaptör Yönetişim Akışı (V2 Sabitlenmiş Onay)',
      devGovSteps: [
        '1. Adaptör realmi init() içinde astrolock.ProposeAdapter(cross(cur), adapterID, instance) çağırarak vaultAddr ve collectionPath anlık görüntüsünü kaydeder.',
        '2. Yönetici V2 üzerinde 3 parametreli ApproveAdapter(adapterID, expectedVault, expectedCollection) ile doğrular ve onaylar (V1\'de tek parametreli); onaylı yuvalar sonradan ezilemez.',
      ],
      snippetLabels: {
        adapter: 'Gno 0.9 — Özel DEX PositionAdapter Realm Şablonu',
        adena: 'TypeScript — Atomik Adena Approve & LockLPPosition Örneği',
        rpc: 'TypeScript / cURL — Tendermint ABCI (vm/qeval) Sorgu Örneği',
      },
      securityCards: [
        {
          title: 'Gno 0.9 Capability Güvenli Çapraz Realm Çağrısı',
          desc: 'Locker kendi cur yetkisini asla dışarı sızdırmaz; adaptörlere cross(cur) ile çağrı yapar ve adaptörler cur.Previous().Address() == lockerAddr denetimi uygular.',
        },
        {
          title: 'Sabitlenmiş Adaptör Yönetişimi & Değişmezlik',
          desc: 'ProposeAdapter statik kasa ve koleksiyon adreslerini kaydeder; V2 ApproveAdapter birebir eşleşme şartı arar ve mevcut adaptörlerin üzerine yazılmasını engeller.',
        },
        {
          title: 'Bakiye Deltası Doğrulaması (Fail-Closed)',
          desc: 'Hem GRC-20 kilitleri hem GnoSwap CollectFees işlemleri öncesi ve sonrası BalanceOf(vaultAddr) farkını ölçer; uyuşmazlıkta işlemi geri alır.',
        },
        {
          title: 'Onyx-1 V1 Uyumluluğu & V2 Kontratları',
          desc: `Bağlı realm (${p.shortRealmAddr}) şu anda contractVersion=${p.contractVersion} bildirmektedir. Tüm V2 paketleri 12/12 Gno birim testini geçmiş olarak deploy/ altında hazırdır.`,
        },
      ],
      faqTitle: 'Sıkça Sorulan Sorular (SSS)',
      faqs: [
        {
          q: 'AstroLock yöneticisi veya geliştiricisi kilitli varlıkları erken açabilir veya çekebilir mi?',
          a: 'Hayır. Yönetici yetkileri yalnızca adaptör onaylama, protokol ücretini ayarlama (en fazla 10 GNOT tavanlı) ve 2 adımlı yönetici devri ile sınırlıdır. Kullanıcı fonlarına erişen hiçbir arka kapı fonksiyonu yoktur.',
        },
        {
          q: 'GnoSwap LP Position NFT kilitliyken swap işlem ücretlerini kazanmaya ve çekmeye devam edebilir miyim?',
          a: `Evet. Adaptör kasası NFT'yi saklar ve CollectLPFees(lockID) GnoSwap position.CollectFee(...) çağırarak net ücretlerin %100'ünü FeeRecipient adresine aktarır. GnoSwap havuz çekim kesintisi (~%${p.withdrawalFeePct}) uygular ve GNOT ücretlerini wugnot olarak öder.`,
        },
        {
          q: 'Kilitli GnoSwap LP NFT pozisyonları ayrıca GNS farming ödülü kazanır mı?',
          a: 'Hayır. Pozisyon AstroLock saklama kasasında tutulduğu için yalnızca havuz swap işlem ücretlerinden getiri elde eder; harici GNS staking emisyonları kazanmaz.',
        },
        {
          q: 'Biri doğrudan kasa adresine NFT veya GRC-20 token gönderirse ne olur?',
          a: 'Asla doğrudan kasa adresine gönderim yapmayın. AstroLock yalnızca LockLPPosition / LockGRC20 / LockCoin ile oluşturulan kayıtları takip eder; doğrudan gönderilen varlıklar için Lock ID oluşmaz ve çekilemez.',
        },
        {
          q: 'Kilit süresi dolduğunda harici DEX ücret toplama işlemini durdurursa NFT\'mi nasıl kurtarırım?',
          a: 'AstroLock V2 kontratları ücret toplamayı atlayarak doğrudan NFT\'yi iade eden WithdrawWithoutFeeClaim(lockID) acil çıkış fonksiyonuna sahiptir (aktif ağın Overview contractVersion değerini kontrol edin).',
        },
      ],
    };
  }

  return {
    badge: 'Protocol Docs',
    title: 'AstroLock Documentation & Developer Reference',
    subtitle:
      'Complete guide for liquidity providers, token founders, and Gno.land builders integrating custom DEX PositionAdapters, Adena transactions, or on-chain proof queries.',
    createCta: 'Create Lock',
    tabs: {
      overview: 'Overview & Architecture',
      userGuide: 'User Guide',
      developer: 'Developer & DEX API',
      securityFaq: 'Security & FAQ',
    },
    overviewCards: [
      {
        title: 'Concentrated LP Position NFTs',
        desc: 'Time-lock GnoSwap & AMM GRC-721 LP NFTs via audited PositionAdapter vaults while continuing to harvest swap fees.',
      },
      {
        title: 'GRC-20 Locks & Linear Vesting',
        desc: 'Lock any grc20reg token with cliff + 128-bit overflow-safe linear vesting, Top-Up refills, and Split Lock sub-vaults.',
      },
      {
        title: 'Native GNOT & GnoWeb Proofs',
        desc: 'Escrow native ugnot via Gno Banker with verifiable on-chain Markdown custody certificates rendered by GnoWeb.',
      },
    ],
    archTitle: 'Custody & Swap Fee Harvesting Architecture',
    archDesc:
      'AstroLock uses Gno 0.9 cross(cur) calls to escrow LP NFTs inside verified DEX Adapter vaults while tracking owner, schedule, and FeeRecipient on-chain.',
    archSteps: [
      {
        title: '1-Tx Approve & Lock',
        desc: 'User approves adapter VaultAddress on gnft & invokes LockLPPosition atomically.',
      },
      {
        title: 'Pre-Check & Escrow',
        desc: 'Locker rejects burned or 0-liquidity NFTs and asserts post-transfer vault ownership.',
      },
      {
        title: 'Harvest Swap Fees',
        desc: 'Owner or FeeRecipient calls CollectLPFees anytime; net balance deltas forward 100%.',
      },
      {
        title: 'Verified Withdrawal',
        desc: 'Only Owner can call Withdraw after unlockAt (or after public cooldown expires).',
      },
    ],
    safetyTitle: 'Critical Safety Rules Before Locking Assets',
    safetyDesc:
      'Never transfer LP NFTs or GRC-20 tokens directly to a vault or realm address outside LockLPPosition / LockGRC20. Direct sends do not mint a vault record and cannot be recovered.',
    userLockTitle: '1. Locking DEX Liquidity (LP Position NFT)',
    userLockSteps: [
      'Connect Adena Wallet in the top header and verify the wallet network matches the active chain (e.g. onyx-1).',
      'Open Create Lock → LP Position NFT. AstroLock auto-discovers unlocked LP positions in your wallet with Token ID, tick bounds, and accrued fees.',
      'Choose Fixed Timelock (exact unlock timestamp) or Perpetual + Cooldown (permanent lock with public exit countdown notice).',
      'Optionally set a Swap Fee Recipient, enter a certificate title, and sign the atomic Approve + LockLPPosition transaction in Adena.',
    ],
    userManageTitle: '2. Harvesting Swap Fees & Managing Locks',
    userManageBullets: [
      {
        strong: 'Claim LP Fees Anytime:',
        text: `In Your Locks, click Claim LP Fees whenever unclaimed fees > 0. GnoSwap net payouts (after ~${p.withdrawalFeePct}% withdrawal fee, with GNOT wrapped as wugnot) go directly to FeeRecipient.`,
      },
      {
        strong: 'Extend / Transfer / Perpetual:',
        text: 'Use the Manage menu to Extend Unlock Date, Upgrade to Perpetual, or Transfer Ownership (note: transferring ownership resets FeeRecipient to the new owner).',
      },
      {
        strong: 'Vesting, Top-Up & Split:',
        text: 'For active non-vesting GRC-20 locks prior to expiry, you can add tokens (Top-Up) or Split part of the balance into a separate recipient vault.',
      },
      {
        strong: 'Public Custody Proof:',
        text: 'Click any row in Explorer to open its Custody Certificate modal, copy proof text, or open the permanent on-chain GnoWeb URL.',
      },
    ],
    openWizardBtn: 'Open Create Lock Wizard',
    openExplorerBtn: 'Browse Vault Explorer',
    devNetworkTitle: `Active Network & Realm Endpoints (${p.networkName})`,
    devWriteTitle: 'State-Mutating Entrypoints (MsgCall)',
    writeEntrypointNotes: [
      'Locks non-burned, non-empty GRC-721 LP NFT via approved PositionAdapter.',
      'Locks grc20reg token using canonical RealmTeller + pre/post delta check.',
      'Direct EOA (IsUserCall) native ugnot or 2-coin lock attached via --send.',
      'Callable by owner or FeeRecipient anytime while LP stays locked.',
      'Returns unlocked asset; LP Withdraw flushes fees or use V2 rescue hatch.',
      'Monotonically increases unlock timestamp (cannot shorten).',
      'Permanent lock lifecycle with public on-chain exit notice timer (1h–365d).',
      'Top-up or carve non-vesting active GRC-20 locks before expiry.',
      'Routes LP swap fees (auto-flushes first in V2) or transfers lock ownership.',
    ],
    devReadTitle: 'Read Queries (vm/qeval) & GnoWeb Routes',
    readQueryNotes: [
      'O(1) stats: contractVersion, realmAddress, admin, lockFeeUgnot, totalLocks, active counters.',
      'Newest-first paginated locks + live chainTime.',
      'Single vault full proof JSON with live PositionInfo fallback.',
      'Paginated locks owned by an address (also GetLocksByAssetPaginatedJSON).',
      'Lists approved immutable adapters and pending adapter proposals awaiting governance.',
    ],
    devGovTitle: 'DEX Adapter Governance Flow (V2 Pinned)',
    devGovSteps: [
      '1. Adapter realm calls astrolock.ProposeAdapter(cross(cur), adapterID, instance) in init(), snapshotting vaultAddr & collectionPath.',
      '2. Admin pins and approves via ApproveAdapter(adapterID, expectedVault, expectedCollection) on V2 realms (1-arg ApproveAdapter on V1).',
    ],
    snippetLabels: {
      adapter: 'Gno 0.9 — Custom DEX PositionAdapter Realm Template',
      adena: 'TypeScript — Atomic Adena Approve & LockLPPosition',
      rpc: 'TypeScript / cURL — Tendermint ABCI RPC Query',
    },
    securityCards: [
      {
        title: 'Capability-Safe Gno 0.9 Cross-Realm Custody',
        desc: 'AstroLock never passes its own cur realm object down to adapters. Mutations use cross(cur), while adapters assert cur.Previous().Address() == lockerAddr.',
      },
      {
        title: 'Pinned Adapter Governance & Immutable Slots',
        desc: 'ProposeAdapter stores static snapshots of vaultAddr and collectionPath. ApproveAdapter V2 requires matching expectedVault/expectedCollection, and approved slots cannot be overwritten.',
      },
      {
        title: 'Pre/Post Balance Deltas & Fail-Closed Fees',
        desc: 'Both GRC-20 locks and GnoSwap CollectFees measure BalanceOf before and after transfers via grc20reg so fee-on-transfer tokens or mismatched deltas never silently trap value.',
      },
      {
        title: 'V1 Live Compatibility & V2 Upgrade Path',
        desc: `Live realm ${p.shortRealmAddr} currently reports contractVersion=${p.contractVersion}. Full V2 source packages are verified with 12/12 local Gno tests and ready under deploy/.`,
      },
    ],
    faqTitle: 'Frequently Asked Questions',
    faqs: [
      {
        q: 'Can the AstroLock admin or contract deployer unlock or steal locked LP/tokens early?',
        a: 'No. Admin permissions are strictly scoped to adapter governance (ProposeAdapter/ApproveAdapter), SetProtocolFee (hard-capped at 10 GNOT), and Admin transfer. There is zero emergency withdrawal or unlock-shortening function for user assets.',
      },
      {
        q: 'Can I still earn and claim GnoSwap LP swap fees while my Position NFT is locked?',
        a: `Yes. AstroLock holds your NFT in the adapter escrow vault and exposes CollectLPFees(lockID), which calls GnoSwap's position.CollectFee(...) and forwards 100% of the net harvested tokens directly to your designated FeeRecipient. Note that GnoSwap charges its pool withdrawal fee (~${p.withdrawalFeePct}% on Onyx-1) and returns GNOT fees wrapped as wugnot.`,
      },
      {
        q: 'Do locked GnoSwap LP Positions earn external GNS farming emissions while escrowed?',
        a: 'No. Locking an LP NFT in AstroLock transfers GRC-721 custody to the AstroLock adapter vault rather than GnoSwap staker contracts, so the position earns DEX trading/swap fees only—not external farming emissions.',
      },
      {
        q: 'What happens if someone transfers an NFT or GRC-20 directly to the realm or vault address?',
        a: 'Never send assets directly. AstroLock tracks custody via LockLPPosition / LockGRC20 / LockCoin ledger entries; direct transfers cannot create a Lock ID and cannot be withdrawn.',
      },
      {
        q: 'What if GnoSwap pauses fee collection when my lock expires and I need to withdraw?',
        a: 'AstroLock V2 contracts include WithdrawWithoutFeeClaim(lockID), an owner-only escape hatch that bypasses adapter CollectFees and returns your LP Position NFT safely. (Note: Onyx-1 deployed realms may run V1 or V2 depending on network upgrade status; check Overview contractVersion).',
      },
    ],
  };
}
