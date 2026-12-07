# Runs all AstroLock Gno smart contract unit & cross-realm integration tests
$ErrorActionPreference = "Stop"

& (Join-Path $PSScriptRoot "sync-gno-deps.ps1")

Write-Host "`nRunning Gno smart contract tests..." -ForegroundColor Cyan
gno test -C (Join-Path $PSScriptRoot "..\contracts") -v `
    ./gno.land/p/astrolock/types `
    ./gno.land/r/astrolock/locker `
    ./gno.land/r/astrolock/mockdex
