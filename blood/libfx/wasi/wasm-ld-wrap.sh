#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WASM_LD="${WASM_LD:-$(command -v wasm-ld 2>/dev/null || echo "${HOME}/.local/share/swiftly/bin/wasm-ld")}"
exec "$WASM_LD" --error-limit=0 "$@" "$SCRIPT_DIR/fx_wasi_stubs.o"
