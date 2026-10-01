# filepath: web/servidor/porta.sh
# ============================================================================
# `liberar_porta PORTA`: encerra quem estiver escutando na porta, para o
# abrir.sh e o check.sh subirem o serve.py ATUAL sempre na mesma porta.
#
# Por que matar em vez de reaproveitar: um serve.py que já estava rodando é o
# código de quando ele subiu. Reaproveitá-lo faz rotas novas (salvar projeto,
# exportar LaTeX) responderem 404 sem explicação. E trocar de porta muda a
# origem da página, o que esconde o documento guardado no localStorage.
#
# Usado com `source`; não é para rodar sozinho.
# ============================================================================

# PIDs escutando em TCP na porta $1 (um por linha; vazio se ninguém).
pids_na_porta() {
    if command -v ss >/dev/null 2>&1; then
        ss -Hltnp "sport = :$1" 2>/dev/null | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u
    elif command -v lsof >/dev/null 2>&1; then
        lsof -t -iTCP:"$1" -sTCP:LISTEN 2>/dev/null | sort -u
    fi
}

# 0 = alguém atendendo em 127.0.0.1:$1
porta_em_uso() {
    python3 - "$1" <<'PY'
import socket, sys
s = socket.socket()
s.settimeout(0.3)
sys.exit(0 if s.connect_ex(('127.0.0.1', int(sys.argv[1]))) == 0 else 1)
PY
}

# Encerra quem usa a porta: TERM, e KILL se não sair em 3 s.
# Devolve 1 se a porta continuar ocupada (processo de outro usuário, por exemplo).
liberar_porta() {
    local porta="$1" pids pid
    porta_em_uso "$porta" || return 0
    pids="$(pids_na_porta "$porta")"
    if [ -z "$pids" ]; then
        printf 'porta %s ocupada por um processo que não consigo ver (de outro usuário?).\n' "$porta" >&2
        return 1
    fi
    for pid in $pids; do
        printf 'porta %s: encerrando PID %s (%s)\n' "$porta" "$pid" "$(ps -o args= -p "$pid" 2>/dev/null)"
        kill "$pid" 2>/dev/null
    done
    for _ in $(seq 1 15); do
        porta_em_uso "$porta" || return 0
        sleep 0.2
    done
    for pid in $pids; do kill -9 "$pid" 2>/dev/null; done
    sleep 0.3
    if porta_em_uso "$porta"; then
        printf 'porta %s continua ocupada depois de kill -9.\n' "$porta" >&2
        return 1
    fi
}
