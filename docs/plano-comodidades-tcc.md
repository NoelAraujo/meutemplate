# Plano: comodidades para quem escreve TCC (execução em paralelo)

**Marcação:** `[ ]` não iniciado · `[~]` em edição agora · `[x]` terminado (código + teste).
Marcar item a item, na hora. Cada agente edita só as próprias linhas.

## Regras de paralelismo
- Mesmo checkout, sem worktree. Cada agente é **dono de arquivos novos** (lista abaixo) e não edita arquivos compartilhados.
- Onda 1 = lógica pura + testes `.test.mjs` (sem DOM, sem fiação). Onda 2 = fiação na UI (HTML, ribbon, inspetor, CSS), feita por integradores por área.
- Itens curtos: se falhar, o agente corrige no próprio escopo e relata. Validar com `npm run typecheck` + o teste do módulo; `npm run build` só ao fim de cada onda (sincronização).
- Sem commit sem pedido.

## Onda 1 — lógica pura (paralela, arquivos disjuntos)
### A. Bug de renomear etiquetas — dono: `frontend/src/state.ts` (+ teste novo)
- [x] `renomearCitacoes` atribui o retorno de `trocar` de volta em `bloco.dados[campo]` (verificar prefixo real dos campos de revisão no código)
- [x] Regex cobre `\ref`, `\eqref`, `\autoref`, `\pageref`
- [x] `updateDados` cobre `linhas.<id>.figura.etiqueta` (subfigura de prancha)
- [x] Teste: texto, legenda, aninhados, prancha, não altera outras chaves nem campos de revisão

### B. Citações: DOI/arXiv/URL → BibTeX — dono: `ui/colar-bibtex.mts` + `bibliografia/resolver-fonte.mts`
- [x] Reconhecer DOI, arXiv e URL colados no `\cite{}`
- [x] Buscar BibTeX (Crossref/arXiv) com função injetável de fetch (testável offline)
- [x] Teste com fetch simulado; falha de rede não quebra o texto

### C. Transformações de citação — dono: `frontend/src/citacoes/transformar.mts`
- [x] `\cite{}` ↔ `\citeonline{}` (função pura)
- [x] Detectar e mesclar `\cite{a} \cite{b}` → `\cite{a,b}` (sugestão + aplicação)
- [x] Testes (inclui `\cite[p.~3]{}` e espaços/quebras)

### D. Auditoria de bibliografia — dono: `frontend/src/citacoes/auditoria.mts`
- [x] Referências nunca citadas
- [x] `\cite{}`/`\ref{}` quebrados (com posição para saltar)
- [x] Campos obrigatórios faltando (ano, editora/local, data de acesso em URL)
- [x] Testes

### E. Redação — dono: `frontend/src/redacao/` (`vicios.mts`, `citacao-longa.mts`, `conectivos.mts`)
- [x] Eco de palavras (3+ em frases vizinhas)
- [x] Frases > 40 palavras e parágrafos-muro
- [x] 1ª pessoa quando perfil impessoal
- [x] Citação direta longa (> 3 linhas) em parágrafo comum + conversão em bloco recuado (função pura)
- [x] Paleta de conectivos (dados por categoria: adição, contraste, causa/consequência, conclusão)
- [x] Testes

### F. Métricas e listas — dono: `frontend/src/analise/` (`resumo.mts`, `capitulos.mts`, `siglas.mts`, `simbolos.mts`)
- [x] Contagem de palavras do Resumo/Abstract (faixa 150–500, NBR 6028)
- [x] Palavras/páginas por capítulo
- [x] Siglas: detectar, avisar falta de definição na 1ª ocorrência, gerar Lista de Abreviaturas ordenada
- [x] Mapa de símbolos das equações (1ª ocorrência) + base da Lista de Símbolos
- [x] Testes

### G. Colar do sistema — dono: `frontend/src/cola-externa/` (`tabela.mts`, `imagem.mts`)
- [x] Parser TSV/CSV/HTML de planilha → dados do bloco Tabela (e Tabela IBGE)
- [x] Colar imagem → bloco Figura + `\label{fig:...}` sugerido (lógica; handler de paste fica p/ onda 2)
- [x] Testes

### H. Modelo de revisão — dono: `frontend/src/revisoes/modelo.mts` (+ teste)
- [x] Comentário ancorado em bloco inteiro (figura, tabela, equação, referência)
- [x] Prioridade (Obrigatório/Sugestão), autor com cor, carimbos de 1 clique
- [x] Recado + foco da rodada; selo de capítulo aprovado/"editado após aprovação"
- [x] Anexo de áudio curto (campo/metadado; gravação é onda 2)
- [x] Compatível com documentos antigos; testes

## Onda 2 — depende da onda 1 (planejar após sincronização)
- [x] I. Pré-checagem antes de enviar (usa D, F, E, selo de H)
- [x] J. Carta de resposta automática (usa H)
- [x] K. Destacar o que mudou desde a rodada anterior (usa H + comparar-versoes)
- [x] L. Importar várias devoluções, 1 cor por professor (usa H)
- [x] M. Tela enxuta do orientador + carimbos na UI (usa H)
- [x] N. Gravação de áudio no comentário (usa H)
- [x] O. Fiação de UI das ondas A–G (chip da citação, painel de auditoria, alertas, paleta, paste handlers, Lista de Siglas/Símbolos no pré-textual)
  - O2 (escrita/citações/colar):
  - [x] O2.1 Colar DOI/arXiv/URL no \cite{} (folha + modo LaTeX, assíncrono com aviso)
  - [x] O2.2 Chip da citação: [x] alternar \cite↔\citeonline; [x] sugestão "juntar citações adjacentes"
  - [x] O2.3 Painel de auditoria da bibliografia
  - [x] O2.4 Alertas de redação + citação longa + paleta de conectivos
  - [x] O2.5 Métricas (resumo, capítulos, siglas, símbolos)
  - [x] O2.6 Colar tabela/imagem
  - O1 (fluxo de revisão):
  - [x] O1.1 Persistência: selo em `dados._revisaoSelo` do bloco `capitulo`; rodadas em `_revisaoRodada_<id>` no 1º bloco; `revisoes/capitulo.mts` (`ehCapitulo` = tipo 'capitulo')
  - [x] O1.2 servico.ts: criarBloco, carimbar, prioridade, áudio, aprovarCapitulo/removerAprovacao, registrarRodada; mapeamento ignora alvo bloco (+teste)
  - [x] O1.3 UI (`ui/fluxo-revisao.ts` + `css/fluxo-revisao.css`): comentar bloco inteiro, prioridade, cor por revisor, carimbos, selo de capítulo, microfone/player — sem teste de DOM, só build/typecheck
  - [x] O1.4 Modo orientador ligado (CSS importado, seletores corrigidos: .reguas-camada, #ribbon-editor; barra; foco da rodada)
  - [x] O1.5 Enviar p/ revisão (precheck + saltar), destaque verde (CSS Highlight), carta de resposta (tabela/MD/LaTeX), importar devoluções + órfãos — verificado só por typecheck/build, falta teste manual no navegador
  - [x] F2 Colar DOI/arXiv/URL de DOI em `\cite{}` (folha): corrigido no navegador — `consultarCitacao` (URL http) capturava antes; agora fonte remota passa direto; falha de rede deixa o texto colado. Modo LaTeX: mesma ordem corrigida em `latex-cm.ts`

## Sincronização
Fim da onda 1: `npm run typecheck && npm run build` + testes; só então a onda 2.

## F1 — Correções do painel "Fluxo de revisão" (teste em navegador real)
- [x] F1.1 Botão "Fluxo de revisão" no ribbon (aba Revisão) abre/fecha o painel no desktop; botão da barra mobile mantido
- [x] F1.2 Painel abaixo do ribbon (top 110px), ao lado do navegador de páginas; abrir um painel (fluxo/auditoria/citações) fecha os outros
- [x] F1.3 Lista de comentários do bloco e do capítulo (autor, prioridade, texto, player de áudio, ir ao bloco)
- [x] F1.4 "Registrar rodada e enviar": com bloqueantes mostra confirmação no painel (Enviar mesmo assim/Cancelar) e baixa o .ndjson
- [x] F1.5 Áudio: gravar→parar mostra player antes de comentar; comentário só de áudio; rascunho sobrevive ao redesenho do painel


## G1 — Citações (teste em navegador real)
- [x] G1.1 Colar a mesma fonte (DOI/URL/BibTeX) duas vezes em `\cite{}` não repete a chave (`modo-latex-painel.ts` e `completar-folha.ts`); .bib continua com 1 entrada
- [x] G1.2 Chips de citação na folha: "Mudar para Autor (ano)"/"(Autor, ano)" alterna `\cite`↔`\citeonline` (chip e fonte); "Juntar 2 citações em uma" gera `\cite{a,b}` — verificado, sem correção necessária

## G2 — Verificação no navegador (Playwright, build em porta própria)
- [x] G2.1 Inspetor pré-textual: "Gerar Lista de Siglas/Símbolos" preenchem `siglas`/`simbolos` e a lista aparece nas páginas (ordenada); cancelar o dialog não altera. Corrigido: entradas digitadas à mão que não estão no texto eram descartadas (agora mantidas); expoente-expressão (`e^{jkd\sin\theta}`) não vira "símbolo"
- [x] G2.2 Destaque verde: `CSS.highlights['rodada-nova']` pinta só o trecho novo; desligar limpa
- [x] G2.3 Importar devoluções: 3 arquivos (2 revisores + 1 órfão), cores distintas, relatório por autor/órfãos, reimportar não duplica. Corrigido: o relatório sumia ao importar (painel redesenhava); agora persiste
- [x] G2.4 "Alertas de redação" desligado remove os alertas e a preferência persiste após recarregar (`meutemplate:alertas-redacao`)
