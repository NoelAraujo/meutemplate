# Checklist — salvar projetos e exportar LaTeX

Objetivo: permitir que um documento seja salvo em disco, reaberto no editor sem
perder seus blocos e entregue a outra pessoa como um pacote LaTeX compilável.
O arquivo do projeto é a fonte dos dados; `.tex` e `.bib` são gerados a partir
dele. Markdown estruturado pode ser uma exportação de leitura, não o formato
necessário para reabrir o projeto.

## 1. Formato do projeto

- [ ] Definir `projeto.json` com `versao`, opções do documento (`literal`,
  `nocite`) e lista ordenada de blocos (`id`, `tipo`, `dados`, `coluna` quando
  aplicável).
- [ ] Documentar o esquema de cada tipo de bloco, inclusive linhas da prancha,
  células da tabela, referências e opções visuais.
- [ ] Usar caminhos relativos para imagens e outros arquivos do projeto;
  impedir caminhos absolutos ou que saiam da pasta do projeto.
- [ ] Preservar os IDs dos blocos ao abrir e validar IDs duplicados, tipos
  desconhecidos, campos obrigatórios e versões incompatíveis.
- [ ] Definir migrações de formato para que projetos antigos continuem abrindo
  após mudanças no modelo. Números de páginas e de figuras continuam derivados
  na renderização, sem serem gravados como dados permanentes.
- [ ] Definir o comportamento para arquivos ausentes ou corrompidos sem apagar
  o documento que já estiver aberto.

## 2. Salvar e abrir no disco

- [ ] Acrescentar ao servidor local rotas para criar, ler e atualizar um
  projeto; validar o conteúdo e restringir a gravação à pasta autorizada.
- [ ] Gravar `projeto.json` de forma atômica (arquivo temporário e substituição)
  e manter ao menos uma cópia recuperável da versão anterior.
- [ ] Criar ações **Novo**, **Abrir projeto** e **Salvar como**, com nome e
  localização visíveis na interface.
- [ ] Implementar salvamento automático após alterações, com debounce e uma
  gravação final ao terminar a edição; mostrar estados como «salvando»,
  «salvo» e «erro ao salvar».
- [ ] Evitar sobrescrever alterações externas sem aviso (por exemplo, usando
  uma revisão ou hash do projeto ao salvar).
- [ ] Tratar o `localStorage` atual como recuperação/migração: oferecer a
  importação dos dados existentes e não considerar seu `salvar()` silencioso
  uma confirmação de que o arquivo em disco foi atualizado.
- [ ] Garantir que abrir um projeto restaure os blocos, as opções e as imagens;
  seleção e histórico de desfazer podem começar vazios.

## 3. Imagens e demais recursos

- [ ] Associar cada imagem enviada ao projeto e guardar sua referência relativa
  no bloco, mantendo o arquivo original disponível para a exportação.
- [ ] Resolver caminhos de imagens da mesma forma na prévia HTML, no projeto
  reaberto e no LaTeX exportado.
- [ ] Identificar imagens referenciadas mas ausentes, sem descartá-las
  silenciosamente do documento.
- [ ] Definir quando arquivos de imagem sem referência podem ser removidos;
  evitar apagá-los durante o salvamento automático.

## 4. Pacote LaTeX compartilhável

- [ ] Gerar, em uma ação, um ZIP com `capitulo.tex`, `referencias.bib`,
  `artbook.cls`, imagens usadas e fontes locais necessárias ao motor escolhido.
- [ ] Manter no pacote os caminhos relativos esperados por `\includegraphics`
  e pelo `artbook.cls` (`fonts/` para XeLaTeX/LuaLaTeX).
- [ ] Incluir um `README.md` curto com motor de compilação, sequência de
  comandos, pacotes TeX necessários e a observação de que a paginação do PDF
  pode diferir da prévia no navegador.
- [ ] Definir a política para referências não citadas de acordo com `nocite`
  e verificar que o `.bib` exportado corresponde ao `.tex`.
- [ ] Compilar um pacote exportado em uma pasta separada, sem depender dos
  arquivos da pasta original do editor.

## 5. Verificação

- [ ] Criar testes unitários de serialização, validação, migração e reabertura
  para todos os tipos de bloco, incluindo prancha e tabela.
- [ ] Testar o ciclo **editar → salvar → fechar → abrir → editar**, conferindo
  também opções do documento e referências de imagem.
- [ ] Testar falhas de escrita, arquivo parcial/corrompido, versão futura e
  conflito entre duas abas ou uma edição externa.
- [ ] Testar que o ZIP contém somente os arquivos necessários e que um projeto
  com figuras, tabela listrada, código e bibliografia compila a partir dele.

## Opcional: exportação em Markdown

- [ ] Se houver necessidade de leitura fora do editor, gerar Markdown a partir
  de `projeto.json`, com convenções documentadas para blocos especiais.
- [ ] Só oferecer importação de Markdown se houver testes de ida e volta sem
  perda de dados; caso contrário, apresentá-lo claramente como exportação.
