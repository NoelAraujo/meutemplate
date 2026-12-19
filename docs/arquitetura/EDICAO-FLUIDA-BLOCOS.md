# Edição fluida por tipo de bloco

Revisão de 19/12/2026. O inventário segue os tipos de `frontend/src/constants.ts` e os renderizadores de `frontend/src/blocks/registry/blocos/`. A análise cobre o catálogo inteiro. A prova automatizada no Chromium cobre os casos especificados ao fim.

## O que o autor consegue fazer e o que ainda falta

| Blocos | Comportamento atual | Próxima melhoria proposta |
| --- | --- | --- |
| Parágrafo | Clique na folha inicial para digitar. Enter divide, Backspace e Delete unem textos compatíveis. Ctrl+Enter continua depois do bloco inteiro. | Testar seleção entre blocos e preservar a formatação ao substituir trechos em folhas diferentes. |
| Capítulo, seção, subseção, subsubseção e subsubsubseção | Enter passa ao parágrafo seguinte. Backspace no início de um título com texto preserva o título. | Ao usar Enter no meio do título, levar o trecho à direita para o corpo sem perder a numeração. |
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

## Verificação

Com o editor local em execução, rode `MEUTEMPLATE_TEST_URL=http://127.0.0.1:15200 python3 frontend/tests/edicao-fluida-listas.browser.py` ajustando a porta. O teste cria documentos isolados, confere o conteúdo salvo de listas, saídas na raiz e em subitens, posição do cursor, títulos de seção, citação, código e Ctrl+Enter em lista.

O índice de blocos em `state.ts` precisa ser invalidado até quando o número de blocos permanece igual. Converter um parágrafo pelo teclado remove um ID e insere outro na mesma posição. Se a consulta devolver o bloco antigo, o navegador continua aceitando texto enquanto o documento deixa de registrar a digitação.
