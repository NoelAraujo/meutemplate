# Plano — camadas de CSS (e o fim dos `!important`)

> **Por que existe:** o editor acumula sobrescritas entre CSS de base, shell,
> componentes e perfis. Camadas (`@layer`) permitem declarar a precedência
> entre esses grupos sem aumentar a especificidade dos seletores. A migração
> precisa preservar a aparência e justificar os `!important` que restarem.
>
> **Correção da premissa (2026-10-29):** os CSS de perfil carregam em paralelo,
> mas `carregarCssPerfil()` insere os `<link>` sincronamente, na ordem das
> chamadas em `svelte/src/motor/editorCompleto.ts`. A chegada da rede não decide
> a precedência final: em empate de origem, importância, camada e especificidade,
> vale a ordem no documento. Não foi demonstrado um problema de ordem de rede;
> o objetivo é tornar explícita a política de sobrescritas.
> Há uma **segunda rota de carga**: `prepararEstilosDoPerfil()` em `src/app.ts`
> acrescenta sob demanda o que `perfil.css` pede e o shell não pré-carregou
> (`usp-ifsc.css`, `pagina-limpa.css`), então a posição desses links depende do
> perfil aberto — ver [INVENTARIO-CASCATA.md](css-camadas/INVENTARIO-CASCATA.md).

---

## Estado final — concluído em 2026-10-30

**105 → 1 `!important` próprio**, reservado ao interruptor estrutural `[hidden]`;
zero em componentes/perfis/impressão. **15 → 13 `:global` legados** na ponte
Svelte. Prebuild e orçamento ativos; Docker inclui o verificador.
**409 imagens finais idênticas**, sondas, PDFs e testes aprovados no escopo da
migração. O gate de publicação passa após a confirmação de autoria e origem
pelo responsável em 2026-10-30; ver o [resultado final](css-camadas/RESULTADO.md).
Referências anexadas ao commit da Fase 1 em [nota Git](css-camadas/REFERENCIAS-VISUAIS.md).
Os levantamentos e propostas nas fases abaixo registram o percurso histórico;
o contrato atual está no `AGENTS.md` e no orçamento CSS.

---

## Estado inicial (medido em 2026-10-29)

Total: **105 `!important` em 22 arquivos** — contagem por **ocorrência** (não
por linha), comentários excluídos, reproduzível com
`node scripts/verificar-css.mjs`. São 97 em 19 arquivos de `frontend/css/`,
5 no `<style>` de `EditorCompleto.svelte` e 3 em CSS injetado por TypeScript
(`revisao-citacoes.mts` 2, `figura-gerador-painel.ts` 1). A primeira versão
desta tabela (87 em 30) era um levantamento desatualizado; a classificação por finalidade está em
[BASELINE-IMPORTANT.md](css-camadas/BASELINE-IMPORTANT.md) (102: não percorre
o CSS injetado por TS).

| Arquivo | `!important` | Carregado por |
|---|---:|---|
| `ui.css` | 37 | entry (import) |
| `mobile-editor.css` | 11 | entry |
| `bancada.css` | 7 | entry |
| `aparencia-editor.css` | 6 | entry |
| `tcc-unip.css` | 6 | **runtime (perfil)** |
| `EditorCompleto.svelte` | 5 | componente (`:global`) |
| `tese-ita.css` | 4 | **runtime (perfil)** |
| `tese-unifesp.css` | 4 | **runtime (perfil)** |
| `modo-sugerir.css` | 4 | entry |
| `fontes-inline.css` | 3 | entry |
| `abertura-paginas.css` | 2 | entry |
| `academico.css` | 2 | **runtime (perfil)** |
| `artbook.css` | 2 | entry |
| `foco-inserir.css` | 2 | entry |
| `ribbon-editor.css` | 2 | entry |
| `revisao-citacoes.mts` | 2 | `<style>` injetado |
| `cronograma.css`, `cuda.css`, `inspetor.css`, `linha-tempo.css`, `tg-ita.css` | 1 cada | misto |
| `figura-gerador-painel.ts` | 1 | `<style>` injetado |

**Problema a tratar:** sobrescritas entre responsabilidades sem precedência
explícita. **Ferramenta:** `@layer`.
**Complementos:** `:where()` (especificidade zero em regra de base), tokens
(mudar a variável em vez de sobrescrever a propriedade) e um dono por elemento.

---

## Regras da cascata que condicionam a migração

- Para declarações normais, a última camada declarada vence as anteriores,
  antes de comparar especificidade. Regras normais **sem camada** vencem as
  regras normais em camadas.
- Para `!important`, a ordem das camadas **se inverte**: na ordem proposta,
  `base` vence `perfis` e `utilidades`. Declarações importantes em camadas
  também vencem as importantes sem camada. Apenas envolver arquivos já pode
  mudar o resultado, mesmo sem alterar seletores ou propriedades.
- Uma declaração normal de `utilidades` não vence um `!important` de outra
  camada. A limpeza de impressão depende de resolver esses conflitos.
- Estilos inline e CSS de bibliotecas/componentes precisam entrar no inventário;
  a lista de arquivos em `frontend/css/` não cobre toda a cascata.
- Dentro de uma mesma camada continuam valendo especificidade e ordem no
  documento. Colocar todos os perfis em `perfis` não elimina dependências entre
  eles: é preciso verificar seletores, escopo e a ordem base → especialização.

Referências: [ordem da cascata e camadas (W3C)](https://www.w3.org/TR/css-cascade-5/#layer-order)
e [inversão com `!important` (Chrome)](https://developer.chrome.com/blog/cascade-layers).

## Checklist e execução em paralelo

Marcar cada item no próprio checklist:

- `[ ]`: pendente;
- `[~]`: em execução — acrescentar responsável e escopo ao item enquanto durar
  o trabalho, para evitar duas pessoas alterando o mesmo arquivo;
- `[x]`: concluído, com a evidência de aceite registrada (comando, captura ou PDF).

`[~]` é uma convenção textual deste plano; alguns renderizadores Markdown não
mostram essa marca como uma caixa de seleção. Ao terminar, trocar por `[x]`.
Se a execução parar antes do aceite, voltar a `[ ]` e registrar a pendência.
Não marcar uma fase concluída enquanto houver item obrigatório sem aceite.

| Etapa | O que pode rodar em paralelo | Dependências e limites |
|---|---|---|
| Fase 0 | Capturas por perfil, PDFs, mobile, inventário da cascata e levantamento dos comandos de verificação | Usar a mesma revisão da árvore, sem mudanças de CSS durante a coleta. Isolar sessões e diretórios de saída; executar verificações que escrevem artefatos sem disputar os mesmos caminhos. |
| Fase 1 | Análise dos conflitos e preparação do mapa de camadas por grupos de arquivos | Só depois da Fase 0 aceita. A ordem global e a integração da migração têm um responsável; alterações em arquivos distintos podem ser preparadas em paralelo após fechar o mapa. Aceite visual ocorre sobre o conjunto integrado. |
| Fases 2 e 3 | Ajuste de `hidden` e pilotos de perfis em arquivos distintos | Só depois da Fase 1 aceita. O piloto `tese-ita` vem antes dos demais perfis. Depois de aceito, cada perfil restante pode ser tratado em paralelo, com commit e evidência próprios. |
| Fase 4 | Inventário e comparação de impressão por perfil; limpeza em arquivos distintos | Só integrar a limpeza após as Fases 2 e 3 aceitas. Separar os arquivos entre responsáveis e preservar a ordem das regras de impressão. |
| Fase 5 | Grupos de componentes em arquivos distintos, como mobile e aparência | Só depois da Fase 4 aceita. `ui.css` concentra vários grupos: um responsável por vez nesse arquivo, ou alterações sequenciais. Conferir os estados sobre o resultado integrado. |
| Fase 6 | Esboço do verificador e documentação das regras | Pode ser preparado durante as fases anteriores. Fixar os orçamentos finais e ativar a trava depois da Fase 5, com o mapa e as exceções consolidados. |
| Fase 7 | Capturas finais, PDFs e verificações independentes, com saídas isoladas | Só depois das Fases 5 e 6 aceitas, sobre a mesma revisão final e sem alterações concorrentes. |

Paralelismo não dispensa os aceites entre fases. Antes de iniciar um item,
marcá-lo com `[~]` e conferir os demais itens em execução. Não editar o mesmo
arquivo em duas frentes nem executar build/teste que dispute os mesmos artefatos.
Reunir as mudanças e verificar o conjunto antes de avançar a fase.

## Fase 0 — Baseline e inventário (não muda nada)

> **Coordenação atual:** Codex assumiu após o usuário encerrar o Claude externo.
> Artefatos anteriores foram conferidos por GPT Luna `css_verificacao`
> ([ACEITE-FASE0.md](css-camadas/ACEITE-FASE0.md), conferência concluída).
> Não há mais executor externo ativo neste plano.

- [x] Complementar baseline com estados interativos, tablet, mobile edição e
      PDF completo — Claude Sonnet sob coordenação Codex; arquivos exclusivos
      `frontend/tests/css-estados.browser.py` e
      `docs/arquitetura/css-camadas/BASELINE-ESTADOS.md`;
      saídas locais `testes/css-camadas/estados-fase0/`.

- [x] Levantar os testes e comandos disponíveis para capturas/PDF/mobile e
      paridade — GPT Luna `css-verificacao`; saída exclusiva:
      [ROTEIRO-VERIFICACAO.md](css-camadas/ROTEIRO-VERIFICACAO.md). Este levantamento
      não substitui a execução dos testes nem o aceite das capturas abaixo.

- [x] Capturas de referência: ~~7 perfis~~ **os 15 do catálogo** × **2 modos**
      (página única / duas páginas) — Claude `css-capturas`: script
      `frontend/tests/css-camadas.browser.py` (`capturar` / `comparar`), imagens
      em `testes/css-camadas/fase0/` (local), manifesto
      [BASELINE-CAPTURAS.md](css-camadas/BASELINE-CAPTURAS.md). **Aceite:** duas
      rodadas na mesma revisão, 112/112 imagens idênticas. Lacunas (pré-textuais,
      estados interativos, 768 px, PDF além da 1ª página) registradas lá
- [x] Impressão: PDF de 1 página de cada perfil — Claude `css-capturas` (mesmo aceite)
- [x] Mobile 390 px de cada perfil — Claude `css-capturas` (mesmo aceite)
- [x] Recontar a métrica inicial — GPT Luna `css-metrica`; saída exclusiva:
      [BASELINE-IMPORTANT.md](css-camadas/BASELINE-IMPORTANT.md).
      A tabela acima é o levantamento registrado,
      separando ocorrências por finalidade: fólio, impressão, estado, tipografia…
- [x] Inventariar todos os pontos de entrada e estilos efetivamente carregados
      — GPT Luna `css-inventario`; saída exclusiva:
      [INVENTARIO-CASCATA.md](css-camadas/INVENTARIO-CASCATA.md):
      imports, `<link>` de runtime, `<style>` de componentes Svelte,
      `svelte/src/estilos/modal.css` (importado por `main.js`), CSS de bibliotecas
      como MathLive e estilos inline escritos pelo código
- [x] Para cada fonte, registrar camada de destino ou exceção sem camada com
      motivo, escopo e conflitos conhecidos; não editar CSS vendorizado.
      — GPT Luna `css_inventario`: saída exclusiva
      [MAPA-CAMADAS.md](css-camadas/MAPA-CAMADAS.md) — mapa estático; decisões
      abertas e exceções registradas, sem aceite visual
- [x] Registrar as regras vencedoras dos conflitos entre arquivos, incluindo
      pares com `!important`, e verificar dependências entre perfis.
      — GPT Luna `css_metrica`: análise estática concluída em
      [CONFLITOS-CASCATA.md](css-camadas/CONFLITOS-CASCATA.md); aceite computado
      em navegador concluído nos seis perfis medidos por GPT Luna `css_inventario`, script exclusivo
      `frontend/tests/css-cascata.browser.py` e relatório
      [CASCATA-COMPUTADA.md](css-camadas/CASCATA-COMPUTADA.md) — medição dev;
      build e estados suplementares serão conferidos na integração
- [x] Conferir a lista de perfis contra o catálogo: incluir os demais perfis
      ativos, como USP e pôsteres, nas capturas e na impressão quando aplicável
      — Claude `css-capturas`: 15 perfis; `academico` não é perfil (é a folha
      por baixo de USP, página limpa e pôsteres)
- [x] Suíte verde: `npm run build`, testes Node (**1168**; o "295" era de outra
      época), `npm run typecheck`, `testes/reconstrucao-svelte/testes-paridade.py`
      — Claude `css-suite`: tudo verde; o teste órfão `painel-tabs.test.mjs`
      (módulo apagado em `cebce29`) foi removido —
      [SUITE-FASE0.md](css-camadas/SUITE-FASE0.md)

## Fase 1 — Infraestrutura de camadas (preservar o resultado da cascata)

- [x] Revisar prontidão e divisão da integração — Claude Sonnet via CLI,
      coordenado pelo Codex; saída reservada
      `docs/arquitetura/css-camadas/REVISAO-INTEGRACAO-SONNET.md`.
      Revisão somente leitura; não inicia migração antes do baseline aceito.

- [x] Preparar prova isolada do compilador Svelte para `@layer`, escopo e
      `:global` — GPT Luna `css_verificacao`; saída exclusiva
      [PROVA-SVELTE-LAYER.md](css-camadas/PROVA-SVELTE-LAYER.md). Root
      reexecutou o comando: CSS interno idêntico, zero avisos. Preparação técnica,
      sem migrar arquivos nem antecipar o aceite da Fase 0.

- [x] Declarar a ordem **inline no `frontend/index.html`**, antes de qualquer CSS:
      `@layer base, tema, componentes, bancada, perfis, utilidades;`
      (a primeira declaração estabelece a ordem; ela deve preceder imports,
      estilos de componentes e links de runtime, em desenvolvimento e no build)
- [x] Usar o mapa abaixo como **proposta inicial**, validada pelo inventário.
      Primeiro envolver os arquivos sem alterar seletores ou declarações; isso
      não garante equivalência visual:
  - `base`: `artbook.css`
  - `tema`: `fontes-inline.css`, `cronograma.css`, `cuda.css`, `linha-tempo.css`
  - `componentes`: `ui.css`, `inspetor.css`, `foco-ambiente.css`,
    `foco-controles.css`, `foco-inserir.css`, `modo-sugerir.css`,
    `ribbon-editor.css`, `aparencia-editor.css`, `mobile-editor.css`
  - `bancada`: `bancada.css`, `abertura-paginas.css`
  - `perfis`: `academico`, `fapesp`, `tg-ita`, `tcc-unip`, `tese-ita`,
    `tese-unifesp`, `usp-ifsc`, `pagina-limpa`, `poster-*`
  - `utilidades`: reservada (Fase 4)
- [x] Incluir os estilos próprios fora de `frontend/css/` no mapa; para CSS
      gerado pelo Svelte, verificar se o mecanismo escolhido preserva o escopo.
      Para bibliotecas sem camada, registrar e conferir as interações
- [x] Examinar cada mudança de regra vencedora, especialmente `!important`:
      ajustar a divisão/ordem das camadas ou fazer uma correção mínima de
      conflito, documentada e verificada. Não remover `!important` em massa
- [x] **Aceite:** capturas da Fase 0 **idênticas**, com impressão e estados
      interativos preservados. Diferença exige diagnóstico da regra vencedora
      (camada, importância, especificidade ou estilo sem camada); corrigir aqui
      antes de seguir. Se a ordem proposta não preservar o resultado, revisá-la

Evidência de integração: [ACEITE-FASE1.md](css-camadas/ACEITE-FASE1.md).

## Fase 2 — `[hidden]` volta a ser estrutura (12)

- [x] Preparar análise das alternativas de `[hidden]`, incluindo `hidden="until-found"`,
      regras locais e estados de diálogo — GPT Luna `css_verificacao`; saída exclusiva
      [ANALISE-HIDDEN.md](css-camadas/ANALISE-HIDDEN.md). Somente preparação,
      sem escolher a solução nem alterar CSS antes do aceite da Fase 1.

O padrão `X[hidden] { display: none !important }` aparece em **12** regras,
não só nas duas das abas:

| Arquivo | Regras |
|---|---|
| `ui.css` | `.painel-tab[hidden]`, `.painel-tab-conteudo[hidden]` |
| `aparencia-editor.css` | `.aparencia-editor[hidden]`, `.aparencia-editor-tema[hidden]` |
| `mobile-editor.css` | `.mobile-editor-nav/-insert/.mobile-page-card[hidden]`; `.painel-esq > [role="tabpanel"][hidden]` |
| `fontes-inline.css` | `.fmt-fontes[hidden]`, `.fmt-barra [hidden]` |
| `modo-sugerir.css` | `.sugerir-selecao[hidden]` |
| `foco-inserir.css` | `.foco-inserir [hidden]` e o flyout |
| `ribbon-editor.css` | `.ribbon-editor [hidden]` |
| `EditorCompleto.svelte` | `.inspetor-esquerdo[hidden]` |
| `figura-gerador-painel.ts` | `.nuvem-dialogo [hidden]` (injetado) |

Alternativa a 12 trocas locais: **uma** regra
`[hidden] { display: none !important }` na camada `base`. Com a inversão do
`!important`, a camada mais antiga vence todas as posteriores, e o atributo
volta a ser o interruptor único. Decidir aqui; provar com os estados abaixo.

- [x] Escolher entre a regra única em `base` e as trocas por `:not([hidden])`
      — regra única estrutural, excluindo `hidden="until-found"`
- [x] Remover as 12 regras locais (ou trocá-las)
- [x] Conferir abas Estrutura/Inserir/Inspetor, a gaveta de referências,
      aparência, ribbon, modo sugerir, flyout de inserir, mobile e o diálogo de nuvem
- [x] Ganho: o atributo `hidden` volta a ser o interruptor único

Aceite da Fase 2: `css-hidden.browser.py` passou (abas, diálogo científico,
fixture de cascata e `until-found`); `estados-fase2` passou com **310 itens
iguais**. Build passou. Orçamento atualizado: **93 `!important`, 14 `:global`**.

## Fase 3 — Perfis (17 em 5 arquivos)

- [x] **Piloto `tese-ita`**: dos 4 `!important`, 2 são de fólio e 2 são de
      impressão (`white-space` e `overflow`). Remover os 2 de fólio e conferir
      simples, duas páginas e impressão; tratar os outros 2 na Fase 4
- [x] Se o piloto provar: `tese-unifesp` (4), `tcc-unip` (6), `academico` (2),
      `tg-ita` (1), separando antes os de impressão para a Fase 4. Os 17 da
      contagem inicial não são todos de fólio.
      GPT Luna `css_inventario`: `academico.css`/`tese-unifesp.css`;
      GPT Luna `css_verificacao`: `tcc-unip.css`/`tg-ita.css`.
      Coordenador valida o conjunto e grava um commit por perfil
- [x] **Um commit por perfil** — reverter um não afeta os outros

Aceite da Fase 3: **112 imagens padrão idênticas + 310 itens suplementares
iguais**, build passou. Restam nos perfis apenas os 6 importantes de impressão,
tratados na Fase 4. Total corrente: **82**. Commits por perfil:
`tese-ita` cad5335, `academico` ece5ed0, `tese-unifesp` 7103dc5,
`tcc-unip` 066fd72, `tg-ita` 1a4d208.

## Fase 4 — Impressão (33 declarações em 32 blocos, levantamento atualizado)

- [x] Preparar mapa de impressão por fonte e conflitos ao mover para `utilidades`
      — GPT Luna `css_metrica`; saída exclusiva
      [MAPA-IMPRESSAO.md](css-camadas/MAPA-IMPRESSAO.md). Somente análise,
      sem mover regras ou executar PDF/build concorrente com o Claude.

- [x] Mover os blocos `@media print` próprios para a camada `utilidades`,
      preservando a ordem relativa necessária entre regras de impressão
- [x] Mapear os `!important` que ainda competem com a impressão: mover um
      `!important` para a última camada pode fazê-lo perder; removê-lo também
      não permite vencer outro importante. Resolver e provar cada conflito
- [x] Remover os `!important` de ocultação de chrome (barra, painel, trilho,
      navegador, modais, sombras)
- [x] Comparar o PDF de cada perfil com a Fase 0

Aceite da Fase 4: **112 imagens padrão idênticas + 310 itens suplementares
iguais**, build passou; menu de curso real fica oculto em print e realce de
arrasto some. **51 importantes** restantes. Exceções temporárias justificadas:
reset print do arrasto permanece em `componentes` até retirar o importante do
realce; menu de comodidades mantém importante print até trocar o display inline
por `hidden`. Ambas serão resolvidas na Fase 5; `@page` não foi movido.

## Fase 5 — Componentes (`ui.css` 37, `mobile-editor` 11, `bancada` 7, `aparencia` 6, `EditorCompleto.svelte` 5…)

Os subitens abaixo vieram da contagem por linha e somam 28; o que sobrar
depois das Fases 2 e 4 (que já levam o `[hidden]` e a impressão) precisa ser
reclassificado por finalidade contra
[BASELINE-IMPORTANT.md](css-camadas/BASELINE-IMPORTANT.md) antes de começar.

- [x] Reclassificar o restante por grupo, com contagem que feche com
      `node scripts/verificar-css.mjs`
- [x] Foco/arrasto (4) — conferir teclado e arrasto de bloco
- [x] Tipografia de modal/IA (11) — comparar os modais lado a lado
- [x] Colapso de painel (3) — trocar por `:not([hidden])` + estado
- [x] Mobile (11) — conferir 390 px e 768 px
- [x] Bancada (7) e aparência (6) — popover, sobreposição do painel
- [x] `EditorCompleto.svelte` (5) e CSS injetado por TS (3) — mover para
      estilo escopado ou para a camada certa (ver a regra de `:global` na Fase 6)

Aceite da Fase 5: **112 imagens padrão idênticas + 310 itens suplementares
iguais**, build/tipos e **1168 testes Node** passaram. Sondas: 12 estados de
componentes, 32 de revisão e movimento reduzido idênticos; menu real, hidden e
diálogo passaram; arrasto real reordenou o documento e o armazenamento, teclado
mudou foco/aba. As duas exceções temporárias de impressão foram eliminadas.
**Resta 1 importante estrutural em `base`, zero em componentes/perfis/utilidades**;
13 `:global` legados de ponte documentados. Os números dos subitens acima são
históricos; o orçamento corrente está em `scripts/css-orcamento.json`.

## Fase 6 — Travas para não voltar

- [x] `scripts/verificar-css.mjs`: falha se `!important` ou `:global(`
      aumentarem por arquivo, inclusive fonte nova sem orçamento. Trava ligada
      ao `prebuild`; orçamento final **1/13**. Comentários tratados por linguagem,
      com AST TypeScript para JS/TS; 8 testes e 256 variantes geradas passaram.
      Docker inclui script/orçamento e passou no Podman. GPT Luna finalizou
      parser/testes e Codex integrou pipeline/empacotamento.
- [x] `AGENTS.md`: "CSS novo entra na camada X" + "`!important` só com motivo
      escrito no comentário"
- [x] `AGENTS.md`: **peça de interface nova é componente Svelte com estilo
      escopado**, não regra em `ui.css`. `frontend/css/` fica para o que é
      global de verdade (base, tema, perfis, impressão), cada um na sua camada.
      `:global(` vale como `!important`: só com motivo escrito, e conta no
      orçamento do `verificar-css.mjs`. Motivo: o escopo do Svelte evita os
      conflitos entre peças da interface (modais, abas, arrasto) que geraram
      boa parte dos `!important` do `ui.css`. O que é global por natureza
      (perfil sobre a folha, impressão, `[hidden]`) continua com `@layer`
- [x] Apontar este plano em `docs/arquitetura/FILA-DE-TRABALHO.md`

Aceite da Fase 6: `prebuild` ativo, **8 testes do verificador** (incluindo
256 variantes geradas), comentários inline corrigidos com AST TypeScript,
casos de aumento/arquivo novo rejeitados e build do estágio frontend no Podman
aprovado com o gate. O Dockerfile copia verificador e orçamento para o build.
Referências anexadas ao commit Fase 1: [REFERENCIAS-VISUAIS.md](css-camadas/REFERENCIAS-VISUAIS.md).

## Fase 7 — Fechar

- [x] Suíte completa + paridade + capturas finais
- [x] Métrica final (meta: **0** em componentes e perfis; `!important` só se o
      navegador exigir)
- [x] Commits por fase

---

## Riscos e rollback

- O risco está concentrado na **Fase 1**: camadas mudam *quem vence* em toda a
  árvore, inclusive invertendo a precedência entre declarações importantes.
  Por isso ela começa pelo inventário e pelo envolvimento sem editar regras,
  exige correções de conflito verificadas e tem como aceite capturas idênticas.
- Commits por fase, com a Fase 3 subdividida por perfil. Reverter =
  `git revert` dos commits correspondentes, respeitando dependências posteriores.
- Armadilha já vista no repo: ao guardar uma regra antiga com `:not()`, conferir
  `display`/`position`/`overflow` que a nova herdava dela (ver `AGENTS.md`).

## Definição de pronto

1. Zero `!important` fora de casos justificados por escrito;
2. precedência entre grupos declarada e dependências dentro de `perfis`
   documentadas, sem atribuir à rede a ordem da cascata;
3. `verificar-css.mjs` impedindo reincidência;
4. capturas de referência anexadas ao commit da Fase 1 (prova de que a migração
   não mudou pixel).
