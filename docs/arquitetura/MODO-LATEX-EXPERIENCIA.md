# Modo LaTeX: experiência de projeto, código e folha

**Estudo de UX/produto para o editor — proposta, não implementação.**  
Data: 2026-12-19 · Escopo: exclusivamente o modo LaTeX · **Nenhum código de produção foi alterado nesta entrega.**

> **Premissa corrigida pelo usuário (via lead, 2026-12-19):** todo projeto é **um único NDJSON de blocos**. Importar um ZIP é **decompor tudo em blocos**; o modo LaTeX, a árvore de arquivos, as abas, o editor de código e a folha são **projeções/ilusões do mesmo NDJSON**. Não existe um segundo tipo de projeto, nem um armazenamento paralelo de arquivos como verdade, nem um manifesto de arquivos fora dos blocos. A única coisa binária que vive fora do NDJSON são **assets referenciados por blocos**.
>
> **O que permanece da decisão anterior:** cada arquivo `.tex` original continua abrindo como um arquivo editável separado, como no Overleaf; a árvore deve refletir o ZIP; o visualizador de imagem/PDF é obrigatório; a folha editável e suas conveniências continuam; e exportar reconstrói os arquivos a partir dos blocos.

## 0. Sumário executivo

O modo LaTeX de hoje já nasce de blocos, mas **joga fora a estrutura do ZIP**. A árvore é derivada de `bloco.arquivo` e de duas listas no cabeçalho; aceita só `.tex`/`.bib`. A importação achata `\input`/`\include` em blocos no arquivo principal, descarta a maioria dos arquivos não referenciados e transforma PDF/SVG em PNG, perdendo o original e o caminho. O editor de código exibe o `.tex` gerado, com marcadores internos, e o modo mantém um único arquivo ativo. Não existe visualizador de imagem/PDF — só o link “Ver original” no inspetor. O anexo do usuário mostra o sintoma: `main.tex` sozinho na árvore e problemas em `main.tex · linha 3010`, linha do `.tex` expandido, não do arquivo original.

**A correção de rumo:** em vez de criar um “projeto de arquivos” paralelo, **estender o próprio modelo de blocos** para que ele consiga representar o ZIP inteiro: arquivos, pastas, trechos crus de fonte, blocos semânticos e assets binários referenciados. O que o usuário vê como árvore, editor ou folha é sempre uma **projeção determinística** desse NDJSON. Importar = decompor em blocos; editar no código = re-segmentar e atualizar blocos; editar na folha = alterar blocos; exportar = recompor os arquivos a partir dos blocos.

O que o usuário deve sentir ao abrir o ZIP:

- vê **a mesma árvore do ZIP** (pastas, `.tex`, `.bib`, imagens, PDFs, `.sty`, `.cls`, arquivos auxiliares), inclusive os que não entram no documento principal;
- clica em `Chapters/chapter04.tex` e **edita o texto original** daquele arquivo, em aba própria, sem marcadores internos nem “mágica” visível;
- clica em `Images/rosto.jpg` ou num PDF e **vê a imagem/página** com zoom, ajuste e download; **um clique é a ação principal**;
- edita um parágrafo na folha e vê a mudança refletida no `.tex` projetado (e vice-versa) — porque os dois lados são projeções dos mesmos blocos;
- baixa um **`.zip` com a mesma estrutura**, reconstruído dos blocos, e não um `capitulo.tex` achatado.

### 0.1 Decisões que sustentam o desenho

1. **Uma verdade, projeções.** O NDJSON (`projeto.ndjson`: cabeçalho + linhas de bloco + `extrasCabecalho`) é a única verdade. Árvore/arquivos, código e folha são projeções; a exportação também. Nada de texto de arquivo fora dos blocos; nada de um segundo modelo de projeto.
2. **Blocos para tudo.** O ZIP é decomposto em: blocos de **arquivo** (um nó por arquivo, com caminho original), blocos de **pasta** (para diretórios, inclusive vazios), blocos de **fragmento** (texto cru de fonte que não vira bloco semântico) e blocos **semânticos** existentes (parágrafo, título, figura, tabela, referência…). Assets binários ficam no serviço de assets e são referenciados por blocos.
3. **Fidelidade dentro do NDJSON.** Cada arquivo textual é representado pela concatenação determinística dos seus blocos, ordenados por `arquivo` + `ordem`. Um trecho só vira bloco semântico se o serializador escolhido reproduzir **exatamente** o texto original; caso contrário vira fragmento. Nenhum comando desconhecido se perde, e não há duas cópias da mesma fonte.
4. **Editar é editar blocos.** Editar o código de um arquivo re-segmenta aquele arquivo e substitui apenas os blocos daquele caminho. Editar a folha altera blocos semânticos; o código e o ZIP exportado são reserializados a partir deles. O usuário pode ver uma “ilusão”, mas o estado só muda em um lugar.
5. **Importação tem modos, não tipos.** “Manter páginas compiladas” continua existindo como escolha de importação: gera **blocos posicionais** no mesmo NDJSON em vez de blocos semânticos (ou em vez da segmentação semântica corrente). Não cria outro tipo de projeto nem outro armazenamento. A paginação é uma projeção do bloco, não um segundo documento.
6. **Exportar é recompor.** “Baixar projeto (.zip)” agrupa os blocos por arquivo, ordena, serializa, reanexa os assets referenciados e recria pastas. O “Pacote Artbook” continua sendo uma exportação especializada derivada dos mesmos blocos — não um tipo de projeto.
7. **UX de Overleaf como referência.** Árvore fiel à esquerda (aba Arquivos na barra de ícones existente), abas no editor, folha à direita, gaveta de Problemas, outline do arquivo, botão de layout, visualizador em aba/modal. Nada de prefixos de tipo de projeto na interface.

### 0.2 O que exige mudança de modelo e o que é só interface

| Frente | Só UI? | Exige modelo/NDJSON/asset? |
|---|---|---|
| Nomes, pastas, ícones, filtro, contagem, estados vazios, foco, teclado, responsividade | Sim | Não |
| Abas de arquivo, gaveta de problemas, barra de status, layout, visualizador (UI) | Sim | Não |
| Árvore fiel com arquivos/pastas do ZIP | Não | Sim: blocos de arquivo/pasta com caminho original |
| Ver imagem/PDF de qualquer arquivo do ZIP | Não | Sim: asset binário referenciado por bloco de arquivo |
| Abrir `.tex`/`.bib`/`.sty` no editor | Não | Sim: fragmentos/blocos semânticos e projeção por `arquivo`+`ordem` |
| Editar código e refletir na folha; editar folha e refletir no código | Não | Sim: segmentador, serializadores determinísticos e reconciliação de blocos |
| Preservar comandos desconhecidos | Não | Sim: bloco de fragmento (fonte crua) e regra de promoção sem perda |
| Modo “páginas compiladas” | Não | Sim: blocos posicionais no mesmo NDJSON, com origem no fonte |
| Novo arquivo/pasta, renomear/mover/excluir, upload | Não | Sim: operações sobre blocos de arquivo/pasta e referências |
| Exportar `.zip` fiel | Não | Sim: recomposição a partir dos blocos + assets |
| Assets para PDFs/imagens/outros binários | Não | Sim: armazenamento genérico de blobs referenciados |
| Colaboração/histórico com arquivos, imagens e fragmentos | Não | Sim: estender Y.Doc/pacote/histórico e transporte de assets |

## 1. Estado atual auditado

### 1.1 O que já está certo (e deve ser aproveitado)

O projeto já é um NDJSON de blocos, já tem importador próprio no navegador, parser LaTeX, serializadores por tipo de bloco, folha paginada, modo LaTeX em CodeMirror e um bom fluxo de prévia/relatório. A proposta **não abandona** esse núcleo: ela o completa com blocos de arquivo/fragmento para que a estrutura do ZIP caiba no mesmo lugar. O que existe de convertido (títulos, parágrafos, figuras, tabelas, referências, matemática) continua sendo bloco semântico e ganha projeção de arquivo.

### 1.2 Onde a estrutura do ZIP se perde hoje

| Peça | Onde mora | O que faz hoje |
|---|---|---|
| Painel LaTeX | [`frontend/src/ui/modo-latex-painel.ts`](../../frontend/src/ui/modo-latex-painel.ts) | Monta árvore, problemas, contorno, editor e sincronização; um arquivo ativo; `Nova pasta`/`novo arquivo` via `prompt` |
| Modelo de caminhos | [`frontend/src/latex/arquivos.mts`](../../frontend/src/latex/arquivos.mts) | `ARQUIVO_PRINCIPAL='main.tex'`, `ARQUIVO_BIB='referencias.bib'`, `arquivoDoBloco` (só `.tex`/`.bib`), `nosDoProjeto`, `texDoArquivo` |
| Sincronização | [`frontend/src/ui/modo-latex.mts`](../../frontend/src/ui/modo-latex.mts) | `partirFonte`/`aplicarFonte` via marcadores `% meutemplate:bloco`; pré-âmbulo descartado da folha |
| Editor de código | [`frontend/src/ui/latex-cm.ts`](../../frontend/src/ui/latex-cm.ts) | CodeMirror 6; busca, ir para linha, comentar, dobras, marcadores ocultos |
| Índice | [`frontend/src/ui/latex-indice.mts`](../../frontend/src/ui/latex-indice.mts) | Problemas/contorno sobre os textos-fonte em memória (o `.tex` gerado) |
| Importação ZIP | [`frontend/src/latex/zip.mts`](../../frontend/src/latex/zip.mts), [`projeto.mts`](../../frontend/src/latex/projeto.mts), [`includes.mts`](../../frontend/src/latex/includes.mts), [`blocos.mts`](../../frontend/src/latex/blocos.mts) | Lê/valida o ZIP, escolhe principal, expande includes, converte para blocos; guarda imagens referenciadas em `assets` |
| Imagens | [`frontend/src/ui/importar-latex-imagens.mts`](../../frontend/src/ui/importar-latex-imagens.mts) | PNG/JPEG seguem; SVG/PDF/TikZ viram PNG a 300 dpi; `imagens/<hash>` |
| Visualizador | [`frontend/src/ui/inspetor-imagem.ts`](../../frontend/src/ui/inspetor-imagem.ts) | Só o cartão do inspetor com “Ver original”; sem zoom/pan/PDF |
| Layout | [`frontend/css/bancada.css`](../../frontend/css/bancada.css) | Quatro colunas; árvore de 172 px dentro do painel LaTeX; mobile em faixa de 42% |

- **A árvore não vem do ZIP.** `nosDoProjeto` deriva de `bloco.arquivo`; os blocos importados não recebem `arquivo` (só um mapa `origensBlocos[id] = {arquivo, linha}` em `metadadosAcademicos.importacaoLatex`). Todos caem em `main.tex`. A árvore não consegue mostrar outro arquivo, pasta de imagens ou capítulo não incluído.
- **Só `.tex` e `.bib`.** Imagens, PDFs, `.sty`, `.cls`, `.bst`, `.md`, `.py`, `.sh`, `.tikz` não têm bloco de arquivo e não têm como aparecer.
- **Pastas não são estruturais.** `latexPastas` só lista pastas vazias declaradas; as do ZIP não sobrevivem.
- **Sem busca/filtro, ícones, contagem, indicador de principal, renomear/mover/excluir/baixar projeto, upload ou menus.** A árvore é uma sequência de `<button>`/`<details>` sem `role=tree`, sem foco visível e sem hover próprio.
- **Um único arquivo ativo**, sem abas; o `.bib` da árvore é `referencias.bib` gerado, fundindo todos os `.bib` do ZIP.
- **Problemas apontam para o gerado.** No anexo, `main.tex · linha 3010`; o `main.tex` do Tufte usado nesta auditoria tem 1.244 linhas — número compatível com o `.tex` expandido, não com o fonte.

### 1.3 O que os ZIPs reais mostraram

Análise feita com o importador atual (`analisarProjetoLatex`, Node v24.12.0, 2026-12-19):

| ZIP | Arquivos / pastas | `.tex` | Usados / ignorados | O que se perde |
|---|---:|---:|---|---|
| `A_Tufte_Style_Book_with_VDQI_Title_and_Contents_Page.zip` | 13 / 0 | 1 | 13 / 0 | 11 PDFs viram PNG; caminho original e PDF somem |
| `Modelo_Unip_v2.zip` | 39 / 4 | 24 | 14 / 25 (com `UNIP.tex`) | 12 `.tex` (inclusive `Chapters/chapter04–07`), a pasta `Images` inteira (5 JPG + 7 PDF) e 1 `.bst`; 0 assets gerados |
| `UCD_PhD_Thesis_Template.zip` | 78 / 10 | 30 | 36 do ZIP + 1 `.tikz` gerado / 42 | 3 `.tex` de capa alternativos, 16 PDFs, 11 PNGs, 4 MDs etc.; os 2 `.bib` fundidos |

Detalhando o UNIP: 24 `.tex`, 5 `.jpg`, 7 `.pdf`, 1 `.bib`, 1 `.sty`, 1 `.bst`; com `UNIP.tex` são 14 usados (12 `.tex`, 1 `.sty`, 1 `.bib`) e 25 ignorados. O UCD tem 30 `.tex`, 2 `.bib`, 17 `.pdf`, 12 `.png`, 4 `.jpg`, 1 `.sty`, 1 `.ldf`, 4 `.md`, 3 sem extensão, 1 `.py` e 3 `.sh`. A árvore resultante de ambos é mínima: `main.tex` e, no máximo, `referencias.bib`.

Também pesam: a exportação atual gera **um** `capitulo.tex` via `/api/exportar` ([`backend/serve.py`](../../backend/serve.py), `_exportar_pacote`); o modo “manter páginas compiladas” hoje reconstrói a folha por linhas do PDF e não contribui para a estrutura de arquivos; e o editor de código depende de marcadores `% meutemplate:bloco`.

### 1.4 Layout, responsividade e acessibilidade atuais

- Grade: `52px | painel esquerdo (280px) | LaTeX (mín. 280px, 36%) | folha`; dentro do painel LaTeX, árvore fixa de 172 px e editor no restante. A folha fica espremida e há **duas estruturas** concorrendo (Estrutura/Blocos à esquerda e Contorno no painel LaTeX).
- A 390 × 844, a árvore ficou com 99,9 px e o editor com 138,0 px de altura numa faixa de 42%; problemas e contorno rolam dentro de ~350 px. Não é modo utilizável no celular.
- A árvore não tem `role=tree`/`treeitem`, foco visível, hover ou teclado de árvore; os problemas não têm severidade. O editor tem `aria-label`; não há visualizador para imagem/PDF.

## 2. Modelo mental: uma verdade, três projeções e uma exportação

### 2.1 O diagrama

```text
projeto.ndjson (cabeçalho + blocos + extrasCabecalho)
   + assets binários (referenciados por blocos; nunca texto-fonte)
        │
        ├─ projeção ARQUIVOS ── blocos de arquivo/pasta → árvore, abas, busca
        ├─ projeção CÓDIGO  ── blocos com `arquivo` + `ordem` → texto do arquivo
        ├─ projeção FOLHA   ── blocos semânticos + expansão de includes → páginas
        └─ projeção EXPORT  ── arquivos + pastas + assets → ZIP reconstruído
```

Toda projeção é uma função determinística dos blocos. Não há um `main.tex` “de verdade” num disco; o `main.tex` exibido/editado é a concatenação dos blocos dele. Não há uma folha “de verdade” separada; a folha é a leitura dos blocos semânticos. Editar uma projeção é, sempre, editar os blocos:

| Ação do usuário | O que muda no NDJSON | Outras projeções afetadas |
|---|---|---|
| Editar `.tex` no CodeMirror | O arquivo é re-segmentado; os blocos com aquele `arquivo` são substituídos | Folha (blocos semânticos), exportação, árvore se caminho mudar |
| Editar um campo na folha | O bloco semântico correspondente muda | Código/arquivo projetado e exportação, que reserializam o bloco |
| Inserir/mover/apagar blocos na folha | Blocos semânticos e suas ordens mudam | Código/arquivo e exportação |
| Criar/renomear/mover/excluir arquivo | Blocos de arquivo/pasta e o campo `arquivo` dos blocos de conteúdo | Árvore, abas, código, folha (se incluído) e exportação |
| Importar ZIP | Novos blocos (semânticos, posicionais ou fragmentos) + assets | Todas |
| Exportar | Nada muda | Gera ZIP a partir da projeção atual |

### 2.2 Os tipos de bloco que o modelo precisa ter

Além dos tipos semânticos que já existem (parágrafo, título, figura, tabela, referência, equação…), o NDJSON passa a carregar três papéis internos:

| Papel | Bloco | Campos essenciais | Entra na folha? | Entra no código? |
|---|---|---|---|---|
| Nó de arquivo | `arquivo` | `caminho`, `classe`, `mime`, `editavel`, `asset?`, `encoding?` | Não | Não (só identifica o arquivo) |
| Nó de pasta | `pasta` | `caminho` | Não | Não |
| Fonte crua | `fragmento` | `texto` (exato), `visivel`, `linguagem?` | Só se `visivel` (como LaTeX literal, somente leitura) | Sim, sempre |
| Documento | blocos semânticos existentes | `dados` do tipo; `arquivo`, `ordem`, `dialetoFonte?` | Sim | Sim (via serializador de fonte) |

- Os blocos de conteúdo ganham **`arquivo`** (caminho do arquivo a que pertencem) e **`ordem`** (inteiro; ordena a concatenação dentro do arquivo). O bloco `arquivo` é o nó que existe mesmo quando não há conteúdo (arquivo vazio) ou quando é binário (só asset).
- Um **bloco `arquivo` por arquivo do ZIP**: caminho exato (Unicode, espaços, maiúsculas), MIME/classe, se é editável, e — se binário — o id do asset. O nome do arquivo e a pasta vivem aqui, não num manifesto externo. Para arquivos texto, o conteúdo vive nos blocos com o mesmo `arquivo`.
- Um **bloco `pasta`** para todo diretório que não seja apenas derivável dos caminhos (em especial pastas vazias). Pastas comuns também podem ser derivadas dos caminhos; a projeção da árvore deduplica as duas fontes. Pastas são projeção de blocos, não uma lista paralela.
- Um **bloco `fragmento`** guarda texto-fonte cru (preâmbulo, `\usepackage`, includes, ambientes/macros desconhecidos, comentários, `.sty`, `.cls`, `.txt` etc.). `texto` é o conteúdo literal; a projeção do arquivo o insere como está. Se `visivel: true`, a folha o mostra num bloco de “LaTeX preservado” (monoespaçado, somente leitura); se `false`, ele só aparece no código/exportação. O importador decide a visibilidade, mas ela é apenas uma escolha de projeção, não um segundo dado.
- **Assets binários** (imagens, PDFs, fontes, outros binários) ficam num armazenamento de blobs e são referenciados por blocos `arquivo` (e, quando usados, por blocos de figura). O NDJSON guarda só o id/metadados necessários. Nenhum texto de fonte mora em asset.

Exemplo ilustrativo (os nomes curtos de `T` são proposta; o importante é o papel):

```jsonc
// cabeçalho
{ "f": "meutemplate/ndjson/2", "v": 5, "l": false, "n": false, "p": {…}, "m": {…},
  "latexProjeto": { "principal": "UNIP.tex", "modoImportacao": "semantico" } }

// arquivo e pastas
{ "i": "arq-unip", "T": "@arquivo", "d": { "caminho": "UNIP.tex", "classe": "tex",
  "mime": "text/x-tex", "editavel": true } }
{ "i": "pasta-images", "T": "@pasta", "d": { "caminho": "Images" } }

// conteúdo de UNIP.tex: fragmento de preâmbulo + blocos semânticos + fragmento de fechamento
{ "i": "frag-unip-0", "T": "@fragmento", "arquivo": "UNIP.tex", "ordem": 0,
  "d": { "texto": "\\documentclass{...}\n\\begin{document}\n", "visivel": false } }
{ "i": "b1", "T": "C", "arquivo": "UNIP.tex", "ordem": 1,
  "d": { "numero": "1", "titulo": "Introdução" } }
{ "i": "b2", "T": "p", "arquivo": "UNIP.tex", "ordem": 2,
  "d": { "texto": "Texto do capítulo." } }
{ "i": "frag-unip-fim", "T": "@fragmento", "arquivo": "UNIP.tex", "ordem": 999,
  "d": { "texto": "\\end{document}\n", "visivel": false } }

// binário: o asset é referenciado pelo bloco de arquivo
{ "i": "arq-rosto", "T": "@arquivo", "d": { "caminho": "Images/rosto.jpg",
  "classe": "imagem", "mime": "image/jpeg", "editavel": false,
  "asset": "imagens/9f03….jpg" } }
```

### 2.3 O contrato de fidelidade

Para cada arquivo textual **F**, a projeção de código é:

```text
P(F) = concatenar, por ordem crescente de `ordem`,
       (serializarFonte(bloco) para todo bloco de documento/fragmento com `arquivo` = F)
```

Regras que tornam P(F) determinística e fiel:

1. **Segmentar é particionar, não reescrever.** A importação e toda re-segmentação produzem uma lista de blocos cuja concatenação é **byte a byte** o texto original. Um trecho só é promovido a bloco semântico se `serializarFonte(bloco)` for exatamente o trecho original; se não for, o trecho vira `fragmento` (ou é dividido em trechos onde ambos os lados batem).
2. **Fragmento é texto literal.** `serializarFonte(fragmento)` devolve `dados.texto` sem normalizar espaços, quebras, comentários ou comandos. Comandos desconhecidos, preâmbulos exóticos e caracteres fora do recorte semântico nunca são descartados.
3. **Bloco semântico tem um serializador de fonte.** Para blocos importados, o serializador é escolhido por dialeto (adaptador que reproduz a forma original: `\section`, `\chapterhead`, `\chapter`, etc.) e validado contra o trecho original. Novos blocos usam o dialeto padrão do projeto. O serializador do pacote Artbook pode ser outro; ambos são projeções do mesmo bloco.
4. **Nada de marcadores.** O texto do arquivo não contém `% meutemplate:bloco`: as fronteiras dos blocos vivem no NDJSON (`arquivo` + `ordem`). O CodeMirror não esconde marcações e a exportação não precisa removê-las.
5. **Editar no código re-segmenta só aquele arquivo.** Após salvar, o segmentador troca os blocos com aquele `arquivo`; ids de blocos inalterados são reconciliados por conteúdo/posição. A folha e a árvore são reprojetadas. Nenhum bloco de outro arquivo é tocado.
6. **Editar na folha altera blocos semânticos.** O serializador de fonte do bloco refaz a projeção do arquivo. Fragmentos permanecem intactos. Se a folha inserir/mover/apagar um bloco semântico, a ordem dos blocos do arquivo define a nova concatenação; um trecho não representável continua sendo fragmento e não é apagado.
7. **A prova é o round-trip.** Importar e exportar sem edição devolve todos os arquivos originais byte a byte. Depois de editar, só os blocos/tocados mudam; o restante do arquivo permanece idêntico. Testes comparam por hash/bytes e por projeção.

O preço dessa regra é explícito: **um trecho que o serializador não reproduz não vira bloco semântico**. Ele continua visível/editável no código e, quando marcado `visivel`, aparece na folha como LaTeX preservado (somente leitura). O ganho é que nunca há uma segunda cópia da fonte tentando “adivinhar” a verdade.

### 2.4 Modos de importação, sempre no mesmo NDJSON

| Modo | O que gera | Natureza dos blocos |
|---|---|---|
| **Semântico** (padrão para quem quer editar/ver a folha) | Segmentação por construções: capítulos, seções, parágrafos, listas, figuras, tabelas, equações, referências… | Blocos semânticos onde a serialização bate; fragmentos no resto. |
| **Manter páginas compiladas** | Blocos com granularidade/posição derivadas do PDF compilado (páginas, linhas/caixas, figuras) | Blocos posicionais no mesmo NDJSON. O PDF serve para **posicionar/agrupar**, não para substituir o texto-fonte. |

- Os dois modos produzem **a mesma espécie de projeto**: cabeçalho + blocos; não existe “tipo de projeto” nem armazenamento alternativo. `modoImportacao` é só um metadado de origem/estratégia.
- No modo compilado, cada bloco posicional deve continuar reconstruindo seu trecho de fonte (texto literal ou serialização determinística) e carregar `arquivo`/`ordem` quando representa conteúdo de um arquivo. O PDF compilado é uma medida de layout: se um trecho não puder ser associado ao fonte, ele não pode virar um “texto canônico” que só existe no PDF; nesse caso o fonte fica em fragmento e a página usa posição aproximada. **Adaptar o importador compilado atual (que hoje trata linhas do PDF como conteúdo) é requisito do modelo** e está registrado como risco.
- A escolha do modo é reversível por reimportação (sempre criando um projeto novo, como hoje); não é um interruptor que troca o tipo do projeto.

### 2.5 Princípios de experiência

1. **Uma única verdade, sem adivinhação.** Se a árvore, o código e a folha discordam, é bug de projeção; o NDJSON é o desempate. Não se pergunta “qual arquivo vale”.
2. **Arquivo é arquivo.** Nome, caminho, pastas e arquivos não referenciados do ZIP aparecem. Se o principal é `UNIP.tex`, a árvore mostra `UNIP.tex`.
3. **Nada some em silêncio.** Comandos desconhecidos, arquivos não incluídos, `.bib` alternativos e slides/exemplos ficam em blocos. O que não é editável na folha está no código e/ou sinalizado como somente leitura.
4. **A folha ajuda, não é outra verdade.** A folha é um editor de blocos semânticos e uma prévia; quando um trecho não é representável, ela mostra o aviso/literal e o código continua sendo o lugar da edição fina.
5. **Overleaf como referência.** Arquivos à esquerda, abas, outline do arquivo, busca no arquivo, layout lado a lado/só código/só folha, download do projeto, histórico. O que é nosso (folha editável, pacote Artbook) convive nas mesmas abas, sem virar um segundo produto.
6. **Falha é estado visível.** Código que o segmentador não interpretou, bloco não representável, asset ausente, PDF inválido, arquivo maior que o limite: tudo tem estado próprio e saída.

## 3. Arranjo da interface (alvo)

### 3.1 Antes e depois

```text
HOJE
┌─────┬───────────────────────┬──────────────────────────────┬───────────────────────┐
│rail │ Estrutura/Blocos      │ LaTeX                        │ Folha                 │
│ 52  │ 280px                 │ ┌─ Pastas (172px) ─┬─ Código ─┐ │                       │
│     │                       │ │ main.tex         │ 1  ...   │ │                       │
│     │                       │ │ capitulos        │          │ │                       │
│     │                       │ │ Problemas        │          │ │                       │
│     │                       │ │ Contorno         │          │ │                       │
│     │                       │ └──────────────────┴──────────┘ │                       │
└─────┴───────────────────────┴──────────────────────────────┴───────────────────────┘

ALVO (desktop largo; o painel Arquivos é a aba da barra de ícones existente)
┌─────┬───────────────────────────┬───────────────────────────────────┬────────────────────┐
│rail │ ARQUIVOS       +  ⇧  ⋯    │ [main.tex ×] [ch01.tex ×] [rosto.jpg ×]  ⋯        │
│ 52  │ Buscar arquivo…           │ main.tex › Documento principal    [⋯]              │
│     │ ▾ Pre_textual             │ 1  \documentclass{UNIP}       ┌────────────────┐  │
│     │     cover.tex             │ 2  % preâmbulo original        │ FOLHA          │  │
│     │     abstract.tex          │ 3  ...                         │ (editável)     │  │
│     │ ▸ Chapters        (4)     │                                │                │  │
│     │ ▸ Images          (11)    │                                │                │  │
│     │ ...                       │                                │                │  │
│     │ ─ Estrutura do arquivo    │────────────────────────────────┴────────────────┘  │
│     │   ▾ Capítulo 1            │ [Problemas 2]  Ln 12, Col 4  Salvo                 │
│     │ 39 arquivos · 4 pastas    │                                                    │
└─────┴───────────────────────────┴────────────────────────────────────────────────────┘
```

O ponto central é **não acrescentar uma quinta região**: a árvore sai de dentro do painel de código e passa a ser uma aba do painel esquerdo que já existe. O painel de código perde a árvore de 172 px e ganha a largura toda. A aba “Arquivos” é o novo primeiro ícone da barra de ícones; ao entrar no modo LaTeX ela é selecionada automaticamente; ao sair, restaura-se a aba anterior.

### 3.2 A aba Arquivos

- **Cabeçalho:** título “Arquivos”; botões de ícone **Novo arquivo**, **Nova pasta**, **Enviar** (upload) e **Mais** (ordenar por nome/tipo, expandir tudo, recolher tudo, baixar projeto). Em telas estreitas, os ícones ficam num menu “+”. Rótulos em `aria-label`/tooltip.
- **Busca** imediata por nome e caminho (filtra a árvore, não o conteúdo); limpar com botão. É a porta de entrada para a busca global do projeto (F3).
- **Árvore:** derivada dos blocos de arquivo/pasta. Pastas primeiro, depois arquivos, em ordem alfabética localizada; pastas expansíveis (`aria-expanded`); estado de expansão por projeto em `localStorage`; o caminho do arquivo ativo é expandido automaticamente.
- **Ícone por tipo** (16 px) + nome em fonte de interface (Hanken Grotesk, 13 px), não monoespaçada. Caminho completo em tooltip e no cabeçalho do editor. Linhas de 28 px, indentação de 12 px por nível, nomes longos com reticências.
- **Principal:** selo “principal” + ícone de documento no arquivo principal (nome real do ZIP, nunca um `main.tex` forjado).
- **Fora do documento:** arquivos `.tex`/`.bib` que não entram no grafo de includes a partir do principal recebem um indicador discreto com tooltip “Não incluído no documento principal”. O arquivo continua editável; a folha não o mostra.
- **Ações por linha:** “⋯” no hover/focus (sempre visível em toque), com menu acessível: Abrir, Renomear, Mover para…, Excluir, Definir como principal (só `.tex`), Baixar, Copiar caminho; para imagem/PDF: Visualizar. Também abre por teclado (Menu/Shift+F10).
- **Seleção:** fundo `--editor-selected`, filete de acento de 2 px; foco visível com contorno de 2 px; reflete a aba ativa do editor.
- **Estrutura do arquivo** (embaixo da árvore, redimensionável): títulos do `.tex` ativo, com o título atual destacado; clicar leva à linha. Só do arquivo ativo (convenção do Overleaf); o sumário do projeto inteiro continua na aba Estrutura.
- **Rodapé:** “39 arquivos · 4 pastas” e, durante filtro, “7 de 39”. Pasta vazia mostra “Pasta vazia”; busca sem resultado mostra “Nada encontrado para ‘x’” com “Limpar filtro”.

| Classe | Extensões típicas | Ícone | Ação primária | Editável no código? |
|---|---|---|---|---|
| TeX | `.tex`, `.ltx` | documento | Abrir no editor | Sim |
| Bibliografia | `.bib` | livro/citação | Abrir no editor | Sim |
| Estilo/classe | `.sty`, `.cls`, `.bst`, `.ldf`, `.cfg`, `.def` | engrenagem/estilo | Abrir no editor | Sim (texto) |
| Imagem | `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.svg` | imagem | Visualizador | Não |
| PDF | `.pdf` | PDF | Visualizador | Não |
| Texto auxiliar | `.md`, `.txt`, `.py`, `.sh`, `.tikz`, `.pgf` | arquivo/código | Abrir no editor ou visualizar | Sim (texto) |
| Outro | `.eps`, fontes, binários, sem extensão | arquivo | Baixar / detalhes | Não |

**Criação e envio.** “Novo arquivo” abre campo inline na pasta selecionada (ou raiz), com validação em tempo real e opção “Incluir no documento principal”. “Nova pasta” idem, aceitando caminhos aninhados. Nada de `window.prompt`. “Enviar” aceita múltiplos arquivos/pastas e arrastar-e-soltar; limites explícitos com erro antes de começar; `.tex` enviados não são incluídos automaticamente e recebem o indicador “fora do documento”.

### 3.3 Abas, cabeçalho e barra de status do editor

- **Abas no topo da coluna central**, uma por arquivo aberto (texto, imagem, PDF), com ícone, nome-base, tooltip do caminho, botão fechar e ponto de modificação. A aba ativa é a que a árvore destaca.
- **Aba de pré-visualização** (convenção do Overleaf): clique simples na árvore abre uma aba temporária; editar o conteúdo ou dar duplo clique a torna permanente. Fechar outras/à direita no menu de contexto da aba.
- **Imagem/PDF** abre como aba de visualização na coluna central; a folha e a árvore continuam visíveis.
- **Cabeçalho do editor:** caminho em migalhas (`Chapters › chapter01.tex`), selo “principal” quando for o caso, selo “somente leitura” quando não editável, menu “⋯” com baixar arquivo, copiar caminho, renomear, abrir no visualizador (imagem/PDF), fechar aba e opções de dobra (tiradas do antigo select “Recolher”).
- **Barra de status:** `[Problemas 2]` (abre a gaveta), `Ln 12, Col 4`, codificação, salvamento (Salvando…/Salvo) e, quando a projeção da folha estiver atrasada em relação aos blocos, um selo “folha desatualizada”.
- **Persistência de UI:** abas, aba ativa, larguras e expansão de pastas em `localStorage`, não no documento. Se o arquivo não existir mais, a aba fecha com aviso.

### 3.4 Problemas e estrutura

- **Problemas** saem da árvore e viram uma gaveta redimensionável no rodapé da coluna de código, com contador na barra de status. Filtros “Todos”, “Erros”, “Avisos”; itens agrupados por arquivo, com `caminho · linha` da projeção de código (não do `.tex` gerado com marcadores). Clicar abre o arquivo na linha; estado vazio “Nenhum problema encontrado”.
- **Contorno** deixa de existir como painel próprio. O sumário do arquivo ativo vira “Estrutura do arquivo” na aba Arquivos; o sumário do documento inteiro continua na aba Estrutura.
- O índice deve usar os blocos e a projeção do arquivo (incluindo fragmentos, para não perder labels/refs fora de blocos semânticos). Para problemas que venham de blocos posicionais, a origem deve ser o `arquivo`/`ordem` do bloco.

### 3.5 O visualizador: um clique é a ação principal

1. **Pela árvore:** um clique em arquivo de imagem/PDF abre a **aba de visualização** na coluna do editor (substitui o código naquela aba, mantém árvore e folha).
2. **Pela folha:** **um clique na figura abre o modal** do visualizador. Para selecionar o bloco e editar legenda/largura/crédito, o clique vai na legenda ou na moldura (ou no botão “Editar figura” dentro do visualizador); a seleção do bloco continua acessível por teclado e pelo inspetor. O comportamento de clique na figura pode ter preferência “visualizar (padrão) / selecionar bloco” — decisão em § 11.

```text
ABA DE VISUALIZAÇÃO (coluna central)                       MODAL (a partir da folha)
┌──────────────────────────────────────────────────┐       ┌───────────────────────────────────────┐
│ [main.tex ×] [Images/rosto.jpg ×]           ⋯    │       │ rosto.jpg · Images/rosto.jpg      ×  │
│ Images/rosto.jpg · 1200 × 800 px · 412 KB        │       │ 1200×800 · 412 KB  [Abrir] [Baixar]  │
│ [−][Ajustar][100%][+]                            │       │                                       │
│                                                  │       │          (imagem ampla)              │
│                (imagem / página do PDF)          │       │                                       │
│                                                  │       │   [−][Ajustar][100%][+]  [◀ 1/3 ▶]   │
└──────────────────────────────────────────────────┘       └───────────────────────────────────────┘
```

Detalhes de comportamento e acessibilidade estão na § 6.

### 3.6 Estados e mensagens

| Situação | Estado | Saída oferecida |
|---|---|---|
| Projeto carregando | Esqueleto de linhas na árvore; abas desabilitadas | Nada |
| Projeto sem arquivos | “Nenhum arquivo ainda. Crie um arquivo ou importe um ZIP.” | Novo arquivo / Importar |
| Importação em andamento | Progresso na árvore (“Guardando blocos… 18/39”) | Cancelar |
| Asset ausente | Linha/visualizador com ícone de erro; não apaga a entrada | Tentar de novo / Baixar |
| Arquivo grande/não editável | Selo “somente leitura” e motivo no cabeçalho | Baixar / Abrir original |
| Imagem quebrada | Placeholder com caminho e ícone de alerta | Tentar de novo / Baixar |
| PDF com senha ou inválido | “Não foi possível abrir este PDF” | Baixar / Abrir em nova aba |
| Trecho não representável na folha | Bloco “LaTeX preservado” (somente leitura) ou aviso de que aquele trecho só aparece no código | Editar no código |
| Folha e blocos divergentes | Selo “folha desatualizada” | Reanalisar / Ver diferença |
| Inclusão circular/ausente | Problema no arquivo que inclui; a árvore não trava | Abrir include / Corrigir |

### 3.7 Responsividade

| Largura | Arquivos | Código | Folha | Observação |
|---|---|---|---|---|
| ≥ 1280 px | Painel esquerdo 280 px (recolhível) | Coluna central flexível, mínimo ~380 px | Lado a lado | Padrão “lado a lado”; layout permite só código/só folha |
| 1024–1279 px | 248–280 px, recolhível | ~40–45% | ~55–60%; pode ser ocultada | Se faltar espaço, padrão “só código” com “Mostrar folha” |
| 768–1023 px | Gaveta sobre o conteúdo | 100% ou metade | Metade ou aba alternativa | Abrir arquivo fecha a gaveta |
| < 768 px | Tela inteira | Tela inteira | Tela inteira | Barra inferior “Arquivos · Código · Folha”; Problems substitui a tela; abas no topo |

O mobile deixa de ser uma miniatura do desktop: o modo abre em “Arquivos” e a folha é uma aba, não uma faixa de 42%.

### 3.8 Teclado, foco e acessibilidade

| Ação | Atalho / tecla | Observação |
|---|---|---|
| Abrir/navegar na árvore | Setas, Home/End, ←/→, Enter/Espaço | `role=tree`/`treeitem`, foco itinerante |
| Fechar modal | Esc; foco volta ao acionador | `<dialog>` modal, foco preso |
| Zoom no visualizador | `+`, `−`, `0`, `1`; setas para pan ampliado | Botões também acessíveis |
| Buscar no arquivo | Ctrl/⌘+F | Painel inferior do editor |
| Ir para linha | Ctrl/⌘+Shift+L (Ctrl/⌘+G como alias) | Alinhado ao Overleaf |
| Comentar | Ctrl/⌘+/ | Já existe |
| Negrito/itálico | Ctrl/⌘+B / Ctrl/⌘+I | Já existe |
| Autocompletar | Ctrl/⌘+Espaço | A implementar |
| Fechar aba | Menus/botões; evitar Ctrl+W | Não sequestrar atalho do navegador |

- Árvore com `role=tree`/`treeitem`, `aria-expanded`, `aria-level`, `aria-selected`, foco itinerante; menus com foco gerenciado e fechamento por Esc.
- Abas com `role=tablist`/`tab`/`tabpanel`, setas, Home/End, `aria-controls`; visualizador com `<dialog>`, título, caminho/dimensões, `alt` (legenda ou nome do arquivo), `aria-live` de carregamento; controles rotulados; foco visível em tudo.
- Área mínima de toque 32×32 px (28 px em desktop denso); `prefers-reduced-motion` desliga transições; contraste de texto ≥ 4,5:1; severidade nunca só por cor.

### 3.9 Direção visual

- **Tokens existentes**, sem fallbacks divergentes: `--editor-panel`, `--editor-ribbon`, `--editor-border`, `--editor-selected`, `--editor-muted`, `--editor-accent`, `--editor-text`, `--editor-canvas`; tema claro/escuro por tokens; seguir as camadas do `PLANO-CAMADAS-CSS.md`; sem `!important` novo.
- **Densidade:** árvore 28 px/linha, fonte 13 px; metadados 11–12 px; abas 34–36 px; editor 13 px/19 px; Problems e Estrutura do arquivo em 24 px, recolhíveis.
- **Tipografia:** Hanken Grotesk em chrome/árvore/menus; monoespaçada para código, caminhos técnicos e números de linha. Não usar `opacity` como única hierarquia.
- **Ícones:** SVG inline de 16 px, traço 1,6–1,8; pasta aberta/fechada; documento com selo de principal; imagem/PDF/estilo/bibliografia; “fora do documento” como contorno discreto.
- **Cores semânticas:** acento para seleção/ativo/principal; erro com ícone + cor; aviso âmbar; sem colorir erro com a cor de acento.
- **Microinterações:** chevron 120 ms; hover 100 ms; zoom ao abrir 150 ms; sem animar durante digitação; “Salvo” aparece e some; foco sempre visível; skeleton curto.

## 4. Decompor o ZIP em blocos (modelo e regras)

### 4.1 O que a importação grava no NDJSON

Para cada entrada do ZIP:

1. **Diretório** → bloco `pasta` com `caminho`. Diretórios intermediários também são derivados dos caminhos dos arquivos; a projeção da árvore deduplica. Pastas vazias deixam de se perder.
2. **Arquivo binário** (imagem, PDF, fonte, outro) → bloco `arquivo` com `caminho`, `classe`, `mime`, `editavel:false` e `asset` (id no armazenamento de blobs). Os bytes originais ficam no asset; para a folha, podem existir assets derivados de pré-visualização (ex.: página de PDF rasterizada), referenciados por blocos. O PDF/imagem original não é descartado.
3. **Arquivo textual** (`.tex`, `.lx`, `.bib`, `.sty`, `.cls`, `.bst`, `.tikz`, `.md`, `.txt`, `.py`, `.sh`, etc.) → bloco `arquivo` com caminho/metadados e **blocos de conteúdo** com o mesmo `arquivo`: blocos semânticos e/ou fragmentos, ordenados. O arquivo vazio tem só o bloco `arquivo`.
4. **Arquivo especial/relevante para a árvore** (README, LICENSE, `.latexmkrc`, script, exemplo) → também vira bloco `arquivo` + fragmentos (se texto) ou asset (se binário). Nada de “ignorados” sem registro na árvore.

Os bytes dos arquivos textuais **não** são copiados para assets nem para outro lugar: vivem nos blocos de conteúdo (fragmentos/semânticos). Os assets carregam apenas dados binários e prévias; são referenciados por blocos.
- A ligação entre uma figura e o arquivo binário é feita pelo bloco de documento (que guarda/referencia o caminho lógico) e pelo bloco `arquivo` (que guarda o asset). A projeção de código emite o caminho original no `\includegraphics`; a folha resolve o asset pelo bloco de arquivo. Nenhuma das duas pontas guarda uma cópia do conteúdo binário.

**Cabeçalho:** `latexProjeto` (dentro de `extrasCabecalho`, ainda parte do NDJSON) guarda apenas metadados pequenos: `principal` (caminho do `.tex` escolhido), `modoImportacao`, origem do ZIP (nome/data) e eventual versão do modelo de blocos. A lista de arquivos/pastas **não** mora aqui; é projeção dos blocos `arquivo`/`pasta`.

### 4.2 Segmentação sem perda

Para cada arquivo textual, o segmentador produz uma sequência de blocos cuja projeção de código é o próprio arquivo:

- **Blocos semânticos** são os tipos que já existem (título, parágrafo, figura, tabela, lista, equação, referência…). Eles continuam alimentando a folha. Para blocos importados, a promoção só acontece se o serializador de fonte do seu dialeto reproduzir **exatamente** o trecho original (incluindo comandos, espaços e comentários que o serializador cobre).
- **Fragmentos** guardam o texto exato de tudo que não foi promovido. Um fragmento pode ser `visivel: true` quando representa conteúdo de página (um parágrafo com macro exótica, um ambiente que não tem bloco semântico, um trecho de `.bib` não interpretado): a folha mostra um bloco “LaTeX preservado” somente leitura. `visivel: false` é para preâmbulo, `\usepackage`, `\input`, estilos, scripts e conteúdo que não pertence à página.
- **Fronteiras válidas:** o segmentador pode dividir um trecho em várias partes (semânticas + fragmentos) até que cada parte bata; a concatenação de todas as partes tem de ser igual ao original. Se uma parte não bater, ela fica inteira como fragmento. O invariante é testável: `concatenar(serializarFonte(b) para b em blocos(F)) == textoOriginal`.
- **Âncoras:** ao inserir/mover na folha, o ponto de inserção é resolvido na lista de blocos do arquivo; fragmentos ocultos continuam ancorados entre os blocos semânticos. A folha não reordena preâmbulo ou includes por acidente.
- **Dialetos:** um bloco semântico importado pode ser serializado de formas diferentes conforme a origem (`\section` do artigo, `\chapter` da classe, `\chapterhead` do modelo ITA…). O segmentador escolhe/gera um adaptador que reproduza a forma original e registra isso no bloco (ou em `extras` do bloco). O serializador do pacote Artbook continua existindo para a saída do modelo; são duas projeções do mesmo bloco, não dois conteúdos.
- **Determinismo:** nenhuma decisão depende de arquivo em disco, de hash oculto ou de ordem de inclusão não persistida. Dado o NDJSON e os assets, as projeções são sempre as mesmas. O resultado do segmentador é ordenado por `arquivo` + `ordem`.

Exemplos de classificação:

| Origem | Blocos prováveis |
|---|---|
| `UNIP.tex` (preâmbulo, `\begin{document}`, título, parágrafos, `\input`, `\end{document}`) | fragmentos ocultos para preâmbulo/includes/fechamento; semânticos para título/parágrafos quando a serialização bate; fragmentos visíveis para o que não bater |
| `Chapters/chapter01.tex` | idem, com `arquivo` próprio; continua editável mesmo se não estiver incluído |
| `references.bib` | blocos semânticos de referência quando a entrada reproduz exatamente; fragmentos para comentários/entradas irregulares |
| `unipStyle.tex`, `abntex2cite.sty`, `model5-names.bst` | arquivos + fragmentos ocultos (texto preservado e editável no código) |
| `Images/rosto.jpg`, `Images/anexoTUG.pdf` | bloco `arquivo` + asset original; sem fragmentos |
| `README.md`, `Makefile`, `.latexmkrc` | bloco `arquivo` + fragmentos ocultos |

### 4.3 Projeção de código e edição

- O editor de código de um arquivo `F` mostra `P(F)` (concatenação determinística, § 2.3). Não há `% meutemplate:bloco` no texto; a fronteira dos blocos é o par `arquivo`/`ordem`. O CodeMirror mantém busca, dobras, ir para linha, comentar, autocompletar etc., mas opera sobre a projeção real do arquivo.
- **Editar no código** não “grava um arquivo”: ao salvar, o segmentador re-segmenta apenas `F`, troca os blocos com `arquivo = F` e reconcilia ids (conteúdo/tipo/posição) para manter seleção e histórico. Os blocos de outros arquivos não são tocados. A folha e a árvore são reprojetadas a partir dos blocos.
- **Editar na folha** altera blocos semânticos. O serializador de fonte do bloco refaz `P(F)`; fragmentos ao redor ficam exatamente como estavam. Blocos semânticos podem ser inseridos, movidos e apagados na folha; a projeção de código muda de acordo com a nova ordem. O que não é bloco semântico (fragmentos) continua editável apenas no código; a folha não o altera.
- **Ordem:** todo bloco de conteúdo de `F` tem `ordem` inteira única dentro de `F`. Inserir/mover/apagar na folha ou no código reindexa apenas aquele arquivo. Blocos de arquivos diferentes não compartilham ordem; a ordem global que a folha usa vem do encadeamento de includes a partir do principal.
- **Ids e re-segmentação:** um bloco semântico cujo texto não mudou mantém o id (o segmentador compara conteúdo e posição). Fragmentos também podem ser reconciliados. Quando uma edição faz um trecho deixar de ser representável, ele vira fragmento (o id semântico antigo morre, mas o texto fica); quando passa a ser representável, o inverso ocorre. A UI não expõe essa mecânica; apenas mantém seleção/rolagem quando possível.
- **Preâmbulo:** continua sendo fragmento oculto (ou bloco semântico, se o serializador souber reproduzir). Editá-lo no código é permitido e preservado na exportação; ele continua sem efeito sobre a folha, que é uma projeção dos blocos de documento. Não há mais o comportamento de “editar o preâmbulo e o texto ser descartado”: o preâmbulo agora é bloco.

### 4.4 Principal, includes e “fora do documento”

- O principal é um `caminho` no cabeçalho; o padrão de um projeto novo é `main.tex`, mas um ZIP importado usa o escolhido (`UNIP.tex`, `UCDThesis.tex`). Trocar o principal re-projeta a folha a partir do novo encadeamento, sem reimportar. O principal deve ser `.tex` com `\documentclass`/`\begin{document}`; recomenda-se que fique na raiz, com aviso se estiver em subpasta.
- O grafo de includes é calculado a partir dos blocos: comandos `\input`, `\include`, `\subfile`, `\import`/`\subimport` encontrados no texto de cada arquivo (inclusive dentro de fragmentos). O encadeamento decide a ordem da folha e o selo “fora do documento”. O selo é informativo/heurístico (condicionais e macros podem esconder includes); nunca apaga um arquivo da árvore.
- “Incluir no documento” acrescenta um comando `\input` no principal como fragmento/semântico, com prévia do trecho e possibilidade de desfazer. Como tudo é bloco, isso não cria arquivo ou relação fora do NDJSON.

### 4.5 Os dois modos de importação, no mesmo NDJSON

**Semântico** é o modo descrito acima: blocos semânticos + fragmentos, com fidelidade garantida.

**Manter páginas compiladas** produz **blocos posicionais** – granularidade de página/linha/caixa, com posições (`posLatex` ou equivalente) – no mesmo NDJSON, sem criar outro tipo de projeto. As mesmas regras valem:

- os blocos posicionais continuam associados a `arquivo`/`ordem` quando representam conteúdo de arquivo e precisam poder reconstruir seu trecho de fonte;
- o PDF compilado entra como **medida de layout** (onde cada trecho cai, quebras, posições de figuras) e não como um segundo texto canônico; se a extração de linhas do PDF não puder ser amarrada ao fonte, o fonte correspondente permanece em fragmento e a página fica aproximada;
- o modo compilado pode (e deve) ser escolhido na importação como antes, mas o projeto resultante é indistinguível em natureza de qualquer outro: salva, reabre, exporta e projeta árvore/código/folha do mesmo jeito;
- editar o código depois de importar no modo compilado re-segmenta o arquivo pelo modo semântico (a paginação compilada fica desatualizada e pede nova compilação/importação); não se cria um “projeto compilado” separado.

**Ponto de atenção de engenharia:** o importador compilado atual gera blocos de texto a partir das linhas do PDF. Isso precisa ser adaptado para gerar blocos posicionais que carreguem a origem/serialização do fonte. Se essa adaptação não for viável para todos os trechos, a alternativa que preserva a verdade única é manter o PDF compilado como **asset** e a folha como projeção de posição, sem transformar o texto do PDF em conteúdo canônico. A decisão fica registrada em § 11.

### 4.6 Operações de arquivo e assets

- **Criar arquivo/pasta:** cria bloco `arquivo`/`pasta`; `.tex` novo não precisa de fragmento inicial (a projeção é vazia). “Incluir no principal” insere o comando como bloco.
- **Enviar/arrastar e soltar:** para texto, segmenta e cria blocos; para binário, guarda asset e cria bloco `arquivo`; pastas ganham blocos. Confirmação de sobrescrita; progresso e cancelamento. Nada é incluído automaticamente.
- **Renomear/mover:** muda `dados.caminho` do bloco `arquivo`, o campo `arquivo` de todos os blocos de conteúdo do arquivo e as referências dentro de outros arquivos (incluindo texto de fragmentos, com substituição limitada aos comandos de referência reconhecidos). Mostrar a prévia das referências afetadas e avisar sobre as que não foram reconhecidas. Assets seguem o bloco, sem cópia.
- **Excluir:** remove bloco `arquivo`, seus blocos de conteúdo e assets órfãos (contagem por referências); não permitir excluir o principal sem escolher outro. Referências quebradas aparecem em Problemas. Desfazer global do documento cobre a operação (com o custo de snapshot do NDJSON, ver § 8).
- **Principal:** menu da linha; muda `principal` no cabeçalho, re-projeta folha e valida. Não cria um segundo projeto.
- **Assets:** o armazenamento de bytes precisa aceitar qualquer binário referenciado (não só PNG/JPEG das figuras atuais): imagens e PDFs originais, fontes e anexos do ZIP. Pré-visualizações (ex.: PDF → PNG, SVG → PNG) são assets derivados referenciados por blocos, não substituem o original. Assets órfãos podem ser coletados por contagem de referências.

### 4.7 Exportação: recompor a partir dos blocos

**Baixar projeto (.zip)** reconstrói arquivos:

1. agrupa blocos `arquivo`/`pasta` e blocos de conteúdo por `caminho`/`arquivo`;
2. ordena os blocos de cada arquivo por `ordem` e concatena `serializarFonte` (blocos semânticos) e `dados.texto` (fragmentos);
3. para arquivos binários, lê o asset referenciado pelo bloco `arquivo` (preferindo o asset original, não a prévia);
4. recria as pastas (inclusive vazias) e compacta com os caminhos exatos do ZIP, sem pasta-raiz inventada;
5. não insere marcadores, README, classe ou arquivos gerados pelo editor;
6. se pretende um `.tex` isolado, “Baixar arquivo atual” faz a mesma projeção para um arquivo só.

**Pacote Artbook** continua sendo outro exportador (projeção pelo serializador do perfil), útil para compilar com a classe do editor; ele não substitui o `.zip` fiel. Ambos leem os mesmos blocos; nenhum deles é a verdade.

### 4.8 Salvar, reabrir, migração e histórico

- **Salvar/reabrir:** o estado é um NDJSON (que agora contém fragmentos com o texto dos arquivos) + assets referenciados. Ao abrir, a árvore, o código e a folha são reprojetados; não há arquivo-texto para sincronizar. O estado “Salvo” cobre os dois: NDJSON e assets referenciados. Se um asset referenciado faltar, a árvore mantém o bloco e a UI mostra “asset ausente” com tentar/baixar.
- **Projetos existentes sem os novos blocos:** continuam abrindo; seus blocos semânticos são a verdade e a árvore/código já podem ser derivados deles. Onde não houver blocos `arquivo`/fragmentos, a projeção assume os arquivos gerados/declarados como hoje. Não é obrigatório migrar cada projeto para receber `arquivo`/`ordem`; a projeção pode sintetizar esses metadados para os arquivos legados. Quando o usuário importar um ZIP novo, tudo nasce no formato completo.
- **Projetos importados antes desta mudança:** continuam como estão (blocos achatados), mas não têm como reconstruir capítulos/imagens não referenciados que foram descartados. Para ter a árvore fiel, é preciso reimportar o ZIP original; a UI deve dizer isso em vez de fingir uma migração que não existe.
- **NDJSON e histórico:** como o texto dos arquivos agora faz parte dos blocos, snapshots de undo/histórico e pacotes ficam maiores. O desenho precisa do mecanismo de histórico existente (checkpoints) adaptado/limitado. Isso é custo real e está em § 8/§ 10. A vantagem é que não há cópia “de arquivo” fora do histórico: o mesmo snapshot restaura código, folha e árvore.

## 5. Sincronização e determinismo entre as projeções

### 5.1 As duas direções

**Código → blocos.** O usuário digita/salva em `F`. O segmentador recebe o texto salvo, produz blocos (semânticos/fragmentos) e substitui os blocos de `F`. A folha é reprojetada (includes recompostos); se o texto ficar inválido/incompleto, o segmentador mantém o que reconhece como fragmento, o arquivo continua salvo e a folha mostra um aviso “folha desatualizada” em vez de descartar o texto. É no código que se pode colocar qualquer construção no documento.

**Folha → blocos.** O usuário altera um campo de um bloco semântico. Os dados do bloco mudam; `serializarFonte` refaz a projeção do arquivo. A árvore não muda. O editor de código de `F` é atualizado para a nova projeção se a aba estiver aberta; seleção e cursor permanecem quando possível. O que não for bloco semântico (fragmento) não é tocado pela folha.

**Concorrência.** Edições de código e folha são serializadas pelo mesmo mecanismo de mudança do documento (o atual `checkpoint`/`aplicarBlocos`, generalizado). Antes de aplicar uma edição de folha, conclui-se o processamento pendente do editor; não há “último que escreveu vence”. O usuário vê o estado real após a reprojeção.

### 5.2 Por que não precisa de mapa de posições persistido

A posição de um bloco no arquivo é dada por `ordem` e pelo tamanho da serialização dos blocos anteriores; o segmentador recalcula tudo ao abrir/editar. Não gravamos offsets que possam envelhecer. Ao re-segmentar, o segmentador descobre os blocos a partir do texto e reconcilia ids; a folha não guarda uma cópia do arquivo. A determinística vem de:

- a ordem dos blocos ser explícita e estável dentro de cada arquivo;
- cada serializador de bloco ser puro/determinístico (dados do bloco → texto);
- o segmentador ser a inversa verificada dessa serialização nos trechos promovidos.

### 5.3 O contrato com o parser

O parser existente já converte LaTeX em blocos neutros e conhece a origem (`arquivo:linha`) via expansão de includes. Para esta proposta ele precisa fornecer, em coordenação com quem o mantém:

- a **faixa original** de cada bloco candidato (início/fim no arquivo), para o segmentador verificar `serializarFonte(bloco) == trechoOriginal`;
- a identificação de campos representáveis ou, alternativamente, a lista de subtrechos que o serializador atual não reproduz (para dividir e deixar como fragmento);
- a reanálise de um único arquivo sem exigir reprocessar todos os blocos;
- o encadeamento de includes a partir da projeção dos arquivos, sem depender de um `.tex` gerado achatado.

Sem essas informações, o segmentador pode ser mais conservador (promover só construções cuja serialização já conhece e comparar) e a folha fica menos rica, mas a fidelidade continua. Esse é o principal risco técnico da F1/F2 e deve ser tratado como contrato de interface com a frente do parser, não como refatoração solta.

### 5.4 O que a folha pode editar

| Elemento | Na folha | No código |
|---|---|---|
| Bloco semântico (parágrafo, título, figura, tabela, referência…) | Editável; altera o bloco | Projetado pelo serializador de fonte; editar no código re-segmenta |
| Fragmento `visivel: true` (LaTeX preservado) | Somente leitura, com aviso | Editável na íntegra |
| Fragmento `visivel: false` (preâmbulo, includes, estilos, scripts) | Não aparece; só no código | Editável |
| Bloco `arquivo`/`pasta` | Não aparece (define a árvore) | Não aparece |
| Asset/imagem de figura | Visualizador; editar legenda/posição pelo bloco | O caminho lógico/arquivo vem do bloco correspondente |

Essa tabela substitui a antiga restrição “folha só edita campos em projeto importado”: agora a folha edita **blocos semânticos** porque eles são a verdade, e o que não é bloco semântico é explicitamente uma fonte preservada. Não há dois tipos de projeto para explicar ao usuário.

### 5.5 Falhas, limites e mensagens

- **Falha de segmentação:** o texto salvo permanece; o segmentador gera o máximo de fragmentos/semânticos que consegue e registra o aviso. A folha usa a última projeção válida até o usuário corrigir. Nada é silenciosamente convertido em texto errado.
- **Bloco posicional sem fonte:** não é permitido como conteúdo canônico; vira fragmento ou a importação precisa de uma decisão explícita de snapshot (ver § 11).
- **Asset ausente:** o bloco continua na árvore; a folha mostra o placeholder de imagem ausente (já existe hoje); o editor não pode salvar uma referência quebrada como se estivesse tudo bem.
- **Limite de tamanho:** arquivos textuais enormes podem ultrapassar o tamanho prático do NDJSON/salvamento. Definir teto (ex.: 2 MB por arquivo de texto; total a combinar). Acima dele, o arquivo continua representado em blocos/fragmentos (fidelidade preservada), mas fica em modo somente leitura no editor — ou o import recusa o projeto. Nunca vira um asset de texto. Arquivos binários já têm limites de asset.

## 6. Visualizador de imagem e PDF

### 6.1 O que abre e de onde vem o arquivo

O visualizador lê o **asset referenciado pelo bloco do arquivo** (ou pelo bloco de figura, quando a imagem foi gerada pelo editor). O nome e o caminho exibidos vêm do bloco `arquivo`; a imagem/PDF original é o asset original, não uma prévia da folha.

| Tipo | Como abre | O que mostra |
|---|---|---|
| PNG, JPEG, WebP, GIF, AVIF | Aba (clique na árvore) ou modal (clique na figura da folha) | Imagem original, ajuste, zoom e pan |
| SVG | Idem | Renderizado como `<img>` a partir de um Blob; nunca executado como HTML |
| PDF | Idem | Página atual via `pdfjs-dist` (já usado em `rasterizar-pdf.mts`), com navegação |
| EPS, TIFF ou formato sem suporte do navegador | Aba/modal com “Pré-visualização indisponível” | Metadados + baixar/abrir original |

Se a figura veio de `\includegraphics[page=N]`, abrir direto na página N. Figuras geradas por equação/TikZ não têm PDF original; abrem a imagem gerada.

### 6.2 Anatomia e controles

- **Cabeçalho:** ícone do tipo, nome do arquivo, caminho completo (truncado com tooltip), selo do tipo, dimensões em px (ou “página 1 de N”), tamanho em KB/MB, botões “Abrir original” (nova aba com Blob URL), “Baixar”, “Copiar caminho” e fechar (aba) / “Expandir” (aba → modal).
- **Barra de ferramentas:** `−`, percentual atual (clicável para 100%), `+`, “Ajustar à janela”, “Ajustar à largura”, “1:1”; em PDF, `◀ 1 / N ▶`. Cada botão tem nome acessível e estado desabilitado quando não se aplica.
- **Área:** fundo neutro (`--editor-canvas` no claro, cinza-escuro no escuro); imagem começa ajustada à janela; pan por arrasto (pointer capture), zoom por roda com Ctrl/⌘ e pinça; roda sem modificador continua rolando o app. Duplo clique alterna ajuste/100%.
- **PDF:** renderização assíncrona da página, indicador de carregamento, erro com “Baixar original”; escala limitada pela janela e `devicePixelRatio`; não renderizar todas as páginas de uma vez.
- **Estado de erro:** asset ausente → “Arquivo não encontrado” + caminho + tentar/baixar; imagem quebrada → placeholder com caminho; PDF inválido/protegido → mensagem própria. Nunca tela em branco.
- **Miniaturas e hover (F3):** a árvore usa ícones, não miniaturas. Como melhoria posterior, hover/foco numa linha de imagem pode mostrar mini-cartão com miniatura, dimensões e caminho; PDFs só se a primeira página já estiver em cache. O cartão nunca é a única forma de obter a informação.

### 6.3 Modal versus aba e o clique

- **Aba:** participa das abas do editor, fica ao lado da folha e é o lugar de “abrir e deixar aberto”; segue a convenção de aba de pré-visualização (temporária até interação/duplo clique).
- **Modal:** `<dialog>` nativo, `aria-modal`, fundo escurecido, largura máxima de 92vw/92vh, foco preso, Esc e clique no fundo fecham, foco volta ao acionador. Funciona também para imagens pequenas.
- **Clique na folha:** um clique na figura abre o modal (comportamento principal). Editar o bloco (legenda, largura, crédito) continua possível pelo clique na legenda/moldura, pelo botão “Editar figura” ou por um modo de clique preferido “selecionar bloco”. A preferência pode ser oferecida em Aparência; o padrão é visualizar (§ 11).
- Abrir no modal não fecha a aba e vice-versa; o estado de página/zoom pode ser compartilhado no componente.

### 6.4 Acessibilidade e desempenho

- `<img>` com `alt` = legenda da figura (se houver) ou “Imagem — nome do arquivo”; PDF com `aria-label` “Página 1 de 3”; carregamento em `aria-live=polite`.
- Teclado: Esc fecha modal; `+`/`−`/`0`/`1` para zoom; setas para pan ampliado; setas/Home/End para páginas em PDF; Tab percorre controles. Nenhum gesto é a única forma de operar.
- `prefers-reduced-motion` desliga transições; contraste pelos tokens; tamanhos de toque adequados.
- Desempenho: `pdfjs-dist` sob demanda, criar/revogar `ObjectURL` ao abrir/fechar, cache limitado de páginas, não carregar imagem maior que o necessário; não renderizar PDF durante digitação.
- Segurança: SVG via `<img>`, PDF via pdf.js, sem `innerHTML` de conteúdo de arquivo; download só por ação explícita. Assets são servidos como blobs referenciados, sem caminho arbitrário de sistema de arquivos.

## 7. Conveniências “de Overleaf” priorizadas

### 7.1 Matriz

Para o pedido atual, **essencial** é o bloco F1 + F2: ver a árvore fiel, abrir cada arquivo, editar cada `.tex`, visualizar imagem/PDF, salvar e exportar fielmente. **F3** completa a sensação de Overleaf (operações de arquivo, upload, busca no projeto, autocomplete, contagem). **F4** é evolução (colaboração/histórico de assets e blocos, compilação original).

| Conveniência | Fase | Observação |
|---|---|---|
| Árvore fiel, pastas expansíveis, ícones, ativo, principal, filtro | F1 | Projeção dos blocos de arquivo/pasta |
| Visualizador imagem/PDF, um clique como principal | F1 | Aba pela árvore; modal pela folha |
| Abas de arquivo + pré-visualização | F2 | Abrir vários `.tex`, trocar sem perder contexto |
| Editar cada `.tex` como fonte, sem marcadores | F2 | Projeção de código por `arquivo`+`ordem` |
| Salvar/reabrir; exportação `.zip` fiel | F1 (exportar) / F2 (após editar) | Reconstrução a partir dos blocos |
| Indicador de principal; trocar principal | F1 (mostrar) / F2 (trocar) | Principal no cabeçalho, sem reimportar |
| Ir para problema/linha com origem real | F2 | Linha calculada na projeção do arquivo |
| Busca no arquivo e ir para linha | F2 | Já existe no CodeMirror; alinhar atalhos |
| Criar arquivo/pasta; renomear/mover/excluir | F3 | Blocos de arquivo/pasta + referências |
| Upload, arrastar-e-soltar, ordenar | F3 | Decompõe em blocos/assets |
| Menu de contexto na árvore e nas abas | F3 | Acessível por teclado |
| Busca em todo o projeto | F3 | Sobre a projeção de código de todos os arquivos |
| Autocompletar (`\cite`, `\ref`, `\label`, ambientes) | F3 | Catálogo de `latex-completar.mts` + blocos/fusão de `.bib` |
| Contagem de palavras | F3 | Definir o que conta; Overleaf usa TeXcount |
| Seletor de layout (lado a lado / só código / só folha) | F3 | “Só código” ajuda telas médias |
| Histórico/desfazer | F2 (base) / F4 (revisões completas) | Um histórico de documento, não três; ver § 7.2 |
| Compilar (LaTeX original) e log | F4 | A folha recompõe sozinha; compilar o fonte original é outra frente |
| Colaboração em arquivos, fragmentos e assets | F4 | Y.Doc atual só tem blocos semânticos; assets precisam de transporte |

### 7.2 Detalhes que fazem diferença

**Upload e arrastar-e-soltar.** O botão “Enviar” e o drop na árvore aceitam múltiplos arquivos/pastas; soltar numa pasta associa ao caminho. Pastas via seletor preservam a hierarquia quando possível. Antes de gravar: contagem/tamanho, limite, pergunta de sobrescrita. Arquivo texto vira blocos; binário vira asset referenciado. `.tex` enviado não é incluído automaticamente; recebe o selo “fora do documento” e um toast com “Incluir no principal”.

**Novo arquivo/pasta.** Inline, Enter confirma, Esc cancela, validação em tempo real; extensão sugerida `.tex`; opção de incluir no principal; pastas aninhadas.

**Renomear/mover/excluir.** Confirmação com consequências; prévia das referências atualizadas; aviso das não reconhecidas. Implementar em F3 com testes de recomposição; não prometer renomear macros desconhecidas. Como agora tudo é bloco, a operação atualiza o mesmo NDJSON e pode ser desfeita pelo histórico do documento.

**Baixar projeto.** No menu Arquivo e no “Mais” da aba Arquivos: reconstrói o ZIP a partir da projeção atual. Aguardar qualquer segmentação pendente. Sem marcadores em nenhum arquivo, sem artefatos invisíveis.

**Histórico e desfazer com uma única verdade.** O undo não pode ter duas histórias independentes (CodeMirror × documento) que levem a estados diferentes. Proposta: o **histórico de blocos do documento** é o canônico para “Salvar/Desfazer/Refazer”; o CodeMirror pode ter buffer local, mas cada commit de edição deve entrar no mesmo histórico e um Ctrl/⌘+Z no editor deve desfazer a edição de blocos (e reprojetar o código), não apenas o texto local. Isso exige integrar o histórico do editor ao fluxo de `checkpoint` atual; é requisito da F2, não detalhe opcional. Revisões versionadas do projeto (F4) passam a incluir automaticamente fontes, fragmentos e referências aos assets.

**Busca e substituição.** No arquivo: Ctrl/⌘+F no CodeMirror, painel preferencialmente na parte inferior. No projeto (F3): consulta sobre a projeção de código de todos os arquivos, agrupada por arquivo, com caixa/palavra/regex, clique leva à linha; substituição em massa exige confirmação com contagem e lista. Ignorar binários e arquivos acima do teto.

**Ir para linha e para erro.** Ctrl/⌘+Shift+L (Ctrl/⌘+G como alias). Problemas abrem o arquivo e a linha na projeção de código; a origem é calculada a partir do bloco e da ordem dos blocos, não do `.tex` gerado.

**Autocompletar.** Usar o catálogo de `latex-completar.mts` (comandos, ambientes, rótulos) e acrescentar chaves dos `.bib` (hoje fundidas em blocos de referência; manter o catálogo atualizado). Sugestões em `\cite{…}`, `\ref{…}`, `\label{…}`, `\begin{…}`; Ctrl/⌘+Espaço abre; Enter/Tab aceita; Esc fecha; detalhes com autor/ano/título.

**Compilar e log.** A folha recompõe sozinha; não rotular isso de “Recompilar”. Compilar o LaTeX original no navegador (classe real, macros, pacotes) é uma frente à parte e fica para F4; quando houver, “Compilar” com log erros/avisos e `arquivo:linha` clicável. Não anunciar antes de um motor confiável.

**Contagem de palavras.** F3. Contar pela projeção de código do principal + includes (mais próximo do Overleaf/TeXcount) ou pela folha? Como o NDJSON tem os dois, é possível oferecer “contagem do documento” com definição clara. Excluir comandos, matemática de bloco e referências, como o TeXcount faz por padrão; confirmar a definição (§ 11).

**Menu de contexto.** Árvore: Abrir, Renomear, Mover para…, Excluir, Definir como principal, Baixar, Copiar caminho, Atualizar; imagem/PDF: Visualizar. Abas: Fechar, Fechar outras, Fechar à direita. Problemas: Copiar mensagem, Ir para origem. Tudo por teclado.

## 8. Modelo de dados e implementação

### 8.1 O que já existe e o que muda

- Existe: NDJSON de blocos com `extrasCabecalho` e campos extras por bloco (ex.: `arquivo`), parser LaTeX, serializadores, importador no navegador, CodeMirror, paginador, assets de imagem (PNG/JPEG após rasterização) e Y.Doc de blocos. **Não existe** armazenamento de arquivos como verdade — e não deve passar a existir.
- **O que muda:** novos blocos (`arquivo`, `pasta`, `fragmento`), campos `arquivo`/`ordem` (e metadados de dialeto) nos blocos de conteúdo, projeções de árvore/código, segmentador sem perda, serializadores de fonte, assets genéricos referenciados, exportação por recomposição, adaptação do modo compilado, schema/validador e integração com o Y.Doc.

### 8.2 Contrato de dados sugerido

```text
projeto.ndjson
  cabeçalho: extrasCabecalho.latexProjeto = {
    principal, modoImportacao, origemZip?, versaoModelo?
  }
  blocos:
    arquivo   { caminho, classe, mime, editavel, asset?, encoding? }
    pasta     { caminho }
    fragmento { texto, visivel, linguagem? }        // topo: arquivo, ordem
    documento { dados do tipo atual }               // topo: arquivo, ordem, dialetoFonte?
assets: blobs no armazenamento de assets, referenciados por id em blocos
```

```ts
// Ilustrativo, não é código final
interface BlocoArquivo {
  tipo: 'arquivo'; caminho: string; classe: string; mime: string;
  editavel: boolean; asset?: string; encoding?: string;
}
interface BlocoFragmento {
  tipo: 'fragmento'; arquivo: string; ordem: number;
  dados: { texto: string; visivel: boolean; linguagem?: string };
}
interface BlocoDocumento {
  // tipo existente (paragrafo, capitulo, figura, ...)
  arquivo?: string; ordem?: number;
  dialetoFonte?: string;
  dados: Record<string, unknown>;
}
```

- **`ordem`:** inteiro único dentro do arquivo; a projeção de código concatena em ordem crescente. Blocos sem `arquivo` (projetos legados sem blocos de arquivo) continuam sem projeção de arquivo ou recebem uma projeção sintética compatível.
- **`visivel`:** só decide se o fragmento aparece na folha como literal; não altera a projeção de código/exportação. `false` para preâmbulo/includes/estilos.
- **`dialetoFonte`:** necessário para blocos semânticos importados cuja forma original difere do dialeto padrão; novos blocos usam o padrão. É um metadado do bloco, não um arquivo ou segundo conteúdo.
- **`modoImportacao`:** informativo; não altera o tipo do projeto nem a forma de abrir/salvar.
- **`principal`:** caminho; substitui `ARQUIVO_PRINCIPAL` fixo. `ARQUIVO_BIB` fixo deixa de ser regra: os `.bib` são arquivos/blocos como quaisquer outros; `referencias.bib` só é gerado para o pacote Artbook quando aplicável.
- **Taxonomia de tipos:** os novos tipos precisam entrar no catálogo/registry (ou, se forem internos, numa camada de tipos que o registry ignora) e no schema gerado do CLI, que hoje lista tipos permitidos. O `additionalProperties: false` do cabeçalho e dos blocos também precisa contemplar `arquivo`, `ordem` e `dialetoFonte` — a mesma injeção que foi feita para `_papel`/`_grupo`. A versão do NDJSON pode subir; projetos antigos precisam continuar abrindo.

### 8.3 O que é só UI e o que é modelo

| Entrega | Camada |
|---|---|
| Aba Arquivos, ícones, filtro, árvore ARIA, estados, foco, responsividade, abas de editor, visualizador, gaveta de problemas, barra de status, direção visual | UI |
| Abrir imagem/PDF do bloco de arquivo e visualizador em aba/modal | UI + asset genérico |
| Blocos `arquivo`/`pasta`/`fragmento`, campos `arquivo`/`ordem`/dialeto | Modelo/NDJSON |
| Segmentador sem perda, serializadores de fonte, reconciliação de ids | Parser + modelo |
| Projeção de árvore, projeção de código, encadeamento de includes | Modelo/UI |
| Assets genéricos para PDFs/imagens/fontes; prévias derivadas | Infraestrutura/backend |
| Exportação .zip por recomposição; pacote Artbook separado | Exportação |
| Modo “páginas compiladas” gerando blocos posicionais no mesmo NDJSON | Importação/parser |
| Y.Doc/pacote/histórico com os novos blocos e assets | Colaboração/CRDT |

### 8.4 Persistência, assets e desempenho

- **Um arquivo de estado:** `projeto.ndjson`; assets apenas binários referenciados por id. O servidor/pasta local continuam guardando o projeto como hoje, sem API de arquivos-texto. O endpoint de imagens atual precisa ser generalizado (ou substituído por um de assets) para aceitar PDFs, fontes e outros binários, mantendo limites e tipos; as prévias continuam sendo assets derivados.
- **Tamanho:** o NDJSON cresce porque contém o texto dos arquivos. Limites e compactação entram no plano: teto por arquivo textual (ex.: 2 MB) e total. Acima do teto, o arquivo continua em blocos/fragmentos (somente leitura no editor) ou a importação é recusada — nunca vai para um asset de texto. Medir com os ZIPs reais e limitar. O salvamento/undo também carrega esse texto: snapshots ficam maiores; o histórico precisa ser revisto (F4 para revisões completas, mas o undo básico da F2 já deve ser viável).
- **Desempenho:** a segmentação é por arquivo, nunca do ZIP inteiro a cada tecla. Reanalisar includes só quando o arquivo principal/um include muda; cachear a projeção de código/árvore. Usar worker para parser/segmentador. A folha não deve reprojetar por causa de um clique na árvore; a árvore não deve reprojetar a folha.
- **Assets:** guardar por hash/id e contar referências para não apagar asset usado por outra figura/arquivo; limpar órfãos em segundo plano. O asset original de PDF/imagem é o que o visualizador e o export fiel usam; a prévia é descartável.
- **Histórico/undo:** uma verdade pede um histórico principal de blocos (com assets referenciados); o editor de código não pode ter um histórico que produza um estado diferente dos blocos. Integrar o CodeMirror ao fluxo de checkpoints é trabalho de F2; revisões completas e pacotes entram em F4.

### 8.5 Segurança

- Nada do ZIP é executado. Assets nunca são executados; SVG é imagem, PDF via pdf.js, nada de `innerHTML` com conteúdo de arquivo. Textos de fonte são exibidos como texto no editor.
- A exportação reconstrói nomes/caminhos a partir dos blocos; validar caminhos de novo no empacotamento (sem `..`, sem absoluto, sem `\`, sem NUL). O leitor de ZIP mantém as verificações existentes (symlink, criptografia, bomba, duplicatas).
- Se um dia houver “Compilar o fonte original”, isso executa macros/pacotes do usuário e precisa de um motor restrito; não é requisito desta proposta.

### 8.6 Coordenação e o que não fazer

- `parser.mts`/`macros.mts`/`ambientes.mts` e `persistencia.mts` têm frentes ativas; o segmentador e a projeção de código devem ser consumidos por elas via contrato, sem duplicar parsers. O contrato de faixas/campos e reanálise por arquivo é ponto de integração.
- **Não criar** um armazenamento de arquivos como verdade, um manifesto de arquivos em `extrasCabecalho` fora dos blocos, um “tipo de projeto” para importados, nem um segundo histórico de redação.
- **Alterar** a dependência de marcadores `% meutemplate:bloco`: o caminho novo dispensa marcadores; a compatibilidade com projetos antigos que ainda os usam precisa de plano (manter a projeção antiga durante a migração ou migrar os projetos). O ideal é que a projeção por blocos substitua os marcadores também nos projetos atuais.
- O modo compilado atual baseado em linhas do PDF não pode continuar gerando texto canônico desconectado da fonte. Adaptá-lo ou oferecer o fallback de exibir o PDF compilado como asset é parte do trabalho de importação.

## 9. Plano em fases

Tudo continua no **mesmo NDJSON**, sem criar um tipo de projeto. As fases abaixo entregam primeiro a estrutura fiel e a leitura; depois a edição real por arquivo e a sincronização; por fim as conveniências e a colaboração/compilação.

### F0 — Alinhamento e prova de arquitetura (1–3 dias)

- Fechar as decisões que bloqueiam o modelo (§ 11): visibilidade de fragmentos, comportamento do modo compilado, dialetos, limites e ponto de clique.
- Provar o **contrato de segmentação** em pelo menos um `.tex` real do UCD e um sintético: dado o texto, produzir blocos cuja concatenação é idêntica; o parser fornece faixas/campos e o serializador de fonte fecha o round-trip. Se a taxa de promoção for baixa, medir e decidir o fallback (mais fragmentos, folha menos rica) antes de implementar a UI.
- Provar a projeção de árvore e de código a partir de blocos sem arquivo paralelo, e o export por recomposição.
- **Aceite:** contrato registrado; protótipo de segmentação/round-trip para um arquivo com preâmbulo, capítulo e figura; nenhum armazenamento paralelo de arquivos; nenhum código de produção alterado sem plano de integração.

### F1 — Decompor o ZIP em blocos, árvore fiel, visualizador e exportação

**Objetivo:** o ZIP inteiro vira NDJSON; o usuário vê e abre a estrutura original; o export recompõe os arquivos. O `.tex` ainda é exibido em leitura (a edição entra na F2).

- Novos blocos (`arquivo`, `pasta`, `fragmento`) e campos `arquivo`/`ordem` nos blocos de conteúdo; registro/schema/validador atualizados; `principal` no cabeçalho.
- Importação (modo semântico) grava todos os arquivos, pastas e assets binários; textos viram blocos semânticos + fragmentos com round-trip; o modo “manter páginas compiladas” continua escolhível e grava blocos no mesmo NDJSON (a garantia de fonte para posicionais é critério da F2).
- Armazenamento genérico de assets (imagens, PDFs, fontes, binários), com prévias derivadas; nenhum texto-fonte em asset.
- UI: aba **Arquivos** (árvore fiel, ícones, filtro, contagem, principal, fora do documento, pastas), abas para imagem/PDF, visualizador em aba e modal com clique único, gaveta de Problemas (leitura), retirada da árvore/Contorno do painel de código.
- **Baixar projeto (.zip)** reconstruído dos blocos já na F1.
- **Aceite:**
  - os três ZIPs reais mostram 13 / 39 / 78 arquivos e 0 / 4 / 10 pastas; todos os `.tex` e não-`.tex` aparecem, inclusive os que hoje são ignorados (`Images/`, 12 `.tex` do UNIP, 3 capas alternativas do UCD, `docs/` e `samples/`);
  - a projeção de cada `.tex` (somente leitura na F1) é idêntica ao arquivo do ZIP; a de `.bib`/`.sty`/`.cls`/outros textos é reconstruída por blocos/fragmentos;
  - exportar sem editar devolve um ZIP com os mesmos arquivos, caminhos e bytes (incluindo PDFs/imagens originais e pastas vazias), sem marcadores e sem artefatos extras;
  - PDFs/imagens de qualquer arquivo abrem no visualizador a partir do asset do bloco; um clique na árvore abre a aba; um clique na figura da folha abre o modal;
  - projetos existentes sem blocos novos continuam abrindo, com suas projeções atuais;
  - a 390 px a interface não espreme árvore/editor em 42%; a árvore e o visualizador são usáveis em painel único.
- **Testes:** puros (estrutura de blocos, projeção de árvore/código, round-trip, exportação por bytes/hash, assets); navegador (importação de fixture/ZIP real, árvore, contagens, visualizador, modal/foco/Esc, PDF, responsivo); regressão dos testes de LaTeX e do exemplo.

### F2 — Edição por arquivo e sincronização nos dois sentidos

**Objetivo:** todos os `.tex` — e os textos acordados — são editáveis; código e folha são projeções vivas dos mesmos blocos.

- Projeção de código por `arquivo`+`ordem`; CodeMirror sem marcadores; abas; salvar/reabrir.
- Segmentador operante na edição: salvar código re-segmenta o arquivo; editar a folha altera blocos semânticos e reprojeta o código; serializadores/dialetos de fonte; reconciliação de ids.
- Integração de histórico/undo: um histórico de blocos é a verdade; Ctrl/⌘+Z no editor e no topo não podem divergir; CodeMirror integrado ao mesmo fluxo.
- Trocar principal; incluir/retirar arquivos do documento pelo projeto; problemas e outline com origem na projeção do arquivo.
- **Modo compilado** adaptado: blocos posicionais com fonte reconstruível; se a associação posição→fonte não for viável para um trecho, o contrato escolhido em § 11 (fragmento + página aproximada, ou PDF compilado como asset de visualização) é aplicado. Em qualquer caso, o tipo de projeto continua o mesmo.
- **Aceite:**
  - todos os `.tex` do ZIP, inclusive os fora do principal, abrem em aba, editam, salvam e recarregam com o texto alterado; os `.bib`/`.sty`/textos acordados idem;
  - editar um capítulo no código reflete a folha (ou mostra “folha desatualizada”), sem perder o texto salvo;
  - editar um título/parágrafo/legenda na folha altera a projeção do `.tex` correspondente; comandos fora do bloco semântico permanecem idênticos;
  - inserir/mover/apagar bloco na folha muda a projeção do código de forma determinística, sem duplicar ou apagar fragmentos;
  - importar→exportar continua byte a byte; depois de editar, somente os blocos tocados mudam, com diff verificado;
  - problemas apontam para `Chapters/chapter01.tex · linha N` (linha da projeção), não para um `main.tex` expandido;
  - projetos existentes não regridem; o modo compilado grava e reabre no mesmo NDJSON.
- **Testes:** unitários de segmentação/reconciliação/ida e volta, serializadores/dialetos, projeção de código, undo; navegador de edição+tabs+salvar+reabrir+exportar; concorrência código×folha; troca de principal; modo compilado.

### F3 — Operações de arquivo e conveniências

- Criar/renomear/mover/excluir (blocos de arquivo/pasta, referências, assets órfãos, confirmação/undo), upload/arrastar-e-soltar, ordenar, menus de contexto.
- Busca no projeto, “abrir rapidamente”, autocomplete de comandos/chaves/refs/bibliografia no CodeMirror, contagem de palavras, seletor de layout, atalhos, auditoria de acessibilidade.
- Acabamento responsivo, densidade, estados e microinterações; miniaturas no hover se valerem o custo.
- **Aceite:** renomear `capitulos/01.tex` atualiza referências reconhecidas pela projeção; colisões/caminhos inválidos rejeitados; busca/substituição com confirmação; autocomplete em `\cite`/`\ref`; mobile com uma pane por vez; teclado completo; auditoria de acessibilidade.

### F4 — Colaboração, histórico e compilação

- Estender o Y.Doc e o pacote `.artbook` aos novos blocos (`arquivo`, `pasta`, `fragmento`) e aos assets referenciados; transporte de blobs e histórico que inclua fontes/referências.
- Revisões de projeto e pacotes restauram o NDJSON inteiro (árvore, código, folha) e assets referenciados; enquanto isso não existir, colaboração com assets/fontes deve ser bloqueada com aviso.
- “Compilar” o LaTeX original no navegador com painel de log; PDF do projeto original; segurança e limites.
- **Aceite:** dois clientes editam o mesmo `.tex` e veem o mesmo NDJSON; revisão restaura blocos e assets juntos; pacote exporta/importa; compilação com log e `arquivo:linha` clicável.

### Testes e verificação, em resumo

- **Puros (Node):** segmentação sem perda (texto original → blocos → projeção = original), serializadores/dialetos, promoção/rebaixamento de blocos, projeções de árvore/código, encadeamento de includes, export/round-trip por hash, assets referenciados, operações de arquivo.
- **Navegador (Playwright/Chromium):** importar ZIP real (Tufte/UNIP/UCD), árvore/contagens, abrir `.tex`/`.bib`, editar, salvar, recarregar, abas, visualizador imagem/PDF, modal/um clique, problemas/ir para linha, trocar principal, baixar e comparar ZIP, responsivo em 1440/1024/768/390; teclado/acessibilidade.
- **Não versionar os ZIPs de `Downloads`**: usá-los como aceite local; fixtures sintéticos no repositório.
- **Regressão:** `latex/latex.test.mjs`, `corpus.test.mjs`, `arquivos.test.mjs`, testes do exemplo e do painel; build/typecheck quando a implementação começar.

## 10. Riscos e mitigação

| Risco | Probabilidade / impacto | Mitigação |
|---|---|---|
| Segmentação não conseguir preservar o texto (serializador não reproduz o trecho) | Alta / alto | Promover só o que reproduz exatamente; medir taxa na F0; fragmentos extras; nunca descartar comandos; testes de round-trip por bytes |
| Código e folha divergirem por bug de projeção | Média / alto | Uma única lista de blocos; serializadores puros; reprojetar das mesmas fontes; testes golden/code-sheet round-trip; estado “folha desatualizada” em vez de sobrescrever |
| Parser/segmentador não dar conta de dialetos e reanálise | Média / alto | Contrato com a frente do parser; começar com dialetos suportados; fragmentos para o resto; F0 antes da UI |
| Modo “páginas compiladas” não conseguir amarrar PDF ao fonte | Média / alto | Tratar PDF como medição, não conteúdo; fallback definido em § 11 (página aproximada ou PDF como asset visual); testes com UCD/Tufte |
| NDJSON grande demais / undo e histórico pesados | Média / alto | Teto de texto por arquivo; medir arquivos reais; assets fora do JSON; otimizar snapshots; histórico de blocos em vez de duplicar textos |
| Assets genéricos ampliarem superfície de segurança/armazenamento | Média / médio | Validar tipos/limites, conteinar PDFs/imagens, sem execução, limpeza de órfãos, contagem de referências |
| Schema/CLI/Yjs não reconhecerem os novos blocos/campos | Média / alto | Atualizar registry/schema/CLI; bump/migração; testes de projeto legado; não publicar pacote que o CLI recuse |
| Projetos antigos e marcadores | Média / médio | Preservar leitura legada; plano de migração; não simular recuperação de arquivos perdidos; reimportar |
| UX: blocos “LaTeX preservado” feios ou pouco editáveis na folha | Média / médio | Mostrar com rótulo claro; foco no código; promover o máximo possível; medir cobertura; opção de exibir/ocultar |
| Um clique no visualizador conflitar com selecionar figura para editar | Média / baixo | Clique na legenda/moldura, botão “Editar figura” e preferência; teste de usabilidade |
| Escopo virar IDE LaTeX completo / compilação adiada | Alta / médio | Fases e critérios; compilar/colaborar em F4; não rotular “Recompilar” o que é projeção |

## 11. Perguntas abertas para o usuário

**Bloqueiam F1/F2**

1. **Fragmentos visíveis:** trechos de conteúdo que não viram bloco semântico devem aparecer na folha como “LaTeX preservado” somente leitura (recomendado para partes do corpo) ou ficar apenas no código, enquanto preâmbulo/includes ficam sempre ocultos?
2. **Modo páginas compiladas:** você confirma que os blocos posicionais devem continuar carregando uma fonte reconstruível (recomendado, sem segunda verdade), aceitando que a paginação compilada fique desatualizada depois de editar até recompilar? Ou aceita, como fallback, mostrar o PDF compilado como um asset de visualização enquanto a edição é feita nos blocos semânticos?
3. **Serialização depois de editar:** ao editar um bloco semântico, ele pode ser reserializado no dialeto padrão (o texto daquele bloco deixa de ser idêntico ao original, embora os demais permaneçam)? Ou toda edição precisa manter exatamente a forma original (o que exigiria mais fragmentos e menos blocos semânticos)?
4. **Quais arquivos ganham blocos semânticos:** `.tex` é obrigatório; `.bib` deve virar blocos semânticos de referência (quando a serialização bater) ou só fragmentos? `.sty/.cls` e textos auxiliares ficam como fragmentos?
5. **Um clique na figura da folha:** abrir o visualizador (recomendado e alinhado ao pedido) e deixar a seleção da figura para legenda/moldura/botão “Editar figura”? Ou você prefere um modo “selecionar bloco” na folha?
6. **Fragmentos editáveis na folha?** A folha deve poder editar apenas blocos semânticos (fragmentos só no código), ou você espera editar texto dentro de fragmentos pela folha também?
7. **Limites:** qual teto de texto por arquivo (ex.: 2 MB) e teto total do NDJSON você aceita? Acima disso, o arquivo fica somente leitura no editor (continuando em blocos) ou a importação é recusada; o que prefere?
8. **Assets de todos os binários:** guardar todos os PDFs/imagens/fontes do ZIP (inclusive exemplos e anexos grandes) para a árvore/visualizador/export, ou só os relevantes para o documento e a árvore imediata? (Recomendado: todos, com limites.)

**Afetam F3/F4**

9. **Operações de arquivo:** ao renomear/mover, atualizar automaticamente referências reconhecidas (mostrando o que mudou) ou só avisar? Quer lixeira/desfazer?
10. **Novos arquivos:** devem ser incluídos automaticamente no principal ou ficar “fora do documento” até você incluir?
11. **Principal:** permitir qualquer `.tex` completo, mesmo fora da raiz, com aviso?
12. **Undo:** você aceita um histórico único de documento (código e folha se desfazem juntos) em vez de um “desfazer do editor” separado do “desfazer da folha”?
13. **Compilar/log e colaboração:** são prioridade neste ciclo ou podem ir para F4?
14. **Contagem de palavras:** contar pela projeção de código do principal+includes (mais parecido com Overleaf) ou pela folha? Excluir comandos, matemática e referências?
15. **Lixo de sistema:** mostrar `__MACOSX/`, `.DS_Store`, `.latexmkrc` e pastas de exemplos, ou oferecer filtro “ocultar arquivos de sistema” (padrão ocultar)?
16. **Visualização:** PNG/JPEG/SVG/PDF bastam, ou precisa de EPS/TIFF/Office? PDFs multi-página: navegação por página é suficiente?

## 12. Roteiro de vídeos para o usuário

Se puder gravar, três vídeos curtos resolvem as dúvidas; narre o que faz e por quê. Não precisa editar.

**Vídeo 1 — “Isto é familiar para mim no Overleaf” (3–5 min)**
1. Abra um projeto com várias pastas. Mostre a árvore; abra uma pasta e um `.tex`; mostre abas; clique numa imagem/PDF e diga o que espera ver.
2. Crie arquivo/pasta; renomeie; arraste; teste upload; defina outro arquivo como principal.
3. Mostre o que considera essencial: clicar numa figura, ir ao código, baixar o projeto, buscar no arquivo/projeto, contar palavras, ver log. Diga o que usa de verdade e o que é só hábito.

**Vídeo 2 — “O que acontece hoje no meu template” (2–3 min)**
1. Importe o ZIP que costuma usar e mostre a árvore que aparece e o que faltou.
2. Tente clicar numa figura/arquivo e mostre o que não abre. Mostre um problema apontando para `main.tex` e diga se a linha corresponde ao arquivo original.
3. Edite um capítulo no código, salve/recarregue e diga se era o esperado; mostre o que a folha faz.

**Vídeo 3 — “O que eu quero que aconteça” (2–3 min)**
1. Percorra o ZIP real e a estrutura que deveria aparecer. Diga quais arquivos você realmente edita e quais só quer visualizar/baixar.
2. Mostre como você usaria a folha e o código juntos: o que esperaria editar na folha, o que esperaria editar no código, e como esperaria que um refletisse o outro.
3. Diga o que “respeitar a estrutura original” significa no download, e se “manter páginas compiladas” deve continuar sendo uma opção de importação com comportamento igual ao de hoje.
4. Se tiver um projeto em que o Overleaf funciona bem e o nosso falha, importe-o e mostre a diferença lado a lado.

## 13. Anexos

### A. Evidências dos ZIPs reais (2026-12-19)

- Análise feita com o importador atual (`analisarProjetoLatex`, Node v24.12.0) sobre os três ZIPs em `/home/nuwell/Downloads`.
- `A_Tufte_Style_Book_with_VDQI_Title_and_Contents_Page.zip`: 13 arquivos, 0 pastas, 1 `.tex` (1.244 linhas), 1 `.bib`, 11 `.pdf`; 13 usados, 0 ignorados; 11 assets (todos PDF, convertidos para PNG na importação atual).
- `Modelo_Unip_v2.zip`: 39 arquivos, 4 pastas (`Chapters`, `Images`, `Pre_textual`, `Pos_textual`), 24 `.tex`, 5 `.jpg`, 7 `.pdf`, 1 `.bib`, 1 `.sty`, 1 `.bst`. Dois candidatos a principal (`UNIP.tex` e `Pos_textual/buildBBLfile.tex`). Com `UNIP.tex`: 14 usados (12 `.tex`, 1 `.sty`, 1 `.bib`), 25 ignorados (12 `.tex`, 5 `.jpg`, 7 `.pdf`, 1 `.bst`); 0 assets. Entre os ignorados: `Chapters/chapter04–07.tex`, `Pos_textual/appendixA–C.tex` e outros.
- `UCD_PhD_Thesis_Template.zip`: 78 arquivos, 10 pastas, 30 `.tex`, 2 `.bib`, 17 `.pdf`, 12 `.png`, 4 `.jpg`, 1 `.sty`, 1 `.ldf`, 4 `.md`, 3 sem extensão, 1 `.py`, 3 `.sh`; principal `UCDThesis.tex`; 36 usados do ZIP + 1 `.tikz` gerado; 42 ignorados (3 `.tex` de capa alternativos, 16 `.pdf`, 11 `.png`, 4 `.md`, 1 `.ldf` etc.); 7 assets (6 originais + 1 TikZ).
- App rodando em `http://127.0.0.1:5273` com o exemplo “TG ITA”: a 1500 × 950 o painel LaTeX ocupa ~400 px (árvore 172 px + editor); a 390 × 844 a árvore ficou com 99,9 px e o editor com 138,0 px de altura, dentro da faixa superior de 42%.
- O anexo do usuário mostra o caso importado: apenas `main.tex` na árvore e “Problemas” com “Chave inexistente…” em `main.tex · linha 3010`. No ZIP de Tufte usado nesta auditoria, o `main.tex` original tem 1.244 linhas; o que é compatível com a linha 3010 vir do `.tex` gerado/expandido com os includes, não do arquivo original.

### B. Contrato de tipos sugerido (ilustrativo, não é código final)

```ts
type ClasseArquivo = 'tex' | 'bib' | 'estilo' | 'imagem' | 'pdf' | 'texto' | 'outro';
interface BlocoArquivo {
  tipo: 'arquivo';
  dados: { caminho: string; classe: ClasseArquivo; mime: string;
           editavel: boolean; asset?: string; encoding?: string };
}
interface BlocoPasta {
  tipo: 'pasta';
  dados: { caminho: string };
}
interface BlocoFragmento {
  tipo: 'fragmento'; arquivo: string; ordem: number;
  dados: { texto: string; visivel: boolean; linguagem?: string };
}
interface BlocoDocumento {
  tipo: string;                  // tipos semânticos existentes
  arquivo?: string; ordem?: number; dialetoFonte?: string;
  dados: Record<string, unknown>;
}
// Projeção de código: para arquivo F,
// concatenar serializarFonte(b) dos blocos de conteúdo com `arquivo` = F, por `ordem`.
// serializarFonte(fragmento) = dados.texto (literal)
// serializarFonte(blocoDocumento) = serializador do tipo + dialetoFonte
```

### C. Evidências de código (estado atual)

- [`frontend/src/latex/arquivos.mts`](../../frontend/src/latex/arquivos.mts): `ARQUIVO_PRINCIPAL`/`ARQUIVO_BIB` fixos; `arquivoDoBloco` só aceita `.tex`/`.bib`; `nosDoProjeto` deriva de blocos/extras; `texDoArquivo` gera o `.tex` com marcadores.
- [`frontend/src/ui/modo-latex-painel.ts`](../../frontend/src/ui/modo-latex-painel.ts): árvore a partir de `nosDoProjeto`; criação via `prompt`; `caminhoAtual` único; `indexar` + listas de Problemas/Contorno; sem visualizador; sincronização por marcadores.
- [`frontend/src/latex/projeto.mts`](../../frontend/src/latex/projeto.mts), [`blocos.mts`](../../frontend/src/latex/blocos.mts): importação e `origensBlocos`; `apontarImagens` troca caminho por URL; `assets` só na prévia.
- [`frontend/src/ui/importar-latex-imagens.mts`](../../frontend/src/ui/importar-latex-imagens.mts): rasteriza SVG/PDF/TikZ e guarda `imagens/<hash>`; [`frontend/src/ui/inspetor-imagem.ts`](../../frontend/src/ui/inspetor-imagem.ts): só cartão com “Ver original”.
- [`frontend/src/latex/imagens.mts`](../../frontend/src/latex/imagens.mts): `resolverImagens`, `PASTA_TIKZ`, caminhos sintetizados; [`frontend/src/latex/zip.mts`](../../frontend/src/latex/zip.mts): validação e entradas (diretórios existem em `listarEntradasZip`, mas são descartados em `extrairArquivosZip`).
- [`backend/serve.py`](../../backend/serve.py): `_exportar_pacote` gera `capitulo.tex`/README/classe e só imagens usadas; [`frontend/src/cola/doc.ts`](../../frontend/src/cola/doc.ts): Y.Doc só com `meta`/`blocos`; [`frontend/src/cola/pacote.mts`](../../frontend/src/cola/pacote.mts): transporte do Y.Doc.
- [`frontend/css/bancada.css`](../../frontend/css/bancada.css): grade do modo, árvore 172 px, regras mobile de 42%; [`frontend/svelte/src/motor/inspetorEsquerdo.ts`](../../frontend/svelte/src/motor/inspetorEsquerdo.ts): abas/ícones do painel esquerdo.
- [`frontend/src/ui/latex-cm.ts`](../../frontend/src/ui/latex-cm.ts): CodeMirror com busca, ir para linha, comentário, dobras, marcadores e widget de préâmbulo; [`frontend/src/ui/latex-completar.mts`](../../frontend/src/ui/latex-completar.mts): catálogo de comandos/chaves já usado na folha.

### D. Referências externas consultadas

- Overleaf — [Redesigned editor](https://docs.overleaf.com/getting-started/how-do-i-use-overleaf/redesigned-overleaf-editor) (barra esquerda, barra superior, logs ao lado de Recompile).
- Overleaf — [Editor & PDF layout and sizing](https://docs.overleaf.com/navigating-in-the-editor/working-with-the-pdf-viewer/editor-and-pdf-layout-and-sizing) (abas, abas de pré-visualização, Split/Editor only/PDF only).
- Overleaf — [Selecting and managing files](https://docs.overleaf.com/navigating-in-the-editor/selecting-and-managing-files) (File Outline abaixo da árvore, só do arquivo aberto; ordenação).
- Overleaf — [The Main document](https://docs.overleaf.com/getting-started/recompiling-your-project/the-main-document) (definir principal pelo menu de três pontos; principal na raiz).
- Overleaf — [Uploading files to a project](https://docs.overleaf.com/managing-projects-and-files/adding-files-to-a-project/uploading-files-to-a-project) e [Uploading images](https://docs.overleaf.com/writing-and-editing/inserting-images/uploading-images) (upload, arrastar-e-soltar, preservar hierarquia de pastas).
- Overleaf — [Keyboard shortcuts](https://docs.overleaf.com/navigating-in-the-editor/keyboard-shortcuts) (Ctrl+F, Ctrl+Shift+L, Ctrl+Espaço, etc.).
- Overleaf — [Searching within a project](https://docs.overleaf.com/navigating-in-the-editor/searching-within-a-project) (busca/substituição no arquivo e busca em todo o projeto; limite de 2 MB).
- Overleaf — [History and versioning](https://docs.overleaf.com/writing-and-editing/history-and-versioning) e [Using Word Count](https://docs.overleaf.com/writing-and-editing/using-word-count).
- W3C — [ARIA Authoring Practices: Tree View Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/) (papéis, teclado e expansão).
- Mozilla — [PDF.js](https://mozilla.github.io/pdf.js/) (renderização de PDF no navegador; já usado no repositório via `pdfjs-dist`).

---

*Documento de especificação/design. As referências a arquivos de código apontam para o estado do repositório em 2026-12-19; nenhuma alteração de produção foi feita nesta entrega.*
