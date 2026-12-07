export interface AdenaVmCallMessage {
  type: '/vm.m_call';
  value: {
    caller: string;
    send: string;
    pkg_path: string;
    func: string;
    args: string[];
  };
}

export interface AdenaAccount {
  address: string;
  coins: string;
  chainId: string;
  accountNumber: string;
  sequence: string;
  status: string;
}

export interface AdenaResponse<T = unknown> {
  code: number;
  status: 'success' | 'failure';
  type: string;
  message: string;
  data: T;
}

export interface AdenaProvider {
  AddEstablish: (siteName: string) => Promise<AdenaResponse>;
  GetAccount: () => Promise<AdenaResponse<AdenaAccount>>;
  SwitchNetwork: (chainId: string) => Promise<AdenaResponse>;
  DoContract: (params: {
    messages: AdenaVmCallMessage[];
    gasFee?: number;
    gasWanted?: number;
    memo?: string;
  }) => Promise<AdenaResponse<{ hash?: string; height?: string }>>;
  On?: (event: string, cb: (payload: string) => void) => void;
}

declare global {
  interface Window {
    adena?: AdenaProvider;
  }
}

export function isAdenaInstalled(): boolean {
  return typeof window !== 'undefined' && Boolean(window.adena);
}

export async function connectAdena(): Promise<AdenaAccount> {
  if (!window.adena) {
    throw new Error('Adena Wallet extension is not installed. Install from adena.app or select Preview Mode.');
  }
  const establish = await window.adena.AddEstablish('AstroLock — Gno.land Liquidity Locker');
  // code 0 = success, code 4001 = already connected
  if (establish.status !== 'success' && establish.code !== 4001) {
    throw new Error(establish.message || 'Connection rejected in Adena Wallet');
  }

  const acc = await window.adena.GetAccount();
  if (!acc.data?.address) {
    throw new Error(acc.message || 'Could not retrieve active Adena account');
  }
  return acc.data;
}

export async function switchAdenaNetwork(chainId: string): Promise<boolean> {
  if (!window.adena) return false;
  try {
    const res = await window.adena.SwitchNetwork(chainId);
    return res.status === 'success' || res.code === 0;
  } catch {
    return false;
  }
}

export interface ExecuteAdenaOptions {
  memo?: string;
  gasWanted?: number;
  gasFee?: number;
  expectedChainId?: string;
  expectedCaller?: string;
}

export async function executeAdenaMessages(
  messages: AdenaVmCallMessage[],
  optionsOrMemo: ExecuteAdenaOptions | string = {},
  legacyGasWanted = 15_000_000,
): Promise<{ hash?: string }> {
  if (!window.adena) {
    throw new Error('Adena Wallet is not installed');
  }

  const opts: ExecuteAdenaOptions =
    typeof optionsOrMemo === 'string'
      ? { memo: optionsOrMemo, gasWanted: legacyGasWanted }
      : optionsOrMemo;

  // Always verify live Adena network + active account BEFORE prompting transaction signature
  if (opts.expectedChainId || opts.expectedCaller) {
    const accRes = await window.adena.GetAccount();
    const acc = accRes.data;
    if (!acc?.address) {
      throw new Error(accRes.message || 'Unable to verify active Adena account');
    }
    if (opts.expectedChainId && acc.chainId && acc.chainId !== opts.expectedChainId) {
      throw new Error(
        `Adena is connected to "${acc.chainId}", but AstroLock is set to "${opts.expectedChainId}". Switch Adena network first.`,
      );
    }
    if (opts.expectedCaller && acc.address !== opts.expectedCaller) {
      throw new Error(
        `Active Adena account changed to ${acc.address}. Reconnect wallet before signing.`,
      );
    }
  }

  const res = await window.adena.DoContract({
    messages,
    gasFee: opts.gasFee ?? 100_000,
    gasWanted: opts.gasWanted ?? 15_000_000,
    memo: opts.memo ?? 'AstroLock Transaction',
  });
  if (res.status !== 'success' || (typeof res.code === 'number' && res.code !== 0)) {
    throw new Error(res.message || 'Transaction rejected or failed on-chain');
  }
  return res.data ?? {};
}

export function buildVmCall(
  caller: string,
  pkgPath: string,
  func: string,
  args: string[],
  send = '',
): AdenaVmCallMessage {
  return {
    type: '/vm.m_call',
    value: {
      caller,
      send,
      pkg_path: pkgPath,
      func,
      args,
    },
  };
}

function stripControlChars(s: string): string {
  return s.replace(/[\x00-\x1f\x7f]/g, ' ');
}

function posixSingleQuote(s: string): string {
  return `'${stripControlChars(s).replace(/'/g, `'\\''`)}'`;
}

/**
 * Generates an exact shell-safe `gnokey maketx call` POSIX CLI snippet for any message list.
 * Note: Multi-message snippets run as sequential transactions (not atomic unless bundled).
 */
export function buildGnokeyCli(
  messages: AdenaVmCallMessage[],
  chainId: string,
  remoteUrl: string,
  keyName = 'my_key',
): string {
  const safeChain = posixSingleQuote(chainId);
  const safeRemote = posixSingleQuote(remoteUrl);
  const safeKey = /^[a-zA-Z0-9_-]+$/.test(keyName) ? keyName : posixSingleQuote(keyName);

  return messages
    .map((m) => {
      const argFlags = m.value.args
        .map((a) => `-args ${posixSingleQuote(a)}`)
        .join(' ');
      const sendFlag = m.value.send ? ` -send ${posixSingleQuote(m.value.send)}` : '';
      return `gnokey maketx call -pkgpath ${posixSingleQuote(m.value.pkg_path)} -func ${posixSingleQuote(m.value.func)} ${argFlags}${sendFlag} -gas-fee 1000000ugnot -gas-wanted 30000000 -broadcast -chainid ${safeChain} -remote ${safeRemote} ${safeKey}`;
    })
    .join('\n\n');
}
