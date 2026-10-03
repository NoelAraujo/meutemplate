#!/bin/sh
# filepath: web/vendor/cola/construir.sh
# ============================================================================
# Regera os dois artefatos desta pasta:
#   cola.mjs — bundle de yjs + y-webrtc + y-indexeddb (navegador e testes Node)
#   ws.cjs   — o `ws` para o servidor de sinalização (Node)
#
# Por que existe: nem o `y-webrtc` nem o `y-indexeddb` publicam ESM de navegador
# (só `.cjs` e `src/` com imports nus), e o projeto não tem bundler nem
# importmap. Então os bundles são gerados uma vez e commitados, e o app carrega
# o arquivo como qualquer outro de `vendor/`. Ver o README.md desta pasta.
#
# Este é o ÚNICO ponto do projeto que usa npm — e só para gerar os artefatos.
# A instalação acontece num diretório temporário, nunca dentro de `web/`, para
# não contaminar a regra "sem npm" do app e do servidor.
#
# Versões fixadas de propósito: subir qualquer uma delas invalida as medições
# registradas em docs/YJS-PROTOTIPO-CHECKLIST.md. Se subir, refaça as provas.
# ============================================================================
set -e

RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
DESTINO_COLA="$RAIZ/vendor/cola/cola.mjs"
DESTINO_WS="$RAIZ/vendor/cola/ws.cjs"

if ! command -v npm >/dev/null 2>&1; then
    echo "construir.sh: preciso de npm para gerar o bundle (só para gerar)." >&2
    exit 1
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
cd "$TMP"

printf '{ "name": "cola-build", "private": true, "type": "module" }\n' > package.json

echo "construir.sh: instalando as dependências fixadas em $TMP"
# O `ws` entra explícito ainda que já venha na árvore do y-webrtc: assim a
# versão do artefato é fixada aqui, e não herdada de dependência transitiva.
npm i --silent --no-fund --no-audit \
    yjs@13.6.33 y-webrtc@10.3.0 y-indexeddb@9.0.12 ws@8.22.0 esbuild@0.28.2

# As três coisas que o protótipo usa. `Y` sai como namespace para o app poder
# pedir `Y.Doc`, `Y.Map`, `Y.encodeStateAsUpdate` etc. do mesmo artefato.
cat > entrada.js <<'JS'
export * as Y from 'yjs';
export { WebrtcProvider } from 'y-webrtc';
export { IndexeddbPersistence } from 'y-indexeddb';
JS

echo "construir.sh: bundlando o cola.mjs (navegador + Node)"
./node_modules/.bin/esbuild entrada.js \
    --bundle --format=esm --platform=browser \
    --outfile="$DESTINO_COLA" --log-level=warning

# O sinalizador roda no Node e usa `ws`. Sai em CJS porque o esbuild não converte
# o `require` dinâmico do ws para ESM ("Dynamic require of events is not
# supported"); o Node importa nomeado de CJS sem problema — é o que
# servidor/cola/sinalizador.mjs faz.
cat > entrada-ws.js <<'JS'
export { WebSocket, WebSocketServer } from 'ws';
JS

echo "construir.sh: bundlando o ws.cjs (Node)"
./node_modules/.bin/esbuild entrada-ws.js \
    --bundle --format=cjs --platform=node \
    --external:bufferutil --external:utf-8-validate \
    --outfile="$DESTINO_WS" --log-level=warning

# Verificação: o cola.mjs tem de ser autocontido (nenhum import no corpo), e os
# dois artefatos têm de carregar no Node — é o que garante uma instância só de
# yjs e o sinalizador rodando sem npm.
if grep -qE '^\s*(import|export .* from) ' "$DESTINO_COLA"; then
    echo "construir.sh: o cola.mjs saiu com import — não está autocontido." >&2
    exit 1
fi
node --input-type=module -e "
Promise.all([import('$DESTINO_COLA'), import('$DESTINO_WS')]).then(([cola, ws]) => {
    if (typeof cola.Y?.Doc !== 'function') throw new Error('cola.mjs sem Y.Doc');
    if (typeof cola.WebrtcProvider !== 'function') throw new Error('cola.mjs sem WebrtcProvider');
    if (typeof cola.IndexeddbPersistence !== 'function') throw new Error('cola.mjs sem IndexeddbPersistence');
    if (typeof ws.WebSocketServer !== 'function') throw new Error('ws.cjs sem WebSocketServer');
    if (typeof ws.WebSocket !== 'function') throw new Error('ws.cjs sem WebSocket');
    console.log('construir.sh: ok — cola.mjs e ws.cjs carregam e exportam o esperado');
})"

echo "construir.sh: gerados $DESTINO_COLA e $DESTINO_WS"
