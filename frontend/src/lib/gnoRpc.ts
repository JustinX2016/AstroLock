import type {
  DEXAdapterInfo,
  DEXPoolInfo,
  GnoNetwork,
  LockItem,
  OverviewStats,
  WalletGRC20Token,
  WalletPositionNFT,
} from '../types/astrolock';
import {
  extractPkgPathFromTokenKey,
  extractSymbolFromTokenKey,
  formatFeeTierValue,
  isValidGnoAddress,
  isValidPkgPath,
  parsePoolKey,
} from './format';

interface AbciQueryResponse {
  jsonrpc: string;
  id: number | string;
  result?: {
    response?: {
      ResponseBase?: {
        Error?: unknown;
        Data?: string | null;
        Log?: string;
      };
      code?: number;
      log?: string;
      value?: string;
    };
  };
  error?: {
    code: number;
    message: string;
    data?: string;
  };
}

function encodeBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeBase64(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function resolveRpcEndpoint(network: GnoNetwork): string {
  if (
    network.proxyRpcUrl &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return network.proxyRpcUrl;
  }
  return network.rpcUrl;
}

/**
 * Safely unescapes Go double-quoted string literals returned by Tendermint ABCI `vm/qeval`,
 * supporting `\xHH`, `\uHHHH`, `\UHHHHHHHH`, octal escapes, and standard Go escapes (fixes `0x7f` DoS).
 */
function unescapeGoQuotedString(quoted: string): string {
  const inner = quoted.slice(1, -1);
  let out = '';
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    i++;
    if (i >= inner.length) break;
    const esc = inner[i];
    switch (esc) {
      case 'a':
        out += '\u0007';
        break;
      case 'b':
        out += '\b';
        break;
      case 'f':
        out += '\f';
        break;
      case 'n':
        out += '\n';
        break;
      case 'r':
        out += '\r';
        break;
      case 't':
        out += '\t';
        break;
      case 'v':
        out += '\v';
        break;
      case '\\':
        out += '\\';
        break;
      case '"':
        out += '"';
        break;
      case 'x': {
        const hex = inner.slice(i + 1, i + 3);
        if (/^[0-9a-fA-F]{2}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 2;
        }
        break;
      }
      case 'u': {
        const hex = inner.slice(i + 1, i + 5);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          out += String.fromCodePoint(parseInt(hex, 16));
          i += 4;
        }
        break;
      }
      case 'U': {
        const hex = inner.slice(i + 1, i + 9);
        if (/^[0-9a-fA-F]{8}$/.test(hex)) {
          out += String.fromCodePoint(parseInt(hex, 16));
          i += 8;
        }
        break;
      }
      default: {
        if (esc >= '0' && esc <= '7' && /^[0-7]{3}$/.test(inner.slice(i, i + 3))) {
          out += String.fromCharCode(parseInt(inner.slice(i, i + 3), 8));
          i += 2;
        } else {
          out += esc;
        }
      }
    }
  }
  return out;
}

export function parseGnoStringEval(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^\(("[\s\S]*")\s+string\)/);
  if (match && match[1]) {
    try {
      return JSON.parse(match[1]);
    } catch {
      return unescapeGoQuotedString(match[1]);
    }
  }
  return trimmed;
}

function quoteGnoString(s: string): string {
  const cleaned = s.replace(/[\x00-\x1f\x7f]/g, '');
  return JSON.stringify(cleaned);
}

export async function abciQuery(
  network: GnoNetwork,
  path: 'vm/qeval' | 'vm/qrender',
  data: string,
): Promise<string> {
  const endpoint = resolveRpcEndpoint(network);
  const payload = {
    jsonrpc: '2.0',
    id: Date.now(),
    method: 'abci_query',
    params: {
      path,
      data: encodeBase64(data),
    },
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`RPC HTTP ${res.status}: ${res.statusText}`);
    }

    const json = (await res.json()) as AbciQueryResponse;
    if (json.error) {
      throw new Error(json.error.data || json.error.message);
    }

    const resp = json.result?.response;
    const errObj = resp?.ResponseBase?.Error;
    if (errObj) {
      throw new Error(resp?.ResponseBase?.Log || JSON.stringify(errObj));
    }
    if (resp?.code && resp.code !== 0) {
      throw new Error(resp.log || `ABCI error code ${resp.code}`);
    }

    const rawB64 = resp?.ResponseBase?.Data ?? resp?.value ?? '';
    if (!rawB64) {
      throw new Error('Empty ABCI query response');
    }

    return decodeBase64(rawB64);
  } finally {
    clearTimeout(timeout);
  }
}

export async function qevalJSON<T>(network: GnoNetwork, pkgPath: string, expr: string): Promise<T> {
  const raw = await abciQuery(network, 'vm/qeval', `${pkgPath}.${expr}`);
  const unwrapped = parseGnoStringEval(raw);
  return JSON.parse(unwrapped) as T;
}

export async function fetchOverview(network: GnoNetwork): Promise<OverviewStats> {
  return qevalJSON<OverviewStats>(network, network.lockerPkgPath, 'GetOverviewJSON()');
}

const VALID_KINDS = new Set(['', 'lp_nft', 'grc20', 'coin']);
const VALID_STATUSES = new Set(['', 'active', 'locked', 'infinite', 'cooldown', 'unlockable', 'withdrawn']);

export async function fetchLocks(
  network: GnoNetwork,
  offset = 0,
  limit = 50,
  kind = '',
  status = '',
): Promise<{ total: number; chainTime: number; items: LockItem[] }> {
  const safeOffset = Number.isSafeInteger(offset) && offset >= 0 ? offset : 0;
  const safeLimit = Number.isSafeInteger(limit) && limit > 0 && limit <= 100 ? limit : 50;
  const safeKind = VALID_KINDS.has(kind) ? kind : '';
  const safeStatus = VALID_STATUSES.has(status) ? status : '';

  return qevalJSON<{ total: number; chainTime: number; items: LockItem[] }>(
    network,
    network.lockerPkgPath,
    `GetLocksJSON(${safeOffset}, ${safeLimit}, ${quoteGnoString(safeKind)}, ${quoteGnoString(safeStatus)})`,
  );
}

/**
 * Paginates across GetLocksJSON (up to 500 newest vaults) so vaults beyond index 100 remain visible.
 */
export async function fetchAllLocks(
  network: GnoNetwork,
  maxTotal = 500,
): Promise<{ total: number; chainTime: number; items: LockItem[] }> {
  const pageSize = 100;
  const first = await fetchLocks(network, 0, pageSize);
  const allItems = [...(first.items || [])];
  let chainTime = first.chainTime;
  const total = first.total;

  const target = Math.min(total, maxTotal);
  for (let offset = pageSize; offset < target; offset += pageSize) {
    try {
      const next = await fetchLocks(network, offset, pageSize);
      chainTime = next.chainTime || chainTime;
      if (!next.items || next.items.length === 0) break;
      allItems.push(...next.items);
    } catch {
      break;
    }
  }
  return { total, chainTime, items: allItems };
}

export async function fetchLocksByOwner(
  network: GnoNetwork,
  ownerAddr: string,
): Promise<LockItem[]> {
  if (!isValidGnoAddress(ownerAddr)) return [];
  try {
    const res = await qevalJSON<{ owner: string; chainTime: number; items: LockItem[] }>(
      network,
      network.lockerPkgPath,
      `GetLocksByOwnerJSON(${quoteGnoString(ownerAddr)})`,
    );
    return res.items || [];
  } catch {
    return [];
  }
}

export async function fetchAdapters(network: GnoNetwork): Promise<DEXAdapterInfo[]> {
  return qevalJSON<DEXAdapterInfo[]>(network, network.lockerPkgPath, 'GetAdaptersJSON()');
}

export async function fetchPendingAdapters(network: GnoNetwork): Promise<DEXAdapterInfo[]> {
  return qevalJSON<DEXAdapterInfo[]>(network, network.lockerPkgPath, 'GetPendingAdaptersJSON()');
}

export async function fetchDEXPools(network: GnoNetwork): Promise<DEXPoolInfo[]> {
  if (!network.mockDexPkgPath) return [];
  try {
    return await qevalJSON<DEXPoolInfo[]>(network, network.mockDexPkgPath, 'GetPoolsJSON()');
  } catch {
    return [];
  }
}

export async function fetchUserMockPositions(
  network: GnoNetwork,
  ownerAddr: string,
): Promise<WalletPositionNFT[]> {
  if (!network.mockDexPkgPath || !isValidGnoAddress(ownerAddr)) return [];
  try {
    return await qevalJSON<WalletPositionNFT[]>(
      network,
      network.mockDexPkgPath,
      `GetUserPositionsJSON(${quoteGnoString(ownerAddr)})`,
    );
  } catch {
    return [];
  }
}

function parseIntString(raw: string): string {
  return raw.match(/\((\d+)\s+u?int(?:64|32|16|8)?\)/)?.[1] ?? '0';
}

function parseFirstStringReturn(raw: string): string {
  const firstLine = raw.trim().split('\n')[0] || '';
  return parseGnoStringEval(firstLine);
}

/**
 * Discovers official GnoSwap LP Position NFTs currently owned by `ownerAddr` on onyx-1 / gnoland-1
 * so users do not need to type token IDs manually.
 */
export async function fetchGnoSwapUserPositions(
  network: GnoNetwork,
  ownerAddr: string,
): Promise<WalletPositionNFT[]> {
  if (network.id === 'dev' || !isValidGnoAddress(ownerAddr) || !network.gnoswapGnftPkgPath) {
    return [];
  }
  try {
    const supplyRaw = await abciQuery(network, 'vm/qeval', `${network.gnoswapGnftPkgPath}.TotalSupply()`);
    const supply = Math.min(Number(parseIntString(supplyRaw)), 200);
    if (!Number.isFinite(supply) || supply <= 0) return [];

    // Scan newest 60 positions in parallel batches to keep discovery fast
    const startId = Math.max(1, supply - 59);
    const ids: number[] = [];
    for (let id = supply; id >= startId; id--) ids.push(id);

    const ownedIds: number[] = [];
    await Promise.all(
      ids.map(async (id) => {
        try {
          const ownRaw = await abciQuery(
            network,
            'vm/qeval',
            `${network.gnoswapGnftPkgPath}.OwnerOf(${quoteGnoString(String(id))})`,
          );
          if (ownRaw.includes(ownerAddr)) {
            ownedIds.push(id);
          }
        } catch {
          // burned / missing
        }
      }),
    );

    const posPkg = 'gno.land/r/gnoswap/position';
    const positions = await Promise.all(
      ownedIds.map(async (id): Promise<WalletPositionNFT | null> => {
        try {
          const [poolKeyRaw, ticksRaw, liqRaw, unclaimedRaw, burnedRaw] = await Promise.all([
            abciQuery(network, 'vm/qeval', `${posPkg}.GetPositionPoolKey(${id})`),
            abciQuery(network, 'vm/qeval', `${posPkg}.GetPositionTicks(${id})`),
            abciQuery(network, 'vm/qeval', `${posPkg}.GetPositionLiquidity(${id})`),
            abciQuery(network, 'vm/qeval', `${posPkg}.GetUnclaimedFee(${id})`),
            abciQuery(network, 'vm/qeval', `${posPkg}.IsBurned(${id})`).catch(() => '(false bool)'),
          ]);

          const isBurned = burnedRaw.includes('(true bool)');
          const liq = parseFirstStringReturn(liqRaw);
          if (isBurned || liq === '0' || !liq) return null;

          const poolKey = parseFirstStringReturn(poolKeyRaw);
          const parsed = parsePoolKey(poolKey);
          const tickLines = ticksRaw.trim().split('\n');
          const tl = Number(tickLines[0]?.match(/\((-?\d+)\s+int32\)/)?.[1] ?? 0);
          const tu = Number(tickLines[1]?.match(/\((-?\d+)\s+int32\)/)?.[1] ?? 0);
          const feeLines = unclaimedRaw.trim().split('\n');
          const u0Raw = parseGnoStringEval(feeLines[0] || '');
          const u1Raw = parseGnoStringEval(feeLines[1] || '');

          return {
            tokenId: String(id),
            poolName: parsed?.poolName || `GnoSwap LP #${id}`,
            poolKey,
            token0: parsed?.token0Symbol || 'TOKEN0',
            token1: parsed?.token1Symbol || 'TOKEN1',
            feeTier: parsed?.feeTier || formatFeeTierValue('3000'),
            tickLower: tl,
            tickUpper: tu,
            liquidity: liq,
            unclaimed0: parsed?.token0Symbol ? `${u0Raw} ${parsed.token0Symbol}` : u0Raw,
            unclaimed1: parsed?.token1Symbol ? `${u1Raw} ${parsed.token1Symbol}` : u1Raw,
          };
        } catch {
          return null;
        }
      }),
    );

    return positions.filter((p): p is WalletPositionNFT => p !== null);
  } catch {
    return [];
  }
}

export async function fetchGnoSwapWithdrawalFeeBps(network: GnoNetwork): Promise<number> {
  if (network.id === 'dev') return 0;
  try {
    const md = await abciQuery(network, 'vm/qrender', 'gno.land/r/gnoswap/pool:');
    const match = md.match(/Withdrawal fee\s*\|\s*(\d+)\s*bps/i);
    if (match && match[1]) {
      const bps = Number(match[1]);
      if (Number.isFinite(bps) && bps >= 0 && bps <= 10000) return bps;
    }
  } catch {
    // ignore
  }
  return 100;
}

/**
 * Queries live on-chain GRC-20 metadata (name, symbol, decimals, balance, allowance) for any token key.
 */
export async function fetchGRC20Metadata(
  network: GnoNetwork,
  tokenKey: string,
  ownerAddr: string,
  spenderAddr: string,
): Promise<WalletGRC20Token | null> {
  const pkgPath = extractPkgPathFromTokenKey(tokenKey);
  if (!isValidPkgPath(pkgPath)) return null;

  try {
    const [decRaw, symRaw, nameRaw, balRaw, allowRaw] = await Promise.all([
      abciQuery(network, 'vm/qeval', `${pkgPath}.GetDecimals()`).catch(() => '(6 int)'),
      abciQuery(network, 'vm/qeval', `${pkgPath}.GetSymbol()`).catch(() => ''),
      abciQuery(network, 'vm/qeval', `${pkgPath}.GetName()`).catch(() => ''),
      isValidGnoAddress(ownerAddr)
        ? abciQuery(network, 'vm/qeval', `${pkgPath}.BalanceOf(${quoteGnoString(ownerAddr)})`).catch(() => '(0 int64)')
        : Promise.resolve('(0 int64)'),
      isValidGnoAddress(ownerAddr) && isValidGnoAddress(spenderAddr)
        ? abciQuery(
            network,
            'vm/qeval',
            `${pkgPath}.Allowance(${quoteGnoString(ownerAddr)}, ${quoteGnoString(spenderAddr)})`,
          ).catch(() => '(0 int64)')
        : Promise.resolve('(0 int64)'),
    ]);

    const decMatch = decRaw.match(/\((\d+)\s+u?int/);
    const decimals = decMatch ? Number(decMatch[1]) : 6;
    const symbol = (symRaw ? parseGnoStringEval(symRaw) : '') || extractSymbolFromTokenKey(tokenKey) || 'GRC20';
    const name = (nameRaw ? parseGnoStringEval(nameRaw) : '') || symbol;

    return {
      key: tokenKey.trim(),
      name,
      symbol,
      decimals: Number.isFinite(decimals) ? decimals : 6,
      balance: parseIntString(balRaw),
      allowance: parseIntString(allowRaw),
      approveFunc: 'Approve',
    };
  } catch {
    return null;
  }
}

export async function fetchUserMockTokens(
  network: GnoNetwork,
  ownerAddr: string,
  realmAddress: string,
): Promise<WalletGRC20Token[]> {
  if (!isValidGnoAddress(ownerAddr)) return [];

  if (network.id === 'onyx-1') {
    const tokens: WalletGRC20Token[] = [];
    const astroPkg = network.lockerPkgPath.replace(/\/astrolock$/, '/astro_token');
    const spender = isValidGnoAddress(realmAddress) ? realmAddress : '';
    try {
      const [balRaw, allowRaw] = await Promise.all([
        abciQuery(network, 'vm/qeval', `${astroPkg}.BalanceOf(${quoteGnoString(ownerAddr)})`),
        spender
          ? abciQuery(network, 'vm/qeval', `${astroPkg}.Allowance(${quoteGnoString(ownerAddr)}, ${quoteGnoString(spender)})`)
          : Promise.resolve('(0 int64)'),
      ]);
      tokens.push({
        key: `${astroPkg}.ASTRO`,
        name: 'AstroLock Token',
        symbol: 'ASTRO',
        decimals: 6,
        balance: parseIntString(balRaw),
        allowance: parseIntString(allowRaw),
        approveFunc: 'Approve',
      });
    } catch {
      // ignore
    }
    try {
      const [wBalRaw, wAllowRaw] = await Promise.all([
        abciQuery(network, 'vm/qeval', `gno.land/r/gnoland/wugnot.BalanceOf(${quoteGnoString(ownerAddr)})`),
        spender
          ? abciQuery(
              network,
              'vm/qeval',
              `gno.land/r/gnoland/wugnot.Allowance(${quoteGnoString(ownerAddr)}, ${quoteGnoString(spender)})`,
            )
          : Promise.resolve('(0 int64)'),
      ]);
      tokens.push({
        key: 'gno.land/r/gnoland/wugnot.wugnot',
        name: 'Wrapped GNOT',
        symbol: 'wugnot',
        decimals: 6,
        balance: parseIntString(wBalRaw),
        allowance: parseIntString(wAllowRaw),
        approveFunc: 'Approve',
      });
    } catch {
      // ignore
    }
    return tokens;
  }

  if (!network.mockDexPkgPath) return [];
  try {
    return await qevalJSON<WalletGRC20Token[]>(
      network,
      network.mockDexPkgPath,
      `GetUserTokenBalancesJSON(${quoteGnoString(ownerAddr)})`,
    );
  } catch {
    return [];
  }
}

export async function fetchRenderMarkdown(network: GnoNetwork, subpath = ''): Promise<string> {
  return abciQuery(network, 'vm/qrender', `${network.lockerPkgPath}:${subpath}`);
}
