# Pacote opcional de diagramas CUDA

Este pacote fornece os materiais do bloco `diagrama-cuda` para importação sob
demanda. A primeira visita ao editor não busca nem executa nenhum arquivo deste
pacote. O frontend busca o manifesto e a folha de estilos apenas quando o autor
importa o recurso ou abre um documento que já contém `diagrama-cuda`.

## Conteúdo e origem

- `estilo.css` é servido da fonte única `frontend/css/cuda.css`.
- `cuda.py` é um atalho para a CLI Artbook local. Ele delega validação,
  persistência e schema ao `artbook.py` e ao `artbook.schema.json` do projeto;
  não implementa cálculo CUDA nem desenho.
- `REGRAS.md` explica a configuração e os limites do pacote.
- `pacote.zip` contém somente esses três arquivos.

O renderer e o modelo de dados continuam no editor: `frontend/src/blocks/cuda.mts`
é a fonte das fórmulas, validação e desenho. A regra padrão para uma thread
associada a um vetor é `i < n`, quando o campo `n` foi informado. O pacote não
calcula execuções de GPU.

## Campos do bloco

O JSON de `diagrama-cuda` usa os campos do schema Artbook do projeto:

- `dimGrid`, `gridX`, `gridY`, `gridZ`: dimensão e tamanhos do grid.
- `dimBloco`, `blocoX`, `blocoY`, `blocoZ`: dimensão e tamanhos de cada bloco.
- `modo`: `estrutura`, `indices` ou `trabalho`.
- `n`: tamanho opcional do vetor; se preenchido, o editor aplica `i < n`.
- `destaques`: índices globais a destacar, separados por vírgula.
- `rotuloTrabalho`, `titulo`, `legenda`, `credito`, `etiqueta` e `descricao`:
  rótulos e informações escritos pelo autor.

As dimensões e os textos continuam sujeitos ao schema instalado no projeto.
O wrapper não converte formatos nem cria regras de validade customizadas.

## Uso da CLI

O projeto precisa ter `projeto.ndjson`, `artbook.py` e
`artbook.schema.json` gerados pelo próprio editor. Prepare um arquivo JSON com
os campos do bloco e rode:

```sh
python3 cuda.py --projeto projeto.ndjson --dados cuda.json --depois ID --simular
python3 cuda.py --projeto projeto.ndjson --dados cuda.json --depois ID
python3 cuda.py --projeto projeto.ndjson --dados cuda.json --atualizar ID --simular
```

Remova `--simular` para gravar. `--artbook` e `--schema` permitem indicar os
arquivos se estiverem fora da pasta do projeto. `--esperado SHA256` habilita a
verificação de revisão oferecida pela CLI. O wrapper requer apenas Python 3 e
não acessa a rede.

## Limites

O pacote não baixa dependências, não contém binários e não rasteriza imagens.
O site deriva SVG e LaTeX dos dados estruturados. A exportação TikZ/PDF segue as
dependências locais documentadas pelo Artbook. A descrição, fórmulas e destaques
devem ser conferidos pelo autor; o bloco é uma ilustração estática, não uma
execução CUDA medida.
