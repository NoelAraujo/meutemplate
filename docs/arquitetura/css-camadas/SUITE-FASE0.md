# Suíte da Fase 0

**Coleta:** 2026-10-29, revisão `cebce29` (árvore com mudanças só em `docs/`).
Executada pelo item `css-suite` do [plano](../PLANO-CAMADAS-CSS.md).

## Resultado

| Verificação | Comando | Resultado |
|---|---|---|
| Build | `npx vite build --outDir <scratch>/dist` (fora de `frontend/dist`, para não disputar artefatos) | ✅ `built in 471ms`; só o aviso de tamanho de chunk |
| Tipos | `npm run typecheck` | ✅ sem erros |
| Testes Node | `node --test $(find src svelte/src -name '*.test.mjs' -o -name '*.test.mts' -o -name '*.test.ts')` | ✅ **1168 de 1168** (1ª rodada: 1168/1169, ver abaixo) |
| Paridade | `SVELTE_URL=http://127.0.0.1:<porta> python3 testes/reconstrucao-svelte/testes-paridade.py` (Vite próprio) | ✅ `PASS: 103 IDs; abas, edição, foco, scroll e navegação pré-textual.` |

**O "295 testes" do plano estava desatualizado:** a contagem de `node --test`
sobre os arquivos de teste é **1168** (1169 antes de remover o órfão).

### A falha — preexistente, não é de CSS (resolvida)

`src/ui/painel-tabs.test.mjs` importava `./painel-tabs.mts`
(`ERR_MODULE_NOT_FOUND`). O commit `cebce29` apagou esse módulo como código
morto ("não tinha nenhum chamador") mas deixou o teste. Das três funções
testadas, `rolarFolhaPara` e `rotuloBadge` saíram junto, e `idParaPaginas` mora
em `ui/paginas-dos-blocos.mts`, com testes próprios em
`paginas-dos-blocos.test.mjs`. O teste órfão foi **removido**; nova rodada:
`tests 1168 · pass 1168 · fail 0`.

**Baseline para as fases seguintes:** build ✅, typecheck ✅, paridade ✅,
Node **1168/1168** ✅.

## Trava de `!important` (esboço da Fase 6)

`node scripts/verificar-css.mjs` conta **105 ocorrências em 22 arquivos** e
grava o orçamento em `scripts/css-orcamento.json` (`--atualizar`). A diferença
para os 102 de [BASELINE-IMPORTANT.md](BASELINE-IMPORTANT.md) são as 3 que
moram em **CSS injetado por TypeScript**, que aquela contagem não percorre:

- `frontend/src/ui/revisao-citacoes.mts` (2) — contorno de citação ok/pendente;
- `frontend/src/ui/figura-gerador-painel.ts` (1) — `.nuvem-dialogo [hidden]`.

Unidade da trava: ocorrência (não linha). Comentários não contam.
