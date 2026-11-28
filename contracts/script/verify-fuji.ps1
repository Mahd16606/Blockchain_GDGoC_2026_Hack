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
    $Usdc         = "0x9e3BB256EC6Fb860C6c30CEE58c38f6850eE95Eb"
    $Registry     = "0xB15D998e454dA5c67613a725D7cfEd0359d46F85"
    $Router       = "0x405C796ba5755f6D05A886f37370e8c7F9caFf69"
    $LeaseManager = "0x6B30Fa29D34E7BbD9cC2FbFFa96c2eC0a5bFF149"
    $Node1Token   = "0x9484361b25e1387fB35E2411D43Ea279c117dE99"
    $Node2Token   = "0x2f0c605F528Cd60624F83Ab2F3750C13D637ab2e"
    $Treasury     = "0xBC86D78aD3c807cb9bfC1Ae6212164937c8FBa09"

    $MinBond        = "200000000000000000" # Constructor arg: 0.2 AVAX
    $EscrowTtl      = "8"                  # 8 seconds
    $EpochDuration  = "10"                 # 10 seconds (Fuji live demo scale)
    $HeartbeatGrace = "6"                  # 6 seconds

    Write-Host "=== Verifying All 6 Compute402 Contracts on Avalanche Fuji ($ChainId) ===" -ForegroundColor Cyan

    Write-Host "[1/6] Verifying MockUSDC ($Usdc)..." -ForegroundColor Yellow
    & forge verify-contract $Usdc `
        "src/mocks/MockUSDC.sol:MockUSDC" `
        --chain-id $ChainId `
        --verifier $Verifier `
        --verifier-url $VerifierUrl `
        --etherscan-api-key $ApiKey `
        --watch

    Write-Host "[2/6] Verifying NodeRegistryAndVault ($Registry)..." -ForegroundColor Yellow
    $RegistryArgs = (& cast abi-encode "constructor(address,address,uint256)" $Usdc $Treasury $MinBond).Trim()
    & forge verify-contract $Registry `
        "src/NodeRegistryAndVault.sol:NodeRegistryAndVault" `
        --chain-id $ChainId `
        --verifier $Verifier `
        --verifier-url $VerifierUrl `
        --etherscan-api-key $ApiKey `
        --constructor-args $RegistryArgs `
        --watch

    Write-Host "[3/6] Verifying Compute402Router ($Router)..." -ForegroundColor Yellow
    $RouterArgs = (& cast abi-encode "constructor(address,address,address,uint64)" $Usdc $Registry $Treasury $EscrowTtl).Trim()
    & forge verify-contract $Router `
        "src/Compute402Router.sol:Compute402Router" `
        --chain-id $ChainId `
        --verifier $Verifier `
        --verifier-url $VerifierUrl `
        --etherscan-api-key $ApiKey `
        --constructor-args $RouterArgs `
        --watch

    Write-Host "[4/6] Verifying ComputeLeaseManager ($LeaseManager)..." -ForegroundColor Yellow
    $LeaseArgs = (& cast abi-encode "constructor(address,address,address,uint256,uint256)" $Usdc $Registry $Treasury $EpochDuration $HeartbeatGrace).Trim()
    & forge verify-contract $LeaseManager `
        "src/ComputeLeaseManager.sol:ComputeLeaseManager" `
        --chain-id $ChainId `
        --verifier $Verifier `
        --verifier-url $VerifierUrl `
        --etherscan-api-key $ApiKey `
        --constructor-args $LeaseArgs `
        --watch

    Write-Host "[5/6] Verifying Node 1 RevenueToken G4060 ($Node1Token)..." -ForegroundColor Yellow
    $Node1Args = (& cast abi-encode "constructor(string,string,uint256,address,address,address)" "Compute402 GIKI-4060" "G4060" 1 $Registry $Router $Usdc).Trim()
    & forge verify-contract $Node1Token `
        "src/NodeRevenueToken.sol:NodeRevenueToken" `
        --chain-id $ChainId `
        --verifier $Verifier `
        --verifier-url $VerifierUrl `
        --etherscan-api-key $ApiKey `
        --constructor-args $Node1Args `
        --watch

    Write-Host "[6/6] Verifying Node 2 RevenueToken ISB4090 ($Node2Token)..." -ForegroundColor Yellow
    $Node2Args = (& cast abi-encode "constructor(string,string,uint256,address,address,address)" "Compute402 ISB-4090" "ISB4090" 2 $Registry $Router $Usdc).Trim()
    & forge verify-contract $Node2Token `
        "src/NodeRevenueToken.sol:NodeRevenueToken" `
        --chain-id $ChainId `
        --verifier $Verifier `
        --verifier-url $VerifierUrl `
        --etherscan-api-key $ApiKey `
        --constructor-args $Node2Args `
        --watch

    Write-Host "=== All 6 Compute402 Contracts Verified on Routescan / Snowtrace Fuji ===" -ForegroundColor Green
} finally {
    Pop-Location
}
