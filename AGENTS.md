# Notas para agentes

## Armadilhas conhecidas (causaram bugs reais em produção)

### Painéis flutuantes da folha (`#mat-painel`, `.editor-etiqueta`)

Quem flutua em cima da folha (editor de equação, etiqueta LaTeX) **ancora no
objeto e rola com a página**. O padrão é este — não invente outro:

| Peça | Onde mora | Como se posiciona |
|---|---|---|
| `#mat-painel` | dentro de `section.area` (`editor.html`) | `position: absolute` |
| `.editor-etiqueta` | montado em `.area` (`ui/editor-etiquetas.ts`) | `position: absolute` |
| `.area` | `position: relative; overflow: auto` | contêiner de âncora e de rolagem |

**Regras (as duas quebraram na produção):**

1. **Coordenadas de conteúdo de `.area`**, não da viewport:
   `left = xVis - area.getBoundingClientRect().left + area.scrollLeft`
   (idem `top`). Aí o painel gruda no alvo e a rolagem leva os dois juntos.
2. **NUNCA clampar na janela** (`Math.max(12, …)` / `Math.min(…, innerHeight)`).
   É o clamp que “prega” o painel no canto quando você rola: o alvo sobe, o
   clamp segura em `top: 12` e o card parece colado na borda.

**Posição preferida:** lateral do alvo (direita, senão esquerda) — a figura
gerada cresce para baixo a partir da equação, e um painel em `r.bottom` cobre o
gráfico. Só cai para acima/centro sem lateral.

**No scroll:** se o painel é `absolute` em `.area`, **não precisa de JS** para
seguir o alvo (a folha leva junto). `reancorar()` é para o redesenho (o nó da
equação é substituído) e para `resize`. `ui/ancora-etiqueta.ts` ainda recalcula
no scroll para reencontrar a âncora da tabela repartida — desde que sem clamp,
o resultado fica estável.

**Não** mova o `<math-field>` para dentro de `#paginas`: a folha é medida e
redesenhada pelo paginador; o campo interativo mora **fora do papel**, dentro
de `.area`.

### `$$` no meio do parágrafo quebra o texto

`$$…$$` é matemática de **exibição** (display, `\[ … \]`): o editor a trata como
bloco próprio. No meio de uma frase, ela **corta o parágrafo** (o resto da frase
some ou cai em outro bloco) — bug real no exemplo de engenharia com
`$$k = \frac{2\pi}{\lambda}$$` no meio da frase.

| Situação | Marcação |
|---|---|
| Matemática **na frase** | `$k = 2\pi/\lambda$` (em linha) |
| Equação **em bloco próprio** | bloco `equacao()` / Equação do editor |
| `$$…$$` | só se for o conteúdo **inteiro** de um trecho sem prosa ao redor — e ainda assim, prefira o bloco Equação |

**Em `frontend/src/exemplos/` e qualquer documento de demonstração gerado por
CLI/IA: nunca use `$$` dentro de `par()`, `lista()`, `nota()`, `citacao()` ou
título de seção/capítulo.** O helper `proibirDisplayNoTexto` em
`exemplos/montar.ts` lança erro se isso acontecer — não remova a trava.

### `bancada.js` ≠ `bancada.mts` — NÃO confundir nos imports

- `frontend/src/bancada.mts`: **lógica pura** (estado/normalização). Sem DOM, sem listeners, sem efeitos colaterais.
- `frontend/src/bancada.js`: **wiring do DOM** — importa o `.mts` e é quem registra os listeners de clique (recolher/abrir os dois painéis, tema, modo revista, trilho) e o arrasto que redimensiona o painel esquerdo (`#divisor-painel-esq`, preso em 25% da bancada por `redimensionarPainelEsq`).
- `frontend/svelte/src/motor/editorCompleto.ts` (boot do editor, ~linha 68) **tem que importar `bancada.js`**, não `bancada.mts`. Com `.mts` o build passa, nenhum erro aparece no console, e todos os botões da bancada morrem silenciosamente — bug confirmado em produção duas vezes.
- **Regra geral para a migração TS**: ao renomear `X.mjs`→`X.mts` (módulo puro), nunca reescreva imports que apontam para `X.js` (módulo de wiring) — são arquivos diferentes com papéis diferentes. Antes de trocar um specifier, cheque se o módulo-alvo tem efeito colateral (listeners, `document.`, `localStorage`).

### CSS da bancada: um dono por regra (a armadilha do `:not()`)

O editor tem **um shell**: `frontend/css/bancada.css` (grade `trilho | painel | folha`, área, painel, recolher, navegador). O shell antigo de três painéis saiu do `ui.css`; o que restou dele é histórico e não deve voltar.

- **`data-bancada="sim"`** no `<html>` é o interruptor, escrito por `src/ui/aparencia-inicial.ts` antes da montagem. Não use outro nome para “modo novo”.
- **Ao guardar uma regra antiga** com `:root:not([data-bancada="sim"]) …`, confira **o que a regra nova herdava dela**. Foi assim que uma limpeza derrubou a bancada: o `.app` refinado só declarava `grid-template-columns`, herdava `display:grid` do antigo — ao guardar o antigo, o `.app` virou `block`, a `.area` cresceu para 1820 px e a rolagem interna morreu. **`display`, `position` e `overflow` são os que somem primeiro.** Hoje o dono declara tudo (`display:grid` incluído).
- **`!important` só com motivo escrito**: o caso corrente é a regra estrutural de `[hidden]` em `artbook.css`, excluindo `until-found`. As antigas disputas de fólio, impressão, popover e aparência foram resolvidas com camadas/estado; não reintroduza essas exceções. O orçamento por arquivo é conferido antes do build.
- **Teste de guarda**: `testes/reconstrucao-svelte/testes-paridade.py` afirma `display:grid` no `.app` e que a `.area` rola — se a bancada perder o shell, ele acusa antes de virar bug de tela.

### Camadas CSS e estilos de interface

- Consulte `docs/arquitetura/PLANO-CAMADAS-CSS.md` antes de mexer em CSS. A ordem `base, tema, componentes, bancada, perfis, utilidades` está declarada inline no `frontend/index.html` antes de qualquer CSS. Cada regra entra na camada correspondente à sua responsabilidade. Camadas de nível raiz podem coexistir no arquivo; aninhar `@layer utilidades` dentro de `componentes` cria outra camada (`componentes.utilidades`) e não serve para impressão.
- `base` contém papel e o interruptor estrutural `[hidden]`; `tema` contém fontes/blocos temáticos; `componentes`, os estilos de interface; `bancada`, o shell único em `bancada.css`; `perfis`, os modelos de documento; `utilidades`, impressão e preferência de movimento reduzido. Guardas de interface do seletor de fontes ficam em `componentes`, mesmo no arquivo de fontes. Não reintroduza outro shell em `ui.css`; confira `display`, `position` e `overflow`. Aparência e pilhas usam tokens consumidos pelo shell/perfil, sem disputar propriedades com ele.
- Peça nova de interface deve ser componente Svelte com estilo escopado em `@layer componentes`. Reserve `frontend/css/` para regras globais de base, tema, perfis e impressão, cada grupo na camada aprovada pelo plano. Estilos globais Svelte (`:global`) só quando a regra precisar atingir um alvo global.
- `!important` e `:global(` exigem justificativa escrita junto da regra. A trava `node scripts/verificar-css.mjs` roda no `prebuild` e limita cada arquivo: hoje 1 importante estrutural e 13 globais legados na ponte Svelte de markup `{@html}`. Não aumente o orçamento para silenciar erro de precedência. Comentários são ignorados; o parser usa TypeScript já instalado pelo `npm ci` do frontend. A cascata de importantes inverte as camadas: `base` tem prioridade maior que `utilidades`.

### Editor × disco

Arquivos que um agente edita fora do IDE podem ser sobrescritos por buffers antigos abertos no editor, revertendo a mudança em silêncio. Já aconteceu com `app.ts`, `pretextuais-ita-folhas.mts` e `editorCompleto.ts`. Se um diff inexplicado aparecer num arquivo recém-editado, suspeitar de buffer antigo salvo por cima.

### Marcas institucionais — decisão de produto, registrada

**O produto reproduz o modelo que a instituição publica**: se o modelo oficial
traz a marca, a nossa versão também traz. A marca do ITA fica na capa do TG ITA
(`.marca-ita`, em `css/tg-ita.css`, no lugar medido do `4.Modelo_TG.pdf`) e os
logos oficiais ficam nos cartões do seletor de template.

- O commit `be0256c` ("Limpa o material de terceiros") tinha removido a marca da
  capa por licenciamento; a decisão de produto posterior a trouxe de volta. **Não
  reverta por conta própria** — prefira perguntar.
- Arquivos, origem de cada um e a política estão em
  `frontend/imagens/instituicoes/LEIA-ME.md`.
- O teste `testes/perfis/browser_flow.py` afirma que a marca existe **e carrega**
  (`img.complete && naturalWidth > 0`): um `<img>` quebrado passa por um teste que
  só conta o elemento.
- Logo claro num fundo claro some: o seletor tem placa própria para o logo e o
  teste de contraste (WCAG, mínimo 3:1) barra um logo ilegível.

### `$` de `app/dom.ts` — import circular devolve `undefined`, e o `!` do TS não protege

O `$` é um `const` exportado por `frontend/src/app/dom.ts`. Num módulo que **também** é importado por `app.ts` (ex.: `ui/templates-modal.mts`), usar `$` no corpo do módulo/função que roda durante a avaliação pode pegar o import ainda não inicializado: `$('#x')` devolve `undefined`, e o erro que aparece é um `Cannot read properties of null (reading 'addEventListener')` **do outro lado da página** — o boot morre no meio e o editor fica em "carregando", sem nenhum erro apontando para a causa.

- A anotação `$<T>(sel)!` do TypeScript **não** existe em runtime: ela não lança, só silencia o compilador.
- Em módulos do `ui/` que participam do boot, use `document.getElementById` (com falha explícita nomeando o elemento) em vez do helper.
- Sintoma de diagnóstico que localiza isso rápido: logar `!!document.getElementById(id)` **e** `!!document.querySelector('#id')` **e** `!!$('#id')` na mesma linha — o `getElementById` acha e o `$` não é a assinatura do problema.

## Railway

- Dois serviços no Railway: **`meutemplate`** (web/API) e **`meutemplate-sinalizador`** (WebSocket) — renomeados; o projeto se chama `meutemplate`. O repo está **linkado ao sinalizador** — para subir o web, usar `railway up -s meutemplate`.
  - **Domínios (trocados em 2026-10-06):** `meutemplate-production.up.railway.app` (web) e `meutemplate-sinalizador-production.up.railway.app` (sinalizador). Os antigos `chimera-*-production.up.railway.app` foram apagados e regerados — **rename de serviço não recria o domínio gerado**, e é **um `*.up.railway.app` por serviço**. Para trocar: `railway domain update <antigo> --domain <novo>` (renomeia, sem janela sem domínio) ou `railway domain delete <antigo> --yes` + `railway domain`. Nos dois casos a URL pública muda e, se for a do sinalizador, é obrigatório atualizar `MEUTEMPLATE_SIGNALING_WS_URL` no web e deixar o redeploy terminar.
  - **Endereço público do site: `https://www.meutemplate.com.br`** — domínio personalizado no serviço web, certificado Let's Encrypt emitido pelo Railway (2026-10-06). O DNS está no **Hostinger** e exige **os dois** registros: `CNAME www → <alvo>.up.railway.app` (roteia) **e** `TXT _railway-verify.www → railway-verify=…` (prova a posse). Só o CNAME dá **404**; o alvo e o token são por domínio e aparecem em `railway domain <domínio>` / `railway domain status <domínio>`. A verificação leva ~15 min, não mexa no DNS nesse intervalo.
  - **A raiz `meutemplate.com.br` não resolve — de propósito.** O plano é manter só o `www` por ora. Motivo: o Hostinger **não aceita CNAME em `@`**, e o Railway só suporta raiz via *CNAME flattening*/ALIAS dinâmico — ele lista o Hostinger entre os provedores **não** suportados ([docs](https://docs.railway.com/networking/domains/working-with-domains)). O ALIAS do Hostinger *não* é alternativa confiável. Para ter a raiz: apontar os nameservers para o **Cloudflare** (grátis) e recriar lá os registros do `www`. O plano Hobby permite **2 domínios personalizados** por serviço.
  - **O domínio privado tem o mesmo defeito — e é inofensivo.** `RAILWAY_PRIVATE_DOMAIN` continua `chimera-templates.railway.internal` / `chimera-sinalizador.railway.internal` apesar do rename: nomes gerados ficam congelados no nome de criação, e **não existe API nem CLI para renomear o domínio privado** (`serviceInstanceUpdate` não tem esse campo; as mutações de rede privada estão deprecadas — "managed by the platform"). **Não recrie o serviço para "consertar"**: custaria as variáveis, o build e o domínio `www` (que ganharia outro alvo CNAME e outro token TXT, obrigando a refazer o DNS). Nada aqui usa `railway.internal`, e navegador não alcança a rede privada. Se um dia houver chamada entre serviços, referencie `${{meutemplate.RAILWAY_PRIVATE_DOMAIN}}` em vez de escrever o nome à mão.
  - O link do CLI é **chaveado pelo caminho absoluto** da pasta: depois de mover o repo, rode `railway link` de novo, ou os comandos que dependem do link (`volume`, `domain`, `deployment`) reclamam de "no service linked".
- **Prefixo das variáveis: `MEUTEMPLATE_*`.** O código lê `MEUTEMPLATE_<X>` com queda para o antigo `ARTBOOK_<X>` (`ambiente()` em `backend/serve.py`), então a troca no painel pode ser feita depois do deploy sem derrubar dados nem sinalização. As antigas: `ARTBOOK_DATA_DIR`, `ARTBOOK_SIGNALING_WS_URL`, `ARTBOOK_ICE_SERVERS`, `ARTBOOK_FRONTEND_DIR`. As antigas já foram removidas do serviço web (conferido em 2026-10-06: só existem `MEUTEMPLATE_*`).
- Sinalização exige domínio público no sinalizador + `MEUTEMPLATE_SIGNALING_WS_URL` no serviço web (frontend lê via `/api/config` em runtime, sem rebuild).
- `MEUTEMPLATE_ICE_SERVERS` (JSON) configura STUN/TURN para WebRTC fora de LAN — ver `DEPLOY-RAILWAY.md`. `iceServers: []` só funciona em loopback/LAN.
- Não fazer `railway up` com árvore em estado inconsistente (migrações em andamento de outro agente): o upload é do working tree inteiro. **E o git não participa**: `railway up` envia o que está no disco, então não existe "falta commitar" — o que existe é árvore pela metade indo para produção. Confira antes (`python3 -m py_compile $(find backend -name '*.py')`, `node scripts/verificar-fronteira.mjs`, `npm run build`): um backend quebrado **derruba o site inteiro**, não só a rota.
- **⚠️ O serviço web NÃO tem Volume: todo dado do site é efêmero.** O container grava em `/data` (`MEUTEMPLATE_DATA_DIR`, no `Dockerfile`) e, sem Volume, **todo projeto e toda imagem — inclusive as figuras geradas pelo painel de nuvem — somem no próximo deploy**. **Cuidado com a leitura errada:** o projeto JÁ tem um volume (`meutemplate-enterprise-volume`), mas ele é do serviço `meutemplate-enterprise`; `railway volume list` devolvendo algo **não** quer dizer que o web está resolvido. O conserto é o **T1** em `docs/arquitetura/FILA-DE-TRABALHO.md` — e `railway volume add` age no serviço **linkado** (não aceita `--service`), então relinke antes (`railway link -p meutemplate -e production -s meutemplate`) ou o volume vai para o sinalizador.
- **⚠️ O upload do `railway up` é filtrado pelo `.gitignore`** — e o build da imagem, pelo `.dockerignore`. Os dois **discordavam**: o `.dockerignore` tinha `/imagens` (ancorado) e o `.gitignore` tinha `imagens/` **sem barra inicial**, que casa em **qualquer nível** — então `frontend/imagens/` era descartado do upload. Sintoma inconfundível: **funciona local, 404 em produção** (o dev serve do disco, e o build local só lê o `.dockerignore`), enquanto `git status` não acusa nada porque os arquivos estão **versionados à força**. Foi assim que os logos institucionais sumiram do seletor de template (cartão do ITA/UNIFESP vazio, UNIP só com a placa azul) e a marca da capa do TG ITA ficou sem imagem. **Regra: padrão de pasta de dados se ancora na raiz (`/imagens/`)**. Diagnóstico: `git ls-files -i -c --exclude-standard` (versionado que casa ignore ⇒ vai sumir do deploy) e `git status --ignored --porcelain frontend`. Teste de navegador que pega a regressão: `python3 testes/perfis/logos-seletor.py` (exige `naturalWidth > 0`, porque contar o `<img>` não prova nada).

## Recursos de nuvem (o repo privado `enterprise`)

O lado aberto pergunta por **capacidade** (`cloud.compilar`) e não sabe de plano nem preço. As capacidades de servidor (121: geração de figura, estatística, química, 3D…) moram no repo privado e são alcançadas por um **proxy same-origin**.

- **Como liga:** no serviço web, `MEUTEMPLATE_MODE=cloud` + `MEUTEMPLATE_ENTERPRISE_URL`. Sem os dois, `backend/serve.py:_autorizar_cloud` fecha `/api/cloud/v1/*` com **403** (é o modo self-host, e é o padrão). Com eles, o backend **repassa** `/api/cloud/v1/*` para a URL da empresa, encaminhando headers, cookies e corpo — o navegador nunca fala com o enterprise, então não há CORS e **o control plane não precisa ser público**. `/api/config` passa a devolver `mode` e `enterpriseUrl` (é por aí que se confere, de fora, qual modo está no ar).
- **Rede privada não atravessa projeto.** O enterprise está no **mesmo projeto** e é alcançado por `http://meutemplate-enterprise.railway.internal:8080`, sem domínio público. Se um dia for para outro projeto, a conexão passa a ser pela internet — e aí o control plane fica exposto e precisa de HTTPS e endurecimento.
- **Modo de acesso livre (fase de testes):** `MEUTEMPLATE_ACESSO_LIVRE=1` no enterprise concede todas as capacidades a **qualquer visitante, sem login** (`capacidades.usuario_atual`). Ele **não** abre `/auth/*` (usa `current_user` direto) nem `/admin/*` (`require_admin`) — cinco testes em `control/tests/test_acesso.py` travam esse limite. Desligar = remover a variável. **Sem rate limit**: enquanto estiver ligado, qualquer um queima CPU (RDKit, 3D) e dispara chamadas a PubChem/RCSB.
- **Armadilha de imagem:** o wheel do RDKit linka contra libs que o `python:3.12-slim` não traz, e o import acontece **no boot** (`services/estruturas.py`) — o processo inteiro morre, não só a rota de química. Faltavam `libX11-6 libXext6 libxrender1 libexpat1 libtcl8.6 libtk8.6` (lista obtida com `ldd` sobre todos os `.so` da árvore Python, não a olho). **Antes de gastar um deploy, teste local:** `podman build -t x . && podman run -d -p 18080:8080 -e MEUTEMPLATE_ACESSO_LIVRE=1 -e MEUTEMPLATE_DATA_DIR=/tmp/d x` e bata em `/api/cloud/v1/health` e `/api/cloud/v1/med/ecg`. O Docker desta máquina **não tem daemon**; o `podman` funciona.
- **O banco do enterprise é SQLite** em `MEUTEMPLATE_DATA_DIR` → Volume montado em `/data` (sem ele as contas somem a cada deploy). Postgres é o caminho quando a cobrança for real.
- **`POST /api/imagens` só aceita PNG/JPEG** (`\x89PNG` / `\xff\xd8\xff`) e responde **415** para SVG. Como várias capacidades devolvem `image/svg+xml`, o painel **rasteriza no navegador** antes de salvar; o documento guarda `imagens/<sha256[:24]>.png`.

## Fronteira aberto × nuvem (open core)

- **Antes de começar a trabalhar:** a ordem do que fazer está em
  `docs/arquitetura/FILA-DE-TRABALHO.md` (o quê, onde, como provar, e onde tem
  armadilha). O `PLANO-OPEN-CORE.md` é a arquitetura e o *porquê*.

- Este repositório é o **lado aberto**. Contas, cobrança, cotas e execução de servidor moram no repo privado `meutemplate-enterprise` — o desenho está em `docs/arquitetura/PLANO-OPEN-CORE.md`.
- **Nunca** coloque aqui: tabela/rota/tela de usuário, sessão ou pagamento; nome de plano, preço ou gateway; ou decisão de permissão no cliente (`if (plano === 'pro')`). O código pergunta **capacidade** (`cloud.compilar`), e os nomes canônicos estão em `contracts/capabilities.json`.
- Verificação: `node scripts/verificar-fronteira.mjs`.
- `docs/privado/` **não faz parte do repositório público** (preços e desenho de contas). Não referencie nada de lá no código.

## Voz / colaboração

- Eco em teste com dois aparelhos **na mesma sala** é físico (o microfone remoto ouve a voz real pelo ar) — não é bug; resolver com fone ou distância.
- `testes/voz/testar.py` (Playwright + `/usr/bin/chromium-browser`) testa o laboratório de voz; testes E2E da `SalaDeVoz` rodam com sinalizador local em `127.0.0.1:8766` (`node backend/realtime/cola/sinalizador.mjs`).

## Verificação

- Build do frontend: `cd frontend && npm run build` (Vite resolve `.ts`/`.mts`).
- Testes Node: `node frontend/src/**/*.test.mjs` — baseline conhecido: 4 falhas em `paginar*` + 3 em `traducao-resumo` (preexistentes no `.mjs` original).
- `testes/` é local (está no `.gitignore`): os três comandos abaixo só funcionam
  na máquina que já tem a pasta.
- Sincronização offline (CP5 do `docs/arquitetura/PLANO-CRDT-HISTORICO-VERSOES.md`): `node testes/cola/sincronizacao-offline.test.mjs` — prova o merge CRDT no Node (Y.Doc real, transporte simulado; WebRTC não roda no Node).
- Versões nomeadas (CP1+CP2) e pacotes `.artbook` (CP5.6): `node testes/cola/historico.test.mjs` e `node testes/cola/pacote.test.mjs` — serviço puro com armazenamento injetado (armazém em memória; o adaptador IndexedDB de `historico.mts` NÃO é coberto aqui, precisa de teste de navegador).
- Apresentação animada da solução (não é teste): abrir `testes/apresentacao-sincronizacao/index.html` no navegador — 11 cenas autocontidas, sem build e sem CDN.

## Material do aluno/professor e exercícios — `src/material.mts`

- **O que é:** a marcação do AUTOR por bloco (`d._papel`: `enunciado` | `dica` |
  `resolucao` | `orientacao`) e o grupo de exercício (`d._grupo`: um nome, ex.:
  `exercicio-banquete`). Um exercício **não é um tipo de bloco**: é uma sequência
  de blocos comuns com o mesmo `_grupo`, então mover, editar e paginar continuam
  valendo. A configuração do documento mora em `m.material` (versão corrente,
  categorias ocultas na versão do aluno, atributos de cada grupo).
- **Quem decide o que aparece:** só `material.mts` (`blocoVisivel`). O paginador
  (`paginar.ts`) e a exportação (`exportar.ts`) filtram pelo MESMO módulo — não
  invente uma segunda regra em nenhum dos dois. No `.tex`, o que fica fora da
  versão sai dentro de `comment` (nada é apagado).
- **Armadilha do schema:** `d` tem `additionalProperties: false`; por isso
  `_papel`, `_grupo` e `_oculto` são injetados em `ia/schema.mts` para todo bloco
  não pré-textual. Antes disso, um projeto com `_oculto` era **recusado** pelo
  `artbook.py`. Campo novo de material exige a mesma injeção — e o CLI valida
  pelo schema gerado, então não precisa de código novo lá.
- **Vazio é ausência:** `_papel`/`_grupo` vazios são REMOVIDOS de `d` em
  `aplicarDados` (`state.ts`); `_papel: ''` não passa no schema (enum).
- **Teste de navegador:** `python3 frontend/tests/material-versao.browser.py`
  (Vite dev + Chromium) cobre versões, F5, lista, `.tex`, duplicar/mover o grupo
  e os modelos da paleta. Testes puros: `src/material.test.mjs` e
  `src/material.numeracao.test.mjs`.

### CLI: grupos, unidades e limite de código (o que já existe)

- `artbook.py` (gerado por `ia/cli-python.mts`) tem `agrupar`, `desagrupar`,
  `mover-grupo`, `duplicar` (`--id` ou `--grupo`), `mover-secao` e
  `mover-capitulo`. Todos aceitam `--simular` (a prévia lista `blocos`,
  `notasVinculadas` e, ao duplicar, `vinculosExternos`), `--esperado` e
  `--limite-codigo`.
- **Limite de código = 37 colunas** (`LIMITE_CODIGO`): `conferir` avisa
  (`codigo_longo`, com bloco/campo/linha/comprimento) e as gravações recusam.
  A medida que sustenta o número está em `frontend/tests/codigo-37.browser.py`
  (a coluna de leitura mede ~45 colunas na fonte monoespaçada).
- **Alertas opcionais** (não reprovam `ok`): `--alerta-titulos-vazios`,
  `--alerta-paragrafos-repetidos`, `--alerta-exercicio-sem-resolucao`.
- **Armadilha do arquivo:** `cli-python.mts` é um template `String.raw` de JS.
  Um acento grave (backtick) em QUALQUER linha do Python — inclusive em
  comentário — fecha o template e o arquivo deixa de importar. Em `instrucoes.mts`
  o texto é template literal: lá o acento grave precisa de `\``.
- Testes: `src/ia/cli-python*.test.mjs` (7 arquivos) e
  `node --test src/ia/*.test.mjs`.

### Atividades impressas — decisão de produto (2026-10-27)

**Os alunos respondem NO PAPEL; todo o material é impresso.** Por isso:

- o exercício reserva **linhas pautadas** com o bloco `espaco-resposta`
  (`T: "R"`, campos `rotulo` e `linhas` de 1 a 30, 9 mm por linha) — o
  paginador mede a altura e **não corta** o bloco no meio;
- **não existe campo de resposta no site**: o bloco não tem `contenteditable`
  no miolo, e a versão do aluno mantém o espaço (papel `enunciado`);
- o único texto dentro do espaço é o **gabarito do professor** (campo `resposta`):
  segue a regra das resoluções (`gabaritoImpresso` em `material.mts`) e some na versão
  do aluno sem mudar a altura; não é campo para o aluno responder;
- os modelos de exercício (proposto / resolvido, na aba Inserir do ribbon) nascem com o bloco
  `exercicio-titulo`, de número automático (`01 /`, em `numerarBlocos`, sobre o material
  visível), o enunciado e a caixa com o gabarito dentro; o "resolvido" não tem caixa,
  porque a resolução fica à vista. Um modelo novo nunca entra no meio de outro
  (`indiceForaDoGrupo`). A "Atividade em dupla" saiu do menu e da escolha de natureza,
  mas o tipo `dupla` continua válido: projeto antigo abre e mantém o que tinha;
- no `.tex` o espaço sai com `\rule{\linewidth}{0.4pt}` repetido (LaTeX puro,
  sem macro nova na classe).

### Duas colunas iguais: fluxo, e não alternância

Na folha de exercícios do Artbook (Somente exercícios + Duas colunas) e no modelo
Página limpa · 2 colunas, o texto corre como um só: a coluna da esquerda enche, continua
na direita e só então muda de folha (`fluxoEntreColunas` em `paginar.ts`). O exercício
tenta ficar inteiro: se não cabe no que sobrou, mas cabe na coluna seguinte, vai para ela.

- **Coluna escolhida à mão desliga o fluxo no documento inteiro**: quem escolheu está
  montando a página. Sem isso, o inspetor perderia o sentido.
- **Esquerda e direita são fixas nessas folhas.** O espelhamento par/ímpar é do livro e
  existe em dois lugares: `artbook.css` e `abertura-paginas.css` (camada `bancada`, que
  vence a de `artbook.css`). Testar só a primeira folha esconde a inversão.
- O `.tex` ainda não segue este fluxo.

### CLI: arquivo de texto (exportar-texto / importar-texto)

- `exportar-texto --capitulo N | --secao ID | --grupo NOME | --id ID --saida arq.txt`
  grava um arquivo editável com **um marcador por campo**:
  `<!-- artbook:bloco id="…" tipo="…" -->` envolve o bloco e
  `<!-- artbook:campo id="…" campo="…" -->` envolve cada texto. O cabeçalho
  `<!-- artbook:texto versao="1" projeto="<sha256>" -->` guarda o SHA do projeto.
- `importar-texto --arquivo arq.txt [--simular]` aplica **só o que mudou**, via
  plano `alterar` (mesma validação, backup e gravação atômica). Bloco ausente do
  arquivo **não** é exclusão; campo identificador (`i`, `etiqueta`, `_grupo`…) é
  recusado; SHA diferente = `projeto_alterado`, nada é gravado. Depois de
  importar, o SHA do arquivo é atualizado para o projeto novo.
- O corpo do campo é literal — LaTeX, código, citações e marcações inline não
  são reinterpretados. Um marcador dentro do corpo é erro
  (`marcador_sem_fechamento`), não conteúdo.

### Pacote gravado na pasta do projeto

"IA → Atualizar arquivos do agente" grava **sete** arquivos: `AGENTS.md`,
`CLAUDE.md`, `GUIA-RECURSOS.md`, `artbook.py`, `artbook.schema.json` e as duas
cópias da skill (`.claude/skills/...` e `.agents/skills/...`). O texto do guia
tem **fonte única** em `frontend/src/ia/guia-recursos.mts`; o
`docs/guias/GUIA-RECURSOS-EXERCICIOS-DIAGRAMAS.md` é o espelho e um teste compara
os dois. O servidor só aceita esses caminhos (`ARQUIVOS_AGENTE_PERMITIDOS` em
`backend/serve.py`) — arquivo novo no pacote exige entrada lá.

### CLI: diagramas (JSON → TikZ) e o PNG no site

- `artbook.py diagrama --dados d.json --largura-mm 80 [--saida x.tikz] [--inserir-depois ID | --atualizar ID]`
  gera **TikZ puro** (sem `\usetikzlibrary`, sem rede, sem IA) para
  `cronograma` (faixas, trabalho/espera, barreira, dependência, marco) e
  `linha-do-tempo` (`escala`: `sequencia` avisa que não há escala temporal).
  Coordenadas em `x=1mm,y=1mm`; a fonte tem piso de 6 pt e a figura usa
  preenchimento cinza × tracejado (legível em P&B).
- A CLI grava uma **Figura** (`T: "f"`) com `tikz` preenchido e `imagem` vazio.
  O JSON de origem vai numa linha `% artbook-diagrama: {...}` no começo do TikZ
  — dá para regerar/atualizar sem arquivo extra.
- **Quem produz o PNG:** `tikz/automatico.ts` agora cobre **Figura e célula de
  Prancha** (`tikz/pendentes.mts`, regra pura e testada). Ao abrir o projeto, o
  TikZ é compilado e `imagem` é preenchida. A rasterização usa o TikZJax do
  site e busca as fontes em `tikzjax.com` — sem rede, o desenho não vira PNG
  (a geração do TikZ, essa, é 100% offline).
- `--atualizar ID` preserva o ID do bloco; `--saida`/`--simular` mostram antes.
- Tipos de diagrama aceitos hoje: `cronograma`, `linha-do-tempo`, `passos`,
  `composicao`, `vetores`, `matriz`, `distribuicao-trabalho`, `fluxograma`. O layout é explícito no
  gerador (sem biblioteca de layout): matriz = grade + colchetes desenhados,
  fluxograma = BFS por níveis a partir dos nós sem entrada (ciclo solto vira
  aviso `no_fora_do_fluxo`), distribuição = grade com marcas.
- A composição genérica da CLI recebe `resources: [{id, imagem}]`,
  `instancias: [{id, recurso, rotulo, estado, x?, y?}]` e
  `setas: [{de, para, rotulo?, estilo?}]`. Imagens devem estar dentro de
  `imagens/`; SVG requer ImageMagick com RSVG e referências externas são
  recusadas. `--png` usa TeX Live e grava assets PNG locais; `d.diagrama`
  mantém JSON fonte e caminhos dos recursos originais/renderizados para
  transferência por modelos. A grade rejeita cartões sobrepostos/cortados e
  composições com mais de 240 mm; cruzamentos de conectores ainda não são
  detectados.
