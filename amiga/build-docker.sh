#!/usr/bin/env bash
set -euo pipefail

# Cross-compile Dockan 2.0 for AmigaOS 68k using Docker (amigadev/crosstools:m68k-amigaos)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

docker run --rm \
  -v "${SCRIPT_DIR}:/work" \
  -w /work \
  amigadev/crosstools:m68k-amigaos \
  make "$@"

echo "Built: ${SCRIPT_DIR}/Dockan"
