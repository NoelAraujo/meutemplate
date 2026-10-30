# Prova isolada: `<style>` Svelte dentro de `@layer`

**Resultado:** com o compilador Svelte instalado no frontend (`5.57.1`), envolver o conteúdo de `<style>` em `@layer componentes { … }` preserva o escopo dos seletores e a transformação de `:global()`. A regra global dentro de `@media print` também permanece dentro de `@media print` e da camada. O compilador não emitiu warnings.

A prova compilou em memória o CSS real de `frontend/svelte/src/componentes/EditorCompleto.svelte` duas vezes, com o mesmo `filename`: original e com o conteúdo de `<style>` envolvido. Removido somente o invólucro externo `@layer componentes`, o CSS resultante foi **idêntico byte a byte** ao CSS original (1499 bytes); o CSS envolvido tinha 1522 bytes. O resultado contém seletor scoped `.svelte-*`, seletor global já transformado (`body > #app`) e `@media print` com sua regra global (`display: block`). Como verificação mínima adicional, uma amostra sintética com seletor scoped, `:global(body > #app)` e regras scoped/globais em `@media print` também compilou sem warnings.

## Reprodução

Na raiz do repositório, com as dependências locais instaladas:

```sh
node --input-type=module <<'NODEPROOF'
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { compile } = require('./frontend/node_modules/svelte/compiler');
const filename = 'frontend/svelte/src/componentes/EditorCompleto.svelte';
const source = fs.readFileSync(filename, 'utf8');
const original = compile(source, { filename, generate: 'client' });
const wrappedSource = source.replace(
  /<style>([\s\S]*?)<\/style>/,
  '<style>@layer componentes {\n$1\n}</style>',
);
const wrapped = compile(wrappedSource, { filename, generate: 'client' });
const cssOriginal = original.css?.code ?? '';
const cssEnvolvido = wrapped.css?.code ?? '';
const cssInterno = cssEnvolvido
  .replace(/^@layer componentes \{\n/, '')
  .replace(/\n\}$/, '');
assert.equal(cssEnvolvido.startsWith('@layer componentes {'), true);
assert.equal(cssInterno, cssOriginal);
assert.match(cssOriginal, /\.svelte-[\w-]+/);
assert.match(cssOriginal, /body > #app/);
assert.match(cssOriginal, /@media print/);
assert.match(cssEnvolvido, /@media print[^]*?body > #app \{ display: block; \}/);
assert.deepEqual(original.warnings, []);
assert.deepEqual(wrapped.warnings, []);
console.log({
  svelte: require('./frontend/node_modules/svelte/package.json').version,
  originalBytes: cssOriginal.length,
  wrappedBytes: cssEnvolvido.length,
  innerCssIdentical: true,
  warnings: 0,
});
NODEPROOF
```

Saída nesta árvore:

```text
{
  svelte: '5.57.1',
  originalBytes: 1499,
  wrappedBytes: 1522,
  innerCssIdentical: true,
  warnings: 0
}
```

O comando lê o componente, transforma uma cópia em memória e não grava alterações nele. Não executa Vite, build da aplicação, navegador, testes gerais ou servidor.

## Limites da prova

Isto confirma a aceitação e a transformação do CSS pelo **compilador Svelte 5.57.1**. Não confirma que o build atual do Vite emita/carregue essa folha como esperado, que componentes compilados mantenham o escopo em runtime, nem qual declaração vence na cascata real. Também não verifica a ordem de declaração das camadas, estilos sem camada, estilos inline, bibliotecas ou a inversão de precedência de `!important`. Esses pontos ainda exigem integração e aceite no navegador, incluindo impressão/PDF.
