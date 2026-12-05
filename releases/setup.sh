#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
OUT_DIR="$SCRIPT_DIR/linux"

echo "=== VESPER Setup (Linux) ==="

command -v cargo >/dev/null 2>&1 || { echo "Fehler: Rust/cargo nicht gefunden. Bitte https://rustup.rs installieren."; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "Fehler: Node.js/npm nicht gefunden."; exit 1; }

echo "[1/3] Baue Frontend (ui/)..."
npm --prefix "$ROOT_DIR/ui" install
npm --prefix "$ROOT_DIR/ui" run build

echo "[2/3] Baue VESPER Release-Binary..."
cargo build --release -p vesper-desktop --manifest-path "$ROOT_DIR/Cargo.toml"

echo "[3/3] Paketiere Release nach $OUT_DIR..."
mkdir -p "$OUT_DIR"
cp "$ROOT_DIR/target/release/vesper-desktop" "$OUT_DIR/vesper-desktop"
rm -rf "$OUT_DIR/blueprints"
cp -r "$ROOT_DIR/blueprints" "$OUT_DIR/blueprints"

cat > "$OUT_DIR/run-vesper.sh" <<'EOF'
#!/usr/bin/env bash
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"
export VESPER_LLM_ENDPOINT="${VESPER_LLM_ENDPOINT:-http://localhost:11434/v1}"
exec "$DIR/vesper-desktop"
EOF
chmod +x "$OUT_DIR/run-vesper.sh" "$OUT_DIR/vesper-desktop"

echo "=== Fertig! Starte VESPER mit: $OUT_DIR/run-vesper.sh ==="
