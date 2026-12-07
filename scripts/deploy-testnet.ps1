# Deploys AstroLock realms to a Gno.land network (default: onyx-1 testnet)
# Usage: .\scripts\deploy-testnet.ps1 -KeyName mykey -ChainId onyx-1 -Remote https://rpc.onyx.testnets.gno.land:443
param(
    [Parameter(Mandatory = $true)]
    [string]$KeyName,
    [string]$ChainId = "onyx-1",
    [string]$Remote = "https://rpc.onyx.testnets.gno.land:443",
    [string]$GasFee = "1000000ugnot",
    [string]$GasWanted = "20000000",
    [switch]$DeployGnoSwapAdapter
)

$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")

Write-Host "=== Deploying AstroLock to $ChainId ($Remote) ===" -ForegroundColor Cyan

Write-Host "`n[1/3] Deploying gno.land/p/astrolock/types..." -ForegroundColor Yellow
gnokey maketx addpkg `
    -pkgpath "gno.land/p/astrolock/types" `
    -pkgdir (Join-Path $root "contracts\gno.land\p\astrolock\types") `
    -gas-fee $GasFee -gas-wanted $GasWanted `
    -broadcast -chainid $ChainId -remote $Remote $KeyName

Write-Host "`n[2/3] Deploying gno.land/r/astrolock/locker..." -ForegroundColor Yellow
gnokey maketx addpkg `
    -pkgpath "gno.land/r/astrolock/locker" `
    -pkgdir (Join-Path $root "contracts\gno.land\r\astrolock\locker") `
    -gas-fee $GasFee -gas-wanted $GasWanted `
    -broadcast -chainid $ChainId -remote $Remote $KeyName

if ($DeployGnoSwapAdapter) {
    Write-Host "`n[3/3] Deploying gno.land/r/astrolock/gnoswap_adapter..." -ForegroundColor Yellow
    gnokey maketx addpkg `
        -pkgpath "gno.land/r/astrolock/gnoswap_adapter" `
        -pkgdir (Join-Path $root "deploy\gnoswap-adapter\gno.land\r\astrolock\gnoswap_adapter") `
        -gas-fee $GasFee -gas-wanted $GasWanted `
        -broadcast -chainid $ChainId -remote $Remote $KeyName

    Write-Host "`nActivating 'gnoswap' adapter in AstroLock..." -ForegroundColor Yellow
    gnokey maketx call `
        -pkgpath "gno.land/r/astrolock/locker" `
        -func "ApproveAdapter" `
        -args "gnoswap" `
        -gas-fee $GasFee -gas-wanted "5000000" `
        -broadcast -chainid $ChainId -remote $Remote $KeyName
} else {
    Write-Host "`n[3/3] Skipped gnoswap_adapter (pass -DeployGnoSwapAdapter if gno.land/r/gnoswap/* is live on $ChainId)." -ForegroundColor DarkGray
}

Write-Host "`nAstroLock deployment complete!" -ForegroundColor Green
