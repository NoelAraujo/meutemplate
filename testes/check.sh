#!/usr/bin/env bash
# filepath: web/testes/check.sh
# Verificações estáticas do protótipo. Rodar antes de abrir no navegador:
#
#   ./web/testes/check.sh
#
# Falha (exit != 0) se qualquer item abaixo reprovar:
#   1. Sintaxe: node --check em cada .js do web/
#   2. Imports: cada `import "x"` resolve para um arquivo existente
#   3. HTML: cada <script src="..."> e <link href="..."> aponta para arquivo
#   4. Render: sobe um servidor local (com anti-cache) e verifica que cada
#              rota crítica é 200 E que cada arquivo é o mesmo do disco
#              (mesmo sha256) — pega bug de "navegador pegando cache antigo"
#
# O item 4 sobe um serve.py próprio em PORT (padrão 8765). Quem estiver na
# porta é encerrado antes: testar contra um servidor que já rodava seria
# testar o código de quando ele subiu, não o do disco (ver backend/porta.sh).

set -u

cd "$(dirname "$0")/../.."
ROOT="$(pwd)"
WEB="$ROOT/web"
PORT="${PORT:-8765}"
# shellcheck source=../backend/porta.sh
. "$WEB/backend/porta.sh"

red()   { printf '\033[31m%s\033[0m\n' "$*"; }
green() { printf '\033[32m%s\033[0m\n' "$*"; }
blue()  { printf '\033[34m%s\033[0m\n' "$*"; }
fail=0

# 1) sintaxe -------------------------------------------------------------
# ATENÇÃO: `node --check arquivo.js` parseia como CommonJS e É CEGO para erros
# de ESM. Verificado: um state.js corrompido passava em verde como .js e
# falhava como .mjs (mesmos bytes). O navegador carrega os arquivos como
# MÓDULOS, então checamos com cópias .mjs — única forma fiel sem navegador.
#
# Os `.mjs` JÁ são módulos para o Node: vão direto, sem cópia. Antes desta
# linha eles não eram checados por ninguém, e `src/ui/figura-plot.mjs` e o
# motor vendorizado (`vendor/nuwell-plot/motor.mjs`) só apareceriam quebrados
# dentro do navegador.
blue "[1/4] Sintaxe JavaScript (parse ESM, como o navegador)"
TMPD=$(mktemp -d)
for f in $(find web -name '*.js' | sort); do
    cp "$f" "$TMPD/check.mjs"
    if out=$(node --check "$TMPD/check.mjs" 2>&1); then
        echo "  ok    $f"
    else
        red "  FAIL  $f"
        echo "$out" | sed 's/^/    /' | head -8
        fail=1
    fi
done
for f in $(find web -name '*.mjs' | sort); do
    if out=$(node --check "$f" 2>&1); then
        echo "  ok    $f"
    else
        red "  FAIL  $f"
        echo "$out" | sed 's/^/    /' | head -8
        fail=1
    fi
done
rm -rf "$TMPD"
[ $fail -eq 0 ] && green "  todos os .js e .mjs parseiam como ESM"
# Testes de unidade: todo *.test.mjs do web/ roda. A descoberta é automática de
# propósito — assim acrescentar um teste não exige editar este arquivo, e dois
# trabalhos em paralelo não brigam por ele.
for t in $(find "$WEB" -name '*.test.mjs' | sort); do
    if out=$(node "$t" 2>&1); then
        echo "  ok    $t"
    else
        red "  FAIL  $t"
        echo "$out" | sed 's/^/    /' | tail -25
        fail=1
    fi
done

# 2) imports -------------------------------------------------------------
blue "[2/4] Imports resolvem para arquivos existentes"
if ! python3 "$WEB/testes/check-imports.py"; then
    fail=1
fi

# 3) HTML ----------------------------------------------------------------
blue "[3/4] <script src=> e <link href=> existem"
python3 "$WEB/testes/check-html.py" || fail=1

# 4) servidor de fumaça + anti-cache --------------------------------------
blue "[4/4] Smoke test: servidor anti-cache + sha256 disco == sha256 servido"
PID=
ENCERRADO=
cleanup() {
    [ -n "$PID" ] && kill "$PID" 2>/dev/null
    [ -n "$ENCERRADO" ] && blue "  (o servidor que estava na porta $PORT foi encerrado; rode ./web/scripts/abrir.sh para voltar a editar)"
}
trap cleanup EXIT

if porta_em_uso "$PORT"; then
    ENCERRADO=1
    liberar_porta "$PORT" || { red "  FAIL  não consegui liberar a porta $PORT"; exit 1; }
fi

# serve.py manda Cache-Control: no-store em todas as respostas. É o que
# mata o bug de "navegador serviu versão antiga".
python3 "$WEB/backend/serve.py" "$PORT" >/dev/null 2>&1 &
PID=$!
# Aguarda o servidor estar pronto (até 3 s)
ready=
for _ in 1 2 3 4 5 6; do
    curl -s -o /dev/null "http://127.0.0.1:$PORT/" && { ready=1; break; }
    sleep 0.5
done
if [ -z "$ready" ]; then
    red "  FAIL  servidor não subiu em http://127.0.0.1:$PORT"
    fail=1
fi

# Confirma cabeçalho anti-cache em pelo menos uma rota
hdr=$(curl -sI "http://127.0.0.1:$PORT/index.html" | grep -i '^Cache-Control:' || true)
if echo "$hdr" | grep -qi 'no-store'; then
    echo "  ok    Cache-Control: no-store presente"
else
    red "  FAIL  servidor não está enviando Cache-Control: no-store"
    echo "    cabeçalho recebido: ${hdr:-<vazio>}"
    fail=1
fi

# Confirma que o que o servidor entrega tem o MESMO SHA256 do disco.
# Sem isso, o navegador pode estar lendo de cache e o navegador pode estar
# reportando um erro de sintaxe de uma versão antiga.
ROUTES=("index.html" "css/artbook.css" "css/ui.css" \
        "src/app.js" "src/bancada.js" "src/bancada.mjs" \
        "src/state.js" "src/paginar.js" "src/esc.js" "src/exportar.js" "src/projeto.mjs" \
        "src/ui/palette.js" "src/ui/listas.js" "src/ui/inspetor.js" "src/ui/persistencia.mjs" \
        "src/inline.js" "src/exemplo.js" "src/editar.js" "src/matematica.js" "src/formatar.js" \
        "src/math/figuras.js" "src/math/figuras-campo.mjs" "src/ui/figura-controles.mjs" "src/ui/figura-plot.mjs" \
        "src/blocks/registry.js" \
        "vendor/mathlive/mathlive.mjs" "vendor/mathlive/mathlive-static.css" \
        "vendor/sortable/sortable.esm.js" \
        "vendor/mathlive/fonts/KaTeX_Main-Regular.woff2" \
        "vendor/cola/cola.mjs" \
        "vendor/nuwell-plot/motor.mjs" \
        "testes/check-imports.py" "testes/check-html.py" "testes/check-figura.py" \
        "testes/motor.html")

# Content-Type esperado por extensão. O sha256 igual NÃO diz nada sobre isto:
# um `.mjs` servido como text/plain mantém o laço abaixo verde, enquanto o
# Chrome recusa o módulo ("Expected a JavaScript-or-Wasm module script but the
# server responded with a MIME type of \"text/plain\"") — verificado. O MIME de
# `.mjs` neste servidor vem do `mimetypes` do Python, não de código do projeto,
# então conferir é a única forma de não depender da versão do interpretador.
tipo_esperado() {
    case "$1" in
        *.mjs|*.js) echo 'javascript' ;;
        *.css)      echo 'text/css' ;;
        *.html)     echo 'text/html' ;;
        *)          echo '' ;;
    esac
}

caminho_disco() {
    local r="$1"
    if [[ "$r" == testes/* ]]; then
        echo "$WEB/$r"
    else
        echo "$WEB/frontend/$r"
    fi
}

for r in "${ROUTES[@]}"; do
    disk_hash=$(sha256sum "$(caminho_disco "$r")" 2>/dev/null | awk '{print $1}')
    wire_hash=$(curl -s "http://127.0.0.1:$PORT/$r" | sha256sum | awk '{print $1}')
    code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/$r")
    esperado=$(tipo_esperado "$r")
    tipo=$(curl -sI "http://127.0.0.1:$PORT/$r" | grep -i '^Content-Type:' | tr -d '\r' | cut -d' ' -f2-)
    if [ "$code" != "200" ] || [ "$disk_hash" != "$wire_hash" ]; then
        red "  FAIL  /$r → HTTP $code, disco=$disk_hash servido=$wire_hash"
        fail=1
    elif [ -n "$esperado" ] && ! printf '%s' "$tipo" | grep -qi "$esperado"; then
        red "  FAIL  /$r → Content-Type '$tipo', esperado '$esperado'"
        fail=1
    else
        echo "  ok    /$r → 200, sha256 bate${esperado:+, $tipo}"
    fi
done

# As fontes do livro são uma cópia fiel versionada em web/frontend/fonts/ (ver o README
# de lá). Duas checagens, e a segunda é a que importa a longo prazo:
#   1. o servidor entrega o arquivo — se falhar, o @font-face não carrega e a
#      folha sai em Arial;
#   2. o que ele entrega é IDÊNTICO ao original do projeto LaTeX em ../fonts/.
#      Sem esta segunda, editar um lado e esquecer o outro deixaria o PDF com
#      uma fonte e a tela com outra, em silêncio.
for fonte in texgyreheros-regular texgyreheros-bold texgyreheros-italic texgyreheros-bolditalic; do
    rel="fonts/$fonte.otf"
    code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/$rel")
    original=$(sha256sum "$ROOT/$rel" 2>/dev/null | awk '{print $1}')
    copia=$(sha256sum "$WEB/frontend/$rel" 2>/dev/null | awk '{print $1}')
    servido=$(curl -s "http://127.0.0.1:$PORT/$rel" | sha256sum | awk '{print $1}')
    if [ "$code" != "200" ]; then
        red "  FAIL  /$rel → HTTP $code (o @font-face não carrega; a folha sai em Arial)"
        fail=1
    elif [ "$servido" != "$copia" ]; then
        red "  FAIL  /$rel → servido difere de web/frontend/$rel (disco=$copia servido=$servido)"
        fail=1
    elif [ -z "$original" ]; then
        echo "  ok    /$rel → 200, sha256 bate (sem o projeto LaTeX ao lado para comparar)"
    elif [ "$copia" != "$original" ]; then
        red "  FAIL  /$rel → a cópia DIVERGE do original em ../fonts/"
        red "        copia=$copia"
        red "        original=$original"
        red "        recopie com: cp -p fonts/*.otf web/frontend/fonts/"
        fail=1
    else
        echo "  ok    /$rel → 200, sha256 bate com o original LaTeX"
    fi
done

if ! python3 "$WEB/testes/check-upload.py" "$PORT"; then
    red "  FAIL  envio de imagem"
    fail=1
fi

if ! python3 "$WEB/testes/check-projetos.py" "$PORT"; then
    red "  FAIL  projetos em disco"
    fail=1
fi

# Convergência em dois navegadores — é o aceite do bloco 1 do protótipo
# colaborativo (docs/YJS-PROTOTIPO-CHECKLIST.md): dois contexts isolados
# entram na mesma sala, sincronizam por WebRTC, divergem ao desconectar e
# reconvergem, e recarregam sem duplicar.
#
# Precisa de Playwright e de um Chromium. Quando faltam, AVISA e pula em vez de
# reprovar: o portão estático acima é o que tem de rodar em qualquer máquina, e
# é pela mesma razão que o `retrato-app.py` é manual.
if python3 -c 'import playwright' >/dev/null 2>&1 && [ -x /usr/bin/chromium-browser ]; then
    LOG_COLA=$(mktemp)
    if timeout 300 python3 "$WEB/testes/cola-navegador.py" > "$LOG_COLA" 2>&1; then
        echo "  ok    dois navegadores convergem (testes/cola-navegador.py)"
    else
        red "  FAIL  dois navegadores NÃO convergiram"
        sed 's/^/    /' "$LOG_COLA" | tail -25
        fail=1
    fi
    rm -f "$LOG_COLA"
else
    echo "  aviso  Playwright ou Chromium ausente: pulei o teste de dois navegadores"
fi

# A prova do CAMPO VETORIAL 2D — o motor de CANVAS, que não é Plotly e por isso
# não é coberto pelo check-figura.py: painel pelo esquema da view, as duas
# camadas desenhando, a animação, as opções chegando ao motor, a barra de Espaço
# preservada para a folha, a coluna de notas sem corte de rótulo e o PNG da
# exportação. Mesmas dependências do teste acima; quando faltam, AVISA e pula.
if python3 -c 'import playwright' >/dev/null 2>&1 && [ -x /usr/bin/chromium-browser ]; then
    LOG_CAMPO=$(mktemp)
    if timeout 300 python3 "$WEB/testes/check-campo.py" > "$LOG_CAMPO" 2>&1; then
        echo "  ok    campo vetorial 2D no canvas (testes/check-campo.py)"
    else
        red "  FAIL  campo vetorial 2D REPROVADO"
        sed 's/^/    /' "$LOG_CAMPO" | tail -25
        fail=1
    fi
    rm -f "$LOG_CAMPO"
else
    echo "  aviso  Playwright ou Chromium ausente: pulei a prova do campo vetorial"
fi

# A prova do RODAPÉ DE NOTAS nas duas composições: no pé da mancha (dentro das
# margens), filete de 5 cm do ABNT no perfil acadêmico (o material do ITA não
# trata do assunto) e badge com o vão da classe. Mede a folha de verdade; quando
# faltam as dependências, AVISA e pula.
if python3 -c 'import playwright' >/dev/null 2>&1 && [ -x /usr/bin/chromium-browser ]; then
    LOG_RODAPE=$(mktemp)
    if timeout 300 python3 "$WEB/testes/check-rodape.py" > "$LOG_RODAPE" 2>&1; then
        echo "  ok    rodapé de notas no pé da mancha (testes/check-rodape.py)"
    else
        red "  FAIL  rodapé de notas REPROVADO"
        sed 's/^/    /' "$LOG_RODAPE" | tail -25
        fail=1
    fi
    rm -f "$LOG_RODAPE"
else
    echo "  aviso  Playwright ou Chromium ausente: pulei a prova do rodapé de notas"
fi

# O .tex exportado compilando com o artbook.cls do próprio pacote: é a única
# prova de que o que o editor gera é LaTeX que o xelatex aceita (os outros testes
# conferem o TEXTO gerado, não o PDF). Pula com aviso quando não há xelatex.
LOG_LATEX=$(mktemp)
if timeout 600 python3 "$WEB/testes/check-latex.py" > "$LOG_LATEX" 2>&1; then
    echo "  ok    o .tex de TODOS os blocos compila com o artbook.cls (xelatex)"
else
    red "  FAIL  LaTeX exportado NÃO compila"
    sed 's/^/    /' "$LOG_LATEX" | tail -20
    fail=1
fi
rm -f "$LOG_LATEX"

# O pacote LaTeX POR PERFIL: `/api/exportar` chamado para os sete perfis, com o
# zip aberto e conferido (classe certa, adaptadores, licença, README). O
# `check-latex.py` acima prova o ARTBOOK com todos os blocos; este prova que cada
# perfil leva a classe dele.
if ! python3 "$WEB/testes/check-exportacao-perfil.py"; then
    red "  FAIL  pacote LaTeX por perfil"
    fail=1
fi

# E o pacote de cada perfil COMPILANDO com a classe vendorizada (motor + bibtex).
# Pula com aviso quando não há TeX Live na máquina.
if command -v pdflatex >/dev/null 2>&1; then
    LOG_PACOTES=$(mktemp)
    if timeout 900 python3 "$WEB/testes/conferir-pacotes-latex.py" > "$LOG_PACOTES" 2>&1; then
        echo "  ok    o pacote dos SETE perfis compila (testes/conferir-pacotes-latex.py)"
    else
        red "  FAIL  o pacote de algum perfil NÃO compila"
        sed 's/^/    /' "$LOG_PACOTES" | tail -20
        fail=1
    fi
    rm -f "$LOG_PACOTES"
else
    echo "  aviso  pdflatex ausente: pulei a compilação por perfil"
fi

if [ $fail -eq 0 ]; then
    green "OK: todas as verificações passaram."
    exit 0
else
    red "FALHOU: veja os itens acima."
    exit 1
fi
