#!/bin/bash
# Script reutilizável para testes do protótipo Svelte.
# Uso: ./testar.sh [build|test|real|debug]
#   build  — mata portas, compila e inicia preview em :5210
#   test   — mata portas, compila e roda testes-isolados.py (mocks)
#   real   — mata portas e roda testes-backend-real.py (backend real, Etapa E)
#   debug  — mata portas, compila, inicia preview e abre página (para uso manual)

PORTAS="5199 5200 5201 5210 5211 5212 8780"
DIR="$(cd "$(dirname "$0")" && pwd)"
FRONTEND="$(cd "$DIR/../../frontend" && pwd)"

matar_portas() {
  lsof -ti:$(echo $PORTAS | tr ' ' ',') 2>/dev/null | xargs -r kill -9 2>/dev/null || true
  sleep 1
}

case "${1:-test}" in
  build)
    matar_portas
    cd "$FRONTEND" && npm run build
    ;;
  test)
    matar_portas
    cd "$DIR" && python3 testes-isolados.py
    ;;
  real)
    matar_portas
    cd "$DIR" && python3 testes-backend-real.py
    ;;
  debug)
    matar_portas
    cd "$FRONTEND" && npm run build >/dev/null 2>&1
    (cd "$FRONTEND" && npm run preview -- --port 5210 &)
    sleep 2
    echo "Preview em http://127.0.0.1:5210 — Ctrl+C para sair"
    wait
    ;;
  *)
    echo "Uso: $0 {build|test|real|debug}"
    exit 1
    ;;
esac
