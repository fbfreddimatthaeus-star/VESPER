#Requires -Version 5.1
$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = (Resolve-Path (Join-Path $ScriptDir "..")).Path
$OutDir = Join-Path $ScriptDir "windows"

Write-Host "=== VESPER Setup (Windows) ===" -ForegroundColor Cyan

if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    Write-Error "Rust/cargo nicht gefunden. Bitte https://rustup.rs installieren."
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js/npm nicht gefunden. Bitte https://nodejs.org installieren."
}

Write-Host "[1/3] Baue Frontend (ui/)..."
npm --prefix (Join-Path $RootDir "ui") install
npm --prefix (Join-Path $RootDir "ui") run build

Write-Host "[2/3] Baue VESPER Release-Binary..."
cargo build --release -p vesper-desktop --manifest-path (Join-Path $RootDir "Cargo.toml")

Write-Host "[3/3] Paketiere Release nach $OutDir..."
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
Copy-Item -Force (Join-Path $RootDir "target\release\vesper-desktop.exe") (Join-Path $OutDir "vesper-desktop.exe")
$BpDest = Join-Path $OutDir "blueprints"
if (Test-Path $BpDest) { Remove-Item -Recurse -Force $BpDest }
Copy-Item -Recurse (Join-Path $RootDir "blueprints") $BpDest

@"
@echo off
cd /d "%~dp0"
if "%VESPER_LLM_ENDPOINT%"=="" set VESPER_LLM_ENDPOINT=http://localhost:11434/v1
start "" "%~dp0vesper-desktop.exe"
"@ | Set-Content -Encoding ASCII (Join-Path $OutDir "run-vesper.bat")

Write-Host "=== Fertig! Starte VESPER mit: $OutDir\run-vesper.bat ===" -ForegroundColor Green
