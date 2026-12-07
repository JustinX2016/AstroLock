import type { GnoNetwork } from '../types/astrolock';

export const ONYX_NAMESPACE = 'g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x';

export const GNO_NETWORKS: GnoNetwork[] = [
  {
    id: 'onyx-1',
    name: 'Testnet (onyx-1)',
    chainId: 'onyx-1',
    rpcUrl: 'https://rpc.onyx.testnets.gno.land:443',
    proxyRpcUrl: '/rpc/onyx',
    gnowebUrl: 'https://onyx.testnets.gno.land',
    explorerUrl: 'https://gnoscan.io',
    lockerPkgPath: `gno.land/r/${ONYX_NAMESPACE}/astrolock`,
    mockDexPkgPath: `gno.land/r/${ONYX_NAMESPACE}/astroswap`,
    gnoswapGnftPkgPath: 'gno.land/r/gnoswap/gnft',
    pinnedVaults: {
      gnoswap: 'g13cll657z83684w2458gv7ha0wgkjl82v93qed4',
      astroswap: 'g1nksw459xj98x6w9k78hts6rhhdlk0ru7lx32k8',
    },
    badgeColor: 'amber',
  },
  {
    id: 'dev',
    name: 'Local gnodev',
    chainId: 'dev',
    rpcUrl: 'http://127.0.0.1:26657',
    proxyRpcUrl: '/rpc/local',
    gnowebUrl: 'http://127.0.0.1:8888',
    explorerUrl: 'http://127.0.0.1:8888',
    lockerPkgPath: 'gno.land/r/astrolock/locker',
    mockDexPkgPath: 'gno.land/r/astrolock/mockdex',
    gnoswapGnftPkgPath: 'gno.land/r/astrolock/mockdex',
    badgeColor: 'emerald',
  },
  {
    id: 'gnoland-1',
    name: 'Mainnet (gnoland-1)',
    chainId: 'gnoland-1',
    rpcUrl: 'https://rpc.gno.land:443',
    gnowebUrl: 'https://gno.land',
    explorerUrl: 'https://gnoscan.io',
    lockerPkgPath: 'gno.land/r/astrolock/locker',
    mockDexPkgPath: '',
    gnoswapGnftPkgPath: 'gno.land/r/gnoswap/gnft',
    badgeColor: 'violet',
  },
];

// Default to Onyx Testnet (onyx-1)
export const DEFAULT_NETWORK = GNO_NETWORKS[0];
