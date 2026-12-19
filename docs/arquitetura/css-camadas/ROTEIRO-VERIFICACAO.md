# Roteiro de verificação — camadas CSS

Levantamento estático dos comandos disponíveis para a Fase 0 e as verificações finais do [plano de camadas CSS](../PLANO-CAMADAS-CSS.md). **Nenhum build, teste, navegador ou servidor foi executado neste levantamento; o baseline continua pendente.** Os testes locais em `testes/` são ignorados pelo Git e podem não existir em outros clones.

## Catálogo que precisa entrar na matriz

A fonte do catálogo ativo é `frontend/src/perfis/documento.mts`. Há 15 perfis de documento:

| Grupo | IDs ativos |
|---|---|
| Autoral | `artbook`, `pagina-limpa`, `pagina-duas-colunas` |
| ITA | `tg-ita`, `tese-ita` |
| UNIP | `tcc-unip` |
| UNIFESP | `tese-unifesp` |
| USP | `usp-ifsc`, `usp-ifsc-en` |
| FAPESP | `fapesp-regular`, `fapesp-bolsas` |
| Pôsteres | `poster-classico`, `poster-modular`, `poster-editorial`, `poster-dados` |

Isso inclui os sete perfis citados inicialmente no plano, mais os dois modelos de página limpa, os dois FAPESP, USP em inglês e os quatro pôsteres. `pagina-duas-colunas` e pôsteres merecem tratamento visual próprio; não presumir que compartilham as mesmas dimensões de impressão dos documentos A4.

## Capturas de referência

Não foi encontrado script que percorra o catálogo e gere a matriz completa de capturas (perfil × página única/duas páginas × desktop/mobile). `frontend/tests/temas-institucionais.browser.py` grava duas imagens em nomes fixos `/tmp/temas-institucionais-desktop.png` e `/tmp/temas-institucionais-mobile.png`, mas testa temas/trocas, não cria baseline por perfil nem compara imagens. `frontend/tests/pagina-limpa.browser.py` testa medidas e comportamento dos dois perfis de página limpa e inicializa seu próprio Vite em porta aleatória; não salva capturas de aceite.

Para estabelecer baseline, será necessário um roteiro manual ou novo harness: abrir uma cópia de projeto representativa, selecionar cada ID ativo, produzir os dois estados de paginação e viewport mobile de 390 px, e salvar screenshots em diretório por revisão e perfil. Os pôsteres devem ser registrados como exceção ao estado “duas páginas” se esse estado não fizer sentido para a família `poster`; definir screenshot equivalente do canvas/página inteira. Anotar navegador/versão, viewport, escala, tema, conteúdo de fixture, estado do painel e revisão Git junto às imagens.

Não usar nomes temporários compartilhados: sugerido `testes/artefatos/css-camadas/<revisao>/<perfil>/{desktop-1p.png,desktop-2p.png,mobile-390.png}`. Para capturas paralelas, cada responsável usa sua própria pasta e seu próprio perfil de navegador; não compartilhar o mesmo contexto de usuário/localStorage.

## Impressão e PDF

Não foi localizado teste dedicado que gere e compare PDF de impressão para cada perfil. `testes/perfis/latex-por-perfil.py` testa habilitação/download do pacote LaTeX para sete IDs (`artbook`, `tg-ita`, `tese-ita`, `tcc-unip`, `tese-unifesp`, `usp-ifsc`, `usp-ifsc-en`); não imprime a página HTML em PDF e sua lista não cobre o catálogo atual. `testes/check-exportacao-perfil.py` é verificação de exportação, não comparação visual de PDF do navegador.

Logo, os PDFs de referência da Fase 0 exigem procedimento manual ou harness novo com `page.pdf()`/impressão do navegador, sem inferir que exportar LaTeX cobre `@media print`. Usar fixture consistente, documentar escala/margens/papel e guardar em `testes/artefatos/css-camadas/<revisao>/<perfil>/print.pdf` (ou imagens rasterizadas por página para diff). Gerar um PDF por perfil aplicável; para pôster registrar orientação e tamanho de folha explicitamente.

## Mobile e perfis

`frontend/tests/temas-institucionais.browser.py` contém um exemplo de viewport mobile 390×844 e screenshot, mas só depois de testar temas institucionais. Não é cobertura mobile do catálogo. `frontend/tests/pagina-limpa.browser.py` testa composição A4 de `pagina-limpa` e `pagina-duas-colunas` em viewport desktop. `testes/reconstrucao-svelte/testes-isolados.py` troca Artbook ↔ TG ITA em oito cenários, porém não é captura visual e cria screenshots de falha em `testes/reconstrucao-svelte/falha-*.png` (caminhos fixos).

`testes/perfis/browser_flow.py` declara-se **obsoleto e não executável na arquitetura atual**: tenta abrir `/index.html` na raiz, usa seletores/runtime vanilla e depende de um fluxo pré-Svelte. Não contar como smoke test atual. Há testes direcionados úteis, mas nenhum cobre cada um dos 15 perfis visualmente. O teste de catálogo e exportação LaTeX tampouco substitui esse aceite.

## Paridade

O teste indicado pelo plano existe em `testes/reconstrucao-svelte/testes-paridade.py`. Requer Vite já disponível em `SVELTE_URL` (padrão `http://127.0.0.1:5200`) e Chromium em `/usr/bin/google-chrome`; usa Playwright Python. Não inicia servidor. Verifica IDs herdados, `display:grid` da bancada, abas, inserção/edição/foco, teclado, rolagem e navegação/pretextuais de TG ITA. Ele não mede paridade visual pixel a pixel nem cobre os 15 perfis.

Exemplo, após iniciar Vite em porta exclusiva e garantir dependências:

```sh
cd frontend
npm run dev -- --host 127.0.0.1 --port 5200 --strictPort
```

Em outro terminal, na raiz:

```sh
SVELTE_URL=http://127.0.0.1:5200 python3 testes/reconstrucao-svelte/testes-paridade.py
```

Se a máquina não tiver `/usr/bin/google-chrome`, o script precisa ser adaptado ou a dependência instalada; ao contrário de alguns outros scripts, não lê variável de ambiente para escolher Chromium. Não iniciar outra sessão na porta 5200. Use porta exclusiva e passe-a em `SVELTE_URL` para evitar disputa.

## Build, typecheck e testes existentes

Comandos declarados em `frontend/package.json` (rodar do diretório `frontend`):

```sh
npm run build       # vite build; escreve frontend/dist
npm run typecheck   # tsc --noEmit -p tsconfig.json; sem artefato de saída
npm test            # testes/reconstrucao-svelte/testes-isolados.py
npm run lint        # eslint . (opcional ao aceite CSS)
```

A suíte `npm test` chama `npx vite build`, serve `frontend/dist` e executa Playwright/Chromium; requer dependências npm instaladas e Chrome (padrão `/usr/bin/google-chrome`, ajustável por `CHROME`). Escreve screenshots de falha em nomes fixos dentro de `testes/reconstrucao-svelte/`. Não a rodar em paralelo com outros builds/testes que consumam ou substituam `frontend/dist`.

O plano registra “295 testes”, mas não aponta comando nem runner que produza exatamente essa contagem. `frontend/package.json` não declara script para a suíte Node; existem 134 arquivos `*.test.mjs` sob `frontend/src` (isso não equivale à contagem de casos). Para tentar executar os testes unitários sem escrever artefatos, use o runner nativo do Node, conferindo a versão disponível e a descoberta de testes no ambiente:

```sh
node --test frontend/src
```

A instrução antiga em `AGENTS.md`, `node frontend/src/**/*.test.mjs`, depende da expansão `**` do shell e pode não incluir arquivos na raiz de `src`; prefira o discovery do Node ou explicite a lista com `find`. O baseline conhecido em `AGENTS.md` aponta sete falhas preexistentes em testes de paginação/tradução; registrar as falhas observadas separadas das regressões CSS. Não assumir que o número “295” foi verificado neste levantamento.

O script `frontend/package.json` `test:prancha` roda só `frontend/tests/prancha-grafico.browser.py`; `test:collab` também faz build e browser. Não são suítes de paridade visual geral.

## Isolamento e ordem recomendada

- Registrar `git rev-parse HEAD`, `git status --short` e revisão/estado da árvore na coleta; não misturar capturas feitas em revisões CSS diferentes.
- Coordenar uma única execução de `npm run build`/`npm test` por vez: ambas escrevem/leem `frontend/dist`. `npm run typecheck` pode rodar em paralelo por não emitir saída, desde que ninguém edite arquivos cobertos durante a coleta.
- Cada teste de browser deve ter porta própria, contexto/browser isolado e diretório de saída próprio. `frontend/tests/temas-institucionais.browser.py` e o teste isolado usam caminhos de captura fixos; serializar esses scripts ou copiar/alterar o destino antes de paralelizar.
- Preferir revisão/worktree por responsável para capturas paralelas, sem mudanças de CSS entre a coleta da referência e a candidata. Ao comparar, usar as mesmas fixtures, navegador, viewport, zoom e estado da UI.
- As capturas/PDFs em `testes/` são locais e ignoradas pelo Git conforme as notas do repo; anexar evidência a diretório rastreável/documentado quando for necessária no commit.

## Gaps a fechar antes de declarar baseline/aceite

1. Criar ou documentar fixture de conteúdo estável e procedimento que percorra os 15 IDs ativos.
2. Definir captura para página única, duas páginas, mobile 390 px e pôsteres, com diretório por revisão/perfil.
3. Definir geração/comparação de PDFs reais do browser para cada perfil aplicável, separada da exportação LaTeX.
4. Especificar a origem e o comando da contagem de “295 testes”; levantar primeiro o baseline real e registrar falhas preexistentes.
5. Anotar versões/dependências de Node, npm, Playwright Python e Chromium para resultados reproduzíveis.
