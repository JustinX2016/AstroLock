# Full Onyx-1 Testnet Deployment + End-to-End Liquidity Pool & Lock Verification Script
# Deploys under g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x:
#   1. gno.land/p/<addr>/astrolock_types
#   2. gno.land/r/<addr>/astro_token       (ASTRO GRC-20 token in grc20reg/v0)
#   3. gno.land/r/<addr>/astrolock         (AstroLock Liquidity & Token Time-Locker)
#   4. gno.land/r/<addr>/astroswap         (GnoSwap-style AMM DEX Router + LP Position NFT)
#   5. gno.land/r/<addr>/gnoswap_bridge    (Live GnoSwap gnft/position bridge)
# Then executes real on-chain transactions:
#   - Approves astroswap & gnoswap adapters
#   - Wraps 1 GNOT -> wugnot
#   - Creates pool wugnot / ASTRO (0.3%) & adds liquidity -> mints LP Position NFT #1
#   - Executes SwapExactIn to generate REAL swap fees
#   - Locks LP Position NFT #1 in AstroLock for 180 days
#   - Collects REAL accrued LP swap fees WITHOUT unlocking liquidity
#   - Locks 1,000,000 ASTRO tokens with linear vesting
param(
    [string]$KeyName = "onyx_wallet",
    [string]$Password = $env:GNOKEY_PASSWORD,
    [string]$ChainId = "onyx-1",
    [string]$Remote = "https://rpc.onyx.testnets.gno.land:443",
    [string]$GasFee = "1000000ugnot"
)

$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$homeDir = Join-Path $root "contracts\.gnokey"
$onyxDir = Join-Path $root "deploy\onyx\gno.land"
$localGnokey = Join-Path $root "contracts\.bin\gnokey.exe"
$gnokeyBin = if (Test-Path $localGnokey) { $localGnokey } else { "gnokey" }
$addr = "g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x"

function Run-GnoTx($argsList) {
    $allArgs = @($argsList) + @("-max-deposit", "50000000ugnot", "-home", $homeDir, "-insecure-password-stdin", "-chainid", $ChainId, "-remote", $Remote, "-broadcast", $KeyName)
    $out = "$Password`n" | & $gnokeyBin @allArgs 2>&1
    Write-Output ($out -join "`n")
    if ($LASTEXITCODE -ne 0) {
        throw "gnokey transaction failed (exit $LASTEXITCODE)"
    }
    return ($out -join "`n")
}

function Query-Onyx($path, $data) {
    $out = & $gnokeyBin query $path -data $data -remote $Remote 2>&1
    return ($out -join "`n")
}

Write-Host "=== [0] Checking balance of $addr on $ChainId ===" -ForegroundColor Cyan
$balOut = gnokey query "bank/balances/$addr" -remote $Remote 2>&1
Write-Output $balOut
if (($balOut -join " ") -notmatch "ugnot") {
    Write-Host "`nWallet $addr has 0 ugnot on $ChainId!" -ForegroundColor Red
    Write-Host "Please claim testnet GNOT from https://onyx.testnets.gno.land/faucet (reCAPTCHA required), then re-run this script." -ForegroundColor Yellow
    exit 2
}

$pkgs = @(
    @{ Path = "gno.land/p/$addr/astrolock_types"; Dir = Join-Path $onyxDir "p\$addr\astrolock_types" },
    @{ Path = "gno.land/r/$addr/astro_token";     Dir = Join-Path $onyxDir "r\$addr\astro_token" },
    @{ Path = "gno.land/r/$addr/astrolock";       Dir = Join-Path $onyxDir "r\$addr\astrolock" },
    @{ Path = "gno.land/r/$addr/astroswap";       Dir = Join-Path $onyxDir "r\$addr\astroswap" },
    @{ Path = "gno.land/r/$addr/gnoswap_bridge";  Dir = Join-Path $onyxDir "r\$addr\gnoswap_bridge" }
)

foreach ($p in $pkgs) {
    Write-Host "`n=== Deploying $($p.Path) ===" -ForegroundColor Cyan
    $exists = (gnokey query "vm/qfile" -data $p.Path -remote $Remote 2>&1) -join " "
    if ($exists -notmatch "invalid package|not available|error") {
        Write-Host "Already deployed on $ChainId, skipping addpkg." -ForegroundColor DarkGray
        continue
    }
    Run-GnoTx @("maketx", "addpkg", "-pkgpath", $p.Path, "-pkgdir", $p.Dir, "-gas-fee", $GasFee, "-gas-wanted", "80000000")
}

$lockerPath = "gno.land/r/$addr/astrolock"
$dexPath    = "gno.land/r/$addr/astroswap"
$tokenPath  = "gno.land/r/$addr/astro_token"

Write-Host "`n=== Approving DEX Adapters ('astroswap' & 'gnoswap') in AstroLock ===" -ForegroundColor Cyan
try { Run-GnoTx @("maketx", "call", "-pkgpath", $lockerPath, "-func", "ApproveAdapter", "-args", "astroswap", "-gas-fee", $GasFee, "-gas-wanted", "5000000") } catch { Write-Warning $_ }
try { Run-GnoTx @("maketx", "call", "-pkgpath", $lockerPath, "-func", "ApproveAdapter", "-args", "gnoswap", "-gas-fee", $GasFee, "-gas-wanted", "5000000") } catch { Write-Warning $_ }

# Fetch derived vault addresses from chain
$dexVaultRaw = Query-Onyx "vm/qeval" "$dexPath.GetVaultAddress()"
$dexVault = [regex]::Match($dexVaultRaw, 'g1[a-z0-9]+').Value
$lockerAddrRaw = Query-Onyx "vm/qeval" "$lockerPath.GetRealmAddress()"
$lockerAddr = [regex]::Match($lockerAddrRaw, 'g1[a-z0-9]+').Value
Write-Host "AstroSwap Vault Addr: $dexVault" -ForegroundColor Green
Write-Host "AstroLock Realm Addr: $lockerAddr" -ForegroundColor Green

Write-Host "`n=== Step A: Wrapping 2 GNOT -> wugnot ===" -ForegroundColor Cyan
Run-GnoTx @("maketx", "call", "-pkgpath", "gno.land/r/gnoland/wugnot", "-func", "Deposit", "-send", "2000000ugnot", "-gas-fee", $GasFee, "-gas-wanted", "5000000")

Write-Host "`n=== Step B: Approving wugnot & ASTRO for AstroSwap DEX Router ===" -ForegroundColor Cyan
Run-GnoTx @("maketx", "call", "-pkgpath", "gno.land/r/gnoland/wugnot", "-func", "Approve", "-args", $dexVault, "-args", "2000000", "-gas-fee", $GasFee, "-gas-wanted", "5000000")
Run-GnoTx @("maketx", "call", "-pkgpath", $tokenPath, "-func", "Approve", "-args", $dexVault, "-args", "500000000000", "-gas-fee", $GasFee, "-gas-wanted", "5000000")

Write-Host "`n=== Step C: Adding Liquidity (1 GNOT + 100,000 ASTRO, 0.3% pool) -> Minting LP Position NFT ===" -ForegroundColor Cyan
$wugnotKey = "gno.land/r/gnoland/wugnot.wugnot"
$astroKey  = "$tokenPath.ASTRO"
$poolKey   = "${wugnotKey}:${astroKey}:30"
Run-GnoTx @("maketx", "call", "-pkgpath", $dexPath, "-func", "AddLiquidity", "-args", $wugnotKey, "-args", $astroKey, "-args", "30", "-args", "1000000", "-args", "100000000000", "-args", "-887220", "-args", "887220", "-gas-fee", $GasFee, "-gas-wanted", "10000000")

Write-Host "`n=== Step D: Locking LP Position NFT #1 in AstroLock (180 Days) ===" -ForegroundColor Cyan
Run-GnoTx @("maketx", "call", "-pkgpath", $dexPath, "-func", "Approve", "-args", $dexVault, "-args", "1", "-gas-fee", $GasFee, "-gas-wanted", "5000000")
$unlock180 = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + 180 * 86400
Run-GnoTx @("maketx", "call", "-pkgpath", $lockerPath, "-func", "LockLPPosition", "-args", "astroswap", "-args", "1", "-args", "$unlock180", "-args", "false", "-args", "0", "-args", $addr, "-args", "wugnot / ASTRO Genesis LP Lock", "-args", "100% initial liquidity locked on Onyx testnet via AstroLock", "-gas-fee", $GasFee, "-gas-wanted", "10000000")

Write-Host "`n=== Step E: Executing Real Swap on AstroSwap (0.2 GNOT -> ASTRO) to Generate LP Swap Fees ===" -ForegroundColor Cyan
Run-GnoTx @("maketx", "call", "-pkgpath", $dexPath, "-func", "SwapExactIn", "-args", $poolKey, "-args", "true", "-args", "200000", "-args", "1", "-gas-fee", $GasFee, "-gas-wanted", "10000000")

Write-Host "`n=== Step F: Claiming Accrued LP Swap Fees WITHOUT Unlocking Principal Liquidity ===" -ForegroundColor Cyan
Run-GnoTx @("maketx", "call", "-pkgpath", $lockerPath, "-func", "CollectLPFees", "-args", "1", "-gas-fee", $GasFee, "-gas-wanted", "10000000")

Write-Host "`n=== Step G: Locking 1,000,000 ASTRO Team Tokens (Linear Vesting) ===" -ForegroundColor Cyan
Run-GnoTx @("maketx", "call", "-pkgpath", $tokenPath, "-func", "Approve", "-args", $lockerAddr, "-args", "1000000000000", "-gas-fee", $GasFee, "-gas-wanted", "5000000")
$nowSec = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$cliff30 = $nowSec + 30 * 86400
$unlock365 = $nowSec + 365 * 86400
Run-GnoTx @("maketx", "call", "-pkgpath", $lockerPath, "-func", "LockGRC20", "-args", $astroKey, "-args", "1000000000000", "-args", "$unlock365", "-args", "true", "-args", "$cliff30", "-args", "false", "-args", "0", "-args", $addr, "-args", "ASTRO Core Team Vesting (1Y)", "-args", "1,000,000 ASTRO vested linearly after 30d cliff", "-gas-fee", $GasFee, "-gas-wanted", "10000000")

Write-Host "`n=== VERIFICATION: Live On-Chain State on Onyx-1 ===" -ForegroundColor Green
Write-Output (Query-Onyx "vm/qeval" "$lockerPath.GetOverviewJSON()")
Write-Output (Query-Onyx "vm/qeval" "$lockerPath.GetLocksJSON(0, 10, `"`", `"`")")
Write-Output (Query-Onyx "vm/qeval" "$dexPath.GetPoolsJSON()")
Write-Host "`nLive GnoWeb Links:" -ForegroundColor Cyan
Write-Host "  AstroLock:  https://onyx.testnets.gno.land/r/$addr/astrolock" -ForegroundColor Green
Write-Host "  AstroSwap:  https://onyx.testnets.gno.land/r/$addr/astroswap" -ForegroundColor Green
Write-Host "  AstroToken: https://onyx.testnets.gno.land/r/$addr/astro_token" -ForegroundColor Green
