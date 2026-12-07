package mockdex

import (
	"strings"
	"testing"
	"time"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
	"gno.land/r/astrolock/locker"
)

func advanceChainTime(seconds int64) {
	ctx := testing.GetContext()
	ctx.Time = ctx.Time.Add(time.Duration(seconds) * time.Second)
	ctx.Height += seconds / 5
	testing.SetContext(ctx)
}

func TestGnoSwapLPPositionLock_CollectFees_And_Withdraw(cur realm, t *testing.T) {
	// Deployer / locker admin approves the proposed "gnoswap" adapter registered in mockdex.init
	adminAddr := address(locker.GetAdminAddress())
	alice := testutils.TestAddress("alice_lp")
	treasury := testutils.TestAddress("dao_treasury")

	testing.SetRealm(testing.NewUserRealm(adminAddr))
	locker.ApproveAdapter(cross(cur), AdapterID, vaultAddr, pkgPath)

	adaptersJSON := locker.GetAdaptersJSON()
	uassert.True(t, strings.Contains(adaptersJSON, `"id":"gnoswap"`))
	uassert.True(t, strings.Contains(adaptersJSON, vaultAddr.String()))

	// Alice mints a GnoSwap concentrated liquidity LP Position NFT (GNOT / GNS 0.3%)
	testing.SetRealm(testing.NewUserRealm(alice))
	tokenID := MintPosition(cross(cur), "GNOT", "GNS", "0.3%", -887220, 887220, "42000000000")
	uassert.Equal(t, "1", tokenID)
	uassert.Equal(t, alice.String(), OwnerOf(tokenID))

	// Alice approves the adapter vault to take custody
	Approve(cross(cur), vaultAddr, tokenID)

	// Alice locks the LP Position NFT in AstroLock for 180 days, routing swap fees to treasury
	now := time.Now().Unix()
	unlockAt := now + 180*86400
	lockID := locker.LockLPPosition(
		cross(cur),
		AdapterID,
		tokenID,
		unlockAt,
		false,
		0,
		treasury,
		"GNOT / GNS Genesis Pool",
		"100% initial liquidity locked for 6 months",
	)
	uassert.Equal(t, uint64(1), lockID)

	// Verify NFT custody is now strictly inside the adapter vault!
	uassert.Equal(t, vaultAddr.String(), OwnerOf(tokenID))

	// Direct unauthorized calls to adapter TransferOut MUST panic!
	uassert.AbortsWithMessage(t, cur, "unauthorized: only AstroLock locker realm can call TransferOut", func() {
		adapterSingle.TransferOut(cross(cur), alice, tokenID)
	})

	// Simulate swap trading fees accruing while liquidity is locked
	AccrueSwapFees(cross(cur), tokenID, 375_000, 1_550_000)

	// Treasury (feeRecipient) collects LP trading fees WITHOUT unlocking liquidity!
	testing.SetRealm(testing.NewUserRealm(treasury))
	summary := locker.CollectLPFees(cross(cur), lockID)
	uassert.True(t, strings.Contains(summary, "500000 GNOT"))
	uassert.True(t, strings.Contains(summary, "2000000 GNS"))
	// Verify ASTRO fee balance actually minted to treasury
	uassert.Equal(t, int64(2_000_000), BalanceOfAstro(treasury))
	// Principal LP NFT MUST still remain locked in vault!
	uassert.Equal(t, vaultAddr.String(), OwnerOf(tokenID))

	// Early withdraw by Alice MUST abort!
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "timelock has not expired or no vested balance claimable yet", func() {
		locker.Withdraw(cross(cur), lockID)
	})

	// Advance chain time past 180 days -> Alice withdraws LP Position NFT cleanly!
	advanceChainTime(180*86400 + 60)
	testing.SetRealm(testing.NewUserRealm(alice))
	out := locker.Withdraw(cross(cur), lockID)
	uassert.Equal(t, int64(1), out)
	uassert.Equal(t, alice.String(), OwnerOf(tokenID))

	// Verify JSON query includes full LP position details
	lockJSON := locker.GetLockJSON(lockID)
	uassert.True(t, strings.Contains(lockJSON, `"GNOT / GNS (0.3%)"`))
	uassert.True(t, strings.Contains(lockJSON, `"feeClaimCount":1`))
	uassert.True(t, strings.Contains(lockJSON, `"withdrawn":true`))
}

func TestGRC20LPTokenLockViaRegistry(cur realm, t *testing.T) {
	bob := testutils.TestAddress("bob_grc20")
	testing.SetRealm(testing.NewUserRealm(bob))

	// Bob uses faucet to receive GNS-LP and ASTRO GRC-20 tokens
	FaucetTokens(cross(cur))
	uassert.Equal(t, int64(10_000_000_000), BalanceOfLP(bob))

	// Bob approves AstroLock's realm address and locks 5,000 GNS-LP via grc20reg lookup!
	lockerAddress := address(locker.GetRealmAddress())
	ApproveLPToken(cross(cur), lockerAddress, 5_000_000_000)

	lockID := locker.LockGRC20(
		cross(cur),
		pkgPath+".gns_lp",
		5_000_000_000,
		time.Now().Unix()+86400*90,
		false,
		0,
		false,
		0,
		bob,
		"GNS-LP 90d Lock",
		"Locked via grc20reg",
	)
	uassert.True(t, lockID > 0)
	uassert.Equal(t, int64(5_000_000_000), BalanceOfLP(bob))
	uassert.Equal(t, int64(5_000_000_000), BalanceOfLP(lockerAddress))
}
