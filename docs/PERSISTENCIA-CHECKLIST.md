# Checklist — Salvar projetos e exportar LaTeX

Objetivo: permitir que um documento seja salvo em disco, reaberto no editor sem
perder seus blocos e entregue a outra pessoa como um pacote LaTeX compilável.
O arquivo do projeto (`projeto.ndjson`) é a fonte dos dados; `.tex` e `.bib` são
gerados a partir dele.

---

## Status de Implementação

### ✅ Seção 1: Formato do projeto (COMPLETA)
- [x] Definir `projeto.ndjson` com `versao`, opções do documento (`literal`,
  `nocite`) e lista ordenada de blocos (`id`, `tipo`, `dados`, `coluna` quando
  aplicável).
- [x] Codificar uma linha de cabeçalho (`f`, `v`, `l`, `n`, `p`, `m`) e uma
  linha por bloco (`i`, `T`, `d`, `C`); o leitor rejeita arquivos JSON antigos.
- [x] Documentar o esquema de cada tipo de bloco, inclusive linhas da prancha,
  células da tabela, referências e opções visuais.
- [x] Usar caminhos relativos para imagens e outros arquivos do projeto;
  impedir caminhos absolutos ou que saiam da pasta do projeto.
- [x] Preservar os IDs dos blocos ao abrir e validar IDs duplicados, tipos
  desconhecidos, campos obrigatórios e versões incompatíveis.
- [x] Manter migrações de versão do modelo de dados dentro do NDJSON. Não há
  compatibilidade com o arquivo JSON anterior. Números de páginas e figuras
  continuam derivados na renderização, sem serem gravados como dados permanentes.
- [x] Definir o comportamento para arquivos ausentes ou corrompidos sem apagar
  o documento que já estiver aberto.

**Implementado em:**
- `projeto.mjs` — Serialização, validação, migração e parser puro (sem DOM).
- `projeto.test.mjs` — Testes unitários cobrindo todos os tipos de blocos e migrações.
- `blocks/prancha.mjs` — Normalização de pranchas.

---

### ✅ Seção 2: Salvar e abrir no disco (COMPLETA)
- [x] Acrescentar ao servidor local (`serve.py`) rotas REST completas para criar,
  ler, atualizar, renomear e excluir projetos; validar o conteúdo e restringir a
  gravação à pasta autorizada (`web/projetos/`).
- [x] Gravar `projeto.ndjson` de forma atômica (arquivo temporário e substituição)
  e manter backup recuperável da versão anterior (`projeto.ndjson.backup`).
- [x] Criar ações **Novo**, **Abrir projeto** (com busca e ordenação por data/nome),
  **Salvar** (`Ctrl+S`) e **Salvar como** (`Ctrl+Shift+S`), com nome e chip
  de status visíveis na barra do editor.
- [x] Implementar salvamento automático após alterações com debounce (1200ms) e
  gravação com `keepalive` ao fechar a janela (`beforeunload`); mostrar estados
  como `salvando`, `salvo`, `erro`, `offline` e `conflito`.
- [x] Evitar sobrescrever alterações externas sem aviso usando revisão/ETag SHA-256
  (`If-Match`), com diálogo de resolução de conflito (recarregar ou sobrescrever).
- [x] Tratamento de sessão / rascunho: ao iniciar, restaura o último projeto
  aberto ou permite que rascunhos em tela sejam salvos a qualquer momento como
  novo projeto em disco via atalho ou modal.
- [x] Garantir que abrir um projeto restaure os blocos, as opções e as imagens,
  reiniciando o histórico de desfazer para evitar inconsistências.

**Implementado em:**
- `serve.py` — Rotas REST (`GET/POST /api/projetos`, `GET/PUT/DELETE /api/projetos/{id}`,
  `POST /api/projetos/{id}/renomear`, `GET /api/status`).
- `src/ui/persistencia.mjs` — Interface com chip na barra, modal de projetos com busca,
  autosave, atalhos de teclado e gestão de conflitos.
- `check-projetos.py` — Testes automatizados do ciclo completo de CRUD em disco.

---

### 🚧 Seção 3: Imagens e recursos (PARCIAL)
- [x] Upload de imagens com hash SHA-256 via `POST /api/imagens`, deduplicação e
  armazenamento na pasta `imagens/`.
- [x] Guardar referências relativas nos blocos e servir imagens corretamente na
  prévia HTML e no LaTeX compilável.
- [x] Resolução consistente de caminhos relativos na tela e no pacote exportado.
- [ ] Identificar visualmente na tela blocos com imagens referenciadas que
  estejam ausentes no disco.
- [ ] Definir política de limpeza para imagens órfãs (não referenciadas por
  nenhum projeto), sem afetar projetos existentes.

**Implementado em:**
- `serve.py` — Rota `POST /api/imagens` com hash e verificação de integridade.
- `check-upload.py` — Teste automatizado de upload e leitura de imagem.

---

### ✅ Seção 4: Pacote LaTeX compartilhável (COMPLETA)
- [x] Gerar, em uma ação na interface, um ZIP contendo `capitulo.tex`,
  `referencias.bib` (se houver citações), `artbook.cls`, fontes `.otf` de `fonts/`,
  imagens usadas e `README.md`.
- [x] Manter no pacote os caminhos relativos esperados por `\includegraphics`
  e pelo `artbook.cls`.
- [x] Incluir `README.md` com instruções de compilação (`xelatex` / `lualatex`),
  requisitos e notas sobre paginação.
- [x] Definir política para referências não citadas com `nocite` e sincronizar
  o `.bib` com o `.tex`.
- [x] Detecção no servidor de imagens faltantes com retorno no cabeçalho
  `X-Artbook-Faltando` e aviso claro na interface.
- [x] Download direto pelo navegador com acionamento pelo botão «Exportar LaTeX».

**Implementado em:**
- `serve.py` — Endpoint `POST /api/exportar` nativo em Python usando `zipfile`.
- `exportar.js` — Geração do código `.tex` e `.bib` a partir dos blocos.
- `src/ui/persistencia.mjs` — Integração de exportação com download automático e alertas.

---

### 🟡 Seção 5: Verificação e Testes (PARCIAL)
- [x] Testes unitários de serialização, validação, migração e catálogo de blocos
  (`projeto.test.mjs`, `blocks/tabela.test.mjs`).
- [x] Testes de geração de LaTeX e BibTeX (`exportar.test.mjs`).
- [x] Testes automatizados de API: criação, leitura, atualização atômica com
  revisão/ETag, conflito 409, renomeação e exclusão (`check-projetos.py`).
- [x] Teste automatizado de envio e integridade de imagens (`check-upload.py`).
- [x] Verificação estática unificada executável via `./web/testes/check.sh`.
- [ ] Teste automatizado de compilação TeX real do ZIP exportado (descompactar em
  sandbox temporário e executar `xelatex capitulo.tex`).

---

### ⚪ Seção 6: Opcional: exportação em Markdown (NÃO IMPLEMENTADO)
- [ ] Gerar Markdown estruturado para leitura externa a partir de `projeto.ndjson`.
  (Classificado como opcional de baixa prioridade, pois `.tex` e `.pdf` são as
  saídas primárias).

---

## Arquivos Relevantes da Arquitetura

### Backend e Testes de Servidor
- `serve.py` — Servidor HTTP local anti-cache com endpoints REST de projetos,
  upload de imagens e empacotamento ZIP.
- `check-projetos.py` — Testes de validação das rotas de projetos em disco.
- `check-upload.py` — Testes de envio de imagem e integridade de sha256.
- `check.sh` — Suite completa de testes estáticos, sintaxe ESM e rotas.

### Frontend de Persistência e Exportação
- `src/ui/persistencia.mjs` — Controlador da UI de projetos (modais, busca, atalhos,
  autosave e exportação).
- `projeto.mjs` — Esquema de dados, serialização e migrações do `projeto.ndjson`.
- `exportar.js` — Conversão da árvore de blocos para `.tex` e `.bib`.
- `index.html` e `ui.css` — Elementos da interface, modais e estilos de status.

> **Nota:** Arquivos como `server-persistencia.mjs` e `pacote-latex.mjs` eram
> rascunhos iniciais em Node.js substituídos pela implementação nativa em Python
> (`serve.py`) e ESM no navegador (`src/ui/persistencia.mjs` e `exportar.js`). Foram
> removidos na limpeza de débito técnico.

---

## Próximos Passos Prioritários

1. **Aviso de Imagens Ausentes na Folha:** Exibir um placeholder/alerta visual
   quando um bloco referenciar uma imagem que não existe em `imagens/`.
2. **Teste de Compilação do ZIP Exportado:** Script para validar que o ZIP
   gerado compila diretamente com `xelatex` em diretório temporário.
3. **Limpeza de Imagens Órfãs:** Utilitário ou ação manual para identificar
   arquivos em `imagens/` que não estejam em nenhum `projeto.ndjson`.
