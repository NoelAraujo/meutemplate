/**
 * O GUIA DE USO que vai para a pasta do projeto (`GUIA-RECURSOS.md`).
 *
 * Fonte ÚNICA do texto: o `docs/guias/GUIA-RECURSOS-EXERCICIOS-DIAGRAMAS.md`
 * do repositório é o espelho deste arquivo, e um teste compara os dois — assim
 * o professor que abre a pasta e o desenvolvedor que lê o repositório veem
 * exatamente a mesma instrução.
 *
 * Ele é regravado por "IA → Atualizar arquivos do agente" junto com o
 * `AGENTS.md`, a skill e a CLI.
 */
export const GUIA_RECURSOS = `# Guia dos recursos novos — exercícios, material do aluno e diagramas

Este guia mostra **como usar** o que foi entregue depois do uso em aula: a
página de exercícios, as versões do aluno e do professor, o espaço para resposta
impressa, os diagramas a partir de JSON e os comandos novos da CLI. Ele é
prático: cada seção diz onde clicar ou o comando a rodar.

> **Decisão de produto (27/10/2026):** os alunos respondem **no papel** — todo o
> material é impresso. Por isso o exercício reserva **linhas pautadas** e não
> existe campo de resposta no site.

---

## 1. Templates simples: página limpa (1 ou 2 colunas)

Dois templates do grupo **Autoral** nascem em branco — nada é obrigatório. Servem
para o professor montar a folha do jeito que quiser, sem capa, sumário ou normas
de instituição:

| Template | Composição | Para quê |
|---|---|---|
| **Página limpa · 1 coluna** | A4, uma coluna de 175 mm | texto corrido, resumo, anotação, prova |
| **Página limpa · 2 colunas** | A4, duas colunas **iguais** (83,5 mm cada, 8 mm de vão) | ficha de exercícios, handout, jornal, resumo em duas colunas |

- **Como escolher:** chip do projeto → **Documento → Template…** → cartão
  **Autoral** → *Página limpa*. A escolha fica no projeto.
- A folha abre **vazia**: sem capa, folha de rosto, sumário, listas ou
  pré-textuais. Todos os blocos continuam disponíveis.
- Na versão de **duas colunas**, o inspetor mostra **Coluna** para **qualquer
  bloco**: *esquerda* é a coluna de texto, *direita* é a de notas. Sem escolha, o
  bloco vai para a esquerda; o conteúdo de uma coluna **não continua** na outra.
- O PDF sai em **A4** com margens de 17,5 mm, corpo serifado de 11 pt (entrelinha
  17 pt), títulos em preto sem régua e fólio discreto no pé.
- No LaTeX, os dois usam a classe \`article\` do TeX Live com o adaptador
  \`meutemplate-limpo\` (uma coluna) ou \`meutemplate-limpo-duas-colunas\` (grade em
  \`paracol\`, texto à esquerda e notas à direita) — o pacote \`.zip\` já leva os dois.
- Numeração de figuras, tabelas, equações e programas é automática; legenda,
  crédito e etiqueta ficam no próprio bloco.

---

## 2. Exercícios no editor

Um exercício **não é um tipo de bloco**: é uma sequência de blocos comuns que
compartilham o mesmo **grupo**. Enunciado, código, figura, nota lateral, dica e
resolução continuam sendo blocos normais — cada um com o seu tipo e o seu ID.

### Criar

1. Abra o projeto no editor (\`npm run dev\` em \`frontend/\`, depois
   <http://127.0.0.1:5200>).
2. Na aba **Inserir** do ribbon, em **Exercícios**, escolha:
   - **Exercício proposto** — título numerado + enunciado + caixa com gabarito;
   - **Exercício resolvido** — título numerado + enunciado + resolução (é gabarito).
3. Preencha os textos na folha. O bloco novo já vem selecionado.

### Marcar o papel de cada bloco

No inspetor, em **Material do bloco**:

| Campo | Para quê |
|---|---|
| **Papel no material** | \`Enunciado\`, \`Dica\`, \`Resolução\`, \`Orientação ao professor\` ou sem marcação |
| **Grupo (exercício)** | nome do exercício, ex.: \`exercicio-banquete\` |

Sem marcação, o bloco entra em **todas** as versões. Nada é deduzido do texto.

Com grupo preenchido, o inspetor também mostra:

- **Natureza do grupo** — exercício proposto, resolvido ou
  agrupamento do texto (\`outro\` não entra no recorte de exercícios);
- **Papel dos blocos sem marcação própria** — vale para o grupo inteiro;
- **Ocultar o exercício da impressão** — some da folha e do PDF, sem sair do
  projeto;
- **↑ Subir / ↓ Descer / ⧉ Duplicar** — movem e duplicam o **exercício
  inteiro** (a cópia ganha IDs novos e vínculos remapeados).

### Espaço para resposta impressa

Aba **Inserir** do ribbon → **Texto principal → Espaço para resposta** (bloco \`espaco-resposta\`,
\`"T":"R"\`):

- **Rótulo** — o que sai acima das linhas (\`Resposta\`, \`Cálculo\`…);
- **Linhas/quadros** — 1 a 30;
- **Aparência** — linhas pautadas, quadriculado ou caixa em branco;
- **Gabarito dentro do espaço** — a resposta do professor. Sai dentro da caixa e
  some na versão do aluno **sem mudar a altura**, então as duas versões têm o mesmo
  layout. Só um gabarito maior que o espaço faz a caixa crescer.

O paginador mede a altura (9 mm por linha) e **não corta** o espaço no meio: se
não couber, ele vai inteiro para a folha seguinte. Na impressão, a pauta é um
traço (legível em preto e branco e com "imprimir fundos" desligado).

- **Título de exercício** (bloco \`exercicio-titulo\`) — dá nome ao exercício. O número
  é automático (\`01 /\`, \`02 /\`…) e se refaz sozinho ao mover, duplicar ou ocultar.
  Os modelos já nascem com ele, com o enunciado e a caixa de resposta.

---

## 3. Versão do aluno e versão do professor

Menu **Documento → Material**:

| Item | O que faz |
|---|---|
| **Versão do professor** | material completo (padrão) |
| **Versão do aluno** | omite dica, resolução e orientação |
| **Somente exercícios** | a folha, o PDF e o \`.tex\` trazem só os grupos de exercício |
| **Folha de exercícios · A4** | uma coluna ou duas colunas equilibradas (só no recorte de exercícios) |
| **Na versão do aluno** | escolhe quais categorias a versão do aluno omite |

A escolha fica gravada **no projeto** (\`m.material\`, no cabeçalho), então
sobrevive ao F5 e é a mesma que o paginador e a exportação leem:

- **Exportar PDF** imprime a folha na versão escolhida;
- **Arquivo → Código LaTeX** leva o conteúdo omitido **dentro de \`comment\`** —
  nada é apagado, e o \`.tex\` continua compilando;
- a lista lateral marca o que ficou fora da versão atual com *"fora desta
  versão"*, e o bloco continua editável.

---

## 4. Diagrama CUDA no editor

Aba **Inserir** do ribbon → **Figuras, tabelas e código → Diagrama CUDA** (bloco \`diagrama-cuda\`).
Selecione o desenho para abrir o **editor visual CUDA**. O inspetor guarda
os campos editoriais (título, legenda, crédito, etiqueta e descrição).

1. **Quantos blocos?** Escolha linha, grade ou camadas e ajuste a quantidade
   em cada eixo. Somente os eixos usados aparecem.
2. **Threads em cada bloco.** Configure a organização interna. Todos os blocos
   CUDA compartilham esse tamanho.
3. **O que mostrar?** Escolha coordenadas locais, índice global ou elemento
   processado. A quantidade de elementos do vetor é opcional; fora dela, as
   threads aparecem tracejadas.

Clique em uma **thread** para ver suas coordenadas e índice, ou no
**cabeçalho de um bloco** para selecionar o bloco. Use os botões para destacar
uma thread, o bloco inteiro ou limpar os destaques. Enter/Espaço também
selecionam as células pelo teclado. A seleção azul é temporária e não é impressa;
os destaques são salvos no projeto e exportados.

“Começar com um modelo” oferece exemplos 1D, 2D e 3D e substitui a geometria
atual; Ctrl+Z desfaz a troca. Configurações fora dos limites visuais mostram um
erro e mantêm a última configuração válida. O pacote continua sendo carregado
somente ao usar CUDA, incluindo seu editor visual.

As coordenadas começam em zero. Em 1D,
\`i = blockIdx.x * blockDim.x + threadIdx.x\`. Em 2D/3D a linearização global é
**row-major**: x varia primeiro, com \`W = gridDim.x * blockDim.x\`,
\`H = gridDim.y * blockDim.y\` e \`i = x + y*W + z*W*H\`. O campo \`n\` aplica a regra
\`i < n\`; índices excedentes recebem contorno tracejado e o rótulo **"sem
elemento"** (nunca são omitidos em silêncio).

Regras que o bloco respeita: eixos acima da dimensão escolhida precisam valer 1
(senão o bloco avisa em vez de perder o dado); 64 threads, 16 blocos e 8 células
por eixo são o limite de legibilidade; proporção máxima de 3:1. Em 3D, cada
camada vira uma **fatia z** identificada. A saída é SVG na folha e TikZ no
\`.tex\` — legível em preto e branco (preenchimento × tracejado × rótulos). O
bloco guarda os dados editáveis (nada de imagem final): reabrir o projeto
devolve os mesmos controles.

Ainda pendente neste bloco: regra de validade personalizada (além de \`i < n\`),
fatias por x/y, nível de detalhe ajustável e legibilidade do TikZ com oito
threads na coluna.

## 5. Linha do tempo no editor

Aba **Inserir** do ribbon → **Figuras, tabelas e código → Linha do tempo** (bloco \`linha-do-tempo\`,
\`"T":"L"\`). É uma figura **editável**: o desenho sai dos dados, não de uma imagem.

| Campo | O que faz |
|---|---|
| **Eventos** | uma linha por evento: \`Rótulo | data | marco\`. O \`marco\` é opcional e vira círculo cheio |
| **Escala** | \`Sequência\` (distância igual, pela ordem) ou \`Proporcional\` (distância conforme as datas) |
| **Desenho** | reta na horizontal, na vertical ou na vertical com as datas numa coluna à esquerda |
| **Mostrar as datas** | liga e desliga as datas |
| **Não imprimir o aviso de espaçamento** | tira da figura a frase "Espaçamento ilustrativo; sem escala temporal" |
| **Título / Legenda / Crédito / Etiqueta** | identificação da figura (numeração automática: *Figura 1*) |
| **Descrição acessível** | texto alternativo do SVG; vazio usa a lista de eventos |

**Edição no painel ao lado da figura** (abre quando a figura é selecionada):

- **Desenho** e **Distância** — as opções ficam todas à vista;
- **tabela de eventos** — uma linha por evento, com data e nome; **Enter** na data
  vai para o nome, e no nome abre o próximo evento;
- **círculo** — marca o evento como marco; **alça** — arraste para mover (ou
  **Alt + ↑ ↓**); **×** — apaga, com **Desfazer** (o mínimo é 2 eventos);
- **colar várias linhas** (de uma planilha, por exemplo) cria um evento por linha;
- **Editar como texto** — a lista inteira no formato \`Rótulo | data | marco\`;
- **clique num evento da figura** para ir direto à linha dele;
- **Legenda** e **Crédito** também ficam no painel.

**Estilo:** reta fina com ponta de seta, traço curto em cada evento, **ponto com
anel branco** (lê em preto e branco) e **círculo cheio** nos marcos. Na horizontal
os rótulos alternam acima e abaixo da reta para não se sobreporem. Na impressão o
painel some: sai só o desenho, a legenda e o crédito.

**Datas muito próximas:** a figura abre espaço entre elas para dar leitura e
**avisa** que o espaçamento é ilustrativo. O aviso pode ser dispensado no painel.

**Escala proporcional sem ano:** se algum evento não tem ano na data (\`2024\`,
\`mar/2025\`, \`2026-03\`), a figura **avisa** e sai em sequência — nunca inventa
posição. A mensagem aparece abaixo do desenho (e no \`.tex\`, em nota).

**No LaTeX** sai em TikZ, com o mesmo modelo da tela, \`\\refstepcounter{figure}\` e
\`\\label{etiqueta}\` — o \`\\ref\` funciona como em qualquer figura.

**Pela CLI:**

\`\`\`sh
python3 artbook.py inserir --tipo linha-do-tempo --depois ID --dados-arquivo linha.json
\`\`\`

\`\`\`json
{"eventos": "Início do projeto | 2024\\nPrimeiro protótipo | 2025\\nEntrega final | 2026 | marco",
 "escala": "sequencia", "orientacao": "horizontal", "mostrarDatas": true,
 "legenda": "Linha do tempo do projeto.", "credito": "Autoria Própria", "etiqueta": "fig:tempo"}
\`\`\`

O comando \`diagrama\` (seção seguinte) continua existindo para quem quer só o
**TikZ** da linha do tempo, sem bloco editável.

---

## 6. Diagramas a partir de JSON (CLI)

O comando \`diagrama\` transforma um JSON declarativo em **TikZ** — sem IA, sem
serviços externos e sem rede. Ele cria (ou atualiza) uma **Figura** com legenda,
crédito e etiqueta de referência cruzada.

\`\`\`sh
python3 artbook.py diagrama --dados cronograma.json --largura-mm 80 --saida previa.tikz
python3 artbook.py diagrama --dados cronograma.json --inserir-depois ID --legenda "Execução das tarefas" --etiqueta fig:execucao
python3 artbook.py diagrama --dados cronograma.json --atualizar ID_FIGURA --png
\`\`\`

| Opção | Efeito |
|---|---|
| \`--largura-mm\` | largura disponível na coluna (padrão 80) |
| \`--saida\` | grava o \`.tikz\` para conferir antes de inserir |
| \`--inserir-depois ID\` / \`--fim\` | cria a Figura no ponto indicado |
| \`--atualizar ID\` | regera a Figura existente **preservando o ID** |
| \`--png\` | anexa o PNG local (exige TeX Live: \`xelatex\`, \`pdftoppm\`, \`standalone\`, \`tikz\`) |
| \`--dpi\` | resolução do PNG (72–1200; padrão 300) |
| \`--simular\` | valida e mostra o resultado sem gravar nada |

O JSON de origem fica numa linha \`% artbook-diagrama: {...}\` no começo do TikZ,
então a figura pode ser regerada depois. Sem \`--png\`, só o TikZ é gravado e o
editor compila ao abrir o projeto.

### Cronograma de execução

\`\`\`json
{
  "tipo": "cronograma", "escala": "proporcional",
  "titulo": "Execução paralela", "inicio": 0, "fim": 10,
  "faixas": [
    {"rotulo": "Ana", "tarefas": [
      {"rotulo": "Coleta", "de": 0, "ate": 3},
      {"rotulo": "Espera", "de": 3, "ate": 4, "tipo": "espera"},
      {"rotulo": "Análise", "de": 4, "ate": 7}
    ]},
    {"rotulo": "Bruno", "tarefas": [{"rotulo": "Modelo", "de": 2, "ate": 8}]}
  ],
  "eventos": [{"rotulo": "Entrega", "em": 8, "tipo": "marco"}],
  "barreiras": [{"rotulo": "Sincronizar", "em": 5}],
  "dependencias": [{"de": "Coleta", "para": "Modelo"}]
}
\`\`\`

Trabalho sai **preenchido** e espera **tracejada**; barreira é a linha vertical
grossa; dependência é a seta entre as tarefas (pelo rótulo).

### Linha do tempo

No editor, use **Inserir → Linha do tempo** para informar de dois a seis eventos
no formato \`evento | data\`. A figura inicial segue a ordem informada e preserva
os eventos em JSON e o desenho em TikZ para edição posterior. A CLI também aceita
uma sequência arbitrária ou uma escala proporcional ao tempo.

\`\`\`json
{"tipo": "linha-do-tempo", "escala": "sequencia",
 "eventos": [{"rotulo": "Abertura", "em": 0}, {"rotulo": "Fim", "em": 10, "tipo": "marco"}]}
\`\`\`

\`"escala": "sequencia"\` avisa que os instantes **não** são proporcionais ao
tempo; use \`"proporcional"\` para a reta com escala.

### Vetores, matriz, distribuição e fluxograma

\`\`\`json
{"tipo": "vetores", "vetores": [{"rotulo": "$\\\\vec v$", "x": 3, "y": 2}, {"x": -1, "y": 2}]}

{"tipo": "matriz", "rotulo": "$A$", "linhas": [["1", "2"], ["3", "4"]],
 "destaques": [{"linha": 0, "coluna": 1}],
 "rotulosColunas": ["j=0", "j=1"], "rotulosLinhas": ["i=0", "i=1"]}

{"tipo": "distribuicao-trabalho", "colunas": ["Ana", "Bruno"], "linhas": ["Coleta", "Análise"],
 "celulas": [{"linha": 0, "coluna": 0, "rotulo": "X"}, {"linha": 1, "coluna": 1}]}

{"tipo": "fluxograma",
 "nos": [{"id": "a", "rotulo": "Início", "forma": "inicio"},
         {"id": "b", "rotulo": "Tem dados?", "forma": "decisao"},
         {"id": "c", "rotulo": "Coletar", "forma": "processo"},
         {"id": "d", "rotulo": "Fim", "forma": "fim"}],
 "arestas": [{"de": "a", "para": "b"},
             {"de": "b", "para": "c", "rotulo": "não"},
             {"de": "b", "para": "d", "rotulo": "sim"}]}
\`\`\`

O fluxograma distribui os nós por **níveis** (quem não tem entrada começa). Um
ciclo solto, sem caminho a partir do início, gera o aviso \`no_fora_do_fluxo\` e é
posto no fim — nada é omitido em silêncio.

### Execução passo a passo

\`\`\`json
{"tipo": "passos", "titulo": "Troca de valores",
 "elementos": [{"id": "a", "rotulo": "$a$"}, {"id": "temporaria", "rotulo": "variável temporária"}],
 "quadros": [
   {"titulo": "Guardar o primeiro valor", "valores": {"a": "3", "temporaria": "3"},
    "acessados": ["a"], "alterados": ["temporaria"], "etapasConcluidas": ["Ler $a$"]},
   {"valores": {"a": "5", "temporaria": "3"}, "acessados": ["a", "temporaria"], "alterados": ["a"]}
 ]}
\`\`\`

### Limites que a CLI respeita

- Largura e fonte: a fonte tem piso de 6 pt; quando o desenho fica estreito ou
  ilegível, o comando **avisa** (\`desenho_estreito\`, \`fonte_pequena\`,
  \`desenho_ilegivel\`) em vez de esconder informação.
- Proporção do diagrama CUDA limitada a 3:1, 64 threads, 16 blocos, 8 células
  por eixo — com mensagem dizendo o que reduzir.
- Sem TeX Live, \`--png\` falha **antes** de gravar qualquer arquivo; a geração do
  TikZ continua funcionando.

---

## 7. Comandos novos da CLI

\`\`\`sh
# agrupar um exercício e tratá-lo como unidade
python3 artbook.py agrupar --grupo exercicio-a --de ID1 --ate ID2
python3 artbook.py mover-grupo --grupo exercicio-a --depois ID
python3 artbook.py duplicar --grupo exercicio-a        # IDs/etiquetas novos
python3 artbook.py desagrupar --grupo exercicio-a      # não apaga nada

# mover uma seção inteira / um capítulo inteiro
python3 artbook.py mover-secao --id ID_SECAO --fim
python3 artbook.py mover-capitulo --numero 2 --depois ID

# operações estruturais
python3 artbook.py dividir --id ID                     # quebra pelas linhas em branco
python3 artbook.py juntar --id ID1 --id ID2            # notas do removido são remapeadas
python3 artbook.py converter-lista --id ID --marcada nao
python3 artbook.py vincular-nota --nota ID --bloco ID
python3 artbook.py desvincular-nota --nota ID

# texto em editor comum (com SHA e marcadores)
python3 artbook.py exportar-texto --capitulo 3 --saida capitulo.txt
python3 artbook.py importar-texto --arquivo capitulo.txt --simular

# modelos portáteis (ZIP com manifesto, imagens e configuração do grupo)
python3 artbook.py modelo salvar --grupo exercicio-a --nome "Exercício A" --saida m.zip
python3 artbook.py modelo inserir --arquivo m.zip --depois ID --simular

# conferência
python3 artbook.py conferir --limite-codigo 37 --alerta-titulos-vazios \\
  --alerta-paragrafos-repetidos --alerta-exercicio-sem-resolucao
\`\`\`

Toda operação aceita \`--simular\` (mostra a prévia sem gravar) e \`--esperado\`
(SHA-256 visto antes, contra gravação em cima de mudança alheia). A gravação é
atômica, cria \`projeto.ndjson.backup\` e a resposta traz \`backup\` e
\`recuperacao.comando\`.

### Limite de código: 37 colunas

A folha atual cabe **~45 colunas** de código na fonte monoespaçada; 37 de
conteúdo deixam espaço para dois níveis de indentação. \`conferir\` avisa
(\`codigo_longo\`, com bloco, campo, linha e comprimento) e a gravação **recusa**
a linha longa — sem truncar. Para outro formato, \`--limite-codigo N\`
(\`0\` desliga).

---

## 8. Problemas comuns

| Sintoma | Causa e saída |
|---|---|
| \`dependencia_ausente\` ao usar \`--png\` | falta TeX Live (\`xelatex\`, \`pdftoppm\`, \`standalone\`, \`tikz\`). Instale ou rode sem \`--png\`: o editor compila o TikZ ao abrir. |
| \`projeto_alterado\` no \`importar-texto\` | o projeto mudou depois da exportação. Exporte de novo e reaplique as edições. |
| \`campo_nao_editavel\` no \`importar-texto\` | IDs, caminhos, etiquetas e \`_grupo\`/\`_papel\` não entram no arquivo de texto. |
| \`codigo_longo\` ao gravar | quebre a linha no arquivo (ou use \`--limite-codigo\` para outro formato). |
| exercício não aparece em "somente exercícios" | o grupo está com natureza \`outro\`, ou os blocos não têm \`_grupo\`. |
| resolução aparece na versão do aluno | o bloco está sem \`_papel\`, ou a categoria foi reativada em **Na versão do aluno**. |

---

## 9. Onde estão os testes

\`\`\`sh
node --test frontend/src/**/*.test.mjs          # unidade
python3 frontend/tests/material-versao.browser.py   # 32 casos no navegador
python3 frontend/tests/folha-modelos.browser.py     # layout A4 e estilos de resposta
python3 frontend/tests/diagrama-cuda.browser.py     # diagrama CUDA no editor
python3 frontend/tests/linha-do-tempo.browser.py    # linha do tempo (desenho e card)
python3 frontend/tests/pagina-limpa.browser.py      # templates de página limpa
python3 frontend/tests/codigo-37.browser.py         # limite de 37 colunas na folha
\`\`\`
`;

/** Nome do arquivo na pasta do projeto. */
export const NOME_DO_GUIA = 'GUIA-RECURSOS.md';
