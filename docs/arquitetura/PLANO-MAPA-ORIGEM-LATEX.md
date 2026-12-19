# Plano de mapeamento entre o código LaTeX e a folha compilada

**Estado** — proposta para implementação futura. A viabilidade de rastrear argumentos durante a expansão de macros ainda precisa ser demonstrada no LuaTeX nativo e no BusyTeX do navegador.

## Resultado esperado

Ao editar uma ocorrência no código, a prévia atualiza o conteúdo que veio daquela ocorrência. Ao editar um trecho na folha, o editor altera somente o intervalo correspondente no arquivo correto. Duas expressões idênticas na mesma linha precisam continuar distinguíveis. Quando faltar evidência para decidir, preservar os dados e explicar ao usuário o que depende de recompilação ou de edição no código.

O primeiro marco é provar essa distinção com duas equações iguais em uma legenda. A prova deve funcionar sem procurar a primeira ocorrência do texto.

## Por que o mapa atual não basta

- Em `\part{A Primeira Parte}`, o rótulo gerado “Parte I” e o título podem apontar para a mesma linha do fonte. A palavra “Parte” aparece nos dois. Já houve uma edição que alterou o rótulo e deixou parte do título antigo na folha.
- No exemplo Tufte, a legenda de `marginfigure` contém várias equações. Ao trocar `\cos` por `\sin`, a prévia chegou a mostrar só “s”. O SyncTeX apontava para a linha de fechamento da legenda. Há também uma cópia na lista de figuras.
- O intervalo de glifos registra a ordem lógica dentro do parágrafo. Um glifo pode representar várias letras, e uma macro pode gerar texto, repetir um argumento ou não imprimir nada. Índices de glifos não são colunas do arquivo.

### Pontos de entrada no repositório

| Arquivo | O que verificar antes de alterar |
|---|---|
| `backend/capture.lua` e `frontend/public/busytex/capture.lua` | Captura do SyncTeX, atributos de parágrafo, ordem dos glifos e agrupamento na saída. Manter as duas cópias equivalentes. |
| `backend/compilar_local.py`, `frontend/public/busytex/compilar.js` e `captura.tex` na mesma pasta do worker | Injeção de código, deslocamentos de linha, passagens de compilação e associação de equações pelo lado esquerdo. |
| `frontend/src/ui/persistencia.mts` e `frontend/src/latex/paragrafo-impresso.mts` | Conversão da captura para `posLatex`, reunião de peças e atualização de intervalos após edição. |
| `frontend/src/latex/linhas-impressas.mts`, `captura-argumentos.mts`, `formula-impressa.mts` e `remendo.mts` | Associação por palavras, argumentos, fórmulas e contexto. Identificar onde uma busca é ampliada para outros trechos ou arquivos. |
| `frontend/src/ui/projeto-vivo.ts` e `modo-latex-painel.ts` | Ciclo de vida do mapa, navegação, sincronização nos dois sentidos e recompilação. |
| `frontend/src/paginar/folhas-latex.ts` | Ligação entre as peças impressas e o DOM. A identidade precisa sobreviver ao redesenho. |

## 1. Provar a captura antes de mudar o editor

Criar um documento mínimo versionável com a legenda abaixo e uma segunda cópia em um arquivo incluído. Gerar também a lista de figuras.

```tex
\documentclass{article}
\begin{document}
\listoffigures
\begin{figure}
  \caption{Antes $x = \cos(t)$, depois $x = \cos(t)$.}
\end{figure}
\end{document}
```

1. Compilar sem instrumentação adicional e guardar o texto, a geometria, as quebras e os arquivos auxiliares relevantes como referência.
2. Registrar o arquivo e os intervalos de cada argumento e expressão na versão original do fonte. Fazer a leitura respeitar comentários, comandos escapados, grupos aninhados, argumentos opcionais e ambientes literais. Avaliar o reaproveitamento de `frontend/src/latex/leitura.mts`.
3. Investigar em qual etapa o motor ainda distingue as duas ocorrências antes da expansão. Verificar se é possível associar uma identidade aos tokens ou à produção de nós e transportá-la por atributos até a saída. Um atributo colocado apenas depois da expansão pode chegar tarde demais.
4. Se os mecanismos passivos forem insuficientes, avaliar instrumentação restrita em uma cópia temporária de compilação. Testar argumentos móveis, títulos, referências, marcadores PDF, sumário e arquivos auxiliares. Nunca gravar marcadores no projeto, no ZIP exportado ou no texto mostrado ao autor.
5. Comparar as duas execuções em cada motor. Exigir as mesmas páginas, quebras, posições e conteúdo visível, com tolerância numérica documentada para arredondamentos. Verificar também se os auxiliares estabilizam e se a recompilação incremental continua funcional.

**Critério de avanço** — demonstrar no JSON de captura quais peças pertencem à primeira e à segunda fórmula, inclusive depois da quebra de linha. Se isso só for possível para alguns comandos, documentar a cobertura e manter explícitos os casos sem origem comprovada. Não generalizar o resultado do protótipo para macros arbitrárias.

## 2. Definir o contrato de origem

Propor uma versão opcional do mapa, preservando a leitura de projetos antigos. Começar com uma tabela de origens por compilação e referências compactas nas peças. Medir o custo antes de decidir a representação final.

| Informação | Semântica proposta |
|---|---|
| Revisão | Identifica o conjunto de arquivos efetivamente compilado. Um resultado atrasado não pode substituir o mapa de outra revisão. |
| Arquivo e intervalo | Caminho relativo do projeto e intervalo semiaberto `[de, ate)` no texto original. Usar unidades UTF-16 no limite com CodeMirror e converter explicitamente posições em bytes do LuaTeX. |
| Ocorrência | Identidade única dentro da revisão, independente do texto e da posição visual. Distinguir inclusões repetidas do mesmo arquivo. |
| Comando e argumento | Nome, índice do argumento e intervalo editável interno, excluindo delimitadores. Separar chamada, definição da macro e conteúdo fornecido pelo autor. |
| Saída | Referências para parágrafo, peças e, quando necessário, subintervalos de glifos. Uma origem pode ter várias saídas e uma peça pode reunir várias origens. |
| Papel e precisão | Distinguir conteúdo direto, cópia derivada, conteúdo gerado e origem desconhecida. Registrar se a associação é exata ou aproximada e se admite edição reversa. |

Manter um índice por arquivo e intervalo para código → folha e outro por peça e posição para folha → código. Não usar o texto, o nome do comando, o lado esquerdo da equação ou o ID de um nó DOM como identidade da ocorrência.

## 3. Integrar em etapas

1. **Observar sem escrever.** Transportar o mapa pelo worker, pela importação e pela persistência. Comparar decisões do novo mapa com as atuais em testes. Validar intervalos, referências e revisão ao carregar. Projetos antigos devem abrir e ganhar o mapa ao recompilar.
2. **Código → folha.** Priorizar origens exatas. Renderizar a equação inteira pelo motor matemático existente, mesmo quando a alteração troca uma única letra. Durante uma expressão incompleta, manter a última prévia válida e indicar que está pendente. Nunca aplicar a mudança como prosa em uma peça vizinha.
3. **Folha → código.** Permitir gravação automática somente quando a seleção resolver para uma origem editável inequívoca. Preservar comentários, comandos, delimitadores e arquivos vizinhos. Em rótulos gerados ou cópias derivadas, navegar à origem quando conhecida. Se a edição não puder ser aplicada, preservar o texto digitado e informar a limitação.
4. **Edições sucessivas.** Deslocar intervalos posteriores pelo tamanho real da mudança. Invalidar associações atravessadas por alterações estruturais, mudanças de macro ou inclusão. Tratar desfazer, refazer, renomear, F5 e respostas assíncronas de compilação. Atualizar o mapa e o conteúdo correspondente na mesma operação.
5. **Ambiguidade.** Uma associação incerta pode auxiliar a navegação. Não ampliar silenciosamente uma gravação para uma busca global. Uma cópia no sumário ou na lista de figuras pode aguardar recompilação. Recompilar não garante resolver macros sem origem identificável.

## Problema relacionado: as miniaturas das páginas ficaram feias

Observação do autor do projeto: no painel lateral, a aba **Páginas** (grade de miniaturas das folhas, `renderPaginas` em `frontend/src/ui/estrutura-modos.mts`, estilos `.estrutura-mini-*`) não ficou bonita em projetos LaTeX importados com as páginas compiladas. Ainda não foi investigado, então a causa abaixo é só uma hipótese.

- **Hipótese:** a folha compilada é montada com posições absolutas em pontos (`frontend/src/paginar/folhas-latex.ts`) e depois ajustada no DOM por `frontend/src/app/folhas.ts` (largura medida, linha de base, empurrão dos parágrafos editados). A miniatura é uma cópia reduzida dessa folha e pode não repetir esses ajustes, o que gera texto fora do lugar, cortes ou escala errada.
- **Relação com este plano:** o parágrafo agora é um bloco com várias peças posicionadas, e o mapa de origem deve mudar de novo a estrutura delas. A miniatura precisa ler a mesma estrutura, e não um desenho próprio, para não quebrar a cada mudança.
- **O que fazer:** reproduzir com o livro Tufte e com o artigo, registrar capturas de tela com a folha ao lado da miniatura, descobrir por que diferem e corrigir na origem. Se a cópia reduzida da folha real não ficar boa, avaliar uma miniatura simplificada (blocos de texto e figuras em cinza) feita a partir das peças, em vez da cópia fiel.

## 4. Testes de aceitação

- [ ] Editar somente a segunda fórmula idêntica do exemplo, nos dois sentidos. Conferir o arquivo completo antes e depois, a primeira fórmula intacta e o conteúdo renderizado na folha.
- [ ] Repetir com texto igual em arquivos distintos, caminhos com subpastas e duas inclusões do mesmo arquivo. Uma edição do arquivo compartilhado deve respeitar todas as suas inclusões.
- [ ] Em `\part{A Primeira Parte}`, apagar e redigitar o título. Preservar “Parte I”, sem resíduos, inclusive com título quebrado em três linhas e estilos aninhados.
- [ ] Em `marginfigure`, alterar `\cos` para `\sin` tecla por tecla, colando e desfazendo. Conferir o `data-tex` da expressão, a renderização visual, as equações vizinhas, a prosa e a lista de figuras.
- [ ] Cobrir ligaduras, acentos, caracteres fora do BMP, CRLF, hifenização, espaços, índices, expoentes e os logotipos TeX. Verificar os deslocamentos após inserir texto antes da fórmula.
- [ ] Testar uma macro que duplica o argumento, outra que gera texto fixo e uma seleção que cruza duas origens. Confirmar que nenhuma escrita ambígua altera o projeto.
- [ ] Reabrir projeto antigo, recompilar, salvar e recarregar. Simular a chegada de uma compilação anterior após nova edição.
- [ ] Abrir a aba Páginas com o livro Tufte e com o artigo. Cada miniatura deve mostrar a folha reconhecível, sem texto fora do lugar nem corte, antes e depois de editar um parágrafo e de recompilar.
- [ ] Medir tempo de compilação, tamanho da captura, memória e latência de edição antes e depois no livro Tufte. Registrar os resultados e quaisquer limites conhecidos.

### Verificação inicial

Rodar a partir da raiz e conferir os nomes dos testes caso tenham mudado.

```sh
node --test frontend/src/latex/*.test.mjs frontend/src/ui/modo-latex.test.mjs
(cd frontend && npm run typecheck)
python3.14 frontend/tests/captura-argumentos.browser.py
python3.14 frontend/tests/modo-latex-arquivos.browser.py compilado tufte
```

Os testes de navegador usam Playwright, Chromium e Vite em `MEUTEMPLATE_TEST_URL`. O cenário Tufte depende do ZIP local e pode ser pulado. Manter o documento mínimo independente desse ZIP. O cenário com worker simulado não comprova a origem real dos glifos. Validar a captura com BusyTeX real e LuaLaTeX nativo, inclusive com cache do navegador já preenchido.

**Entrega esperada do próximo agente** — começar pela prova do item 1, registrar a decisão técnica e suas limitações, depois implementar por etapas com testes de regressão e commits separados. Coordenar alterações em arquivos compartilhados com outros agentes ativos.
