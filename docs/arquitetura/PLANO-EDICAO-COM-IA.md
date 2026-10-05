# Plano — o aluno edita o projeto com a própria IA

> Data: 2026-10-04.
> Status: proposta. Pré-requisito já feito (ainda sem commit): salvar numa
> pasta do computador (`frontend/src/ui/armazem.mts`, `pasta-local.mts`) e
> recarregar quando o arquivo muda por fora (`conferirDisco` em
> `persistencia.mts`).

## Acompanhamento

Marque uma caixa quando a entrega correspondente estiver implementada e
verificada. As caixas refletem o estado conferido em 2026-10-04; arquivos de
trabalho que não aparecem no repositório não foram presumidos como concluídos.
Os dois pré-requisitos marcados já existem no código; o teste disponível do
armazém local passou, mas a recarga externa ainda não tem teste automatizado
listado neste plano.

- [x] Pré-requisito: salvar e carregar projetos numa pasta local
  (`armazem.mts`, `pasta-local.mts`).
- [x] Pré-requisito: detectar alterações feitas fora do editor e oferecer
  recarga (`conferirDisco` em `persistencia.mts`).
- [x] F0 — catálogo puro de tipos, campos e defaults integrado ao registry e
  ao formato do projeto.
- [x] F1 — extrair e normalizar respostas de IA, validar referências e cobrir
  os reparos com testes.
- [x] F2 — comparar trechos, aplicar alterações com segurança e desfazer em
  um passo.
- [x] F3 — pacote copiar/colar, revisão visual das mudanças e aplicação pela
  interface.
- [x] F4 — instruções e schema na pasta local, com recarga e reparo seguros.
- [ ] F5 — banco manual de provas com respostas reais de diferentes IAs.
- [ ] F6 — conector MCP (fase futura, depende da validação do fluxo F3).

## 1. Objetivo

Qualquer aluno, com **a IA que já usa**, consegue pedir à IA para mexer no
trabalho — organizar um rascunho em capítulos, padronizar legendas,
reestruturar uma seção, completar referências — e o resultado entra no editor
**sem quebrar a formatação e sem perder nada sem o aluno ver**.

A promessa ao aluno é uma frase: **a IA cuida do conteúdo; o editor garante a
formatação.** A IA nunca escreve margem, numeração ou legenda: ela preenche
blocos (`{"tipo":"figura","dados":{...}}`), e quem desenha é o editor.

### 1.1. "Qualquer IA" na prática

| IA do aluno | Como chega ao projeto | Fase |
| --- | --- | --- |
| ChatGPT, Claude.ai, Gemini no navegador (a maioria) | copiar e colar | F3 |
| Claude Code, Cursor, Copilot no VS Code, Claude Desktop | edita o `projeto.ndjson` na pasta | F4 (a pasta já existe) |
| Conectores MCP | chama ferramentas do editor | F6 (futuro) |

### 1.2. A garantia não é a IA acertar

Toda IA erra às vezes: devolve o arquivo dentro de ```` ```json ````, repete
um id, inventa um campo, traduz `"paragrafo"` para `"paragraph"`, corta a
resposta no meio. A garantia vem de três regras do editor, que valem para
todas as fases:

1. **Nunca quebra.** Nada do que a IA devolve entra no documento sem passar
   por extração, reparo e validação. Se não der para aproveitar, o documento
   da tela não muda.
2. **Sempre mostra o que mudou.** Antes de aplicar, o aluno vê os blocos
   alterados, adicionados e removidos. Remoção em massa ganha destaque.
3. **Erro vira instrução para a IA.** Cada erro tem uma mensagem pronta para
   colar de volta na conversa ("bloco 7: o tipo `paragraph` não existe; use
   `paragrafo`").

### 1.3. Figuras e fora do escopo

- **F3 não cria nem envia arquivos de imagem.** A IA pode criar e editar o
  bloco de figura — título, legenda, fonte e referência — e escolher uma
  imagem que já exista no projeto. Gerar uma imagem nova e incorporá-la ao
  projeto fica para uma fase própria, porque exige criar/importar o arquivo,
  confirmar a imagem e garantir que ela seja salva junto do trabalho. Isso
  mantém o fluxo de figuras no escopo sem prometer uma capacidade que a
  primeira versão não entrega.
- Aceitar ou recusar bloco a bloco (v1 aplica o conjunto; ver §10).
- Edição com IA dentro da sala de colaboração (v1 desabilita; ver §10).
- A exposição dos projetos de todos no servidor hospedado (`GET /api/projetos`
  sem identificação). É urgente, mas é outro plano.

---

## 2. O que existe hoje (levantamento)

| Arquivo | O que faz | Por que importa |
| --- | --- | --- |
| `src/projeto.mts` | `serializar`, `paraNDJSON`, `parsear`, `validar`, `migrar`, `abrir` | `abrir` é estrito: recusa o arquivo inteiro ao primeiro erro. É o certo para o disco, mas não para resposta de IA |
| `src/projeto.mts` · `TIPO_PARA_CHAVE` | chave curta de cada tipo (`c`, `s`, `p`…) | `subsecao`, `subsubsecao` e `pretextuais-unip` **não têm chave curta**: o `T` grava o nome inteiro. O mesmo vale para `backend/projeto_ndjson.py` |
| `src/blocks/registry/blocos/*.ts` | `defaults`, `fields`, HTML e LaTeX de cada tipo | **Não importa no Node** (MathLive exige `HTMLElement`). Por isso `projeto.test.mjs` mantém um espelho dos `defaults` à mão |
| `src/state.ts` | `aplicarBlocos(blocks)` com UM `checkpoint()`; `novoIdBloco()` | Aplicar a resposta da IA é um passo só de desfazer |
| `src/inline.ts` | sintaxe dentro do texto: `**`, `*`, `~nota~`, `$…$`, `\cite{}`, `\ref{}` | Vai para as instruções da IA |
| `src/exportar.ts` · `referenciasCitadas` | quais referências são citadas | Base para avisar sobre `\cite` sem referência |
| `src/ui/arvore-blocos.mts` | capítulo → seção → página (puro) | Dá o "trecho" de um capítulo ou seção |
| `src/ui/armazem.mts` | projetos numa pasta local; revisão = sha256 | A IA de disco edita aqui |
| `src/ui/persistencia.mts` · `conferirDisco` | recarrega quando o arquivo muda por fora | Hoje usa `abrir` estrito: arquivo que a IA quebrou vira só um aviso de "tem problemas" |
| `.devin/skills/artbook-editor/SKILL.md` | instruções para agentes, regras do TG ITA | Fonte do texto das instruções (§6) |

---

## 3. Arquitetura

Tudo o que decide é **puro** (sem DOM, testável no Node), na pasta nova
`src/ia/`. A interface só liga botões a essas funções. A regra do AGENTS.md
vale aqui: módulo puro não importa módulo de wiring.

```
                 ┌──────────── src/blocks/catalogo.mts (F0) ────────────┐
                 │ tipos, chaves curtas, nomes legíveis, campos e tipos │
                 │ de campo, defaults — a fonte única, importável no Node│
                 └───────┬──────────────────┬───────────────────┬───────┘
                         │                  │                   │
   copiar  ──►  ia/pacote.mts       ia/normalizar.mts     ia/schema.mts
   (F3)         trecho + instruções   reparo + validação    JSON Schema (F4)
                         │                  ▲
                         ▼                  │
                    área de           ia/extrair.mts  ◄── texto colado (F3)
                 transferência        acha os blocos       ou arquivo que a
                    → IA →            no texto da IA       IA editou (F4)
                                            │
                                            ▼
                                     ia/comparar.mts ──► janela "o que mudou"
                                            │
                                            ▼
                                     ia/aplicar.mts ──► st.aplicarBlocos()
```

Módulos novos:

| Módulo | Papel | Fase |
| --- | --- | --- |
| `src/blocks/catalogo.mts` | catálogo puro dos tipos e campos | F0 |
| `src/ia/extrair.mts` | texto qualquer → objetos JSON candidatos a bloco | F1 |
| `src/ia/normalizar.mts` | candidatos → blocos válidos + reparos + erros | F1 |
| `src/ia/citacoes.mts` | avisos de `\cite` sem referência e de referência nova | F1 |
| `src/ia/comparar.mts` | antes × depois de um trecho | F2 |
| `src/ia/aplicar.mts` | encaixa o trecho novo no documento | F2 |
| `src/ia/pacote.mts` | monta o texto que vai para a IA | F3 |
| `src/ia/instrucoes.mts` | o texto das instruções (pacote, AGENTS.md, CLAUDE.md) | F3/F4 |
| `src/ia/schema.mts` | JSON Schema do formato | F4 |
| `src/ui/editar-com-ia.mts` | janelas, botões, área de transferência | F3 |

---

## 4. F0 — Catálogo de campos importável no Node

**Progresso**

- [x] Definir os tipos, chaves curtas, nomes, aliases, perfis e descrições
  (`TIPOS_CATALOGO`); verificados com `catalogo.test.mjs` e build do frontend.
- [x] Registrar campos, tipos de campo, obrigatoriedade, valores válidos e
  defaults em `CATALOGO`; `catalogo.test.mjs` e `npm run typecheck` passaram.
- [x] Fazer `tipoPorNome()` resolver nome, chave curta e alias sem conflito;
  `catalogo.test.mjs` verifica aliases, acentos, `p`/`P` e perfis.
- [x] Migrar os defaults dos blocos do registry para o catálogo; typecheck,
  build e testes de projeto passaram.
- [x] Derivar `TIPO_PARA_CHAVE` de `projeto.mts` do catálogo; testes do
  catálogo e de projeto passaram.
- [x] Remover o espelho manual de defaults em `projeto.test.mjs`; o teste usa
  `CATALOGO` como registry puro.
- [x] Confirmar que backend e frontend usam as mesmas chaves curtas (teste em
  `projeto.test.mjs`).
- [x] Passar os testes de `catalogo.test.mjs` (9/9) e preservar o baseline
  conhecido (4 falhas em `paginar*` e 3 em `traducao-resumo`).

**Problema.** O reparo precisa saber, sem navegador, quais tipos existem,
quais campos cada um tem, de que tipo é cada campo e qual é o padrão. Hoje
isso mora no registry, que não importa no Node, e num espelho à mão no teste.

**Proposta.** `src/blocks/catalogo.mts`, só com dados:

```ts
export interface CampoCatalogo {
  chave: string;                      // 'texto'
  tipo: 'texto' | 'area' | 'simnao' | 'booleano' | 'numero' | 'imagem'
      | 'tabela' | 'linhas' | 'livre';
  inline?: boolean;                   // aceita a sintaxe do inline.ts
  descricao: string;                  // vai para a IA e para o schema
  valores?: readonly string[];        // 'simnao': ['sim', 'nao']
}
export interface TipoCatalogo {
  tipo: string;                       // 'paragrafo'
  chaveCurta?: string;                // 'p' (opcional: ver subsecao)
  nome: string;                       // 'Parágrafo'
  descricao: string;                  // para que serve, em uma frase
  aliases: readonly string[];         // ['paragraph', 'par', 'texto']
  perfis?: readonly string[];         // pretextuais-ita só em 'tg-ita'
  campos: readonly CampoCatalogo[];
  defaults: Readonly<Record<string, unknown>>;
}
export const CATALOGO: readonly TipoCatalogo[];
export function tipoPorNome(nome: string): TipoCatalogo | null; // aceita tipo, chave curta e aliases
```

- Cada `blocks/registry/blocos/<tipo>.ts` passa a **importar** os `defaults`
  do catálogo (fonte única). O `fields` do registry continua lá, porque tem
  partes dinâmicas (funções do bloco) que o catálogo não precisa.
- `TIPO_PARA_CHAVE` de `projeto.mts` passa a ser derivado do catálogo.
- O espelho de `projeto.test.mjs` é trocado pelo catálogo.
- Campos com valor `'sim'`/`'nao'` (`lista.marcada`, `equacao.numerada`,
  `codigo.quebra`) são `simnao`; campos booleanos de verdade
  (`tabela.listrada`, `prancha.mostrarTitulo`) são `booleano`. A IA confunde
  os dois, e o reparo precisa saber qual é qual.

**Pronto quando:** o registry e o `projeto.mts` leem do catálogo; os testes
de F0 passam; nenhum teste antigo muda de resultado (baseline: 4 falhas em
`paginar*` + 3 em `traducao-resumo`).

### Testes — `src/blocks/catalogo.test.mjs`

- [x] Todo tipo de `TIPO_BLOCO` (`constants.ts`) está no catálogo, e o catálogo
   não tem tipo fora de `TIPO_BLOCO`.
- [x] Chaves curtas são únicas; nenhum alias colide com tipo, chave curta ou
   alias de outro tipo.
- [x] As chaves curtas batem com `TIPO_PARA_CHAVE` de
   `backend/projeto_ndjson.py` (o teste lê o `.py` como texto e extrai o
   dicionário): servidor e navegador não podem discordar.
- [x] Para cada tipo, os `defaults` têm exatamente as chaves de `campos` que
   são obrigatórias, e cada default tem o tipo declarado (`simnao` ∈
   `valores`, `booleano` é boolean, `tabela` tem `linhas: string[][]`).
- [x] Um documento com um bloco de cada tipo, montado só com `defaults`, passa
   em `validar()` com o registro derivado do catálogo.
- [x] `tipoPorNome` acha pelo nome, pela chave curta e por alias, sem
   diferenciar maiúsculas e acentos (`'Parágrafo'`, `'paragrafo'`, `'p'`,
   `'paragraph'`); devolve `null` para desconhecido.
- [x] Tipos com `perfis` (pré-textuais) só aparecem em `tiposDoPerfil('tg-ita')`
   e `tiposDoPerfil('tcc-unip')`, respectivamente.

---

## 5. F1 — Extrair e normalizar (o núcleo do reparo)

**Progresso**

- [x] Extrair NDJSON limpo, cercas Markdown, objetos multilinha, arrays e
  wrappers (`src/ia/extrair.mts`).
- [x] Tratar vírgula sobrando, truncamento, cabeçalho, linha original e limites
  (`extrair.test.mjs`: 11 testes; TypeScript passou).
- [x] Normalizar chaves curtas/legíveis, tipos, aliases e perfis (`normalizar.mts`).
- [x] Reparar ids ausentes, duplicados ou de blocos fora do trecho.
- [x] Aplicar defaults; remover campos desconhecidos; executar coerções seguras.
- [x] Validar colunas, tabelas, pranchas e imagens existentes no projeto.
- [x] Gerar erros e avisos acionáveis sem repetir o texto do aluno.
- [x] Detectar citações sem referência e referências novas para conferência
  (`src/ia/citacoes.mts`; 7 testes passaram).
- [x] Criar 11 fixtures sintéticas com resultados esperados (`fixtures.test.mjs`, 11/11).
- [x] Passar os testes unitários de extração (11), normalização (14) e citações (7).

### 5.1. `extrair(texto)` — achar os blocos em qualquer resposta

Entrada: o texto que o aluno colou, ou o arquivo que a IA editou. Saída:

```ts
interface Extraido {
  objetos: Array<{ valor: unknown; linha: number }>; // na ordem em que aparecem
  cabecalho: Record<string, unknown> | null;         // {"f":"artbook/ndjson/1",…} se veio
  problemas: Problema[];                              // ver §5.3
}
```

Regras, nesta ordem:

| Código | Caso | Reação |
| --- | --- | --- |
| `X1` | NDJSON limpo, um objeto por linha | aceita |
| `X2` | dentro de cercas ```` ```json ````/```` ```ndjson ```` ou com texto antes e depois ("Aqui está o trecho:") | ignora o que não for JSON; reparo informado |
| `X3` | objeto em várias linhas (JSON formatado) | lido por um varredor de chaves balanceadas que respeita strings e escapes, não por `split('\n')` |
| `X4` | array `[ {...}, {...} ]` | cada elemento vira um objeto |
| `X5` | objeto `{ "blocks": [...] }` (forma do `serializar`) | idem |
| `X6` | vírgula sobrando antes de `}` ou `]` | removida só se o `JSON.parse` falhar sem ela; reparo informado |
| `X7` | resposta cortada (chave aberta no fim) | erro `cortada`: "a resposta parece ter sido cortada no bloco N; peça para a IA continuar de onde parou" |
| `X8` | nada que pareça bloco | erro `vazia` |
| `X9` | maior que 4 MB ou com mais de 3.000 objetos | erro `grande-demais` (protege a aba) |

### 5.2. `normalizar(extraido, contexto)` — candidatos → blocos válidos

`contexto` = `{ catalogo, perfil, idsDoTrecho, idsForaDoTrecho, imagensDoProjeto, chavesDeReferencia, novoId }`.

`novoId()` é o gerador de ids, **injetado**. `novoIdBloco` (de `state.ts`) é
puro e `state.ts` já é importado pelos testes Node (`perfis/state.test.mjs`,
`cola/dados.test.mjs`), então a interface pode passar `st.novoIdBloco`
direto. Mesmo assim `src/ia/` não importa `state.ts`: receber o gerador deixa
os testes determinísticos (ex.: um contador `b00000001`, `b00000002`, …, que
casa com o formato) e evita acoplar o núcleo puro ao módulo de estado. Todo
id criado dentro de `src/ia/` sai desse gerador — `aplicar` (§6.3) não cria
ids, porque recebe `novos` já normalizados.

Saída:

```ts
interface Normalizado {
  blocos: BlocoEstado[];       // prontos para comparar e aplicar
  reparos: Problema[];         // o editor consertou sozinho (amarelo)
  erros: Problema[];           // bloco descartado (vermelho)
  avisos: Problema[];          // aplicou, mas confira (azul)
}
interface Problema {
  codigo: string;              // 'N4-id-duplicado'
  posicao: number;             // índice do objeto na resposta (1, 2, 3…)
  id?: string;
  mensagem: string;            // para o aluno
  paraIA: string;              // para colar de volta na conversa
}
```

| Código | Caso | Reação |
| --- | --- | --- |
| `N1` | chaves legíveis (`id`, `tipo`, `dados`, `coluna`) ou curtas (`i`, `T`, `d`, `C`) | aceita as duas; mistura no mesmo objeto é reparo |
| `N2` | tipo por nome longo, chave curta ou alias (`paragraph`, `chapter`, `section`, `figure`, `table`, `equation`, `code`, `quote`, `list`, `reference`) | resolve por `tipoPorNome`; alias é reparo |
| `N3` | tipo desconhecido | erro; o bloco não entra; `paraIA` lista os tipos válidos |
| `N4` | `id` ausente | gera com `contexto.novoId()`; reparo |
| `N5` | `id` repetido na resposta | o segundo ganha id novo; reparo |
| `N6` | `id` de um bloco **fora** do trecho | id novo (senão o bloco de fora seria duplicado); aviso |
| `N7` | campo ausente | entra o `default` do catálogo; reparo |
| `N8` | campo desconhecido | removido; reparo (`paraIA`: "o campo `subtitulo` não existe em `capitulo`") |
| `N9` | tipo de campo errado | coerção pelo catálogo: array de strings → texto unido por linha em branco; número → string; `true`/`false` ↔ `'sim'`/`'nao'` conforme o campo; tabela com linhas de tamanhos diferentes → completa com `''`. Sem coerção possível: erro |
| `N10` | `coluna` inválida | volta para a coluna padrão do tipo; reparo |
| `N11` | imagem que o projeto não tem (`imagens/x.png` inventado, URL externa) | campo esvaziado; aviso: "a IA não pode criar imagens; escolha o arquivo no inspetor" |
| `N12` | tipo que não pertence ao perfil (pré-textuais ITA num Artbook) | erro |
| `N13` | cabeçalho com perfil diferente do documento | cabeçalho ignorado; aviso. **A IA nunca troca o perfil nem os metadados** |
| `N14` | prancha com `linhas` malformadas | passa por `normalizarPrancha`; o que sobrar inválido é erro |
| `N20` | a MESMA linha repetida (mesmo id e conteúdo) | a cópia sai; reparo. Mesmo id com outro conteúdo segue `N5` |
| `N21` | barra do LaTeX "comida" pelo JSON (`"\frac"` vira form feed + `rac`; `\beta`, `\theta`, `\rho`, `\nabla`, `\ref`) | a barra volta; reparo. Vale no campo `latex` e entre `$…$` (e no `\ref`) |
| `N22` | lista em Markdown (`- item`, `1. item`) dentro de um parágrafo | vira bloco `lista` entre os pedaços de texto; reparo |
| `N23` | decimal com vírgula no LaTeX (`0,8` sai "0, 8") | vira `0{,}8`; índices (`x_{1,2}`) e pares (`(1,2)`) ficam; reparo |
| `N24` | referência com chave do BibTeX ≠ `chave`, ou campos derivados fora do BibTeX | o BibTeX ganha a `chave` citada e autor/título/ano/detalhes saem dele; reparo |
| `N25` | equação marcada como figura com igualdades encadeadas ou unidade em `\text` | aviso: o motor não desenha (só uma igualdade, com números) |
| `N26` | `tituloApendice`/`tituloAnexo` começando por "Apêndice A:" | prefixo tirado (o template já escreve "APÊNDICE A –"); reparo |

Na extração, uma barra solitária de comando LaTeX (`"\cite"`, `"\eqref"`) — que
torna a linha JSON inválida e fazia o bloco inteiro sumir — é dobrada
(`escape-invalido`). Ao abrir pela pasta, um arquivo que abre mas tem LaTeX com
barra comida (`N21`) vai para a revisão em vez de abrir com a fórmula estragada.
A chave curta no formato do arquivo (`"T":"p"`) não é mais tratada como alias.

### 5.3. `citacoes(blocos, contexto)` — referências inventadas

É o erro de IA mais perigoso diante da banca, e por isso tem módulo próprio:

| Código | Caso | Reação |
| --- | --- | --- |
| `C1` | `\cite{chave}` ou `\citeonline{chave}` sem bloco de referência com essa chave (nem no documento, nem na resposta) | aviso forte: "citação a uma obra que não está nas referências" |
| `C2` | bloco de referência **novo** vindo da IA | aviso: "confira se esta obra existe: AUTOR, ano, título" (a verificação por DOI é da auditoria pré-banca) |
| `C3` | `\cite{a,b}` com uma das chaves faltando | `C1` só para a que falta |

A regex de citação é a de `bibliografia.ts` (`RE_CITACAO`), não uma cópia:
duas regras discordariam (mesmo cuidado já anotado em `inline.ts`).

**Pronto quando:** as respostas de `src/ia/fixtures/` (§9.2) produzem
exatamente os blocos, reparos, avisos e erros esperados, e todo `Normalizado`
com `erros` vazio passa em `validar()`.

### Testes — `src/ia/extrair.test.mjs`

- [x] NDJSON limpo de 3 linhas → 3 objetos, sem problemas (`X1`).
- [x] Cerca ```` ```json ```` com texto antes e depois → os mesmos 3 objetos e um
   reparo `X2`; idem cerca ```` ```ndjson ```` e cerca sem linguagem.
- [x] Objeto formatado em várias linhas, intercalado com objetos de uma linha
   → todos, na ordem (`X3`).
- [x] String com `{`, `}`, `\"` e `\n` dentro (`"texto":"use {chaves} e \"aspas\"`)
   não confunde o varredor.
- [x] Array → objetos (`X4`); `{"blocks":[…]}` → objetos (`X5`).
- [x] Vírgula sobrando é reparada só quando o parse falha; vírgula dentro de
   string não é tocada (`X6`).
- [x] Resposta cortada no meio do 4º objeto → 3 objetos + erro `X7` citando o 4º.
- [x] Texto sem JSON → erro `X8`; string vazia → erro `X8`.
- [x] Entrada de 4 MB + 1 byte → erro `X9` sem varrer o texto inteiro (o teste
   mede: termina em menos de 50 ms).
- [x] Cabeçalho `{"f":"artbook/ndjson/1",…}` na primeira posição vai para
    `cabecalho`, não para `objetos`.
- [x] `linha` de cada objeto aponta a linha do texto original (para a mensagem
    "bloco na linha 12").

### Testes — `src/ia/normalizar.test.mjs`

- [x] Bloco com chaves legíveis e com chaves curtas → mesmo `BlocoEstado` (`N1`).
- [x] Cada alias em inglês do catálogo resolve para o tipo certo, com reparo `N2`.
- [x] `"tipo":"titulo"` (não existe) → erro `N3`, com `paraIA` listando os tipos
   válidos do perfil; os outros blocos da resposta continuam.
- [x] Sem `id` → id vindo do gerador injetado no `contexto` (nos testes, um
   contador `b00000001`, `b00000002`, …), no formato de `novoIdBloco`
   (`/^b[a-z0-9]{8}$/`) (`N4`).
- [x] Dois blocos com o mesmo `id` → o primeiro mantém, o segundo ganha novo (`N5`).
- [x] `id` de bloco fora do trecho → id novo + aviso `N6`; o bloco de fora não é
   tocado.
- [x] Parágrafo sem `texto` → `texto` com o default + reparo `N7`.
- [x] `capitulo` com `subtitulo` → campo removido + reparo `N8`.
- [x] Coerções `N9`: `texto: ["a","b"]` → `"a\n\nb"`; `ano: 2024` → `"2024"`;
   `numerada: true` → `"sim"`; `listrada: "sim"` → `true`; tabela
   `[["a","b"],["c"]]` → `[["a","b"],["c",""]]`; `texto: {"x":1}` → erro.
- [x] `coluna: "lateral"` → coluna padrão do tipo + reparo `N10`.
- [x] Figura com `imagem: "imagens/inventada.png"` (fora de `imagensDoProjeto`)
    → campo vazio + aviso `N11`; com imagem do projeto → mantida.
- [x] `pretextuais-ita` num documento Artbook → erro `N12`.
- [x] Cabeçalho com `p.id: "artbook"` num documento TG ITA → ignorado + aviso
    `N13`; `literal`, `nocite`, perfil e metadados do documento não mudam.
- [x] Prancha legada (sem `linhas`) → normalizada; prancha com linha sem `id`
    → id gerado (`N14`).
- [x] Propriedade: para todo bloco produzido, `validar({blocks:[bloco]})` é ok.
- [x] Toda entrada de `erros` e `reparos` tem `mensagem` e `paraIA` não vazios,
    e `paraIA` não contém o texto do aluno (só posição, id, tipo, campo):
    colar os erros de volta não reenvia o trabalho.

### Testes — `src/ia/citacoes.test.mjs`

- [x] `\cite{silva2020}` com referência `silva2020` no documento → sem aviso.
- [x] `\cite{inventada2023}` → aviso `C1` com a chave.
- [x] `\citeonline{x}` segue a mesma regra.
- [x] `\cite{a,b}` com só `a` existente → um `C1`, para `b` (`C3`).
- [x] Referência nova na resposta e citada no mesmo trecho → `C2` (não `C1`).
- [x] Referência que já existia e voltou igual → nenhum aviso.
- [x] Usa a mesma regex de `bibliografia.ts`: o teste importa `RE_CITACAO` e
   confere que `citacoes` encontra exatamente as mesmas chaves num texto de
   amostra.

---

## 6. F2 — Comparar e aplicar

**Progresso**

- [x] Identificar blocos iguais, alterados, adicionados e removidos pelos ids.
- [x] Detectar movimentos pela ordem relativa, inclusive bloco movido e alterado.
- [x] Resumir campos antes/depois sem truncar os dados usados na comparação.
- [x] Sinalizar remoção em massa e exigir confirmação ao apagar o trecho inteiro.
- [x] Aplicar a resposta entre os vizinhos corretos sem alterar blocos externos.
- [x] Rejeitar ids em colisão e trechos pendentes que já não existem; gerar ids fica em F1.
- [x] Detectar mudanças feitas no trecho depois da exportação.
- [x] Validar o documento final e desfazer toda a aplicação com um Ctrl+Z.

### 6.1. O que é um "trecho"

O aluno escolhe o que a IA vai ver: **documento inteiro**, **capítulo**,
**seção** ou **blocos selecionados**. Um trecho é uma faixa contínua da ordem
do livro, identificada pelos ids (via `arvore-blocos.mts`).

Na exportação (F3), o editor guarda em memória (`sessionStorage`, sobrevive a
F5) a **exportação pendente**: `{ ids, assinatura, instante }`, em que
`assinatura` é o sha256 do NDJSON do trecho. Não depende de a IA devolver
nenhum marcador.

**Formato da resposta:** a IA devolve **o trecho inteiro**, na ordem nova.
Bloco que manteve o `id` = alterado (ou igual); bloco sem `id` ou com id novo
= adicionado; id que sumiu = removido. É o formato que menos depende de a IA
entender instruções de patch.

### 6.2. `comparar(antes, depois)`

```ts
interface Comparacao {
  iguais: string[];
  alterados: Array<{ id: string; campos: Array<{ campo: string; antes: string; depois: string }> }>;
  adicionados: string[];
  removidos: string[];
  movidos: string[];             // ids presentes nos dois lados cuja ordem relativa mudou
  remocaoEmMassa: boolean;       // removeu mais da metade do trecho (e ≥ 3 blocos)
  apagamentoTotal: boolean;      // trecho não vazio; resposta não contém blocos
  confirmacaoObrigatoria: boolean; // remocaoEmMassa ou apagamentoTotal
}
```

`movidos` é calculado pela **ordem dos ids**, não pelo conteúdo: compara-se a
subsequência dos ids presentes nos dois lados (ignorando adicionados e
removidos). Assim um bloco que a IA moveu **e** editou aparece nas duas
listas — `alterados` e `movidos` — e a janela o mostra como "movido e
alterado". Com o critério "mesmo conteúdo" esse bloco sairia como
`removido` + `adicionado` (ou só `alterado`), escondendo a mudança de ordem.

Os textos `antes` e `depois` são resumidos (até 160 caracteres, cortando na
palavra) para a janela; a comparação em si usa o valor inteiro.

### 6.3. `aplicar(blocosDoDocumento, idsDoTrecho, novos)`

Devolve o array novo do documento: o que vem antes do trecho, os `novos`, o
que vem depois. Não toca em blocos fora da faixa. A interface instala com
`st.aplicarBlocos()` (um checkpoint: **um Ctrl+Z desfaz a edição inteira da
IA**) e deixa o salvamento automático gravar.

`trechoMudou(blocosDoDocumento, pendente)`: o aluno editou o trecho enquanto
a IA trabalhava? Se a assinatura atual difere da exportada, a janela avisa
"você mudou este trecho depois de copiar; aplicar substitui essas mudanças" e
compara com o trecho **atual** (não com o exportado).

**Pronto quando:** comparar e aplicar cobrem os casos abaixo, e o documento
resultante sempre passa em `validar()`.

### Testes — `src/ia/comparar.test.mjs`

- [x] Trecho igual → tudo em `iguais`, listas vazias.
- [x] Um campo mudado → `alterados` com o campo, `antes` e `depois` resumidos.
- [x] Bloco novo no meio → `adicionados`; os vizinhos continuam `iguais`.
- [x] Bloco sumido → `removidos`.
- [x] Dois blocos trocados de lugar → `movidos`, não alterados.
- [x] Bloco **movido e alterado** na mesma resposta → entra em `movidos` e em
   `alterados` (a janela mostra "movido e alterado"); adicionados e removidos
   não contam no cálculo da ordem relativa.
- [x] Alteração + adição + remoção juntas, na mesma resposta.
- [x] Remover 4 de 6 blocos → `remocaoEmMassa: true`; remover 1 de 2 → `false`
   (o mínimo de 3 evita o alerta de remoção em massa em trecho pequeno).
- [x] Resposta vazia para trecho não vazio → `apagamentoTotal: true` e
   `confirmacaoObrigatoria: true`, mesmo quando o trecho tem menos de 3
   blocos; resposta vazia para trecho já vazio → ambos `false`.
- [x] Resumo corta na palavra e com reticências; texto curto não ganha
   reticências.
- [x] Campos de objeto (tabela, linhas da prancha) comparam por valor, não por
    referência.

### Testes — `src/ia/aplicar.test.mjs`

- [x] Trecho no meio: blocos antes e depois do trecho ficam idênticos (mesmos
   objetos), na mesma ordem.
- [x] Trecho no início e no fim do documento.
- [x] Documento inteiro como trecho.
- [x] Resposta vazia para trecho não vazio → o trecho some; a comparação marca
   `apagamentoTotal` e `confirmacaoObrigatoria`, mesmo em trechos pequenos.
- [x] Ids novos em colisão com blocos externos são rejeitados; ids são gerados em F1.
- [x] O resultado passa em `validar()`.
- [x] `trechoMudou`: assinatura igual → false; um caractere mudado no trecho →
   true; mudança fora do trecho → false.
- [x] Exportação pendente de um trecho cujos ids não existem mais (o aluno
   apagou o capítulo) → erro claro, não aplica.

---

## 7. F3 — Copiar para a IA e colar a resposta (qualquer navegador)

**Progresso**

- [x] Montar instruções versionadas com sintaxe inline e formato de resposta.
- [x] Incluir catálogo resumido, regras do perfil e referências do projeto
  (`pacote.test.mjs`, 8 testes; ESLint passou).
- [x] Montar pacote em `src/ia/pacote.mts` com somente o trecho escolhido,
  chaves legíveis e pedido no fim (`pacote.test.mjs`: 8/8 passaram).
- [x] Selecionar documento, capítulo, seção ou blocos contíguos (`src/ia/trecho.mts`).
- [x] Mostrar caracteres e estimativa de tokens, com aviso de contexto configurável.
- [x] Copiar pela Clipboard API e oferecer alternativa manual de Ctrl+C.
- [x] Avisar que o conteúdo será enviado ao serviço de IA escolhido pelo aluno.
- [x] Conferir resposta e mostrar reparos, avisos, erros e resumo das mudanças.
- [x] Copiar instruções de correção sem incluir o conteúdo do trabalho.
- [x] Confirmar remoções perigosas, aplicar em um passo e permitir cancelar/desfazer.
- [x] Fazer ida e volta sem mudança e passar os E2E do navegador (exemplo
  Palmeiras: 49/49 blocos; Chromium cobre seleção de capítulo, copiar/colar,
  aplicar, cancelar, desfazer, erro, edição externa e colaboração).

### 7.1. `montarPacote({ doc, idsDoTrecho, perfil })`

O texto copiado tem, nesta ordem:

1. **Instruções** (de `instrucoes.mts`, com versão): o que é o projeto; que a
   resposta deve ser **só** o trecho em NDJSON, um bloco por linha; manter o
   `id` dos blocos que continuam; não inventar tipos nem campos; não inventar
   imagens; só citar com `\cite{}` chaves da lista de referências, ou
   acrescentar a referência como bloco; a sintaxe dentro do texto
   (`inline.ts`).
2. **Tipos de bloco**: os tipos do trecho e os comuns (capítulo, seção,
   parágrafo, lista, figura, tabela, equação, referência), com campos e
   descrições do catálogo. Os tipos que não aparecem ficam só com nome e uma
   frase, para não gastar contexto.
3. **Regras do perfil** (TG ITA: legenda de figura abaixo, de tabela acima,
   "Figura 4.1 - Título", fonte na legenda…), vindas de `SKILL.md` e
   guardadas junto do perfil. O Artbook tem as suas.
4. **Referências do projeto**: chave, autor, ano e título de **todas** as
   referências, mesmo as fora do trecho. É o que deixa a IA citar certo.
5. **O trecho**, com **chaves legíveis** (`{"id":…,"tipo":"paragrafo","dados":{…}}`).
   O arquivo em disco continua com chaves curtas; o leitor aceita as duas
   (`N1`). A escolha legível será conferida com dados em F5.
6. **"SEU PEDIDO:"** no fim, em branco, para o aluno escrever.

`tamanhoEstimado(pacote)` = caracteres ÷ 4, apresentado como **estimativa
aproximada**, não como contagem exata de tokens. Modelos diferentes contam
texto de formas diferentes; não se presume qual serviço o aluno vai usar.
Na primeira versão, acima de 24 mil tokens estimados a janela recomenda
selecionar um trecho menor, mostra o tamanho em caracteres e permite copiar
mesmo assim. Esse é um aviso de contexto, não um limite universal de modelo.
O F5 mede o tamanho em que as tarefas continuam funcionando em cada IA e
orienta a revisão do valor e da mensagem.

### 7.2. Interface (`src/ui/editar-com-ia.mts`)

Menu novo na barra, **IA**, com dois itens. Também no cabeçalho do capítulo e
da seção na lista de blocos ("editar com IA").

**Janela "Copiar para a IA":**
- escolha do trecho (documento / capítulo atual / seção atual / selecionados);
- tamanho estimado;
- **copiar** (Clipboard API; sem permissão, a área de texto já vem
  selecionada para Ctrl+C);
- passo a passo de três linhas: "cole no ChatGPT, Claude ou Gemini; escreva o
  pedido no fim; copie a resposta inteira e volte aqui";
- aviso de privacidade: o texto vai para o serviço de IA em que o aluno colar.

**Janela "Colar resposta da IA":**
- área de texto + **conferir**;
- resultado em três faixas: reparos (amarelo, recolhidos), avisos (azul),
  erros (vermelho), com **copiar erros para a IA**;
- lista do que muda: cada bloco alterado, movido, adicionado e removido, com
  resumo antes/depois; remoção em massa e citações `C1` no topo;
- quando `confirmacaoObrigatoria` for verdadeiro, aviso destacado explica
  quantos blocos serão removidos e exige confirmação explícita antes de
  habilitar **aplicar**; isso inclui resposta vazia para qualquer trecho não
  vazio, mesmo que tenha um único bloco;
- **aplicar** (um passo de desfazer) e **cancelar**;
- sem exportação pendente (o aluno colou sem ter copiado), o trecho é o
  documento inteiro, e a janela diz isso.

No modo colaborativo, os dois itens ficam desabilitados com a explicação
"saia da sala para editar com IA" (§10).

**Pronto quando:** os testes de pacote passam; o E2E da §9.3 passa; um
trabalho de exemplo (`exemploPalmeiras`) faz a ida e volta sem nenhuma
mudança.

### Testes — `src/ia/pacote.test.mjs`

- [x] Documento montado com defaults de todos os tipos do perfil volta sem
   diferenças por `extrair` → `normalizar` → `comparar` (`pacote.test.mjs`).
- [x] `exemploPalmeiras()` volta sem mudanças (`pacote-exemplo.test.mjs`, 1/1;
   imagens absolutas só são preservadas quando já pertencem ao projeto).
- [x] O pacote tem as seções na ordem da §7.1, cada uma com seu título fixo (a
   UI e o banco de provas procuram por eles).
- [x] Os tipos do trecho aparecem com campos completos; um tipo ausente do
   trecho e fora dos comuns aparece só com o nome.
- [x] Todas as chaves de referência do documento aparecem, inclusive as de fora
   do trecho.
- [x] Perfil TG ITA inclui as regras de legenda; Artbook não inclui.
- [x] O trecho sai com chaves legíveis, e só os blocos do trecho.
- [x] Termina com a linha `SEU PEDIDO:`.
- [x] `tamanhoEstimado` de um texto de 400 caracteres é 100.
- [x] A interface identifica o valor como estimativa e mostra também o total
   de caracteres (`resumoTamanho()`; `pacote.test.mjs`, 8/8).
- [x] As instruções carregam a versão (`instrucoes v1`), para o banco de provas
   saber com que texto cada resultado foi medido.

### Testes — `src/ia/instrucoes.test.mjs` (parte F3)

- [x] O texto cita todos os marcadores de `inline.ts` (`**`, `*`, `` ` ``, `==`,
   `__`, `~~`, `~nota~`, `$`, `$$`, `\cite`, `\citeonline`, `\ref`, `\eqref`).
- [x] Não cita nenhum tipo fora do catálogo (o teste extrai os nomes entre
   crases e confere com `tipoPorNome`).

---

## 8. F4 — IA que edita o disco

**Progresso**

- [x] Gerar `AGENTS.md` com instruções do perfil e formato do arquivo
  (`pasta-instrucoes.test.mjs`: 7 testes passaram).
- [x] Gerar `CLAUDE.md` apontando para `AGENTS.md`.
- [x] Gerar `artbook.schema.json` a partir do catálogo (`src/ia/schema.mts`;
  4 testes, lint e typecheck passaram).
- [x] Atualizar somente arquivos gerados pelo editor em versão anterior.
- [x] Preservar arquivos sem marcador, escritos ou personalizados pelo aluno.
- [x] Recarregar diretamente projetos válidos alterados por fora (`direto` em `recarregar.mts`).
- [x] Encaminhar projetos recuperáveis para a revisão de mudanças da F3
  (abrir/restaurar abre a mesma comparação; cancelar mantém a tela; Aplicar
  renderiza e agenda a gravação com backup; `recarga-projeto.test.mjs`).
- [x] Fazer backup do arquivo quebrado antes de gravar a versão reparada
  (`armazem.gravar` preserva byte a byte a versão inválida; `armazem.test.mjs`, 16/16).
- [x] Manter o documento atual intacto quando o arquivo externo não puder ser reparado
  (`recarregar.test.mjs`, 5/5; caso irrecuperável preserva snapshot e não retorna documento substituto).
- [x] Passar testes unitários de schema (`schema.test.mjs`, 4/4).
- [x] Passar testes unitários de permissões, geração e recarga.
- [x] Passar o E2E de edição em disco no servidor e na pasta local OPFS: arquivo
  externo recuperável, tela atual preservada durante a revisão, Aplicar grava
  a versão canônica e `projeto.ndjson.backup` conserva byte a byte o original;
  `AGENTS.md` e `artbook.schema.json` são gerados (`testes/ia/copiar-playwright.py`, Chromium).

Os três fluxos de F4 estão implementados e cobertos pelos testes abaixo.

### 8.1. Instruções na pasta

Ao escolher a pasta (e ao criar um projeto nela), o editor grava na raiz:

- `AGENTS.md`: instruções completas para agentes (formato **do arquivo**, com
  chaves curtas; tipos; regras do perfil; "recarregue o editor"; "não apague
  `projeto.ndjson.backup`");
- `CLAUDE.md`: uma linha, `@AGENTS.md` (o Claude Code lê o `CLAUDE.md` e
  segue a importação);
- `artbook.schema.json`: o JSON Schema de §8.2.

**Política de sobrescrita:** cada arquivo gerado começa com o marcador
`<!-- gerado pelo editor Artbook: instrucoes vN -->` (no JSON, o campo
`$comment`). O editor só escreve se o arquivo não existe, ou se existe com o
marcador de uma versão **menor**. Arquivo sem marcador (o aluno escreveu o
dele) nunca é tocado.

### 8.2. `gerarSchema()` — JSON Schema do arquivo

Gerado do catálogo: o cabeçalho (`f`, `v`, `l`, `n`, `p`, `m`) e um
`oneOf` com um esquema por tipo (`T` constante, `d` com as propriedades e os
tipos do catálogo, `required` = campos obrigatórios,
`additionalProperties: false`). Serve para o agente se conferir; o editor
continua usando `normalizar`, que é mais tolerante que o schema.

### 8.3. Recarregar com reparo

Hoje, se a IA quebra o `projeto.ndjson`, o `conferirDisco` chama `abrir()`, que
recusa o arquivo, e o aluno só vê "tem problemas". Com F1 pronto:

1. `abrir()` estrito passou → recarrega como hoje.
2. Falhou → `extrair` + `normalizar` do arquivo inteiro (trecho = documento).
   - Aproveitável → abre a mesma janela "o que mudou" da F3, com os reparos;
     aplicar grava o arquivo **consertado** (o `.backup` guarda o que a IA
     escreveu).
   - Não aproveitável → aviso com **copiar erros para a IA** e o documento da
     tela intacto (comportamento atual, com mensagem melhor).

**Pronto quando:** os testes abaixo passam e o E2E da pasta (§9.3) cobre o
arquivo quebrado por fora.

### Testes — `src/ia/schema.test.mjs`

- [x] O schema tem um ramo por tipo do catálogo, com `T` igual à chave curta (ou
   ao nome, nos tipos sem chave curta).
- [x] `required` de cada ramo = campos obrigatórios do catálogo.
- [x] Exemplos NDJSON montados dos defaults do catálogo (no formato a incluir
   no `AGENTS.md`) passam por validador mínimo no teste, conferindo tipos,
   `required` e `additionalProperties`, sem dependência nova.
- [x] Um bloco com campo inventado falha no validador mínimo (prova de que o
   validador do teste não aceita tudo).

### Testes — `src/ia/instrucoes.test.mjs` (parte F4)

Com a pasta em memória (`PastaFalsa`, hoje em `armazem.test.mjs`, movida para
`src/ui/pasta-falsa.mjs`, um ajudante fora do padrão `*.test.mjs`):

- [x] Pasta vazia → grava `AGENTS.md`, `CLAUDE.md` (importa as instruções e a
   skill do Claude), `artbook.schema.json` e a skill específica do template
   ativo em `.claude/skills/editar-projeto-artbook/SKILL.md` e
   `.agents/skills/editar-projeto-artbook/SKILL.md`. A skill acompanha o perfil
   quando ele muda e descreve operações compatíveis, sem substituir arquivos
   personalizados.
- [x] Pasta escolhida (a que contém os projetos) → uma skill por template em
   `.claude/skills/template-<id>/SKILL.md` e `.agents/skills/template-<id>/SKILL.md`
   (artbook, tg-ita, tcc-unip), gravadas ao escolher a pasta ou no primeiro
   salvamento da sessão. As skills e o `AGENTS.md` ensinam a EDITAR o arquivo
   (não o pacote de copiar e colar): formato `{"i","T","d"}`, uma linha-modelo
   por tipo gerada do catálogo, receitas (texto, seção, referência ABNT,
   figura, equação como figura, pré-textuais), apêndice/anexo UNIP em passos e
   a conferência do JSON. Os arquivos da pasta têm versão própria
   (`VERSAO_ARQUIVOS_INSTRUCOES = 4`).
- [x] Validado com Claude Haiku numa pasta real (projeto TCC UNIP): tabela no
   Apêndice A, capa/orientação/dedicatória/resumo, figura com imagem e
   `\ref`, equação convertida em gráfico, referências ABNT com `\cite` e
   `\citeonline`, reescrita/inserção de seção/remoção de bloco. Cada edição
   abriu no editor sem reparo e renderizou no lugar certo.
- [x] Teste de resistência: Haiku escreveu um TCC TCC UNIP de engenharia civil
   página por página (30 pedidos, sessões novas, 67 páginas renderizadas). O que
   ele errou e virou regra na skill ou reparo no código: apagar a linha dos
   pré-textuais ao inserir (receitas em Python que só inserem, conferência que
   conta blocos e acha ids repetidos); lista em Markdown no parágrafo (`N22`);
   mencionar norma sem citar (conferência acusa); chave do BibTeX copiada do
   exemplo (`N24` e o `.bib` exportado usa a chave citada); subseção no lugar de
   seção (o nível vem do número); equação-figura que o motor não desenha (`N25`
   e regra concreta); decimal `0,8` (`N23`); título "Apêndice A: …" (`N26`);
   resultados de software inventados (regra: marcar [PREENCHER]); pedido de
   revisão tratado como texto a escrever. Limites que só o autor pega: contas e
   unidades erradas no dimensionamento, e o autorrelato de palavras inflado.
- [x] Arquivos de instrução com marcador de versão anterior → atualizados para
   a versão vigente.
- [x] Arquivos com marcador da versão atual → não reescritos (o teste confere que
   `createWritable` não foi chamado).
- [x] `AGENTS.md` sem marcador (escrito pelo aluno) → intocado; os outros dois
   arquivos são gravados normalmente.
- [x] Erro de permissão ao gravar as instruções não impede salvar o projeto: a
   função devolve o problema, e quem chama só registra no diagnóstico.

### Testes — recarregar com reparo (`src/ia/recarregar.test.mjs`)

A decisão de §8.3 fica numa função pura,
`decidirRecarga(textoDoDisco, contexto) → { tipo: 'direto' | 'reparo' | 'falha', … }`:

- [x] Arquivo válido → `direto`.
- [x] Arquivo com um bloco sem `id` e outro com alias `paragraph` → `reparo`, com
   os dois reparos listados.
- [x] Arquivo cortado ao meio → `falha`, com erro `X7` e `paraIA`.
- [x] Arquivo com cabeçalho de outro perfil → `reparo` com aviso `N13`; o perfil
   do documento é mantido.

---

## 9. Testes: o mapa completo

**Progresso**

- [x] Executar testes unitários de catálogo, extração, normalização e citações
  (41/41 passaram).
- [x] Executar testes unitários de comparação, aplicação, pacote e instruções
  (27/27 passaram).
- [x] Executar testes unitários de schema (4/4 passaram).
- [x] Executar testes unitários de recarga com reparo (5/5 passaram).
- [x] Conferir que as 11 fixtures têm resultado esperado e usam apenas texto
  sintético (`fixtures.test.mjs`: 11/11 passaram).
- [x] Executar E2E de cópia, colagem, aplicação, cancelamento e Ctrl+Z
  (Chromium, com documento sintético; alteração aplicada e desfeita em um passo).
- [x] Executar E2E de resposta inválida e cópia segura dos erros
  (`testes/ia/copiar-playwright.py`: Aplicar fica desabilitado e a correção
  copiada não contém o texto reservado do bloco).
- [x] Executar E2E de trecho alterado durante a ida à IA
  (Chromium: editar após copiar mostra o aviso antes de aplicar).
- [x] Executar E2E de apagamento total e confirmação explícita
  (cancelar preserva o documento; confirmar remove o trecho).
- [x] Executar E2E de edição em disco, backup e reparo no servidor e em pasta
  local OPFS (`testes/ia/copiar-playwright.py`, Chromium; arquivos originais
  comparados byte a byte; instruções e schema conferidos).
- [x] Executar E2E dos controles desativados em sala colaborativa
  (`testes/ia/copiar-playwright.py` sobe sinalizador local e cria sala de teste).
- [x] Registrar resultados de modelos reais com conteúdo sintético e sem dados
  identificáveis (28 respostas em `docs/relatorios/F5-*.md`; chamadas CLI/API,
  sem histórico de conta; as interfaces web seguem pendentes).

### 9.1. Unitários (Node, `node --test`)

| Arquivo | Fase | Casos |
| --- | --- | --- |
| `src/blocks/catalogo.test.mjs` | F0 | 7 |
| `src/ia/extrair.test.mjs` | F1 | 11 |
| `src/ia/fixtures.test.mjs` | F1 | 11 |
| `src/ia/normalizar.test.mjs` | F1 | 16 |
| `src/ia/citacoes.test.mjs` | F1 | 7 |
| `src/ia/comparar.test.mjs` | F2 | 11 |
| `src/ia/aplicar.test.mjs` | F2 | 8 |
| `src/ia/pacote.test.mjs` | F3 | 8 |
| `src/ia/pacote-exemplo.test.mjs` | F3 | 1 |
| `src/ia/instrucoes.test.mjs` | F3 + F4 | 2 + 5 |
| `src/ia/schema.test.mjs` | F4 | 4 |
| `src/ia/recarregar.test.mjs` | F4 | 5 |
| `src/ui/armazem.test.mjs` (já existe) | — | 16 |

Convenções (as do repositório): `node:test` + `node:assert/strict`, arquivo
`.test.mjs` ao lado do módulo, importando o `.mts` direto (o Node 24 tira os
tipos). Nada importa o registry real: o catálogo de F0 existe justamente para
isso. Rodar: `node --test frontend/src/**/*.test.mjs`. O baseline conhecido
(4 falhas em `paginar*`, 3 em `traducao-resumo`) não pode mudar.

### 9.2. Respostas de IA de referência (`src/ia/fixtures/`)

Textos que imitam o que cada IA costuma devolver, usados por `extrair`,
`normalizar` e `recarregar`:

| Arquivo | Imita | Espera |
| --- | --- | --- |
| `cercas-com-explicacao.txt` | "Claro! Aqui está o trecho revisado:" + cerca + "Observações: …" | 0 erros, reparo `X2` |
| `json-formatado.txt` | cada bloco em várias linhas | 0 erros, `X3` |
| `array-com-virgula.txt` | array com vírgula sobrando | 0 erros, `X4` + `X6` |
| `tipos-em-ingles.txt` | `paragraph`, `section`, `figure` | 0 erros, `N2` |
| `ids-faltando-e-repetidos.txt` | blocos novos sem id, um id repetido | 0 erros, `N4` + `N5` |
| `campos-inventados.txt` | `subtitulo`, `estilo`, `fonte` | 0 erros, `N8` |
| `texto-em-lista.txt` | `"texto": ["§1", "§2"]` | 0 erros, `N9` |
| `imagem-inventada.txt` | `imagens/grafico-novo.png` | aviso `N11` |
| `citacao-inventada.txt` | `\cite{smith2021}` sem referência | aviso `C1` |
| `cortada.txt` | termina no meio de um bloco | erro `X7` |
| `sem-json.txt` | a IA só respondeu em prosa | erro `X8` |

Cada fixture tem um `.esperado.json` ao lado (blocos, códigos de reparo,
aviso e erro), e um teste gerado percorre a pasta: adicionar um caso é
adicionar dois arquivos. Quando o banco de provas (F5) encontrar uma resposta
real que falha, ela vira fixture (sem o conteúdo do trabalho).

### 9.3. Navegador (Playwright, em `testes/`, local)

Seguindo o padrão de `testes/voz/testar.py`, com `/usr/bin/chromium-browser`
e uma instância isolada do `serve.py` (`ARTBOOK_DATA_DIR` temporário):

- [x] **Cópia na interface:** inserir um parágrafo, copiar o documento → o
   pacote copiado inclui o bloco e `SEU PEDIDO:` (`testes/ia/copiar-playwright.py`).
- [x] **Copiar capítulo 2:** inserir dois capítulos pela interface e copiar o
   atual → o clipboard contém apenas o capítulo 2 e `SEU PEDIDO:`; a cópia do
   exemplo Palmeiras também passa pelo teste de ida e volta unitário
   (`copiar-playwright.py`, Chromium; `pacote-exemplo.test.mjs`).
- [x] **Colar e aplicar:** colar `fixtures/cercas-com-explicacao.txt` adaptado
   ao bloco sintético → a janela mostra a alteração → aplicar atualiza a folha,
   Ctrl+Z reverte em um passo e cancelar preserva o texto (`copiar-playwright.py`).
- [x] **Apagamento total:** resposta vazia para um trecho de um bloco → a janela
   avisa que o bloco inteiro será removido; aplicar continua desabilitado até
   confirmação explícita; cancelar preserva o documento.
- [x] **Erros:** colar `cortada.txt` → aplicar desabilitado → "copiar erros para
   a IA" põe na área de transferência um texto sem o conteúdo do trabalho.
- [x] **Trecho mudou:** copiar, editar um parágrafo do trecho, colar a resposta →
   aviso de que o trecho mudou.
- [x] **Colaboração:** dentro de uma sala, os itens do menu IA estão
   desabilitados.
- [x] **Pasta local + IA de disco:** seletor trocado por pasta OPFS; `AGENTS.md`
   e `artbook.schema.json` são gravados; uma alteração externa recuperável
   abre a revisão sem trocar a tela; Aplicar repara o arquivo e o `.backup`
   preserva byte a byte o conteúdo externo (`copiar-playwright.py`, Chromium).

### 9.4. Banco de provas com IAs reais (F5, não é teste unitário)

Ver §10.F5. Roda à mão, com chaves de API, e não entra no `node --test`.

---

## 10. Fases e pendências

**Progresso das fases:** use as caixas da seção **Acompanhamento** como visão
geral; as caixas em cada fase registram os entregáveis menores. Marcar uma
fase como concluída exige que seus itens estejam implementados e verificados.

| Fase | Entrega | Depende de |
| --- | --- | --- |
| F0 | catálogo puro; registry e `projeto.mts` leem dele | — |
| F1 | `extrair`, `normalizar`, `citacoes` + fixtures | F0 |
| F2 | `comparar`, `aplicar`, `trechoMudou` | F1 |
| F3 | pacote, instruções, menu IA, janelas copiar/colar | F2 |
| F4 | instruções na pasta, schema, recarregar com reparo | F1, F3 (texto das instruções) |
| F5 | banco de provas com IAs reais | F3 |
| F6 | conector MCP (futuro) | F1–F3 |

**F5 — banco de provas.** Umas 20 tarefas típicas (organizar um rascunho em
capítulos; acrescentar 3 referências e citá-las; padronizar legendas no TG
ITA; transformar um texto em tabela; dividir uma seção longa), rodadas em
ChatGPT, Claude e Gemini, com o pacote real. Mede por IA: passa direto /
passa com reparo / falha, e quais reparos mais aparecem. Os números vão para
`docs/relatorios/` e decidem: chaves legíveis ou curtas no pacote (§7.1);
quais aliases faltam; onde as instruções confundem. O harness mora em
`testes/ia/` (local, como o resto de `testes/`).

**Progresso do F5**

- [x] Preparar 20 tarefas e critérios de aprovação com conteúdo totalmente
  sintético (`docs/relatorios/F5-ROTEIRO-DE-PROVAS.md`); nenhuma execução real
  contra ChatGPT, Claude ou Gemini foi feita nesta etapa.
- [/] Rodar tarefas com pacote real via CLI/API (três rodadas registradas,
  28 resultados em vários modelos). As interfaces web ChatGPT, Claude.ai e
  Gemini ainda não foram testadas.
- [x] Registrar por execução: serviço/modelo, versão das instruções, resultado
  direto/com reparo/falha, códigos de reparo e tamanho do pacote
  (`F5-PILOTO-2026-10-05.md`, `F5-RODADA-02-2026-10-05.md` e
  `F5-RODADA-03-2026-10-05.md`; 28 respostas sintéticas via CLI/API; as
  interfaces web ainda não foram testadas).
- [/] Cobrir organização de rascunho em capítulos em três ou mais modelos
  (DeepSeek, Claude, Gemini e GPT-OSS; rodada CLI/API 2; falta validar as
  interfaces web).
- [/] Cobrir inclusão de referências novas e citações: Claude e Gemini passaram
  via CLI/API (`F5-RODADA-03-2026-10-05.md`); falta ChatGPT e interfaces web.
- [/] Cobrir padronização das legendas do perfil TG ITA em três ou mais modelos
  (rodada CLI/API 2; falta validar as interfaces web).
- [/] Cobrir transformação de texto em tabela em três ou mais modelos
  (shape explícito passou em quatro modelos na CLI/API; falta validar as
  interfaces web; `F5-RODADA-02-2026-10-05.md`).
- [/] Cobrir divisão de uma seção longa: Claude e Gemini passaram via CLI/API
  (`F5-RODADA-03-2026-10-05.md`); falta ChatGPT e interfaces web.
- [/] Converter falhas reproduzíveis em fixtures anonimizadas.
- [/] Publicar relatórios em `docs/relatorios/` (piloto e rodadas 2–3);
  rever aliases, instruções, forma das chaves e aviso de tamanho depois da
  cobertura completa nas interfaces web.

**F6 — conector MCP.** Ferramentas `ler_estrutura`, `ler_trecho`,
`aplicar_trecho` e `validar`, todas passando por `normalizar`. A variante
mais forte entra na sala de colaboração como um participante, e a edição
aparece ao vivo na tela do aluno. Só depois de F5 mostrar que o caminho
copiar/colar funciona.

**Progresso do F6 — futuro**

- [ ] Definir o contrato e as permissões das ferramentas MCP.
- [ ] Implementar `ler_estrutura` e `ler_trecho` com seleção limitada ao projeto.
- [ ] Implementar `validar` usando o mesmo núcleo de F1.
- [ ] Implementar `aplicar_trecho` usando comparação e aplicação de F2.
- [ ] Cobrir entradas inválidas, ids fora do projeto e autorização.
- [ ] Só avaliar edição colaborativa ao vivo depois de validar F3–F5.

### Decisões em aberto

1. **Aceitar por bloco.** v1 aplica tudo ou nada (com desfazer). Aceitar
   bloco a bloco exige resolver ordem e dependências (uma citação nova que
   depende de uma referência recusada). Reavaliar com uso real.
2. **Colaboração.** Aplicar a resposta numa sala exige publicar a troca no
   Y.Doc pela `ponte.mts`, como uma operação de estrutura. v1 desabilita.
3. **Chaves do pacote.** Legíveis por hipótese; F5 confirma.
4. **Limites.** 4 MB e 3.000 objetos na extração; aviso inicial de pacote
   acima de 24 mil tokens estimados (caracteres ÷ 4), sem bloqueio por modelo.
   Calibrar o aviso com F5; manter também visível o tamanho em caracteres.
5. **Chave curta de `subsecao`, `subsubsecao` e `pretextuais-unip`.** Criar
   agora (muda o formato do arquivo: precisa de versão nova e migração) ou
   manter o nome inteiro em `T`. Proposta: manter; o catálogo aceita os dois.

### Nota de produto

O texto da interface fala em **organizar e formatar com a IA**, não em "a IA
escreve o seu TCC": as universidades restringem o uso de IA na escrita, e o
produto quer o aval das bibliotecas. Os casos de uso que a interface sugere
são os braçais: "transforme meu rascunho em capítulos", "padronize as
legendas", "organize estas referências".
