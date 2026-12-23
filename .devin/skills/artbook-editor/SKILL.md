---
name: artbook-editor
description: Editar o conteúdo de projetos deste editor Artbook, preservando o formato NDJSON e conferindo o resultado no navegador.
---
# Skill: editar projetos do Artbook pelo `projeto.ndjson`

## Objetivo

Use esta skill quando a pessoa pedir para escrever, revisar, reorganizar ou completar o conteúdo de um projeto deste editor. O documento é salvo em `projetos/<id>/projeto.ndjson`; o navegador monta as páginas a partir dele.

O trabalho esperado é editar o conteúdo do projeto, preservar o que a pessoa já escreveu e conferir a mudança no editor. O arquivo é NDJSON: a primeira linha é o cabeçalho e cada linha seguinte contém um bloco. Não invente tipos de bloco nem campos: este arquivo resume o formato, mas o catálogo em `src/blocks/registry/blocos/` é a referência definitiva.

## Fluxo de trabalho

1. Encontre o projeto em `projetos/` e leia `projeto.ndjson` antes de editar.
2. Preserve todos os blocos e campos existentes que não fazem parte do pedido. Mantenha a ordem de `blocks`, exceto quando a pessoa pedir para reorganizar.
3. Preserve o cabeçalho `f: "artbook/ndjson/1"`, `v`, `l`, `n`, `p` e `m`. Cada registro de bloco usa `i` (id), `T` (tipo), `d` (dados) e, quando aplicável, `C` (coluna). Os tipos comuns têm códigos curtos: `c` capítulo, `s` seção, `p` parágrafo, `e` equação, `P` prancha, `t` tabela, `f` figura, `k` código, `r` referência, `l` lista, `n` nota lateral, `q` citação e `I` pré-textuais ITA.
4. Mantenha uma linha JSON válida por registro, sem envolver as linhas num array. Confira que os IDs não se repetem, que os tipos existem e que imagens usam caminhos relativos dentro da pasta do projeto.
5. Salve `projeto.ndjson` por completo. Evite duas gravações concorrentes: o editor detecta revisões externas e pode apresentar um conflito se também houver alterações feitas no navegador.
6. Atualize a página do editor (F5) para abrir a versão salva e conferir o resultado visual. O navegador reabre o último projeto. A gravação no disco, por si só, não redesenha uma página que já está aberta.
7. Se o editor mostrar conflito, não escolha uma versão às cegas. Leia novamente o arquivo e compare com as alterações feitas no navegador antes de resolver.

Para observar cada iteração, faça uma alteração pequena, grave o NDJSON e recarregue o navegador. Se o projeto ainda não existe, crie-o pelo editor antes de editar o respectivo `projeto.ndjson`.

## Formato do projeto

```ndjson
{"f":"artbook/ndjson/1","v":4,"l":false,"n":false,"p":{"id":"artbook","versao":1},"m":{}}
{"i":"capitulo-01","T":"c","d":{"numero":"Aula 01","prefixo":"01","titulo":"Introdução"}}
```

`l` controla a preservação de espaços e quebras nos blocos de texto compatíveis. `n: true` pede que todas as referências entrem na bibliografia, mesmo sem citação. `p` contém o perfil do documento e `m` os metadados acadêmicos. A propriedade compacta opcional `C` aceita `"texto"` ou `"nota"` em tipos que podem trocar de coluna. IDs são identificadores estáveis: ao editar um bloco existente, conserve seu `i`.

## Especificações do perfil TG ITA

Quando `p.id` for `tg-ita`, siga as regras da seção 4.4 de
`mockup-tcc/Trabalhos_de_graduacao/4.Modelo_TG.pdf` e a apresentação atual do
editor:

Para a composição completa das páginas, consulte também as medidas e os
conflitos documentados em `mockup-tcc/skill.md`. Confira o HTML renderizado no
navegador, medindo a partir da borda da folha, antes de declarar que o resultado
segue o modelo. Inspecionar somente a marcação ou o CSS não demonstra
fidelidade visual.

- Figura: imagem primeiro; identificação e título abaixo, no formato
  `Figura 4.1 - Título da figura`. Use hífen simples ASCII (`-`) com um espaço
  de cada lado entre identificação e título.
- Tabela: identificação e título acima da grade, no formato
  `Tabela 4.1 - Título da tabela`, também com hífen simples ASCII.
- Equação: centralizada, com o número entre parênteses alinhado à margem
  direita, como `(4.1)`. No perfil ITA o editor numera todas as equações.
- Figuras, tabelas e equações usam numeração por capítulo no editor. O primeiro
  item de cada tipo no capítulo 4 recebe `4.1`; os contadores reiniciam no
  capítulo seguinte.
- Informe na legenda a citação da fonte de figuras e dos dados de tabelas que
  não sejam de produção própria, e confira se a obra está na lista de
  referências. Não acrescente autocitação para produção própria.
- Sumário: não use marcadores. Mostre o número da página à direita, ligado ao
  título por pontilhado; capítulos ficam em maiúsculas e negrito, e seções
  aparecem recuadas e em negrito. Use títulos sem número para as referências;
  todos os números de página devem vir da paginação real. Continue em outra
  folha quando as entradas não couberem.

Ao editar o texto de uma legenda, preserve a identificação e o hífen gerados
pelo editor; eles não devem ser digitados dentro do campo `legenda`.

## Apêndice e anexo com blocos dentro — `_posTextual`

O apêndice e o anexo **não** são um tipo de bloco: são um destino. Qualquer bloco
comum (parágrafo, tabela, figura…) recebe `d._posTextual` apontando para o bloco
pré-textual do template, e o paginador o move para a folha do apêndice:

```json
{"i":"bt4bela01","T":"t","d":{"legenda":"…","_posTextual":{
  "id":"bnjxa2kd4","campo":"conteudoApendice","grupo":"__apendice-unip",
  "letra":"A","tipoElemento":"apendice"}}}
```

- `id` — o `i` do bloco pré-textual que ancora (cada template tem o seu).
- `grupo` — o grupo daquele apêndice. O primeiro de cada tipo usa o grupo
  canônico do perfil; os extras usam o `i` do capítulo que os abre.
- `letra` — a identificação. **Letra** maiúscula na UNIP e na USP (`"A"`, `"B"`…,
  ABNT NBR 14724); **número** consecutivo na UNIFESP (`"1"`, `"2"`…, norma
  4.3.1/4.3.2).
- `tipoElemento` — `"apendice"` ou `"anexo"`, sempre casado com o `campo`
  (`conteudoApendice` / `conteudoAnexo`).
- `marcador: true` — só no capítulo que ABRE um apêndice/anexo EXTRA (UNIP e
  USP). Nunca copie esse campo para um bloco de conteúdo.

Quem tem o mecanismo, e com que grupo:

| perfil | bloco pré-textual (`id`) | grupo do 1.º apêndice | grupo do 1.º anexo | identificação |
| --- | --- | --- | --- | --- |
| `tcc-unip` | `pretextuais-unip` | `__apendice-unip` | `__anexo-unip` | letra |
| `tese-unifesp` | `U` | `__apendice-unifesp` | `__anexo-unifesp` | número |
| `usp-ifsc`, `usp-ifsc-en` | `pretextuais-usp-ifsc` | `__apendice-usp` | `__anexo-usp` | letra |

O TG/Tese ITA **não** usa `_posTextual`: lá o apêndice é texto corrido no campo
`apendices` do bloco pré-textual. O Artbook não tem apêndice nenhum.

**Regra para template novo:** se o modelo oficial da instituição traz apêndice ou
anexo, o template só está completo com o mecanismo inteiro — e não basta
escrever as regras da skill:

1. campos `temApendice`/`tituloApendice`/`conteudoApendice` e o par de anexo no
   bloco pré-textual (`frontend/src/blocks/catalogo.mts`);
2. entrada em `frontend/src/perfis/pos-textuais.mts` — a **fonte única** do
   esquema, lida pela skill, pelo `artbook.py` da pasta e pelo paginador;
3. `gerarPaginasPosTextuais<Perfil>` no módulo do perfil;
4. o ramo do perfil em `frontend/src/paginar/capitulos.ts`;
5. as regras de CSS das folhas.

Enquanto isso não existir, a seção de apêndices da skill do template **tem de
dizer que o template não os gera** — e nunca deixar o agente inventar
`_posTextual`. O teste `frontend/src/ia/instrucoes-apendices.test.mjs` cobra a
coerência entre o catálogo, a fonte única, as regras e a CLI.

Os exemplos de bloco abaixo mostram os campos depois de expandidos para facilitar a leitura. No arquivo, cada objeto vai em uma linha própria e usa `i`, `T`, `d` e, se houver, `C`.

Campos ausentes em projetos antigos podem ser preenchidos na migração. Para novos blocos, inclua os campos de `dados` indicados nos exemplos. Os padrões atuais podem ser conferidos em `src/blocks/registry/blocos/<tipo>.js`.

## Catálogo de blocos

Os exemplos abaixo mostram a forma de cada bloco e o efeito esperado na folha. Substitua os textos de demonstração pelo conteúdo pedido; cada bloco completo deve ter ID exclusivo.

### Capítulo — `capitulo`

Abre o capítulo em página inteira. `prefixo` define o prefixo das seções; deixe vazio para usar o número do capítulo.

```json
{"id":"cap-01","tipo":"capitulo","dados":{"numero":"Aula 01","prefixo":"01","titulo":"O que vamos aprender"}}
```

Resultado: cabeçalho de capítulo numerado e título grande numa página de abertura.

### Seção — `secao`

```json
{"id":"sec-01","tipo":"secao","dados":{"titulo":"A ideia principal"}}
```

Resultado: título de seção com numeração calculada pelo editor e pelo capítulo.

### Parágrafo — `paragrafo`

```json
{"id":"par-01","tipo":"paragrafo","dados":{"texto":"Escreva aqui o texto do parágrafo."}}
```

Resultado: prosa na coluna de leitura. A marcação inline disponível está descrita abaixo.

### Lista — `lista`

```json
{"id":"lista-01","tipo":"lista","dados":{"marcada":"sim","itens":"Primeiro item\nSegundo item\nTerceiro item"}}
```

Resultado: lista com marcadores. Use `"marcada":"nao"` para lista numerada. Separe os itens com `\n`.

### Nota lateral — `nota-lateral`

```json
{"id":"nota-01","tipo":"nota-lateral","dados":{"titulo":"Atenção","corpo":"Uma observação curta relacionada ao trecho.","blocoLateral":"par-01"}}
```

Resultado: caixa de nota na coluna estreita. `titulo` pode ficar vazio. Para colocá-la no fluxo da coluna principal, acrescente `"coluna":"texto"` ao bloco.

No Artbook, `dados.blocoLateral` é o ID existente do bloco do texto principal
ao lado do qual a nota aparece. A nota acompanha a repaginação desse bloco;
inserir depois dele no arquivo, sozinho, não alinha as colunas. Em NDJSON:

```ndjson
{"i":"par-01","T":"p","d":{"texto":"Resultado que será explicado pela nota."}}
{"i":"nota-01","T":"n","d":{"titulo":"Atenção","corpo":"Como interpretar o resultado.","blocoLateral":"par-01"}}
```

Na pasta do projeto, quando houver a CLI gerada, salve os dados da nota em
`nota-lateral.json` e execute:

```bash
python3 artbook.py inserir --tipo nota-lateral --depois par-01 --dados-arquivo nota-lateral.json --simular
python3 artbook.py inserir --tipo nota-lateral --depois par-01 --dados-arquivo nota-lateral.json
python3 artbook.py conferir
```

Para reposicionar, use `alterar --id nota-01 --set blocoLateral=ID_BLOCO`;
use `--set blocoLateral=` para voltar à posição automática. Notas próximas
se empilham e podem continuar na próxima folha quando não houver espaço.
Nos templates de uma coluna, a nota fica no fluxo principal. No editor,
também é possível usar o **+** na margem ou **Ao lado do bloco** no inspetor.

### Citação destacada — `citacao`

```json
{"id":"cit-01","tipo":"citacao","dados":{"texto":"Uma frase que merece destaque.","autor":"Nome da pessoa"}}
```

Resultado: citação em destaque com autoria. Por padrão fica na coluna estreita; acrescente `"coluna":"texto"` para colocá-la na coluna principal.

### Código — `codigo`

```json
{"id":"cod-01","tipo":"codigo","dados":{"linguagem":"Python","titulo":"Somar dois valores","credito":"Autoria Própria","quebra":"sim","codigo":"def soma(a, b):\n    return a + b"}}
```

Resultado: cartão de código com realce de sintaxe, título e crédito. Linguagens reconhecidas incluem `Julia`, `Python`, `C`, `sh`, `R` e `Matlab`; `""` remove o realce. `quebra` aceita `sim` ou `nao`.

### Equação — `equacao`

```json
{"id":"eq-01","tipo":"equacao","dados":{"latex":"\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}","numerada":"sim","etiqueta":"eq:soma"}}
```

Resultado: equação em linha própria, renderizada a partir de LaTeX. `numerada` aceita `sim` ou `nao`; uma `etiqueta` também permite referência cruzada. No perfil TG ITA, todas as equações recebem numeração por capítulo, mesmo quando `numerada` está como `nao`. Opcionalmente, o editor pode guardar configurações de figura Plotly no campo `figura`; gere e configure esse gráfico pelos controles do editor, porque o formato de `figura` depende do tipo de plot.

### Figura — `figura`

```json
{"id":"fig-01","tipo":"figura","dados":{"imagem":"imagens/diagrama.png","figuraLargura":"","legenda":"Etapas do processo.","credito":"Autoria Própria","etiqueta":"fig:processo"}}
```

Resultado: imagem com rótulo, legenda, crédito e etiqueta. No perfil TG ITA, a legenda fica abaixo da imagem e aparece como `Figura 4.1 - Etapas do processo.`; o editor gera o número e o hífen simples. O arquivo deve existir dentro da pasta do projeto; use caminho relativo como `imagens/diagrama.png`, nunca caminho absoluto ou `..`. `figuraLargura` vazio preserva o tamanho original, limitado à coluna; `50` (ou `0.5`) limita a imagem à metade da coluna. `coluna` pode ser `texto` ou `nota`.

### Tabela — `tabela`

```json
{"id":"tab-01","tipo":"tabela","dados":{"legenda":"Tempos medidos.","credito":"Autoria Própria","etiqueta":"tab:tempos","listrada":true,"tabela":{"linhas":[["Etapa","Tempo"],["Cálculo A","10 min"],["Cálculo B","8 min"]]}}}
```

Resultado: tabela com a primeira linha como cabeçalho, numeração, legenda e linhas de dados listradas. No perfil TG ITA, a legenda fica acima da grade e aparece como `Tabela 4.1 - Tempos medidos.`; o editor gera o número e o hífen simples. Todas as linhas precisam ter o mesmo número de células. `listrada` é booleano.

### Prancha — `prancha`

```json
{"id":"prancha-01","tipo":"prancha","dados":{"modelo":"livre","recorte":false,"sangrar":false,"vao":"","tema":"escuro","mostrarTitulo":true,"numero":"1","titulo":"Resultados","linhas":[{"id":"linha-01","figura":{"imagem":"imagens/grafico.png","figuraLargura":"1","legendaFigura":"Resultado observado.","credito":"Autoria Própria","etiqueta":"fig:resultado"},"codigo":{"linguagem":"Python","codigo":"print('resultado')","creditoPrograma":"Autoria Própria"}}]}}
```

Resultado: página de prancha em página inteira, aqui com uma linha que contém figura e código. Use IDs próprios para cada linha. Imagens continuam sujeitas à regra de caminho relativo. O campo `modelo` usa um ID definido em `src/blocks/prancha.mjs`; consulte `MODELO`/`modeloPorId` antes de escolher modelos além de `livre`. `tema` aceita `escuro` ou `claro`. As linhas podem conter `figura`, `codigo`, ou ambos.

### Referência — `referencia`

```json
{"id":"ref-01","tipo":"referencia","dados":{"bibtex":"@book{silva2024,\n  author = {SILVA, Ana},\n  title = {Título do livro},\n  year = {2024},\n  address = {São Paulo},\n  publisher = {Editora Exemplo}\n}","chave":"silva2024","autor":"SILVA, Ana","titulo":"Título do livro","ano":"2024","detalhes":"São Paulo: Editora Exemplo."}}
```

Resultado: entrada disponível na lista de referências e na exportação `.bib`; ela aparece na bibliografia final quando citada. Use a mesma chave BibTeX nas marcações de citação. Referências ficam fora da lista visual do texto, embora cada registro seja uma linha do NDJSON.

## Marcação dentro do texto

Em campos compatíveis com texto inline (parágrafo, nota, citação, legenda, entre outros), use:

| Marcação | Resultado |
|---|---|
| `**negrito**` | negrito |
| `*itálico*` | itálico |
| `__sublinhado__` | sublinhado |
| `~~riscado~~` | texto riscado |
| `==termo==` | termo destacado (`keyterm`) |
| `` `código` `` | código inline |
| `~nota~` | nota de rodapé |
| `$x=3$` | equação dentro da linha |
| `$$x=3$$` | equação em linha própria |
| `\cite{silva2024}` | citação autor-data entre parênteses |
| `\citeonline{silva2024}` | citação integrada ao texto |
| `\ref{fig:processo}` | referência a etiqueta de figura/tabela/equação |

Confirme a sintaxe completa em `README.md`, seção **Marcação inline**. Não converta marcações em HTML.

## Regras de edição segura

- Preserve o conteúdo existente e altere somente o que foi pedido.
- Não renumere IDs nem gere IDs repetidos. Use IDs legíveis e estáveis para novos blocos.
- Não armazene números de página ou contadores de figura: o editor os calcula durante a renderização.
- Não apague campos desconhecidos de blocos existentes; podem guardar estado de recursos novos, como figuras Plotly e PNGs exportados.
- Não invente arquivo de imagem. Confirme que o arquivo existe antes de referenciá-lo e mantenha-o na pasta do projeto.
- Ao adicionar citações, confira que a chave existe numa referência BibTeX do projeto.
- Ao mover blocos, mantenha a ordem solicitada e considere que referências são exibidas no fim, não na posição do array.
- Depois de gravar, confira o projeto no navegador e reporte de forma breve o que foi alterado e qualquer recurso que não pôde ser conferido.

## Recursos novos (CLI e material)

- **Template do projeto** (primeira linha, `p.id`; `conferir` mostra em
  `perfil`): além do Artbook e dos acadêmicos, existem dois templates simples —
  `pagina-limpa` (A4, uma coluna) e `pagina-duas-colunas` (A4, duas colunas
  **iguais**). Nos dois, nada é obrigatório: **não crie bloco `pretextuais-*`**,
  capa, sumário ou listas. No de duas colunas, o campo `coluna` do bloco decide o
  lado — `"texto"` é a **esquerda**, `"nota"` a **direita**; sem o campo, vai
  para a esquerda, e o conteúdo de uma coluna não continua na outra. Nos perfis
  de uma coluna o campo `coluna` é ignorado. A CLI não troca o template (isso é
  no editor: Documento → Template).
- **Exercício = grupo**: blocos com o mesmo `d._grupo` (ex.: `exercicio-a`). O
  `d._papel` marca `enunciado`, `dica`, `resolucao` ou `orientacao`; a versão do
  aluno omite dica/resolução/orientação conforme `m.material.ocultosNoAluno`.
  Nunca deduza o papel pelo texto, e não apague `_grupo`, `_papel`, `_oculto`
  nem `m.material` — são estado do autor.
- **Resposta impressa**: bloco `espaco-resposta` (`T: "R"`) com `rotulo`,
  `linhas` (1–30) e `estilo` (`linhas`, `quadriculado`, `caixa`). Não há campo de
  resposta no site.
- **Linha do tempo** (bloco editável `"T":"L"`, não é figura TikZ): insira com
  `artbook.py inserir --tipo linha-do-tempo --depois ID --dados-arquivo linha.json`.
  Em `d.eventos` vai **uma linha por evento**: `Rótulo | data | marco` (o
  `marco` é opcional e vira círculo cheio; 2 a 12 eventos). `escala` é `sequencia` ou
  `proporcional` (pela data: `2024`, `2025-1`, `2025-02-15`, `mar/2025`,
  `2025-S2`, `08:30`); `orientacao` é `horizontal`/`vertical`/`datas-a-esquerda`; `mostrarDatas`
  liga/desliga as datas. O Python **não desenha** — o site gera o SVG e o TikZ;
  nunca grave imagem ou TikZ nesse bloco.
- **Diagramas por JSON**: `artbook.py diagrama --dados d.json --largura-mm 80`
  (`cronograma`, `linha-do-tempo`, `vetores`, `matriz`, `distribuicao-trabalho`,
  `fluxograma`, `passos`). `--inserir-depois`/`--atualizar` criam/regeneram a
  Figura; `--png` anexa o PNG local (exige TeX Live). O JSON de origem fica em
  `% artbook-diagrama: {...}` no começo do TikZ.
- **Grupos e unidades**: `agrupar`, `desagrupar`, `mover-grupo`, `duplicar`,
  `mover-secao`, `mover-capitulo`. **Texto em arquivo**: `exportar-texto` /
  `importar-texto`. **Estruturais**: `dividir`, `juntar`, `converter-lista`,
  `vincular-nota`, `desvincular-nota`.
- Guia completo, com exemplos e JSON de cada tipo: `GUIA-RECURSOS.md` na pasta
  do projeto (regravado por "Atualizar arquivos do agente") e, no repositório,
  `docs/guias/GUIA-RECURSOS-EXERCICIOS-DIAGRAMAS.md` — o mesmo texto.

## Fontes de verdade no código

- Tipos e padrões de dados: `src/blocks/registry.js` e `src/blocks/registry/blocos/*.js`.
- Validação, migração e serialização: `src/projeto.mjs`.
- Formatos de tabela e prancha: `src/blocks/tabela.mjs` e `src/blocks/prancha.mjs`.
- Persistência e detecção de conflito: `src/ui/persistencia.mjs` e `servidor/serve.py`.
- Guia de uso e marcação inline: `README.md`.
