#!/usr/bin/env bash
# filepath: web/scripts/abrir.sh
# ============================================================================
# Sobe a API e o frontend Svelte e abre a página no navegador. Um comando só.
#
#   ./web/scripts/abrir.sh                 # API :8765, editor :5200
#   ./web/scripts/abrir.sh 9000            # porta escolhida
#   ./web/scripts/abrir.sh --sem-abrir     # sobe o servidor e só imprime o endereço
#   ./web/scripts/abrir.sh --porta 9000 --sem-abrir
#
# Os servidores ficam em PRIMEIRO PLANO: Ctrl+C encerra os processos iniciados.
#
# Se a porta já estiver em uso, quem a ocupa é encerrado e o serve.py sobe de
# novo: assim o servidor é sempre o código atual, sempre na mesma porta (ver
# backend/porta.sh para o porquê).
# ============================================================================

set -u

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/.." && pwd)"
SERVE="$RAIZ/backend/serve.py"
FONTE="fonts/texgyreheros-regular.otf"
SINALIZADOR="$RAIZ/backend/realtime/cola/sinalizador.mjs"

PORTA=8765
PORTA_SINALIZADOR="${SINALIZADOR_PORTA:-8766}"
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
# shellcheck source=backend/porta.sh
. "$RAIZ/backend/porta.sh"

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

URL="http://127.0.0.1:5200/"
URL_API="http://127.0.0.1:$PORTA/api/status"
PID=""
PID_SINALIZADOR=""
PID_FRONTEND=""
limpar() {
    for processo in "$PID_FRONTEND" "$PID" "$PID_SINALIZADOR"; do
        if [ -n "$processo" ] && kill -0 "$processo" 2>/dev/null; then
            kill "$processo" 2>/dev/null
            wait "$processo" 2>/dev/null
        fi
    done
}
# HUP também: fechar a janela do terminal manda SIGHUP, e sem isto o
# servidor ficaria órfão segurando a porta.
trap limpar EXIT INT TERM HUP

azul "abrir.sh: subindo o servidor na porta $PORTA"
python3 "$SERVE" "$PORTA" >/dev/null 2>&1 &
PID=$!

# Espera a API atender (até 5 s).
pronto=0
for _ in $(seq 1 25); do
    if url_ok "$URL_API"; then pronto=1; break; fi
    if ! kill -0 "$PID" 2>/dev/null; then
        vermelho "abrir.sh: o servidor morreu ao subir"
        exit 1
    fi
    sleep 0.2
done
if [ "$pronto" != "1" ]; then
    vermelho "abrir.sh: API não respondeu em http://127.0.0.1:$PORTA"
    exit 1
fi

# O editor agora é servido pelo Vite. A API continua no servidor Python acima.
if ! command -v node >/dev/null 2>&1; then
    vermelho 'abrir.sh: Node.js é necessário para iniciar o frontend Svelte'
    exit 1
fi
if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "$URL")" = "200" ]; then
    verde 'abrir.sh: frontend Svelte já ativo em :5200'
else
    azul 'abrir.sh: subindo frontend Svelte em :5200'
    (
        cd "$RAIZ/frontend" || exit 1
        VITE_BACKEND_URL="http://127.0.0.1:$PORTA" SINALIZADOR_PORTA="$PORTA_SINALIZADOR" \
            node dev-com-colaboracao.mjs dev --strictPort
    ) >/dev/null 2>&1 &
    PID_FRONTEND=$!
    frontend_pronto=0
    for _ in $(seq 1 50); do
        if url_ok "$URL"; then frontend_pronto=1; break; fi
        if ! kill -0 "$PID_FRONTEND" 2>/dev/null; then
            vermelho 'abrir.sh: frontend Svelte encerrou ao subir'
            exit 1
        fi
        sleep 0.2
    done
    if [ "$frontend_pronto" != "1" ]; then
        vermelho "abrir.sh: frontend não respondeu em $URL"
        exit 1
    fi
fi

# O editor local usa um sinalizador WebSocket separado. Reaproveita um
# sinalizador saudável já ativo; caso contrário, sobe um junto com o site.
URL_SINALIZADOR="http://127.0.0.1:$PORTA_SINALIZADOR/health"
if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "$URL_SINALIZADOR")" = "200" ]; then
    verde "abrir.sh: sinalizador local já ativo em 127.0.0.1:$PORTA_SINALIZADOR"
else
    if ! liberar_porta "$PORTA_SINALIZADOR"; then
        vermelho "abrir.sh: não consegui liberar a porta do sinalizador $PORTA_SINALIZADOR"
        exit 1
    fi
    if ! command -v node >/dev/null 2>&1; then
        vermelho 'abrir.sh: Node.js é necessário para iniciar a colaboração local'
        exit 1
    fi
    azul "abrir.sh: subindo o sinalizador local na porta $PORTA_SINALIZADOR"
    node "$SINALIZADOR" "$PORTA_SINALIZADOR" >/dev/null 2>&1 &
    PID_SINALIZADOR=$!
    sinalizador_pronto=0
    for _ in $(seq 1 25); do
        if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 1 "$URL_SINALIZADOR")" = "200" ]; then
            sinalizador_pronto=1
            break
        fi
        if ! kill -0 "$PID_SINALIZADOR" 2>/dev/null; then
            vermelho "abrir.sh: o sinalizador encerrou ao subir na porta $PORTA_SINALIZADOR"
            exit 1
        fi
        sleep 0.2
    done
    if [ "$sinalizador_pronto" != "1" ]; then
        vermelho "abrir.sh: sinalizador não respondeu em $URL_SINALIZADOR"
        exit 1
    fi
    verde "abrir.sh: sinalizador de colaboração ok em ws://127.0.0.1:$PORTA_SINALIZADOR"
fi

# Fontes: sem esta rota o @font-face falha e a folha sai em Arial.
if url_ok "http://127.0.0.1:5200/${FONTE}"; then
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

printf '\033[34m%s\033[0m\n' "abrir.sh: Ctrl+C encerra os servidores locais"
wait "$PID_FRONTEND" 2>/dev/null || wait "$PID"
