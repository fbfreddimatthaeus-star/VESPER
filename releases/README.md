# VESPER – Setup & Releases

## Fertiger Windows-Installer (Empfohlen)
Der fertige Windows-Installer (`VESPER_*_x64-setup.exe`) wird automatisch über GitHub Actions (`.github/workflows/release.yml`) gebaut und direkt im Bereich **Releases** dieses Repositories veröffentlicht — ohne dass Rust oder Node.js lokal installiert sein müssen.

1. Öffne im GitHub-Repository den Tab **Releases**.
2. Lade die `*-setup.exe` unter **Assets** herunter und starte die Installation.
3. Optional: Standardmäßig nutzt VESPER `http://localhost:11434/v1` (z. B. Ollama). Über `VESPER_LLM_ENDPOINT` und `VESPER_LLM_API_KEY` lässt sich jeder OpenAI-kompatible Endpoint konfigurieren.

---

## Manuell aus dem Quellcode bauen

### Voraussetzungen
* **Rust** (`rustup` / `cargo`)
* **Node.js 20+** (`npm`)
* **Laufender LLM-Endpoint** (Standard: `http://localhost:11434/v1`, alternativ per `VESPER_LLM_ENDPOINT` & `VESPER_LLM_API_KEY`)

### Windows (PowerShell – im Repo-Ordner `VESPER`)
```powershell
powershell -ExecutionPolicy Bypass -File .\releases\setup.ps1
.\releases\windows\run-vesper.bat
```

### Linux
```bash
chmod +x releases/setup.sh
./releases/setup.sh
./releases/linux/run-vesper.sh
```
