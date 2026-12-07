export const MAX_INT64 = 9223372036854775807n;

export function shortAddress(addr: string, start = 8, end = 6): string {
  if (!addr) return '—';
  if (addr.length <= start + end + 3) return addr;
  return `${addr.slice(0, start)}...${addr.slice(-end)}`;
}

function groupThousands(intStr: string): string {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Exact BigInt token amount formatter — avoids IEEE-754 float precision loss on 64-bit / 128-bit amounts.
 */
export function formatTokenAmount(raw: string | number | bigint, decimals = 6): string {
  const s = typeof raw === 'bigint' ? raw.toString() : String(raw ?? '0').trim();
  if (!s || !/^-?\d+$/.test(s)) return s || '0';

  const neg = s.startsWith('-');
  const absStr = neg ? s.slice(1) : s;
  const val = BigInt(absStr);
  if (decimals <= 0) {
    return `${neg ? '-' : ''}${groupThousands(val.toString())}`;
  }

  const base = 10n ** BigInt(decimals);
  const whole = val / base;
  const rem = val % base;
  const wholeStr = `${neg ? '-' : ''}${groupThousands(whole.toString())}`;

  if (rem === 0n) return wholeStr;

  const fullFrac = rem.toString().padStart(decimals, '0');
  const maxFracDigits = whole === 0n ? Math.min(decimals, 6) : Math.min(decimals, 4);
  const clipped = fullFrac.slice(0, maxFracDigits).replace(/0+$/, '');
  if (!clipped) {
    if (whole === 0n && val > 0n) {
      // Tiny non-zero dust smaller than 10^-6: preserve first significant digits up to full decimals
      const exactTrimmed = fullFrac.replace(/0+$/, '');
      return `0.${exactTrimmed}`;
    }
    return wholeStr;
  }
  return `${wholeStr}.${clipped}`;
}

export function formatLiquidity(raw: string | number | bigint | undefined | null): string {
  if (raw === undefined || raw === null || raw === '') return '0';
  const s = String(raw).trim();
  if (!/^\d+$/.test(s)) return s;
  return groupThousands(s);
}

/**
 * Strict BigInt decimal parser — rejects scientific notation ("1e6"), negatives, Infinity, and > MAX_INT64.
 */
export function toRawAmount(human: string, decimals = 6): string {
  const cleaned = human.trim().replace(/,/g, '');
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return '0';
  const [wholeRaw, fracRaw = ''] = cleaned.split('.');
  const dec = Math.max(0, Math.min(18, Math.floor(decimals)));
  const paddedFrac = (fracRaw + '0'.repeat(dec)).slice(0, dec);
  const combined = `${wholeRaw}${paddedFrac}`.replace(/^0+/, '') || '0';
  try {
    const bi = BigInt(combined);
    if (bi <= 0n || bi > MAX_INT64) return '0';
    return bi.toString();
  } catch {
    return '0';
  }
}

export function isValidPositiveAmount(human: string, decimals = 6): boolean {
  const cleaned = human.trim().replace(/,/g, '');
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return false;
  const [wholeRaw, fracRaw = ''] = cleaned.split('.');
  const dec = Math.max(0, Math.min(18, Math.floor(decimals)));
  const paddedFrac = (fracRaw + '0'.repeat(dec)).slice(0, dec);
  const combined = `${wholeRaw}${paddedFrac}`.replace(/^0+/, '') || '0';
  try {
    const bi = BigInt(combined);
    return bi > 0n && bi <= MAX_INT64;
  } catch {
    return false;
  }
}

/**
 * Extracts the Gno realm package path from a token key (e.g. "gno.land/r/gnoland/wugnot.wugnot" -> "gno.land/r/gnoland/wugnot").
 * Only splits at the dot AFTER the final '/' so "gno.land" is never truncated to "gno".
 */
export function extractPkgPathFromTokenKey(tokenKey: string): string {
  const trimmed = tokenKey.trim();
  if (!trimmed) return '';
  const lastSlash = trimmed.lastIndexOf('/');
  const dotAfterSlash = lastSlash >= 0 ? trimmed.indexOf('.', lastSlash) : trimmed.indexOf('.');
  return dotAfterSlash > 0 ? trimmed.slice(0, dotAfterSlash) : trimmed;
}

export function isValidPkgPath(pkgPath: string): boolean {
  return /^gno\.land\/[pr]\/[a-zA-Z0-9_/-]+$/.test(pkgPath.trim());
}

export function extractSymbolFromTokenKey(tokenKey: string): string {
  const trimmed = tokenKey.trim();
  if (!trimmed) return '';
  const lastSlash = trimmed.lastIndexOf('/');
  const tail = lastSlash >= 0 ? trimmed.slice(lastSlash + 1) : trimmed;
  const dot = tail.lastIndexOf('.');
  if (dot >= 0 && dot + 1 < tail.length) {
    return tail.slice(dot + 1);
  }
  if (tail === 'astro_token') return 'ASTRO';
  return tail;
}

export interface ParsedPoolKey {
  token0Path: string;
  token1Path: string;
  token0Symbol: string;
  token1Symbol: string;
  feeTier: string;
  poolName: string;
}

export function formatFeeTierValue(rawTier: string): string {
  const clean = rawTier.trim();
  if (!clean) return '';
  if (clean.endsWith('%')) return clean;
  if (clean === '100') return '0.01%';
  if (clean === '500') return '0.05%';
  if (clean === '3000') return '0.3%';
  if (clean === '10000') return '1%';
  if (clean === '30') return '0.3%';
  const num = Number(clean);
  if (Number.isFinite(num) && num > 0) {
    // GnoSwap fee tiers are pips (1/1_000_000 -> pct = num/10_000); AstroSwap bps (num/100)
    const pct = num >= 100 ? num / 10000 : num / 100;
    return `${Number(pct.toFixed(4))}%`;
  }
  return clean;
}

export function parsePoolKey(poolKey?: string | null): ParsedPoolKey | null {
  if (!poolKey) return null;
  const parts = poolKey.split(':').filter(Boolean);
  if (parts.length === 3) {
    const token0Path = parts[0];
    const token1Path = parts[1];
    const token0Symbol = extractSymbolFromTokenKey(token0Path);
    const token1Symbol = extractSymbolFromTokenKey(token1Path);
    const feeTier = formatFeeTierValue(parts[2]);
    return {
      token0Path,
      token1Path,
      token0Symbol,
      token1Symbol,
      feeTier,
      poolName: `${token0Symbol} / ${token1Symbol}${feeTier ? ` (${feeTier})` : ''}`,
    };
  }
  // Legacy mockdex poolKey: "gno.land/r/gnoswap/pool:gnot:gns:0.3%"
  if (parts.length === 4) {
    const token0Symbol = parts[1].toUpperCase();
    const token1Symbol = parts[2].toUpperCase();
    const feeTier = formatFeeTierValue(parts[3]);
    return {
      token0Path: parts[1],
      token1Path: parts[2],
      token0Symbol,
      token1Symbol,
      feeTier,
      poolName: `${token0Symbol} / ${token1Symbol}${feeTier ? ` (${feeTier})` : ''}`,
    };
  }
  return null;
}

export interface ParsedFeeDisplay {
  formatted: string;
  rawInt: bigint;
  symbol: string;
  isZero: boolean;
  isAvailable: boolean;
}

/**
 * Formats raw adapter fee strings like "499 wugnot", "9999999 ASTRO", "2970" into scaled human units.
 */
export function formatFeeDisplay(
  rawStr: string | undefined | null,
  fallbackSymbol = '',
  decimals = 6,
): ParsedFeeDisplay {
  const s = String(rawStr ?? '').trim();
  if (!s) {
    return {
      formatted: fallbackSymbol ? `0 ${fallbackSymbol}` : '—',
      rawInt: 0n,
      symbol: fallbackSymbol,
      isZero: true,
      isAvailable: false,
    };
  }
  const match = s.match(/^(-?\d+)(?:\s+(.+))?$/);
  if (!match) {
    return {
      formatted: s,
      rawInt: 0n,
      symbol: fallbackSymbol,
      isZero: false,
      isAvailable: true,
    };
  }
  const rawInt = BigInt(match[1]);
  const symbol = (match[2] || fallbackSymbol || '').trim();
  const scaled = formatTokenAmount(rawInt, decimals);
  return {
    formatted: symbol ? `${scaled} ${symbol}` : scaled,
    rawInt,
    symbol,
    isZero: rawInt === 0n,
    isAvailable: true,
  };
}

/**
 * Formats on-chain fee claim summary strings cleanly using token decimals instead of raw micro-units.
 */
export function formatFeeSummary(
  summary: string | undefined | null,
  decimals = 6,
  token0Sym = '',
  token1Sym = '',
): string {
  const s = String(summary ?? '').trim();
  if (!s || s === '0') return '0';
  let sym0 = token0Sym;
  let sym1 = token1Sym;
  const poolMatch = s.match(/\s*\(pool=([^)]+)\)/);
  if (poolMatch && poolMatch[1] && (!sym0 || !sym1)) {
    const parsed = parsePoolKey(poolMatch[1]);
    if (parsed) {
      if (!sym0) sym0 = parsed.token0Symbol;
      if (!sym1) sym1 = parsed.token1Symbol;
    }
  }
  const poolIdx = s.indexOf(' (pool=');
  const core = poolIdx >= 0 ? s.slice(0, poolIdx) : s;
  return core
    .replace(/fee0=(\d+)/g, (_, num) => `${formatTokenAmount(num, decimals)}${sym0 ? ` ${sym0}` : ''}`)
    .replace(/fee1=(\d+)/g, (_, num) => `${formatTokenAmount(num, decimals)}${sym1 ? ` ${sym1}` : ''}`)
    .replace(/\(gross\s+(\d+)\)/g, (_, num) => `(gross ${formatTokenAmount(num, decimals)})`)
    .replace(/(?<![.\d])(\d+)\s+([A-Za-z0-9_-]{2,16})\b/g, (full, num, sym) => {
      if (sym === 'times') return full;
      return `${formatTokenAmount(num, decimals)} ${sym}`;
    });
}

// Bech32 Gno.land address validator ("g1..." with valid 5-bit polymod checksum)
const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32_GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function bech32Polymod(values: number[]): number {
  let chk = 1;
  for (const v of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((top >> i) & 1) chk ^= BECH32_GEN[i];
    }
  }
  return chk;
}

export function isValidGnoAddress(addr: string): boolean {
  const a = addr.trim();
  if (a.length !== 40 || !a.startsWith('g1')) return false;
  const hrp = 'g';
  const dataPart = a.slice(2);
  const data: number[] = [];
  for (let i = 0; i < dataPart.length; i++) {
    const idx = BECH32_CHARSET.indexOf(dataPart[i]);
    if (idx === -1) return false;
    data.push(idx);
  }
  const hrpExpanded = [
    hrp.charCodeAt(0) >> 5,
    0,
    hrp.charCodeAt(0) & 31,
  ];
  return bech32Polymod([...hrpExpanded, ...data]) === 1;
}

export async function safeCopyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function formatDateTime(unixSeconds: number): string {
  if (!unixSeconds || unixSeconds <= 0) return 'Permanent (No Expiry)';
  return new Date(unixSeconds * 1000).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

export function formatCountdown(targetUnix: number, nowUnix: number): string {
  const diff = targetUnix - nowUnix;
  if (diff <= 0) return 'Unlocked';
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = Math.floor(diff % 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m ${secs}s`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
}

export function formatDuration(seconds: number): string {
  if (seconds >= 86400) {
    const d = Math.round(seconds / 86400);
    return `${d} day${d === 1 ? '' : 's'}`;
  }
  const h = Math.round(seconds / 3600);
  return `${h} hour${h === 1 ? '' : 's'}`;
}

export function lockProgressPercent(startUnix: number, endUnix: number, nowUnix: number): number {
  if (!endUnix || endUnix <= startUnix) return 0;
  if (nowUnix <= startUnix) return 0;
  if (nowUnix >= endUnix) return 100;
  return Math.min(100, Math.max(0, Math.round(((nowUnix - startUnix) / (endUnix - startUnix)) * 100)));
}
