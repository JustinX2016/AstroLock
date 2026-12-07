# Syncs required Gno standard example packages from $GNOROOT/examples into contracts/.deps
# (gitignored) so `gno test` runs 100% offline on Windows/macOS/Linux without RPC download issues.
param(
    [string]$GnoRoot = ""
)

$ErrorActionPreference = "Stop"

if (-not $GnoRoot) {
    $envLine = (gno env | Select-String '^GNOROOT=').ToString()
    $GnoRoot = $envLine -replace '^GNOROOT="?(.*?)"?$', '$1'
}

$srcBase = Join-Path $GnoRoot "examples\gno.land"
$dstBase = Join-Path $PSScriptRoot "..\contracts\.deps\gno.land"

$deps = @(
    "p\nt\avl",
    "p\nt\ufmt",
    "p\nt\ownable",
    "p\nt\uassert",
    "p\nt\urequire",
    "p\nt\testutils",
    "p\nt\fqname",
    "p\nt\markdown",
    "p\nt\seqid",
    "p\onbloc\diff",
    "p\moul\md",
    "p\demo\tokens\grc20",
    "p\demo\tokens\grc721",
    "r\demo\defi\grc20reg"
)

foreach ($rel in $deps) {
    $src = Join-Path $srcBase $rel
    $dst = Join-Path $dstBase $rel
    if (-not (Test-Path $src)) {
        Write-Warning "Skipping missing GNOROOT package: $src"
        continue
    }
    $parent = Split-Path $dst -Parent
    New-Item -ItemType Directory -Force -Path $parent | Out-Null
    if (Test-Path $dst) {
        Remove-Item -Recurse -Force $dst
    }
    Copy-Item -Recurse -Force $src $dst
}

Write-Host "Synced $($deps.Count) Gno dependency packages into contracts/.deps" -ForegroundColor Green
