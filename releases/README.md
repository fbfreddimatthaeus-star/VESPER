# VESPER – Setup & Releases

Dieser Ordner enthält die Setup-Skripte zur lokalen Erstellung und Paketierung von **VESPER** (ohne Mock-Adapter).

## Voraussetzungen
* **Rust** (`rustup` / `cargo`)
* **Node.js 20+** (`npm`)
* **Laufender LLM-Endpoint** (Standard: lokales Ollama unter `http://localhost:11434/v1`, alternativ per `VESPER_LLM_ENDPOINT` & `VESPER_LLM_API_KEY` überschreibbar)

## Linux
```bash
chmod +x releases/setup.sh
./releases/setup.sh
./releases/linux/run-vesper.sh
```

## Windows (PowerShell)
```powershell
powershell -ExecutionPolicy Bypass -File .\releases\setup.ps1
.\releases\windows\run-vesper.bat
```
