// Package gnoswap_bridge connects AstroLock directly to Onyx-1's live GnoSwap realms:
//   - gno.land/r/gnoswap/gnft (GRC-721 Position NFT)
//   - gno.land/r/gnoswap/position (CollectFee & live Position metadata getters)
package gnoswap_bridge

import (
	"chain"
	"math/overflow"
	"strconv"
	"strings"

	types "gno.land/p/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolock_types"
	"gno.land/p/nt/grc721/v0"
	"gno.land/p/nt/ufmt/v0"
	"gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolock"
	"gno.land/r/gnoswap/gnft"
	"gno.land/r/gnoswap/position"
	"gno.land/r/nt/grc20reg/v0"
)

const (
	AdapterID     = "gnoswap"
	LockerPkgPath = "gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolock"
)

type gnoSwapBridge struct{}

var (
	vaultAddr  address
	lockerAddr address
	instance   = &gnoSwapBridge{}
)

func init(cur realm) {
	vaultAddr = cur.Address()
	lockerAddr = chain.PackageAddress(LockerPkgPath)
	astrolock.ProposeAdapter(cross(cur), AdapterID, instance)
}

func GetVaultAddress() string {
	return vaultAddr.String()
}

func (b *gnoSwapBridge) DEXName() string        { return "GnoSwap (Onyx)" }
func (b *gnoSwapBridge) CollectionPath() string { return "gno.land/r/gnoswap/gnft" }
func (b *gnoSwapBridge) VaultAddress() address  { return vaultAddr }

func (b *gnoSwapBridge) OwnerOf(tokenID string) (address, error) {
	return gnft.OwnerOf(grc721.TokenID(tokenID))
}

func (b *gnoSwapBridge) TransferIn(cur realm, from address, tokenID string) error {
	if cur.Previous().Address() != lockerAddr {
		panic("unauthorized: only AstroLock locker realm can call TransferIn")
	}
	posID, err := strconv.ParseUint(tokenID, 10, 64)
	if err != nil {
		return err
	}
	if burned, bErr := position.IsBurned(posID); bErr != nil || burned {
		panic("cannot lock a burned or missing GnoSwap position")
	}
	if liq, lErr := position.GetPositionLiquidity(posID); lErr != nil || liq == "" || liq == "0" {
		panic("cannot lock an empty GnoSwap position (liquidity = 0)")
	}
	return gnft.TransferFrom(cross(cur), from, vaultAddr, grc721.TokenID(tokenID))
}

func (b *gnoSwapBridge) TransferOut(cur realm, to address, tokenID string) error {
	if cur.Previous().Address() != lockerAddr {
		panic("unauthorized: only AstroLock locker realm can call TransferOut")
	}
	if !to.IsValid() || to == vaultAddr {
		panic("invalid destination address")
	}
	owner, err := gnft.OwnerOf(grc721.TokenID(tokenID))
	if err != nil || owner != vaultAddr {
		panic("vault does not hold LP position NFT")
	}
	return gnft.TransferFrom(cross(cur), vaultAddr, to, grc721.TokenID(tokenID))
}

// CollectFees harvests GnoSwap swap fees with strict fail-closed pre/post balance-delta forwarding.
func (b *gnoSwapBridge) CollectFees(cur realm, tokenID string, recipient address) (string, error) {
	if cur.Previous().Address() != lockerAddr {
		panic("unauthorized: only AstroLock locker realm can call CollectFees")
	}
	if !recipient.IsValid() || recipient == vaultAddr || recipient == lockerAddr {
		panic("invalid fee recipient address")
	}
	owner, err := gnft.OwnerOf(grc721.TokenID(tokenID))
	if err != nil || owner != vaultAddr {
		panic("vault does not hold LP position NFT")
	}

	posID, err := strconv.ParseUint(tokenID, 10, 64)
	if err != nil {
		return "", err
	}

	poolKey, err := position.GetPositionPoolKey(posID)
	if err != nil {
		panic("failed to read GnoSwap position poolKey: " + err.Error())
	}
	parts := strings.Split(poolKey, ":")
	if len(parts) != 3 {
		panic("invalid GnoSwap poolKey: " + poolKey)
	}

	tok0 := grc20reg.Get(parts[0])
	tok1 := grc20reg.Get(parts[1])
	if tok0 == nil || tok1 == nil {
		panic("pool token missing from grc20reg: " + poolKey)
	}

	before0 := tok0.BalanceOf(vaultAddr)
	before1 := tok1.BalanceOf(vaultAddr)

	_, net0Str, net1Str, _, gross0Str, gross1Str := position.CollectFee(cross(cur), posID)

	after0 := tok0.BalanceOf(vaultAddr)
	after1 := tok1.BalanceOf(vaultAddr)
	delta0 := overflow.Sub64p(after0, before0)
	delta1 := overflow.Sub64p(after1, before1)

	net0, err0 := strconv.ParseInt(net0Str, 10, 64)
	net1, err1 := strconv.ParseInt(net1Str, 10, 64)
	if err0 != nil || err1 != nil || net0 < 0 || net1 < 0 {
		panic("invalid fee amount returned from GnoSwap")
	}
	if (net0 > 0 && delta0 < net0) || (net1 > 0 && delta1 < net1) {
		panic("vault balance delta mismatch after CollectFee")
	}

	if delta0 > 0 {
		if err := tok0.RealmTeller(0, cur).Transfer(0, cur, recipient, delta0); err != nil {
			panic("failed to forward token0 LP fee: " + err.Error())
		}
	}
	if delta1 > 0 {
		if err := tok1.RealmTeller(0, cur).Transfer(0, cur, recipient, delta1); err != nil {
			panic("failed to forward token1 LP fee: " + err.Error())
		}
	}

	if delta0 == 0 && delta1 == 0 {
		return "0", nil
	}

	sym0 := extractTokenSymbol(parts[0])
	sym1 := extractTokenSymbol(parts[1])
	return ufmt.Sprintf(
		"%d %s (gross %s) + %d %s (gross %s)",
		delta0, sym0, gross0Str, delta1, sym1, gross1Str,
	), nil
}

func (b *gnoSwapBridge) PositionInfo(tokenID string) types.PositionMeta {
	posID, err := strconv.ParseUint(tokenID, 10, 64)
	if err != nil {
		return types.PositionMeta{DEXName: b.DEXName()}
	}
	poolKey, _ := position.GetPositionPoolKey(posID)
	tl, tu, _ := position.GetPositionTicks(posID)
	liq, _ := position.GetPositionLiquidity(posID)
	u0, u1, _ := position.GetUnclaimedFee(posID)
	owed0, owed1, _ := position.GetPositionTokensOwed(posID)
	burned, _ := position.IsBurned(posID)

	sym0, sym1, feeTier, poolName := parseGnoSwapPoolKey(poolKey, tokenID)
	total0 := addDecimalAndInt64(u0, owed0)
	total1 := addDecimalAndInt64(u1, owed1)

	return types.PositionMeta{
		DEXName:    b.DEXName(),
		PoolName:   poolName,
		PoolKey:    poolKey,
		Token0:     sym0,
		Token1:     sym1,
		FeeTier:    feeTier,
		TickLower:  int64(tl),
		TickUpper:  int64(tu),
		Liquidity:  liq,
		Unclaimed0: total0 + " " + sym0,
		Unclaimed1: total1 + " " + sym1,
		Burned:     burned,
	}
}

func parseGnoSwapPoolKey(poolKey, tokenID string) (string, string, string, string) {
	parts := strings.Split(poolKey, ":")
	if len(parts) != 3 {
		return "", "", "", "GnoSwap LP #" + tokenID
	}
	sym0 := extractTokenSymbol(parts[0])
	sym1 := extractTokenSymbol(parts[1])
	feeTier := formatFeeTierPips(parts[2])
	return sym0, sym1, feeTier, sym0 + " / " + sym1 + " (" + feeTier + ")"
}

func extractTokenSymbol(tokenPath string) string {
	lastSlash := strings.LastIndex(tokenPath, "/")
	tail := tokenPath
	if lastSlash >= 0 {
		tail = tokenPath[lastSlash+1:]
	}
	if dot := strings.LastIndex(tail, "."); dot >= 0 && dot+1 < len(tail) {
		return tail[dot+1:]
	}
	return tail
}

func formatFeeTierPips(pips string) string {
	switch pips {
	case "100":
		return "0.01%"
	case "500":
		return "0.05%"
	case "3000":
		return "0.3%"
	case "10000":
		return "1%"
	default:
		return pips + " pips"
	}
}

func addDecimalAndInt64(decStr string, extra int64) string {
	base, err := strconv.ParseInt(decStr, 10, 64)
	if err != nil {
		base = 0
	}
	if extra > 0 {
		base = overflow.Add64p(base, extra)
	}
	return strconv.FormatInt(base, 10)
}

func Render(_ string) string {
	return "# AstroLock ↔ GnoSwap Bridge (Onyx)\n\n" +
		"> **Warning:** Never send LP Position NFTs or GRC-20 tokens directly to the escrow vault address. Always lock via AstroLock `LockLPPosition`.\n\n" +
		"- **Collection:** `gno.land/r/gnoswap/gnft`\n" +
		"- **Vault Address:** `" + vaultAddr.String() + "`\n"
}
