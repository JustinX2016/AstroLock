# Starts local gnodev with AstroLock realms loaded (RPC: 127.0.0.1:26657, GnoWeb: 127.0.0.1:8888)
$ErrorActionPreference = "Stop"

$contractsDir = Resolve-Path (Join-Path $PSScriptRoot "..\contracts")
$depsDir = Join-Path $contractsDir ".deps"

if (-not (Test-Path $depsDir)) {
    & (Join-Path $PSScriptRoot "sync-gno-deps.ps1")
}

Write-Host "Starting gnodev local node for AstroLock..." -ForegroundColor Cyan
Write-Host "  RPC:    http://127.0.0.1:26657" -ForegroundColor Green
Write-Host "  GnoWeb: http://127.0.0.1:8888/r/astrolock/locker" -ForegroundColor Green

gnodev local `
    -C $contractsDir `
    -no-examples=true `
    -extra-root $depsDir `
    -node-rpc-listener 127.0.0.1:26657 `
    -web-listener 127.0.0.1:8888 `
    -empty-blocks=true `
    -empty-blocks-interval 2 `
    ./gno.land/p/astrolock/types `
    ./gno.land/r/astrolock/locker `
    ./gno.land/r/astrolock/mockdex
