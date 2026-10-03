# Guia de Clean Code - Projeto Artbook Editor

## Diagnóstico Inicial

Baseado na análise do código com base no guia de qualidade universal (code-review-skill), identificamos as seguintes oportunidades de melhoria:

## 1. ✅ Parameter Sprawl (Funções com 4+ parâmetros)

**Problema identificado:**
- `fatiaDePalavras(base, itens, de, ate, continua, larguraPx)` - 6 parâmetros
- `fatiaDeLinhas(base, linhas, de, ate, larguraPx)` - 5 parâmetros
- `fatiaDeItens(base, itens, de, ate, larguraPx)` - 5 parâmetros
- `varrer(txt, marcas, saida, contador, contadorMat, prof)` - 6 parâmetros
- `htmlDePalavras(itens, de, ate, ctx)` - 4 parâmetros
- `linhaDeBloco(b, ordem, ctx, citadas)` - 4 parâmetros

**Solução aplicada:**
- Criado arquivo `constants.js` com constantes centralizadas
- **Recomendação:** Converter parâmetros posicionais para options object

**Exemplo de refatoração:**

```javascript
// ❌ Antes
export function fatiaDePalavras(base, itens, de, ate, continua, larguraPx) {
  // ...
}

// ✅ Depois
interface FatiaParams {
  base: any;
  itens: any[];
  de: number;
  ate: number;
  continua: boolean;
  larguraPx: number;
}

export function fatiaDePalavras(params: FatiaParams) {
  const { base, itens, de, ate, continua, larguraPx } = params;
  // ...
}
```

## 2. ✅ Magic Strings

**Problema identificado:**
- Strings como `'texto'`, `'nota'`, `'codigo'` espalhadas por 72+ ocorrências
- Nomes de classes CSS hardcoded
- Tipos de campo hardcoded

**Solução aplicada:**
- Criado `constants.js` com todas as constantes centralizadas:
  - `COLUNA.TEXTO`, `COLUNA.NOTA`
  - `TIPO_CAMPO.TEXTO`, `TIPO_CAMPO.AREA`, `TIPO_CAMPO.ESCOLHA`
  - `TIPO_BLOCO.*` (todos os tipos de bloco)
  - `LINGUAGEM.*` (Julia, Python, C, etc.)
  - `CLASSE_CSS.*` (todas as classes CSS)
  - `DATA_ATTR.*` (todos os data-attributes)
  - `CAMPO_UMA_LINHA`, `CAMPO_TEXTO_CRU`
  - `CATEGORIA_PALETA.*`
  - `MEDICAO.*` (constantes numéricas)
  - `CREDITO_PADRAO`

**Próximo passo:** Substituir os magic strings pelo uso das constantes

**Exemplo de refatoração:**

```javascript
// ❌ Antes
if (b.coluna === 'texto') { ... }
if (def.colunaPadrao === 'nota') { ... }
const campos = ['numero', 'titulo', 'autor', 'credito'];

// ✅ Depois
import { COLUNA, CAMPO_UMA_LINHA } from './constants.js';

if (b.coluna === COLUNA.TEXTO) { ... }
if (def.colunaPadrao === COLUNA.NOTA) { ... }
const campos = CAMPO_UMA_LINHA;
```

## 3. ✅ Copy-Paste-with-Variation

**Problema identificado:**
- `fatiaDePalavras`, `fatiaDeLinhas`, `fatiaDeItens` têm estrutura muito similar
- Todas implementam lógica de fatiamento binário com busca linear
- Lógica de medir e criar sub-fatias duplicada

**Solução aplicada:**
- Extraída `maiorPrefixoQueCabe()` — a busca binária que as três funções repetiam
- Extraída `parDeCorte()` — a montagem do par `{ parte, resto }`
- Cada `fatiar()` ficou só com o que é específico do seu tipo

O ponto delicado: os três laços **não eram idênticos**. O que divergia virou
parâmetro explícito de `maiorPrefixoQueCabe()`:

| Fatia | `minimo` | `maximo` | Regra extra |
|---|---|---|---|
| `fatiaDePalavras` | 3 palavras | `total - 1` | viúva/órfã: 2 linhas de cada lado |
| `fatiaDeLinhas` | 2 linhas | `total - minimo` | — |
| `fatiaDeItens` | 1 item | `total - minimo` | — |

O parágrafo usa `total - 1` (e não `total - minimo`) porque quem julga o lado
que sobra nele é a regra de viúva/órfã, aplicada depois da busca.

**Exemplo de refatoração:**

```javascript
// ❌ Antes - o mesmo laço repetido 3 vezes, com limites ligeiramente diferentes
function fatiaDePalavras(base, itens, de, ate, continua, larguraPx) {
  // ...
  let melhor = -1; let lo = 3; let hi = total - 1;
  while (lo <= hi) {
    const meio = (lo + hi) >> 1;
    if (medir(/* ... */) <= espaco) { melhor = meio; lo = meio + 1; } else { hi = meio - 1; }
  }
  // ...
}
function fatiaDeLinhas(base, linhas, de, ate, larguraPx) { /* laço igual, lo = 2, hi = resta - 2 */ }
function fatiaDeItens(base, itens, de, ate, larguraPx)   { /* laço igual, lo = 1, hi = resta - 1 */ }

// ✅ Depois - DRY, com a divergência explícita
function maiorPrefixoQueCabe({ minimo, maximo, espaco, medirAltura }) {
  let melhor = -1;
  for (let lo = minimo, hi = maximo; lo <= hi;) {
    const meio = (lo + hi) >> 1;
    if (medirAltura(meio) <= espaco) { melhor = meio; lo = meio + 1; } else { hi = meio - 1; }
  }
  return melhor;
}

function parDeCorte({ criar, de, ate, n, continua }) {
  return {
    parte: criar(de, de + n, true),
    resto: (de + n < ate) ? criar(de + n, ate, continua) : null,
  };
}
```

**Efeito colateral:** o último parâmetro `larguraPx` das três funções era
**código morto** — um `const larguraPx = this.largura || 0` dentro de `fatiar()`
o sombreava, e o valor nunca era lido. Foi removido junto (e os 4 chamadores
que passavam `null` como último argumento). Isso também alivia o item 1.

## 4. ⏳ Funções Longas

**Problema identificado:**
- `app.js` tem 1072 linhas (muito grande)
- `desenharInspetor()` tem ~70 linhas
- `paginar()` tem muitas responsabilidades

**Situação** (extensão medida da assinatura até a primeira linha `}` na coluna 0):
- ✅ `paginar()` — 327 → 21 linhas (Fase 3a). A maior função de `paginar.js`
  agora é `distribuirColuna`, com 93.
- ✅ `app.js` — 1059 → 777 linhas, com `ui/palette.js`, `ui/listas.js`,
  `ui/inspetor.js` (Fase 3b) e `exportar.js` (Fase 3c). A maior função do
  arquivo agora é `desenharFolhas`, com 60.
- ✅ `gerarTeX` (88 linhas) — Fase 3c: virou quatro etapas em `exportar.js`.
- ❌ `marcarCelulasTabela` — **não era longa**. A medição anterior (77 linhas)
  estava errada.

**Correção de uma medição minha:** o script contava de uma função até a próxima
função *nomeada*, engolindo os listeners anônimos no meio. Isso inflou
`marcarCelulasTabela` (são **9** linhas, não 77) e `preencherColuna` (27, não
59). A lição vale registrar: antes de "consertar" uma função longa, confira que
ela é longa.

**A maior função que sobrou:** `criarEditor`, em `editar.js`, com 167 linhas —
e ela NÃO foi quebrada de propósito. É uma FÁBRICA, não lógica aninhada: são
~15 helpers pequenos e nomeados que compartilham estado de closure (`ativo`,
`timer`, `redesenhando`, `compondo`). Quebrá-la obriga a levar esse estado
junto, e `editar.js` não tem teste nenhum — é justamente o código de maior
consequência do app, o texto que o usuário digita. Fica como próximo passo,
DEPOIS de um teste de digitação no `retrato-app.py`.


#### Fase 3c: exportação (✅ COMPLETADA)

`referenciasCitadas`, `gerarBib` e `gerarTeX` saíram do `app.js` para
`exportar.js`, e `gerarTeX` foi quebrada em `preambulo`, `corpo`,
`rodapeDeReferencias` e `descargaDePranchas`.

O ganho não é só o tamanho: **exportação não toca no DOM**, então podia — e
agora pode — ser testada no Node. Antes disso ela era intestável, porque o
documento vinha de `st.doc` (estado de módulo) e o código morava no arquivo que
o Node não consegue carregar. Agora o documento entra por PARÂMETRO.

**Verificação:** o `retrato-app.py` passou a capturar também os arquivos
exportados (um `add_init_script` guarda o texto de todo `Blob` criado) e os
compara BYTE A BYTE. O `.tex` de 8099 bytes e o `.bib` de 304 bytes saíram
idênticos depois da mudança. Mais `exportar.test.mjs` (9 testes): a saída
inteira de um documento mínimo, os pacotes de tabela, a grade por capítulo,
a página de Referências, o `\nocite{*}` e a descarga de pranchas.


**Solução proposta:**
- Extrair módulos separados:
  - `ui/inspector.js` - Lógica do inspetor
  - `ui/palette.js` - Lógica da paleta
  - `ui/list.js` - Lógica da lista de blocos
  - `ui/references.js` - Lógica de referências
- Quebrar `paginar()` em funções menores:
  - `numerarBlocos()`
  - `distribuirPorPagina()`
  - `quebrarBlocosDivisiveis()`

## 5. ⏳ Variáveis Globais

**Problema identificado:**
- `app.js` tem muitas variáveis no escopo global do módulo:
  - `numerosAtuais`, `notasInfo`, `rotulosAtuais`
  - `celulaTabela`, `piscada`, `editorMat`, `editor`
- `paginar.js` tem `_medidor`, `_cacheMedidas` como globais

**Solução proposta:**
- Encapsular em classes ou módulos:
  - `PaginationState` - estado do paginador
  - `EditorState` - estado do editor
  - `UIState` - estado da interface
- Usar padrão Module com estado interno

**Exemplo de refatoração:**

```javascript
// ❌ Antes
let numerosAtuais = new Map();
let notasInfo = new Map();
let rotulosAtuais = new Map();

// ✅ Depois
class EditorState {
  constructor() {
    this.numeros = new Map();
    this.notas = new Map();
    this.rotulos = new Map();
  }
}

const state = new EditorState();
```

## 6. ⏳ Nesting Profundo

**Problema identificado:**
- Funções com if/else aninhados 3+ níveis
- Ternários encadeados

**Solução proposta:**
- Aplicar early return e guard clauses
- Usar lookup tables para substituir condicionais complexas

**Exemplo de refatoração:**

```javascript
// ❌ Antes
function processar(bloco) {
  if (bloco) {
    if (bloco.tipo === 'paragrafo') {
      if (bloco.dados.texto) {
        // lógica
      }
    }
  }
}

// ✅ Depois
function processar(bloco) {
  if (!bloco) return;
  if (bloco.tipo !== 'paragrafo') return;
  if (!bloco.dados.texto) return;
  // lógica
}
```

## 7. ⏳ Abstract Leaks

**Problema identificado:**
- Funções retornam estruturas internas (DOM nodes, mapas complexos)
- `paraMarcacao()` expõe estrutura do DOM

**Solução proposta:**
- Criar DTOs (Data Transfer Objects) para interfaces
- Esconder implementação interna

## 8. Dependências de ordem explícitas na interface

**Regra:** toda operação que mede posições para rolar, focar, selecionar ou
posicionar um controle deve executar depois das atualizações que afetam essas
medidas. Essa ordem deve aparecer no fluxo do código e no contrato das funções.

A sequência para o editor é: **montar páginas → aplicar a apresentação final
(empilhamento, visibilidade e alturas) → medir → rolar ou focar**.

Critérios para implementação e revisão:

- Um fluxo explícito deve coordenar as etapas dependentes, mesmo quando cada
  etapa pertence a um módulo diferente. Extrair módulos deve preservar essa ordem.
- Uma função que entrega páginas prontas para navegação deve aplicar também as
  transformações da bancada necessárias para calcular suas coordenadas. Se
  houver uma dependência assíncrona, deve oferecer uma conclusão explícita que
  o chamador aguarda antes de medir.
- `MutationObserver`, eventos e callbacks podem reagir a mudanças, mas não
  devem ser o único caminho para uma etapa exigida pela operação em andamento.
  Uma notificação pendente não significa que o layout já está pronto.
- Não resolver essa dependência com um atraso arbitrário em `setTimeout` ou
  com um `requestAnimationFrame` sem identificar o que precisa terminar. Para
  fontes, imagens ou transições que afetam a medida, aguardar a conclusão
  correspondente. Não é necessário aguardar recursos que não afetam o destino.
- Testar o controle que dispara a operação e as opções de apresentação que
  alteram a geometria. Conferir tanto a posição do bloco no documento quanto
  sua visibilidade e a rolagem após as atualizações agendadas. Um bloco criado
  no índice correto não prova que a navegação está correta.

**Caso que motivou a regra:** ao adicionar Código pelo `+` entre os blocos 8 e
9, os vizinhos e o índice estavam corretos. Porém, a rolagem era calculada antes
de o `MutationObserver` recolher novamente os pré-textuais empilhados. A área
saltava para o fim do documento. `desenharFolhas()` passou a chamar
`atualizarEmpilhamentoPretextuais()` antes de reaplicar destaques ou permitir
que a inserção medisse o destino.

**Regressão:** [testes-insercao-empilhada.py](../../testes/reconstrucao-svelte/testes-insercao-empilhada.py)
exercita o `+` da folha e a paleta lateral, com o empilhamento ligado e desligado,
e verifica vizinhos, código visível, rolagem e desfazer.

## Plano de Refatoração Prioritário

### Fase 1: Constantes (✅ COMPLETADA)
- [x] Criar `constants.js`
- [x] Substituir magic strings em `app.js` (7 ocorrências)
- [x] Substituir magic strings em `blocks/registry.js` (54 ocorrências)
- [x] Substituir magic strings em `paginar.js` (4 ocorrências)
- [x] Substituir magic strings em `editar.js` (3 ocorrências)
- [x] Substituir magic strings em `inline.js` (1 ocorrência)
- [x] Substituir magic strings em `state.js` (1 ocorrência)
- [x] Substituir magic strings em `exemplo.js` (2 ocorrências)

### Fase 2: Eliminar Duplicação (✅ COMPLETADA)
- [x] Extrair lógica de busca binária (`maiorPrefixoQueCabe`)
- [x] Criar função genérica de fatiamento (`parDeCorte`)
- [x] Refatorar `fatiaDePalavras`, `fatiaDeLinhas`, `fatiaDeItens`
- [x] Remover o parâmetro morto `larguraPx` das três (e dos 4 chamadores)
- [x] `web/paginar.test.mjs` — 12 testes do contrato do fatiador, no `check.sh`
- [x] Verificação diferencial contra a versão anterior: 56.952 comparações, 0 divergências

### Fase 3: Reduzir Funções Longas (✅ COMPLETADA)
- [x] Quebrar `paginar()` em funções menores — ver Fase 3a abaixo
- [x] Extrair módulo `ui/inspetor.js`
- [x] Extrair módulo `ui/palette.js`
- [x] Extrair módulo `ui/listas.js` (as duas listas + o arrasto)
- [x] (achado) `esc.js` — o `esc()` estava copiado byte a byte em 3 arquivos

#### Fase 3b: módulos de interface (✅ COMPLETADA)

`app.js` era 1059 linhas de cola de DOM. Saíram três módulos, cada um com uma
responsabilidade e uma FÁBRICA que recebe as pontas que são do app — o estado do
documento eles acessam direto pelo `state.js`, que é o dono:

| Módulo | O que leva | O que recebe pronto |
|---|---|---|
| `ui/palette.js` | os botões agrupados por categoria | onde montar, e o que fazer no clique |
| `ui/listas.js` | as duas listas, o clique de comando e o arrasto | numeração atual, referências citadas, redesenhar, destacar |
| `ui/inspetor.js` | o formulário do bloco selecionado | etiquetas, agendar, redesenhar, envio de imagem |

`app.js`: 1059 → 845 linhas.

**Verificação:** `web/testes/retrato-app.py` — o editor é executado num Chromium
headless e o HTML normalizado de cada painel é comparado antes/depois. Idêntico
nas três extrações, sem erro de console. É a única verificação que EXECUTA o
`app.js`; o `check.sh` só confere sintaxe, imports e o que o servidor entrega.

Dois achados no caminho:

- `redesenhoPendente` era estado MORTO: escrito em dois lugares e nunca lido.
  O comentário dizia que o redesenho pendente "sai quando o arrasto termina",
  mas quem redesenha é o `onEnd`. Removido.
- A extração do inspetor quase introduziu um bug de sombreamento: em
  `renderizar({ inspetor = false })` o parâmetro booleano `inspetor` escondia a
  instância do módulo, e `inspetor.desenhar()` chamaria método em booleano. A
  instância virou `inspetorUI`. (Vi lendo o diff; é o tipo de erro que o
  retrato pegaria na hora de rodar.)

#### Fase 3a: `paginar()` (✅ COMPLETADA)

As sete responsabilidades viraram sete etapas com nome, e `paginar()` só as
encadeia:

`numerarBlocos` → `montarCitacoes` → `montarCapitulos` → `distribuirColuna`
(com `medirFatias`, `alturaRodape` e `cortarParaCaber`) → `montarPaginas` →
`numerarFolios`.

| Função | Antes | Depois |
|---|---|---|
| `paginar` | 327 linhas | 21 |
| maior função do arquivo | 327 | 97 (`distribuirColuna`) |

**Verificação:** teste diferencial contra a versão anterior (git HEAD) — 11
documentos × 4 escalas de entrelinha, 44 comparações da saída **inteira**
(páginas, HTML de cada item, avisos, numeração, rótulos, citações):
**0 divergências**, sobre 266 páginas e 435 itens.

`web/paginar.documento.test.mjs` (26 testes) fixa o contrato: golden do exemplo
da aula 01, regras de fólio, e a garantia de que nenhum bloco nem nota
desaparece da paginação. `web/test-dom.mjs` centraliza o DOM falso (medida
determinística a partir do `artbook.css`, com ou sem medidas fixadas).

### Fase 4: Encapsulamento (✅ COMPLETADA — com correção do diagnóstico)

**Correção do diagnóstico:** as variáveis apontadas como "globais" nunca foram
globais. São `let` de MÓDULO, que em ESM já é escopo privado — nada vazava para
`window`. O problema real era outro: três variáveis que descrevem o MESMO
desenho, atualizadas em dois lugares diferentes.

- [x] `Medidor` (paginar.js) — o `#medidor` e o cache de alturas viraram uma
      instância com campos privados (`#el`, `#cache`), em vez de duas variáveis
      soltas no módulo. `medir()` e `limparCacheDeMedidas()` continuam sendo a
      superfície pública, agora delegando à instância.
- [x] `estadoDaTela` (app.js) — numeração, etiquetas e mapa das notas andam
      juntas porque descrevem o mesmo desenho; viraram UM valor, trocado de uma
      vez em vez de três `let` atualizados em dois lugares (o risco concreto era
      a lista numerar por uma paginação e o inspetor mostrar etiquetas de outra).
- [ ] `PaginationState` / `EditorState` como classes separadas — não feitos, ver abaixo

**Por que não criei as classes com os nomes do guia:**

- O projeto usa FÁBRICAS em toda a camada de interface (`criarPaleta`,
  `criarListasDeBlocos`, `criarInspetor`, `criarEditor`). O próprio guia oferece
  "Usar padrão Module com estado interno" como alternativa — foi o caminho
  seguido, para não conviver com dois idiomas no mesmo código.
- `celulaTabela`, `piscada`, `editor` e `editorMat` **não** foram agrupados.
  Juntar variáveis sem relação num objeto chamado "Estado" não é encapsular: é
  trocar quatro nomes claros por um nome vago mais quatro campos. Cada uma segue
  um `let` de módulo com comentário dizendo o que guarda.

**Como o acoplamento apareceu:** ao montar o teste diferencial da Fase 3a, o
cache de medidas produziu uma divergência FALSA entre as duas implementações —
ele era global ao módulo e não sabia da escala de entrelinha, então alturas
medidas num cenário vazaram para o seguinte, e os dois módulos limpavam o cache
em momentos diferentes. Com um dono único e campos privados, esse tipo de
acoplamento fica à vista em vez de escondido.

**Verificação:** os 39 testes de paginação (que exercitam o `Medidor` em todo
corte), o `check.sh` e o retrato estrutural — todos idênticos.

### Fase 5: Reduzir Nesting (✅ COMPLETADA)
- [x] Lookup table na cadeia de condicionais mais longa (`numerarBlocos`)
- [x] Early return onde a condição era um `if/else` de duas pontas (`equacao`)
- [x] Early return na cadeia de quatro ramos dentro do laço de `varrer`
- [x] O `4` mágico do limite de profundidade virou `LIMITE_DE_PROFUNDIDADE`
- [ ] Laços de coleta de `colherNotas` (4 níveis) — ver nota abaixo

**`numerarBlocos`:** sete `else if` sobre `b.tipo` viraram uma tabela
`numeradores[tipo](bloco)`. Acrescentar um tipo numerado passou a ser uma
entrada na tabela, sem tocar no laço. Os contadores saíram de seis `let` soltos
para um objeto `contagem`, e a equação não numerada virou early return.

Verificação: teste novo e direto da numeração em `paginar.documento.test.mjs` —
capítulos com e sem prefixo, seções, figuras/programas/tabelas/equações, as
chaves compostas da prancha (`id:linha:figura`) e a equação sem número.

**`varrer` (inline.js):** o destino do miolo de um delimitador — nota de rodapé,
equação, descer um nível, ou virar texto — era uma cadeia de quatro ramos DENTRO
de um laço que já tem o seu próprio fluxo de `continue`/`break`, o que obrigava a
ler duas máquinas de controle ao mesmo tempo. Virou `emitirMiolo()`, com um
`return` por caso e o limite de profundidade nomeado.

Verificação: é o trecho mais exercitado do projeto — os 39 testes de paginação e
o retrato (tela e arquivos exportados) passam por ele. Idênticos.

**Por que `colherNotas` ficou como está:** o aninhamento (páginas → coluna →
fatia → nota) é o formato dos dados, não uma condição mal escrita — aplainar
esconderia isso. E o resultado dela (`notasInfo`) alimenta a edição de nota no
pé da página, que o `retrato-app.py` ainda não exercita; sem verificação, o
ganho não paga o risco.

### Fase 6: Parameter Sprawl (✅ COMPLETADA)
- [x] `fatiaDePalavras`, `fatiaDeLinhas`, `fatiaDeItens` → options object
- [x] `htmlDePalavras`, `varrer` — ver nota abaixo
- [x] Construtores de HTML/TeX de `blocks/registry.js` — `celulaDaFigura`,
      `listagemDaPrancha`, `editorDaPrancha`, `htmlDaEquacaoComFigura` e
      `toTeXDaEquacaoComFigura` → options object. Os cinco tinham 4 parâmetros, e
      a chamada `celulaDaFigura(b, ctx, linha, { legenda, largura })` não dizia o
      que o primeiro nem o quarto queriam dizer. Ao converter, o corpo tem de
      renomear o parâmetro antigo (`b` → `bloco`) por INTEIRO: uma referência
      esquecida só aparece quando o caminho roda — foi o que os testes de
      paginação pegaram.
- [ ] Criar interfaces TypeScript (se adotar TS) — fora de escopo, o projeto é JS puro

As três construtoras de fatia passaram a receber um objeto nomeado:

```javascript
// ❌ Antes — o que é o `false` da quinta posição?
fatiaDePalavras(base, itens, 0, itens.length, false)

// ✅ Depois
fatiaDePalavras({ base, itens, de: 0, ate: itens.length, continua: false })
```

O argumento decisivo não foi estético: era a **divergência de aridade** entre as
três (`fatiaDePalavras` tinha 6 parâmetros, as outras 5) que escondia um
parâmetro morto — `larguraPx` nunca era lido, porque um `const larguraPx =
this.largura || 0` dentro de `fatiar()` o sombrava. Com objeto nomeado, esse tipo
de deriva aparece na hora.

**Por que não converti o resto:** `htmlDePalavras(itens, de, ate, ctx)` tem
`de`/`ate` com valor padrão (`de = 0`, `ate = itens.length`) — a chamada mais
comum é `htmlDePalavras(itens)`, que um objeto só deixaria mais longa. E
`varrer(txt, marcas, saida, contador, contadorMat, prof)` é recursiva: os quatro
últimos são estado acumulado que precisa CONTINUAR sendo um punhado de valores
mutáveis compartilhados, não um objeto novo por chamada. Nos dois casos,
converter seria cerimônia, não clareza.

## Benefícios Esperados

1. **Manutenibilidade:** Código mais fácil de entender e modificar
2. **Testabilidade:** Funções menores e mais focadas são mais fáceis de testar
3. **Reutilização:** Eliminação de duplicação aumenta reuso
4. **Segurança:** Constantes previnem erros de digitação
5. **Performance:** Menos repetição pode reduzir tamanho do bundle
6. **Onboarding:** Novos desenvolvedores entendem o código mais rápido

## Próximos Passos

1. Revisar este guia com a equipe
2. Priorizar fases baseadas em urgência e impacto
3. Aplicar refatorações incrementalmente (uma por commit)
4. Adicionar testes durante refatoração
5. Atualizar documentação conforme mudanças são feitas
6. Quebrar `criarEditor` (editar.js, 167 linhas) — depois de um teste de digitação

---

# Apêndice — revisão dos módulos da bancada

`bancada.mjs` (estado puro) e `bancada.js` (ligação com o DOM) são de outro
trabalho paralelo, não das fases acima. Revisados a pedido: as observações
abaixo foram levantadas SEM alterar os arquivos, para não colidir com quem os
estava escrevendo. Depois, a pedido explícito, a observação 1 foi corrigida
(`bancada.mjs` + um caso de teste em `bancada.test.mjs`); as outras duas ficam
como estão, para quem é dono do arquivo decidir.

O desenho é bom e vale dizer por quê: o estado é um módulo PURO (roda no Node,
tem 13 testes), a ligação com o DOM tem um único lugar que escreve
(`aplicar()`), e o trilho se informa por `MutationObserver` na lista em vez de
o app avisar — assim a bancada não precisa conhecer o paginador nem o inspetor.
`bancada.js` também carrega ANTES do `app.js`, o que aplica o tema sem piscar.

Três observações, nenhuma delas era bug em produção:

1. ~~**`letraDoBloco` parte caractere fora do BMP.**~~ **CORRIGIDO.**
   `texto[0]` devolvia meio par substituto: `letraDoBloco('🔬 Laboratório')` →
   `'\ud83d'`, que o navegador desenha como �. Passou a indexar por ponto de
   código (`[...texto][0]`), com teste próprio. O rótulo vem do registry e
   nenhum começa com emoji, então não disparava hoje — mas a função existe
   justamente para "o trilho não mentir". Limite que permanece: uma sequência
   de grafemas (bandeira, emoji com ZWJ) ainda cede só o primeiro ponto de
   código; resolver isso exigiria `Intl.Segmenter`, que é desproporcional para
   uma letra de trilho.

2. **`aplicar()` desreferencia elementos sem a guarda que o resto do arquivo
   usa.** Os listeners usam `elTema?.addEventListener(...)`, mas `aplicar()` faz
   `elTema.textContent = ...` direto. Os seis `id` existem no `index.html` hoje
   (conferido), então é latente: se um deles sumir do HTML, o módulo inteiro
   cai no boot em vez de degradar.

3. **`Object.freeze(TEMA)` / `Object.freeze(PAINEL)` ficam no fim do arquivo**,
   ~80 linhas depois das declarações. Congelar junto da declaração deixa a
   intenção onde ela é lida.

---

# Apêndice — pente fino do protótipo Svelte (`testes/reconstrucao-svelte/src`)

O guia acima foi escrito para o editor Vanilla. Esta seção aplica os MESMOS
critérios ao protótipo híbrido (casca Svelte + motor Vanilla), que tem código
próprio em `testes/reconstrucao-svelte/src`.

## O que a revisão encontrou

| Item do guia | Onde | O que foi feito |
|---|---|---|
| Código morto | 4 componentes + 3 módulos | Removidos (ver abaixo) |
| Magic strings | checkout, auth, serviços, store | `ETAPA_CHECKOUT`, `USUARIO`, `MENSAGEM`, `LATENCIA` |
| Copy-paste | modais, serviços, store | `Modal.svelte` + `modal.css`, `latencia.js`, `erroDaResposta` |
| Funções longas | `adapterVanilla.js`, `inspetorEsquerdo.js` | Quebradas em funções nomeadas |
| Nesting / lookup | `documentoStore.#criarBlocoVazio` | Tabela `CAMPOS_POR_TIPO` |

## 1. Código morto (o achado maior)

A montagem atual é híbrida: `EditorCompleto.svelte` injeta o `frontend/index.html`
real e deixa o runtime Vanilla cuidar do documento. Isso deixou órfãos ~1.100
linhas da UI simplificada anterior — nenhum arquivo as importava:

`BarraSuperior.svelte`, `PainelLateral.svelte`, `MenuVoz.svelte`,
`EditorFolhaReal.svelte`, `acoes/sortable.js`, `vendor/sortable.esm.js`,
`services/vozService.js` e `estilos/artbook-tema.css` (o tema real vem de
`frontend/css/ui.css` + `artbook.css`, que definem os mesmos `--ui-*`,
`--papel-*`, `* { box-sizing }` e `@font-face`).

Também saiu a simulação de sala do `docStore` (`salaColaboracao`,
`iniciarSalaColaborativa`, `encerrarSalaColaborativa`) e a constante
`ESTADO_VOIP`: o único consumidor era o `MenuVoz`.

**Lição:** um "componente" só é código se alguém o monta. O `CHECKPOINTS.md`
ainda listava essa camada como entregue; o teste E2E que a exercitava
(`testes-isolados.py`) estava quebrado havia tempo justamente por isso.

## 2. Magic strings viram constantes

Antes espalhadas pelos componentes e serviços:

```javascript
// ❌ Antes
let etapa = $state('planos');
if (b.coluna === 'texto') { ... }
this.#usuario = { ...this.#usuario, plano: 'pro', status: 'active' };
setTimeout(() => URL.revokeObjectURL(url), 10000);

// ✅ Depois
let etapa = $state(ETAPA_CHECKOUT.PLANOS);
if (b.coluna === COLUNA.TEXTO) { ... }
this.#usuario = { ...this.#usuario, plano: USUARIO.PLANO_PRO, status: USUARIO.STATUS_ATIVO };
setTimeout(() => URL.revokeObjectURL(url), LATENCIA.REVOGAR_BLOB);
```

## 3. Duplicação

- **Chrome dos modais.** Os quatro modais repetiam backdrop, card, cabeçalho,
  `.campo` e `.alerta-erro` no próprio `<style>`, além de repetir o
  `onclick` de parar propagação e o `Escape`. Agora há `Modal.svelte` (estrutura
  e comportamento) + `estilos/modal.css` (visual comum), com modificadores
  `.modal-card--auth|projetos|conta|checkout` para o que realmente difere.
- **Latência mock.** `simularLatencia` existia copiada em `authService`,
  `projetoService`, `paymentService` e na store; virou `services/latencia.js`.
- **Tradução de erro HTTP.** `projetoService` e `exportService` montavam o
  próprio `Error` a partir da `Response`; agora usam `erroDaResposta` do
  `apiClient`, que é o único lugar que marca `conflito` no 409.
- **Login/cadastro.** `AuthService.login` e `registrar` eram o mesmo corpo;
  viraram `#autenticar(email, senha, nome)`.
- **Reordenação.** A store repetia o `splice`/`splice` nos dois ramos (com e sem
  motor); virou `moverItem(lista, oldIndex, newIndex)`.

## 4. Funções longas

- `desenharFolhasNoContainer` (~60 linhas, três `continue`) virou
  `folhaPretextual`, `folhaPrancha`, `folhaComum`, `folhaEmBranco` e
  `reservarAlturasDaBancada`; os números soltos (`8` mm de vão, `0.62` de raio,
  `240` mm de papel) viraram constantes nomeadas.
- `montarAbasEditor` virou `moverPaineisOriginais`, `criarBarraDeAbas`,
  `criarAtivador`, `ligarNavegacao` e `indiceDaTecla` — o `% 3` e o `+ 2` do
  teclado deixaram de ser números mágicos.

## 5. Bugs latentes corrigidos

- `docStore.paleta()` usava `PALETA_BLOCOS` **sem importar** → `ReferenceError`
  no caminho sem motor.
- `ModalProjetos.excluirProjeto(id, e)` chamava `e.stopPropagation()` com `e`
  `undefined` (o template chamava só com o `id`).
- `config.lerEnv` lia `el.dataset.configName` fixo, em vez da chave derivada do
  nome (`VITE_USE_MOCK_BACKEND` → `configViteUseMockBackend`).
- `testes-backend-real.py` apagava **qualquer** projeto `e2e-*` da pasta
  compartilhada; agora rastreia só os IDs que a execução criou/renomeou.

## 6. O que NÃO foi mudado (de propósito)

- **`colherNotas` (adapterVanilla.js).** O aninhamento
  páginas → coluna → fatia → nota é o formato dos dados, não uma condição mal
  escrita; aplainar esconderia isso — mesma decisão já registrada na Fase 5.
- **`window.__testeSvelte`.** É a superfície de teste do protótipo
  (`testes-paridade.py`, `testes-backend-real.py` dependem dela). Continua.
- **`docStore` como projeção.** No modo híbrido o documento real é `state.doc`;
  a store segue sendo a projeção da UI. O débito está documentado em
  `CHECKPOINTS.md`, não é estilo.

## 7. Verificação

`npm run build`, `python3 testes-isolados.py` (reescrito para a montagem
híbrida, 8/8), `python3 testes-paridade.py` (101 IDs, abas, edição, foco,
scroll e pré-textuais), `testes-exemplo-tg-ita.py`, `testes-insercao.py` e
`testes-backend-real.py` (10/10).
