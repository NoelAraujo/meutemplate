#!/usr/bin/env bash
# filepath: web/abrir.sh
# ============================================================================
# Sobe o servidor do editor e abre a página no navegador. Um comando só.
#
#   ./web/abrir.sh                 # porta 8765
#   ./web/abrir.sh 9000            # porta escolhida
#   ./web/abrir.sh --sem-abrir     # sobe o servidor e só imprime o endereço
#   ./web/abrir.sh --porta 9000 --sem-abrir
#
# O servidor fica em PRIMEIRO PLANO de propósito: Ctrl+C encerra e libera a
# porta. O navegador abre depois que o servidor responde 200 e depois que a
# rota das fontes responde 200 — abrir antes disso mostra a folha em Arial e
# parece defeito de CSS.
#
# Se a porta já estiver em uso, quem a ocupa é encerrado e o serve.py sobe de
# novo: assim o servidor é sempre o código atual, sempre na mesma porta (ver
# servidor/porta.sh para o porquê).
# ============================================================================

set -u

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/.." && pwd)"
SERVE="$AQUI/servidor/serve.py"
FONTE="fonts/texgyreheros-regular.otf"

PORTA=8765
ABRIR=1

# --- argumentos ------------------------------------------------------------
while [ $# -gt 0 ]; do
    case "$1" in
        --sem-abrir|--sem-navegador) ABRIR=0 ;;
        --porta) shift; PORTA="${1:-8765}" ;;
        -h|--help)
            sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'
            exit 0 ;;
        ''|*[!0-9]*) printf 'abrir.sh: argumento desconhecido: %s\n' "$1" >&2; exit 2 ;;
        *) PORTA="$1" ;;
    esac
    shift
done

vermelho() { printf '\033[31m%s\033[0m\n' "$*"; }
verde()    { printf '\033[32m%s\033[0m\n' "$*"; }
azul()     { printf '\033[34m%s\033[0m\n' "$*"; }

# --- utilidades ------------------------------------------------------------
# shellcheck source=servidor/porta.sh
. "$AQUI/servidor/porta.sh"

url_ok() {
    [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$1")" = "200" ]
}

abrir_navegador() {
    local url="$1"
    # Sem sessão gráfica (ssh, tty puro), abrir navegador não faz sentido.
    if [ -z "${DISPLAY:-}" ] && [ -z "${WAYLAND_DISPLAY:-}" ] && [ -z "${BROWSER:-}" ]; then
        return 1
    fi
    local cmd
    for cmd in "${BROWSER:-}" xdg-open gio sensible-browser x-www-browser firefox chromium chromium-browser google-chrome; do
        [ -n "$cmd" ] || continue
        command -v "$cmd" >/dev/null 2>&1 || continue
        if [ "$cmd" = "gio" ]; then
            gio open "$url" >/dev/null 2>&1 &
        else
            "$cmd" "$url" >/dev/null 2>&1 &
        fi
        return 0
    done
    return 1
}

# --- servidor --------------------------------------------------------------
if ! command -v python3 >/dev/null 2>&1; then
    vermelho 'abrir.sh: python3 não encontrado'
    exit 1
fi
if [ ! -f "$SERVE" ]; then
    vermelho "abrir.sh: $SERVE não existe"
    exit 1
fi

if ! liberar_porta "$PORTA"; then
    vermelho "abrir.sh: não consegui liberar a porta $PORTA"
    exit 1
fi

URL="http://127.0.0.1:$PORTA/"
PID=""
limpar() {
    if [ -n "$PID" ] && kill -0 "$PID" 2>/dev/null; then
        kill "$PID" 2>/dev/null
        wait "$PID" 2>/dev/null
    fi
}
# HUP também: fechar a janela do terminal manda SIGHUP, e sem isto o
# servidor ficaria órfão segurando a porta.
trap limpar EXIT INT TERM HUP

azul "abrir.sh: subindo o servidor na porta $PORTA"
python3 "$SERVE" "$PORTA" >/dev/null 2>&1 &
PID=$!

# Espera o servidor atender (até 5 s).
pronto=0
for _ in $(seq 1 25); do
    if url_ok "${URL}index.html"; then pronto=1; break; fi
    if ! kill -0 "$PID" 2>/dev/null; then
        vermelho "abrir.sh: o servidor morreu ao subir"
        exit 1
    fi
    sleep 0.2
done
if [ "$pronto" != "1" ]; then
    vermelho "abrir.sh: servidor não respondeu em $URL"
    exit 1
fi

# Fontes: sem esta rota o @font-face falha e a folha sai em Arial.
if url_ok "${URL}${FONTE}"; then
    verde "abrir.sh: servidor ok e fontes do livro ok"
else
    vermelho "abrir.sh: aviso: /$FONTE não respondeu 200 (a folha pode sair em Arial)"
fi

if [ "$ABRIR" = "1" ]; then
    if abrir_navegador "$URL"; then
        verde "abrir.sh: abrindo $URL"
    else
        azul "abrir.sh: sem navegador disponível, abra você mesmo:"
        printf '    %s\n' "$URL"
    fi
else
    printf 'abrir.sh: %s\n' "$URL"
fi

printf '\033[34m%s\033[0m\n' "abrir.sh: Ctrl+C encerra o servidor"
wait "$PID"
