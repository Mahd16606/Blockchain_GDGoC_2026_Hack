# ==============================================================================
# Compute402 — Avalanche Fuji (Chain ID: 43113) Contract Verification Script
# PowerShell wrapper targeting Routescan / Snowtrace Testnet Etherscan API
# ==============================================================================

$ErrorActionPreference = "Stop"

$FoundryBin = Join-Path $env:USERPROFILE ".foundry\bin"
if ((Test-Path $FoundryBin) -and ($env:PATH -notlike "*$FoundryBin*")) {
    $env:PATH = "$FoundryBin;$env:PATH"
}

$ContractsDir = Resolve-Path (Join-Path $PSScriptRoot "..")
Push-Location $ContractsDir

try {
    $ChainId     = "43113"
    $Verifier    = "etherscan"
    $VerifierUrl = "https://api.routescan.io/v2/network/testnet/evm/43113/etherscan"
    $ApiKey      = if ($env:SNOWTRACE_API_KEY) { $env:SNOWTRACE_API_KEY } else { "verifyContract" }

    # Authoritative Fuji Deployment Addresses (packages/web3/deployments.fuji.json)
    $Usdc       = "0x0DC21BC674aF456411D98d01E79Ed98e7eaDFbe6"
    $Registry   = "0x56FE6B5f3646Dd3b6880291aD3F897d3Bc26cED9"
    $Router     = "0xF5b978164b719d8CffDaEbE480359A08b3E0d83B"
    $Node1Token = "0x5B6C947cBd0196DFdc55FdC32e1DbED143d5F373"
    $Node2Token = "0x8c8d54b14E1D454a2260DD68ce29230fDb948C33"
    $Treasury   = "0xBC86D78aD3c807cb9bfC1Ae6212164937c8FBa09"

    $MinBond   = "200000000000000000" # 0.2 AVAX
    $EscrowTtl = "8"                  # 8 seconds

    Write-Host "=== Verifying Compute402 Contracts on Avalanche Fuji ($ChainId) ===" -ForegroundColor Cyan

    Write-Host "[1/5] Verifying MockUSDC ($Usdc)..." -ForegroundColor Yellow
    & forge verify-contract $Usdc `
        "src/mocks/MockUSDC.sol:MockUSDC" `
        --chain-id $ChainId `
        --verifier $Verifier `
        --verifier-url $VerifierUrl `
        --etherscan-api-key $ApiKey `
        --watch

    Write-Host "[2/5] Verifying NodeRegistryAndVault ($Registry)..." -ForegroundColor Yellow
    $RegistryArgs = (& cast abi-encode "constructor(address,address,uint256)" $Usdc $Treasury $MinBond).Trim()
    & forge verify-contract $Registry `
        "src/NodeRegistryAndVault.sol:NodeRegistryAndVault" `
        --chain-id $ChainId `
        --verifier $Verifier `
        --verifier-url $VerifierUrl `
        --etherscan-api-key $ApiKey `
        --constructor-args $RegistryArgs `
        --watch

    Write-Host "[3/5] Verifying Compute402Router ($Router)..." -ForegroundColor Yellow
    $RouterArgs = (& cast abi-encode "constructor(address,address,address,uint64)" $Usdc $Registry $Treasury $EscrowTtl).Trim()
    & forge verify-contract $Router `
        "src/Compute402Router.sol:Compute402Router" `
        --chain-id $ChainId `
        --verifier $Verifier `
        --verifier-url $VerifierUrl `
        --etherscan-api-key $ApiKey `
        --constructor-args $RouterArgs `
        --watch

    Write-Host "[4/5] Verifying Node 1 RevenueToken G4060 ($Node1Token)..." -ForegroundColor Yellow
    $Node1Args = (& cast abi-encode "constructor(string,string,uint256,address,address,address)" "Compute402 GIKI-4060" "G4060" 1 $Registry $Router $Usdc).Trim()
    & forge verify-contract $Node1Token `
        "src/NodeRevenueToken.sol:NodeRevenueToken" `
        --chain-id $ChainId `
        --verifier $Verifier `
        --verifier-url $VerifierUrl `
        --etherscan-api-key $ApiKey `
        --constructor-args $Node1Args `
        --watch

    Write-Host "[5/5] Verifying Node 2 RevenueToken ISB4090 ($Node2Token)..." -ForegroundColor Yellow
    $Node2Args = (& cast abi-encode "constructor(string,string,uint256,address,address,address)" "Compute402 ISB-4090" "ISB4090" 2 $Registry $Router $Usdc).Trim()
    & forge verify-contract $Node2Token `
        "src/NodeRevenueToken.sol:NodeRevenueToken" `
        --chain-id $ChainId `
        --verifier $Verifier `
        --verifier-url $VerifierUrl `
        --etherscan-api-key $ApiKey `
        --constructor-args $Node2Args `
        --watch

    Write-Host "=== All 5 Compute402 Contracts Verified on Routescan / Snowtrace Fuji ===" -ForegroundColor Green
} finally {
    Pop-Location
}
