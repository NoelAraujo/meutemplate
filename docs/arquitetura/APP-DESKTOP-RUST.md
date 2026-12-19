# App desktop com núcleo em Rust — desenho técnico

**Data:** 2026-12-19.  
**Status:** proposta para decisão; **nada implementado** e nenhum arquivo de produção alterado.  
**Escopo:** shell desktop, papel do Rust (nativo e WebAssembly), compilação LaTeX, colaboração e como derivar a versão web do mesmo código.  
**Base:** árvore de trabalho de 2026-12-19, incluindo mudanças não commitadas em BusyTeX (`frontend/public/busytex/compilar.js`, `capture.lua`, `captura.tex`, `medidas.tex`), `persistencia.mts` e `paginar.ts`. Tamanhos e números de integração mudam com os trabalhos em andamento; as conclusões de arquitetura não dependem de detalhes transitórios.

**Documentos irmãos:** [PLANO-CRDT-HISTORICO-VERSOES.md](PLANO-CRDT-HISTORICO-VERSOES.md), [PARSER-LATEX-MULTITHREAD.md](PARSER-LATEX-MULTITHREAD.md), [PESQUISA-LATEX-NO-NAVEGADOR.md](PESQUISA-LATEX-NO-NAVEGADOR.md), [PESQUISA-LATEX-PARA-HTML-CSS.md](PESQUISA-LATEX-PARA-HTML-CSS.md), [PLANO-OPEN-CORE.md](PLANO-OPEN-CORE.md) e [DEPLOY-RAILWAY.md](../../DEPLOY-RAILWAY.md).

---

## 0. Resumo executivo

| Pergunta | Recomendação |
|---|---|
| Shell desktop | **Tauri 2**, com uma condição de saída explícita na Fase 0: se o WebRTC/voz em Linux ou a paridade de impressão/desempenho nos webviews do sistema reprovar, usar Electron, reaproveitando o mesmo adaptador e o mesmo núcleo Rust (nativo ou WASM). |
| Backend Python | **Não vai para o pacote desktop.** Reimplementar em Rust apenas o armazenamento/exportação local; a web continua com `backend/serve.py` no Railway. |
| Frontend | **O mesmo** `frontend/dist`, carregado pelo webview. As diferenças de plataforma ficam atrás de um adaptador (`@app/plataforma`), sem fork do editor. |
| Papel do Rust | Acesso a arquivos, revisão/backup, imagens, ZIP de exportação, diálogos, atualização e TeX nativo. **Nada de UI, paginação ou CRDT agora.** |
| Rust compartilhado via WASM | **Adiar.** Parser, paginação e CRDT não têm hoje gargalo que justifique duas compilações; o primeiro candidato eventual é o parser, com paridade contra o TypeScript. |
| Compilação LaTeX | **BusyTeX WASM continua** no webview para a importação que preserva a paginação exata; **Tectonic** (Fase 2) entra para PDF, como recurso separado; **não** embutir TeX Live. |
| Falha de compilação | Erro de LaTeX, worker/sidecar morto, timeout ou crash **não** derrubam a UI nem perdem trabalho: isolamento, fila, limites, diretório de job, logs/diagnóstico e retry (item 6.7). |
| Colaboração | Mesmo Yjs + y-webrtc + sinalizador; endereço do sinalizador configurável no desktop; offline por IndexedDB e pacotes `.artbook`; garantir que o conteúdo da sala chegue ao arquivo. |
| Fases | F0 prova de viabilidade → F1 MVP local → F2 TeX nativo, colaboração e atualização assinada → F3 núcleo WASM condicional. |

**A regra que orienta o desenho:** o produto é um só — mesmo frontend, mesmos formatos (NDJSON v4, `.artbook`, layout de pasta), mesmas regras de sala. O shell e o sistema operacional são detalhes de execução. Uma peça só vai para Rust (e ganha uma segunda compilação, nativa **e** WASM) quando o ganho de desempenho, segurança ou acesso ao sistema justificar o custo de manter duas versões da mesma regra.

**O que este documento não decide:** contas, cobrança, preços, permissões de plano ou sincronização em nuvem. Isso mora no repositório privado `meutemplate-enterprise` (ver [PLANO-OPEN-CORE.md](PLANO-OPEN-CORE.md)). O desktop aberto é self-host/local e só fala com a nuvem por capacidade explícita (`cloud.*`), se e quando isso for desenhado.

---

## 1. O que o repositório já tem (e que condiciona o desenho)

### 1.1 Frontend: um editor web híbrido, grande e dependente de DOM/CSS

O editor é Svelte 5 + TypeScript + Vite em `frontend/`. O shell ainda é híbrido: componentes Svelte são montados dentro do DOM existente pelo boot em [`frontend/svelte/src/motor/editorCompleto.ts`](../../frontend/svelte/src/motor/editorCompleto.ts), e o CSS tem camadas com regras próprias (`bancada.css`, perfis, impressão). O build de produção é `frontend/dist`; em produção o Python serve esse diretório e a API, e o Vite usa proxy de `/api` apenas em desenvolvimento ([`frontend/vite.config.js`](../../frontend/vite.config.js)).

**Consequência:** o desktop deve carregar o `dist` já construído — não iniciar o Vite, o `vite preview` nem um servidor HTTP local. Como o editor depende de layout medido no DOM, fontes e CSS de impressão, a paridade entre WebView2, WKWebView e WebKitGTK é uma atividade de teste, não uma suposição.

### 1.2 Persistência: a costura já existe e chama-se `Armazem`

[`frontend/src/ui/armazem.mts`](../../frontend/src/ui/armazem.mts) define o contrato "onde os projetos moram". Há dois armazéns: o do servidor (`serve.py`, via HTTP) e o da pasta do computador (File System Access API, só Chrome/Edge, com o handle lembrado em IndexedDB por [`pasta-local.mts`](../../frontend/src/ui/pasta-local.mts)). O layout é o mesmo nos dois:

```text
<pasta>/<id>/projeto.ndjson          o projeto (NDJSON v4)
<pasta>/<id>/projeto.ndjson.backup   a versão anterior, a cada gravação
<pasta>/<id>/imagens/<hash>.<ext>    imagens referenciadas como imagens/<nome>
```

A revisão é o SHA-256 dos bytes, primeiros 16 hex (`revisaoDe`), a mesma do `serve.py`. A persistência ([`persistencia.mts`](../../frontend/src/ui/persistencia.mts)) salva com debounce, confere a revisão antes de sobrescrever (conflito = 409), consulta um "carimbo" barato para notar mudança externa e bloqueia o salvamento em modo colaborativo. O navegador tem ainda uma pasta privada em OPFS (`navigator.storage.getDirectory`), usada como área de espera; o handle da pasta escolhida é lembrado em IndexedDB.

**Consequência:** o desktop entra aqui, como um armazém nativo com o mesmo layout, a mesma revisão e as mesmas semânticas de erro (`ErroArmazem` / 400/403/404/409/500). O formato do arquivo e a forma de numerar a revisão não podem mudar por causa do desktop.

### 1.3 Backend Python: um servidor de desenvolvimento/self-host com uma API pequena

[`backend/serve.py`](../../backend/serve.py) tem cerca de 1.200 linhas e 42 funções. O que interessa ao desktop são poucas rotas:

- `GET/POST /api/projetos`, `GET/PUT/DELETE /api/projetos/{id}`, `/renomear`, `/carimbo` (listar, ler, criar, gravar, excluir, renomear, detectar mudança externa);
- `/api/imagens`, `/api/imagens/orfas`, `/api/imagens/limpar-orfas` (upload PNG/JPEG com hash, leitura, limpeza);
- `POST /api/exportar` (monta o ZIP com `.tex`, `.bib`, a classe/adaptadores/fontes do perfil e as imagens usadas, lendo [`frontend/exportacao-latex.json`](../../frontend/exportacao-latex.json));
- `/api/projetos/{id}/agente` (grava os arquivos do agente com uma allowlist fixa: `AGENTS.md`, `artbook.py`, schema, skills etc.);
- `/api/status` e `/api/config` (pastas, URL do sinalizador, servidores ICE);
- `/api/cloud/v1/*`, que é **encaminhamento** para o serviço fechado configurado por `MEUTEMPLATE_MODE=cloud` + `MEUTEMPLATE_ENTERPRISE_URL`, e o pacote opcional CUDA.

**Consequência:** o que o desktop precisa do Python é pequeno e local; o que existe de valioso no Python para a **web** (servir arquivos, a API local e o proxy da nuvem) não deve ser reescrito para o desktop. Contas e nuvem ficam fora do pacote aberto.

### 1.4 LaTeX hoje: BusyTeX só na importação; imprimir é CSS/DOM, não TeX

Isto é a armadilha principal de quem imagina "compilar LaTeX nativo": no app atual, as duas coisas são diferentes.

1. **Importação de ZIP LaTeX com paginação exata.** [`persistencia.mts`](../../frontend/src/ui/persistencia.mts) chama `compilarNavegador` ([`compilar-navegador.mts`](../../frontend/src/latex/compilar-navegador.mts)), que abre um Worker e roda o BusyTeX WASM. O [`compilar.js`](../../frontend/public/busytex/compilar.js) injeta `captura.tex`, `capture.lua`, `medidas.tex` e `ornamentos.lua` no documento e compila com **LuaHBTeX**. O `capture.lua` percorre as caixas do LuaTeX e produz um `arvore.json` com páginas, glifos, figuras e medidas; o editor converte isso em blocos. É isso que preserva a paginação original. Sem compilar, existe o caminho "importar simplificado".
2. **O editor não usa TeX para paginar a tela.** [`paginar.ts`](../../frontend/src/paginar.ts) e [`paginar/medidas.ts`](../../frontend/src/paginar/medidas.ts) medem o DOM de verdade (`getComputedStyle`, `getBoundingClientRect`) com o CSS e as fontes do app.
3. **Imprimir** é `window.print()` ([`frontend/src/app/barra.ts`](../../frontend/src/app/barra.ts), linha 140), usando o CSS de impressão. Exportar LaTeX gera `.tex`/`.bib`/ZIP; o app não compila esse `.tex` para PDF.

O contrato de exportação ([`frontend/exportacao-latex.json`](../../frontend/exportacao-latex.json)) declara o motor de cada perfil: **6 perfis usam `xelatex` e 6 usam `pdflatex`** (artbook, fapesp, página limpa, pagina-duas-colunas, nuwell-report, etc. em XeLaTeX; tg-ita, tese-ita, tcc-unip, tese-unifesp, usp-ifsc, usp-ifsc-en em pdfLaTeX). Guardar isso é importante para escolher o engine nativo.

Existe um precedente nativo não ligado à interface: [`backend/compilar_local.py`](../../backend/compilar_local.py) mede um projeto com TeX Live local, `bwrap` e Lua (`medidas.tex`), sem gerar PDF. Ele mostra o caminho para medir com LuaHBTeX nativo se o usuário tiver TeX Live, mas hoje não é chamado pelo app.

**Consequência:** a importação exata continua dependendo de LuaTeX + `capture.lua` (BusyTeX ou um LuaHBTeX nativo). Tectonic é XeTeX: não substitui essa medição. Para PDF exportado, Tectonic pode ser um recurso adicional, com matriz de perfis e limites explícitos.

### 1.5 Colaboração e CRDT: Yjs, P2P, sinalizador sem estado

- Yjs está vendorizado em `frontend/vendor/cola/cola.mjs`; a sala ([`frontend/src/cola/sala.ts`](../../frontend/src/cola/sala.ts)) junta `Y.Doc` + `y-webrtc` (dados entre pares por WebRTC) + `y-indexeddb` (cópia local) e awareness (cursor/nome).
- O sinalizador ([`backend/realtime/cola/sinalizador.mjs`](../../backend/realtime/cola/sinalizador.mjs)) só apresenta pares; **não guarda documento**. Ele é um serviço Node separado, na porta 8766 em desenvolvimento e com domínio próprio no Railway. O app busca a URL em `/api/config` (ou `VITE_SINALIZADOR_WS_URL`); os servidores ICE vêm da mesma configuração e são explicitamente vazios em LAN/loopback.
- A sala tem id aleatório; o id de projeto da sala é `artbook-<sala>`. Criar uma sala semeia o `Y.Doc` com o documento aberto; enquanto se está na sala o autosave no arquivo é bloqueado; ao **sair** da sala o documento é trazido de volta ao estado local e salvo ([`colaboracao.ts`](../../frontend/src/app/colaboracao.ts), `sairDaSala`). Histórico e versões nomeadas ficam em IndexedDB (plano de CRDT, CP1+); pacotes `.artbook` transportam o update Yjs para juntar cópias offline.
- O [PLANO-CRDT-HISTORICO-VERSOES.md](PLANO-CRDT-HISTORICO-VERSOES.md) decide **manter Yjs** e não implementar CRDT próprio. Unir dois NDJSON não é mesclagem segura.

**Consequência:** o desktop herda esse desenho inteiro. O que falta é fornecer a configuração (sinalizador/ICE) sem `/api/config`, garantir WebRTC no webview e fechar uma lacuna de durabilidade: se o app fechar **dentro** da sala, o arquivo do projeto pode estar velho e o conteúdo estar só na cópia IndexedDB da sala. O item 7 trata disso.

### 1.6 Tamanhos e medições que mudam a decisão

Medido nesta árvore em 2026-12-19:

| Item | Tamanho / tempo | Observação |
|---|---|---|
| `frontend/dist` | ≈ 1,2 GB | Quase tudo é `busytex/`; o Vite copia todo o `public/`. |
| `frontend/public/busytex/mini` | ≈ 652 MB | Diretório inteiro, com `.br` e a árvore de arquivos de origem. |
| Conjunto realmente usado por `compilar.js` (mini/busytex.wasm + mini/texlive-mini.data + js + biber.*) | **105,4 MiB crus / 35,9 MiB em Brotli** | Não inclui `texlive-basic.data` e `texlive-extra.data`, que são baixados pelo `preparar-busytex.mjs` e copiados pelo Vite, mas **não referenciados** pelo código do app. |
| Parser LaTeX (três ZIPs de referência) | **64 / 251 / 85 ms** no Node; **56 / 203 / 94 ms** no worker do Chrome | Está em [PARSER-LATEX-MULTITHREAD.md](PARSER-LATEX-MULTITHREAD.md). |
| Compilação BusyTeX dos mesmos ZIPs | **4,6 / 48,3 / 9,2 s** (Chromium, máquina de desenvolvimento) | O parser é 0,4%–1,2% do tempo de importação com compilação. |

**Consequência para o pacote desktop:** incluir só a parte usada do BusyTeX; o contrário faria o instalador distribuir ~1,2 GB. O peso do TeX (≈ 36 MiB compactado, ≈ 105 MiB cru) é grande para um app de documentos e deve ser uma decisão explícita: vem no instalador (importação offline desde a primeira vez) ou vira pacote opcional/baixado sob demanda. Para a **web** o `dist` de 1,2 GB já existe hoje; este documento não mexe nisso.

---

## 2. Requisitos e casos de uso

### 2.1 Requisitos funcionais

| ID | Requisito | Fase |
|---|---|---|
| RF-01 | Criar, abrir, listar, renomear e excluir projetos numa pasta do usuário. O layout em disco é o mesmo do servidor (item 1.2). | F1 |
| RF-02 | Salvar automaticamente, manter `.backup` e recusar sobrescrever quando a revisão esperada não confere; detectar mudança externa pelo carimbo e mostrar conflito. | F1 |
| RF-03 | Escolher a pasta-raiz (diálogo nativo), lembrar as recentes e abrir o último projeto na inicialização. | F1 |
| RF-04 | Abrir um projeto copiado de outra instalação (pasta com `projeto.ndjson`) e abrir `.ndjson`/pasta por arrastar-e-soltar ou associação de arquivo. | F1 |
| RF-05 | Importar imagem PNG/JPEG com nome derivado do hash, exibir, gravar em `imagens/` e limpar órfãs. | F1 |
| RF-06 | Importar ZIP LaTeX pelo mesmo fluxo atual: análise (parser em Worker), escolha do principal, consentimento e compilação BusyTeX para paginação exata, com "importar simplificado" quando não compilar. | F1 |
| RF-07 | Exportar `.tex`, `.bib` e ZIP compilável; imprimir pelo CSS do editor; abrir o PDF/arquivo exportado com o aplicativo do sistema. | F1 |
| RF-08 | Exportar PDF a partir do `.tex` gerado, quando o perfil/engine permitir, com opção explícita e aviso quando não suportado. | F2 |
| RF-09 | Funcionar sem internet para abrir, editar, salvar, importar (com o acervo TeX empacotado), exportar e imprimir; nenhuma operação essencial pode depender de rede. | F1 |
| RF-10 | Entrar e criar sala de colaboração com o mesmo convite/URL da web; editar offline; convergir ao reconectar; sair da sala e gravar o documento no projeto local; histórico e pacotes `.artbook`. | F2 |
| RF-11 | Atualização assinada, verificação de integridade, preferências (pasta, sinalizador, ICE, engine TeX, cache) e "atualizar arquivos do agente" na pasta do projeto. | F1/F2 |
| RF-12 | Recuperação segura: backup antes de sobrescrever, aviso ao fechar com alteração pendente, e um caminho para retomar a sala ou recuperar o conteúdo se o app fechar dentro dela. | F1/F2 |
| RF-13 | Interface em pt-BR, atalhos equivalentes aos da web, links externos abertos no navegador do sistema, menu e tela "sobre" com licenças. | F1 |
| RF-14 | **Resiliência da compilação:** erro de LaTeX, engine/worker/sidecar que morre, timeout ou crash não pode derrubar a UI nem perder o trabalho; exige isolamento, limites, fila, cancelamento, retry, logs e diagnóstico. | F1/F2 |

### 2.2 Requisitos não funcionais (metas que a F0 confirma)

| ID | Requisito |
|---|---|
| RNF-01 | **Plataformas:** Windows 11 x64 como alvo principal (WebView2); macOS com WKWebView (Intel e Apple Silicon, se o CI permitir); Linux x64 em AppImage e `.deb` com WebKitGTK 4.1. Windows 10 e distros antigas só entram se a matriz de teste sustentar. |
| RNF-02 | **Tamanho/instalação:** instalador base pequeno (sem TeX) e um pacote TeX explícito; nunca empacotar `texlive-basic`/`texlive-extra` (hoje 1,2 GB no `dist`). Metas a confirmar na F0: base compactada abaixo de ~60 MB; com BusyTeX mini+biber abaixo de ~150 MB compactado. |
| RNF-03 | **Desempenho:** abrir um projeto típico em menos de 1 s; importação com BusyTeX dentro de ~1,5× o tempo medido no Chromium na mesma máquina. O que não for medido não é prometido. |
| RNF-04 | **Offline por padrão:** o app não faz chamadas de rede para funcionar; atualização, nuvem, tradução, DOI e TikZ remoto são opt-in e aparecem como tal. |
| RNF-05 | **Integridade dos dados:** escrita atômica, backup, revisão compatível com web/servidor, charset UTF-8, nomes com acento e regras de nomes reservados do Windows tratados. |
| RNF-06 | **Segurança:** sem servidor HTTP local; superfície mínima de comandos; sem shell escape; validação de caminhos e de arquivos não confiáveis (ZIP, imagens, TeX); CSP restritiva; assinatura de atualização verificada. |
| RNF-07 | **Privacidade:** sem telemetria; o conteúdo só sai da máquina quando o usuário cria/entra numa sala ou aciona um recurso online. A sinalização continua vendo só o necessário (tópico/IP), como hoje. |
| RNF-08 | **Portabilidade dos dados:** projetos são arquivos comuns; exportar e importar não pode depender do app desktop. |
| RNF-09 | **Acessibilidade e convenções:** foco, atalhos, menu nativo, escalonamento de DPI, tema do sistema; não regredir o que a web já tem. |
| RNF-10 | **Licença:** o pacote é AGPL-3.0-or-later e cumpre a distribuição correspondente, inclusive das peças AGPL do BusyTeX; marcas em `TRADEMARK.md` não são licenciadas. |
| RNF-11 | **Compilação descartável:** compilar é opcional e fora do caminho de salvar; o editor, o autosave e a navegação continuam funcionando enquanto o TeX falha, trava ou é cancelado. |

### 2.3 Fora de escopo do MVP

- Contas, login, cobrança, planos e verificação de capacidade na nuvem. Nada disso entra no repositório aberto (regra de [PLANO-OPEN-CORE.md](PLANO-OPEN-CORE.md)).
- Sincronização de projetos com um servidor central (o próprio `cloud.sincronizar` é do lado fechado). O desktop local guarda arquivos; colaboração é P2P como na web.
- Compilação LaTeX nativa (F2 em diante), embutir TeX Live, ou substituir a importação BusyTeX por Tectonic.
- Servidor de sinalização embutido para salas em LAN sem internet (F4, opcional).
- Celular, Windows 7/8 e Windows ARM; o que não estiver na matriz RNF-01 fica para depois de medir.
- Reescrever parser, paginação, UI ou CRDT em Rust.
- Adotar um conversor LaTeX→HTML/AST de alta fidelidade (`latexml-oxide` ou outro) como caminho de edição: a pesquisa irmã é separada; no máximo ele vira backend opcional **read-only** na F4, sem substituir o parser próprio nem o BusyTeX.

### 2.4 Casos de uso principais

| Caso | Fluxo | Resultado esperado |
|---|---|---|
| **Primeiro uso sem rede** | Instalar → abrir → escolher pasta → criar projeto → escrever → fechar → reabrir. | Projeto gravado em `<pasta>/<id>/projeto.ndjson`; reabre no mesmo estado; nenhuma conta e nenhuma rede. |
| **Abrir projeto existente** | "Abrir pasta" → apontar para uma pasta de projeto (ou copiada do servidor) → abrir. | Valida o NDJSON, mostra o documento; se outro programa alterou o arquivo, a revisão avisa e pede decisão. |
| **Importar ZIP LaTeX** | Escolher ZIP → análise no Worker → confirmar principal → consentir baixar/compilar (ou simplificado) → BusyTeX no webview → blocos. | Importa com paginação e estilos quando a compilação roda; caminho simplificado continua disponível offline. |
| **Exportar/imprimir** | Gerar `.tex`/`.bib`/ZIP → salvar; imprimir; (F2) exportar PDF. | ZIP contém classe/adaptadores/fontes/imagens; impressão pelo CSS; PDF opcional identificado como "via LaTeX". |
| **Colaborar (F2)** | Criar sala a partir do documento → convidar par web/desktop → editar → desconectar → reconectar → sair da sala. | Convergência Yjs; ao sair, arquivo local atualizado; cópia da sala sobrevive no IndexedDB e pode ser retomada. |
| **Atualizar** | Verificar atualização sob demanda → baixar → instalar assinado. | Atualização verificada; projetos e cache TeX preservados; se a rede cair, o app continua utilizável. |
| **Levar para outro computador** | Copiar a pasta do projeto, ou exportar `.artbook` e unir depois. | A pasta abre em qualquer instalação; `.artbook` preserva a identidade causal Yjs para mesclar edições offline. |

---

## 3. Shell desktop: Tauri 2, Electron, Wails ou nativo?

A pergunta decisiva não é qual toolkit desenha uma janela mais depressa: é qual preserva o build web existente e os recursos dos quais o editor depende (WebRTC, WebAssembly, fontes/CSS de impressão, IndexedDB) sem exigir reescrever o produto. As consequências de cada webview são então testadas na F0, não presumidas.

### 3.1 Comparação

| Critério | Tauri 2 | Electron | Wails v3 | Nativo (Slint/egui/Qt) |
|---|---|---|---|---|
| Reuso da UI Svelte/CSS | Carrega o `dist` no webview do sistema. | Carrega o `dist` no Chromium embutido. | Carrega o `dist` no webview do sistema. | Exige reescrever a UI e o CSS de impressão. |
| Engine | WebView2 (Windows, Chromium), WKWebView (macOS), WebKitGTK 4.1 (Linux). | Chromium em todos os SOs, igual ao navegador de teste. | WebView2/WKWebView/WebKitGTK. | Toolkit nativo. |
| Rust | Núcleo no mesmo processo, sem ponte. | Núcleo Rust via WASM, módulo N-API ou sidecar. | Backend em Go; Rust via FFI/sidecar (atrito). | Rust nativo, mas UI reescrita. |
| Python | Não embutido; portar o subconjunto local. | Não embutido; Node no processo principal. | Não embutido; Go. | Não embutido. |
| WebRTC/voz | WebView2 e WKWebView em geral; no Linux depende de como o WebKitGTK/GStreamer foi compilado. | Chromium: paridade com o navegador. | Mesmo risco de webview. | Exigiria biblioteca nativa de WebRTC. |
| WASM (BusyTeX) | Engine do sistema; medir WebKit. Cabeçalhos COOP/COEP são configuráveis. | V8 do Chromium; é o ambiente onde os testes atuais rodam. | Engine do sistema. | Não se aplica. |
| Sistema de arquivos | Comandos Rust e plugins com capability. | IPC para o processo principal Node; permissões são responsabilidade do app. | Bindings Go. | Nativo. |
| Segurança | Capabilities/allowlist por comando, CSP, superfície menor por padrão. | O app precisa aplicar `contextIsolation`, sandbox e CSP. | Allowlist própria. | Depende do toolkit. |
| Tamanho base | Pequeno (não distribui engine). | Grande (distribui Chromium + Node). | Pequeno. | Pequeno. |
| Atualização | Plugin de updater com assinatura. | `autoUpdater`/Squirrel. | Updater do v3. | Implementação própria. |
| Assinatura/código | Windows Authenticode; macOS Developer ID e notarização (documentado). | Idem, com ferramentas próprias. | Idem. | Idem. |
| Build/CI | Rust por SO; não há cross-compile de bundle macOS. | Node por SO. | Go + frontend por SO. | Rust por SO. |
| Licença | MIT/Apache-2.0. | MIT. | MIT. | Variadas. |
| Adequação | **Alta, condicionada à F0.** | **Alta como plano B**, com pacote mais pesado. | Baixa: Go não é a linguagem pedida e o webview não melhora. | Baixa: custo de reescrever o produto. |

Fontes: [Tauri](https://v2.tauri.app/start/), [versões de webview do Tauri](https://v2.tauri.app/reference/webview-versions/), [Electron](https://github.com/electron/electron), [Wails (v3 estável)](https://github.com/wailsapp/wails).

### 3.2 Recomendação: Tauri 2, com um portão de saída na F0

**Recomendo Tauri 2 como caminho principal.** Os motivos são concretos:

1. O Rust desejado (arquivos, revisão, TeX nativo, atualização) fica no mesmo processo, sem uma ponte JavaScript/Python; o pacote não precisa de Python nem Node em tempo de execução.
2. O app base é pequeno e usa o webview moderno do sistema; o peso real do produto é o TeX, não o shell. A promessa de "Tauri é pequeno" só vale para um app mínimo ([tauri.app](https://tauri.app/)); o nosso instalador será dominado pelo acervo BusyTeX e deve medir isso.
3. O Tauri 2 já oferece o que precisamos: capabilities por comando ([capabilities](https://v2.tauri.app/security/capabilities/)), diálogo nativo, updater com verificação de assinatura ([updater](https://v2.tauri.app/plugin/updater/)), sidecar para o TeX ([sidecar](https://v2.tauri.app/develop/sidecar/)) e cabeçalhos de resposta configuráveis — inclusive COOP/COEP, se um dia houver threads WASM ([HTTP headers](https://v2.tauri.app/security/http-headers/)).
4. O frontend é o mesmo; a arquitetura de adaptador descrita no item 8 permite trocar o shell sem tocar no editor.

**A condição de saída (F0):** o Tauri só é confirmado se os testes da F0 passarem nos três SOs. Os dois pontos que podem derrubá-lo:

- **WebRTC/voz em Linux.** O WebKitGTK só tem WebRTC se compilado com suporte a GStreamer/WebRTC ([notas da 2.37.1](https://www.webkitgtk.org/releases/webkitgtk-2.37.1.tar.xz.news)); a disponibilidade varia com a distribuição. Se o produto prometer colaboração e voz em Linux já no MVP, e o teste falhar, **Electron é a escolha correta desde o início** — não vale empurrar o problema para o usuário.
- **Paridade de webview que o BusyTeX e a impressão exigem.** Compilar BusyTeX em WKWebView/WebKitGTK, carregar o Worker/`importScripts`, o MIME de `.wasm`, o CSS de impressão e o `window.print()` precisam ser medidos. Se a importação ficar inutilizável ou a impressão não abrir o diálogo em plataforma que importa, isso é um sinal de troca de shell, não de "ajustes infinitos".

Se a troca for necessária, o mesmo adaptador `@app/plataforma` ganha implementação Electron, e o núcleo Rust passa a ser consumido por WASM (mesmo pacote da web), por N-API ou por sidecar. O formato de arquivo, os testes de contrato e o desenho de dados não mudam.

**Não** escolher Tauri apenas porque o binário base é pequeno nem porque "Rust é moderno". A decisão é uma troca: WebView2/WKWebView/WebKitGTK em troca de consistência de engine. O plano testa essa troca antes do MVP.

**Versão:** fixar a linha 2.x e as versões dos plugins; não migrar para uma major em alpha durante este projeto. O Tauri 3 é um risco de calendário, não um requisito do produto.

### 3.3 O que o Tauri implica na prática

- **Frontend:** `frontendDist` aponta para o `frontend/dist`; em desenvolvimento, `devUrl` aponta para o Vite. Em produção não há Vite, Node ou Python.
- **Windows:** o WebView2 vem no Windows 11; no Windows 10 pode exigir instalação. O instalador offline com WebView2 embutido aumenta o pacote em cerca de 127 MB ([documentação de instalador](https://v2.tauri.app/distribute/windows-installer/)). Isso entra na decisão de suporte ao Windows 10 — que já saiu do suporte geral da Microsoft.
- **macOS:** WKWebView é o engine. Assinatura e notarização são obrigatórias para distribuição sem alerta; o Tauri documenta o fluxo ([macOS signing](https://v2.tauri.app/distribute/sign/macos/)).
- **Linux:** WebKitGTK 4.1 (não 4.0) é a base; AppImage precisa embarcar as bibliotecas certas. Testar em Ubuntu LTS e numa distro mais antiga. Para WebRTC/voz, verificar os plugins GStreamer da distro.
- **APIs que o editor usa:** o desktop não terá `showDirectoryPicker` nem File System Access; isso é substituído pelos comandos nativos. OPFS não deve ser requisito. Service Worker (o cache do BusyTeX) não é garantido em protocolo de asset do Tauri — o código precisa funcionar sem ele, ou os assets vão empacotados. Testar `Worker` clássico com `importScripts`, `WebAssembly.instantiateStreaming` e o MIME dos arquivos.
- **CSP/headers:** começar com CSP restritiva e `wasm-unsafe-eval` necessária ao WebAssembly; liberar apenas as origens de rede que o usuário ativar. Só adicionar COOP/COEP se threads WASM forem adiante — a documentação do Tauri mostra como ([HTTP headers](https://v2.tauri.app/security/http-headers/)), mas isolar o app tem custo para recursos externos.
- **Permissões:** usar comandos próprios e o mínimo de plugins (`dialog`, `updater`, `opener`, `single-instance`, `deep-linking` na F2). Evitar `shell` e um plugin de filesystem amplo; caminhos só depois de o usuário escolher a pasta, com validação no Rust.
- **Atualização:** usar o updater do Tauri, com chave de assinatura guardada como segredo de CI/release, e rejeitar artefato sem assinatura válida. Nunca atualizar em silêncio em rede medida.
- **Impressão:** testar `window.print()` em cada webview na F0. Se falhar, o caminho oficial passa a ser PDF (TeX ou o que a plataforma permitir) — e isso afeta a F2.

### 3.4 Por que não as outras opções

- **Wails v3:** tecnicamente viável, mas troca Rust por Go no backend, não reutiliza os crates Rust (que são o pedido) e herda exatamente os mesmos riscos de webview do Tauri. Não há vantagem para este projeto.
- **Nativo (Slint, egui, Qt):** significaria reescrever o editor, o CSS de impressão e a paginação medida no DOM. O produto já é Svelte/CSS; o custo e o risco de divergência são proibitivos para o objetivo.
- **Shell Python (pywebview/PySide):** reutilizaria `serve.py`, mas empacotaria um Python inteiro, com problemas de plataforma, tamanho, assinatura e segurança, sem ganhar Rust. Pode ser um atalho de desenvolvimento; não é o produto.
- **Só PWA/navegador:** não resolve acesso confiável a pastas arbitrárias (hoje só Chrome/Edge), não entrega TeX nativo, atualização/UAC de SO nem integração de janela. A pasta local no navegador continua existindo para quem usa Chrome/Edge; o desktop a universaliza.

---

## 4. Backend atual: o que embutir, o que reimplementar e o que eliminar

### 4.1 Decisão por responsabilidade

| Hoje (servidor Python) | No desktop | Como |
|---|---|---|
| CRUD de projetos, listagem, carimbo, renomear, excluir | **Reimplementar em Rust** | `meutemplate-projeto`: mesmo layout, revisão e `.backup`; erros com a mesma semântica do `ErroArmazem` (400/403/404/409/500). |
| Imagens (upload, leitura, órfãs) | **Reimplementar em Rust** | hash SHA-256[:24] + extensão, só PNG/JPEG, escrita atômica em `imagens/`; a UI recebe bytes/URL de objeto. Limite de 40 MB igual ao servidor. |
| ZIP de exportação | **Reimplementar em Rust** (ou JS, por medição) | Ler o manifesto de perfil, juntar classe/adaptadores/fontes empacotados e as imagens usadas; comparar o ZIP com o do `serve.py` nos mesmos casos. |
| Exportar `.tex`/`.bib` | **Manter TS** | Código puro e testado (`exportar.ts`); não faz sentido duplicar em Rust. |
| Arquivos do agente | **Reimplementar em Rust** | Mesma allowlist; sugestão: extrair a lista para um contrato compartilhado e testar Python e Rust contra ele. |
| `/api/config`, `/api/status` | **Adaptador/setting** | O desktop lê as configurações do próprio app; não há `/api`. |
| `/api/cloud/v1/*` e contas | **Eliminar do pacote aberto** | Nuvem é do repositório fechado; o desktop não decide plano/permissão. Se um dia houver integração, será por capacidade e configuração explícita. |
| Pacote CUDA | **Manter como recurso empacotado** se a capacidade for usada | As URLs e arquivos usados pela web precisam de equivalente local; se não for usado no desktop, esconder em vez de falhar em silêncio. |
| Servidor HTTP, CORS/CSRF, proxy de dev | **Eliminar** | Não há servidor local. Toda chamada da UI vira `invoke` no adaptador. |
| Python (interpretador e bibliotecas) | **Eliminar do pacote** | `serve.py` continua sendo o backend da web; o desktop não o carrega. |

### 4.2 Como o desktop fala com o núcleo

- **Contrato tipado:** comandos Tauri chamados pelo adaptador; entram e saem tipos compartilhados com o TypeScript, gerados por `serde` + `ts-rs`/`specta` ou mantidos com teste de contrato. O modelo de erro do armazém é o mesmo da web, para a UI não precisar de dois caminhos.
- **Caminhos opacos:** o usuário escolhe a pasta-raiz por diálogo nativo; o Rust guarda a raiz consentida e recebe um identificador, não um caminho arbitrário do JavaScript. Ainda assim, valida `id`, `..`, separadores do Windows, links simbólicos e canonicalização — a mesma disciplina do `_caminho_projeto_seguro` do servidor.
- **Arquivos grandes:** imagem de até 40 MB e ZIP de exportação podem passar por IPC binário (resposta crua), não por JSON/base64. Se o custo medido atrapalhar, gravar em arquivo temporário e devolver só o caminho no escopo do app. Nunca expor um protocolo de asset que permita ler a pasta inteira do usuário.
- **Imagens:** reutilizar a regra do editor (PNG/JPEG direto, outros formatos convertidos no canvas antes de subir) e devolver URL de objeto para exibição; a pasta do projeto continua sendo a fonte de verdade.
- **Carimbo e mudanças externas:** preservar o comportamento (mtime/tamanho) para o editor perguntar antes de recarregar; um watcher nativo (`notify`) pode acelerar o aviso, mas a revisão SHA-256 continua sendo a decisão.
- **Configurações:** pasta-raiz, última aberta, sinalizador, ICE, engine TeX e cache moram na pasta de dados do app; projetos moram onde o usuário escolher. Não esconder projeto na pasta de dados sem opção.

### 4.3 O caminho de desenvolvimento

Durante a transição é aceitável rodar o `serve.py` localmente e apontar o Vite para ele — é o fluxo de hoje. Isso é **ferramenta de desenvolvimento**, não arquitetura do produto: o instalador não deve levar Python, servidor HTTP nem proxy. Ter o servidor como referência comportamental é útil: os testes de paridade (mesmos fixtures, mesmos arquivos produzidos) são o que impede a implementação Rust de divergir do `serve.py`.

---

## 5. Papel do Rust: nativo, WASM e o que não deve ser portado

Há duas perguntas diferentes: (a) o que deve ser Rust **no desktop**; (b) o que deve ser escrito em Rust para **compartilhar com a web via WebAssembly**. A primeira é sobre acesso ao sistema, I/O e processos nativos. A segunda só faz sentido para código sem DOM, com contrato estável e ganho medido. Hoje o código compartilhado entre web e desktop é TypeScript, e ele funciona.

### 5.1 Decisão por componente

| Componente | Onde está hoje | Veredito | Onde roda | Motivo |
|---|---|---|---|---|
| Armazém de projetos (listar, ler, gravar, backup, revisão, carimbo) | `serve.py` e `armazem.mts` | **Rust** | Desktop | I/O de disco atômico, revisão, conflito e caminhos são trabalho de sistema; não precisam de DOM. |
| Imagens e arquivos do agente | `serve.py` | **Rust** | Desktop | Mesma operação de arquivo; regras de hash, extensão e allowlist reaproveitadas. |
| Montagem do ZIP exportável | `serve.py::_exportar_pacote` | **Rust (preferência), com teste de paridade** | Desktop | Precisa ler recursos empacotados e imagens do projeto. Se a passagem por IPC ficar mais cara que montar em JS, a decisão pode ser revista na F0. |
| Exportação `.tex` / `.bib` | `exportar.ts` | **Manter TS** | Web + desktop | Código puro, testado em Node, sem DOM. |
| Parser LaTeX / AST | `latex/parser.mts` e módulos vizinhos | **Manter TS por ora** | Web + desktop | Já roda em Worker; medido em 56–251 ms para os ZIPs de referência e 0,4%–1,2% do tempo de importação com compilação ([PARSER-LATEX-MULTITHREAD.md](PARSER-LATEX-MULTITHREAD.md)). Portar só depois de medir um gargalo real. |
| Modelo do documento e codec NDJSON | `projeto.mts`; `projeto_ndjson.py` | **Manter TS (canônico) e Python (servidor)** | Web + servidor (o desktop grava bytes) | O desktop grava bytes; a UI valida e parseia. Um terceiro codec Rust aumentaria o risco de divergência. Se um dia houver codec Rust, ele substitui uma implementação por vez, com corpus de ouro. |
| Paginação e quebra de linha | `paginar/medidas.ts` mede o DOM | **Não portar** | Web + desktop | `getComputedStyle`, `getBoundingClientRect`, fontes e CSS. Rust não tem essas métricas sem recriar o layout; o resultado e os testes mudariam. |
| CRDT | Yjs JS + y-webrtc + y-indexeddb | **Manter Yjs** | Web + desktop | Decisão registrada no plano de CRDT. `yrs` é compatível no protocolo, mas persistência e provedores são JS; trocar não melhora o editor. |
| Importação de ZIP | `latex/zip.mts` (fflate) | **Manter TS** | Web + desktop | Fluxo já em Worker, testado; não há ganho em duplicar. |
| Criptografia e hash de revisão | `crypto.subtle` na web; `hashlib` no servidor | **Função pequena; Rust no desktop** | Desktop | SHA-256 do arquivo; não justifica núcleo compartilhado. |
| Engine TeX nativo | — | **Rust (Tectonic), na F2** | Desktop | Único ponto em que Rust traz uma engine madura; nativo, não WASM. |
| Núcleo compartilhado via WASM | — | **Adiar (F3)** | Web | Só com medida e contrato; o TypeScript resolve hoje. |
| UI, estado, Svelte, CSS | `frontend/` | **Nunca Rust** | Web + desktop | Reatividade e DOM são o produto. |
| Servidor de sinalização / WebSocket | `sinalizador.mjs` | **Manter Node** | Servidor | Protocolo y-webrtc existente; não há ganho de produto em reescrever. |
| Nuvem, contas, cobrança | Repositório privado | **Fora do desktop aberto** | Enterprise | Fronteira open core; o desktop não conhece plano ou preço. |

**Critério para portar algo para Rust** (vale para nativo e para WASM):

1. É livre de DOM e de reatividade do Svelte;
2. tem contrato e corpus de testes que permitem comparar as duas implementações;
3. resolve um problema **medido** (tempo, memória, acesso ao sistema, segurança) que a implementação atual não resolve;
4. o custo de manter duas compilações (nativa e WASM) está assumido — inclusive toolchain Rust, `wasm-pack`, CI e versões;
5. existe um plano de aposentar a implementação antiga, para não ficar com duas regras vivas.

Se um dos cinco não se aplica, a peça fica em TypeScript (ou Rust só no desktop, quando é acesso a sistema).

### 5.2 O que vai para Rust no desktop (e por quê)

**`meutemplate-projeto`** — biblioteca sem dependência do Tauri, testável em `tempdir`:

- listar projetos da pasta-raiz (id, mtime, tamanho, perfil e contagem de blocos lidos do cabeçalho NDJSON);
- ler o `projeto.ndjson` com revisão SHA-256 (os primeiros 16 hex, iguais ao servidor);
- criar, gravar (com revisão esperada e backup), renomear e excluir;
- carimbo barato para detectar mudança externa;
- gravar/ler imagens, listar e limpar órfãs;
- gravar os arquivos do agente com allowlist;
- regras de id (mesma normalização NFKD/limite de 50 do `idDeNome`) e rejeição de travessia de caminho.

O documento em si continua sendo interpretado no TypeScript. O Rust não precisa de um parser completo de NDJSON para listar: lê o cabeçalho e conta linhas não vazias. Se a contagem tiver de ser exata como no servidor, isso vira um teste de contrato, não uma desculpa para duplicar o codec inteiro.

**`meutemplate-exportacao`** — lê o manifesto de perfil e os recursos empacotados (classe, adaptadores, fontes, README) e monta o ZIP com as imagens do projeto. O caminho de desenvolvimento deve comparar o resultado com o do `serve.py` nos mesmos fixtures. Recursos de `referencia/` e `frontend/fonts/` precisam ser empacotados pelo Tauri (ou embutidos com `include_dir`), com caminho resolvido em tempo de execução e em produção — não pelo caminho do repositório.

**`meutemplate-tex`** — orquestração do TeX nativo (item 6); começa como processo separado, não como biblioteca embutida.

**Cola do Tauri** — comandos finos, diálogo, janela única, updater, deep-link e abertura de links externos. A regra de não expor o filesystem inteiro vale aqui: as capabilities habilitam comandos e plugins, não um `fs` genérico.

### 5.3 O que pode virar WASM mais tarde (F3, condicional)

O primeiro candidato é o **parser LaTeX**, não por ser difícil, mas por ser a peça pura mais isolável. A evidência atual é contra começar por ele: o parser roda em Worker e custa 56–251 ms nos ZIPs medidos, enquanto a compilação BusyTeX leva 4,6–48,3 s. Otimizar o parser agora seria otimizar 1% do tempo. As condições para reconsiderar:

- documentos reais (não os três de referência) passam de ~0,5 s de parsing, ou o parser passa a ser chamado por uma CLI/servidor sem navegador;
- existe um corpus de ouro (fixtures atuais + casos reais anonimizados) que compara AST/saída do Rust com a do TypeScript;
- o ganho se mantém em WASM, não só nativo, para justificar o mesmo código nos dois alvos.

Se isso acontecer, o desenho é: crate pura `meutemplate-latex` (sem `wasm-bindgen` dentro da lógica) + fachada `meutemplate-wasm` com `wasm-bindgen`; o TypeScript chama a fachada na web e o mesmo crate nativo (via comando ou WASM) no desktop. O parser atual é um bom oráculo: cada caso do corpus precisa produzir o mesmo resultado. A atribuição de terceiros do parser (NuWell, AGPL) precisa ser preservada.

Outros candidatos eventuais, em ordem de interesse:

- **codec NDJSON** — só se uma CLI/servidor precisar validar sem Python/TS e houver corpus que prove a equivalência; hoje há duas implementações (TS e Python), e uma terceira sem aposentar alguma é dívida;
- **ZIP** — o Rust só é necessário no desktop para a exportação; a importação fica em fflate. Não há razão para um módulo WASM de ZIP;
- **crypto** — hash de revisão é uma função de poucas linhas; não vale um core;
- **modelo do documento / paginação** — não. O modelo é entrelaçado com o estado reativo do editor e a paginação depende de medidas do DOM.
- **LaTeX → HTML/AST de alta fidelidade (leitura)** — a pesquisa irmã [PESQUISA-LATEX-PARA-HTML-CSS.md](PESQUISA-LATEX-PARA-HTML-CSS.md) recomenda **manter parser próprio + BusyTeX, com hibridismo seletivo**, e aponta o `latexml-oxide` (Rust, CC0, ativo em 2026, 98% dos artigos do arXiv; alvo WASM apenas planejado) como melhor candidato a backend opcional **read-only** de alta fidelidade, sobretudo para o app desktop em Rust. O híbrido possível é: o parser próprio continua sendo o caminho **editável**, e o BusyTeX + `capture.lua` continua sendo a **geometria/paginação**; o `latexml-oxide`, se adotado, entraria como um caminho de "importar/conferir em modo leitura" (HTML5+MathML) e como oráculo de cobertura semântica — nunca como substituto do parser, da paginação ou do round-trip de edição, que ele não preserva. Por ser nativo e ainda sem WASM, encaixa como crate/processo opcional do desktop na F4, não como dependência do F1/F2.

**Threads/SharedArrayBuffer:** não usar por agora. O BusyTeX usado pelo app (build `mini`) é single-thread (não usa `SharedArrayBuffer` no JS), e a proposta do parser multithread mostra que o ganho não exige threads: um map-reduce com cópia de texto resolve o caso futuro ([PARSER-LATEX-MULTITHREAD.md](PARSER-LATEX-MULTITHREAD.md)). Adicionar threads Rust no WASM exige atomics (toolchain e flags específicos), `SharedArrayBuffer`, COOP/COEP no servidor web e no protocolo de asset do Tauri e um pool de workers inicializado com cuidado. O custo de compatibilidade é alto para um ganho que ninguém mediu. Se um dia for necessário, o Tauri permite configurar os headers ([HTTP headers](https://v2.tauri.app/security/http-headers/)) e a web precisa entregar o mesmo isolamento de origem — mas isso é uma decisão separada, com feature flag.

### 5.4 O que não deve ir para Rust

- **UI, Svelte, estado reativo, CSS, foco, atalhos, impressão.** O produto é a interface e o CSS medido.
- **Paginação e quebra de linha.** Dependem de fontes, CSS e DOM; uma versão Rust só faria sentido se o editor inteiro fosse reescrito como layout headless, o que não é o objetivo.
- **CRDT e a sala.** Yjs, y-webrtc, y-indexeddb e awareness estão integrados e comprovados; `yrs` só entraria em uma ferramenta headless (validar/mesclar `.artbook`, CLI) — e mesmo isso é opcional, pois os pacotes já são transportados pelo Yjs. Trocar o editor para yrs exigiria recriar o storage IndexedDB e a sincronização, com risco de divergência de protocolo.
- **Geração de `.tex`/`.bib`.** Fica em TS; é o texto que o usuário confere e o teste já cobre.
- **Serviço de sinalização, proxy de nuvem, contas, planos.** Nada disso pertence ao desktop aberto nem melhora com Rust.
- **Reescrever o parser "porque Rust é mais rápido".** Só com o critério do item 5.1, e sem manter duas regras permanentemente.

---

## 6. Compilação LaTeX no desktop

### 6.1 Primeiro, separar três trabalhos que hoje têm o mesmo nome

| Trabalho | Hoje | No desktop |
|---|---|---|
| Medir a paginação de um ZIP LaTeX importado | BusyTeX LuaHBTeX + `capture.lua` → `arvore.json`; o parser TS converte em blocos | **BusyTeX WASM** no webview (F1). LuaHBTeX nativo do sistema é opção futura, não requisito. |
| Imprimir o documento que está na tela | `window.print()` no CSS de impressão | Testar `window.print()` em cada webview (F0); alternativa é PDF. |
| Gerar PDF do `.tex` exportado | Não existe no app; o usuário compila fora | **Tectonic** (F2), opcional e marcado como "via LaTeX", ou TeX Live do sistema. |
| Analisar o ZIP (parser) | Worker TypeScript | Continua igual; não depende do engine. |

Chamar tudo isso de "compilar nativo" esconde a diferença. A importação exata depende de LuaTeX com o `capture.lua`; o Tectonic é XeTeX e não executa esse Lua. Portanto Tectonic **não é** substituto do BusyTeX na importação; ele é uma nova capacidade de PDF.

### 6.2 Opções

| Opção | Como funciona | Prós | Contras | Veredito |
|---|---|---|---|---|
| **BusyTeX WASM no webview** | O mesmo `compilar.js` de hoje, com os assets empacotados; LuaHBTeX compila e o `capture.lua` gera a árvore. | Paridade com a web; continua funcionando offline; sem TeX externo; isolado no sandbox do WASM; licença AGPL compatível com o projeto. | Peso (~106 MiB crus/36 MiB Brotli no conjunto usado); pacotes limitados ao acervo empacotado; desempenho em WebKit/WKWebView a medir; não é "nativo". | **Manter no F1.** |
| **Tectonic** | Engine TeX em Rust (XeTeX) que baixa/cacheia pacotes; pode ser biblioteca ou processo. | MIT; nativo; integração com Rust; bom para gerar PDF sem instalar TeX; cache reproduzível. | XeTeX ≠ LuaTeX; não roda `capture.lua`; perfis `pdflatex` são risco; primeira execução pode precisar de rede; dados de pacotes têm licenças variadas; precisa isolar processo/limits. | **F2, só para PDF**, com matriz de perfis; nunca para a medição de importação. |
| **TeX Live embutido** | Instalar LuaHBTeX e o acervo TeX Live dentro do app. | Engine nativo completo; suportaria `capture.lua` e todos os perfis. | Vários GB; builds por SO; licenças variadas; complexidade de atualização e de pacotes; segurança de executar TeX nativo arbitrário. | **Rejeitar.** |
| **TeX Live do sistema** | Detectar `lualatex`/`xelatex`/`pdflatex` instalados e usar o engine declarado pelo perfil. | Sem distribuir TeX; fiel ao perfil; LuaHBTeX permitiria até medir importação. | Depende de o usuário instalar; caminhos e versões diferem; sandbox entre sistemas é difícil (o `bwrap` do `compilar_local.py` é só Linux); precisa de consentimento. | **Opcional, F2/F3**, não requisito. |
| **Compilação em nuvem** | Capacidade `cloud.compilar` no serviço fechado. | Não pesa localmente; usa a infraestrutura. | Não funciona offline; expõe o conteúdo a um serviço; não faz parte do repositório aberto; contas/permissões ficam no enterprise. | **Fora do MVP**; integração só por capacidade e configuração explícita. |

### 6.3 Recomendação por fase

- **F1:** manter **BusyTeX WASM** para a importação. Empacotar só o conjunto usado; não usar o service worker como cache obrigatório; medir tempo e memória nos três webviews. O parser continua em TS. A importação sem compilação (simplificada) continua como plano B.
- **F2:** adicionar **PDF via Tectonic** como opção explícita. Rodar a matriz dos 12 perfis (6 XeLaTeX e 6 pdfLaTeX) e declarar o que funciona; não prometer suporte universal. Para perfis pdflatex que falharem, a UI deve dizer que o PDF nativo não está disponível e oferecer o `.tex`/impressão (ou TeX Live do sistema, se configurado). O botão deve mostrar que o PDF "de LaTeX" pode ter layout diferente do que está na tela.
- **F2/F3 (opcional):** detectar TeX Live do sistema e usar o engine do perfil; se for LuaHBTeX, é possível rodar o `capture.lua` nativo para a importação exata. Ganho: pacotes que o acervo BusyTeX não tem. Custo: dependência externa, segurança e matriz de versões. Só entra se houver demanda medida.
- **Nunca:** embutir TeX Live; substituir a importação BusyTeX por Tectonic; rodar TeX nativo sem timeout/sem isolamento de diretório de trabalho e sem `-no-shell-escape` equivalente.

### 6.4 Tectonic: desenho de integração

- **Processo primeiro, biblioteca depois.** Começar com o executável como sidecar (o Tauri empacota binaries por alvo, ver [Embedding External Binaries](https://v2.tauri.app/develop/sidecar/)): um crash ou excesso de memória do TeX não derruba a interface, e é possível matar por timeout. A biblioteca `tectonic` ([crate](https://docs.rs/tectonic/)) pode ser avaliada depois, se o ganho de tamanho/velocidade justificar; o isolamento de crash se perde.
- **Isolamento não é sandbox.** Processo separado contém crash; não contém leitura de arquivos. Rodar com diretório de trabalho temporário contendo só o projeto, ambiente mínimo, sem shell escape, limites de tempo e de memória. O `compilar_local.py` mostra a ideia de sandbox com `bwrap` no Linux; no Windows/macOS não há equivalente garantido, e não se deve prometer isolamento forte.
- **Cache e offline.** O Tectonic baixa os arquivos do bundle e os guarda em cache; a primeira compilação de um perfil pode precisar de rede. É preciso pré-aquecer um conjunto de pacotes e preservar o cache entre versões do app, ou oferecer um bundle local. Sem isso, "PDF offline" não é verdade para todos os perfis. A documentação do cache está em [`tectonic_bundles::cache::Cache`](https://docs.rs/tectonic_bundles/0.3.0/tectonic_bundles/cache/struct.Cache.html).
- **Perfis.** A fonte de verdade é [`frontend/exportacao-latex.json`](../../frontend/exportacao-latex.json). Tectonic é XeTeX; declarar suporte só para perfis testados. Um perfil que usa `pdflatex` não deve ser apresentado como idêntico ao pdfLaTeX.
- **Saída.** Gravar o PDF ao lado do `.tex` exportado ou em pasta escolhida; não sobrescrever o projeto. Oferecer "abrir no leitor do sistema" e "imprimir" pelo leitor quando possível.
- **Licenças.** Tectonic é MIT ([site](https://tectonic-typesetting.github.io/en-US/)); os pacotes TeX Live que ele baixa e eventualmente redistribui têm licenças próprias (LPPL, GPL etc.) e exigem avisos. Pré-aquecer cache é redistribuir os arquivos; a auditoria do `NOTICE` precisa cobrir isso.

### 6.5 Impressão

A impressão atual é do webview, não do TeX. O F0 deve testar `window.print()` nos três webviews: abertura do diálogo, CSS de impressão, margens, fontes, página em branco. Se um deles falhar, há duas saídas: tratar o PDF (Tectonic ou TeX do sistema) como caminho oficial naquela plataforma, ou trocar o shell para Electron, que imprime o Chromium de forma consistente. Não deixar o botão de imprimir "funcionar" sem diálogo.

### 6.6 Tamanho e licenças, recapitulando

O acervo BusyTeX usado é AGPL-3.0 e inclui dados do TeX Live 2026 com licenças variadas ([TeXlyre-BusyTeX](https://github.com/TeXlyre/texlyre-busytex-build)). A distribuição do app deve levar os textos de licença e oferecer o fonte correspondente (o repositório público já é a base; modificações no BusyTeX precisam estar disponíveis na mesma versão do binário). O `NOTICE` atual declara a auditoria de terceiros pendente; para publicar o desktop, essa auditoria passa a ser portão de release. O mesmo vale para os dados baixados pelo Tectonic.

### 6.7 Resiliência a falhas de compilação

**Invariante:** compilar é uma operação opcional e descartável. Editar, salvar, navegar, exportar `.tex` e imprimir **não dependem** de um compilador vivo. Um erro de LaTeX, um worker que morre, um sidecar morto, um timeout ou um crash podem fazer a compilação falhar — nunca derrubar a interface nem perder o trabalho.

A arquitetura de resiliência tem sete peças:

1. **Isolamento.** O BusyTeX roda sempre num Worker dedicado, nunca na thread da UI; se o Worker lançar ou for encerrado, o único estado perdido é o job, e o worker/sessão é descartado e recriado no próximo job, sem reaproveitar estado incremental possivelmente corrompido. **Um Worker isola a thread, não necessariamente o processo do WebView**: um OOM/crash do renderer pode levar a janela junto. Para cumprir o invariante, a F0 testa esse limite e, se necessário, a compilação BusyTeX passa a rodar numa **WebView dedicada** (webview adicional do Tauri), recriável sem afetar a janela do editor; enquanto isso não estiver garantido, isso é risco residual registrado, com o trabalho salvo/backup como última defesa. O TeX nativo roda em **processo filho supervisionado** (o sidecar Tectonic ou o TeX Live detectado), nunca como biblioteca dentro do processo principal na primeira versão: crash, vazamento ou consumo excessivo ficam contidos e podem ser mortos. Isolamento de processo contém crash, não é sandbox de leitura de arquivos — por isso somam-se diretório de trabalho restrito, ambiente mínimo e sem shell escape.
2. **Serviço e fila únicos.** O frontend tem um serviço de compilação com uma interface só (`iniciar`, `cancelar`, `estado`, `tentarDeNovo`, `logs`), usada tanto pelo BusyTeX quanto pelo TeX nativo. Ele é dono da fila e do estado dos jobs; os dois caminhos se comportam igual para a UI. A concorrência padrão é **1** compilação pesada por vez, em fila FIFO, com progresso e cancelamento. Um pedido novo pode cancelar/substituir um job obsoleto, mas a UI continua editando e salvando durante todo o processo. Cada job compila um **snapshot imutável** das entradas (documento/ZIP), não o estado mutável da tela.
3. **Limites e cancelamento.** Todo job tem limite de tempo de parede, limite de tamanho de saída e teto de páginas. O limite de memória é imposto pelo processo/engine onde a plataforma permite (rlimit/Job Object ou equivalente) e, onde não permite, é monitorado com término do Worker/processo ao estourar. TeX é Turing-completo e um `\loop` infinito é uma entrada válida: o timeout é parte do contrato, não um detalhe. Cancelar ou estourar o tempo encerra o Worker (BusyTeX) ou mata a árvore de processos (TeX nativo), limpa o diretório do job e não toca nos artefatos anteriores. Fechar o app no meio de uma compilação mata o processo e deixa o projeto intacto; diretórios temporários órfãos são removidos na inicialização seguinte.
4. **Classificação da falha.** Há três desfechos, com tratamentos diferentes: (a) **erro do documento** (o TeX terminou com status diferente de zero e produziu um log, por exemplo um comando indefinido) — mostrar o trecho útil do log, não repetir automaticamente (seria um laço), permitir corrigir e recompilar; (b) **falha de infraestrutura** (worker morreu, sidecar sumiu, timeout, cache corrompido, componente faltando) — estado próprio, no máximo **uma** tentativa automática para falha transitória de reinício, depois um botão de tentar de novo; (c) **cancelado** — estado próprio, sem mensagem de erro. O mesmo contrato vale para importação e para PDF.
5. **Projeto e artefatos intocados.** As entradas vão para um diretório de job; a saída (PDF, `arvore.json`, logs) nasce nesse diretório. Só no sucesso o artefato é promovido atomicamente para o destino; na falha ele é descartado. Nenhuma compilação falha sobrescreve o projeto, o PDF anterior ou um `.tex` exportado. A exportação `.tex`/`.bib` é independente e continua disponível mesmo com o motor quebrado. Na importação, `arvore.json` ausente ou inválido é falha de compilação: os blocos não são aplicados pela metade e o caminho "importar simplificado" continua disponível.
6. **Cache e componentes.** Os assets do BusyTeX são conferidos por hash antes do uso; se faltar ou corromper, a funcionalidade mostra "componente indisponível" e um caminho de reparo, e o app segue editável. O cache do Tectonic é separado do diretório do job, versionado e descartável: corrupção ou pacote faltando gera mensagem acionável (limpar/verificar cache; precisa de rede na primeira vez) em vez de travar. O sidecar é verificado na inicialização do recurso; se ausente ou corrompido, o PDF nativo fica indisponível até reparo, sem impedir o resto do app.
7. **Logs e diagnóstico.** Cada job guarda um registro local com id, engine e versão, hash dos assets, duração, status, código/sinal de saída, motivo do timeout e os últimos trechos de log/stderr. O volume é limitado, com retenção e limpeza. O usuário vê o log no erro e numa tela de diagnóstico, podendo copiar/exportar; **nunca há envio automático**. Log de LaTeX pode conter texto do documento — portanto é dado local e o aviso de compartilhamento é explícito. Na inicialização, o app detecta jobs interrompidos, limpa temporários e registra a última falha sem bloquear a abertura de projetos.

Quadro de falhas e respostas esperadas:

| Falha | Resposta esperada |
|---|---|
| LaTeX inválido (comando/ambiente indefinido, erro de pacote) | Job falha como erro de documento; exibe trecho do log; projeto intacto; sem retry automático; corrigir e recompilar. |
| LaTeX entra em laço ou consome memória demais | Timeout/limite mata worker ou processo; UI continua responsiva; temporário limpo; mensagem explica o limite; usuário pode tentar de novo. |
| Worker do BusyTeX morre ou lança na inicialização | Job falha; worker é descartado; novo worker é criado no próximo job; importação pode cair no modo simplificado. |
| OOM/crash do processo do WebView que hospeda o BusyTeX | Com a WebView dedicada (decisão da F0), ela é recriada e o editor/projeto continuam intactos; sem isolamento de processo, é risco residual registrado e testado (o projeto já está salvo/backup). |
| Asset do BusyTeX ausente ou hash divergente | Recurso indisponível com mensagem de reparo; app abre, edita e salva normalmente; exportação `.tex` continua. |
| Sidecar Tectonic ausente ou binário corrompido | Recurso de PDF indisponível; restante do app normal; log de diagnóstico. |
| Sidecar morto no meio da compilação (sinal, crash) | Supervisor detecta a saída; job falha; nenhum PDF parcial substitui o anterior; retry manual. |
| Cache do Tectonic corrompido ou pacote faltando | Mensagem acionável; modo offline informa que precisa de rede; cache pode ser limpo e reconstruído. |
| Disco cheio ou teto de saída atingido | Job falha; artefatos anteriores preservados; temporários removidos; aviso de espaço. |
| Cancelamento pelo usuário | Worker encerrado/processo morto; estado "cancelado"; sem toast de erro; projeto intacto. |
| Fechar o app durante a compilação | Processo encerrado; nenhum arquivo do projeto é alterado; temporários órfãos limpos na próxima execução. |
| Dois pedidos de compilação | Fila; o segundo espera ou substitui o obsoleto; progresso e cancelamento visíveis; nenhum concorrente pesado por engano. |
| Repetir após falha | Novo job com diretório próprio e snapshot novo; o artefato anterior só é substituído em caso de sucesso. |

Os testes de injeção de falha que provam cada linha estão no item 8.5 e são critério de aceite do F1 (BusyTeX) e do F2 (TeX nativo).

---

## 7. Colaboração e sincronização

### 7.1 O que não muda

- O documento colaborativo é um `Y.Doc`; dados e awareness vão entre pares por WebRTC (y-webrtc). O sinalizador só apresenta pares; **não guarda documento**.
- O id da sala é sorteado; o id de projeto da sala é `artbook-<sala>`. Não derivar o tópico do id do arquivo: isso vazaria o nome do projeto ao sinalizador (comentário em `sala.ts`).
- O sinalizador é obrigatório e explícito; o padrão do y-webrtc (servidor público de terceiros) não pode ser usado por omissão. ICE é explícito; LAN/loopback funcionam com lista vazia; fora da LAN, STUN/TURN ([DEPLOY-RAILWAY.md](../../DEPLOY-RAILWAY.md)).
- Criar sala semeia o documento; em sala, o autosave do arquivo local é bloqueado; sair da sala traz o documento de volta e agenda o salvamento. O histórico e as versões nomeadas continuam em IndexedDB; pacotes `.artbook` transportam o update Yjs. Nada disso muda por causa do desktop.

### 7.2 O que muda no desktop

1. **Configuração:** não há `/api/config`. O adaptador lê o sinalizador e os ICE das preferências do app (com um valor padrão de build, se o produto optar por oferecer um servidor público). O convite deve carregar `sinalizacao` para que o par que receber o link use o mesmo servidor. Para convidar alguém na web, o link precisa apontar para o endereço público da web (www) e para um sinalizador alcançável por ambos; para dois desktops na mesma LAN, o endereço local pode ser usado.
2. **Convites:** o diálogo "criar sala" gera o link; o desktop deve poder abrir um link colado e, na F2, registrar um esquema próprio (`meutemplate://`) via deep link para abrir a sala. A web continua com os mesmos parâmetros de URL.
3. **WebRTC:** depende do webview. No Windows (WebView2) e no macOS (WKWebView) é esperado; no Linux depende do WebKitGTK/GStreamer. O F0 testa criação de sala desktop + entrada de um par no Chromium e vice-versa. **Se colaboração/voz em Linux fizerem parte do MVP, um teste negativo aqui muda o shell para Electron** (item 3.2).
4. **Permissões de mídia (voz):** mesmas APIs, mas o pedido de microfone/câmera passa pelo webview e pelo SO; testar permissões e dispositivos nos três sistemas. Não presumir que o comportamento do Chromium se repete.

### 7.3 Offline, durabilidade e a fronteira entre arquivo e sala

- O estado Yjs da sala fica em IndexedDB (`y-indexeddb`) no desktop, no origem do app. Edições feitas sem rede acumulam-se e convergem quando o par reaparece. Para trocar edições offline por arquivo, valem os pacotes `.artbook` (união de updates Yjs), **não** a união de NDJSON.
- IndexedDB é por origem: o desktop e o navegador não compartilham histórico nem cópia CRDT. O que atravessa é o arquivo (NDJSON), o pacote `.artbook` ou a sala. Limpar os dados do app no SO pode apagar histórico local; os projetos em pasta continuam. A UI deve dizer onde está o histórico e oferecer exportação.
- **A lacuna a fechar na F2:** o arquivo local só recebe o documento quando se sai da sala. Se o app fechar (ou travar) dentro da sala, o arquivo pode estar velho e o conteúdo pode existir só na cópia IndexedDB ligada ao convite. Requisitos para o desktop: (a) persistir `sala`, `projetoId` e `sinalizacao` junto ao projeto/configuração para reabrir/retomar; (b) oferecer "sair da sala e salvar" claramente ao fechar; (c) gravar um instantâneo periódico de segurança da sala (por exemplo, `.artbook` ou backup NDJSON) fora do arquivo canônico, sem violar a regra de não sobrescrever o arquivo em modo colaborativo. A forma exata é decisão de produto, mas a perda silenciosa não pode ficar.
- **Não** misturar NDJSON e sala como fontes de verdade concorrentes: enquanto houver sala, o Yjs é a verdade; o arquivo é materializado ao sair ou pelo instantâneo de segurança. Abrir o mesmo projeto em duas janelas fora de uma sala é conflito de arquivo, como hoje.

### 7.4 LAN sem internet

Mesmo em LAN, o y-webrtc precisa de sinalização para os pares se encontrarem; sem internet, não há servidor de sinalização a menos que alguém rode um (o `sinalizador.mjs` pode ser executado, mas não faz parte do app). Um "sinalizador local" embutido no desktop (Rust, WebSocket simples no protocolo do y-webrtc) resolveria salas em LAN offline; fica como F4 opcional, não MVP. Não confundir isso com a colaboração online.

### 7.5 Nuvem e fronteira open core

O desktop aberto não implementa conta, login, plano ou cobrança. `cloud.sincronizar` e `cloud.compilar` são do serviço fechado; se no futuro o desktop for autorizado a usá-los, será por capacidade, com servidor configurado explicitamente, e o código aberto continuará sem conhecer preços ou permissões. Ver `contracts/capabilities.json` e [PLANO-OPEN-CORE.md](PLANO-OPEN-CORE.md). Uma chamada escondida ao site público para "fazer funcionar" seria violação da fronteira e um problema de privacidade.

---

## 8. Arquitetura de código recomendada

### 8.1 Componentes

```text
┌──────────────────────────── App desktop (Tauri 2) ────────────────────────────┐
│ WebView do sistema (WebView2 · WKWebView · WebKitGTK)                          │
│                                                                               │
│  frontend/dist — Svelte 5 + TS + CSS  ← o mesmo build da web                  │
│   editor · paginação DOM · exporta .tex/.bib · UI de compilação e erros        │
│   @app/plataforma ─────────────── invoke ──────────────────┐                   │
│   Serviço de compilação (fila, cancelamento, estado, logs)  │                   │
│   ├─ Worker BusyTeX WASM (ou WebView dedicada, se F0 exigir)│                   │
│   └─ Yjs + y-webrtc + y-indexeddb (salas e histórico)        │                   │
└──────────────────────────────────────────────────────────────┼───────────────────┘
                                                               ▼
┌────────────────────────────── Núcleo Rust ─────────────────────────────────────┐
│ comandos finos: projetos · imagens · exportação · agente · configuração         │
│ meutemplate-projeto · meutemplate-exportacao                                   │
│ Supervisor TeX (F2): fila · timeout · kill · logs · retry · limpeza             │
│ janela única · updater assinado · diálogos · deep-link (F2)                     │
└────────────┬──────────────────────────────────────┬────────────────────────────┘
             │                                      │
     pasta do usuário                    processo TeX separado (Tectonic/TeX Live)
     <id>/projeto.ndjson etc.            diretório temporário do job + cache
             │                                      │
             │                             rede apenas se o recurso pedir
             └────────── falha do TeX não toca a pasta do projeto ────────────────┘
```

O ponto central do diagrama é que **o compilador e o projeto ficam em compartimentos separados**: o TeX escreve num diretório de job; só um resultado bem-sucedido é promovido para o destino. O serviço de compilação é a única porta da UI para os dois motores (Worker BusyTeX e supervisor nativo), e por isso fila, cancelamento, timeout, retry e logs têm um contrato só — detalhados no item 6.7.

```text
                 frontend/ (Svelte + TS)
         ┌───────────────┴────────────────┐
   build web                        build desktop
   Vite @app/plataforma → HTTP      Vite @app/plataforma → invoke
        │                                   │
   backend/serve.py                 Tauri 2 + crates Rust
        │                                   │
   site (Railway)                    instaladores assinados

crates Rust puras (F3, quando medidas):
   nativo → Tauri        wasm-bindgen → chunk opcional no Vite (web)
   o mesmo código de regra; um alvo não substitui o outro sem teste de paridade
```

### 8.2 Estrutura de pastas proposta

```text
.
├── apps/
│   └── desktop/
│       ├── package.json            # scripts de build/empacotamento do desktop
│       └── src-tauri/
│           ├── Cargo.toml
│           ├── tauri.conf.json
│           ├── capabilities/default.json
│           ├── icons/
│           ├── resources/          # gerado no build: classes, fontes, manifesto, BusyTeX usado
│           └── src/
│               ├── main.rs
│               └── comandos/       # projetos, imagens, exportar, agente, config, tex
├── crates/
│   ├── meutemplate-projeto/        # armazém, revisão, backup, imagens, agente (sem Tauri)
│   ├── meutemplate-exportacao/     # ZIP de exportação + recursos empacotados
│   ├── meutemplate-tex/            # F2: supervisor e limites do TeX nativo
│   ├── meutemplate-wasm/           # F3: fachada wasm-bindgen, só o núcleo compartilhado
│   └── meutemplate-cli/            # F3 opcional: validação/exportação sem interface
├── Cargo.toml                      # workspace
├── frontend/
│   ├── src/plataforma/             # contrato + implementações web/tauri (novo)
│   ├── src/ui/armazem.mts          # existente; recebe a implementação desktop
│   ├── src/latex/                  # parser, ZIP e importação (inalterados no F1)
│   ├── public/busytex/             # acervo; o desktop empacota só o subconjunto usado
│   └── ...                         # restante inalterado
├── contracts/                      # capabilities.json; possível allowlist de arquivos do agente
└── docs/arquitetura/APP-DESKTOP-RUST.md
```

Notas de estrutura:

- **Um frontend só.** Nada é copiado para `apps/desktop`; o Tauri aponta para `frontend/dist`. A única diferença de build é o alias `@app/plataforma` (e, na F3, o chunk WASM).
- `resources/` é **gerado** no build a partir de `referencia/`, `frontend/fonts/`, `frontend/exportacao-latex.json` e do subconjunto do BusyTeX. Não é uma cópia versionada desses arquivos; os testes conferem a lista e os hashes.
- Os testes existentes de Rust ficam junto dos crates (`cargo test`); os testes de frontend continuam onde estão. Python e Vite continuam sendo os donos do build web.
- O `protocolo` de compilação (estado do job, progresso, logs, cancelar) é um contrato de interface, não uma implementação: o BusyTeX o cumpre no lado JS e o TeX nativo no lado Rust (item 8.3).

**Impacto previsto nos arquivos existentes** (implementação futura; nada disso é alterado agora):

- `frontend/vite.config.js`: ganha o alias `@app/plataforma` por alvo, sem mudar o proxy da web.
- `frontend/src/ui/armazem.mts`, `frontend/src/ui/persistencia.mts` e `frontend/svelte/src/services/*`: passam a falar com a fachada; as duas camadas HTTP precisam ser unificadas o suficiente para o desktop não ser implementado duas vezes.
- `frontend/src/app/imagens.ts` e os serviços de exportação: chamadas de imagem/exportação via adaptador, preservando as regras de hash, tamanho e formato.
- `frontend/src/app/colaboracao.ts`: configuração de sinalizador/ICE vem do adaptador, não de `/api/config`; o resto do protocolo de sala não muda.
- `frontend/preparar-busytex.mjs` e scripts de build: staging do subconjunto de assets para `resources/` do desktop, sem alterar os assets servidos à web.
- `backend/serve.py`: nenhuma mudança funcional obrigatória. Se a allowlist do agente for compartilhada, ela sai para um contrato com testes dos dois lados.

### 8.3 Adaptador de plataforma e contratos

O Tauri não deve ser detectado espalhado pela UI (`window.__TAURI__` em componentes, por exemplo). O padrão já usado para a fronteira aberto × fechado — o alias `@app/enterprise` resolvido pelo Vite — serve para a plataforma: `@app/plataforma` aponta para a implementação web no build web e para a implementação Tauri no build desktop. Assim o bundle web não carrega `@tauri-apps/api` e o código de UI não tem `if (desktop)`.

Superfície mínima do contrato:

```ts
// Esboço; nomes e tipos finais saem do contrato com os comandos Rust.
export interface Plataforma {
  projetos: Armazem;                       // listar, ler, criar, gravar, renomear, excluir, carimbo
  imagens: { guardar(bytes: Uint8Array, tipo: string): Promise<string>; ler(nome: string): Promise<Uint8Array> };
  exportar: { pacote(pedido: PedidoExportacao): Promise<Uint8Array> };
  agente: { gravar(arquivos: Record<string, string>): Promise<number> };
  compilar: ServicoCompilacao;            // iniciar, cancelar, estado, tentarDeNovo, logs
  config: { sinalizacao(): Promise<{ url: string; iceServers: RTCIceServer[] }> };
}
```

Regras:

- **`Armazem` continua sendo a costura.** O desktop é mais uma implementação (tipo próprio ou uma implementação de pasta), com o mesmo layout, a mesma revisão e os mesmos códigos de erro. A UI existente continua funcionando; o que muda é quem responde.
- **Unificar antes de duplicar.** Hoje há duas camadas que falam HTTP: `frontend/src/ui/persistencia.mts` (legado) e `frontend/svelte/src/services/*` (projeto/exportação). O adaptador desktop não pode ser implementado duas vezes. Antes/durante o F1, as duas precisam passar pela mesma fachada; caso contrário, uma delas "só funciona na web" e o bug aparece no instalador.
- **Capacidades, não detecção de navegador.** `suportaPastaLocal()` é falso no webview e isso é esperado. A UI pergunta à plataforma o que está disponível (pasta nativa, compilar nativo, PDF, atualização) e esconde/rotula o que não está. A ausência de um motor não pode ser um botão que falha depois.
- **Erros equivalentes.** `ErroArmazem`/status 409 continuam sendo o contrato de conflito; falhas de compilação agregam um estado e um log próprios, sem vazar detalhes do Rust para a UI. O erro precisa dizer o que fazer (corrigir o LaTeX, reparar componente, tentar de novo, cancelar).
- **Tipos gerados, sem duplicação manual.** Os tipos de entrada/saída dos comandos saem de `serde` + `ts-rs`/`specta` (ou de um contrato JSON com teste) e são verificados no CI. O campo `tipo` do armazém e o formato NDJSON não podem divergir entre web, servidor e desktop.
- **Serviço de compilação como contrato próprio.** `iniciar(snapshot)` devolve `jobId` e emite progresso/estado; `cancelar(jobId)`; `estado(jobId)`; `logs(jobId)`; `tentarDeNovo(jobId)`. O serviço é dono da fila e do estado, e a UI apenas observa. No lado nativo, o supervisor Rust é dono do processo e dos logs; se o webview recarregar, a UI pergunta o estado atual em vez de supor que o job sumiu. No BusyTeX o dono é o Worker; morreu, recria-se.
- **Configuração de projeto.** A pasta-raiz e a última pasta aberta ficam em preferências; os projetos continuam em pasta visível. O adaptador não deve aceitar caminho arbitrário vindo do JavaScript: o Rust emite um identificador de raiz depois do diálogo e valida cada id.

### 8.4 Build, CI e como a web é derivada

| Alvo | Comando/artefato | Precisa de Rust no build? |
|---|---|---|
| Web (atual) | `npm run build` em `frontend/` + `backend/serve.py`; deploy Railway sem mudança de arquitetura | Não (até a F3) |
| Desktop | Vite com `VITE_ALVO=desktop` e alias `@app/plataforma` → `tauri build` → instaladores por SO | Sim |
| WASM (F3) | `cargo`/`wasm-pack` → chunk opcional importado pelo Vite; se falhar ou não existir, cai no TS | Sim, em job separado |

- **Nenhum fork do frontend.** O build desktop é o mesmo `frontend/dist` com outro alias; os testes de CSS/orçamento continuam valendo para os dois. Se uma mudança de UI precisa de CSS novo, ele entra nas camadas aprovadas — não num CSS exclusivo do desktop.
- **Recursos empacotados com allowlist.** O build desktop copia para `resources/` o subconjunto usado do BusyTeX, os arquivos de `referencia/` e `frontend/fonts/` que o manifesto pede, e verifica os hashes. O `dist` da web continua com 1,2 GB; o instalador desktop não. O cache do BusyTeX (service worker) não é pressuposto no desktop: os assets vão no pacote (ou num pacote opcional) e são lidos do disco.
- **Pacote TeX:** decisão de produto (item 12) entre vir junto do instalador para importação offline desde a primeira execução ou ser um pacote opcional baixado/instalado depois. Em qualquer caso, a versão do pacote TeX é versionada e atualizada separadamente do app; a falha de atualização do pacote não quebra o editor.
- **CI por sistema.** `cargo test`/`clippy` + testes do frontend + build/empacotamento em runners Windows, macOS e Linux; macOS não é cross-compilado; Linux precisa das dependências WebKitGTK. Publicar instaladores assinados e manifesto de atualização assinado. Fixar Tauri 2.x, CLI, `wasm-pack`/`wasm-bindgen` e Rust com `Cargo.lock`/lockfiles.
- **F3 sem obrigar todo o time a Rust.** O build web padrão não deve passar a exigir toolchain Rust. O chunk WASM é gerado em job próprio no CI (mesmo commit), publicado como parte do artefato web com hash; o desenvolvimento local sem Rust continua usando o caminho TS. Assim a "derivação para a internet" é reprodutível e não adiciona fricção a quem só mexe na interface.
- **Atualização e versão.** Versão do app e versão do formato do projeto são independentes. Uma atualização não pode reescrever o NDJSON num formato que a versão anterior não lê; testes com projetos antigos fazem parte da release. A atualização usa os artefatos assinados do Tauri e preserva dados/cache; um canal estável é padrão; sem upgrade forçado em rede medida.
- **O que a web ganha:** o mesmo frontend, os mesmos formatos e, quando a F3 mostrar ganho, o mesmo núcleo em WASM. A web não passa a depender do Rust para funcionar; a cooperação é opcional por feature flag e o fallback TS permanece.
- **O que a web não ganha com este projeto:** contas, nuvem ou sync central. O `serve.py` no Railway continua sendo o backend self-host; mudanças lá só se forem para compartilhar contratos (por exemplo, a allowlist do agente) e com testes dos dois lados.

### 8.5 Testes

| Camada | O que testar |
|---|---|
| Rust: armazém | CRUD, revisão SHA-256 idêntica aos vetores do servidor, backup, conflito, carimbo, normalização de id, nomes reservados do Windows, travessia de caminho/links, escrita atômica, concorrência, imagem/hash/extensão, órfãs, allowlist do agente. Fixtures compartilhados com Python/TS. |
| Contrato/paridade | Para os mesmos fixtures, o desktop produz/interpreta os mesmos arquivos que o `serve.py`: layout, revisão, ZIP de exportação (classes, adaptadores, fontes, imagens), `.tex`/`.bib` idênticos. Teste também a ida e volta de uma pasta de projeto entre web e desktop. |
| Frontend | Testes Node atuais, build, guardas de CSS, `verificar-fronteira`; testes do adaptador contra um transporte falso; nenhuma regressão no modo web (servidor e pasta). |
| Desktop E2E | Abrir/criar/salvar/reabrir/renomear/excluir em cada SO; conflito com alteração externa; offline; importação de ZIP; exportação e impressão; instalação a partir do artefato. Usar WebDriver onde houver suporte e roteiro automatizado/manual por SO onde não houver. |
| LaTeX: importação | Os três ZIPs de referência (alguns com biblatex/biber), resultado comparável ao web; `capture.lua` produz `arvore.json` válido; caminho simplificado; impacto dos trabalhos irmãos em `compilar.js`/parser é revalidado antes do release. |
| LaTeX: nativo (F2) | Matriz dos 12 perfis (6 XeLaTeX, 6 pdfLaTeX); Tectonic só nos perfis declarados; PDF gerado, tempo, cache; sem rede com cache pré-aquecido; diferença de layout documentada. |
| **Falhas de compilação** | Injeção de falha, com projeto e hash antes/depois: LaTeX inválido; laço infinito/timeout; worker que morre/termina; `throw` na inicialização do worker; OOM/crash do WebView de compilação quando houver isolamento dedicado; sidecar ausente; sidecar morto no meio (kill); cache corrompido; pacote ausente offline; asset com hash divergente; disco cheio/teto de saída; cancelamento; dois jobs na fila; retry; fechar o app no meio; `arvore.json` inválido. Verificar: UI responde, projeto está byte a byte igual, nenhum artefato parcial substitui o anterior, log/diagnóstico existe, temporários são limpos, fila continua, retry/fallback (simplificado ou `.tex`) funciona. |
| Colaboração | Desktop + Chromium na mesma sala (LAN e STUN/TURN); ir e voltar da rede; edições offline convergem; sair da sala grava o arquivo; reiniciar dentro da sala recupera/retoma; histórico e pacotes `.artbook`; limite de participantes. |
| Segurança | ZIP com travessia/bomba, imagem inválida, NDJSON corrompido, compilação que tenta shell escape/ler arquivos fora do diretório, assinatura de atualização inválida, asset com hash errado, CSP com origens externas. |
| Atualização | Instalar atualização assinada; rejeitar manifesto/artefato adulterado; preservar projetos e cache; continuar offline; rollback/reinstalação. |
| Tamanho/desempenho | Tempo de abertura, CRUD, importação, memória; tamanho dos instaladores e do pacote TeX; orçamento no CI (alertar quando passar). |
| Acessibilidade | Navegação por teclado, foco, diálogos, menu, leitor de tela nos fluxos de projeto e erro de compilação. |
| Licenças | `cargo-deny`/`cargo-about`, auditoria das dependências npm e do BusyTeX/TeX Live; textos presentes no instalador e na tela "sobre"; `NOTICE` atualizado e auditado. |

---

## 9. Plano de implementação em fases

As fases são sequenciais no fechamento, mas a F0 e a F1 podem começar enquanto os trabalhos irmãos (redução de passagens do LuaTeX, parser multithread, LaTeX→HTML/CSS) evoluem. Os critérios de aceite detalhados estão no item 10.

### 9.1 F0 — Prova de viabilidade e decisão de shell

**Objetivo:** responder com evidência, não com opinião, se o Tauri 2 serve e qual o custo real do TeX. Nenhum código de produção do editor deve depender desta fase.

**Atividades:**

- Esqueleto Tauri 2 carregando o `frontend/dist` atual, sem Python, nos três SOs; abrir uma pasta de projeto e salvar com o mesmo layout/revisão.
- Importar os três ZIPs de referência rodando BusyTeX no webview, com os assets usados empacotados (não o `dist` de 1,2 GB); medir tempo/memória contra o Chromium e exercitar cancelamento/timeout do Worker.
- Provocar OOM/crash do Worker/renderer do BusyTeX e decidir se a compilação precisa de WebView dedicada para não derrubar o editor; registrar o resultado.
- Testar `window.print()` nos três webviews, inclusive o CSS de impressão.
- Criar uma sala e entrar com um segundo par no Chromium (e vice-versa) em cada SO; registrar o resultado de WebRTC/voz no Linux e a dependência de GStreamer.
- Medir instalador sem/com BusyTeX, sem/com WebView2 offline no Windows, e tempo de inicialização; medir o limite do arquivo de update.
- Verificar `Worker` + `importScripts`, MIME de `.wasm`, ausência de service worker, CSP e fontes.

**Saída:** curto relatório de medições + decisão registrada: Tauri 2 ou Electron; pacote TeX junto ou opcional; suporte ou não a Windows 10/Linux conforme matriz.

**Portão:** se WebRTC/voz em Linux for requisito do MVP e falhar, ou se impressão/importação forem inviáveis no webview, escolher Electron antes de começar o F1 (item 3.2). Um resultado negativo bem documentado vale mais que insistir.

### 9.2 F1 — MVP local (offline, sem Python, sem TeX nativo)

**Escopo:**

- Adaptador `@app/plataforma`, `Armazem` desktop e comandos Rust; unificação mínima das camadas de serviço que falam HTTP.
- Projetos: criar, abrir, listar, renomear, excluir, autosave, backup, conflito, carimbo, recentes, abrir pasta copiada.
- Imagens, arquivos do agente, configurações e diretório de dados.
- Importação ZIP LaTeX com BusyTeX empacotado (subconjunto), parser em Worker; simplificado como fallback; **resiliência do BusyTeX** (item 6.7), com WebView dedicada de compilação se a F0 mostrar que o Worker não isola o processo.
- Exportação `.tex`/`.bib`/ZIP (classes/adaptadores/fontes/imagens) e impressão testada; abrir arquivo no SO.
- Serviço de compilação com fila, cancelamento, timeout, logs e diagnóstico; tela de diagnóstico.
- Instaladores por SO e assinatura conforme decisão; verificação de atualização preparada, ativação na F2 se a infraestrutura de assinatura não estiver pronta.

**Fora do F1:** Tectonic/PDF, colaboração no desktop (se o F0 não tiver aprovado WebRTC em todos os SOs; a UI deve esconder ou avisar), deep-link, TeX Live do sistema e qualquer nuvem/conta.

**Critério de saída:** itens do F1 no item 10, incluindo os testes de falha do BusyTeX e a ausência de Python/servidor HTTP no instalador.

### 9.3 F2 — LaTeX nativo, colaboração e atualização

**Escopo:**

- Tectonic em processo separado, com supervisor, fila, limites, logs, retry e diretório de job; matriz de perfis; cache pré-aquecido/offline; UI de PDF com aviso de que é saída LaTeX.
- Detecção opcional de TeX Live do sistema (só se a demanda justificar), sem shell escape.
- Colaboração desktop: configuração de sinalizador/ICE, convite, criação/entrada de sala, offline, reconexão, saída que grava, histórico/versões, pacotes `.artbook`; fechar a lacuna de durabilidade do item 7.3.
- Atualização assinada e verificada; assinatura/notarização dos instaladores; deep-link de convite; canais de release.
- **Resiliência do TeX nativo** (item 6.7) e testes de injeção de falha.

**Critério de saída:** itens do F2 no item 10; em especial, nenhuma falha do sidecar/timeout/cache derruba a UI ou altera o projeto.

### 9.4 F3 — Núcleo Rust compartilhado via WASM (condicional)

**Gatilho:** medir o parser em documentos reais e provar que ele passou a ser gargalo (ou que uma CLI/servidor precisa dele sem JS). Sem essa prova, a F3 não começa.

**Escopo, se aprovado:** extrair o parser para crate pura, fachada `wasm-bindgen` (target web), build no CI, carregamento lazy no Vite, feature flag com fallback TS, corpus de ouro comparando com o TypeScript, orçamento de tamanho e testes em todas as plataformas. Opcionalmente, um codec NDJSON ou uma CLI de validação — sempre aposentando uma implementação antiga (TS ou Python) por vez, nunca mantendo três.

**Critério de saída:** mesmo resultado no corpus; nenhuma regressão de comportamento; fallback TS intacto; ganho medido que justifique o custo; caso contrário, registrar "permanece em TS" e encerrar a frente.

### 9.5 F4 — opcional (depois do produto instalável)

- Sinalizador local em LAN para salas sem internet (protocolo do y-webrtc; Rust).
- `yrs` em ferramentas headless (validação/mesclagem de `.artbook`, CLI), se houver necessidade real.
- Avaliar o `latexml-oxide` como backend opcional **read-only** de alta fidelidade (importação/leitura em HTML5+MathML), em paralelo ao parser próprio e ao BusyTeX; primeiro nativo no desktop, WASM só se/quando existir. Não substitui edição, paginação ou round-trip (ver pesquisa irmã).
- Experimentos de layout nativo/headless ou visualizador fora do app; qualquer um exige novo desenho e não é pressuposto deste documento.

---

## 10. Critérios de aceite

### 10.1 F0

- [ ] Tauri 2 carrega o `frontend/dist` atual offline nos três SOs da matriz.
- [ ] Projeto criado/salvo pelo desktop tem o mesmo layout e a mesma revisão do servidor; reabre após reiniciar.
- [ ] BusyTeX importa os três ZIPs de referência no webview; tempos, memória e taxa de sucesso registrados contra o Chromium; cancelamento e timeout do Worker funcionam num protótipo.
- [ ] Convite de sala desktop ↔ Chromium testado nos três SOs (ou falha registrada com a decisão de trocar para Electron).
- [ ] `window.print()` testado em cada webview, com resultado registrado.
- [ ] OOM/crash forçado do Worker/renderer do BusyTeX testado; decisão sobre WebView dedicada (ou risco residual assumido) registrada.
- [ ] Tamanhos dos instaladores, pacote TeX, startup e update medidos.
- [ ] Decisão escrita: shell, pacote TeX junto/opcional, matriz de SOs.

### 10.2 F1 (MVP)

- [ ] Instalador abre sem Python, Node ou servidor HTTP; nenhuma chamada de rede é necessária para abrir, editar, salvar, importar (acervo empacotado), exportar ou imprimir.
- [ ] CRUD, autosave, backup, conflito e carimbo com o mesmo comportamento do servidor; IDs e revisões compatíveis nos fixtures.
- [ ] Pasta de projeto produzida no desktop abre na web (e vice-versa); `.tex`/`.bib` exportados são iguais.
- [ ] Importação ZIP: resultado comparável ao web nos três ZIPs de referência; `arvore.json` válido; caminho simplificado disponível; assets conferidos por hash.
- [ ] **Falhas de compilação:** para LaTeX inválido, timeout/laço, worker morto, worker com erro na inicialização, OOM/crash do WebView de compilação (com a WebView dedicada, quando exigida), asset ausente/hash errado, cancelamento e fechamento do app: a UI continua responsiva, o projeto permanece byte a byte igual, nenhum artefato parcial é promovido, o log/diagnóstico é gravado, temporários são limpos, e retry/importação simplificada funcionam depois.
- [ ] Exportação ZIP contém classe/adaptadores/fontes/imagens do perfil, igual ao servidor nos fixtures; arquivos do agente gravados com allowlist.
- [ ] Serviço de compilação com fila, um job pesado por vez, progresso, cancelamento, estado e logs visíveis; limite de tempo configurado.
- [ ] Impressão testada; se algum SO não abrir o diálogo, o fallback está implementado e documentado.
- [ ] Build web, testes atuais, guardas de CSS e `verificar-fronteira` continuam passando sem regressão; `Cargo.lock` e lockfiles pinados.
- [ ] Sem telemetria; recursos que usam rede (atualização, nuvem, tradução, DOI, TikZ remoto) aparecem como opt-in e não quebram o modo offline.
- [ ] Tamanho do instalador e do pacote TeX dentro do orçamento acordado no F0; assinatura/notarização no estado previsto para a fase.
- [ ] Teclado, foco, menu, leitor de tela e tema do sistema funcionando nos fluxos de projeto e erro de compilação.

### 10.3 F2

- [ ] Tectonic gera PDF nos perfis declarados; perfis não suportados têm mensagem clara e continuam com `.tex`/impressão; saída LaTeX marcada como diferente da impressão do editor.
- [ ] Cache e pacotes do Tectonic funcionam offline depois de pré-aquecidos; falta de pacote/rede tem mensagem acionável.
- [ ] **Falhas do TeX nativo:** binário ausente/corrompido, processo morto (kill), timeout, cache corrompido, disco cheio/teto de saída e retry: supervisor detecta, encerra a árvore de processos, preserva o projeto e o PDF anterior, grava log e mantém a UI responsiva; a fila continua.
- [ ] Colaboração desktop ↔ web na mesma sala com STUN/TURN; edições offline convergem; sair da sala grava o arquivo; reiniciar dentro da sala permite retomar/recuperar; histórico e pacotes `.artbook` funcionam.
- [ ] Atualização assinada instala; artefato/manifesto adulterado é rejeitado; atualização não perde projetos/cache; o app funciona offline durante todo o processo.
- [ ] Instaladores assinados/notarizados conforme os SOs; chaves de atualização protegidas no CI.
- [ ] Metas de desempenho do item 2.2 medidas e registradas.

### 10.4 F3

- [ ] Só avança com benchmark que mostre gargalo; parser Rust == parser TS no corpus de ouro (incluindo os fixtures atuais).
- [ ] Caminho TS permanece como fallback; build web padrão continua sem exigir Rust; WASM lazy e dentro do orçamento de tamanho.
- [ ] Resultado negativo (não portar) é aceito como entrega — não vira dívida técnica.

### 10.5 Definição de pronto (qualquer release)

- [ ] Testes da camada afetada verdes; testes de regressão da web verdes; instalação limpa e atualização testadas.
- [ ] Auditoria de licenças (`cargo-deny`, npm, BusyTeX/TeX Live) e `NOTICE` atualizados; textos de licença no instalador.
- [ ] Documentação de uso, suporte e diagnóstico atualizada; sem telemetria; fonte correspondente disponível para a versão publicada.

---

## 11. Riscos, licenças e segurança

### 11.1 Riscos

| Risco | Efeito | Mitigação | Onde |
|---|---|---|---|
| Diferença de webview (CSS, fontes, impressão, APIs) | Aparência/impressão divergem; recursos quebram só no desktop | Medir na F0 nos três SOs; manter testes de CSS/orçamento; evitar CSS específico de webview; fallback Electron | 3.2, 6.5 |
| WebRTC/voz no Linux depender do WebKitGTK/GStreamer | Colaboração/voz indisponível em Linux | Matriz explícita de SOs; teste F0; se for requisito do MVP, trocar para Electron | 3.2, 7.2 |
| BusyTeX lento ou instável em WKWebView/WebKitGTK | Importação inutilizável ou demorada | Medir F0; Worker isolado; timeout/reset (6.7); fallback simplificado; Electron ou compilação opcional em nuvem como último recurso | 6.3, 6.7 |
| OOM/crash do renderer do WebView durante a compilação BusyTeX | O editor inteiro pode cair se o Worker dividir o processo do WebView | WebView dedicada de compilação quando a F0 exigir; autosave/backup; teste forçado; se não houver isolamento, risco residual explícito | 6.7, 10.1, 10.2 |
| Tectonic é XeTeX e não roda `capture.lua`; perfis `pdflatex` | Prometer PDF onde ele não sai ou layout diferente | Recurso separado; matriz dos 12 perfis; não anunciar os que falham; TeX Live do sistema só como opção | 6.3, 6.4 |
| **Falha de compilação** (erro de LaTeX, worker/sidecar que morre, timeout, crash) | UI travada, trabalho perdido, PDF/arquivo corrompido | Isolamento, fila e supervisor, timeout, diretório de job, artefatos atômicos, logs, retry; testes de injeção de falha | 6.7, 8.5, 10.2, 10.3 |
| Distribuição de assets (1,2 GB hoje) | Instalador/atualização gigantes, falha de instalação offline | Allowlist + hash; base sem TeX; pacote TeX separado e versionado; orçamento no CI | 1.6, 8.4 |
| Deriva entre Python e Rust (regras, allowlist, exportação) | Recurso some ou arquivo sai diferente no desktop | Portar só o subconjunto local; fixtures e contratos compartilhados; testes de paridade; aposentar código antigo quando aplicável | 4, 8.5 |
| Sala só em IndexedDB e arquivo desatualizado ao fechar dentro dela | Perda de edições ou de histórico | Persistir a sala, materializar ao sair, instantâneo de segurança, exportar `.artbook`; testes de reinício | 7.3 |
| Assinatura, notarização e distribuição | SmartScreen/Gatekeeper, atualização rejeitada | Código assinado e notarizado; updater com assinatura; gerir chaves no CI; testar o pipeline cedo | 3.3, 8.4 |
| Conteúdo não confiável (LaTeX, ZIP, imagens) | Leitura de arquivos, consumo excessivo, execução inesperada | Capabilities mínimas; validação de caminho; sem shell escape; processo limitado; CSP; limites de entrada | 11.3 |
| Licenças e auditoria pendente | Distribuição não conforme | Auditoria do `NOTICE`; textos no app; `cargo-deny`; fonte do BusyTeX; licenças dos pacotes TeX | 11.2 |
| Complexidade de build (Rust, WASM, npm, Python) | CI lento/frágil, time sem toolchain | Build web sem Rust até a F3; versões pinadas; builds nativos por SO; job WASM separado; cache | 8.4 |
| Cobertura offline de pacotes LaTeX | Importação falha sem rede para documentos que usam pacotes não empacotados | Acervo mini + suplementos; simplificado; mensagem clara; download com consentimento como opção; corpus de teste | 6.2, 6.3 |
| Fronteira open core e privacidade | Contas/planos vazam para o aberto, ou chamada escondida ao site | Nuvem fora do escopo; capacidades; nada de plano no cliente; sem telemetria; `verificar-fronteira` | 7.5 |
| Conflito de arquivos / duas instâncias | Sobrescrita silenciosa | Janela única; revisão e conflito; backup; aviso de edição fora do editor; sala como único modo concorrente | 1.2, 7.3 |
| Recursos pesados simultâneos (TeX + BusyTeX + sala) | Memória/disco, UI lenta | Fila com um job pesado por vez; cancelamento; limites; liberar worker após inatividade | 6.7 |

### 11.2 Licenças

- **Projeto:** AGPL-3.0-or-later (ver `LICENSE` e `NOTICE`). Distribuir o instalador é distribuir a obra; o fonte correspondente à versão publicada precisa estar disponível, incluindo alterações em peças AGPL. O texto do `NOTICE` já registra que a auditoria de terceiros está pendente — publicar o desktop sem concluí-la não é aceitável.
- **Shell:** Tauri é MIT/Apache-2.0; Electron é MIT; os plugins Tauri também são licenciados de forma permissiva. Mesmo licença permissiva não elimina a obrigação de aviso e de incluir textos. Wails não é usado.
- **Tectonic:** MIT segundo o [site oficial](https://tectonic-typesetting.github.io/en-US/), derivado do XeTeX e do TeX Live. As bibliotecas de terceiros e os arquivos de bundle baixados/redistribuídos têm licenças próprias (LPPL, GPL, OFL etc.); pré-aquecer o cache para distribuir é redistribuir esses arquivos e exige avisos. Não embutir o TeX Live completo evita o pior caso, não a obrigação.
- **BusyTeX/TeXlyre-BusyTeX:** AGPL-3.0 ([README do build](https://github.com/TeXlyre/texlyre-busytex-build)), compatível com a licença do projeto. As modificações locais (`compilar.js`, `capture.lua`, `suplementos.js`) já estão no repositório público; o binário do desktop precisa corresponder a esse fonte. Os dados do TeX Live 2026 empacotados têm licenças variadas e precisam de inventário.
- **Dependências do editor:** Yjs/y-webrtc/y-indexeddb, `yrs`, MathLive, Plotly/mathjs/nerdamer, SortableJS, Bergamot, Bootstrap Icons, fontes Hanken Grotesk (OFL) e classes institucionais (`referencia/classes/*/LEIA-ME.md`; ita.cls GPL-2.0+, USPSC LPPL 1.3+) estão documentados no `NOTICE`; a auditoria pendente continua como portão. O desktop não adiciona uma licença nova incompatível se ficar em Tauri + crates permissivos + Tectonic MIT + BusyTeX AGPL; qualquer outro crate entra na revisão.
- **Ferramentas de verificação:** `cargo-deny`/`cargo-about` para crates; auditoria npm; verificação dos arquivos vendorizados; tela "sobre" com licenças e link para o fonte da versão. O nome e a marca não são licenciados (`TRADEMARK.md`).

### 11.3 Segurança e privacidade

- **Superfície mínima:** capabilities do Tauri só para os plugins necessários (diálogo, updater, opener, janela única, deep-link), comandos próprios para projetos/imagens/exportação/TeX. Nada de `shell` genérico nem de filesystem amplo. O app carrega apenas assets locais; não deve navegar para um site arbitrário dentro da janela.
- **Caminhos:** raiz escolhida pelo usuário vira um identificador; comandos recebem id de projeto, nunca caminho livre; validação de `..`, separadores, links simbólicos, canonicalização e nomes reservados do Windows. O mesmo vale para escrita de arquivos do agente: allowlist fixa, sem escape por subdiretório.
- **Compilação:** Worker/processo com limite de tempo/memória/saída; diretório de trabalho temporário; shell escape desligado; sem rede por acidente (o download de bundle Tectonic é uma ação explícita); sem executar TeX na thread principal nem dentro do processo principal na primeira versão. Logs podem conter texto do documento: ficam locais, com retenção limitada, e só saem por ação do usuário.
- **Entradas não confiáveis:** ZIP com limite de tamanho/número de arquivos e proteção contra travessia; imagens só PNG/JPEG (conversão no cliente), 40 MB; NDJSON corrompido é erro tratado, não crash; assets do BusyTeX/tectônicos verificados por hash; atualização só com assinatura válida e chave pública no binário.
- **Privacidade:** sem telemetria; o conteúdo não é enviado ao abrir, salvar ou compilar localmente. Atualização é sob demanda. Em colaboração, o sinalizador continua vendo tópico/IP e não o documento; o convite é aleatório; não usar o servidor público padrão do y-webrtc. Nada de proxy escondido para o site público.
- **CSP:** restritiva, com `wasm-unsafe-eval`; origens de rede só as necessárias ao que o usuário ativou; links externos vão para o navegador via opener. Revisar a CSP a cada recurso online novo (TikZ remoto, DOI, tradução, nuvem).

### 11.4 Dados e recuperação

- **Formato é contrato:** NDJSON v4, `.artbook` e layout de pasta não mudam por causa do desktop. Atualização do app não migra silenciosamente projeto; testes com projetos antigos e com o servidor são parte da release.
- **Integridade:** escrita atômica, `.backup` a cada gravação, revisão SHA-256, carimbo para alteração externa, conflito explícito. Imagens por hash e limpeza de órfãs só quando pedida.
- **Sem exclusão silenciosa:** excluir projeto pede confirmação; excluir imagem/limpar órfãs respeita uso; lixeira/fase de recuperação é decisão de produto (não no MVP).
- **Duas instâncias / dois programas:** janela única e conflito de revisão evitam sobrescrita. Edição simultânea real só em sala colaborativa; NDJSON não se une como CRDT.
- **Histórico fora do projeto:** IndexedDB é da origem do app e pode ser limpo pelo SO; projetos continuam. Exportar `.artbook`/versões é o caminho para levar histórico; a F2 decide se o desktop guarda histórico na pasta do projeto.

---

## 12. Decisões em aberto

| # | Decisão | Opções | Quando |
|---|---|---|---|
| 1 | Shell final | Tauri 2 (recomendado) ou Electron; depende da F0 | F0 |
| 2 | Suporte a Windows 10 e WebView2 offline | Só Windows 11; Windows 10 com bootstrapper (precisa de rede) ou com runtime offline (+~127 MB) | F0 |
| 3 | Acervo TeX junto do instalador? | BusyTeX mini+biber incluído (offline desde o início) ou pacote opcional baixado/instalado; uma base pequena + pacote | F0/F1 |
| 4 | Estratégia de PDF nativo | Tectonic só nos perfis que passarem; TeX Live do sistema; ambos; lado de nenhum (só `.tex`/impressão) | F1/F2 |
| 5 | Sinalizador padrão no desktop | Vazio (usuário configura); URL pública do projeto com opt-in; campo sugerido | F1/F2 |
| 6 | Durabilidade da sala | Persistir convite/sala + instantâneo de segurança; materializar no fecho; ambas | F2 |
| 7 | Unificação das camadas HTTP legadas | Fazer antes do adaptador; manter interface e adaptar as duas (dívida) | F1 |
| 8 | Local do histórico/versões no desktop | Manter IndexedDB (paridade); mover para pasta do projeto/Armazém Rust; opção por projeto | F2/F3 |
| 9 | Contrato da allowlist do agente | Manter no `serve.py` e duplicar; mover a lista para `contracts/` e testar os dois lados | F1 |
| 10 | Atualização e assinatura | Provedor/chaves, canal (estável), frequência de checagem, política de suporte a versões antigas | F1/F2 |
| 11 | Gatilho da F3 | Qual benchmark de parser/documento justifica WASM; qual ganho mínimo | F3 |
| 12 | Nuvem no desktop | Fora do produto aberto; integração futura por capacidade e configuração | depois do F2 |
| 13 | Backend read-only de alta fidelidade | Avaliar `latexml-oxide` como caminho opcional de importação/leitura, mantendo parser + BusyTeX como caminho editável e de paginação; quando e em qual fase | F4 |

---

## 13. Fontes externas consultadas

- Tauri: [o que é](https://v2.tauri.app/start/), [versões de webview](https://v2.tauri.app/reference/webview-versions/), [capabilities](https://v2.tauri.app/security/capabilities/), [headers HTTP](https://v2.tauri.app/security/http-headers/), [updater](https://v2.tauri.app/plugin/updater/), [sidecar](https://v2.tauri.app/develop/sidecar/), [chamar Rust](https://v2.tauri.app/develop/calling-rust/), [instalador Windows](https://v2.tauri.app/distribute/windows-installer/), [assinatura macOS](https://v2.tauri.app/distribute/sign/macos/), [diálogo](https://v2.tauri.app/plugin/dialog/), [opener](https://v2.tauri.app/plugin/opener/), [janela única](https://v2.tauri.app/plugin/single-instance/), [deep-link](https://v2.tauri.app/plugin/deep-linking/), [tamanho de um app mínimo](https://tauri.app/).
- Electron: [repositório e plataformas](https://github.com/electron/electron), [documentação de atualização](https://www.electronjs.org/docs/latest/tutorial/updates).
- Wails: [repositório; v3 estável](https://github.com/wailsapp/wails).
- Tectonic: [site oficial (XeTeX, download de pacotes, MIT)](https://tectonic-typesetting.github.io/en-US/), [crate](https://docs.rs/tectonic/), [repositório](https://github.com/tectonic-typesetting/tectonic), [cache de bundles](https://docs.rs/tectonic_bundles/0.3.0/tectonic_bundles/cache/struct.Cache.html).
- TeXlyre-BusyTeX: [build e licença AGPL-3.0](https://github.com/TeXlyre/texlyre-busytex-build).
- y-crdt/yrs: [compatibilidade binária com Yjs](https://github.com/y-crdt/y-crdt).
- WebKitGTK/WebRTC: [notas da 2.37.1](https://www.webkitgtk.org/releases/webkitgtk-2.37.1.tar.xz.news), [notas da 2.40.1](https://www.webkitgtk.org/2023/04/20/webkitgtk2.40.1-released.html), [dependência de GStreamer/WebRTC em builds](https://lists.gnu.org/archive/html/help-guix/2026-03/msg00123.html).

Documentos internos correlatos: [PLANO-CRDT-HISTORICO-VERSOES.md](PLANO-CRDT-HISTORICO-VERSOES.md), [PARSER-LATEX-MULTITHREAD.md](PARSER-LATEX-MULTITHREAD.md), [PESQUISA-LATEX-NO-NAVEGADOR.md](PESQUISA-LATEX-NO-NAVEGADOR.md), [PESQUISA-LATEX-PARA-HTML-CSS.md](PESQUISA-LATEX-PARA-HTML-CSS.md), [PLANO-OPEN-CORE.md](PLANO-OPEN-CORE.md), [DEPLOY-RAILWAY.md](../../DEPLOY-RAILWAY.md) e [AGENTS.md](../../AGENTS.md).
