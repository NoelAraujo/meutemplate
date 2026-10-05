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

## Rodada complementar e ajustes no normalizador

Em uma rodada adicional, fiz quatro chamadas ao `qwen2.5-coder:7b`, com dados sintéticos e pedidos explícitos para organizar um capítulo, converter observações em tabela, revisar legendas e não atribuir uma afirmação a metadados fictícios.

| Tarefa | Resultado da resposta | Resultado após normalização |
| --- | --- | --- |
| Capítulo, duas seções e texto preservado | Conteúdo e ordem corretos; ids novos omitidos | Passa com `N4-id-ausente` para geração de ids e `N7-default` para campos de capítulo. Sem erro de ordem. |
| Observações em tabela | Estrutura e valores corretos, mas acrescentou `etiqueta: "tab:resultados_setores"` apesar do pedido para preservar os defaults | Schema válido, sem reparo; a comparação de revisão permite ver a etiqueta alterada. O normalizador não conhece o pedido em linguagem natural para distinguir uma mudança solicitada de uma indevida. |
| Legendas TG ITA | Aplicou os dois textos indicados e preservou os outros campos | Passa sem reparos ou erros. |
| Referência sem texto-fonte | Manteve o parágrafo sem citação | Passa sem reparos ou erros. |

As quatro respostas dessa rodada usaram cercas Markdown; `extrair()` encontrou os blocos e sinalizou `texto-extra`.

O replay de respostas anteriores do modelo guiou três mudanças em `normalizar()`:

- `N15-ordem-estrutura`: bloqueia uma proposta quando um bloco de conteúdo existente precede o primeiro capítulo novo. A checagem é restrita ao capítulo raiz: uma nova seção após conteúdo sob um capítulo já aberto continua válida. O caso defeituoso anterior do Qwen3 agora produz esse erro.
- `N16-id-inventado`: quando o conjunto original de ids é conhecido, substitui por id do editor qualquer id atribuído pela IA a um bloco novo.
- `N17-texto-como-titulo`: em capítulos e seções, mapeia o campo comum `texto` para `titulo`, preservando o conteúdo em vez de descartá-lo.

Cobertura de normalização: `node frontend/src/ia/normalizar.test.mjs` passou com 18 testes, incluindo o erro de ordem, a seção válida após conteúdo, o reparo de id inventado e a recuperação do título.
