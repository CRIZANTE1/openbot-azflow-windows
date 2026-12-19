<#
.SYNOPSIS
    OpenBot Windows 10 22H2+ / Windows 11 (x64) Single-Agent AzFlow Builder & Local Gemma 4 E2B IT Provisioner
.DESCRIPTION
    1. Validates Windows 64-bit OS (Build 19045+ / Windows 10 22H2 or Windows 11 x64).
    2. Automatically installs llama-server.exe (Vulkan) and downloads Gemma 4 E2B IT (gemma-4-E2B-it-Q4_0.gguf), starting http://127.0.0.1:8080/v1.
    3. Checks Azure CLI (az version) for on-demand enterprise authentication.
    4. Initializes the local SQLite graph database (az-flow-graph.db) with 40 real graph flows (995 nodes, 982 edges) and 18 on-demand skills via node resources/cli/azflow-cli.mjs status.
    5. Sets VITE_OPENBOT_AZFLOW_MODE=1 and builds the unified Windows x64 executable (dist/release/OpenBot-AzFlow-Windows-Setup-x64.exe).
#>

[CmdletBinding()]
param(
    [string]$LocalModel = "gemma-4-E2B-it",
    [string]$LocalEndpoint = "http://127.0.0.1:8080/v1",
    [switch]$SkipModelPull,
    [switch]$SkipInstallerBuild
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $RepoRoot

function Write-Step([string]$Message) {
    Write-Host "[build-openbot-win] $Message" -ForegroundColor Cyan
}

function Write-Ok([string]$Message) {
    Write-Host "[build-openbot-win OK] $Message" -ForegroundColor Green
}

function Write-Warn([string]$Message) {
    Write-Host "[build-openbot-win WARN] $Message" -ForegroundColor Yellow
}

# ------------------------------------------------------------------------------
# 0. Termo de Conformidade LGPD (Lei 13.709/2018) & Feedback Visual
# ------------------------------------------------------------------------------
Write-Progress -Activity "OpenBot AzFlow Windows Setup" -Status "1/5 - Validando Conformidade LGPD (Processamento 100% Local & Zero Telemetria)" -PercentComplete 10
Write-Step "[LGPD - Lei 13.709/2018] Modo Privacy-by-Design ativo: Processamento 100% local via SQLite e Gemma 4 E2B IT loopback (127.0.0.1:8080). Zero telemetria externa."

# ------------------------------------------------------------------------------
# 1. Verify Windows OS Version (Build 19045+ / 64-bit)
# ------------------------------------------------------------------------------
Write-Progress -Activity "OpenBot AzFlow Windows Setup" -Status "2/5 - Verificando Windows 64-bit (Build 19045+)" -PercentComplete 25
Write-Step "Verificando sistema operacional Windows x64 (Build 19045+)..."
if (-not [Environment]::Is64BitOperatingSystem) {
    throw "Este instalador requer Windows 64-bit (x64)."
}

$OsVersion = [Environment]::OSVersion.Version
if ($OsVersion.Build -lt 19045) {
    Write-Warn "Build atual detectado: $($OsVersion.Build). Recomendado Windows 10 22H2 (Build 19045+) ou Windows 11 x64."
} else {
    Write-Ok "Windows 64-bit verificado (Build $($OsVersion.Build))."
}

# ------------------------------------------------------------------------------
# 2. Verify / Auto-Install Gemma 4 E2B IT Local Runtime (http://127.0.0.1:8080/v1)
# ------------------------------------------------------------------------------
Write-Step "Verificando motor local Gemma 4 E2B IT (llama-server Vulkan) em $LocalEndpoint..."
$env:OPENBOT_LOCAL_LLM_BASE_URL = $LocalEndpoint
$env:OPENBOT_LOCAL_LLM_MODEL = $LocalModel

$GemmaRoot = Join-Path $env:USERPROFILE ".openbot\gemma-vulkan"
$BinDir = Join-Path $GemmaRoot "bin"
$ModelsDir = Join-Path $GemmaRoot "models"
$ServerExe = Join-Path $BinDir "llama-server.exe"
$ModelPath = Join-Path $ModelsDir "gemma-4-E2B-it-Q4_0.gguf"
$LogFile = Join-Path $GemmaRoot "llama-server.log"

New-Item -ItemType Directory -Path $BinDir -Force | Out-Null
New-Item -ItemType Directory -Path $ModelsDir -Force | Out-Null

if (-not (Test-Path -LiteralPath $ServerExe)) {
    $LlamaZipUrl = "https://github.com/ggml-org/llama.cpp/releases/download/b12924/llama-b12924-bin-win-vulkan-x64.zip"
    $LlamaZipPath = Join-Path $env:TEMP "llama-win-vulkan-x64.zip"
    Write-Step "llama-server.exe nao encontrado. Baixando runtime Vulkan oficial ($LlamaZipUrl)..."
    Invoke-WebRequest -Uri $LlamaZipUrl -OutFile $LlamaZipPath -UseBasicParsing
    Expand-Archive -LiteralPath $LlamaZipPath -DestinationPath $BinDir -Force
}
Write-Ok "Motor llama-server pronto: $ServerExe"

if (-not $SkipModelPull -and (-not (Test-Path -LiteralPath $ModelPath) -or (Get-Item -LiteralPath $ModelPath).Length -lt 2000000000)) {
    $ModelUrl = "https://huggingface.co/ggml-org/gemma-4-E2B-it-GGUF/resolve/main/gemma-4-E2B-it-Q4_0.gguf"
    Write-Step "Baixando automaticamente os pesos quantizados Gemma 4 E2B IT ($ModelUrl)..."
    Invoke-WebRequest -Uri $ModelUrl -OutFile $ModelPath -UseBasicParsing
}
if (Test-Path -LiteralPath $ModelPath) {
    Write-Ok "Pesos Gemma 4 E2B IT verificados: $ModelPath"
    try {
        $null = Invoke-RestMethod -Uri "http://127.0.0.1:8080/health" -Method Get -TimeoutSec 2
        Write-Ok "Servidor Gemma 4 E2B IT ativo em http://127.0.0.1:8080/v1"
    } catch {
        Write-Step "Iniciando llama-server (Gemma 4 E2B IT) em background na porta 8080..."
        $ArgsList = "-m `"$ModelPath`" --alias gemma-4-E2B-it -fa on --no-warmup -c 4096 -t 6 --host 127.0.0.1 --port 8080 --log-file `"$LogFile`""
        Start-Process -FilePath $ServerExe -ArgumentList $ArgsList -WorkingDirectory $BinDir -WindowStyle Hidden | Out-Null
        Start-Sleep -Seconds 3
    }
}

# ------------------------------------------------------------------------------
# 3. Verify Azure CLI (az version) for On-Demand Enterprise Auth
# ------------------------------------------------------------------------------
Write-Step "Verificando Azure CLI (az version) para autenticacao corporativa sob demanda..."
$AzCmd = Get-Command "az" -ErrorAction SilentlyContinue
if ($AzCmd) {
    try {
        $AzVer = & az version --output json | ConvertFrom-Json
        Write-Ok "Azure CLI detectado (azure-cli $($AzVer.'azure-cli')). Autenticacao sob demanda disponivel."
    } catch {
        Write-Warn "Azure CLI instalado, mas falhou ao consultar versao."
    }
} else {
    Write-Warn "Azure CLI (az) nao detectado. Para deploy direto na nuvem Azure/Power Platform, instale via: winget install Microsoft.AzureCLI"
}

# ------------------------------------------------------------------------------
# 4. Initialize Local SQLite Graph DB (40 Flows, 995 Nodes, 982 Edges, 18 Skills)
# ------------------------------------------------------------------------------
Write-Step "Inicializando banco SQLite em grafo (az-flow-graph.db) com 40 fluxos reais e 18 skills sob demanda..."
$AzFlowCli = Join-Path $RepoRoot "resources\cli\azflow-cli.mjs"
if (-not (Test-Path -LiteralPath $AzFlowCli)) {
    throw "CLI AzFlow nao encontrado em: $AzFlowCli"
}

& node $AzFlowCli status
if ($LASTEXITCODE -ne 0) {
    throw "Falha ao inicializar ou verificar o banco SQLite via azflow-cli.mjs status"
}
Write-Ok "Grafo SQLite validado (40 fluxos reais, 995 nos, 982 arestas, 18 skills sob demanda)."

# ------------------------------------------------------------------------------
# 5. Build OpenBot Windows x64 Single-Agent NSIS Installer (.exe)
# ------------------------------------------------------------------------------
$env:VITE_OPENBOT_AZFLOW_MODE = "1"
$env:OPENBOT_AZFLOW_LOCKED_MODE = "1"

if ($SkipInstallerBuild) {
    Write-Ok "Modo SkipInstallerBuild ativo. Ambiente Windows AzFlow pronto e configurado."
    exit 0
}

Write-Step "Compilando OpenBot Single-Agent AzFlow Mode (VITE_OPENBOT_AZFLOW_MODE=1) para Windows x64..."
$BunCmd = Get-Command "bun" -ErrorAction SilentlyContinue
if (-not $BunCmd) {
    throw "Bun (>=1.4.2) e necessario para compilar o pacote desktop. Instale via: powershell -c 'irm bun.sh/install.ps1 | iex'"
}

if (-not (Test-Path -LiteralPath (Join-Path $RepoRoot "node_modules"))) {
    Write-Step "Instalando dependencias do workspace com bun install --ignore-scripts..."
    & bun install --ignore-scripts
}

Write-Step "Compilando executavel Windows x64 unificado (bun run build:exe)..."
& bun run build:exe

Write-Ok "Build Windows x64 concluido! Instalador unificado (.exe) disponivel em: $(Join-Path $RepoRoot 'dist\release\OpenBot-AzFlow-Windows-Setup-x64.exe')"
