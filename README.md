# Meu Template — editor acadêmico com templates

Editor de TCC e trabalhos acadêmicos para **meutemplate.com.br**, com templates
prontos: **Artbook** (livro em duas colunas), **TG ITA**, **TCC UNIP**,
**Tese ITA** (pós-graduação) e **Tese UNIFESP**.

Software livre sob **AGPL-3.0** (`LICENSE`); marca em `TRADEMARK.md`; como
contribuir em `CONTRIBUTING.md`. A divisão entre o editor (aberto) e o produto
hospedado (proprietário) está em
[`docs/arquitetura/PLANO-OPEN-CORE.md`](docs/arquitetura/PLANO-OPEN-CORE.md).

**Exercícios, material do aluno/professor, resposta impressa e diagramas por
JSON:** o guia de uso é
[`docs/guias/GUIA-RECURSOS-EXERCICIOS-DIAGRAMAS.md`](docs/guias/GUIA-RECURSOS-EXERCICIOS-DIAGRAMAS.md).

Página web que monta o livro **na tela, com a mesma geometria e a mesma
tipografia do `artbook.cls`**: papel de 176×240mm, grade de duas colunas,
fólio de spread, notas de rodapé com badge mostarda e cartão de código em
degradê. O texto é escrito **na própria folha**: clique no parágrafo, no título,
na nota da margem e digite. A folha é desenhada (e paginada) pelo próprio
JavaScript.

Este repositório contém o frontend, a API e o sinalizador de colaboração. O
editor atual fica em `frontend/`; o inicializador integrado fica em
`scripts/abrir.sh`. As instruções antigas deste README ainda mencionam a
estrutura `web/` de onde este documento foi copiado; use os caminhos atuais
abaixo para iniciar a aplicação. Para detalhes sobre o frontend, consulte
[`frontend/README.md`](frontend/README.md).

## Como abrir

```sh
./scripts/abrir.sh              # sobe API, editor e colaboração e abre o navegador
./scripts/abrir.sh 9000         # usa a porta 9000 para a API
./scripts/abrir.sh --sem-abrir  # só sobe; imprime o endereço
```

## Apresentação das páginas

O menu **Documento → Formato da página** troca a visualização entre **Artbook**,
**TG ITA**, **TCC UNIP**, **Tese ITA** e **Tese UNIFESP**.
Projetos antigos abrem em Artbook; a opção escolhida é salva com o projeto e
pode ser desfeita/refeita. TG ITA, Tese ITA e Tese UNIFESP usam A4 e composição
de texto em uma coluna; o TCC UNIP também.
Seu catálogo e a base CSS para perfis institucionais ficam em
`src/perfis/documento.mts` e `css/academico.css`; para incluir outra instituição,
adicione um perfil ao catálogo e um CSS próprio em `css/`.

Cada CSS de perfil cita, linha por linha, a fonte de cada medida — a classe
LaTeX, a norma ou a página do PDF oficial que a sustenta. Os modelos usados para
medir e o conferidor que compara o CSS com eles estão em
`testes/mockup-tcc/` (material local, fora do repositório publicado):

```sh
python3 testes/mockup-tcc/conferir-perfis.py         # CSS do perfil × PDF do modelo
python3 testes/mockup-tcc/provar-perfis-editor.py    # o editor carrega e aplica (precisa do `npm run dev`)
```

**Tese ITA** é a pós-graduação do ITA (dissertação, tese e qualificação), a
partir da `ita.cls` — Computer Modern, margens 30/20 mm e fólio no cabeçalho.
Gera folha de rosto com a natureza do trabalho e a banca, verso com a ficha
catalográfica, resumos, listas e sumário. Não confundir com o TG ITA, que é a
graduação (Times New Roman, margens 25/20, capa emoldurada). **Tese UNIFESP** segue as *Normas para formatação de
dissertações e teses* da Biblioteca do Campus São Paulo: Arial 12, margens
30/20 mm, seção primária em caixa alta que começa em página nova, resumo e
abstract **estruturados**, declaração obrigatória de uso de IA generativa e
folha de identificação (a numeração romana começa nela, em "iii").
Tem bloco pré-textual próprio, `pretextuais-unifesp`.

Essa troca muda a apresentação no editor e a impressão do navegador. A
exportação do pacote LaTeX continua seguindo o formato Artbook nesta etapa.

No perfil TG ITA, figuras, tabelas e equações seguem a seção 4.4 do
`mockup-tcc/Trabalhos_de_graduacao/4.Modelo_TG.pdf`: figuras recebem
identificação e título abaixo da imagem; tabelas recebem identificação e título
acima da grade. Figuras e dados de tabelas podem informar a fonte na legenda;
o crédito padrão de produção própria não é impresso. Figuras, tabelas e
equações são numeradas por capítulo (`4.1`, por exemplo), e todas as equações
exibem o número entre parênteses alinhado à direita.

Ao trocar Artbook por TG ITA, as pranchas passam a figuras compostas no fluxo
do texto: todas as imagens recebem identificação `(a)`, `(b)`, etc., com suas
descrições e fontes na legenda abaixo. A composição recebe um único número
de figura e uma única entrada na lista de figuras; etiquetas das partes
resolvem, por exemplo, `4.1(a)`. Códigos entram como programas no fluxo, inclusive
os que estavam ocultos em modelos de grade, mosaico ou dobra. As imagens são
exibidas inteiras, sem sangria nem recorte; composições grandes continuam na
página seguinte com a mesma numeração. O título da composição e as descrições
das partes continuam editáveis. TG ITA não oferece modelos de prancha na paleta
ou no inspetor; voltar para Artbook restaura a disposição original.

A [NBR 14724:2024, seção 5.8](https://www.ccs.ufpb.br/coordfarm/wp-content/uploads/sites/21/sites/454/2026/03/ABNT_NBR_14724_2024-1.pdf)
orienta a identificação e as informações explicativas das ilustrações, mas não
define nessa seção a sequência `(a)`, `(b)` para subfiguras. Adotamos essa
convenção para identificar as partes e explicá-las na legenda, conforme a
orientação do [guia da FMUSP, seção 7.3](https://fm.usp.br/biblioteca/conteudo/biblioteca_244_manual_completo_2012.pdf).
A posição abaixo e a dispensa de autocitação seguem a seção 4.4 do modelo
TG ITA local, que registra sua diferença em relação à ABNT atual.

**O corpo e os vãos de título do TG ITA saem do próprio modelo.** O modelo
(`mockup-tcc/Trabalhos_de_graduacao/4.Modelo_TG.pdf`, seção 4.2) diz "Times New
Roman, tamanho 12 para o texto e 10 para citações longas" e "o espaço entrelinhas
é de 1,5 linhas" — que em Times 12 é 20,7pt, exatamente o `--entrelinha` do
`academico.css` (medido no PDF, linha a linha: 20,66pt de passo). Os títulos não
têm regra escrita no material do ITA, então os vãos foram medidos de tinta a
tinta na página 24 do modelo e valem no editor por uma tabela própria
(`src/perfis/espacos-academico.mjs`), porque a do livro (`blocks/registry.js`) é
a do artbook, com corpo de 10pt: o texto → título de seção tem 14,7mm, o título
→ texto 15,7mm e o título de capítulo → seção 17,8mm. Quem prova é
`testes/retrato-app.py --conferir-espacos`, que carrega o texto exato daquela
página e mede as faixas de tinta na folha desenhada.

> **De onde vêm esses números, agora que os modelos saíram do repositório.** Os
> documentos normativos do ITA e da UNIP (`mockup-tcc/`) foram removidos por
> serem **material de terceiros** — implementar o formato de uma norma é normal,
> redistribuir o PDF da instituição não é. As medidas acima já foram feitas e
> estão registradas no código e nos testes, mas **não são mais reproduzíveis a
> partir do repositório**: para remedir, é preciso obter o modelo de novo
> (o `4.Modelo_TG.pdf`, seção 4.2 e página 24, e o `skill.md` que registrava os
> conflitos). Se você citar um número de fidelidade do TG ITA, cite também a
> seção do modelo — o arquivo não está mais aqui.

No perfil TG ITA, a aba **Inserir** oferece **Inserir páginas pré-textuais**.
O atalho cria capa, folha de rosto, CIP, aprovação, dedicatória, agradecimentos,
epígrafe, resumos e sumário; os dados editáveis ficam no inspetor. Lista de
figuras e lista de tabelas aparecem automaticamente quando há blocos desse tipo,
e acompanham suas legendas e páginas. Siglas são opcionais: preencha uma por
linha como `ITA — Instituto Tecnológico de Aeronáutica`.

A composição das folhas iniciais usa as medidas do modelo registradas em
`mockup-tcc/skill.md`. O sumário inclui capítulos, seções e as referências que
forem impressas, com pontilhado e páginas calculadas pelo paginador. Listas e
sumário continuam em outra folha quando suas entradas ultrapassam a área útil,
inclusive quando títulos longos quebram em várias linhas.

Depois das referências, o TG ITA ganha as **páginas pós-textuais** (Apêndices,
Anexos e Glossário, cada uma ligada por um interruptor no inspetor) e, sempre por
último, a **Folha de Registro do Documento** — o formulário de doze campos que a
Biblioteca preenche (campos 2, 3 e 9) e que fecha a versão final. Ela é obrigatória
na versão final, por isso nasce ligada; o interruptor
**Folha de Registro do Documento** (seção Páginas pós-textuais) a tira enquanto o
trabalho é rascunho. A folha não leva fólio, não entra no sumário e o campo 4
(nº de páginas) recebe o total sem contar a própria folha. O formulário é o
`2.Folha_de_registro_(TG).doc` do ITA, com a caixa interna em x 25–184mm e
y 38–257mm (159×219mm) do `mockup-tcc/skill.md`; quem prova é
`testes/retrato-app.py --conferir-registro`.

No inspetor das páginas pré-textuais, **Gerar Abstract a partir do Resumo** usa
Bergamot e o modelo PT→EN para traduzir no navegador. O motor WASM está em
`vendor/bergamot`; os pesos são baixados sob demanda e guardados no Cache Storage
quando disponível. O texto do trabalho não é enviado a um serviço de tradução.
A ação só preenche um Abstract vazio e mantém o campo intacto se o Resumo mudar
durante a tradução. O inspetor avisa que a tradução exige revisão humana;
o Abstract permanece editável diretamente na página. O registro de diagnóstico
inclui a duração e o motor utilizado, sem registrar o conteúdo do texto.

O `abrir.sh` espera o servidor responder 200 **e** a rota das fontes responder
200 antes de abrir a página (abrir antes disso mostra a folha em Arial e parece
defeito de CSS). Se a porta já estiver ocupada, quem a ocupa é encerrado e o
servidor sobe de novo: assim ele é sempre o código atual, sempre na mesma porta
(ver `servidor/porta.sh`). `Ctrl+C` encerra o servidor (e `SIGHUP`, ao fechar o
terminal, também — o filho não fica órfão segurando a porta).

Equivalente na mão:

```sh
python3 web/servidor/serve.py            # porta 8765 por padrão
# abrir http://127.0.0.1:8765/
```

A área da folha **nunca fica vazia**: sem bloco nenhum o editor desenha uma
folha em branco (240mm, com a régua do fólio) e o aviso "a folha está em branco"
mora dentro dela. Assim o papel não pula de lugar quando o primeiro bloco entra,
e o aviso não faz parte do livro — a impressão o esconde.

Use **sempre** o `serve.py` (ou o `abrir.sh`, que chama ele). Ele faz duas
coisas que o `python3 -m http.server` não faz:

1. manda `Cache-Control: no-store` em todas as respostas (sem isso, uma edição
   em `.js` fica invisível até um hard-refresh);
2. as fontes TeX Gyre Heros ficam em `frontend/fonts/`, dentro desta pasta; o
   editor não depende de arquivos do diretório pai.

## Barra superior

A barra reúne as ações em quatro menus. O projeto aberto, o estado do
salvamento e o botão **Salvar** continuam visíveis.

| Menu | Opções |
|---|---|
| **Arquivo** | Abrir projetos, pacote LaTeX, arquivos `.tex` e `.bib`, impressão/PDF |
| **Documento** | Formato Artbook/TG ITA, texto literal, aula exemplo, limpar documento |
| **Exibição** | Zoom, encaixe, tema escuro, páginas lado a lado, empilhar pré-textuais |
| **Colaboração** | Criar sala/copiar convite, compartilhar figura, sair da sala |

Use as setas para navegar, `Esc` para fechar e `Tab` para seguir pela barra.
Os controles `+` e `−` mantêm o menu aberto para ajustar o zoom várias vezes.
Em janelas menores, a barra distribui identidade e menus em duas linhas.

## O contrato de fidelidade

Os números não foram escolhidos: saem do `.cls` (com a linha citada no código)
ou foram **medidos no `main.pdf`** renderizado a 300 dpi. As duas fontes estão
anotadas em `artbook.css` e `blocks/registry.js`.

A classe está versionada em `referencia/artbook.cls` — uma **cópia de leitura**,
posta aqui só para que as linhas citadas possam ser conferidas sem abrir o
projeto LaTeX (ver `referencia/README.md`; a fonte é `../../artbook.cls`).

| Item | Valor | Origem |
|---|---|---|
| Papel | 176×240mm, branco | `.cls` l.48-49; medido: o degradê `#FCF6EA→#EFE7DA` é do **cartão de código**, não do papel |
| Margens | 24mm topo, 20mm base e laterais | `.cls` l.50-55 |
| Mancha | 136×196mm | 176−2×20 por 240−24−20 |
| Coluna de notas | 38,76mm | `\gridratio` 0,3 sobre (136−6,8); é a SEGUNDA coluna (à direita) |
| Gutter | 6,8mm | `\gridsep` 0,05\textwidth |
| Coluna de leitura | 90,44mm | `\gridratiotexto` 0,7 sobre (136−6,8); é a PRIMEIRA coluna (à esquerda) desde que o `.cls` passou a seguir o modo página simples |
| Fio | 0,3pt cinza `#9A9A9A` | `.cls` l.94 |
| Fólio | régua a 13,71mm do topo, 156mm de largura; número 13,65pt abaixo do fio | medido no PDF; largura = mancha 136 + `\foliobleed` 20; o vão é `\foliorulesep` 2pt + o `\parskip` que o `\par` da régua deixa (5pt) |
| Corpo | 10pt / 12,24pt, `\parskip` 5pt | `.cls` l.122-124 |
| Coluna estreita | 8pt / 8,74pt (0,92 de entrelinha) | `.cls` l.106-107 |
| Seção | número `\small` mostarda + título `\normalsize` + régua a 3,5pt da linha de base | medido |
| Capítulo | número mostarda + título em `\LARGE` (17,28pt), sem régua | `.cls` l.914-943 |
| Nota de rodapé | régua mostarda de 0,35 da coluna, badge circular de 8pt, indentação pendente | `.cls` l.249-273 |
| Nota de rodapé (TG ITA) | no pé da mancha, filete de 5 cm a partir da margem esquerda, espaço simples, badge + vão de 3pt | ABNT NBR 14724:2024, 5.2.1; provado por `testes/check-rodape.py` |

O fólio segue o **modo página simples**, que é o padrão do editor e o que o
`.cls` produz (l.195 e l.204-210): a régua sangra até a borda esquerda do papel
(x=0) e vai até o fim da mancha, o número sai à direita, e **toda página leva o
próprio número**. No modo revista — só tela — a página ímpar espelha (régua
começando na margem, número à esquerda) e a par mostra o fólio de abertura
("1–2"), que é convenção do editor e não existe na classe.

### O que NÃO fica igual

Três diferenças são conhecidas, medidas e inevitáveis. Nenhuma é defeito de
implementação:

1. **Quebra de linha e hifenização.** O TeX otimiza o parágrafo inteiro e
   hifeniza em português; o navegador quebra linha por linha (guloso) e, neste
   Chromium, **não tem dicionário de hifenização para `pt-BR`** (`hyphens: auto`
   está no CSS, mas não hifeniza). O texto justificado do navegador fica com
   espaços um pouco mais largos e o número de páginas pode divergir do PDF.
   Conferido no PDF: o mesmo parágrafo ocupa 7 linhas no LaTeX e 8 no navegador.
2. **Métrica da fonte.** O `main.pdf` foi compilado com **pdfLaTeX**, que usa a
   TeX Gyre Heros em Type1 (TeX Live); o navegador usa os `.otf` de `fonts/`.
   No mesmo tamanho nominal, o `.otf` sai ~1,6% mais largo e ~1,9% mais alto em
   `\LARGE` (medido: "Aula 01" = 19,81mm no PDF e 20,13mm na tela). Efeito
   visível: um título de capítulo que caiba justo no PDF pode quebrar em duas
   linhas na tela. Os tamanhos do CSS continuam os do `.cls` — o `.otf` é a
   fonte que o próprio `.cls` prefere (carregada em XeLaTeX/LuaLaTeX).
3. **Quebra de linha em bloco estreito.** Numa legenda de 57,56mm o TeX
   encolhe os espaços para caber uma palavra a mais (`\emergencystretch` 2,5em
   e a cola de encolhimento do `\fontdimen4`); o CSS justificado só estica, e
   quebra uma palavra antes. Medido na prancha de referência: a mesma legenda
   cabe "…calcula, ponto" no PDF e "…calcula," na tela. A geometria (largura,
   recuo, entrelinha) é a mesma — só o ponto de quebra muda.

## Arquivos

```
web/
├── index.html      a bancada: barra, paleta, lista de blocos, folha, inspetor
├── abrir.sh        sobe o servidor e abre o navegador
├── css/            estilos
├── src/            o código do editor, com os testes ao lado (*.test.mjs)
│   ├── blocks/     os tipos de bloco — `registry.js` é o barrel, e cada tipo
│   │               mora em `registry/blocos/<tipo>.js`, com os helpers
│   │               compartilhados em `registry/`
│   └── ui/         painéis e janelas da bancada
├── servidor/       servidor local (Python) e o utilitário de porta
├── testes/         verificação de ponta a ponta e comparação com o PDF
├── docs/           checklists e guias
├── vendor/         bibliotecas de terceiros, sem alteração
└── projetos/       os projetos salvos: projetos/<nome>/projeto.ndjson + imagens/
```

A página fica na raiz porque é a URL `/` do servidor; `vendor/` e `projetos/`
também, porque o MathLive acha as próprias fontes a partir de `vendor/` e o
servidor grava os projetos em `projetos/`. Os testes moram **ao lado** do
arquivo que testam (`src/paginar.js` e `src/paginar.test.mjs`); `testes/` tem só
o que roda o editor inteiro.

| Arquivo | O que faz |
|---|---|
| `index.html` | Bancada: barra, paleta, lista de blocos, folha, inspetor |
| `abrir.sh` | Libera a porta, sobe o servidor e abre o navegador, esperando tudo responder antes |
| `css/artbook.css` | **O livro**: fontes, papel, grade, fólio, tipos. Só papel |
| `css/ui.css` | **A bancada**: temas, painéis, botões, zoom, medidor, janelas, estilos de impressão |
| `src/app.js` | Liga tudo à tela: render, eventos, zoom, `.tex`, impressão |
| `src/state.js` | Blocos, seleção, desfazer/refazer, `localStorage` |
| `src/constants.js` | Constantes compartilhadas (tipos de campo, colunas, categorias) |
| `src/paginar.js` | Mede cada bloco e distribui em folhas de 240mm (o motor) |
| `src/inline.js` | Sintaxe inline do texto (negrito, itálico, código, `keyterm`, nota, equação) e os dois modos de espaço |
| `src/editar.js` | Edição na folha: DOM ↔ marcação, cursor que sobrevive ao redesenho, normalização dos dois modos |
| `src/formatar.js` | Barra de formato na seleção (negrito, itálico, sublinhado, riscado…) |
| `src/matematica.js` | Equações: desenho estático, troca do `$...$` certo, painel do MathLive |
| `src/math/figuras.js` | Ponte para o motor de figuras: forma do campo `figura`, quadro da folha, cache de candidatos e de quadros vivos |
| `src/math/figuras-opcoes.mjs` | As configurações da figura (quais existem, para que tipo, o que é padrão), espelhadas do nuwell — **puro** |
| `src/ui/figura-controles.mjs` | O controle de figura (tipo, altura, gerar/remover) — o MESMO nos dois painéis |
| `src/ui/figura-plot.mjs` | Satélite que desenha (ou move) os gráficos na folha depois de cada redesenho |
| `src/ui/figura-export.mjs` | Gera o PNG de cada figura de equação (300 dpi) e o sobe antes de exportar o `.tex` |
| `src/bibliografia.js` | Citação autor-data (NBR 10520), entrada ABNT (NBR 6023) e o `.bib` |
| `src/exportar.js` | Geração do `.tex` e do `.bib` (botões ".tex", ".bib" e o pacote LaTeX) |
| `src/projeto.mjs` | Formato do `projeto.ndjson`: serializar, validar, migrar, abrir |
| `servidor/projeto_ndjson.py` | Codec NDJSON usado pelo servidor para indexar projetos e localizar imagens |
| `src/exemplo.js` | A Aula 01 transcrita, para comparar com o `main.pdf` |
| `src/esc.js` | Escapar texto para HTML |
| `src/bancada.mjs` | Estado da bancada (tema e painel), **puro**: sem DOM, sem `localStorage` |
| `src/zoom.mjs` | As contas dos dois encaixes (largura / página inteira), **puro**: sem DOM |
| `src/bancada.js` | Liga os controles da bancada: o botão de tema e o recolher do painel |
| `src/test-dom.mjs` | DOM falso para os testes rodarem no Node |
| `src/blocks/registry.js` | O catálogo: monta `blocks` a partir de `registry/blocos/<tipo>.js` (um arquivo por tipo) e reexporta a API (`paletaPorCategoria`, `realcar`, `ordemDaPaleta`, `CATEGORIAS`) |
| `src/blocks/registry/` | Os helpers do catálogo: `comum` (data-*, edição, marcação, crédito), `realce`, `desenho`, `prancha-folha`, `prancha-tex`, `equacao-figura` e `paleta` |
| `src/blocks/tabela.mjs` | Modelo de células, edição estrutural e geração da grade HTML/LaTeX |
| `src/blocks/prancha.mjs` | Normalização das pranchas (página inteira) |
| `src/ui/palette.js` | A paleta "Adicionar bloco" |
| `src/ui/listas.js` | Listas de blocos e de referências, com arrastar para reordenar |
| `src/ui/inspetor.js` | O painel "Editar bloco" |
| `src/ui/grupos.js` | Agrupamento dos campos do inspetor |
| `src/ui/persistencia.mjs` | Projetos em disco: chip da barra, janela de projetos, salvamento automático, conflitos, exportação |
| `src/ui/navegador-paginas.mjs` | O widget `▲ pág. X de Y ▼` e a memória da página (`artbook-leitura-v1`) que o F5 restaura |
| `servidor/serve.py` | Servidor local anti-cache: rotas `/fonts/`, imagens, projetos e pacote LaTeX |
| `servidor/porta.sh` | `liberar_porta`: encerra quem ocupa a porta (usado pelo `abrir.sh` e pelo `check.sh`) |
| `testes/check.sh` | Sintaxe ESM, testes unitários, imports, HTML, CSS, rotas, imagens, projetos e exportação |
| `testes/check-*.py` | As partes do `check.sh`: imports, HTML, envio de imagem, projetos |
| `testes/check-figura.py` | Figuras Plotly em Chromium headless: o motor sozinho, a folha e o fluxo dos painéis |
| `testes/check-latex.py` | Compila com `xelatex` o `.tex` de TODOS os tipos de bloco e de todos os modelos de prancha, contra o `artbook.cls` do pacote |
| `testes/gerar-auditoria.mjs` | Gera esse `.tex` pelo exportador de verdade (o corpus do `check-latex.py`) |
| `testes/motor.html` | Sonda do motor (página de teste, não é rota do editor) |
| `testes/retrato-app.py` | Retrato do editor rodando num Chromium, para provar que uma refatoração não mudou a tela |
| `testes/comparar.py` | Comparação visual contra o `main.pdf` (lado a lado e sobreposição) |
| `docs/` | `PERSISTENCIA-CHECKLIST.md` e `CLEAN_CODE_GUIDE.md` |
| `vendor/sortable/` | SortableJS 1.15.7 (MIT): arrastar para reordenar |
| `vendor/mathlive/` | MathLive 0.110.0 (MIT): só o `.mjs`, o CSS estático e as fontes |
| `vendor/nuwell-plot/` | Motor de figuras do nuwell-frontend + Plotly/mathjs/nerdamer, num só `motor.mjs` gerado por `construir.sh` (ver o README da pasta) |

### Temas da bancada

Os três temas da bancada — *Editorial claro*, *Bancada escura* e *Prancheta
técnica* — foram desenhados num mockup (`temas.html`, página independente que
não carregava o `app.js`), **removido do repositório**. O que ele propunha fica
registrado nesta seção: a folha era HTML de verdade, copiado do editor, e não
mudava em nenhum dos três — o que muda é o chrome em volta. Para reler o
mockup, ele continua no histórico do git: `git log --diff-filter=D -- temas.html`
acha o commit da remoção e `git show <commit>^:web/temas.html` devolve o
arquivo.

O que o mockup propunha, além da cor:

- `--ui-controle` (27px) como altura única de botão, campo e linha da lista;
- ritmo vertical de 8px nos painéis, com `h2` sublinhado em vez de margens soltas;
- paleta com `gap` no contêiner, não `margin-bottom` em cada botão;
- linha selecionada com barra de acento à esquerda, que funciona em fundo claro e escuro;
- separador entre os grupos da barra do topo;
- sombra da folha em variável (`--ui-sombra-papel`), declarada no `ui.css` e removida na impressão;
- o texto da bancada usando `--ui-texto`. Hoje o `body` do `ui.css` usa
  `var(--ink, …)`, que é a tinta do **livro**: num tema escuro o rótulo dos blocos
  fica ilegível.

A marca da linha selecionada é escolha à parte, com sete opções na barra de
baixo do topo (e uma galeria com as sete paradas, lado a lado):

| # | Realce | Como é |
|---|---|---|
| 1 | barra reta | `box-shadow` com `inset` e canto **reto** do lado da barra |
| 2 | cápsula solta | barrinha arredondada fora da linha, no respiro do painel |
| 3 | só fundo | sem barra: fundo tingido e o nome do bloco em acento |
| 4 | contorno | borda de acento, sem fundo |
| 5 | número aceso | fundo tingido e o número da linha em acento |
| 6 | lavado | gradiente do acento até o transparente, tipo marca-texto |
| 7 | número + contorno | contorno de acento com o número da linha aceso, sem fundo |

A antiga era a 1 com o canto arredondado: o `inset` herda a curva do
`border-radius` e a barra sai torta.

Para adotar um tema: acrescentar um bloco `:root[data-tema="x"]` no `ui.css`,
seguindo o do `escuro`, que já está lá — e as regras correspondentes. O HTML não
muda: os dois lados usam as mesmas classes. (O mockup removido trazia os blocos
prontos dos três temas; eles continuam no histórico do git.)

#### O inspetor (lado direito)

Medido no editor de hoje, numa janela de 1500x1000 (o painel tem 954px de
altura): um bloco **Código** pede 690px de inspetor; um **Parágrafo**, que não
tem campo nenhum, pedia 147px — 92px desses 147 eram dois textos fixos que se
repetiam em **todo** bloco ("o texto é editado na folha" e a legenda de marcação
inline). Ou seja: o painel quase nunca enche, fica 87% vazio no caso comum, e
mesmo assim come 312px de largura o tempo todo.

O mockup removido media o mesmo bloco em seis arranjos de inspetor, com a altura
de conteúdo em cada um:

| # | Arranjo | Conteúdo | Efeito |
|---|---|---|---|
| 0a | hoje · Código | 602px | rola 274px num painel de 954px |
| 0b | hoje · Parágrafo | 125px | 92px são ajuda; 87% do painel vazio |
| 1 | ajuda fora do fluxo (`title` + `?`) | 461px | −23% |
| 2 | rótulo à esquerda, painel de 248px | 339px | −44%, e a folha ganha 64px |
| 3 | seções dobráveis (`<details>`) | 395px | −34%; rende mais em bloco de 10 campos |
| 4 | recolhível (tira de 46px) | — | a folha ganha 266px com o painel fechado |
| 5 | barra de propriedades embaixo | 157px | o lado direito inteiro volta: +312px |

Os dois textos fixos **saíram**: o cartão "Marcação inline" e a linha "o texto é
editado na folha" valiam uma vez, não uma vez por bloco, e o lugar deles é o
manual (a seção *Marcação inline*, abaixo). Ficaram só as dicas próprias de cada
bloco — a da Prancha, a da Tabela e a da Equação —, que dizem o que só aquele
bloco tem. A barra **Inserir no texto** (as seis marcas nos blocos de prosa)
continua, porque é controle, não legenda.

A barra **Arranjo do lado direito** aplica o arranjo escolhido nos três temas ao
mesmo tempo, na janela inteira — é o teste que mostra a folha ganhando largura
(770px com o painel de hoje, 846px no arranjo 2, 1048px no 4, 1094px no 5). O
arranjo 3 abre e fecha os grupos de verdade (`<details>`), e o 4 tem o `‹` / `›`
funcionando: são `<label>` de um checkbox escondido, então nada de JavaScript. A
largura anima (`transition` em `grid-template-columns`, que interpola quando as
duas listas de trilhas têm a mesma forma).

O trilho recolhido não é uma coluna de botões soltos: ele tem o `‹` no topo
separado por um fio, a marca do bloco selecionado (o `C` do Código, em acento) e
o nome do bloco na vertical. Sem isso o painel fechado não diz o que está
selecionado — que era o defeito da primeira versão.

### A bancada: tema e painel recolhível

Duas coisas da bancada que são escolha do usuário, não do livro — por isso não
entram no `projeto.ndjson` (ver `PERSISTENCIA-CHECKLIST.md`). Moram na chave
`artbook-bancada-v1` do `localStorage` e viram dois atributos no `<html>`:

| Atributo | Valores | Quem lê |
|---|---|---|
| `data-tema` | `claro` (padrão, **Editorial claro**) e `escuro` (**Bancada escura**) | os tokens do `ui.css` |
| `data-painel` | `aberto` (padrão) e `recolhido` | a grade do `.app` e o trilho |

O tema escuro é **só cor**: `:root[data-tema="escuro"]` redefine os tokens e mais
nada. Nenhuma regra de layout depende dele. O botão `#tema` na barra diz para
onde o clique leva (`escuro` / `claro`) e usa `aria-pressed` para o estado.

Recolhido, o painel direito vira um **trilho** de 48px com o `‹` no topo, a marca
do bloco selecionado e o nome do bloco na vertical. O trilho mora **dentro** do
painel, então o `#inspetor` não muda de lugar no DOM e o `app.js` não sabe que
ele existe. A largura anima (`transition` em `grid-template-columns`). Quem
preenche a marca é o `bancada.js`, observando `#lista-blocos`.

#### Seções do inspetor

Os campos do painel direito saem em seções dobráveis: **Conteúdo / Aparência /
Crédito / Referência**. Quem decide a seção de cada campo é o `ui/grupos.js`,
pela **chave** — nenhum bloco do registry precisa declarar grupo, e um tipo novo
cai na seção certa sozinho. Módulo puro, com testes em `ui/grupos.test.mjs`.

Três regras que o desenho pediu:

- **bloco de um campo só sai plano**, sem cabeçalho: uma seção para um campo é
  ruído (é o caso da Seção e do Parágrafo);
- **o aberto/fechado sobrevive à troca de bloco** — o inspetor é remontado a cada
  seleção, então o `ui/inspetor.js` guarda o conjunto de seções abertas;
- **pelo menos uma seção fica aberta**: fechar todas deixaria o painel vazio, e a
  primeira reabre.

O realce do bloco selecionado na lista é **contorno de acento com o número
aceso**, sem fundo. Não use `box-shadow: inset` na linha: o inset herda a curva
do `border-radius` e a barrinha sai torta — foi o defeito do desenho anterior.

### Como a paginação funciona

O navegador não pagina: `column-count`, `overflow` e afins não cortam conteúdo
em folhas de altura fixa com fólio por página. Então a conta é feita em
JavaScript, em `paginar.js`:

1. um medidor invisível (`#medidor`) recebe o HTML de cada bloco **na largura
   exata da coluna** e devolve a altura;
2. os blocos são distribuídos em páginas respeitando o que o `.cls` manda:
   `\clearpage` antes de cada capítulo, `\needspace` dos títulos (10 linhas para
   a seção, 3 para a nota lateral, 4 para a citação/figura, 6 para o código),
   viúvas e órfãs de 2 linhas (`\widowpenalty`/`\clubpenalty` = 10000) e o vão
   entre blocos como `\addvspace` (o maior dos dois lados);
3. parágrafos, listas e código **se cortam** entre páginas: a fatia é remontada
   a partir da lista de palavras (ou de linhas, no código), então cada pedaço
   sai com o HTML fechado e a última linha justificada, como no TeX;
4. notas de rodapé vão para o pé da página em que o marcador caiu e comem
   espaço das linhas seguintes, exatamente como o `\footnoteplacement{p}`.

No perfil **TG ITA** a nota de rodapé segue a ABNT, e não o livro: o material de
regras do ITA não trata do assunto, então valem a NBR 14724:2024, 5.2.1 —
digitada **dentro das margens**, no pé da página, separada do texto por um
espaço simples e por um **filete de 5 cm a partir da margem esquerda**, com a
segunda linha da nota alinhada abaixo da primeira letra da primeira palavra
(badge de 8pt + vão de 3pt), sem espaço entre as notas e com fonte menor
(10pt contra os 12pt do corpo). No Artbook o filete continua sendo 0,35 da
coluna, como o `\footnoterulewidth` da classe. A prova é
`testes/check-rodape.py`, que mede a folha desenhada nas duas composições.

O zoom é um `transform: scale()`, não um `zoom`: assim a medida que o paginador
lê é a mesma que o navegador desenha.

**O tamanho das imagens entra na conta.** O medidor vê o HTML do bloco antes de
a imagem carregar, e um `<img>` sem dimensões não tem altura: a Figura media
**46px** e desenhava **613px**. Com isso o paginador achava que tudo caberia e a
última figura da página saía **cortada** no pé — foi o defeito relatado. A defesa
tem três partes:

1. ao subir uma imagem, o editor mede o arquivo (`createImageBitmap`) e guarda
   `imagemLargura`/`imagemAltura` no bloco — é dado derivado, sem passo de
   desfazer;
2. a folha escreve esses números como `width`/`height` do `<img>`, e o navegador
   reserva a proporção **antes** de carregar (a boa prática de sempre, aqui com
   consequência direta na paginação);
3. documento antigo (ou imagem que chegou por outro caminho) aprende quando a
   imagem carrega: o editor grava as dimensões, esquece o cache de medidas e
   repagina **uma vez**. É o `observarImagens` do `app.js`.

O que não couber numa página vazia continua sendo colocado (o `.cls` também
deixaria estourar a caixa), mas agora **com aviso na tela**, não só no console:
`bloco "Figura" é mais alto que a coluna (1552px > 741px): diminua a imagem
(campo "Largura do desenho") ou divida-a`. A prova das duas invariantes — medida
= desenhada e nada passando do fim da coluna — está em
`check-figura.py --conferir-folha`.

O menu **Exibição**, na seção **Zoom e encaixe**, tem dois modos, porque "caber" quer dizer duas
coisas diferentes — e a diferença aparece em quase toda janela:

| Modo | O que faz |
|---|---|
| **Encaixar na largura** | O que se está lendo ocupa toda a largura útil: a folha — ou a **abertura** (duas folhas + o vão), em revista. Numa janela baixa, a página passa do fundo e o resto se lê rolando. |
| **Página inteira** | **Uma página** cabe inteira, na largura e na altura, nos dois modos de exibição. Em revista a companheira fica fora do quadro. |

O controle de zoom mostra o modo ativo (ou `livre`, depois de mexer no `+`/`−`), e o item
ativo mostra a ampliação que ele produziu. As duas contas moram em `src/zoom.mjs`
(módulo puro, com teste em `zoom.test.mjs`) e o `retrato-app.py --conferir-zoom`
mede o resultado no navegador.

Detalhe que vale estar escrito, porque já confundiu: em revista o alvo do
encaixe de **largura** é a abertura, e o da **página inteira** é uma folha. Se o
"página inteira" também mirasse a abertura, ele daria o *mesmo* número do
encaixe na largura em quase toda janela (a abertura é larga demais para a altura
chegar a limitar) e o item do menu pareceria não fazer nada.

### A memória da página (o F5 volta onde você parou)

`#paginas` nasce vazio — quem pagina é o JavaScript, e o boot desenha mais de
uma vez (as fontes de matemática, o projeto que chega do disco). Sem altura no
primeiro instante, o navegador não tem o que restaurar: recarregar voltava
sempre para a primeira folha. O editor agora guarda a **página visível** a cada
troca e o F5 volta para ela, com a folha centralizada — o mesmo alvo do salto do
widget flutuante (`▲ pág. X de Y ▼`, à direita embaixo).

| O quê | Valor |
|---|---|
| Chave | `artbook-leitura-v1` do `localStorage` (versionada, como as outras) |
| O que guarda | o índice 0-based da folha visível **e o ponto dentro dela** (px de layout) — a abertura, no modo revista |
| Quando grava | a cada troca de página (rolagem, `▲`/`▼`, salto pelo número) e 250 ms depois do último scroll |
| Quando restaura | a cada desenho do boot, **até o leitor mexer** (rolar, clicar, digitar) |

A posição é do **leitor**, não do livro: mora fora do `projeto.ndjson`, como as
escolhas da bancada. O restauro é reaplicado enquanto o leitor não toma a frente
porque o boot redesenha e cada desenho troca os nós — restaurar uma vez só
deixaria a página certa por acaso. Documento que encolheu cai na última folha, e
o valor salvo é só um índice: `null` (sem memória) e `0` (página 1) são coisas
diferentes. Enquanto o restauro está armado o `IntersectionObserver` não decide:
se a folha salva ocupasse pouca área, o widget piscaria para a vizinha já no
boot. O primeiro gesto do leitor — rolar, clicar, digitar — devolve a decisão ao
observador, que passa a gravar a página nova. A prova está em
`retrato-app.py --conferir-leitura`, que salta para a página 3, recarrega de
verdade e depois rola com a roda para conferir o caminho do gesto.

O **ponto dentro da folha** é guardado em px de layout (sem o zoom), então uma
mudança de zoom entre as duas visitas não desloca a leitura — quem multiplica
pelo `--zoom` de agora é o `rolarPara`. E o **zoom também é memória**
(`artbook-zoom-v1`, em `src/zoom.mjs`): o encaixe (`largura`/`página`) volta pelo
nome e o zoom livre pelo número, porque guardar o número de um encaixe seria
errado — a janela pode ter mudado. Sem isso o F5 reabria a folha noutro tamanho,
e a área visível passava a cobrir outra parte dela. O `artbook:zoom` avisa o
widget quando o tamanho muda; o app.js não conhece o widget, só o evento.

## Tipos de bloco

| Bloco | Coluna | Comando no `.cls` |
|---|---|---|
| Cabeçalho de capítulo | página inteira, abre página | `\chapterhead{n}{t}` |
| Seção | texto principal | `\subheading{n}{t}` (numeração automática) |
| Parágrafo | texto principal | parágrafos com `\parskip` |
| Lista | texto principal | `itemize` / `enumerate` |
| Código | as duas | `codigo` (cartão com degradê, números de linha, com quebra de linha) |
| Equação | as duas | `\[ ... \]` no corpo; `\sideequation{...}` na coluna estreita; com etiqueta vira `equation` |
| Tabela | texto principal | `tabular` com `\hline`, nome e legenda abaixo |
| Referência (ABNT) | fora do fluxo | a entrada BibTeX colada vai ao `.bib` (a antiga, sem texto, vira `@misc`) + a página `\referencias{...}` |
| Figura | as duas | `sidefigure` + `sidecaption` |
| Nota lateral | as duas | `sideblock[título]` |

Na tabela, o nome (“Tabela N”), o crédito e a legenda ficam abaixo das células,
tanto na folha quanto no `.tex`. Clique numa célula para editá-la; os controles
de **linhas** e **colunas** usam a célula selecionada: `+` insere abaixo ou à
direita, `✕` remove a linha ou coluna dela. Sem seleção, atuam no fim. Pelo
menos uma linha e uma coluna permanecem. As células são guardadas separadamente,
então podem conter `|` e ficar vazias. A largura das colunas é fixa e o texto
longo quebra dentro delas; o `.tex` usa colunas de parágrafo e pontos de quebra
em palavras compridas, inclusive quando estão formatadas.
No inspetor da tabela, **Linhas listradas (amarelo claro)** alterna a cor das
linhas de dados, começando pela segunda; o cabeçalho permanece branco. A
opção também vale para o `.tex` exportado e usa o amarelo claro do código.
| Citação destacada | as duas | `pullquote` + `quoteauthor` |
| Prancha (página inteira) | fora da grade | ambientes de prancha, linha e célula do artbook.cls |

A numeração (1.1, Programa 3, Figura 2) é calculada a cada renderização, como o
LaTeX faz: mover ou apagar um bloco renumera o resto. O prefixo das seções vem
do campo **Prefixo** do capítulo; vazio, ele usa o **número escrito no capítulo**
— trocar "1" por "4" à mão faz as seções virarem 4.1, 4.2… — e, sem número
nenhum, a ordem do livro. É por isso que um capítulo rotulado "Aula 01" declara
o prefixo `01` quando quer seções "01.1".

### Marcação inline

No texto dos blocos:

| Sintaxe | Vira |
|---|---|
| `**negrito**` | `\textbf{}` |
| `*itálico*` | `\emph{}` |
| `__sublinhado__` | `\uline{}` |
| `~~riscado~~` | `\sout{}` |
| `` `código` `` | `\texttt{}` |
| `==termo==` | `\keyterm{}` (negrito + sublinhado) |
| `~nota~` | `\footnote{}` (marcador mostarda + nota no pé da página) |

Ninguém precisa decorar isso: **selecione o texto na folha e use a barra** (ver
abaixo). A marcação continua valendo para quem prefere digitar. E o `.tex`
exportado leva o comando LaTeX correspondente, não os asteriscos.
| `$x=3$` | equação na linha (MathLive) |
| `$$x=3$$` | equação em linha própria, centralizada (`\[ ... \]`) |
| `\cite{chave}` | citação autor-data: `(SILVA, 2020)` |
| `\citeonline{chave}` | citação no texto: `Silva (2020)` |
| `\ref{fig:x}` | referência cruzada: `Figura 2`, `Tabela 1` |
| `\eqref{eq:x}` | referência a equação: `(3)` |

## Editar

O texto é editado **na folha**, não em campos laterais. Clique em qualquer
trecho e digite.

### Arquivo do projeto

Os projetos são salvos como `projeto.ndjson`: a primeira linha guarda versão,
opções e metadados; cada linha seguinte é um bloco. As chaves externas são
curtas (`i` = id, `T` = tipo, `d` = dados, `C` = coluna), enquanto os campos
dentro de `d` mantêm seus nomes completos. O arquivo pode ser aberto e editado
como texto, uma linha por vez. O leitor espera esse formato e não abre os
antigos `projeto.json`.

| Ação | Como |
|---|---|
| Editar | clique no texto (parágrafo, título, nota da margem, legenda, item de lista) e digite |
| Parágrafo novo | `Enter` no meio ou no fim do texto |
| Quebra leve | `Shift+Enter` (vira espaço na composição, como no TeX) |
| Sair do campo | `Esc`, ou `Enter` nos campos de uma linha (título, autor, crédito, legenda) |
| Editar a nota de rodapé | clique na nota **no pé da página**; o texto volta para o `~...~` certo do parágrafo |
| Editar o código | clique no cartão: o realce sai enquanto o cursor está dentro e volta ao sair |
| Desfazer | `Ctrl+Z` (um passo por sessão de edição) — `Ctrl+Shift+Z` refaz |

Enquanto se digita, a folha **não** é redesenhada a cada tecla: o redesenho sai
450 ms depois da última tecla, com o cursor preservado (`editar.js` anota bloco,
campo, ocorrência e posição em caracteres antes de reconstruir as páginas, e
devolve o cursor ao nó novo). Assim o texto reflui para a página seguinte sem
o cursor pular.

A marcação inline aparece aplicada na hora: digitar `**forte**` vira negrito,
`==termo==` vira negrito sublinhado, `` `código` `` vira monoespaçado e `~nota~`
cria a nota de rodapé. Ao sair do campo, o HTML é convertido de volta para
marcação — é o que mantém o `.tex` exportado fiel ao que está na tela.

O inspetor da direita fica só com o que **não** é texto: coluna (nota lateral,
citação, figura e código aceitam as duas), linguagem e rótulo do código, seleção
da imagem, tipo de lista e prefixo das seções do capítulo. Dentro de uma prancha
ele segue a **célula escolhida**: clicar no código mostra a linguagem; clicar na
figura, a etiqueta, a largura, a imagem e o crédito.

### A barra da esquerda

**A paleta é agrupada por categoria**, na ordem em que as coisas entram no
livro: Abertura (capítulo), Texto principal (seção, parágrafo, lista), Figuras,
tabelas e código, Apartes na margem (nota lateral, citação) e Referências.
Onze botões soltos não dizem onde cada bloco cai.

**As referências têm lista própria.** Elas não são blocos do fluxo: o paginador
as usa para montar a página de Referências no fim. Por isso moram na seção
"Referências", separadas dos parágrafos e figuras, com a marca *citada* /
*não citada* em cada linha e a caixinha do `\nocite{*}`.

**Arrastar para reordenar.** As duas listas aceitam arrasto (SortableJS 1.15.7,
vendorizado em `vendor/sortable/`, MIT). Cada lista é um grupo próprio: um
parágrafo não pode ser solto dentro das referências, nem o contrário. Os botões
da linha (`↑ ↓ ⎘ ✕`) não iniciam arrasto. O arrasto usa o modo *fallback* do
Sortable de propósito: o arrasto nativo do HTML5 desenha um fantasma que é uma
captura da tela e ignora as nossas classes de estilo. Uma **prancha** abre a
sublista das células dela na mesma lista, e é por ali que se arrasta uma figura
para dentro, para fora e de uma prancha para outra (ver *As células da prancha na
barra lateral*).

**A folha acompanha o arrasto.** Durante o gesto o desenho não é só a ordem nova:
a `ui/listas.js` traduz a **árvore que está no DOM** num documento temporário
(`planoDaArvore`) e a folha desenha esse documento — então uma célula que sai da
prancha já aparece como bloco no fluxo (e um bloco que entra já aparece como
célula) **antes de soltar**. O documento de verdade só é tocado na soltura, com
UM checkpoint: um arrasto é UM passo do `Ctrl+Z`, por mais células que ele mexa.
Antes disso a prévia só sabia PERMUTAR blocos de topo — uma célula nem pedia
desenho, e um bloco entrando numa prancha aparecia como reordenação.

E a **vista** acompanha também: o plano diz qual bloco está na mão (`seguir`) e o
`garantirNaVista` do `app.js` traz para a área a **página em que ele vai cair**
quando ela está fora de vista — sem isso quem arrastava uma figura da prancha
para outra página continuava olhando a página de origem. Um arrasto também apaga
a **piscada** que sobrou de um clique na lista: ela é o "olhe aqui" de 1,9 s e,
reaplicada a cada desenho, puxaria a folha de volta para o bloco clicado — no
meio do gesto e na soltura.

**Clicar na lista chama o olho para o bloco.** A folha **rola até ele** ficar no
meio da área e o bloco pisca duas vezes (só cor e sombra — nada que mude a
altura, porque a paginação já foi medida). Vale também para mover e duplicar:
você vê onde o bloco foi parar.

**A piscada acende UMA coisa só.** Dentro de uma prancha o `data-id` se repete de
propósito — o editor, cada linha e cada célula o carregam, porque é ele que diz a
qual bloco elas pertencem. Marcar todos acendia a página inteira ("destaque
amarelo em todos os objetos"); o alvo agora é o elemento **mais externo** do
bloco e, quando o autor escolheu uma **célula**, é ela que acende no lugar da
página. Clicar na linha do BLOCO (e não numa célula) devolve o painel da prancha
inteira.

Dois detalhes de implementação, porque os dois já morderam:

- **A rolagem é calculada à mão**, com retângulos, em vez de `scrollIntoView`:
  assim o alvo é só a área do papel (o `scrollIntoView` mexe em todo ancestral
  que rola) e o `transform: scale` do zoom entra sozinho, porque os retângulos
  já vêm na escala da tela.
- **Ela é reaplicada depois de cada desenho.** Um desenho pendente (o atraso de
  450 ms da digitação) troca os nós no meio da rolagem suave e a animação perde
  o alvo — o texto ficava fora de vista. Quem percebe é a mesma função que
  repinta a piscada: se o bloco saiu de vista, rola de novo.

Quem prefere menos movimento recebe um aviso parado, via `prefers-reduced-motion`.

### Formatar o texto: barra na seleção

Selecione um trecho na folha e aparece uma barrinha **em cima da linha,
centralizada no trecho** (a barra é `position: fixed`, então o zoom do papel não
a afeta):

| Botão | O que faz | Marcação | LaTeX |
|---|---|---|---|
| **N** | negrito | `**x**` | `\textbf{x}` |
| *I* | itálico | `*x*` | `\emph{x}` |
| <u>S</u> | sublinhado | `__x__` | `\uline{x}` |
| ~~R~~ | riscado | `~~x~~` | `\sout{x}` |
| `==` | termo-chave | `==x==` | `\keyterm{x}` |
| `</>` | código no meio do texto | `` `x` `` | `\texttt{x}` |

O botão do formato que já está aplicado no trecho fica **aceso** (mostarda) e o
clique desfaz — como no Word. `Ctrl+B`, `Ctrl+I` e `Ctrl+U` também funcionam,
porque são do próprio navegador dentro de um campo editável.

Três decisões que valem saber:

- **O liga/desliga é nosso, não do `execCommand`.** Ele é deprecado e, medido
  aqui, não desfazia: com o trecho em negrito, clicar em N de novo reaplicava em
  vez de tirar, e o `queryCommandState` respondia errado para seleção feita por
  código e para vários arrastos de mouse. Agora a decisão sai da árvore do DOM e
  a execução é nossa.
- **Tirar o formato tira só do trecho selecionado.** O navegador recorta com
  `extractContents` (partindo os nós de texto no meio, do jeito certo), o
  recorte perde a tag e volta para o mesmo lugar — o que ficou fora continua
  formatado.
- **O botão não rouba a seleção.** O `mousedown` da barra é cancelado: sem isso
  o clique colapsaria a seleção antes do comando chegar.

As tags usadas (`<b>`, `<em>`, `<u>`, `<s>`) são as mesmas que o `editar.js`
converte de volta para a marcação e que o navegador produz nos atalhos.

### Crédito da legenda: mudar, tirar, citar

Figura, tabela e código têm o campo **Crédito** (o `\sidecaptioncredit` do
`.cls`) — no inspetor **e** clicando nele na folha. Ele é texto marcado:

| O que você escreve | Sai na folha | Sai no `.tex` |
|---|---|---|
| `Autoria Própria` (padrão) | Autoria Própria | `\sidecaptioncredit` / crédito literal |
| **vazio** | nada — o travessão some junto | rótulo sozinho, sem `--` |
| `Adaptado de \citeonline{backus1978}` | Adaptado de Backus (1978) | idem, com a citação |

Três decisões que valem saber:

- **Vazio é diferente de ausente.** Vazio significa *sem crédito* — é assim que
  se remove. Ausente (documento salvo antes de o campo existir) vale o padrão do
  `.cls`, "Autoria Própria". Sem essa distinção, apagar o crédito o trazia de
  volta sozinho.
- **Sem crédito, o travessão não fica órfão.** O `.cls` escreve sempre
  "rótulo -- crédito"; no `.tex` de um bloco sem crédito a linha do rótulo é
  escrita à mão, sem o `--`.
- **A citação no crédito é a que o `.cls` documenta**: "Adaptado de
  `\citeonline{chave}`". Na figura o `.tex` sai com
  `\renewcommand{\sidecaptioncredit}{...}` (dentro do grupo da figura, então
  não vaza para a próxima); no código, o "Programa N" usa o contador `codigo` do
  `.cls`, o mesmo do `codepage`.

Figura sem imagem não gera `\includegraphics{}` (que o LaTeX recusa): sai só a
legenda, e o documento continua compilando.

**O tamanho do desenho** é o campo **Largura do desenho (% da coluna)** no
inspetor: `50` (ou `0.5`, ou `50%`) deixa a figura com metade da coluna, e vazio
vale a coluna inteira. A largura é um TETO, não uma largura fixa — o valor nunca
*estica* uma imagem pequena; serve para diminuir. Na folha é um `max-width` no
envelope da imagem, e no `.tex` sai `\includegraphics[width=0.5\linewidth]{...}`.
Sem largura escolhida o `.tex` continua saindo como sempre saiu (o
`\includegraphics{...}` com o tamanho do arquivo), então documento antigo
recompila igual. O mesmo campo existe na célula de figura da prancha, e ali ele
já valia na folha — agora vale no `.tex` dos mockups também, que saíam sempre com
`\linewidth`.

### Código: linha longa

O cartão de código **quebra as linhas longas por padrão**, e isso é fidelidade,
não gosto: as duas listagens do `.cls` pedem `breaklines=true`
(`artbookcode` l.476 e `pranchacode` l.673). Antes desta opção o cartão
*engolia* o resto da linha (o `overflow: hidden` do cartão), o que era pior do
que não quebrar.

O campo **Quebrar linhas longas**, no inspetor, tem duas posições:

| Opção | Na folha | Na impressão |
|---|---|---|
| **sim** (padrão) | quebra nos espaços; token comprido demais quebra em qualquer ponto | igual |
| **não** | a linha rola na horizontal dentro do cartão | quebra de todo jeito |

A impressão quebra sempre porque é o que o PDF faz. Para o PDF *não* quebrar
seria preciso uma opção nova no `artbook.cls` — o `\begin{codigo}` não aceita
isso hoje, porque as opções do `listings` são fixadas pelo `tcolorbox` na
abertura da caixa.

### Prancha: edição na própria página

A prancha é uma página inteira, fora da grade de texto. Ela começa sem número
e sem título: use **+ título** se quiser um cabeçalho, digite nele na folha e
use o **✕** ao lado do título para retirá-lo por completo. Clique também na legenda,
no crédito ou no código **na própria folha** para escrever.
Com a prancha selecionada, o inspetor oferece a escolha do fundo: degradê escuro
(sem fólio) ou branco (com fólio). O raio do degradê é fixo em 0,62 da altura do
papel, como em `artbook.cls`. **Clique numa célula** (a figura ou o código) e o
painel da direita passa a editar só ela — linguagem do código, etiqueta, largura,
imagem e crédito —, com o botão **← Opções da prancha** para voltar. A célula
escolhida fica contornada de tracejado na folha. Com a figura selecionada,
`Delete` limpa só o arquivo daquela imagem (o `Ctrl+Z` traz de volta).

Na parte inferior da prancha, os botões **+ figura e código**, **+ figura** e
**+ código** acrescentam linhas empilhadas. Uma linha com os dois usa 46% da
mancha para a figura e 50% para o código; uma linha com apenas um deles usa
a largura inteira. Ao passar o ponteiro sobre uma linha, aparecem os comandos
para movê-la. O **✕** de cada figura ou código remove só aquele item; se for o
último da linha, a linha também desaparece. Escolher imagem e largura, trocar a
linguagem e escrever a etiqueta podem ser feitos no painel da direita (ao clicar
na célula) ou nos comandos **imagem** e **código** da folha; os dois lados leem e
gravam o mesmo campo. Essas opções e os controles não saem na impressão.

As imagens escolhidas são copiadas para `imagens/` na raiz do projeto. Assim,
continuam disponíveis após recarregar a página e o caminho funciona também no
LaTeX exportado. PNG e JPEG são preservados; outros formatos reconhecidos pelo
navegador são convertidos para PNG. O limite por imagem é 40 MB. Abra o editor
com `python3 web/servidor/serve.py` para usar o botão de seleção.

As linhas são exportadas para os ambientes `prancha`, `pranchalinha` e
`pranchacelula` da classe. A numeração de figuras e programas acompanha a ordem
dos blocos. Créditos vazios omitem o travessão tanto no HTML quanto no LaTeX.
Figura de prancha com **etiqueta** sai com `\label{}` depois do
`\refstepcounter{figure}`, então o `\ref{}` do texto aponta para ela como
apontaria para um bloco Figura.
Documentos salvos com o modelo antigo de prancha são convertidos para uma
linha editável ao abrir. Se o conteúdo ultrapassar a altura da página, o editor
mostra um aviso para dividi-lo entre pranchas.

### Modelos da prancha (os mockups)

No inspetor, **Modelo da página** troca o modelo livre por um mockup que
distribui as figuras na mancha. O seletor mostra o desenho de cada um, montado a
partir da própria grade — o desenho não pode divergir do que a folha e o `.tex`
fazem. Os onze modelos:

| Modelo | Figuras | Disposição |
|---|---|---|
| Livre (linhas) | — | as linhas de figura e código de sempre |
| Figura única | 1 | a mancha inteira |
| Duas colunas | 2 | 6 + 6 |
| Destaque + 2 | 3 | uma de 12 em cima, duas de 6 embaixo |
| Grade 2×2 | 4 | 6 + 6, duas linhas |
| Grade 3×2 | 6 | 4 + 4 + 4, duas linhas |
| Grade 2×3 | 6 | 6 + 6, três linhas |
| Grade 3×3 | 9 | 4 + 4 + 4, três linhas |
| Mosaico em faixas | — | uma figura por linha, cada uma na largura inteira (cresce com as figuras) |
| Mosaico | — | uma grande à esquerda (8), as outras empilhadas à direita (4) |
| Coluna dupla | — | duas colunas verticais independentes (6 + 6) |
| Figura na dobra | 1 | a mesma imagem partida entre as DUAS páginas do par |

As figuras vêm das linhas da prancha, na ordem: a primeira figura da lista ocupa
o primeiro slot, e assim por diante. Nos mockups **a legenda não é desenhada** —
o autor pediu a disposição, e o crédito/legenda continuam guardados no documento
(caso volte ao modelo Livre). A **etiqueta** continua valendo: o `\label{}` sai
igual, e o `\ref{}` do texto resolve. Células de código e figuras que não cabem
no modelo **ficam guardadas**, com aviso no inspetor e na folha — trocar de
modelo não perde nada.

A grade é a mesma do `.cls`: 12 colunas, vão de 4 mm entre células da linha e
18 pt entre linhas (`\prancha@vao` e `\pranchalinhasep`). Cada linha do mockup
vira uma `pranchalinha`, e cada figura uma `pranchacelula{n}` com a imagem em
`width=\linewidth`; o mosaico e a coluna dupla, que empilham figuras sem
alinhar as linhas, saem como duas `minipage` dentro de uma célula de 12.

**Recortar para preencher a célula** (o campo ao lado do Modelo) deixa as
figuras do MESMO tamanho: cada uma preenche a sua célula e o excesso é cortado
no centro, em vez de a imagem entrar pela largura e sobrar altura. Vale nos
modelos de grade e de colunas; no Livre e na dobra o campo nem aparece. Na folha
é o `object-fit: cover` da célula; no `.tex`, a macro `\pranchacobrir` escala a
figura para cobrir a caixa e corta o que sobra com o `\clipbox` do `trimclip` —
o pacote só entra no preâmbulo quando alguma prancha pede recorte. As faixas
têm altura fixa (a mancha dividida pelas linhas do modelo), o que é o que faz
todas as células ficarem iguais.

**Sangrar na página inteira** (o campo ao lado) faz o conteúdo ocupar o PAPEL
todo — 176×240 mm, por baixo das margens da mancha — e a página sai sem fólio.
No `.tex` é a opção `sangrar` do `.cls`: a largura e a altura padrão passam a ser
as do papel e o conteúdo é ancorado no canto superior esquerdo. Com recorte as
faixas fecham exatamente nas bordas (o `.cls` deixa um vão depois da última
linha, e ele cai fora do papel); sem recorte, o conteúdo fica centrado na
vertical, como nas outras páginas.

**Vão entre as figuras** (em mm, ex.: `2`) troca de uma vez o espaço entre as
faixas e entre as colunas — na folha e no `.tex` (`vao` e `entrelinhas` do
`.cls`). Vazio, vale o padrão do livro (4 mm na horizontal, 18 pt entre linhas);
o mosaico em faixas nasce com 2 mm, mais colado. Valor que não dá para ler cai no
padrão, em vez de quebrar o `.tex`.

**A figura na dobra** é um caso à parte: a prancha vira duas páginas seguidas e
a imagem, uma só, entra com o dobro da mancha — a página ímpar mostra a metade
esquerda e a par a direita. No `.tex` o recorte é `graphicx` puro
(`trim`+`clip`), com a metade tirada da largura NATURAL da imagem, medida com
`\settowidth` (o `trim` é em unidades nativas). As duas páginas saem com
`entrelinhas=0mm`: a dobra tem UMA linha e nenhuma depois, e o vão final
(`\pranchalinhasep`, 18pt) não separa nada — com ele, uma imagem que ocupa a
mancha inteira estourava a altura disponível (medido: 570,8pt de conteúdo num
quadro de 557,7pt). Conferido no PDF: cada página mostra a sua metade em
**136,0 × 195,8 mm**, exatamente a mancha, e só uma cor. Como a dobra depende da
paridade, o editor avisa quando a primeira metade cai numa página par — no livro
as duas sairiam trocadas.

### As células da prancha na barra lateral

A prancha aparece na lista da esquerda com as células dela numa **sublista
indentada**: uma linha por linha da prancha, com o número que ela tem no PDF
(Figura 3, Programa 2), o começo da legenda e os botões **↑**, **↓**, **↗** e
**✕**. Clicar numa célula da sublista faz o mesmo que clicar nela na folha: abre
o painel daquela célula no inspetor.

A sublista é o caminho do ARRASTO, nos dois sentidos — e é ela que decide onde
cada coisa fica:

| Arrasto | O que acontece |
|---|---|
| Figura ou Programa do fluxo → para dentro da prancha | vira célula na posição em que foi solto; o bloco sai do fluxo |
| Célula → para o fluxo | vira bloco (uma linha "figura e código" vira DOIS: a figura e o programa) |
| Célula de uma prancha → para outra prancha | muda de dona, sem passar pelo fluxo |
| Célula → dentro da mesma prancha | troca a ordem das linhas |
| Parágrafo, equação, tabela… → para dentro da prancha | não entra: só figura e programa viram célula |

O **↗** faz o mesmo que arrastar a célula para fora, sem o mouse: os blocos
entram logo DEPOIS da prancha. O **✕** apaga a célula de vez. O arrasto inteiro é
UM passo do `Ctrl+Z`, por mais células que ele mexa.

Quando a prancha fica com mais figuras do que o modelo desenha, ela sobe **um
degrau** da escada de mosaicos — `Figura única → Duas colunas → Destaque + 2 →
Grade 2×2 → Grade 3×2 → Grade 3×3 → Mosaico em faixas` — até o primeiro que
comporte todas. O modelo que o autor escolheu nunca é trocado por outro que já
sirva, ninguém desce a escada, e os modelos sem teto (Livre, Mosaico, Coluna
dupla, Faixas) nunca mudam.

### Citar e referenciar

A citação é escrita no texto **como no LaTeX** — o comando fica na marcação e o
`.tex` exportado leva ele literal, então quem resolve de verdade é o
`abntex2cite`:

| No texto | Na folha | No `.tex` |
|---|---|---|
| `\cite{silva2020}` | (SILVA, 2020) | igual |
| `\citeonline{silva2020}` | Silva (2020) | igual |
| `\cite{a,b}` | (SILVA, 2020; SOUZA, 2019) | igual |
| `\cite{naoexiste}` | (naoexiste?) | igual — chave errada fica visível, como o `?` do BibTeX |

A entrada mora no bloco **Referência (ABNT)** (paleta): cole uma entrada BibTeX
completa em um único campo. O editor reconhece a chave para o `\cite{...}` e
extrai autoria, título, ano e dados editoriais para a referência na folha. O
`.bib` preserva os campos da entrada original, como periódico, páginas e DOI.
Referências antigas continuam editáveis: o painel monta uma entrada BibTeX a
partir dos campos já salvos.
Essa entrada não é desenhada no meio do texto: vira a página **Referências** no
fim do livro, com as entradas em ordem alfabética de sobrenome e o ano desambiguado
(`2020a`, `2020b`) quando o mesmo autor tem duas obras no mesmo ano.

**Só entram na lista as obras citadas** — é o comportamento do BibTeX e do
`abntex2cite`, e é dinâmico: tirar o `\cite` do texto tira a entrada da
página. Para listar todas as declaradas existe a caixinha **listar todas** na
barra da esquerda, que é o `\nocite{*}` do LaTeX (e sai no `.tex` como tal).
A mesma caixinha diz quantas estão citadas, e cada linha da lista de blocos
marca a referência como *citada* ou *não citada* — é a resposta para "por que
não apareceu a página de Referências?".

### Referência cruzada (`\ref`)

Figura, tabela e equação têm o campo **Etiqueta** no inspetor (o `\label{}`).
A figura **dentro de uma prancha** também tem: clique na célula da figura e o
campo aparece no painel da direita.

| Bloco | Etiqueta | No texto | Na folha | No `.tex` |
|---|---|---|---|---|
| Figura | `fig:curva` | `\ref{fig:curva}` | Figura 2 | `Figura~\ref{fig:curva}` |
| Figura na prancha | `fig:curva` | `\ref{fig:curva}` | Figura 2 | `Figura~\ref{fig:curva}` |
| Tabela | `tab:dados` | `\ref{tab:dados}` | Tabela 1 | `Tabela~\ref{tab:dados}` |
| Equação | `eq:energia` | `\eqref{eq:energia}` | (3) | `\eqref{eq:energia}` |

A numeração é dinâmica nos dois lados: mover um bloco renumera a folha e o PDF.
O inspetor lista as etiquetas existentes para copiar. Etiqueta que não existe
vira `??`, como no LaTeX.

Duas decisões que valem saber:

- **Equação só é numerada se for para ser citada** (etiqueta preenchida ou
  "Numerada = sim"). Sem número ela sai como `\[ ... \]`; com número, como
  `\begin{equation}\label{...}`, que é quem numera no PDF.
- **Código não tem etiqueta.** O `codigo` do `.cls` é um trecho sem contador
  (quem conta é o `codepage`), então um `\ref` para ele daria `??` no PDF — não
  oferecemos o que não funcionaria.

### Bibliografia no PDF

O botão `.tex` baixa o capítulo **e** o botão `.bib` baixa o `referencias.bib`
gerado das entradas. Os dois andam juntos: no fim do `.tex` sai
`\referencias{referencias}`, que é o comando do `.cls`. Compilar é o de sempre:

```sh
pdflatex capitulo && bibtex capitulo && pdflatex capitulo && pdflatex capitulo
```

Conferido aqui: o `.bib` gerado é BibTeX válido (o `bibtex` resolve as chaves e
gera os `\bibitem`). O estilo ABNT (`abntex2-alf.bst`) não está instalado neste
TeX Live local — no Overleaf, que é onde o `main.pdf` foi compilado, ele está.

### Modo literal: o texto onde você digitou

A composição normal é a do LaTeX: espaços colapsam e uma linha em branco separa
parágrafos. Isso é o certo para prosa, e errado para poema, letra de música,
diagrama em espaços ou qualquer coisa com indentação.

A opção **Documento → Texto literal** troca o modo do documento inteiro:

| | Desligado (padrão) | Ligado |
|---|---|---|
| Espaços múltiplos | viram um espaço | ficam como digitados |
| Quebra de linha | vira espaço | fica como digitada |
| Linha em branco | separa parágrafos | é uma linha vazia dentro do mesmo bloco |
| `Enter` em parágrafo | começa outro parágrafo | quebra a linha |
| Composição | justificado dos dois lados | linha terminada com `Enter` sai à esquerda |
| No bloco | vários `<p>` | **um** parágrafo, `white-space: pre-wrap` |

O modo é do documento (não de cada bloco) e sobrevive ao F5. Alternar não perde
texto: o que está guardado fica guardado — ligar o modo literal depois de o
LaTeX já ter colapsado espaços não os traz de volta, porque eles já não existiam
na marcação.

A indentação da primeira linha é preservada; numa quebra de página o espaço do
começo da sobra não volta (no alto da página não haveria o que indentar), que é
o mesmo que o TeX faz com a cola do topo.

No `.tex` exportado o LaTeX continua colapsando espaços — para levar o
alinhamento literal para o PDF seria preciso `verbatim`, que ainda não tem bloco.

### Equações

Duas formas, como no LaTeX:

| No texto | Vira |
|---|---|
| `$x=3$` | equação no meio da linha |
| `$$x=3$$` | equação em linha própria, centralizada |

O botão **Equação** da paleta cria um bloco só para ela — é o jeito recomendado
para uma equação destacada, porque aí ela é um bloco como qualquer outro (move,
duplica, vai para a coluna estreita). Nessa coluna o `.tex` sai como
`\sideequation{...}`, que é o comando do `.cls` que encolhe a fórmula para
caber nos 38,76mm.

**Editar:** clique na equação na folha. Abre o editor do [MathLive](https://mathlive.io)
num painel flutuante, com barra de símbolos, teclado virtual e LaTeX de ida e
volta. `Esc` ou **concluir** grava e volta para a folha.

**Ambiente de várias linhas** (`\begin{align*}…\end{align*}`, `gather`, `multline`)
é aceito no campo LaTeX, e o `.tex` trata cada caso: como BLOCO ele sai **como
está** — o ambiente já é display, e embrulhá-lo em `\[ … \]` ou num `equation`
daria o erro *"Erroneous nesting of equation structures"* do amsmath. Onde ele
precisa entrar DENTRO de outro modo matemático — a legenda da figura (`$…$`) e o
`\sideequation` da coluna estreita — ele vira o **irmão interno**
(`aligned`/`gathered`), que é a saída que o próprio amsmath sugere. Ambiente com
`*` que o autor numerou perde o asterisco (é ele que impede a numeração) e a
etiqueta entra logo depois do `\begin`. Matriz e `cases` não são afetados: já
vivem em modo matemático. O `check-latex.py` compila os dois caminhos.

Três detalhes que valem saber:

- **`limpar` antes de trocar tudo.** Selecionar tudo (`Ctrl+A`) e digitar um
  comando (`\beta`) faz o MathLive engolir a barra invertida. O botão `limpar`
  esvazia o campo e devolve o cursor, sem esse problema.
- **Comando no fim é comitado ao concluir.** `\beta` e `\int` só existem
  depois de "completados" (espaço, `_`, `{`); o painel chama o `complete` antes
  de ler o valor, senão a última coisa digitada se perderia.
- **O MathLive normaliza o LaTeX.** `\frac{1}{3}` volta como `\frac13` e os
  espaços supérfluos somem. É LaTeX equivalente — o `.tex` exportado compila
  igual (conferido com `pdflatex`).

O desenho na folha é **estático** (`convertLatexToMarkup`), não um componente
vivo: a página continua sendo HTML medível pelo paginador, e o editor só existe
enquanto o painel está aberto. As fontes são as KaTeX que vêm no pacote, e a
equação acompanha o corpo do texto — numa nota lateral de 8pt ela sai menor,
como no TeX. O MathLive é vendorizado (1,2MB com as fontes) para o editor não
depender de CDN.

### Figura de uma equação (Plotly)

Um **bloco Equação** pode virar figura. O gráfico é desenhado com o
[Plotly](https://plotly.com/javascript/) pelo motor de figuras que veio do
nuwell-frontend (`vendor/nuwell-plot/`; o README da pasta explica a procedência,
as versões fixadas e como regerar o bundle).

**Onde fica a opção.** No painel da direita ("Editar bloco") e no painel
flutuante da equação, os dois com o mesmo controle: um seletor com os tipos que
aquela equação aceita, o botão **Gerar figura** e, depois de gerada, a altura do
quadro e o **Remover figura**.

**Quais equações têm a opção.** Só o **bloco Equação**. `$x=3$` no meio do texto
e `$$x=3$$` dentro de um parágrafo **não** ganham — a regra é "não é equação no
meio do texto".

**Quais figuras aparecem.** O motor classifica o LaTeX e devolve os tipos
possíveis, cada um com o rótulo do botão:

| Equação | Figuras oferecidas |
|---|---|
| `y = x^2` | Gráfico 2D |
| `r = 2\cos\theta` | Curva Polar |
| `z = x^2 - y^2` | Superfície 3D **e** Mapa de Contorno |
| `\frac{dy}{dx} = y - x` | EDO 1ª Ordem — Campo de Direções |
| `\int_0^1 x^2\,dx` | Integral Definida |
| `\vec F(x,y) = (y,-x)` | Campo Vetorial 2D |
| `2x + 3y \le 6` | Semiplano / Restrição 2D |
| `x = 3` | **nenhuma** — e o painel diz o motivo |

Quando não há figura, o painel explica a recusa em vez de sumir: "o lado direito
`3` nao parece uma expressao matematica interessante para plot".

**Na folha, a figura TOMA O LUGAR da equação, e a equação vira a legenda** dela
— na **mesma convenção das outras figuras**: rótulo `Figura N` em
negrito-itálico sublinhado, travessão, o crédito (editável na folha, como no
bloco Figura) e o texto recuado 0,5cm pelo `\captionlegendindent`. O que vai no
lugar do texto é o desenho da equação, começando no MESMO recuo da legenda de
uma figura comum — não centralizado, que era o que o empurrava para a direita do
gráfico. Clicar nele abre o editor de equação, igual a clicar na equação abria.

O `N` sai da **contagem de figuras do documento**, a mesma dos blocos Figura e
das células de figura da prancha: uma equação com figura, no meio de duas
figuras PNG, é a "Figura 2" e as vizinhas viram 1 e 3.

#### Configurações da figura

Aberta a figura, o painel da direita (e o flutuante) ganha **Configurações da
figura**: as mesmas opções que o app do nuwell oferece no menu "Configurações"
dele, com os mesmos nomes. Quais aparecem **depende do tipo** — uma reta não tem
escala de cores, uma superfície tem. (O **campo vetorial 2D** é o caso à parte:
ele não usa este recorte por tipo, e sim o esquema da view; ver a nota abaixo da
tabela.)

| Opção | Tipos |
|---|---|
| Mostrar Grade de Fundo | todos |
| Mostrar Numeração dos Eixos | todos |
| Mostrar Legenda da Figura | curvas, polares, paramétricas, EDOs, integrais |
| Manter Proporção 1:1 dos Eixos | 2D, EDOs, integrais |
| Mostrar Grade sobre a Superfície | 3D |
| Mostrar Escala de Cores (Colormap) | 3D, mapa de contorno, EDP |
| Esquema de Cores do Gráfico | 3D, mapa de contorno, EDP (25 paletas) |
| Enquadrar a janela (`x`/`y` mínimo e máximo) | curvas, polares, restrição linear, EDOs, integrais |
| Recorte da malha (`domain`, `u`/`v`/`z`) | superfícies, contorno, EDP, campos vetoriais |

O **campo vetorial 2D** não entra nesse recorte: o painel mostra o **esquema da
view** do nuwell ("Configurações do Campo Vetorial") — linhas de fundo e
densidade, linhas de corrente de Jobard–Lefer, grade, paleta, partículas,
velocidade, rastro, domínio, legenda e o limite de FPS. Ele também não é Plotly:
quem desenha é o motor de **canvas** (ver abaixo). Por isso o tipo não oferece o
1:1 nem a numeração dos eixos do recorte genérico.

Três coisas que valem saber, e que vêm do comportamento do nuwell:

- **A proporção 1:1 é por tipo, e o padrão não é sempre "ligado".** Em cônicas,
  paramétricas e 3D o padrão é 1:1 (um círculo tem de parecer redondo; em 3D é
  1:1:1, "esfera redonda"). Em **funções explícitas, polares, EDOs, integrais e
  campos vetoriais o padrão é DESLIGADO** — forçar 1:1 estoura o eixo X para
  caber a altura e a curva vira um risco no centro. Era o defeito que aparecia
  na figura da integral.
- **"Enquadrar" e "recorte" são coisas diferentes.** A janela só mexe no range
  do gráfico (não reamostra nada); o recorte substitui o domínio da malha
  amostrada. Os campos vazios significam **automático**.
- **A janela quer o PAR.** O motor manda `null` no lado que ficou vazio, e o
  Plotly volta ao automático quando um dos lados é nulo: preencher só `x
  mínimo` não muda o desenho. Preencha mínimo e máximo. E com o **1:1 ligado**
  o Plotly *expande* o range que você pediu para satisfazer a proporção — é
  comportamento dele, não da janela.
- **Sem legenda, o rodapé volta para o desenho.** O Plotly reserva 80px embaixo
  para a legenda horizontal; desligada a legenda, essa faixa ficava vazia e o
  gráfico não crescia (medido: 98px de desenho em 227px de quadro). O editor
  devolve o espaço com `automargin`, e o desenho passa a usar 172px — a legenda
  da figura no livro fica logo abaixo do gráfico, sem faixa em branco. O quadro
  em si NÃO muda de altura, então a paginação continua previsível.
- **Sem título, a faixa de cima também volta.** O Plotly reserva **100px no
  topo** para o título (no nuwell o overlay tem um: "Click to enter Plot
  title"). Aqui o título é a própria equação, que sai como legenda da figura, e
  nenhum tipo desenha título — mas a faixa continuava reservada: numa figura de
  70mm (265px) o desenho só começava a **100px** do topo e a ODE de 1ª ordem
  ocupava 89px dos 265 (34%), com um vão branco enorme entre ela e o bloco
  anterior. O editor devolve a faixa (12px, a folga do rótulo do tick mais
  alto) e o desenho passa a ocupar 164px dos 265. Vale igual para as figuras que
  pediam 20/32/70px de topo (integral, explícita, campo vetorial). A sonda do
  motor (`testes/motor.html` + `check-figura.py --conferir-motor`) mede as duas
  faixas em todos os tipos e reprova o desenho que não começa junto do topo.

O que o documento guarda é **só o que você mudou** — uma figura no padrão não
ocupa espaço no `projeto.ndjson`, e um padrão melhor pode chegar depois a quem
nunca mexeu naquele campo. O que não é oferecido para o tipo é descartado ao
carregar, então um NDJSON editado à mão não deixa a figura torta. A etiqueta do bloco passa
a valer como etiqueta de **figura** enquanto houver figura (é o que o `\ref` no
texto mostra), embora o `.tex` continue saindo com a equação — a nota abaixo
explica essa assimetria.

O gráfico é **interativo** (zoom, hover, girar os 3D). Isso tem uma consequência
técnica que vale registrar: a folha é reconstruída inteira a cada redesenho, e
um componente vivo dentro dela seria destruído a cada tecla digitada. Quem
resolve é o satélite `src/ui/figura-plot.mjs`, no mesmo padrão do navegador de
páginas: ele observa `#paginas` e, a cada desenho, **move o nó já desenhado** de
volta para o quadro (preservando o zoom do usuário) em vez de chamar o Plotly de
novo. O que sai da folha é purgado com `Plotly.purge`.

O **campo vetorial 2D** foge disso em dois pontos: quem desenha é o motor de
CANVAS (`src/math/figuras-campo.mjs`), não o Plotly, e o descarte é
`engine.destroy()`. A MESMA montagem serve à folha e à exportação do PNG —
superfície com as duas camadas e a legenda —, porque duas versões divergiriam e
o PDF passaria a mentir sobre o que o autor vê. O satélite nasce **parado** e só
anima com a figura à vista (`IntersectionObserver`), e a roda do mouse e a barra
de Espaço ficam com a folha: o construtor do motor as registraria e roubaria a
página, que é um texto editável. O enquadramento fica com os campos do painel,
que são persistidos.

A altura do quadro é **fixa em mm** (`--plot-altura`), e isso não é estética: o
paginador mede cada bloco num medidor sem gráfico dentro, e um quadro de altura
variável mediria diferente nos dois lugares.

**O `.tex` leva a FIGURA**, e não a equação. Na exportação (o botão `.tex` e o
pacote `.zip`), cada bloco Equação com figura vira um **PNG** gerado pelo próprio
Plotly e sobe para `imagens/` do projeto — o mesmo caminho de qualquer imagem
escolhida à mão, então o pacote a leva junto e o PDF fica **igual à folha**: o
gráfico no lugar da equação, a equação como legenda e o bloco na contagem das
**figuras** (`sidefigure` + `\sidecaption`, com `\refstepcounter{figure}` e o
`\label{}` da etiqueta). Antes disso o PDF trazia `\[ y = x^2 \]` e o bloco
contava como "Equação M", enquanto a tela dizia "Figura N": **a assimetria entre
a tela e o PDF acabou.**

Quatro decisões que valem saber:

- **300 dpi.** O quadro tem tamanho físico conhecido (a largura da coluna × a
  altura que você escolheu, em mm), e o CSS do editor desenha 96 px por
  polegada; o PNG sai com `escala = 300/96` — 1068 px de largura numa coluna de
  texto de 90,44 mm. O `.tex` entra com `width=\linewidth`, então a altura no
  papel vem da proporção do PNG, que é a do quadro.
- **É o que está na tela.** Se você deu zoom ou arrastou o gráfico, é isso que
  vai para o PNG: o quadro vivo da folha é reusado. Se ele não estiver mais no
  documento (o satélite guarda no máximo 12 gráficos vivos), a figura é
  redesenhada no mesmo tamanho — e aí sai no estado das configurações, porque o
  zoom vive só no nó, não no documento.
- **Assinatura.** O caminho do PNG fica no bloco junto com a assinatura do
  quadro: equação + tipo + altura + opções + tema + tamanho + dpi **+ o estado da
  vista** (zoom/pan dos eixos, câmera do 3D e as séries escondidas na legenda).
  Exportar de novo sem mexer em nada **não regenera nem sobe nada**; dar zoom e
  exportar de novo gera outro PNG, com o zoom — foi um defeito real: sem o estado
  na assinatura, a segunda exportação reaproveitava a imagem antiga.
- **Se o PNG não puder ser gerado** (o motor não carregou, a equação deixou de
  ser plotável), a exportação continua e aquele bloco sai como equação, com
  aviso na tela — melhor um `.tex` que compila do que um pacote quebrado.

O `.tex` e o `.zip` viraram **assíncronos** por causa disso: os dois esperam as
figuras antes de gerar o arquivo (com "gerando as figuras…" no rodapé). O `.bib`
não mudou.

Três detalhes de operação:

- **A equação pode ser editada com a figura no lugar.** Se o tipo escolhido
  deixar de servir depois da edição, o quadro avisa e o painel sugere gerar de
  novo; nada é apagado sozinho.
- **O motor só carrega quando é preciso.** São 6 MB (`mathjs` + `nerdamer` +
  Plotly) num `import()` dinâmico, na primeira vez que uma figura é pedida ou
  desenhada. Quem não usa figura não paga.
- **Regerar o motor:** `./web/vendor/nuwell-plot/construir.sh` (usa npm num
  diretório temporário, como o `vendor/cola/`). O script confere sozinho que o
  artefato ficou autocontido e que classifica.

### Imprimir (PDF) com as cores

O papel leva `print-color-adjust: exact` em tudo (`.papel, .papel *`): é o que
manda o navegador **não economizar tinta** na hora de imprimir. Sem isso, o modo
econômico derruba o degradê do cartão de código e os fios — o sintoma é o
cartão sair branco no PDF, sem as palavras-chave em mostarda.

Conferido nos dois modos: com `print-color-adjust: exact`, o degradê sai igual
com a opção "Gráficos de segundo plano" ligada **ou** desligada (medi: 47.821
pixels do degradê nos dois casos). Se algum navegador ou versão ainda ignorar,
aí sim vale marcar no diálogo:

- Chrome/Chromium: **Gráficos de segundo plano** (*Background graphics*)
- Firefox: **Imprimir cores e imagens de fundo** (*Print backgrounds*)

A prancha escura é o caso extremo: o fundo é um `radial-gradient` de página
inteira. Ele imprime igual nos dois modos (conferido no PDF: o degradê sai
inteiro com a opção ligada ou desligada).

### Como validar

```sh
./web/testes/check.sh          # estático + servidor (exit != 0 se algo falhar)
```

Roda cinco verificações: sintaxe de cada `.js` **e `.mjs`** como ESM (o
`node --check` sozinho é cego para módulos), imports resolvendo para arquivos
existentes (`.ts` só vale dentro da árvore vendorizada do motor de figuras, onde
quem resolve é o esbuild), `<script src>`/`<link href>` do HTML existindo,
`url()` do CSS (os `.otf`) existindo, e um smoke test de servidor comparando o
`sha256` do disco com o do que foi servido. Se algo reprovar, o relatório diz
o quê.

As figuras Plotly têm prova própria, em Chromium headless — três frentes
independentes, que dá para rodar uma de cada vez:

```sh
./web/testes/check-figura.py --conferir-motor   # classificação + os 12 desenhos
./web/testes/check-figura.py --conferir-folha   # gráfico no lugar da equação
./web/testes/check-figura.py --conferir-fluxo   # os dois painéis, do gerar ao remover
./web/testes/check-figura.py --conferir-opcoes  # as configurações: padrão, efeito e F5
./web/testes/check-figura.py --conferir-png     # exporta e confere a figura no .tex
```

O `--conferir-motor` abre `testes/motor.html`, que é sonda e não rota do editor:
útil para separar "o motor quebrou" de "o editor quebrou".

O `.tex` exportado tem prova própria contra a classe, e ela roda dentro do
`check.sh` (pula com aviso se não houver `xelatex` na máquina):

```sh
./web/testes/check-latex.py          # compila o corpus de todos os blocos
./web/testes/check-latex.py --manter # deixa a pasta para inspecionar o PDF
```

Ele gera, pelo exportador de verdade (`testes/gerar-auditoria.mjs`), um
documento com **todos os tipos de bloco e todos os modelos de prancha** (as duas
páginas da dobra inclusive), compila com `xelatex` + `bibtex` contra o
`artbook.cls` que vai no pacote e reprova se houver erro, `Overfull \vbox`,
citação não resolvida ou prancha mais alta que a coluna. É a diferença entre
"o texto gerado está certo" (o que o `exportar.test.mjs` confere) e "o LaTeX de
verdade aceita esse texto".

```sh
python3 web/servidor/serve.py 8801 &
python3 web/testes/comparar.py --porta 8801 --paginas 1,2,3
```

O `comparar.py` renderiza as páginas do `main.pdf` a 300 dpi, tira retrato de
cada `.papel` na **mesma** resolução e escreve em `web/comparacao/`:

- `lado-a-lado-NN.png` — editor à esquerda, PDF à direita;
- `sobreposicao-NN.png` — editor em ciano, PDF em magenta, coincidência em
  preto. Serve para ver o alinhamento de régua, margem e coluna;
- a diferença média de tinta, para acompanhar a evolução.

Comparar só faz sentido enquanto o conteúdo for o mesmo: use o botão
**exemplo** (carrega a Aula 01) antes de rodar.

## Atalhos e botões

| Ação | Como |
|---|---|
| Criar bloco | botão na paleta (o bloco novo nasce selecionado) |
| Editar o texto | clique na folha e digite (ver "Editar", acima) |
| Selecionar | clique na lista (o bloco pisca e a folha rola até ele) ou no bloco na folha |
| Limpar a imagem selecionada | clique na imagem (ou na célula da prancha) e `Delete` — o bloco fica, só o arquivo sai; `Ctrl+Z` traz de volta |
| Reordenar | arraste a linha na lista (ou use `↑ ↓`) |
| Mover / duplicar / excluir | botões na lista (`↑ ↓ ⎘ ✕`), que aparecem com o ponteiro em cima da linha |
| Pôr uma figura (ou um programa) dentro da prancha | arraste o bloco para a sublista da prancha |
| Tirar uma célula da prancha | arraste-a para o fluxo, ou use `↗` na linha dela (`✕` apaga) |
| Trocar de coluna | seletor no inspetor (nota lateral, citação, figura, código) |
| Desfazer / refazer | `Ctrl+Z` / `Ctrl+Shift+Z` (ou `Ctrl+Y`) |
| Texto literal (espaços/quebras como digitados) | **Documento → Texto literal** |
| Zoom | **Exibição → Zoom e encaixe** (`−`, `+`, largura / página inteira) |
| Exportar o texto do livro | **Arquivo → Código LaTeX** (baixa o capítulo com `gridstart`/`gridmid`/`gridend`) |
| Gerar PDF | **Arquivo → Imprimir / PDF** (ou `Ctrl+P`); usa o papel do perfil selecionado |
| Salvar | automático em `localStorage` |

O `.tex` exportado compila com o `artbook.cls`: conferido com `pdflatex` no
próprio projeto (o único aviso é o `T1/cmtt/b/n` do `listings`, que já existe no
documento original).

## Próximos passos

1. **Hifenização em português** no paginador, se o número de páginas precisar
   bater com o PDF.
2. **Importar `.tex`**: o inverso do botão `.tex`, para abrir uma aula já
   escrita sem redigitar.
