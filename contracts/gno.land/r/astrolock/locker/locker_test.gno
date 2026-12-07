package locker

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolock/types"
	"gno.land/p/demo/tokens/grc20"
	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/ownable/v0"
	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

func resetLockerState(deployer address) {
	admin = ownable.NewWithAddress(deployer)
	pendingAdmin = ""
	feeCollector = deployer
	lockFeeUgnot = 0
	realmPkgPath = "gno.land/r/astrolock/locker"
	realmAddr = chain.PackageAddress(realmPkgPath)

	nextLockID = 0
	locks = avl.Tree{}
	ownerLocks = avl.Tree{}
	assetLocks = avl.Tree{}
	adapters = avl.Tree{}
	pendingAdapters = avl.Tree{}
	activeLPPositions = avl.Tree{}
	reentrancyLocked = false

	totalLocksCreated = 0
	totalActiveLocks = 0
	activeLPLocks = 0
	activeGRC20Locks = 0
	activeCoinLocks = 0
	activeInfiniteLocks = 0
	totalLPLocks = 0
	totalGRC20Locks = 0
	totalCoinLocks = 0
	totalFeesClaimedCount = 0
	totalProtocolFeesUgnot = 0
}

func advanceTime(seconds int64) {
	ctx := testing.GetContext()
	ctx.Time = ctx.Time.Add(time.Duration(seconds) * time.Second)
	ctx.Height += seconds / 5
	testing.SetContext(ctx)
}

// -----------------------------------------------------------------------------
// Mock Adapters for Security Tests
// -----------------------------------------------------------------------------

type stubAdapter struct {
	id         string
	dex        string
	collection string
	vault      address
	owners     map[string]address
	burned     map[string]bool
	liq        map[string]string
	panicInfo  bool
	haltFees   bool
	feeCalls   int
	lastRecip  address
}

func newStubAdapter(id, dex, collection string, vault address) *stubAdapter {
	return &stubAdapter{
		id:         id,
		dex:        dex,
		collection: collection,
		vault:      vault,
		owners:     make(map[string]address),
		burned:     make(map[string]bool),
		liq:        make(map[string]string),
	}
}

func (s *stubAdapter) DEXName() string        { return s.dex }
func (s *stubAdapter) CollectionPath() string { return s.collection }
func (s *stubAdapter) VaultAddress() address  { return s.vault }
func (s *stubAdapter) OwnerOf(tokenID string) (address, error) {
	o, ok := s.owners[tokenID]
	if !ok {
		return "", types.ErrInvalidTitle
	}
	return o, nil
}
func (s *stubAdapter) TransferIn(_ realm, from address, tokenID string) error {
	if s.owners[tokenID] != from {
		return types.ErrInvalidTitle
	}
	s.owners[tokenID] = s.vault
	return nil
}
func (s *stubAdapter) TransferOut(_ realm, to address, tokenID string) error {
	if s.owners[tokenID] != s.vault {
		return types.ErrInvalidTitle
	}
	s.owners[tokenID] = to
	return nil
}
func (s *stubAdapter) CollectFees(_ realm, tokenID string, recipient address) (string, error) {
	if s.haltFees {
		panic("DEX Withdraw halted")
	}
	s.feeCalls++
	s.lastRecip = recipient
	return "100 wugnot + 200 ASTRO", nil
}
func (s *stubAdapter) PositionInfo(tokenID string) types.PositionMeta {
	if s.panicInfo {
		panic("external getter failure")
	}
	l := s.liq[tokenID]
	if l == "" {
		l = "5000000"
	}
	return types.PositionMeta{
		DEXName:    s.dex,
		PoolName:   "ASTRO / wugnot (0.3%)",
		PoolKey:    "astro:wugnot:3000",
		Token0:     "ASTRO",
		Token1:     "wugnot",
		FeeTier:    "0.3%",
		TickLower:  -887220,
		TickUpper:  887220,
		Liquidity:  l,
		Unclaimed0: "100 ASTRO",
		Unclaimed1: "200 wugnot",
		Burned:     s.burned[tokenID],
	}
}

// -----------------------------------------------------------------------------
// Core Lifecycle Tests
// -----------------------------------------------------------------------------

func TestGRC20TimedLock_Extend_TopUp_Split_Transfer_Withdraw(cur realm, t *testing.T) {
	deployer := testutils.TestAddress("deployer")
	alice := testutils.TestAddress("alice")
	bob := testutils.TestAddress("bob")
	resetLockerState(deployer)

	tok, ledger := grc20.NewToken(0, cur, "GNS-GNOT LP", "GNS-LP", 6)
	uassert.NoError(t, ledger.Mint(alice, 1_000_000))
	uassert.NoError(t, ledger.Approve(alice, realmAddr, 800_000))

	testing.SetRealm(testing.NewUserRealm(alice))
	now := time.Now().Unix()
	unlock1 := now + 86400*30

	lockID := lockGRC20Token(
		cross(cur),
		"gno.land/r/demo/gns_lp",
		tok,
		500_000,
		unlock1,
		false,
		0,
		false,
		0,
		alice,
		"GNS-GNOT Initial Liquidity",
		"Locked for 30 days",
	)
	uassert.Equal(t, uint64(1), lockID)
	uassert.Equal(t, int64(500_000), tok.BalanceOf(realmAddr))
	uassert.Equal(t, int64(500_000), tok.BalanceOf(alice))

	// Early withdraw MUST abort
	uassert.AbortsWithMessage(t, cur, "timelock has not expired or no vested balance claimable yet", func() {
		Withdraw(cross(cur), lockID)
	})
	exitNonReentrant()

	// Admin MUST NOT be able to withdraw or extend alice's lock
	testing.SetRealm(testing.NewUserRealm(deployer))
	uassert.AbortsWithMessage(t, cur, "unauthorized: only lock owner can withdraw", func() {
		Withdraw(cross(cur), lockID)
	})
	exitNonReentrant()
	uassert.AbortsWithMessage(t, cur, "unauthorized: only lock owner can extend", func() {
		ExtendLock(cross(cur), lockID, unlock1+86400)
	})

	// Alice cannot shorten lock
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "new unlock time must be strictly greater than current unlock time", func() {
		ExtendLock(cross(cur), lockID, unlock1-100)
	})

	// Alice extends lock to 60 days
	unlock2 := now + 86400*60
	ExtendLock(cross(cur), lockID, unlock2)
	l := mustGetLock(lockID)
	uassert.Equal(t, unlock2, l.UnlockAt)

	// Alice tops up lock with +200,000 more LP tokens
	newTotal := AddGRC20Amount(cross(cur), lockID, 200_000)
	uassert.Equal(t, int64(700_000), newTotal)
	uassert.Equal(t, int64(700_000), tok.BalanceOf(realmAddr))

	// Alice splits 250,000 into a child lock for Bob with a later unlock time (90 days)
	unlockBob := now + 86400*90
	childID := SplitGRC20Lock(cross(cur), lockID, 250_000, bob, unlockBob)
	uassert.Equal(t, uint64(2), childID)
	uassert.Equal(t, int64(450_000), mustGetLock(lockID).Amount)
	uassert.Equal(t, int64(250_000), mustGetLock(childID).Amount)
	uassert.Equal(t, bob, mustGetLock(childID).Owner)

	// Chained split must not exceed MaxTitleLen
	testing.SetRealm(testing.NewUserRealm(bob))
	grandChildID := SplitGRC20Lock(cross(cur), childID, 50_000, bob, unlockBob)
	uassert.True(t, len(mustGetLock(grandChildID).Title) <= types.MaxTitleLen)
	uassert.True(t, strings.HasSuffix(mustGetLock(grandChildID).Title, " (Split)"))
	uassert.False(t, strings.HasSuffix(mustGetLock(grandChildID).Title, "(Split) (Split)"))

	// Splitting with an earlier unlock time MUST abort
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "child lock unlock time cannot be earlier than parent lock", func() {
		SplitGRC20Lock(cross(cur), lockID, 50_000, bob, unlock2-1)
	})

	// Alice transfers parent lock ownership to Bob
	TransferLockOwnership(cross(cur), lockID, bob)
	uassert.Equal(t, bob, mustGetLock(lockID).Owner)
	uassert.Equal(t, bob, mustGetLock(lockID).FeeRecipient)
	uassert.AbortsWithMessage(t, cur, "unauthorized: only lock owner can extend", func() {
		ExtendLock(cross(cur), lockID, unlock2+1000)
	})

	// Advance time past unlock2 (60 days + 10s): Bob can withdraw lock #1, NOT lock #2
	advanceTime(86400*60 + 10)
	testing.SetRealm(testing.NewUserRealm(bob))

	withdrawn := Withdraw(cross(cur), lockID)
	uassert.Equal(t, int64(450_000), withdrawn)
	uassert.Equal(t, int64(450_000), tok.BalanceOf(bob))
	uassert.True(t, mustGetLock(lockID).Withdrawn)

	// Child lock #2 still locked until day 90
	uassert.AbortsWithMessage(t, cur, "timelock has not expired or no vested balance claimable yet", func() {
		Withdraw(cross(cur), childID)
	})
	exitNonReentrant()

	// Advance another 31 days -> withdraw child locks #2 and #3
	advanceTime(86400 * 31)
	withdrawnChild := Withdraw(cross(cur), childID)
	uassert.Equal(t, int64(200_000), withdrawnChild)
	withdrawnGrand := Withdraw(cross(cur), grandChildID)
	uassert.Equal(t, int64(50_000), withdrawnGrand)
	uassert.Equal(t, int64(700_000), tok.BalanceOf(bob))
	uassert.Equal(t, int64(0), tok.BalanceOf(realmAddr))
}

func TestGRC20LinearVestingWithCliff(cur realm, t *testing.T) {
	deployer := testutils.TestAddress("deployer")
	team := testutils.TestAddress("team")
	resetLockerState(deployer)

	tok, ledger := grc20.NewToken(0, cur, "AstroToken", "ASTRO", 6)
	uassert.NoError(t, ledger.Mint(team, 1_000_000))
	uassert.NoError(t, ledger.Approve(team, realmAddr, 1_000_000))

	testing.SetRealm(testing.NewUserRealm(team))
	start := time.Now().Unix()
	cliff := start + 1000
	end := start + 4000

	lockID := lockGRC20Token(
		cross(cur),
		"gno.land/r/astrolock/mockdex.astro",
		tok,
		1_000_000,
		end,
		true,
		cliff,
		false,
		0,
		team,
		"Team Vesting",
		"25% cliff then linear",
	)

	// AddGRC20Amount MUST abort on linear vesting locks (prevents retroactive instant vest bypass)
	uassert.AbortsWithMessage(t, cur, "cannot add amount to a linear vesting lock", func() {
		AddGRC20Amount(cross(cur), lockID, 100)
	})
	exitNonReentrant()

	advanceTime(500)
	testing.SetRealm(testing.NewUserRealm(team))
	uassert.AbortsWithMessage(t, cur, "timelock has not expired or no vested balance claimable yet", func() {
		Withdraw(cross(cur), lockID)
	})
	exitNonReentrant()

	advanceTime(500)
	testing.SetRealm(testing.NewUserRealm(team))
	c1 := Withdraw(cross(cur), lockID)
	uassert.Equal(t, int64(250_000), c1)
	uassert.False(t, mustGetLock(lockID).Withdrawn)

	advanceTime(1000)
	testing.SetRealm(testing.NewUserRealm(team))
	c2 := Withdraw(cross(cur), lockID)
	uassert.Equal(t, int64(250_000), c2)

	advanceTime(3000)
	testing.SetRealm(testing.NewUserRealm(team))
	c3 := Withdraw(cross(cur), lockID)
	uassert.Equal(t, int64(500_000), c3)
	uassert.True(t, mustGetLock(lockID).Withdrawn)
	uassert.Equal(t, int64(1_000_000), tok.BalanceOf(team))
}

func TestInfiniteLockAndCooldownLifecycle(cur realm, t *testing.T) {
	deployer := testutils.TestAddress("deployer")
	alice := testutils.TestAddress("alice")
	resetLockerState(deployer)

	tok, ledger := grc20.NewToken(0, cur, "PermLP", "PLP", 6)
	uassert.NoError(t, ledger.Mint(alice, 500_000))
	uassert.NoError(t, ledger.Approve(alice, realmAddr, 500_000))

	testing.SetRealm(testing.NewUserRealm(alice))
	cooldown := int64(7 * 86400)

	lockID := lockGRC20Token(
		cross(cur),
		"gno.land/r/demo/permlp",
		tok,
		500_000,
		0,
		false,
		0,
		true,
		cooldown,
		alice,
		"Infinite LP Vault",
		"7-day cooldown notice",
	)

	l := mustGetLock(lockID)
	uassert.Equal(t, string(types.StatusInfinite), string(l.StatusAt(time.Now().Unix())))

	uassert.AbortsWithMessage(t, cur, "infinite lock: trigger cooldown first", func() {
		Withdraw(cross(cur), lockID)
	})
	exitNonReentrant()

	unlockAt := TriggerInfiniteUnlock(cross(cur), lockID)
	uassert.Equal(t, string(types.StatusCooldown), string(l.StatusAt(time.Now().Unix())))
	uassert.True(t, unlockAt > time.Now().Unix())

	advanceTime(3 * 86400)
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "infinite lock cooldown has not elapsed yet", func() {
		Withdraw(cross(cur), lockID)
	})
	exitNonReentrant()

	CancelInfiniteUnlock(cross(cur), lockID)
	uassert.Equal(t, string(types.StatusInfinite), string(l.StatusAt(time.Now().Unix())))
	uassert.Equal(t, int64(0), l.UnlockAt)

	TriggerInfiniteUnlock(cross(cur), lockID)
	advanceTime(7*86400 + 10)
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.Equal(t, string(types.StatusUnlockable), string(l.StatusAt(time.Now().Unix())))

	got := Withdraw(cross(cur), lockID)
	uassert.Equal(t, int64(500_000), got)
	uassert.True(t, l.Withdrawn)
}

func TestNativeCoinLockAndProtocolFee(cur realm, t *testing.T) {
	deployer := testutils.TestAddress("deployer")
	alice := testutils.TestAddress("alice")
	treasury := testutils.TestAddress("treasury")
	resetLockerState(deployer)

	// Setting feeCollector = realmAddr must abort
	testing.SetRealm(testing.NewUserRealm(deployer))
	uassert.AbortsWithMessage(t, cur, "invalid fee collector address", func() {
		SetProtocolFee(cross(cur), 1_000_000, realmAddr)
	})

	SetProtocolFee(cross(cur), 1_000_000, treasury)

	testing.IssueCoins(realmAddr, chain.Coins{{Denom: "ugnot", Amount: 50_000_000}})

	// Non-payable call with OriginSend must abort
	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetOriginSend(chain.Coins{{Denom: "ugnot", Amount: 500_000}})
	uassert.AbortsWithMessage(t, cur, "native coins not accepted by this function", func() {
		Withdraw(cross(cur), 1)
	})
	exitNonReentrant()

	testing.SetOriginSend(chain.Coins{{Denom: "ugnot", Amount: 11_000_000}})
	unlockAt := time.Now().Unix() + 3600

	lockID := LockCoin(cross(cur), unlockAt, false, 0, false, 0, alice, "Treasury GNOT Reserve", "10 GNOT locked")
	l := mustGetLock(lockID)
	uassert.Equal(t, int64(10_000_000), l.Amount)
	uassert.Equal(t, int64(1_000_000), totalProtocolFeesUgnot)

	testing.SetOriginSend(nil)
	advanceTime(3700)
	testing.SetRealm(testing.NewUserRealm(alice))
	out := Withdraw(cross(cur), lockID)
	uassert.Equal(t, int64(10_000_000), out)
	uassert.True(t, l.Withdrawn)
}

func TestQueriesAndRender(cur realm, t *testing.T) {
	deployer := testutils.TestAddress("deployer")
	alice := testutils.TestAddress("alice")
	resetLockerState(deployer)

	tok, ledger := grc20.NewToken(0, cur, "TestLP", "TLP", 6)
	uassert.NoError(t, ledger.Mint(alice, 100_000))
	uassert.NoError(t, ledger.Approve(alice, realmAddr, 100_000))

	testing.SetRealm(testing.NewUserRealm(alice))
	id := lockGRC20Token(cross(cur), "test.tlp", tok, 100_000, time.Now().Unix()+7200, false, 0, false, 0, alice, "Demo|Pipe", "Line1\nLine2")

	ov := GetOverviewJSON()
	uassert.True(t, strings.Contains(ov, `"contractVersion":2`))
	uassert.True(t, strings.Contains(ov, `"totalLocks":1`))
	uassert.True(t, strings.Contains(ov, `"activeLocks":1`))

	list := GetLocksJSON(0, 10, "", "")
	uassert.True(t, strings.Contains(list, `"Demo|Pipe"`))

	byOwner := GetLocksByOwnerJSON(alice.String())
	uassert.True(t, strings.Contains(byOwner, `"id":1`))

	home := Render("")
	uassert.True(t, strings.Contains(home, "AstroLock"))
	uassert.True(t, strings.Contains(home, `\|Pipe`))

	// Invalid owner address must not inject raw markdown
	badOwner := Render("owner/# Injected")
	uassert.True(t, strings.Contains(badOwner, "Invalid Address"))
	uassert.False(t, strings.Contains(badOwner, "# Injected"))

	// 404 must not reflect path
	notFound := Render("bogus/`evil`")
	uassert.False(t, strings.Contains(notFound, "evil"))

	cert := Render("lock/1")
	uassert.True(t, strings.Contains(cert, "AstroLock Certificate #1"))
	uassert.Equal(t, uint64(1), id)
}

// -----------------------------------------------------------------------------
// Security V2 Regression Tests (Adapters, Empty LP, Fee Flush, 2-Step Admin, Panic Isolation)
// -----------------------------------------------------------------------------

func TestV2Security_AdapterGovernance_EmptyLP_FeeFlush_RescueExit(cur realm, t *testing.T) {
	deployer := testutils.TestAddress("deployer")
	attacker := testutils.TestAddress("attacker")
	vaultA := testutils.TestAddress("vaultA")
	vaultEvil := testutils.TestAddress("vaultEvil")
	alice := testutils.TestAddress("alice_lp")
	partner := testutils.TestAddress("fee_partner")
	bob := testutils.TestAddress("bob_buyer")
	resetLockerState(deployer)

	realAdapter := newStubAdapter("gnoswap", "GnoSwap", "gno.land/r/gnoswap/gnft", vaultA)
	evilAdapter := newStubAdapter("gnoswap", "GnoSwap", "gno.land/r/gnoswap/gnft", vaultEvil)

	// 1. Both real adapter and attacker propose under "gnoswap"
	testing.SetRealm(testing.NewUserRealm(vaultA))
	ProposeAdapter(cross(cur), "gnoswap", realAdapter)

	testing.SetRealm(testing.NewUserRealm(vaultEvil))
	ProposeAdapter(cross(cur), "gnoswap", evilAdapter)

	// Admin pinning wrong vault/collection aborts; evil proposal can be rejected cleanly
	testing.SetRealm(testing.NewUserRealm(deployer))
	unknownVault := testutils.TestAddress("unknownVault")
	uassert.AbortsWithMessage(t, cur, "no pending adapter found for ID and vault", func() {
		ApproveAdapter(cross(cur), "gnoswap", unknownVault, "gno.land/r/gnoswap/gnft")
	})
	uassert.AbortsWithMessage(t, cur, "collection path mismatch", func() {
		ApproveAdapter(cross(cur), "gnoswap", vaultA, "wrong/collection")
	})
	RejectAdapter(cross(cur), "gnoswap", vaultEvil)
	ApproveAdapter(cross(cur), "gnoswap", vaultA, "gno.land/r/gnoswap/gnft")

	// 2. Write-once immutability: admin CANNOT overwrite active "gnoswap" adapter
	uassert.AbortsWithMessage(t, cur, "adapterID already registered and immutable; use a versioned ID", func() {
		RegisterAdapter(cross(cur), "gnoswap", evilAdapter)
	})

	// 3. Reject empty / burned LP NFTs
	realAdapter.owners["1"] = alice
	realAdapter.liq["1"] = "0"
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "cannot lock an empty LP position (liquidity must be > 0)", func() {
		LockLPPosition(cross(cur), "gnoswap", "1", time.Now().Unix()+3600, false, 0, partner, "Empty", "")
	})
	exitNonReentrant()

	realAdapter.liq["1"] = "5000000"
	realAdapter.burned["1"] = true
	uassert.AbortsWithMessage(t, cur, "cannot lock a burned LP position NFT", func() {
		LockLPPosition(cross(cur), "gnoswap", "1", time.Now().Unix()+3600, false, 0, partner, "Burned", "")
	})
	exitNonReentrant()

	// 4. Reject realmAddr / vaultA as feeRecipient
	realAdapter.burned["1"] = false
	uassert.AbortsWithMessage(t, cur, "invalid fee recipient address", func() {
		LockLPPosition(cross(cur), "gnoswap", "1", time.Now().Unix()+3600, false, 0, realmAddr, "BadRecip", "")
	})
	exitNonReentrant()
	uassert.AbortsWithMessage(t, cur, "invalid fee recipient address", func() {
		LockLPPosition(cross(cur), "gnoswap", "1", time.Now().Unix()+3600, false, 0, vaultA, "BadRecipVault", "")
	})
	exitNonReentrant()

	// 5. Valid lock succeeds & duplicate lock on same NFT aborts
	lockID := LockLPPosition(cross(cur), "gnoswap", "1", time.Now().Unix()+3600, false, 0, partner, "Real LP #1", "")
	uassert.AbortsWithMessage(t, cur, "LP position is already actively locked", func() {
		LockLPPosition(cross(cur), "gnoswap", "1", time.Now().Unix()+3600, false, 0, partner, "Dup", "")
	})
	exitNonReentrant()

	// 6. SetFeeRecipient auto-flushes fees to previous partner BEFORE switching!
	SetFeeRecipient(cross(cur), lockID, alice)
	uassert.Equal(t, 1, realAdapter.feeCalls)
	uassert.Equal(t, partner, realAdapter.lastRecip)

	// Restore partner, then TransferLockOwnership to Bob MUST reset FeeRecipient to Bob even if != Alice
	SetFeeRecipient(cross(cur), lockID, partner)
	TransferLockOwnership(cross(cur), lockID, bob)
	uassert.Equal(t, bob, mustGetLock(lockID).FeeRecipient)

	// 7. Panicking PositionInfo does NOT break GetLocksJSON (recover fallback works)
	realAdapter.panicInfo = true
	page := GetLocksJSON(0, 10, "", "")
	uassert.True(t, strings.Contains(page, `"id":1`))
	uassert.True(t, strings.Contains(page, `"ASTRO / wugnot (0.3%)"`))
	realAdapter.panicInfo = false

	// 8. When external DEX halts fee collection, WithdrawWithoutFeeClaim rescues principal after expiry!
	advanceTime(3700)
	realAdapter.haltFees = true
	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsWithMessage(t, cur, "DEX Withdraw halted", func() {
		Withdraw(cross(cur), lockID)
	})
	exitNonReentrant()
	WithdrawWithoutFeeClaim(cross(cur), lockID)
	uassert.True(t, mustGetLock(lockID).Withdrawn)
	uassert.Equal(t, bob, realAdapter.owners["1"])

	// 9. 2-step Admin Transfer
	testing.SetRealm(testing.NewUserRealm(deployer))
	ProposeAdminTransfer(cross(cur), attacker)
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "unauthorized: caller is not pending admin", func() {
		AcceptAdminTransfer(cross(cur))
	})
	testing.SetRealm(testing.NewUserRealm(attacker))
	AcceptAdminTransfer(cross(cur))
	uassert.Equal(t, attacker.String(), GetAdminAddress())
}
