# Cascata computada — diagnóstico runtime Fase 0

**Coleta:** 2026-10-29, Chrome 155.0.8059.84 (`/usr/bin/google-chrome`), Vite de desenvolvimento em porta aleatória. Saída bruta: `testes/css-camadas/cascata-fase0/cascata.json` (local/ignorada pelo Git). Reproduzir da raiz:

```sh
python3 frontend/tests/css-cascata.browser.py
```

O script usa `importlib` para reutilizar `documento`, `preparar`, `esperar_estavel` e `abrir_servidor` de `frontend/tests/css-camadas.browser.py`; não altera o arquivo original. Inspeciona seis perfis (`artbook`, `tese-ita`, `tese-unifesp`, `tcc-unip`, `usp-ifsc`, `pagina-limpa`) nos estados tela, página dupla, `emulate_media("print")` e mobile 390×844. Capturou `document.styleSheets`, folhas CSSOM acessíveis, seletores que casam com os elementos medidos, declarações candidatas (valor e prioridade) e estilos computados. As condições `@media`/`@supports` são marcadas como ativas/inativas no estado capturado.

## Resultados computados

Os seis perfis tiveram 34 folhas em tela; `usp-ifsc` e `pagina-limpa` tiveram 35 porque a folha de perfil adicional foi anexada sob demanda. Nenhum erro de página ocorreu. O Chrome confirmou no runtime a ordem de folhas mostrada abaixo; valores medidos para `.app` e `.area` foram iguais nos seis perfis.

| Estado | `.app` display / position / overflow | `.area` display / position / overflow-x/y | `.nav-paginas` display / position |
|---|---|---|---|
| Tela, 1500×1100 | `grid / relative / hidden` | `flex / relative / auto / auto` | `flex / fixed` |
| Página dupla, 1500×1100 | Igual a tela | Igual a tela | `flex / fixed` |
| Mobile, 390×844 | `block / relative / hidden` | `block / absolute / auto / auto` | `flex / fixed` |
| Print media (emulação) | `block / static / visible` | `block / relative / visible / visible` | `none / fixed` |

**Evidência principal:** na tela, a folha CSSOM de `ui.css` contém `.area { display:flex; position:relative; overflow:auto }`; a folha posterior `bancada.css` contém `:root[data-bancada="sim"] .app { display:grid; position:relative; overflow:hidden }` e `:root[data-bancada="sim"] .app > .area { position:relative; overflow:auto }`. Os estilos computados confirmam o shell rolável observado em desktop. Em mobile há regras ativas em `mobile-editor.css` para `.app` e `.app > .area`, e em `bancada.css` para os mesmos elementos/estado; o resultado medido é `.app` block e `.area` block/absolute. A coleta não calcula especificidade formal, portanto registra o resultado e as declarações candidatas, sem inferir que uma regra específica é a vencedora isolada.

### Navegação mobile

O resultado computado do navegador `.nav-paginas` em 390 px é `display:flex`, embora `mobile-editor.css` tenha regra ativa `.nav-paginas { display:none!important }`. `bancada.css` também tem regra ativa `:root[data-bancada="sim"] .nav-paginas { display:inline-flex!important }`. Ambas são declarações importantes; a segunda tem seletor mais específico e aparece depois na lista de folhas. A combinação do valor computado com as duas candidatas é evidência de que o botão permanece visível no shell da bancada em mobile. Isso é um conflito concreto que a migração deve preservar ou resolver deliberadamente.

### Fólio simples/revista

Estilos computados das classes `.revista` e `.simples`:

| Perfil | Tela uma página | Página dupla |
|---|---|---|
| artbook | `none / inline` | `inline / none` |
| tese-ita | `none / inline` | `none / inline` |
| tese-unifesp | `none / inline` | `none / inline` |
| tcc-unip | `none / inline` | `none / inline` |
| usp-ifsc | `none / inline` | `none / inline` |
| pagina-limpa | `none / inline` | `none / inline` |

No Artbook, a folha `artbook.css` tem fallback normal `.folio .numero .revista { display:none }`. Em modo de páginas pares, a regra condicional de `abertura-paginas.css` casa e declara `display:inline!important` para `.revista` e `display:none!important` para `.simples`; o resultado computado confirma a troca. Nos outros cinco perfis, página dupla não ativa essa regra condicionada a `data-perfil-documento="artbook"`; os contadores permanecem simples.

Nos perfis acadêmicos, `academico.css` contém candidatas importantes para `html[data-composicao="uma-coluna"] .folio .numero .revista/.simples`; em `tese-ita` e `tese-unifesp`, as folhas especializadas contêm candidatas importantes adicionais escopadas por perfil. Os valores finais observados coincidem (`none`/`inline`) nos estados medidos. A leitura confirma coexistência de declarações concorrentes, mas não exige decidir qual delas vence quando seus valores são idênticos; não calculamos especificidade nem visualizamos trilha de cascata do DevTools.

### Código sob media print

O elemento de teste `#paginas .codigo pre` em todos os seis perfis computou sob emulação de mídia print:

- `white-space: pre-wrap`
- `overflow: visible`
- `overflow-wrap: anywhere`

A CSSOM encontrou em `artbook.css` `.codigo pre` normal (`white-space:pre`) e uma candidata `@media print` importante (`white-space:pre-wrap!important; overflow:visible!important`). Nas folhas de `tese-ita.css`, `tese-unifesp.css` e `tcc-unip.css`, regras `@media print` escopadas ao perfil repetem `pre-wrap!important` e `visible!important`, e acrescentam `overflow-wrap:anywhere` normal. No estado medido os valores computados coincidem entre os seis perfis; o conjunto de candidatos prova a concorrência no mesmo elemento/propriedade nesses três perfis, mas não estabelece por si só o vencedor entre importantes de folhas diferentes. Não foi produzido PDF nesta tarefa.

### Atributo `hidden`

No DOM normal inicial dos seis perfis, o painel `.inspetor-esquerdo`, `#mat-painel` e `#painel-pretextuais` tinham `hidden=true` e `display:none`. Para o Inspetor, a CSSOM mostra `.inspetor-esquerdo[hidden] { display:none!important }` no estilo scoped de `EditorCompleto.svelte`; `#mat-painel` computa `display:none` com `position:absolute`. Os quatro `.painel-tab` capturados não tinham o atributo `hidden` e computaram `display:grid`; não havia `.painel-tab-conteudo` no DOM de amostra. `.nav-paginas-zoom` estava visível (`hidden=false`) após o boot. Assim, a coleta confirma estados reais presentes, mas não exercitou alternância de abas, fechamento/abertura do painel ou transição de `hidden` para visível.

## Ordem `document.styleSheets` vista no runtime

Em tela, índices CSSOM foram:

| Índice(s) | Folha / origem observada |
|---|---|
| 0 | `svelte/src/estilos/modal.css` |
| 1 | `svelte/src/componentes/ChamadaVoz.svelte` (estilo scoped emitido por Vite/Svelte) |
| 2–16 | `css/artbook.css`, `fontes-inline.css`, `cronograma.css`, `linha-tempo.css`, `ui.css`, `inspetor.css`, `mobile-editor.css`, `foco-ambiente.css`, `foco-controles.css`, `foco-inserir.css`, `modo-sugerir.css`, `ribbon-editor.css`, `aparencia-editor.css`, `bancada.css`, `abertura-paginas.css`, nessa ordem |
| 17–18 | Estilos scoped de `EditorCompleto.svelte` e `ModalProjetos.svelte` |
| 19–29 | Folhas pré-carregadas: `academico.css`, `fapesp.css`, `tg-ita.css`, `tcc-unip.css`, `tese-ita.css`, `tese-unifesp.css`, `poster-base.css`, `poster-classico.css`, `poster-modular.css`, `poster-editorial.css`, `poster-dados.css` |
| 30 | `/vendor/mathlive/mathlive-static.css` |
| 31 | Folha `STYLE` sem `id`/origem Vite, uma regra; fonte não identificada pela captura |
| 32 | `STYLE#perfil-pagina-impressao`, criado pelo app para `@page` |
| 33 | Outra folha `STYLE` sem `id`/origem Vite, 15 regras; fonte não identificada pela captura |
| + | Só nos perfis correspondentes: `usp-ifsc.css` (índice 32) ou `pagina-limpa.css` (índice 32), deslocando a regra `perfil-pagina-impressao` para o índice seguinte |

A ordem observada demonstra que os estilos scoped do Svelte entram antes dos links de perfil nessa execução dev, mas o `ChamadaVoz.svelte` entra antes dos CSS de `editorCompleto.ts` e os demais estilos scoped entram depois de `abertura-paginas.css`. Duas folhas inline do runtime ficaram sem atribuição; precisam ser identificadas se sua regra vier a afetar os seletores do mapa. Essa amostra é do Vite dev/Chromium; não estabelece a ordem do CSS emitido no build.

## Como ler as candidatas CSSOM

O JSON armazena por perfil e estado: índice/href/dono da folha, `data-vite-dev-id` quando disponível, número de regras, `selectorText`, condições aninhadas, flag de condição ativa, declarações no seletor e `!important`. O scanner percorre grupos CSSOM acessíveis e pergunta a `Element.matches()` para seletores completos; não divide listas de seletores, não calcula especificidade, não reconstitui shorthand de forma normativa e não informa diretamente a regra vencedora do DevTools. `getComputedStyle()` é a prova do valor final observado. Onde o valor é compartilhado por várias candidatas, o relatório não atribui vencedor individual sem desempate rigoroso.

## Limites do diagnóstico

- As medições usam o documento fixo da captura e só os seis perfis solicitados. Não cobrem outros perfis, pré-textuais, panes/modal aberto, aparência aberta, seleção/arrasto ou todas as condições responsivas.
- `print` significa emulação da mídia CSS no DOM; não significa impressão/PDF nem prova de paginação física.
- A lista é `document.styleSheets`; folhas `adoptedStyleSheets` e estilos em ShadowRoot não são listados. CSS cross-origin inacessível pode bloquear `cssRules`; nenhuma folha deste runtime reportou erro de acesso.
- Candidatas são correspondências de seletor com a condição de mídia indicada; pseudo-classes/state e condições de escopo avançadas podem não ser reconstruídas. O script não implementa cálculo de especificidade.
- Dev server insere estilos via `<style data-vite-dev-id>`. Build pode concatenar/ordenar CSS de modo diferente. Não rodamos build nem alteramos CSS/app.
- Nenhum resultado representa aceite visual. Capturas baseline/PDF e os estados que não existem no fixture ainda precisam de validação própria.

## Complemento do coordenador: build servido como em produção

O coordenador executou `node node_modules/vite/bin/vite.js build --outDir
/tmp/meutemplate-css-build-fase0` em `frontend/` (build passou), e depois:

```sh
python3 frontend/tests/css-cascata.browser.py --build-dir /tmp/meutemplate-css-build-fase0 --saida testes/css-camadas/cascata-build-fase0-real
```

A opção `--build-dir` inicia `backend/serve.py` em porta própria, com diretório
de dados temporário e modo self-host. Isso preserva o fallback de assets fonte
que a produção usa para folhas carregadas sob demanda. Vite preview isolado não
serve essas folhas e, portanto, não reproduz os perfis USP/página limpa; a
primeira sonda via preview foi descartada como referência de produção.

Comparação do campo `targets` nos seis perfis × quatro estados (tela, dupla,
print, mobile): **zero diferenças entre dev e build servido pelo backend**;
nenhum erro de página. O JSON está em
`testes/css-camadas/cascata-build-fase0-real/cascata.json`. Não equivale a
comparação visual completa de todas as páginas nem valida estilos de ShadowRoot.

O script também aceita `--saida` e `--perfis` para repetir a mesma medição sem
sobrescrever a referência. O servidor temporário é encerrado e seus dados são
removidos ao terminar.
