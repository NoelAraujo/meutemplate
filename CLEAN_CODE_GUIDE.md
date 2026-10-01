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

**Solução:**
- Criar função genérica `criarFatia()` que recebe estratégias específicas
- Extrair lógica comum de busca binária para função auxiliar

**Exemplo de refatoração:**

```javascript
// ❌ Antes - código duplicado em 3 funções
function fatiaDePalavras(base, itens, de, ate, continua, larguraPx) {
  // ... 50 linhas de lógica de fatiamento
}

function fatiaDeLinhas(base, linhas, de, ate, larguraPx) {
  // ... 40 linhas de lógica similar
}

function fatiaDeItens(base, itens, de, ate, larguraPx) {
  // ... 35 linhas de lógica similar
}

// ✅ Depois - DRY
function buscaBinariaDeCorte(medirFn, espaco, min, max) {
  // lógica compartilhada de busca binária
}

function criarFatia(config) {
  const { base, itens, renderFn, medirFn, minItens } = config;
  // lógica compartilhada de criação de fatia
}
```

## 4. ⏳ Funções Longas

**Problema identificado:**
- `app.js` tem 1072 linhas (muito grande)
- `desenharInspetor()` tem ~70 linhas
- `paginar()` tem muitas responsabilidades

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

### Fase 2: Eliminar Duplicação
- [ ] Criar função genérica de fatiamento
- [ ] Refatorar `fatiaDePalavras`, `fatiaDeLinhas`, `fatiaDeItens`
- [ ] Extrair lógica de busca binária

### Fase 3: Reduzir Funções Longas
- [ ] Extrair módulo `ui/inspector.js`
- [ ] Extrair módulo `ui/palette.js`
- [ ] Extrair módulo `ui/list.js`
- [ ] Quebrar `paginar()` em funções menores

### Fase 4: Encapsulamento
- [ ] Criar `PaginationState` class
- [ ] Criar `EditorState` class
- [ ] Mover variáveis globais para classes

### Fase 5: Reduzir Nesting
- [ ] Aplicar early return em todas as funções
- [ ] Usar lookup tables para condicionais complexas

### Fase 6: Parameter Sprawl
- [ ] Converter funções com 4+ parâmetros para options object
- [ ] Criar interfaces TypeScript (se adotar TS)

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
