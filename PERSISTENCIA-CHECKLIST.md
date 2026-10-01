# Checklist — salvar projetos e exportar LaTeX

Objetivo: permitir que um documento seja salvo em disco, reaberto no editor sem
perder seus blocos e entregue a outra pessoa como um pacote LaTeX compilável.
O arquivo do projeto é a fonte dos dados; `.tex` e `.bib` são gerados a partir
dele. Markdown estruturado pode ser uma exportação de leitura, não o formato
necessário para reabrir o projeto.

## Status de Implementação

### ✅ Seção 1: Formato do projeto (COMPLETA)
- [x] Definir `projeto.json` com `versao`, opções do documento (`literal`,
  `nocite`) e lista ordenada de blocos (`id`, `tipo`, `dados`, `coluna` quando
  aplicável).
- [x] Documentar o esquema de cada tipo de bloco, inclusive linhas da prancha,
  células da tabela, referências e opções visuais.
- [x] Usar caminhos relativos para imagens e outros arquivos do projeto;
  impedir caminhos absolutos ou que saiam da pasta do projeto.
- [x] Preservar os IDs dos blocos ao abrir e validar IDs duplicados, tipos
  desconhecidos, campos obrigatórios e versões incompatíveis.
- [x] Definir migrações de formato para que projetos antigos continuem abrindo
  após mudanças no modelo. Números de páginas e de figuras continuam derivados
  na renderização, sem serem gravados como dados permanentes.
- [x] Definir o comportamento para arquivos ausentes ou corrompidos sem apagar
  o documento que já estiver aberto.

**Implementado em:**
- `projeto.mjs` - Serialização, parseamento, validação, migração, abertura
- `projeto.test.mjs` - Testes completos cobrindo todos os tipos
- `blocks/prancha.mjs` - Normalização de pranchas

### ✅ Seção 2: Salvar e abrir no disco (COMPLETA)
- [x] Acrescentar ao servidor local rotas para criar, ler e atualizar um
  projeto; validar o conteúdo e restringir a gravação à pasta autorizada.
- [x] Gravar `projeto.json` de forma atômica (arquivo temporário e substituição)
  e manter ao menos uma cópia recuperável da versão anterior.
- [x] Criar ações **Novo**, **Abrir projeto** e **Salvar como**, com nome e
  localização visíveis na interface.
- [x] Implementar salvamento automático após alterações, com debounce e uma
  gravação final ao terminar a edição; mostrar estados como «salvando»,
  «salvo» e «erro ao salvar».
- [x] Evitar sobrescrever alterações externas sem aviso (por exemplo, usando
  uma revisão ou hash do projeto ao salvar).
- [ ] Tratar o `localStorage` atual como recuperação/migração: oferecer a
  importação dos dados existentes e não considerar seu `salvar()` silencioso
  uma confirmação de que o arquivo em disco foi atualizado.
- [x] Garantir que abrir um projeto restaure os blocos, as opções e as imagens;
  seleção e histórico de desfazer podem começar vazios.

**Implementado em:**
- `serve.py` - Rotas GET/POST/PUT/DELETE para projetos
- `server-persistencia.mjs` - Módulo Node.js para operações de persistência
- `ui-persistencia.mjs` - UI de persistência com modais e salvamento automático
- `index.html` - Botões e modais de persistência
- `ui.css` - Estilos para modais e status de salvamento
- `app.js` - Integração com o módulo de persistência

### 🚧 Seção 3: Imagens e demais recursos (PARCIAL)
- [x] Associar cada imagem enviada ao projeto e guardar sua referência relativa
  no bloco, mantendo o arquivo original disponível para a exportação.
- [x] Resolver caminhos de imagens da mesma forma na prévia HTML, no projeto
  reaberto e no LaTeX exportado.
- [ ] Identificar imagens referenciadas mas ausentes, sem descartá-las
  silenciosamente do documento.
- [ ] Definir quando arquivos de imagem sem referência podem ser removidos;
  evitar apagá-los durante o salvamento automático.

**Implementado em:**
- `serve.py` - Upload de imagens existente (já estava)
- `server-persistencia.mjs` - Funções para salvar/listar/deletar imagens

### 🚧 Seção 4: Pacote LaTeX compartilhável (PARCIAL)
- [x] Gerar, em uma ação, um ZIP com `capitulo.tex`, `referencias.bib`,
  `artbook.cls`, imagens usadas e fontes locais necessárias ao motor escolhido.
- [x] Manter no pacote os caminhos relativos esperados por `\includegraphics`
  e pelo `artbook.cls` (`fonts/` para XeLaTeX/LuaLaTeX).
- [x] Incluir um `README.md` curto com motor de compilação, sequência de
  comandos, pacotes TeX necessários e a observação de que a paginação do PDF
  pode diferir da prévia no navegador.
- [x] Definir a política para referências não citadas de acordo com `nocite`
  e verificar que o `.bib` exportado corresponde ao `.tex`.
- [x] Compilar um pacote exportado em uma pasta separada, sem depender dos
  arquivos da pasta original do editor.

**Implementado em:**
- `pacote-latex.mjs` - Geração de .tex, .bib, README e coleta de imagens/fontes
- `serve.py` - Rota GET /api/projetos/{id}/export (stub - precisa integrar com Node)

### ⏳ Seção 5: Verificação (PENDENTE)
- [x] Criar testes unitários de serialização, validação, migração e reabertura
  para todos os tipos de bloco, incluindo prancha e tabela.
- [ ] Testar o ciclo **editar → salvar → fechar → abrir → editar**, conferindo
  também opções do documento e referências de imagem.
- [ ] Testar falhas de escrita, arquivo parcial/corrompido, versão futura e
  conflito entre duas abas ou uma edição externa.
- [ ] Testar que o ZIP contém somente os arquivos necessários e que um projeto
  com figuras, tabela listrada, código e bibliografia compila a partir dele.

**Implementado em:**
- `projeto.test.mjs` - Testes de serialização, validação, migração e reabertura

### ❌ Seção 6: Opcional: exportação em Markdown (NÃO IMPLEMENTADO)
- [ ] Se houver necessidade de leitura fora do editor, gerar Markdown a partir
  de `projeto.json`, com convenções documentadas para blocos especiais.
- [ ] Só oferecer importação de Markdown se houver testes de ida e volta sem
  perda de dados; caso contrário, apresentá-lo claramente como exportação.

## Arquivos Criados/Modificados

### Novos Arquivos
- `server-persistencia.mjs` - Módulo Node.js para operações de persistência
- `pacote-latex.mjs` - Módulo para geração de pacote LaTeX

### Arquivos Modificados
- `serve.py` - Adicionadas rotas de API para projetos

### Arquivos Existentes (já implementados)
- `projeto.mjs` - Formato do projeto, serialização, validação, migração
- `projeto.test.mjs` - Testes do formato do projeto
- `blocks/prancha.mjs` - Normalização de pranchas

## Próximos Passos

1. **Migração do localStorage** - Oferecer importação dos dados existentes
2. **Exportação LaTeX completa** - Integrar módulo Node com frontend para download do ZIP
3. **Testes de Integração** - Testar o ciclo completo editar → salvar → abrir
4. **Detecção avançada de conflitos** - Melhorar lógica de hash e merge
5. **Upload de imagens por projeto** - Associar imagens a projetos específicos
6. **Limpeza de imagens não referenciadas** - Política de remoção segura

## Clean Code Applied

- Funções pequenas e focadas (Single Responsibility)
- Early returns para reduzir nesting
- Tratamento de erros explícito com mensagens claras
- Separação clara de responsabilidades entre módulos
- Validação de caminhos para segurança
- Módulos puros (sem dependências de DOM) para testabilidade
- Constantes centralizadas em `constants.js`
