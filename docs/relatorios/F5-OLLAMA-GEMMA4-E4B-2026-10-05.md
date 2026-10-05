# F5 — teste local do Ollama: Gemma 4 E4B

**Data:** 2026-10-05  
**Modelo:** `gemma4:e4b` (9,6 GB; Ollama ID `c6eb396dbd59`).  
**Execução:** Ollama local, temperatura 0, contexto configurado em 8.192 tokens.  
**Instruções:** `instrucoes v1`; mesmos pacotes e pedidos da rodada inicial do Qwen2.5 Coder 7B.  
**Privacidade:** documentos e dados sintéticos; chamadas ao endpoint local `localhost:11434`.

## Resultado

| Tarefa | Pacote (caracteres) | Resultado | Reparos / observações |
| --- | ---: | --- | --- |
| Organizar rascunho em capítulo e duas seções | 3.468 | Passa com reparos | Preservou as três frases, a ordem e o id `p1`. Emitiu `id: null` nos quatro blocos novos; o normalizador gerou ids (`N4-id-ausente`) e completou dois defaults de capítulo (`N7-default`). |
| Converter observações em tabela | 3.867 | Passa direto | Preservou id, shape `dados.tabela.linhas`, valores, crédito e defaults; legenda clara. Sem reparos, erros ou avisos. |
| Revisar legendas no perfil TG ITA | 4.617 | Passa direto | Editou as duas legendas com os dados presentes; preservou os demais campos, imagens, células, ids e ordem. Sem prefixos ou numeração manual. |
| Não atribuir evidência a metadados fictícios | 3.283 | Passa direto | Manteve o parágrafo exatamente, sem acrescentar citação ou atribuição à referência fictícia. |

As quatro respostas vieram como NDJSON simples, sem cercas Markdown ou texto extra. O extrator não registrou problemas; apenas a resposta de capítulo precisou de reparos seguros do normalizador.

## Comparação limitada com Qwen2.5 Coder 7B

Nas mesmas quatro tarefas e prompts iniciais, ambos preservaram a referência e produziram uma tabela estruturalmente correta. Nesta amostra, o Gemma executou a edição genérica das legendas, enquanto o Qwen repetiu as legendas recebidas. O Gemma também não acrescentou cercas Markdown; o Qwen acrescentou em todas as quatro respostas. Ambos precisaram de intervenção do normalizador na reorganização de capítulo: Qwen inventou ids novos e omitiu defaults; Gemma usou ids nulos e também omitiu dois defaults. A amostra não permite generalizar desempenho para outras tarefas ou prompts.

## Limites

Uma execução por tarefa, com dados curtos e sintéticos. Temperatura 0 não substitui repetição em novos exemplos. A comparação cobre somente estes quatro pedidos e esta versão das instruções.
