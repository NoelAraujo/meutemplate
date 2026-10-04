# Experimento de conversão para TypeScript

Foi copiado `frontend/src/ui/persistencia.mjs` (998 linhas) para `src/ui/persistencia.js` e convertido com `ts-migrate@0.1.35`. Os arquivos `.d.ts` e `.d.mts` em `src/` são declarações mínimas para isolar as dependências do módulo; não foram copiadas nem convertidas.

## Verificação

O arquivo convertido é `src/ui/persistencia.ts` (1.103 linhas). O compilador TypeScript 4.9.5 terminou com código 0 usando `strict: true` e `noEmit: true`.

A compilação passa, mas a conversão automática não produziu tipagem pronta para produção: adicionou 51 ocorrências de `any` e 89 diretivas `@ts-expect-error` para silenciar incompatibilidades (uma diretiva que ficou sem uso foi removida). Portanto, o resultado serve como ponto de partida e ainda exige revisão e tipagem manual. O módulo original ficou intacto.

## Repetir a conversão

Na raiz do repositório:

```sh
npm exec --yes --package=ts-migrate@0.1.35 --package=typescript@4.9.5 -- ts-migrate init teste/conversao-typescript
npm exec --yes --package=ts-migrate@0.1.35 --package=typescript@4.9.5 -- ts-migrate rename teste/conversao-typescript --sources='src/ui/persistencia.js'
npm exec --yes --package=ts-migrate@0.1.35 --package=typescript@4.9.5 -- ts-migrate migrate teste/conversao-typescript --sources='src/ui/persistencia.ts'
npm exec --yes --package=typescript@4.9.5 -- tsc --noEmit -p teste/conversao-typescript/tsconfig.json
```

O `ts-migrate` original sem versão fixada não iniciou com o TypeScript global 5.9.3 deste ambiente; por isso o primeiro experimento usa a versão 4.9.5, compatível com aquela versão da ferramenta.

## Alternativas testadas

As duas ferramentas abaixo receberam uma cópia limpa do mesmo módulo de 998 linhas.

| Ferramenta | Resultado no experimento |
| --- | --- |
| `@obiemunoz/ts-migrate@0.20.3` | Compatível com TypeScript 5.9.3; `tsc` passou em modo estrito. Gerou 64 `any` e 84 comentários `@ts-expect-error` (90 diagnósticos suprimidos). |
| `js-to-ts-converter@0.18.2` | Renomeou e fez as transformações previstas, mas `tsc` falhou com 240 diagnósticos em modo estrito e 28 com `strict: false`. Gerou só 2 ocorrências de `any`, porém não corrigiu incompatibilidades de DOM, parâmetros e argumentos opcionais. |

O fork moderno compilou com TypeScript 5.9.3 e produziu um relatório de dívida de tipos, sendo a opção mais prática testada para automatizar uma primeira passagem. Ainda deixa bastante trabalho de tipagem. O `js-to-ts-converter` é antigo e, neste módulo, não deixou o resultado compilável nem mesmo ao desligar `strict`.

Comandos do teste adicional, executados na raiz do repositório:

```sh
npm exec --yes --package=@obiemunoz/ts-migrate@0.20.3 --package=typescript@5.9.3 -- ts-migrate init teste/conversao-typescript/fork
npm exec --yes --package=@obiemunoz/ts-migrate@0.20.3 --package=typescript@5.9.3 -- ts-migrate rename teste/conversao-typescript/fork --sources='src/ui/persistencia.js'
npm exec --yes --package=@obiemunoz/ts-migrate@0.20.3 --package=typescript@5.9.3 -- ts-migrate migrate teste/conversao-typescript/fork --sources='src/ui/persistencia.ts'
npm exec --yes --package=typescript@5.9.3 -- tsc --noEmit -p teste/conversao-typescript/fork/tsconfig.json
npm exec --yes --package=js-to-ts-converter@0.18.2 -- js-to-ts-converter teste/conversao-typescript/js-to-ts-converter/src
```

## Piloto em produção (out/2026)

A conversão começou de verdade em `frontend/src`, usando o fork
`@obiemunoz/ts-migrate` (a melhor opção do experimento acima) seguido de
limpeza manual. Os cinco primeiros módulos — escolhidos por serem folha
(sem imports internos) e puros:

| Arquivo | Consumidores | Dívida do ts-migrate | Depois da limpeza |
| --- | --- | --- | --- |
| `src/esc.ts` (era `.js`) | 9 | 1 `@ts-expect-error` + 1 `any` | 0 |
| `src/zoom.mts` (era `.mjs`) | 2 | 1 `@ts-expect-error` | 0 |
| `src/bancada.mts` (era `.mjs`) | 2 | 4 `any` | 0 |
| `src/ui/grupos.ts` (era `.js`) | 2 | 3 `any` | 0 |
| `src/math/figuras-opcoes.mts` (era `.mjs`) | 5 | 15 `@ts-expect-error` + 19 `any` | 0 |

O passo a passo para os próximos módulos:

```sh
cd frontend
# 1. rename (.js -> .ts, .mjs -> .mts) e migrate, um arquivo por vez:
npm exec --yes --package=@obiemunoz/ts-migrate@0.20.3 --package=typescript@5.9.3 \
  -- ts-migrate rename . --sources='src/<modulo>.js'
npm exec --yes --package=@obiemunoz/ts-migrate@0.20.3 --package=typescript@5.9.3 \
  -- ts-migrate migrate . --sources='src/<modulo>.ts'
# 2. limpar any/@ts-expect-error até `npm run typecheck` passar;
# 3. atualizar os specifiers dos consumidores para a nova extensão;
# 4. rodar os *.test.mjs (Node 24 executa .ts/.mts nativamente) e `npm run build`.
```

Decisões registradas no `frontend/tsconfig.json`:

- `strict: true` é o alvo de cada módulo convertido; `checkJs: false` deixa
  os `.js`/`.mjs` vizinhos fora da verificação enquanto não são convertidos;
- `allowImportingTsExtensions` + `noEmit`: os specifiers apontam para o
  `.ts`/`.mts` de verdade — o Vite resolve, e o Node 24 faz strip dos tipos
  nos testes, sem etapa de build;
- `.mjs` vira `.mts` (não `.ts`), que é o mapeamento correto para ESM;
- eslint ainda não cobre `.ts` (a config só alcança `js/mjs/cjs/svelte`) —
  pendência para quando a massa de `.ts` crescer.

Verificação do piloto: `npm run typecheck` limpo, os 4 testes vizinhos
passando, `npm run build` e `npm run lint` sem regressão. As falhas de
`paginar.test.mjs` (1), `paginar.documento.test.mjs` (3) e
`traducao-resumo.test.mjs` (3) são preexistentes — reproduzem no código
antes da conversão.

## Transcrição completa do codebase não-Svelte (espelho `transcricao/`)

O espelho `transcricao/` contém a transcrição integral do JavaScript
não-Svelte do projeto para TypeScript estrito — 154 arquivos `.ts`/`.mts`,
incluindo os 35 de teste (`.mjs` → `.mts`):

- `frontend/src/` inteiro (`app.ts`, `paginar.ts`, `state.ts`,
  `ui/inspetor.ts`, `ui/persistencia.mts`, `cola/`, `blocks/`, `perfis/`,
  `math/`, testes etc.);
- arquivos da raiz do `frontend/` (`main.ts`, `vite.config.ts`,
  `dev-com-colaboracao.mts`, `rede-local.mts`, `eslint.config.ts`,
  `eslint/no-public-css-module.ts`);
- `backend/realtime/cola/` (sinalizador + teste);
- `frontend/vendor/` e `frontend/css/` copiados como estão (libs de
  terceiros e folhas — `vendor/` recebeu só declarações `.d.mts` novas:
  `cola.d.mts` e `mathlive.d.mts`). Nota: o `eslint.config.ts` do espelho
  só serve para verificação de tipos — o eslint real só carrega
  `eslint.config.js|mjs`; ao levar a produção ele vira `.mjs` ou fica
  compilado.

Ficaram fora por decisão: `frontend/svelte/` (pedido do usuário),
`vendor/` (código de terceiros — converter quebraria a sincronia
upstream) e `src/figs/webp-entry.js` (bundle emscripten gerado).

### Resultado

- `npx tsc --noEmit -p transcricao/tsconfig.json`: **0 erros** em
  `strict: true` nos 154 arquivos.
- `node --test 'frontend/**/*.test.mts' 'backend/**/*.test.mts'`:
  **393 testes, 386 passando, 7 falhando — exatamente o baseline
  preexistente** do código `.mjs` original (4 em `paginar*` +
  3 em `perfis/traducao-resumo`; nenhum introduzido pela conversão).

### Dívida

O `ts-migrate` deixou 3.225 ocorrências de `any`/`@ts-expect-error`;
a limpeza manual chegou a **57**, todas fronteiras honestas:

- `[chave: string]: any` em tipos de dados heterogêneos (`paginar.ts`,
  `state.ts`, `comum.ts`, `blocks/` — blocos carregam campos extras de
  fato);
- declarações de vendor sem tipos ricos (`vendor/cola/cola.d.mts`,
  `types/ts-migrate-globals.d.ts`, `nuwell-plot`);
- entrada não-confiável (`projeto.validar`, `lerLinha` do NDJSON,
  `persistencia` fronteira JSON, `sinalizador.test` linhas parseadas);
- DOM falso de propósito (`test-dom.mts`).

Decisões de tipagem principais: `Bloco`/`CtxPaginacao` compartilhados em
`blocks/registry/comum.ts` (destravou todo o registry), `BlocoDoc`/
`EstadoDoc` em `state.ts`, `PaginaFinal`/`Fatia`/`Doc`/`Capitulo` em
`paginar.ts`, `Perfil`/`EstiloRef` em `perfis/documento.mts`,
`SalaColaborativa`/`DocumentoCola` (≙ `Y.Doc`) na camada `cola/`, e DOM
tipado (`HTMLInputElement`, `Selection`, `Range`, `DragEvent`) em
`app.ts`/`editar.ts`/`inspetor.ts`.

### Rodando o espelho

```sh
cd teste/conversao-typescript/transcricao
npm install        # typescript + @types/node próprios do espelho
npx tsc --noEmit -p tsconfig.json
node --test 'frontend/**/*.test.mts' 'backend/**/*.test.mts'
```

O espelho usa `node_modules` linkado ao `frontend/` real para os pacotes
de terceiros (vite, svelte, sortablejs). O plugin local
`eslint/no-public-css-module.ts` está tipado.

### Pendências para levar a transcrição a produção

- eslint não cobre `.ts`/`..mts` (a config alcança `js/mjs/cjs/svelte`);
  precisa de `typescript-eslint` antes de adotar no fonte;
- os specifiers `.mts`/`.ts` funcionam no Vite e no Node ≥24 (type
  stripping nativo); se o alvo for Node mais velho, os testes precisam
  de etapa de build;
- o espelho não substitui o fonte — a migração para `frontend/` real é
  um passo seguinte, possivelmente módulo a módulo como no piloto.
