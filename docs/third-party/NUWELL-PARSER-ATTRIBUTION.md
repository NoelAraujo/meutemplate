# Atribuição: técnicas do parser LaTeX do NuWell

O parser próprio de importação em `frontend/src/latex/parser.mts` adapta
técnicas e estruturas do parser Beamer do NuWell, mantido em:

`/home/noel/Documents/GITHUB-REPOS/nuwell/nuwell-backend/src/parsers/formats/beamer/`

As partes adaptadas incluem leitura de grupos LaTeX balanceados, expansão
limitada de macros textuais, proteção de matemática e reconhecimento de listas,
tabelas, figuras e citações. A implementação foi reescrita/adaptada em TypeScript (executa no navegador)
para a AST de blocos do Meutemplate. O parser Beamer original produz Markdown
de slides e não é usado como dependência de execução.

O NuWell está licenciado sob GNU Affero General Public License, versão 3
(AGPL-3.0). O projeto Meutemplate também é distribuído sob AGPL-3.0; a licença
aplicável está no arquivo `LICENSE` na raiz deste repositório. Consulte o
repositório NuWell e seu arquivo `nuwell-backend/LICENSE` para os termos e
avisos completos da origem.
