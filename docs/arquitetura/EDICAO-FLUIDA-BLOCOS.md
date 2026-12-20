# Edição fluida por tipo de bloco

Revisão de 19/12/2026. O inventário segue os tipos de `frontend/src/constants.ts` e os renderizadores de `frontend/src/blocks/registry/blocos/`. A análise cobre o catálogo inteiro. A prova automatizada no Chromium cobre os casos especificados ao fim.

## O que o autor consegue fazer e o que ainda falta

| Blocos | Comportamento atual | Próxima melhoria proposta |
| --- | --- | --- |
| Parágrafo | Clique na folha inicial para digitar. Enter divide, Backspace e Delete unem textos compatíveis. Ctrl+Enter continua depois do bloco inteiro. | Testar seleção entre blocos e preservar a formatação ao substituir trechos em folhas diferentes. |
| Capítulo, seção, subseção, subsubseção e subsubsubseção | O título se seleciona como texto comum (clique, arrasto, duplo/triplo clique e teclado); o número de seção não entra na seleção e clique/arrasto nele leva ao título. Enter no meio preserva o trecho à esquerda e a numeração e leva o trecho à direita para um parágrafo depois. Backspace no início converte o título em parágrafo mantendo o texto. Apagar uma seleção que cobre o título remove o cabeçalho inteiro, inclusive o número; apagar o último caractere também o converte em parágrafo. Ctrl+A e a seleção entre campos aceitam títulos e parágrafos; título parcialmente selecionado continua título. | Incluir listas e citações na seleção entre campos e revisar o Backspace no número editável de um capítulo com seleção parcial. |
| Lista com marcadores ou numerada | Enter em item preenchido continua a lista. Tab aninha quando existe um item anterior. Enter ou Backspace em item vazio e Shift+Tab sobem um nível ou saem para texto. Ctrl+Enter sai sem partir o item. | Tratar seleções de vários itens na raiz como uma conversão em conjunto. Testar listas repartidas entre páginas. |
| Código | Tab indenta, Shift+Tab recua, Enter na última linha vazia sai. Ctrl+Enter continua abaixo. | Testar seleção multilinha com realce e saída de código paginado. |
| Citação e nota lateral | Enter ao fim da citação segue para o corpo. O corpo da nota aceita várias linhas. Ctrl+Enter sai de ambos. | Oferecer navegação entre texto e autoria da citação e entre título e corpo da nota. |
| Figura, objeto 3D e diagrama CUDA | Legenda e crédito editáveis permitem voltar ao texto. Imagem, cena e diagrama têm controles próprios. | Dar uma saída por teclado quando o objeto selecionado não tem legenda editável. |
| Equação | O campo matemático tem teclado e painel próprios. | Ao fechar com Esc, restaurar o cursor no ponto de origem e oferecer continuação abaixo da equação em bloco. |
| Tabela | As células seguem o editor da tabela. | Testar Tab e Shift+Tab nos limites e definir a passagem da última célula para o texto sem perda de dados. |
| Cronograma e linha do tempo | Campos de atividades e eventos têm tratamento próprio. | Navegar entre rótulos por teclado e devolver o foco à folha ao terminar. |
| Prancha | Os objetos ficam em células e o foco depende da célula escolhida. | Permitir sair da última célula para o próximo bloco sem alterar o modelo da prancha. |
| Folha de atividade, título de exercício e questão | Título, subtítulo e enunciado são campos diferentes. Grupos e papéis determinam a versão impressa. | Priorizar o próximo campo do mesmo exercício antes de criar outro bloco. |
| Espaço de resposta | A pauta é impressa. O autor edita rótulo e gabarito conforme a versão. | Pular a pauta na navegação do aluno e preservar as linhas ao editar o gabarito. |
| Capa e pré-textuais FAPESP, ITA, UNIP, UNIFESP e USP IFSC | Os perfis têm campos e restrições próprios, inclusive dados repetidos em folhas diferentes. | Definir uma sequência por perfil que pule espelhos, campos fixos e rótulos institucionais. |
| Referência e índice | A bibliografia é gerada a partir dos dados de referência. O índice tem termos editáveis. | Voltar ao ponto de leitura depois de editar uma referência ou um termo. |
| Arquivo e pasta | Pertencem à árvore do projeto LaTeX, fora do fluxo da folha. | Manter os atalhos no editor de arquivos. |

## Semântica de títulos no modo fluido

O título é um editor de texto comum: o número de seção (`span.num` sem campo) não é selecionável e clique, arrasto ou duplo/triplo clique nele posicionam ou selecionam o texto do título. No capítulo, o número é um campo editável próprio (`.num[data-campo="numero"]`): editar ou apagar o número não altera `prefixo` nem `titulo`.

As decisões ao apagar são:

- **Seleção que cobre todo o título** (Backspace ou Delete): o bloco de título sai inteiro, com o número, e o foco vai para o campo vizinho (fim do anterior no Backspace, começo do seguinte no Delete). O Ctrl+Z devolve o bloco.
- **Backspace no início de um título com texto**: o bloco vira parágrafo com o mesmo texto (sem perder a marcação inline) e o cursor fica no começo; a numeração deixa de existir junto com a estrutura de título.
- **Título esvaziado por apagar o último caractere** (ou corte): também vira parágrafo vazio, para não restar número órfão.
- **Enter no meio do título**: o trecho à esquerda fica no título com a numeração intacta e o trecho à direita vira um parágrafo depois; o foco vai para o parágrafo novo. No começo, nasce um parágrafo vazio antes do título; no fim, um parágrafo vazio depois (como antes). Título vazio com Enter vira parágrafo.
- **Capítulo**: as operações acima valem para o cabeçalho inteiro; remover o título de um capítulo remove também o número/prefixo do cabeçalho (o Undo restaura o bloco e seus dados). Operações dentro do campo `numero` não tocam `prefixo`/`titulo`.
- **Seleção entre campos**: o callback de substituição exige que as duas pontas sejam parágrafos, títulos (todos os níveis) ou o campo `numero` de capítulo. Títulos totalmente cobertos somem inteiros com a numeração; trechos parciais continuam no título; o texto parcial de um parágrafo final é preservado. Blocos inteiramente cobertos entre as pontas são removidos como o trecho selecionado, mesmo que sejam de tipos ou metadados diferentes (coluna, área, grupo/papel): o texto que sobra pertence ao bloco de início. A seleção também pode atravessar fragmentos do mesmo parágrafo (quebra de página): o prefixo e o sufixo se fundem no mesmo bloco, preservando um espaço de borda do recorte quando existe. Blocos com sugestões/revisões pendentes ainda recusam a operação para não perderem a revisão; começar no meio do número editável de um capítulo também é recusado para não apagar um prefixo de número não selecionado.

## Verificação

Com o editor local em execução, rode `MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/edicao-fluida-listas.browser.py` ajustando a porta. O teste cria documentos isolados, confere o conteúdo salvo de listas, saídas na raiz e em subitens, posição do cursor, títulos de seção, citação, código e Ctrl+Enter em lista.

Os casos de cabeçalho (seleção no título e no número, apagar título inteiro com Backspace/Delete, Backspace no início, título esvaziado, Enter no meio, Ctrl+A/cópia/recorte/Undo entre título e parágrafos, seleção parcial e capítulo com número editável) estão em `MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/edicao-fluida-cabecalhos.browser.py`.

A união ao apagar uma seleção entre blocos (metadados diferentes, bloco intermediário de outro tipo e fragmentos do mesmo parágrafo) está em `MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/edicao-fluida-uniao.browser.py`.

O índice de blocos em `state.ts` precisa ser invalidado até quando o número de blocos permanece igual. Converter um parágrafo pelo teclado remove um ID e insere outro na mesma posição. Se a consulta devolver o bloco antigo, o navegador continua aceitando texto enquanto o documento deixa de registrar a digitação.
