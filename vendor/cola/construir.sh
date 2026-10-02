#!/bin/sh
# filepath: web/vendor/cola/construir.sh
# ============================================================================
# Regera `vendor/cola/cola.mjs` — o bundle de yjs + y-webrtc + y-indexeddb.
#
# Por que existe: nem o `y-webrtc` nem o `y-indexeddb` publicam ESM de navegador
# (só `.cjs` e `src/` com imports nus), e o projeto não tem bundler nem
# importmap. Então o bundle é gerado uma vez e commitado, e o app carrega o
# arquivo como qualquer outro de `vendor/`. Ver o README.md desta pasta.
#
# Este é o ÚNICO ponto do projeto que usa npm — e só para gerar o artefato.
# A instalação acontece num diretório temporário, nunca dentro de `web/`, para
# não contaminar a regra "sem npm" do app e do servidor.
#
# Versões fixadas de propósito: subir qualquer uma delas invalida as medições
# registradas em docs/YJS-PROTOTIPO-CHECKLIST.md. Se subir, refaça as provas.
# ============================================================================
set -e

RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
DESTINO="$RAIZ/vendor/cola/cola.mjs"

if ! command -v npm >/dev/null 2>&1; then
    echo "construir.sh: preciso de npm para gerar o bundle (só para gerar)." >&2
    exit 1
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
cd "$TMP"

printf '{ "name": "cola-build", "private": true, "type": "module" }\n' > package.json

echo "construir.sh: instalando as dependências fixadas em $TMP"
npm i --silent --no-fund --no-audit \
    yjs@13.6.33 y-webrtc@10.3.0 y-indexeddb@9.0.12 esbuild@0.28.2

# As três coisas que o protótipo usa. `Y` sai como namespace para o app poder
# pedir `Y.Doc`, `Y.Map`, `Y.encodeStateAsUpdate` etc. do mesmo artefato.
cat > entrada.js <<'JS'
export * as Y from 'yjs';
export { WebrtcProvider } from 'y-webrtc';
export { IndexeddbPersistence } from 'y-indexeddb';
JS

echo "construir.sh: bundlando"
./node_modules/.bin/esbuild entrada.js \
    --bundle --format=esm --platform=browser \
    --outfile="$DESTINO" --log-level=warning

# Verificação: o artefato tem de ser autocontido (nenhum import no corpo) e o
# Node tem de conseguir importá-lo — é o que garante uma instância só de yjs.
if grep -qE '^\s*(import|export .* from) ' "$DESTINO"; then
    echo "construir.sh: o bundle saiu com import — não está autocontido." >&2
    exit 1
fi
node --input-type=module -e "
import('$DESTINO').then(m => {
    if (typeof m.Y?.Doc !== 'function') throw new Error('sem Y.Doc');
    if (typeof m.WebrtcProvider !== 'function') throw new Error('sem WebrtcProvider');
    if (typeof m.IndexeddbPersistence !== 'function') throw new Error('sem IndexeddbPersistence');
    console.log('construir.sh: ok — Y.Doc, WebrtcProvider e IndexeddbPersistence no lugar');
})"

echo "construir.sh: gerado $DESTINO"
