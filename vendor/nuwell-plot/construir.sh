#!/bin/sh
# filepath: web/vendor/nuwell-plot/construir.sh
# ============================================================================
# Regera `motor.mjs` — o bundle autocontido do motor de figuras do nuwell.
#
# Por que existe: o app não tem bundler nem importmap (mesma regra que fez
# nascer o `vendor/cola/construir.sh`). As fontes do nuwell são TypeScript com
# imports nus (`mathjs`, `nerdamer`, `plotly.js-dist-min`), que o navegador não
# resolve sozinho. Então o bundle é gerado uma vez e commitado; o app carrega
# `motor.mjs` como qualquer outro arquivo de `vendor/`.
#
# Este é o SEGUNDO ponto do projeto que usa npm — e, como o primeiro, só para
# GERAR o artefato, num diretório temporário. Nada de `node_modules/` dentro de
# `web/`.
#
# Versões fixadas: subir qualquer uma invalida as provas registradas em
# `README.md`. Se subir, refaça as provas antes de commitar.
#
# Uso:
#     ./web/vendor/nuwell-plot/construir.sh
# ============================================================================
set -e

AQUI=$(cd "$(dirname "$0")" && pwd)
DESTINO="$AQUI/motor.mjs"

if ! command -v npm >/dev/null 2>&1; then
    echo "construir.sh: preciso de npm para gerar o bundle (só para gerar)." >&2
    exit 1
fi

# As fontes copiadas do nuwell e o adaptador (o único arquivo escrito à mão).
for obrigatorio in "$AQUI/origem/lib/math/math-engine/plot-engine.js" \
                   "$AQUI/adaptador/entrada.mjs"; do
    if [ ! -f "$obrigatorio" ]; then
        echo "construir.sh: falta $obrigatorio" >&2
        exit 1
    fi
done

# As fontes de `origem/` são cópias VERBATIM (as adaptações moram todas no
# adaptador): conferir o registro antes de bundlar evita gerar o motor a partir
# de uma árvore editada por engano. `origem.sha256` cobre os 53 arquivos,
# inclusive os 7 do motor de canvas.
if ! ( cd "$AQUI" && sha256sum -c --quiet origem.sha256 ); then
    echo "construir.sh: origem/ divergiu de origem.sha256 — recopie as fontes do nuwell" >&2
    echo "             ou, se a mudança é intencional, regrave o registro com:" >&2
    echo "             (cd vendor/nuwell-plot && find origem -type f -print0 | sort -z | xargs -0 sha256sum > origem.sha256)" >&2
    exit 1
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
cd "$TMP"

printf '{ "name": "nuwell-plot-build", "private": true, "type": "module" }\n' > package.json

echo "construir.sh: instalando as dependências fixadas em $TMP"
npm i --silent --no-fund --no-audit \
    plotly.js-dist-min@3.6.0 mathjs@15.2.0 nerdamer@1.1.13 esbuild@0.27.7

# O build acontece FORA de web/ de propósito: assim os imports nus resolvem no
# node_modules temporário sem sujar a pasta do app.
mkdir -p src
cp -R "$AQUI/origem" src/origem
cp -R "$AQUI/adaptador" src/adaptador

echo "construir.sh: bundlando o motor.mjs"
./node_modules/.bin/esbuild src/adaptador/entrada.mjs \
    --bundle --format=esm --platform=browser --minify \
    --outfile="$DESTINO" --log-level=warning

# 1) O artefato tem de ser AUTOCONTIDO: nenhum import/export ... from sobra no
#    corpo. Se sobrar, o navegador tenta buscar um pacote que não existe.
if grep -qE '^\s*(import|export [^;]* from) ' "$DESTINO"; then
    echo "construir.sh: o motor.mjs saiu com import nu — não está autocontido." >&2
    exit 1
fi

# 2) O artefato tem de CARREGAR e CLASSIFICAR. Node não tem DOM: se o motor
#    dependesse de `document` no carregamento, isto falharia aqui — e falharia
#    no navegador antes de qualquer figura.
node --input-type=module -e "
import('$DESTINO').then((motor) => {
    const prova = motor.opcoesDaEquacao('y = x^2');
    const ids = prova.opcoes.map((o) => o.id);
    if (!ids.includes('explicit_2d')) throw new Error('y = x^2 nao classificou: ' + ids);
    const nada = motor.opcoesDaEquacao('x = 3');
    if (nada.opcoes.length) throw new Error('x = 3 devia ficar sem opcao');
    if (!nada.motivo) throw new Error('x = 3 devia trazer motivo');
    if (typeof motor.desenharFigura !== 'function') throw new Error('sem desenharFigura');
    // O motor de CANVAS do campo vetorial tem de estar NESTE bundle, e a parte
    // pura dele (candidato -> spec) tem de rodar sem DOM: e o que prova que as
    // fontes de vector-field/ e ode-field/ entraram no fecho.
    if (typeof motor.criarCampoVetorial !== 'function') throw new Error('sem criarCampoVetorial');
    const campo = motor.campoVetorialDoCandidato({ type: 'vector_field_2d', exprs: ['y', '-x'], vars: ['x', 'y'] });
    if (campo.error) throw new Error('campo vetorial recusou o candidato: ' + campo.error);
    if (Math.abs(campo.spec.fnP(2, 3) - 3) > 1e-9) throw new Error('P(y,-x) em (2,3) devia ser 3');
    if (Math.abs(campo.spec.fnQ(2, 3) + 2) > 1e-9) throw new Error('Q(y,-x) em (2,3) devia ser -2');
    if (!(motor.MAX_DOMAIN > motor.MIN_DOMAIN)) throw new Error('MIN/MAX_DOMAIN nao exportados');
    console.log('construir.sh: ok — motor.mjs carrega, classifica, explica a recusa e traz o campo vetorial');
})"

echo "construir.sh: gerado $DESTINO ($(wc -c < "$DESTINO") bytes)"
