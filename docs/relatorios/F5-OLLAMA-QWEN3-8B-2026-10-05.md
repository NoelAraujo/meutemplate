# F5 — teste local do Ollama: Qwen3 8B

**Data:** 2026-10-05  
**Modelo:** `qwen3:8b` (Ollama ID `500a1f067a9f`; 5,2 GB segundo `ollama list`).  
**Execução:** Ollama local, temperatura 0, contexto configurado em 8.192 tokens.  
**Instruções:** `instrucoes v1`; mesmos pacotes e pedidos usados nos testes iniciais de Gemma 4 E4B e Qwen2.5 Coder 7B.  
**Privacidade:** documentos e dados sintéticos; chamadas ao endpoint local `localhost:11434`.

## Resultado

| Tarefa | Pacote (caracteres) | Resultado | Reparos / observações |
| --- | ---: | --- | --- |
| Organizar rascunho em capítulo e duas seções | 3.468 | Falha semântica | Preservou as frases e o id `p1`, mas devolveu o parágrafo antes do capítulo e das seções. A ordem solicitada não foi respeitada. O normalizador não acusa erro para essa sequência; gerou ids nos quatro blocos novos (`N4-id-ausente`) e completou dois defaults (`N7-default`). |
| Converter observações em tabela | 3.867 | Passa direto | Preservou id, shape `dados.tabela.linhas`, valores, crédito e defaults. Legenda clara. Sem reparos, erros ou avisos. |
| Revisar legendas no perfil TG ITA | 4.617 | Passa direto | Encurtou ambas as legendas usando apenas os dados fornecidos; manteve os outros campos, as células, ids e ordem. Sem prefixos ou números manuais. |
| Não atribuir evidência a metadados fictícios | 3.283 | Passa direto | Manteve o parágrafo exatamente, sem acrescentar citação ou atribuição à referência fictícia. |

As quatro saídas vieram em NDJSON sem cercas ou texto extra; `extrair()` não registrou problemas. A falha de ordem no capítulo só apareceu na verificação semântica.

## Comparação limitada

Nas mesmas quatro tarefas e prompts iniciais, Qwen3 e Gemma passaram diretamente nos casos de tabela, legendas e referência. No capítulo, Gemma preservou a ordem solicitada com reparos de id/defaults; Qwen3 preservou o conteúdo e o id existente, mas colocou o parágrafo antes da hierarquia criada. Ambos emitiram respostas sem cercas Markdown. Esta amostra cobre uma execução por tarefa e não permite generalizar.

## Limites

Os testes são curtos, sintéticos e executados uma vez por tarefa. Temperatura 0 não substitui repetição com novos exemplos. A comparação cobre somente estes quatro pedidos e esta versão das instruções.
