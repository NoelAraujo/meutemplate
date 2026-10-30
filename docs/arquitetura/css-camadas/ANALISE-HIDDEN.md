# Análise preparatória: estado HTML `[hidden]`

Esta análise é estática, para preparar a decisão da Fase 2 do [plano de camadas CSS](../PLANO-CAMADAS-CSS.md). Não altera CSS, não escolhe a solução e não substitui o aceite visual posterior à Fase 1. **Não foram executados build, browser, testes gerais ou servidor.**

## Conferência da afirmação “12”

A unidade da tabela da Fase 2 é um **bloco de regra CSS que declara `display: none !important` em seletores dependentes de `[hidden]`**, não o número de seletores separados por vírgula.

| Fonte própria | Blocos de regra | Seletores separados no bloco | Declarações `display: none !important` |
|---|---:|---:|---:|
| `frontend/css/ui.css` | 2 | 2 | 2 |
| `frontend/css/aparencia-editor.css` | 2 | 2 | 2 |
| `frontend/css/mobile-editor.css` | 2 | 4 | 2 |
| `frontend/css/fontes-inline.css` | 1 | 2 | 1 |
| `frontend/css/modo-sugerir.css` | 1 | 2 | 1 |
| `frontend/css/foco-inserir.css` | 1 | 2 | 1 |
| `frontend/css/ribbon-editor.css` | 1 | 1 | 1 |
| `<style>` de `EditorCompleto.svelte` | 1 | 1 | 1 |
| CSS injetado em `figura-gerador-painel.ts` | 1 | 1 | 1 |
| **Total** | **12** | **17** | **12** |

Assim, “12 regras” está correto se “regra” significa bloco de declarações, e também há 12 declarações a remover/substituir. Os 12 blocos contêm 17 seletores porque há grupos separados por vírgula. Contando todos os blocos de regras em CSS estático que mencionam `[hidden]` no seletor — inclusive `:not([hidden])` e `:has(...[hidden])` — são **44 blocos, 54 seletores e 44 declarações** em `frontend/css/`. Há ainda as duas fontes dinâmicas listadas acima. Essa contagem mais ampla não é a métrica “12”.

A enumeração foi feita sobre arquivos CSS fonte versionados em `frontend/css/`, com AST PostCSS e parser de seletores, excluindo `dist/` e `vendor/`; cada declaração foi contada separadamente. CSS injetado por TS e Svelte foi conferido no fonte. Reproduzir, da raiz, a contagem estática ampla (requer dependências já instaladas no frontend):

```sh
node --input-type=module <<'NODE'
import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
const req = createRequire(new URL('./frontend/package.json', import.meta.url));
const postcss = req('postcss');
const parser = req('postcss-selector-parser');
function walk(dir) {
  return fs.readdirSync(dir, {withFileTypes:true}).flatMap(e =>
    e.isDirectory() ? walk(path.join(dir,e.name)) : [path.join(dir,e.name)]);
}
let rules=0, selectors=0, declarations=0, importantBlocks=0;
for (const file of walk('frontend/css').filter(f => f.endsWith('.css'))) {
  const ast = postcss.parse(fs.readFileSync(file,'utf8'), {from:file});
  ast.walkRules(rule => {
    let hasHidden=false, count=0;
    parser(root => root.walkAttributes(a => { if (a.attribute === 'hidden') hasHidden=true; }))
      .processSync(rule.selector);
    parser(root => root.each(() => count++)).processSync(rule.selector);
    if (!hasHidden) return;
    rules++; selectors += count;
    const ds=rule.nodes.filter(n => n.type === 'decl'); declarations += ds.length;
    if (ds.some(d => d.prop === 'display' && d.value === 'none' && d.important)) importantBlocks++;
  });
}
console.log({rules, selectors, declarations, importantBlocks});
NODE
```

Nesta árvore a saída foi `{ rules: 44, selectors: 54, declarations: 44, importantBlocks: 10 }`. Os outros dois blocos importantes do total 12 são o scoped/global em Svelte e o CSS injetado de nuvem.

## Estado e usos observados

- **Abas Estrutura/Inserir/Inspetor:** `frontend/svelte/src/motor/inspetorEsquerdo.ts` alterna `painel.hidden = nome !== atual`. `ui.css` estiliza botão e conteúdo das abas; `mobile-editor.css` também esconde painéis `[role="tabpanel"]` e define layout para `:not([hidden])`. Há uma segunda regra Svelte global para o inspetor esquerdo.
- **Aparência:** `frontend/src/ui/aparencia-editor.ts` cria a gaveta inicialmente com `hidden = true`, pode mostrá-la incorporada ou alterná-la; `aparencia-editor.css` também tem um botão de tema com `[hidden]`. Há regra de impressão que oculta a gaveta à parte.
- **Formatação/fontes:** `frontend/src/formatar.ts` alterna `hidden` no menu de fontes e na barra de formatação conforme seleção, perfil e Escape. A regra importante em `fontes-inline.css` alcança dois seletores, inclusive descendentes `[hidden]` dentro da barra. `ui.css` ainda tem uma regra distinta para a própria `.fmt-barra[hidden]` sem `!important`.
- **Ribbon:** `frontend/src/ui/ribbon-editor.ts` esconde shell, comandos indisponíveis e cartões sem ferramentas; a regra importante é `.ribbon-editor [hidden]`, portanto alcança descendentes criados dinamicamente.
- **Modo sugerir:** `frontend/src/ui/modo-sugerir.ts` inicia `.rv-popover` oculta e controla `hidden` da seleção. `modo-sugerir.css` agrupa esses dois alvos em uma regra importante; `.nav-revisoes[hidden]` tem outra regra normal separada.
- **Inserção focada:** `frontend/src/ui/foco-inserir.ts` e `ui/inserter-inline.ts` alternam itens/categorias e flyout. `foco-inserir.css` tem duas regras normais específicas para categorias/flyout e uma regra importante para descendentes `[hidden]` do flyout/paleta. Apenas essa terceira regra é um dos 12 blocos importantes do plano.
- **Conteúdo condicional e feedback:** código de `src/ui`, `app.ts`, `src/math` e `src/app` usa a propriedade `HTMLElement.hidden` para previews, painéis, erros, campos condicionais, avisos, marca de arrasto, navegação, listas e elementos opcionais. Em geral, várias dessas fontes contam com a regra nativa do atributo e/ou regras CSS normais escopadas. `ui.css`, `artbook.css`, `cuda.css`, `linha-tempo.css`, `modo-sugerir.css`, `foco-inserir.css` e `revisao-citacoes.mts` contêm outros seletores `[hidden]` sem `!important`.
- **Diálogo de nuvem:** `frontend/src/ui/figura-gerador-painel.ts` monta um `<dialog class="nuvem-dialogo">`, chama `showModal()` e injeta `.nuvem-dialogo [hidden] { display:none !important }` para seus filhos condicionais (previews, etc.). A regra cobre qualquer descendente com o atributo, não o estado modal do elemento raiz.
- **Editor TikZ:** `frontend/src/tikz/editor.ts` cria outro `<dialog>` e abre com `showModal()`. O código observado não usa `hidden` nele. Outros modais são `div`/`section` com `role="dialog"` e estados próprios, por exemplo classes/atributos.
- **Estilos inline e injetados:** a busca por `.style.display =` e atributos `style="…display:…"` encontrou display inline em tooltip/menu de comodidades, controles de coluna e conteúdo do diálogo TikZ; não encontrei o mesmo elemento sendo alternado por `hidden`. As propriedades inline do `<dialog>` TikZ são largura/altura máxima/overflow, não `display`. Há, porém, uma folha `<style>` dinâmica dentro do `<dialog>` de nuvem em `figura-gerador-painel.ts`: `.nuvem-dialogo{display:none}` e `.nuvem-dialogo[open]{display:flex}` controlam o root, enquanto `.nuvem-dialogo [hidden]{display:none !important}` controla seus descendentes. O comentário no fonte registra que um `display:none` em `style="…"` no root venceria a regra `[open]` e deixaria o modal invisível. Uma regra global author `!important` deve continuar respeitando esse desenho (não selecionar root sem `[hidden]`) e a migração da folha dinâmica para camada exige conferir seu encapsulamento e ordem; isso não foi exercitado no browser.
- **`hidden="until-found"`:** busca literal em `frontend/src`, `frontend/svelte/src`, `frontend/editor.html`, `frontend/index.html`, `frontend/css` e `backend` não encontrou uso atual. Há usos de `aria-hidden`, que não são o atributo HTML `[hidden]` e não devem entrar nesta contagem.

## Comparação das alternativas

### Uma regra global em `base`

`[hidden] { display: none !important }` centraliza a garantia de que o atributo HTML vence regras `display` normais e `!important` em camadas posteriores (a ordem de importância entre camadas é invertida). Também alcança filhos dinâmicos e atributos aplicados por Svelte/TS sem exigir uma regra nova em cada componente. É a proposta mais direta para o atributo ser interruptor comum.

Riscos/decisões: o seletor simples também alcançaria `hidden="until-found"`. A especificação HTML recomenda que esse estado use `content-visibility: hidden` em vez de `display: none`, para permitir revelação via “Find in page”/fragmento; `display: none` pode impedir a revelação. A regra global precisaria excluir esse valor (com comparação ASCII case-insensitive, p.ex. `:not([hidden="until-found" i])`) ou assumir explicitamente que o estado nunca será adotado. Além disso, uma regra global importante tem ampla superfície e passa a vencer declarações importantes nas camadas posteriores; não deve virar uma forma de esconder interface sem que o atributo exista.

### Guardas locais de estado visível, como `:not([hidden])`

Restringir regras de layout aos elementos ativos — por exemplo, `.painel-tab-conteudo:not([hidden]) { display: … }` — mantém a decisão junto ao componente e não define comportamento global para futuros elementos `until-found`. Isso exige encontrar **todas** as regras de autor que atribuem `display` a esses elementos e proteger cada estado visível; do contrário, uma declaração normal de autor (`display:block`, `flex`, etc.) pode vencer o estilo nativo que implementa `[hidden]`. A auditoria estática conta muitos seletores `[hidden]` que são relações/condições (`:has`, `:not`) e usos sem regra própria de display: não se deve simplesmente trocar as 12 declarações por 12 seletores ativos sem mapear os pares de layout.

Essa alternativa evita o importante global, mas conserva a necessidade de garantir hidden para componentes novos e filhos dinâmicos. A implementação poderia usar o estilo nativo do navegador para os casos sem conflito; nos casos com regra de layout, a guarda visível deve conter a declaração de `display` exata do estado ativo. `:not([hidden])` no seletor de layout não é equivalente a `display:none` no estado oculto se outro seletor mais específico ainda aplica `display`.

## Matriz proposta para validação futura

Em cada família, testar estado inicial, ocultar e revelar (e, onde aplicável, teclado/atributo de perfil). Conferir `hasAttribute('hidden')`, `getComputedStyle(el).display`, foco/seleção e ausência de deslocamento de layout. O teste visual precisa ocorrer depois da integração da Fase 1.

| Área/fixture | Estado oculto que deve ser exercitado | Estado visível a conferir | Particularidade |
|---|---|---|---|
| Painel esquerdo | cada uma das abas inativas (Estrutura, Inserir, Inspetor) | aba selecionada por clique e teclado | desktop e mobile; layout visível do tabpanel |
| Aparência | gaveta fechada; botão de tema inaplicável/oculto | abrir/fechar gaveta e mudar tema | variante incorporada e `@media print` |
| Formatação | barra sem seleção; menu de fontes fechado ou incompatível com perfil | selecionar texto; abrir/fechar menu via botão/Escape | testar atributo no contêiner e nos descendentes |
| Ribbon | grupo/comando sem ação disponível; ribbon recolhido | comando reaparece após contexto válido | cartões sem ferramentas e retorno do foco |
| Sugestões | popover fechado; seleção não disponível | seleção/popover abertos e fechados | Escape, clique externo e edição do documento |
| Inserção | categorias/itens indisponíveis; flyout fechado; controles descendentes | busca/perfil atualiza itens; abrir/submenu | exercitar regra local e regra descendente importante |
| Nuvem/figura | preview ausente (`[data-previa-documento]`/`[data-previa-bloco]`) | preview correspondente; fechar diálogo | o root `<dialog>` abre por `showModal()`, não por `hidden` |
| Painéis/ferramentas auxiliares | CUDA, linha do tempo, matemática, referência, erro/feedback, estados vazios | abrir conforme alvo/dados; fechar/limpar | várias regras são normais e precisam reter seus layouts próprios |
| Estado futuro opcional | fixture mínima com `hidden="until-found"`, se a aplicação pretende suportá-lo | busca ou navegação por fragmento remove o atributo e revela conteúdo | não há uso atual; não habilitar suporte sem preservar semântica |

Para cada caso, registrar a propriedade de `display` quando visível (não basta verificar que o nó existe), se o atributo foi removido na ação de revelar e se há controles focáveis indevidamente expostos enquanto ocultos. Não usar `<dialog open>` como proxy para `[hidden]`: seu ciclo `showModal()`/`close()` e top layer são um mecanismo distinto.

## Referência normativa e limite

A [seção de interação do HTML Standard sobre o atributo `hidden`](https://html.spec.whatwg.org/multipage/interaction.html#the-hidden-attribute) distingue os estados Hidden e Hidden Until Found, descreve a remoção do atributo ao revelar por busca/fragmento e alerta que CSS de autor pode cancelar a semântica. A [seção de rendering do HTML Standard](https://html.spec.whatwg.org/multipage/rendering.html#hidden-elements) recomenda estilo UA que não aplique `display:none` ao estado `until-found`. Essa referência explica por que uma regra global indiscriminada tem risco futuro; o código atual não usa esse estado. A matriz acima é um plano de aceite, não resultado de execução.

## Implementação e aceite da Fase 2 (2026-10-30)

A regra estrutural foi integrada em `base`, excluindo `until-found`; os 12
blocos locais foram removidos. `python3 frontend/tests/css-hidden.browser.py`
passou com abas, seleção/Inspetor, fixture autoral importante/inline e diálogo
científico real (catálogo vazio interceptado), incluindo fechar e recuperar foco.
Nenhum erro de página. A captura `estados-fase2` passou contra a referência:
310 itens iguais, 297 imagens em 15 perfis e PDFs completos. Build passou.
O orçamento passou de 104 para 93 importantes; `:global` passou de 15 para 14.
