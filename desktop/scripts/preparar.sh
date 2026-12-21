#!/usr/bin/env bash
# Gera apenas os recursos do desktop, sem preparar nem baixar o TeX Live.
set -euo pipefail
aqui="$(cd "$(dirname "$0")/.." && pwd)"
cd "$aqui/../frontend"
npm run build -- --mode desktop --outDir "$aqui/payload" --emptyOutDir
test -f "$aqui/payload/index.html"
for recurso in busytex tex-suplementos tex-cache.js; do
  if [[ -e "$aqui/payload/$recurso" ]]; then
    echo "Recurso inesperado no desktop: $recurso" >&2
    exit 1
  fi
done
du -sh "$aqui/payload"
