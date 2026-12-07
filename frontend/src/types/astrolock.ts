export type AssetKind = 'lp_nft' | 'grc20' | 'coin';

export type LockStatus = 'locked' | 'infinite' | 'cooldown' | 'unlockable' | 'withdrawn';

export interface PositionMeta {
  dexName: string;
  poolName: string;
  poolKey: string;
  token0: string;
  token1: string;
  feeTier: string;
  tickLower: number;
  tickUpper: number;
  liquidity: string;
  unclaimed0: string;
  unclaimed1: string;
  burned?: boolean;
}

export interface LockItem {
  id: number;
  kind: AssetKind;
  status: LockStatus;
  owner: string;
  creator: string;
  feeRecipient: string;
  adapterId: string;
  assetPath: string;
  tokenId: string;
  tokenName: string;
  tokenSymbol: string;
  tokenDecimals: number;
  amount: string;
  withdrawnAmount: string;
  vestedAmount: string;
  claimableAmount: string;
  remainingAmount: string;
  createdAt: number;
  startTime: number;
  cliffTime: number;
  unlockAt: number;
  isVesting: boolean;
  infiniteLock: boolean;
  cooldownSeconds: number;
  cooldownTriggeredAt: number;
  withdrawn: boolean;
  withdrawnAt: number;
  feeClaimCount: number;
  lastFeeClaimedAt: number;
  lastFeeSummary: string;
  title: string;
  description: string;
  parentLockId: number;
  position: PositionMeta | null;
}

export interface OverviewStats {
  contractVersion?: number;
  realmPath: string;
  realmAddress: string;
  admin: string;
  pendingAdmin?: string;
  feeCollector: string;
  lockFeeUgnot: number;
  totalProtocolFeesUgnot?: number;
  chainTime: number;
  totalLocks: number;
  activeLocks: number;
  activeLPLocks: number;
  activeGRC20Locks: number;
  activeCoinLocks: number;
  infiniteLocks: number;
  unlockableLocks: number;
  totalLPLocks: number;
  totalGRC20Locks: number;
  totalCoinLocks: number;
  totalFeesClaimedCount: number;
  adapterCount: number;
}

export interface DEXAdapterInfo {
  id: string;
  dexName: string;
  collectionPath: string;
  vaultAddress: string;
}

export interface DEXPoolInfo {
  key: string;
  token0Key: string;
  token1Key: string;
  token0Symbol: string;
  token1Symbol: string;
  feeBps: number;
  reserve0: string;
  reserve1: string;
  totalLiquidity: string;
  totalFees0: string;
  totalFees1: string;
  swapCount: number;
}

export interface WalletPositionNFT {
  tokenId: string;
  poolName: string;
  poolKey: string;
  token0: string;
  token1: string;
  feeTier: string;
  tickLower: number;
  tickUpper: number;
  liquidity: string;
  unclaimed0: string;
  unclaimed1: string;
  burned?: boolean;
}

export interface WalletGRC20Token {
  key: string;
  name: string;
  symbol: string;
  decimals: number;
  balance: string;
  allowance: string;
  approveFunc: string;
}

export interface GnoNetwork {
  id: 'dev' | 'onyx-1' | 'gnoland-1';
  name: string;
  chainId: string;
  rpcUrl: string;
  proxyRpcUrl?: string;
  gnowebUrl: string;
  explorerUrl: string;
  lockerPkgPath: string;
  mockDexPkgPath: string;
  gnoswapGnftPkgPath: string;
  pinnedVaults?: Record<string, string>;
  badgeColor: string;
}

export type ActiveTab = 'explorer' | 'create-lock' | 'my-locks' | 'dex-pools' | 'docs';
