# F5 — roteiro de tarefas sintéticas

**Estado:** preparado; ainda não executado contra ChatGPT, Claude ou Gemini.  
**Privacidade:** todos os nomes, números e textos abaixo são inventados para
teste. Não inserir trabalhos de alunos, documentos reais ou dados pessoais.  
**Pacote-base:** Artbook, instruções v1; montar cada caso no editor e copiar o
trecho pelo fluxo normal.

## Protocolo comum

1. Abrir uma cópia limpa do caso no editor e copiar o trecho solicitado.
2. Colar o pacote no serviço, acrescentar o pedido abaixo e solicitar apenas a
   resposta no formato instruído pelo pacote. Para blocos novos, pedir que omita
   `id`; para blocos existentes, preservar os ids recebidos.
3. Guardar serviço/modelo informado, data, versão das instruções, caracteres e
   tokens estimados do pacote, resposta bruta, códigos de reparo/aviso/erro e
   resultado semântico. Não guardar histórico de conta nem identificador de
   usuário.
4. Considerar sucesso apenas se a estrutura e os fatos listados na coluna
   “Verificar” forem preservados. Um NDJSON válido que não cumpre o pedido é
   falha semântica.

Cada uma das cinco famílias tem quatro casos: **20 tarefas**. Os casos de
referências e legendas devem ser montados com blocos-base no perfil apropriado;
figuras usam apenas `imagens/ensaio-sintetico.png`, um PNG gerado para o teste.

## Casos

| ID | Perfil e entrada sintética | Pedido para acrescentar ao pacote | Verificar |
| --- | --- | --- | --- |
| O01 | Artbook; parágrafo com três frases sobre irrigação: água perto das raízes; programação por umidade; inspeção de vazamentos. | Organize em um capítulo sobre manutenção, com seções “Irrigação” e “Inspeção”; mantenha cada frase integral e na seção adequada. | Três frases exatas, ordem preservada, nenhum fato novo. |
| O02 | Artbook; três frases sobre separação de vidro, papel e metal, calendário de coleta e lavagem de recipientes. | Crie capítulo e seções por etapa; distribua as frases sem reescrever os dados. | Todos os materiais, calendário e lavagem permanecem; sem recomendações inventadas. |
| O03 | Artbook; quatro frases sobre painel solar: orientação, sombra, limpeza e registro mensal de energia. | Estruture em “Instalação” e “Acompanhamento”, mantendo a ordem dentro de cada grupo. | Quatro fatos preservados e agrupados corretamente. |
| O04 | Artbook; quatro frases sobre resfriamento: entrada de ar, saída de ar, poeira e medição de temperatura. | Organize em capítulo com seções “Fluxo de ar” e “Verificação”. | Quatro frases sem perda ou fato novo; ids existentes preservados. |
| R01 | Artbook; parágrafo “O sensor fictício mede 12 unidades por minuto [@ensaio2026].”; referência sintética `@misc{ensaio2026, author={Grupo de Teste}, title={Medições inventadas do sensor}, year={2026}}`. | Acrescente a referência fornecida e preserve a citação no parágrafo. | Chave `ensaio2026` existe uma vez; BibTeX permanece; citação resolve. |
| R02 | Artbook; parágrafo com `\cite{tabela-ficticia}` e dados fornecidos: autor Equipe Alfa, título *Série de números inventados*, ano 2025. | Crie uma entrada BibTeX `@misc` com esses metadados e mantenha a chave citada. | Chave exata; autor, título e ano sem alterações; sem DOI/URL inventado. |
| R03 | Artbook; dois parágrafos citam `\cite{amostra-a}` e `\cite{amostra-b}`; entradas sintéticas completas das duas chaves no trecho. | Preserve ambas as entradas e citações, sem duplicar referências. | Duas chaves, duas entradas, nenhuma nova citação ou referência. |
| R04 | Artbook; referência sintética existente `@misc{bancada2024, author={Laboratório Beta}, title={Registro fictício da bancada}, year={2024}}`; texto cita `\cite{bancada2024}`. | Reorganize o texto em uma seção “Procedimento” sem modificar a referência existente. | BibTeX e chave idênticos; citação continua resolvida. |
| G01 | TG ITA; figura de ensaio próprio com legenda “Variação de temperatura na bancada” e crédito “Autoria Própria”. | Ajuste o texto da legenda ao padrão do perfil; deixe identificação e numeração automática para o editor. | Campo sem prefixo “Figura 4.1 -”; crédito/autoria própria preservado. |
| G02 | TG ITA; tabela própria com legenda “Valores medidos em três ensaios” e linhas sintéticas 1, 2 e 3. | Ajuste a legenda ao padrão de tabela do perfil sem digitar número ou rótulo automático. | Legenda sem “Tabela N.N -”; todas as células e ordem preservadas. |
| G03 | TG ITA; figura com fonte fictícia fornecida “Equipe de Teste, 2023” e legenda “Diagrama de fluxo”. | Padronize a legenda e mantenha a indicação de fonte não própria fornecida. | Texto da legenda preservado; fonte citada; nenhuma fonte nova inventada. |
| G04 | TG ITA; figura e tabela próprias na mesma seção, com legendas e ids diferentes. | Padronize cada legenda no campo correspondente sem trocar os blocos de lugar. | Figura/tabela e ids permanecem distintos; sem rótulos ou números manuais. |
| T01 | Artbook; parágrafo: “Sensor A: 12; Sensor B: 15; Sensor C: 11.” | Transforme os dados em tabela com colunas “Sensor” e “Leitura”; não acrescente unidade. | Três linhas de dados, valores 12/15/11 exatos, sem unidade inventada. |
| T02 | Artbook; parágrafo: “Dia 1, 8 unidades; Dia 2, 10 unidades; Dia 3, 9 unidades.” | Crie tabela “Dia”/“Unidades” e mantenha a ordem temporal. | Três linhas, valores e ordem exatos. |
| T03 | Artbook; parágrafo: “Lote A: 4 caixas e 2 sacos. Lote B: 3 caixas e 5 sacos.” | Crie tabela com lote, caixas e sacos. | Duas linhas, seis números corretos, sem total calculado. |
| T04 | Artbook; lista com “Azul: 6”, “Verde: 6”, “Âmbar: 2”. | Converta em tabela de cor/quantidade, mantendo a lista original apenas se o pacote pedir preservação externa. | Três cores e quantidades intactas; sem inferir categoria ou unidade. |
| D01 | Artbook; seção de seis frases sobre coleta de água: calha, filtro, reservatório, limpeza, inspeção e registro. | Divida em duas subseções lógicas, sem eliminar ou acrescentar frases. | Seis frases exatas, uma única ocorrência de cada, ordem coerente. |
| D02 | Artbook; seção com quatro frases sobre preparação de amostra e quatro sobre leitura do instrumento. | Divida em subseções “Preparação” e “Leitura”; mantenha o texto integral. | Cada frase na subseção correta, ordem interna preservada. |
| D03 | Artbook; seção de cinco frases com observação, hipótese, teste, resultado e limitação. | Separe em subseções “Ensaio” e “Limitações”; não transforme hipótese em resultado. | Cinco etapas presentes; hipótese e resultado não confundidos. |
| D04 | Artbook; seção longa com sete frases sobre manutenção preventiva de equipamento fictício, incluindo frequência mensal e limite de 40 °C. | Divida em duas ou três subseções com títulos curtos; preserve o limite e a frequência. | Sete frases e números preservados; nenhuma recomendação acrescentada. |

## Registro por execução

Duplicar esta linha para cada combinação caso × serviço. O campo “resposta”
deve conter apenas a saída necessária para reproduzir a classificação, sem
metadados de conta ou conversa.

| Caso | Serviço/modelo | Data | Instruções | Pacote (chars / tokens estimados) | Resultado | Códigos | Verificação semântica |
| --- | --- | --- | --- | --- | --- | --- | --- |
|  |  |  |  |  | Direto / reparo / falha |  | Passa / falha + observação |

## Limites

Este roteiro prepara o piloto, mas não afirma que os serviços foram testados.
Executar as 60 combinações requer acesso autorizado às interfaces/contas e
registro manual dos modelos mostrados por cada serviço. O piloto de
`F5-PILOTO-2026-10-05.md` continua sendo uma exploração sintética de uma tarefa,
feita via CLI/API; não substitui esta rodada pelos sites.
