# Folha de atividade — desenho do bloco

## O que é

A **Folha de atividade** (`tipo: folha`) é uma página inteira especial do editor,
irmã da Prancha. Ela guarda só o cabeçalho da página:

- `titulo`, `subtitulo`;
- `modelo` (`caixas`, `colunas`, `leitura`, `investigacao` ou `mista` — ver **Modelos**);
- `papel` (`branco` | `pautado` | `quadriculado`);
- `densidade` (`normal` | `compacta`);
- `cabecalho` (booleano: imprime a linha Nome / Turma / Data).

Nada de conteúdo próprio no bloco: o conteúdo são os **blocos comuns**.

## Como a folha vira página inteira (o mecanismo da Prancha)

A folha reusa o mecanismo de página inteira da Prancha:

1. `fatias` devolve **uma única fatia** com o campo `prancha` (`html`, `escuro: false`,
   `sangrar: false`), e `html: ''` — exatamente como `blocos/registry/blocos/prancha.ts`.
2. Em `paginar/capitulos.ts`, o bloco `folha` consome os blocos seguintes e entrega
   a `fatias` um callback que renderiza o conteúdo já filtrado pelo `material.mts`.
3. `paginar/paginas.ts` já trata `f.prancha`: fecha o que estava na coluna, emite a
   folha sem colunas e guarda `origemId` para a lista lateral.
4. O app desenha a folha como `section.papel.papel-prancha`; o CSS
   `css/atividade-folha.css` restringe a aparência à página que contém
   `.folha-atividade` (margens da mancha, fundo branco, fólio no rodapé).

O paginador **não divide** a folha: o conteúdo é medido antes de montar o HTML.
Se a altura medida passar da mancha, o HTML recebe o aviso visível
**“Conteúdo maior que a página”** (`data-transbordou="sim"`), em vez de cortar
o conteúdo em silêncio.

## Como os blocos comuns entram nela

Os blocos comuns que vêm **depois** do bloco `folha`, até o próximo `folha` ou
`capitulo`, são o **conteúdo** dele. É a mesma ideia de `_grupo`/`_papel` do
`material.mts`: não existe tipo novo para o exercício; os blocos continuam sendo
parágrafos, espaços de resposta, figuras etc., com seus IDs e edição normais.

- Cada bloco de conteúdo pode opcionalmente ter `d._area` = `a` | `b` | `c` | `d`
  para escolher a área do modelo. Só existem as áreas que o modelo declara; no
  `caixas`, apenas `a`. `_area` ausente ou de área que o modelo não tem cai na
  **primeira área** do modelo (o bloco nunca some). Trocar o modelo de uma folha
  preserva o conteúdo e as marcações `_area`; as que não couberem no novo
  modelo entram na primeira área.
- A visibilidade segue `blocosVisiveis` do `material.mts` (versão aluno/professor,
  `_oculto`, `_grupo`): bloco omitido não entra na folha. Nada de regra paralela.
- Na paginação, os blocos de conteúdo são renderizados por `def.fatias(filho, ctx)`
  e colados dentro da `.folha-atividade-area` correspondente; eles não viram
  fatias soltas nem páginas próprias.
- No `.tex` (fase provisória), `toTeX` da folha emite só o título/subtítulo em
  fluxo normal; os blocos de conteúdo são exportados na sequência pelo próprio
  `exportar.ts`, sem duplicação.

## Modelos

`MODELOS_FOLHA` (módulo puro `src/blocks/folha-atividade.mts`) descreve as áreas
de cada modelo, na ordem em que o campo `modelo` as oferece. As áreas visíveis
são desenhadas por `css/atividade-folha.css`, sob `[data-modelo="…"]`; o
paginador e o agrupamento não mudam de um modelo para o outro.

| id | rótulo | áreas | arranjo |
|---|---|---|---|
| `caixas` | Caixas | `a` | uma área de largura total, conteúdo empilhado (modelo padrão/rede) |
| `colunas` | Duas colunas | `a`, `b` | duas colunas de mesma largura, vão de 27 mm; esquerda/direita fixas |
| `leitura` | Texto + atividades | `a`, `b` | `a` mais estreita (0,9fr), texto serifado maior com `aside` de nota de fonte ao fim; `b` mais larga (1,2fr) |
| `investigacao` | Quadro de investigação | `a`, `b`, `c`, `d` | matriz 2×2 (hipótese, procedimento, registro, conclusão), borda de topo grossa e neutra; o espaço de resposta ocupa o restante da área |
| `mista` | Página mista | `a`, `b`, `c` | topo em duas colunas (1,2fr texto com lacunas à esquerda; 0,8fr esquema/figura `b` à direita) e `c` de largura total abaixo |

As medidas dos arranjos vêm do HTML de referência (`docs/prototipos/worksheet-modelos.html`),
convertidas de px para pt (1 px = 0,75 pt), e as cores/linhas usam as variáveis
do tema do editor — sem cor solta. O HTML mantém uma
`section.folha-atividade-area[data-area="…"]` por área declarada pelo modelo,
mesmo quando vazia; o `aria-label` de cada área é o rótulo do modelo.

## Pendências conhecidas

- `d._area` já entra no schema de `ia/schema.mts` (a mesma injeção de
  `_papel`/`_grupo` para blocos não pré-textuais). O catálogo do CLI
  (`src/blocks/catalogo.mts`) ainda declara só `caixas` em `valores` do campo
  `modelo` — fora deste escopo; o registry do editor já oferece os cinco.
- A exportação `.tex` da folha é só um stub; o layout especial fica para a
  última fase.
