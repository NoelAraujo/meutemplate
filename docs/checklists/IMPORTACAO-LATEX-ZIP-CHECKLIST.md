# Checklist — Importar projeto LaTeX por ZIP

## Objetivo

Permitir que a pessoa importe um `.zip` de projeto LaTeX (por exemplo, baixado
do Overleaf) e transforme o conteúdo reconhecido em blocos editáveis do editor.
O fluxo deve trazer texto, estrutura, matemática, referências e figuras,
avisar sobre o que não puder converter fielmente e mostrar um resumo com amostras
antes de criar um projeto novo. A cópia dos fontes originais ainda não é arquivada nesta fase.

O importador é uma conversão de entrada: a exportação LaTeX existente continua
sendo o fluxo de saída. A importação não deve prometer compatibilidade com todo
o ecossistema TeX; deve identificar limitações e recomendar que a pessoa guarde o ZIP original.

## Escopo inicial proposto

- Arquivo `.zip` de até 50 MB, no máximo 2.000 entradas e 150 MB descompactados; os limites ainda precisam de revisão de produto.
- Seleção automática do `.tex` principal quando houver um candidato claro;
  seleção manual quando houver mais de um.
- Resolução de `\\input`, `\\include` e caminhos relativos dentro do ZIP.
- Conversão de comandos estruturais e conteúdo comum para blocos do editor.
- Extração de imagens referenciadas e criação de blocos de figura.
- Leitura de arquivos `.bib`, criação de blocos de referência e associação às
  citações reconhecidas.
- Prévia e relatório de conversão; só gravar no projeto após a confirmação da
  pessoa usuária.
- Nós da AST que não tiverem mapeamento viram blocos de código com a estrutura
  JSON; a preservação integral dos fontes originais fica pendente.

## 1. Levantamento e decisões técnicas

- [x] Mapear os tipos de bloco existentes e seus campos no catálogo do editor.
- [x] Mapear o formato persistido do projeto, os caminhos permitidos para
  imagens/recursos e as rotas existentes para criação/abertura de projetos.
- [x] Decidir o parser estrutural: usar parser próprio em TypeScript, executado no navegador (Web Worker), sem Pandoc nem executável externo; o site não depende de backend para analisar o ZIP.
- [x] Inspecionar o parser próprio em `/home/noel/Documents/GITHUB-REPOS/nuwell/nuwell-backend/src/parsers/formats/beamer`: ele é focado em Beamer e produz Markdown de slides; o caminho sem frames faz limpeza genérica do corpo, sem mapear capítulos/seções/tabelas em blocos de artigo.
- [x] Adaptar técnicas reutilizáveis do NuWell (grupos balanceados, macros, matemática, listas, tabelas e figuras) para saída estrutural compatível com o editor; revisão do corpus identificou limites em condicionais e células mescladas.
- [x] Definir e implementar a representação AST de cabeçalhos, matemática, citações, figuras, legendas e etiquetas para o parser próprio.
- [x] Definir a recuperação de posições de origem e conteúdo literal que não
  apareça na AST própria.
  → cada bloco, aviso e descarte leva arquivo:linha; o conteúdo sem equivalente vai literal para o relatório (`corpus.test.mjs`).
- [x] Definir o que acontece com preâmbulo, classe `.cls`, estilos `.sty`,
  comandos personalizados, anexos e fontes do projeto.
  → `.sty`/`.cls` do ZIP só fornecem macros simples; aparência e fontes não entram, com aviso (`corpus.test.mjs`).
- [~] Definir limites configuráveis para ZIP, número de entradas, tamanho
  descomprimido, profundidade de diretórios e duração da conversão.
- [x] Definir formato do relatório de conversão: já mostra avisos e arquivos
  ignorados; faltam erros por trecho, posição de origem e conteúdo literal preservado.
  → `relatorio.mts`: convertido, preservado, avisos e não importado, na prévia e em `.txt` (`corpus.test.mjs` e navegador).
- [x] Remover a dependência de Pandoc do backend e da imagem Docker; o parser próprio atende o caminho inicial de conversão.

## 2. Entrada do ZIP e segurança

- [x] Adicionar a ação **Importar projeto LaTeX** no ribbon Arquivo, acionando o seletor ZIP; validado no navegador real.
- [~] Aceitar ZIP sem extraí-lo diretamente em caminhos controlados pelo
  arquivo; rejeitar path traversal, caminhos absolutos, links simbólicos e
  nomes inválidos.
- [~] Validar tamanho comprimido e descomprimido, número de entradas, razão de
  compressão e tipos de arquivo aceitos para reduzir risco de ZIP bomb.
- [~] Rejeitar arquivos executáveis e não executar comandos, scripts, shell
  escape, `latexmk`, compilação, `\write18` ou código vindo do arquivo.
- [~] Manter extração e processamento em diretório temporário isolado, com
  limpeza garantida em sucesso, falha ou cancelamento.
- [x] Processar o ZIP no próprio navegador (leitor de ZIP em `frontend/src/latex/zip.mts`); nada é enviado a servidor ou serviço externo na análise. Só as imagens, ao confirmar, vão ao armazenamento de imagens do editor.
- [~] Exibir erros de ZIP inválido, arquivo grande, limite excedido e projeto
  sem fonte LaTeX principal com instruções úteis.

## 3. Localizar e percorrer o projeto

- [x] Encontrar arquivos `.tex` sem depender de um nome fixo como `main.tex`.
  → candidatos por conteúdo; `subfiles` e `standalone` não concorrem com o principal (`corpus.test.mjs`).
- [x] Detectar o candidato principal pela presença de `\\documentclass` e
  `\\begin{document}`; pedir seleção se houver ambiguidade.
  → vários candidatos pedem escolha, salvo um único `main.tex` (`latex.test.mjs`).
- [x] Expandir `\\input` e `\\include` locais com caminhos relativos confinados ao ZIP. `\\subfile`/`\\import` ainda não são expandidos.
  → também `\subfile`, `\import`, `\subimport` e `\input nome`; nada é expandido em verbatim (`corpus.test.mjs`).
- [x] Detectar ciclos, referências ausentes e includes duplicados sem travar.
  → ciclo interrompe com mensagem; ausente e repetido viram aviso (`latex.test.mjs`).
- [x] Ler `.bib` e localizar imagens em formatos suportados (inicialmente PNG,
  JPEG no primeiro corte; SVG e PDF ainda ficam como aviso de formato não importado).
  → PNG/JPEG conferidos pela assinatura do arquivo; SVG vira PNG a 300 dpi no navegador; PDF/EPS seguem só com aviso (`corpus.test.mjs` e navegador).
- [x] Resolver caminhos relativos, extensões implícitas e `\\graphicspath` nas imagens referenciadas; cobertura ainda precisa de revisão.
  → pasta do arquivo que cita, `\graphicspath`, `..` dentro do ZIP e diferença de maiúsculas (`corpus.test.mjs`).
- [x] Listar arquivos processados e não importados na prévia e avisar sobre
  includes/imagens ausentes; ainda não há análise semântica de arquivos auxiliares desconhecidos.

## 4. Conversão para blocos

- [x] Converter `\\chapter`, `\\section`, `\\subsection` e níveis definidos
  em blocos estruturais, preservando hierarquia e ordem.
  → `latex.test.mjs` e `corpus.test.mjs`; `\section` em `article` continua virando `capitulo` (decisão em aberto).
- [x] Converter parágrafos e comandos básicos de ênfase/links para o modelo de
  texto inline já usado pelo editor.
  → corrigido: ênfase e links saíam como texto literal no `.tex` (`latex.test.mjs` e compilação).
- [x] Converter listas `itemize` e `enumerate` para blocos/listas compatíveis,
  preservando itens aninhados quando suportado.
  → sublistas por tabulação, `description` e rótulo de `\item[…]` (`latex.test.mjs`).
- [x] Converter matemática inline para marcação inline e matemática em display
  para blocos de equação, mantendo o código LaTeX da fórmula.
  → `latex.test.mjs`; numeração conferida no PDF compilado.
- [~] Converter tabelas simples e ambientes de código/verbatim pela AST própria; o corpus cobriu `tabular`, `tabularx` e `longtable`, mas uma célula `\multicolumn` ainda é achatada. Citações destacadas entram sem autoria e notas laterais ainda ficam pendentes.
  → `tabular`, `tabularx` e `longtable` no `corpus.test.mjs`; autoria de citação e nota lateral feitas. Célula mesclada segue achatada, com aviso.
- [x] Preservar citações e referências `\\ref` como LaTeX inline e etiquetas de títulos/figuras/tabelas; exportação já emite `\\label` para cabeçalhos e ilustrações, falta conferir resultado compilado/impressão.
  → `\ref` de título, figura, tabela e equação conferidos na folha, na impressão e no PDF dos 11 perfis.
- [x] Preservar a ordem de leitura ao expandir `\\input` e `\\include`.
- [x] Manter origem por arquivo/linha usando offsets do parser; o corpus S-Score mapeou 459/459 blocos, falta validar outros documentos e a origem de avisos.
  → conferido em arquivos incluídos e em avisos (`corpus.test.mjs`).
- [x] Gerar IDs únicos e compatíveis com o formato atual do projeto.
- [x] Não executar macros personalizadas; expandir macros textuais simples (`\newcommand` opcional/sem argumento, `\def` simples e `\DeclareMathOperator`) e `\input`/`\include` locais. Código literal fica protegido; macros condicionais permanecem com aviso.

## 5. Referências e citações

- [x] Analisar entradas BibTeX simples e convertê-las para os dados dos blocos de referência existentes; macros BibTeX ainda precisam de cobertura.
  → `banco-bib.mts`: `@string`, `#`, texto solto, entrada incompleta e campos do biblatex (`corpus.test.mjs`).
- [x] Preservar o BibTeX original quando campos ou tipos não forem mapeados.
  → a entrada original vai para o bloco; só macros são trocadas pelo texto e campos clássicos acrescentados (`corpus.test.mjs`).
- [x] Reconhecer citações comuns (`\\cite`, `\\parencite`, `\\textcite` e
  variantes selecionadas) e associar suas chaves às referências importadas.
  → `latex.test.mjs`; chaves do `.tex` e do `.bib` exportados comparadas no `corpus.test.mjs`.
- [~] Detectar chaves citadas sem entrada bibliográfica, entradas duplicadas e
  entradas não citadas.
  → os três avisos existem; sem teste próprio para entrada duplicada e não citada.
- [x] Registrar comandos/estilo bibliográficos detectados nos metadados e
  avisar que a aparência original não é reproduzida automaticamente.
- [x] Confirmar referência BibTeX e citação editáveis após salvar/reabrir e presentes no `.bib`/`.tex` exportados no teste de navegador.

## 6. Figuras e recursos

- [x] Copiar imagens PNG/JPEG locais referenciadas com nomes hash e caminhos relativos; 12 assets sobreviveram à importação e entraram no ZIP exportado.
- [x] Criar blocos de figura com arquivo e legenda quando identificáveis; figuras apareceram na prévia e no `.tex` exportado.
- [x] Preservar ordem das figuras, etiquetas e links `\\ref` reconhecidos pelo parser próprio; o `.tex` exportado foi inspecionado, mas ainda falta validar referências cruzadas renderizadas/compiladas.
  → numeração conferida na folha, na impressão e no PDF compilado.
- [x] Informar sobre arquivos ausentes, formatos não suportados e imagens que
  precisam ser convertidas.
  → `corpus.test.mjs`.
- [x] Tratar TikZ/PGF e gráficos gerados por código como fonte preservada ou
  figura derivada somente se houver uma estratégia de renderização segura e
  suportada; nunca executar código do ZIP para gerar imagem.
  → estratégia: figura sem imagem com legenda e etiqueta, mais o código em bloco; nunca preenche o campo que o TikZJax compila sozinho (`corpus.test.mjs`; navegador sem acesso externo).
- [x] Evitar perder transparência, resolução ou proporção ao registrar assets.
  → PNG/JPEG entram byte a byte (`corpus.test.mjs`).

## 7. Prévia, revisão e gravação

- [x] Mostrar contagem e amostras dos blocos antes de importar; conferido na prévia real do navegador (459 blocos).
- [~] Exibir prévia visual dos primeiros 12 blocos, com títulos, texto, tabelas, figuras e matemática/código em formato literal; conferida no navegador, ainda não replica o renderizador completo do editor.
- [x] Distinguir conversão, preservação literal e conteúdo ignorado; avisos e blocos convertidos exibem origem quando localizada, mas falta inspeção individual e precisão para alguns avisos.
  → relatório por trecho na prévia, com arquivo:linha e conteúdo literal (navegador).
- [x] Permitir voltar da prévia e escolher outro `.tex` principal usando o mesmo arquivo ZIP selecionado.
- [x] Importar como projeto novo por padrão; fluxo browser E2E criou o projeto e o nome/estado voltaram após recarga.
- [~] Gravar documento e imagens em staging e publicar a pasta do projeto atomicamente no servidor; na pasta local a importação aguarda a cópia e avisa se falhar, mas a gravação não é uma transação única.
- [x] Abrir o projeto importado e registrar nos metadados o nome do ZIP, o `.tex` principal e a data, sem depender do ZIP continuar disponível.
- [x] Oferecer cancelamento durante envio/análise; cancelar encerra o Web Worker que analisa o ZIP; não há arquivos temporários.

## 8. Verificação e critérios de aceite

- [x] Criar corpus pequeno e redistribuível de projetos LaTeX de teste: simples,
  multi-arquivo, com imagens, equações, BibTeX, tabelas e macros não suportadas.
  → `frontend/src/latex/fixtures/`: `simples`, `multiarquivo` e `artigo`, escritos para os testes.
- [x] Conferir que o fluxo HTTP completo cria, abre, salva e reabre um projeto do corpus com títulos, parágrafos,
  matemática, citações, referências e figuras na ordem correta.
- [x] Conferir que `\\input`/`\\include` são incorporados uma única vez e na
  posição correta.
  → `corpus.test.mjs`.
- [x] Conferir no round trip pela API que o `.bib` cria bloco de referência, a chave citada permanece no parágrafo e as 12 imagens suportadas são copiadas para o projeto e continuam registradas ao reabri-lo.
- [x] Exercitar parser com o corpus S-Score em ZIP reduzido criado em memória, sem alterar a pasta fonte: 25 includes, 459 blocos, 21 figuras, 22 tabelas e 12 imagens PNG/JPEG; os 9 PDFs de figura foram avisados como formato não suportado e TikZ/titlepage permaneceram como LaTeX editável. Os 459 blocos receberam origem arquivo/linha.
- [x] Revisar uma cópia ZIP reduzida do corpus NuWell, mantendo as fontes originais somente para leitura: 546 blocos, 22 tabelas, 13 equações, 61 figuras e 50 imagens PNG/JPEG. `verbatim`, `lstlisting`, `minted`, `\verb` e `\lstinline` mantêm macros literais; `\nomefaixa`, que depende de `\ifstrequal`, fica preservada com aviso. Permanecem avisos para 9 PDFs, 15 figuras com múltiplas imagens e uma célula mesclada.
- [x] Corrigir a expansão indevida de macros dentro de trechos literais e evitar expansão parcial de macros condicionais; cobrir macros opcionais, sem argumento, `\def`, `\DeclareMathOperator` e formatos literais em testes de regressão.
- [x] Validar round trip HTTP temporário: analisar ZIP, converter AST pelo mapeador TypeScript, enviar imagens, criar projeto em staging, abrir, salvar com ETag e reabrir; citação sintética BibTeX e 56 referências cruzadas sobreviveram. Projeto e dados temporários removidos após a verificação.
- [x] Conferir que comandos/macros não suportados aparecem no relatório e seu
  conteúdo não desaparece silenciosamente.
- [x] Conferir que ZIP malicioso, inválido, ambíguo ou acima dos limites falha
  sem alterar o projeto já aberto.
  → navegador: ZIP inválido, com travessia e bomba, com projeto aberto; folha, numeração e arquivo salvo ficaram idênticos.
- [x] Conferir exportação LaTeX e impressão/PDF no navegador: ZIP íntegro com `.tex`, `.bib` e 12 imagens; impressão do editor gerou PDF válido. A comparação visual com o PDF original continua pendente.
  → antes só se conferia que o ZIP abria. Agora o `.tex` é compilado: 11 perfis sem erro nem referência indefinida, com `abntex2` e `babel-portuges` do CTAN em pasta temporária.
- [ ] Fazer revisão visual e de conteúdo lado a lado com o PDF original para o
  corpus de aceite.
- [x] Documentar formatos e comandos suportados, limites conhecidos e como
  revisar a importação.
  → `docs/guias/IMPORTACAO-LATEX.md`.

## Ordem sugerida de implementação

1. Levantamento do modelo de blocos e prova técnica do parser escolhido.
2. Upload/seleção segura do ZIP e identificação do arquivo principal.
3. Conversão da estrutura e texto para blocos, com relatório e prévia.
4. Inclusão de imagens e referências BibTeX.
5. Matemática, listas, tabelas, citações cruzadas e includes adicionais.
6. Corpus de aceite, documentação e refinamento de erros/limites.

## Fora do primeiro corte

- Reproduzir fielmente paginação, tipografia, macros e comandos de qualquer
  classe ou pacote LaTeX.
- Executar `pdflatex`, `xelatex`, `lualatex`, `latexmk`, shell escape ou código
  arbitrário fornecido no ZIP.
- Converter automaticamente todos os desenhos TikZ/PGF para elementos vetoriais
  editáveis.
- Garantir equivalência visual pixel a pixel com o PDF original.


## Trabalho já iniciado

- [x] Conferir tipos/campos de bloco, NDJSON e rotas atuais de projeto/imagem.
- [x] Definir AST estrutural compatível com o mapeador existente para cabeçalhos, matemática, figuras, legendas, etiquetas e citações.
- [x] Implementar leitura segura do ZIP, expansão de includes e chamada do parser próprio em `frontend/src/latex/` (`zip.mts`, `projeto.mts`, `parser.mts`, `worker.mts`).
- [~] Mapear AST para blocos, tabelas e referências BibTeX em `frontend/src/latex/blocos.mts` e `bibliografia.mts`; conferir fidelidade e cobertura de formatos.
- [x] Adicionar a ação no ribbon Arquivo, resumo, prévia e criação de projeto; fluxo completo conferido no navegador. Retomar a análise após voltar ainda pode ser melhorado para não reprocessar o ZIP.
- [x] Usar parser próprio no navegador; Pandoc não é instalado nem chamado.
- [x] Salvar a origem do ZIP nos metadados do documento.
- [x] Listar arquivos processados/não importados e avisar sobre comandos LaTeX literais preservados.
- [~] Preservar etiquetas de títulos e referências cruzadas reconhecidas pelo parser próprio como `\\ref{...}`; a saída `.tex` foi inspecionada, mas ainda falta conferir referências renderizadas/compiladas.
- [x] Registrar os comandos e o estilo bibliográfico detectados e avisar que a aparência original não é aplicada.
- [~] Exibir prévia visual segura do conteúdo convertido; conferida no navegador, ainda falta aproximar a aparência do renderizador completo do editor.
- [~] Associar blocos e avisos estruturais a arquivo/linha de origem e persistir o mapa; verificar precisão em projetos com comandos e texto repetido.
- [x] Voltar da prévia para escolher outro `.tex` principal sem pedir o ZIP novamente.
- [x] Cancelar o envio/análise e limpar os temporários.
- [x] Validar typecheck e build de produção da interface; ambos passaram.
- [x] Testes automatizados do parser e do leitor de ZIP em `frontend/src/latex/latex.test.mjs` (`node --test`).
- [x] Documentar a estratégia do parser próprio e remover o Pandoc da imagem Docker.

## Pendências (2026-12-16)

- Revisão lado a lado com o PDF original em projetos reais (depende de quem conhece o documento).
- PDF e EPS como imagem: exigiria um leitor de PDF no navegador, que o repositório não tem.
- Teoremas e `thebibliography` ficam como código LaTeX, por falta de bloco equivalente.
- Decidir se `\section` em `article` deve continuar virando `capitulo`.
- Na pasta local, a gravação de documento e imagens não é uma transação única.
