// Package mockdex provides a GnoSwap-compatible Concentrated Liquidity Position NFT (GRC-721)
// plus sample fungible LP & Project GRC-20 tokens for local gnodev testing and E2E demos.
//
// It implements the exact same types.PositionAdapter interface as the production GnoSwap
// adapter (deploy/gnoswap-adapter), allowing full local testing of:
//   - Minting GnoSwap-style concentrated liquidity LP positions
//   - Approving and locking LP positions inside AstroLock
//   - Accruing and harvesting LP swap fees while principal liquidity stays locked
//   - Minting and locking GRC-20 LP tokens (ALP) and project tokens (ASTRO)
package mockdex

import (
	"chain"
	"math/overflow"
	"strconv"
	"strings"

	"gno.land/p/astrolock/types"
	"gno.land/p/demo/tokens/grc20"
	"gno.land/p/demo/tokens/grc721"
	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/ufmt/v0"
	"gno.land/r/astrolock/locker"
	"gno.land/r/demo/defi/grc20reg"
)

const (
	AdapterID     = "gnoswap"
	LockerPkgPath = "gno.land/r/astrolock/locker"
)

type positionRecord struct {
	ID         string
	PoolName   string
	PoolKey    string
	Token0     string
	Token1     string
	FeeTier    string
	TickLower  int64
	TickUpper  int64
	Liquidity  string
	Unclaimed0 int64
	Unclaimed1 int64
}

type localGnoSwapAdapter struct{}

var (
	gnft       *grc721.BasicNFT
	positions  avl.Tree // tokenID -> *positionRecord
	nextPosID  uint64
	vaultAddr  address
	lockerAddr address
	pkgPath    string

	// Sample GRC-20 LP Token ("GNS-GNOT LP", ALP) & Project Token ("AstroToken", ASTRO)
	LPToken       *grc20.Token
	lpLedger      *grc20.PrivateLedger
	lpTeller      grc20.Teller
	AstroToken    *grc20.Token
	astroLedger   *grc20.PrivateLedger
	astroTeller   grc20.Teller
	adapterSingle = &localGnoSwapAdapter{}
)

func init(cur realm) {
	pkgPath = cur.PkgPath()
	vaultAddr = cur.Address()
	lockerAddr = chain.PackageAddress(LockerPkgPath)

	gnft = grc721.NewBasicNFT(0, cur, "GnoSwap LP Position", "GS-LP")

	// Deploy & register sample GRC-20 LP token and project token in grc20reg
	LPToken, lpLedger = grc20.NewToken(0, cur, "GNS-GNOT LP Token", "GNS-LP", 6)
	lpTeller = LPToken.CallerTeller()
	grc20reg.Register(cross(cur), LPToken, "gns_lp")

	AstroToken, astroLedger = grc20.NewToken(0, cur, "AstroLock Token", "ASTRO", 6)
	astroTeller = AstroToken.CallerTeller()
	grc20reg.Register(cross(cur), AstroToken, "astro")

	// Propose adapter to AstroLock (admin activates via locker.ApproveAdapter(cross, "gnoswap"))
	locker.ProposeAdapter(cross(cur), AdapterID, adapterSingle)
}

// GetAdapter returns the PositionAdapter instance for tests and direct registration.
func GetAdapter() types.PositionAdapter {
	return adapterSingle
}

// GetVaultAddress returns this adapter's escrow vault address (approve this before LockLPPosition).
func GetVaultAddress() string {
	return vaultAddr.String()
}

// -----------------------------------------------------------------------------
// PositionAdapter Implementation (Exact GnoSwap Semantics)
// -----------------------------------------------------------------------------

func (a *localGnoSwapAdapter) DEXName() string {
	return "GnoSwap (Local DevNet)"
}

func (a *localGnoSwapAdapter) CollectionPath() string {
	return pkgPath
}

func (a *localGnoSwapAdapter) VaultAddress() address {
	return vaultAddr
}

func (a *localGnoSwapAdapter) OwnerOf(tokenID string) (address, error) {
	return gnft.OwnerOf(grc721.TokenID(tokenID))
}

func (a *localGnoSwapAdapter) TransferIn(cur realm, from address, tokenID string) error {
	if cur.Previous().Address() != lockerAddr {
		panic("unauthorized: only AstroLock locker realm can call TransferIn")
	}
	return gnft.TransferFrom(vaultAddr, from, vaultAddr, grc721.TokenID(tokenID))
}

func (a *localGnoSwapAdapter) TransferOut(cur realm, to address, tokenID string) error {
	if cur.Previous().Address() != lockerAddr {
		panic("unauthorized: only AstroLock locker realm can call TransferOut")
	}
	if !to.IsValid() || to == vaultAddr {
		panic("invalid recipient address")
	}
	owner, err := gnft.OwnerOf(grc721.TokenID(tokenID))
	if err != nil || owner != vaultAddr {
		panic("vault does not hold LP position NFT")
	}
	return gnft.TransferFrom(vaultAddr, vaultAddr, to, grc721.TokenID(tokenID))
}

func (a *localGnoSwapAdapter) CollectFees(cur realm, tokenID string, recipient address) (string, error) {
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
	val, ok := positions.Get(tokenID)
	if !ok {
		panic("position not found: " + tokenID)
	}
	pos := val.(*positionRecord)
	fee0 := pos.Unclaimed0
	fee1 := pos.Unclaimed1
	pos.Unclaimed0 = 0
	pos.Unclaimed1 = 0

	// Mint ASTRO reward equivalent of fee1 to recipient so on-chain balance actually increases!
	if fee1 > 0 {
		if err := astroLedger.Mint(recipient, fee1); err != nil {
			return "", err
		}
	}

	if fee0 == 0 && fee1 == 0 {
		return "0", nil
	}
	summary := ufmt.Sprintf("%d %s + %d %s", fee0, pos.Token0, fee1, pos.Token1)
	chain.Emit(
		"MockDEXCollectFee",
		"tokenId", tokenID,
		"recipient", recipient.String(),
		"fee0", strconv.FormatInt(fee0, 10),
		"fee1", strconv.FormatInt(fee1, 10),
	)
	return summary, nil
}

func (a *localGnoSwapAdapter) PositionInfo(tokenID string) types.PositionMeta {
	val, ok := positions.Get(tokenID)
	if !ok {
		return types.PositionMeta{DEXName: a.DEXName()}
	}
	pos := val.(*positionRecord)
	return types.PositionMeta{
		DEXName:    a.DEXName(),
		PoolName:   pos.PoolName,
		PoolKey:    pos.PoolKey,
		Token0:     pos.Token0,
		Token1:     pos.Token1,
		FeeTier:    pos.FeeTier,
		TickLower:  pos.TickLower,
		TickUpper:  pos.TickUpper,
		Liquidity:  pos.Liquidity,
		Unclaimed0: ufmt.Sprintf("%d %s", pos.Unclaimed0, pos.Token0),
		Unclaimed1: ufmt.Sprintf("%d %s", pos.Unclaimed1, pos.Token1),
	}
}

// -----------------------------------------------------------------------------
// GnoSwap-Compatible GNFT & Position Public Surface
// -----------------------------------------------------------------------------

// MintPosition mints a new concentrated-liquidity LP Position NFT to the caller.
func MintPosition(
	cur realm,
	token0 string,
	token1 string,
	feeTier string,
	tickLower int64,
	tickUpper int64,
	liquidity string,
) string {
	caller := cur.Previous().Address()
	if token0 == "" {
		token0 = "GNOT"
	}
	if token1 == "" {
		token1 = "GNS"
	}
	if feeTier == "" {
		feeTier = "0.3%"
	}
	if liquidity == "" {
		liquidity = "15000000000"
	}
	if tickLower >= tickUpper {
		panic("tickLower must be < tickUpper")
	}

	nextPosID++
	tid := strconv.FormatUint(nextPosID, 10)
	if err := gnft.Mint(caller, grc721.TokenID(tid)); err != nil {
		panic(err.Error())
	}

	poolName := token0 + " / " + token1 + " (" + feeTier + ")"
	poolKey := "gno.land/r/gnoswap/pool:" + strings.ToLower(token0) + ":" + strings.ToLower(token1) + ":" + feeTier
	positions.Set(tid, &positionRecord{
		ID:         tid,
		PoolName:   poolName,
		PoolKey:    poolKey,
		Token0:     token0,
		Token1:     token1,
		FeeTier:    feeTier,
		TickLower:  tickLower,
		TickUpper:  tickUpper,
		Liquidity:  liquidity,
		Unclaimed0: 125_000, // initial simulated accrued swap fees for immediate testing
		Unclaimed1: 450_000,
	})

	return tid
}

// AccrueSwapFees adds simulated trading swap fees to an existing position (capped for dev sanity).
func AccrueSwapFees(_ realm, tokenID string, fee0 int64, fee1 int64) {
	val, ok := positions.Get(tokenID)
	if !ok {
		panic("position not found: " + tokenID)
	}
	if fee0 < 0 || fee1 < 0 || fee0 > 1_000_000_000_000 || fee1 > 1_000_000_000_000 {
		panic("fees out of allowed bounds")
	}
	pos := val.(*positionRecord)
	pos.Unclaimed0 = overflow.Add64p(pos.Unclaimed0, fee0)
	pos.Unclaimed1 = overflow.Add64p(pos.Unclaimed1, fee1)
}

// Approve approves `to` to transfer `tokenID` (mirrors r/gnoswap/gnft.Approve).
func Approve(cur realm, to address, tokenID string) {
	caller := cur.Previous().Address()
	if err := gnft.Approve(caller, to, grc721.TokenID(tokenID)); err != nil {
		panic(err.Error())
	}
}

// SetApprovalForAll approves/revokes an operator for all caller's LP position NFTs.
func SetApprovalForAll(cur realm, operator address, approved bool) {
	caller := cur.Previous().Address()
	if err := gnft.SetApprovalForAll(caller, operator, approved); err != nil {
		panic(err.Error())
	}
}

// TransferFrom transfers a position NFT (mirrors r/gnoswap/gnft.TransferFrom).
func TransferFrom(cur realm, from, to address, tokenID string) {
	caller := cur.Previous().Address()
	if err := gnft.TransferFrom(caller, from, to, grc721.TokenID(tokenID)); err != nil {
		panic(err.Error())
	}
}

// OwnerOf returns the current owner address of a position NFT.
func OwnerOf(tokenID string) string {
	owner, err := gnft.OwnerOf(grc721.TokenID(tokenID))
	if err != nil {
		return ""
	}
	return owner.String()
}

// -----------------------------------------------------------------------------
// Sample GRC-20 LP Token & Project Token Helpers (Faucet + Approve)
// -----------------------------------------------------------------------------

// FaucetTokens mints 10,000 GNS-LP and 100,000 ASTRO tokens to caller for local testing.
func FaucetTokens(cur realm) {
	caller := cur.Previous().Address()
	if err := lpLedger.Mint(caller, 10_000_000_000); err != nil {
		panic(err.Error())
	}
	if err := astroLedger.Mint(caller, 100_000_000_000); err != nil {
		panic(err.Error())
	}
}

func ApproveLPToken(cur realm, spender address, amount int64) {
	if err := lpTeller.Approve(0, cur, spender, amount); err != nil {
		panic(err.Error())
	}
}

func ApproveAstroToken(cur realm, spender address, amount int64) {
	if err := astroTeller.Approve(0, cur, spender, amount); err != nil {
		panic(err.Error())
	}
}

func BalanceOfLP(owner address) int64 {
	return LPToken.BalanceOf(owner)
}

func BalanceOfAstro(owner address) int64 {
	return AstroToken.BalanceOf(owner)
}

// -----------------------------------------------------------------------------
// Frontend Discovery Queries
// -----------------------------------------------------------------------------

// GetUserPositionsJSON returns all LP Position NFTs currently owned by `ownerAddr`.
func GetUserPositionsJSON(ownerAddr string) string {
	target := address(ownerAddr)
	var b strings.Builder
	b.WriteString("[")
	first := true
	positions.Iterate("", "", func(key string, val any) bool {
		owner, err := gnft.OwnerOf(grc721.TokenID(key))
		if err != nil || owner != target {
			return false
		}
		pos := val.(*positionRecord)
		if !first {
			b.WriteString(",")
		}
		first = false
		b.WriteString(ufmt.Sprintf(
			`{"tokenId":"%s","poolName":"%s","poolKey":"%s","token0":"%s","token1":"%s","feeTier":"%s","tickLower":%d,"tickUpper":%d,"liquidity":"%s","unclaimed0":"%d %s","unclaimed1":"%d %s"}`,
			types.EscapeJSON(pos.ID),
			types.EscapeJSON(pos.PoolName),
			types.EscapeJSON(pos.PoolKey),
			types.EscapeJSON(pos.Token0),
			types.EscapeJSON(pos.Token1),
			types.EscapeJSON(pos.FeeTier),
			pos.TickLower,
			pos.TickUpper,
			types.EscapeJSON(pos.Liquidity),
			pos.Unclaimed0, types.EscapeJSON(pos.Token0),
			pos.Unclaimed1, types.EscapeJSON(pos.Token1),
		))
		return false
	})
	b.WriteString("]")
	return b.String()
}

// GetUserTokenBalancesJSON returns caller's GNS-LP and ASTRO GRC-20 balances & allowances for AstroLock.
func GetUserTokenBalancesJSON(ownerAddr string) string {
	owner := address(ownerAddr)
	return ufmt.Sprintf(
		`[{"key":"%s.gns_lp","name":"%s","symbol":"%s","decimals":%d,"balance":"%d","allowance":"%d","approveFunc":"ApproveLPToken"},{"key":"%s.astro","name":"%s","symbol":"%s","decimals":%d,"balance":"%d","allowance":"%d","approveFunc":"ApproveAstroToken"}]`,
		pkgPath, types.EscapeJSON(LPToken.GetName()), types.EscapeJSON(LPToken.GetSymbol()), LPToken.GetDecimals(),
		LPToken.BalanceOf(owner), LPToken.Allowance(owner, lockerAddr),
		pkgPath, types.EscapeJSON(AstroToken.GetName()), types.EscapeJSON(AstroToken.GetSymbol()), AstroToken.GetDecimals(),
		AstroToken.BalanceOf(owner), AstroToken.Allowance(owner, lockerAddr),
	)
}

func Render(path string) string {
	var b strings.Builder
	b.WriteString("# MockDEX — Local GnoSwap LP Position & Token Sandbox\n\n")
	b.WriteString(ufmt.Sprintf("- **Vault Address (Approve Target):** `%s`\n", vaultAddr.String()))
	b.WriteString(ufmt.Sprintf("- **Total LP Positions Minted:** `%d`\n", nextPosID))
	b.WriteString(ufmt.Sprintf("- **GRC-20 LP Key:** `%s.gns_lp` (`%s`)\n", pkgPath, LPToken.GetSymbol()))
	b.WriteString(ufmt.Sprintf("- **GRC-20 Project Token Key:** `%s.astro` (`%s`)\n", pkgPath, AstroToken.GetSymbol()))
	return b.String()
}
