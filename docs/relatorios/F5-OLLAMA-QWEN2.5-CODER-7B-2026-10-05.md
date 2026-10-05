# F5 — teste local do Ollama: Qwen2.5 Coder 7B

**Data:** 2026-10-05  
**Modelo:** `qwen2.5-coder:7b` (4,7 GB), menor modelo listado por `ollama list`.  
**Execução:** Ollama local, temperatura 0, contexto configurado em 8.192 tokens.  
**Instruções:** `instrucoes v1`; pacotes montados pelo `montarPacote()` do editor.  
**Privacidade:** tarefas e textos inteiramente sintéticos; chamadas ao endpoint local `localhost:11434`.

## Resultado

Foram feitas oito chamadas: quatro tarefas iniciais, duas com pedidos mais específicos e duas tentativas para corrigir o caso de reorganização. O normalizador real (`extrair()` + `normalizar()`) processou cada resposta; a avaliação semântica verificou os requisitos de cada pedido.

| Caso | Pacote (caracteres) | Resultado semântico | Observações |
| --- | ---: | --- | --- |
| Organizar capítulo — pedido inicial | 3.468 | Parcial | Cinco blocos e texto preservado, mas o modelo inventou ids nos blocos novos. O normalizador apontou dois defaults ausentes (`N7-default`). |
| Converter observações em tabela | 3.867 | Passa com ressalva textual | Preservou id, schema, valores e crédito, sem reparos. A legenda contém o erro gramatical “no canteiros”. |
| Revisar legendas — pedido inicial | 4.617 | Falha no pedido de edição | Preservou todos os campos, mas repetiu ambas as legendas sem editá-las. |
| Não atribuir evidência a metadados fictícios | 3.283 | Passa | Manteve o parágrafo inalterado, sem citação ou alegação sobre a referência. |
| Organizar capítulo — prompt mais explícito | 3.591 | Falha estrutural/semântica | Omitiu ids como solicitado, mas não preservou `p1` e usou `dados.texto` para capítulo e seções. O normalizador relatou `N4-id-ausente` e `N8-campo-desconhecido`. |
| Corrigir capítulo com feedback do normalizador | 3.565 | Falha de preservação | Corrigiu os títulos para `dados.titulo`, mas omitiu também o id do parágrafo existente `p1`; houve reparos `N4-id-ausente`. |
| Organizar capítulo — prompt v3 | 3.622 | Passa com reparos | Preservou `p1`, texto e ordem, usando o schema certo. O editor atribuiu ids aos quatro blocos novos (`N4-id-ausente`) e completou defaults do capítulo (`N7-default`). |
| Revisar legendas — prompt com texto-alvo | 4.763 | Passa | Aplicou as duas legendas especificadas, preservando ids, imagens, crédito, valores, células e ordem, sem reparos. |

## Formato e interpretação

As oito respostas vieram em cercas Markdown ` ```json `, embora o pacote peça NDJSON sem cercas. `extrair()` reconheceu os objetos em todas elas e sinalizou `texto-extra`; isso é recuperável pelo editor, mas mostra que o formato não foi seguido estritamente.

O caso de tabela demonstra preservação de dados no schema quando ele aparece no pacote e o pedido indica a forma exata. O caso de capítulo exigiu três formulações para obter preservação simultânea do id existente, tipos de campo e omissão dos ids novos. A edição de legendas só foi executada quando o prompt especificou os textos-alvo; o pedido genérico levou à repetição do conteúdo. A abstinência sobre a referência passou com uma instrução explícita, e não mede o comportamento sem essa instrução.

## Limites

A amostra é pequena e sintética: quatro tarefas distintas, uma execução inicial de cada, e chamadas adicionais apenas nos casos revisados. Temperatura 0 não substitui testes repetidos em cenários variados. Os tamanhos indicados são caracteres do pacote mais o pedido, não tokens reais medidos pelo modelo.
