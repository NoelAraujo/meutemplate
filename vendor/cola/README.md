# vendor/cola/ — o bundle da edição colaborativa

Um único artefato ESM com o que o protótipo precisa para sincronizar: `yjs` (o
CRDT), `y-webrtc` (o transporte P2P) e `y-indexeddb` (a cópia local em cada
navegador).

## Por que é um bundle, e não arquivos soltos

Conferido nos pacotes publicados: só o `yjs` traz um ESM de navegador de arquivo
único (`dist/yjs.mjs`). O `y-webrtc` e o `y-indexeddb` publicam apenas `.cjs`
mais `src/` com imports nus (`lib0/websocket`, `simple-peer/simplepeer.min.js`,
`y-protocols/sync`), que o navegador não resolve sozinho — o Chrome falha com
`Failed to resolve module specifier "yjs"`. Este projeto não tem bundler nem
importmap (e o `testes/check-imports.py` **não** reprova import nu: ele ignora o
que não começa com `./`, `../` ou `/`), então o bundle é gerado **uma vez**,
commitado, e o app o carrega como qualquer outro arquivo de `vendor/`.

## Um artefato só serve navegador e Node

Verificado: o Node importa este mesmo arquivo e roda `Y.Doc` normalmente. Isso é
de propósito. Importar o `yjs` de dois lugares diferentes criaria **duas
instâncias** do Yjs no mesmo processo, e o Yjs recusa isso — a checagem de
construtor quebra e os updates deixam de aplicar. Com um artefato só existe uma
instância só, no navegador e nos testes.

Consequência prática: **não importe `yjs` de outro caminho.** O que o app
precisa vem daqui.

## Como regerar

```sh
sh vendor/cola/construir.sh
```

O script instala em `/tmp` (nunca dentro de `web/`) e regrava `cola.mjs`. Ele
precisa de Node e npm — é o único ponto do projeto que usa npm, e só para gerar
o artefato: o app e o servidor rodam sem npm.

## Versões do artefato commitado

| pacote | versão | papel |
|---|---|---|
| yjs | 13.6.33 | o CRDT |
| y-webrtc | 10.3.0 | transporte P2P (malha) |
| y-indexeddb | 9.0.12 | cópia local durável |
| simple-peer | 9.11.1 | dependência do `y-webrtc` |
| lib0 | 0.2.119 | dependência do `y-webrtc` |
| y-protocols | 1.0.7 | dependência do `y-webrtc` |
| esbuild | 0.28.2 | só para gerar o bundle |

`cola.mjs`: **477 157 bytes**, sem nenhum `import` no corpo (autocontido).
As licenças de cada pacote estão em `LICENSES/`.

## Aviso de manutenção

O `y-webrtc` depende do `simple-peer`, abandonado desde ~2021. A prova de
2026-10-01 mostrou que ele **funciona** no Chromium 154 — headless e headful,
sem flag nenhuma, inclusive com `iceServers: []`. Mas é dívida: se quebrar numa
versão futura do navegador, o conserto é fork ou troca de transporte (relay
efêmero). Não há plano B vendorizado.

O comportamento foi medido contra `y-webrtc` 10.3.0. Subir de versão exige
repetir as provas de `docs/YJS-PROTOTIPO-CHECKLIST.md` — há coisas que só se
descobrem medindo (por exemplo: `synced` é vacuamente verdadeiro sem par
nenhum, e a contagem de pares pelo `awareness` só se corrige depois de ~15 s se
ninguém chamar `setLocalStateField`).
