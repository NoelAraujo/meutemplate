# Pacotes LaTeX sob demanda no compilador do navegador

**Data da investigação:** 2026-12-19  
**Estado:** relatório técnico e prova de conceito; nenhuma alteração em código de produção.

## 1. Resumo executivo

O compilador do navegador usa um recorte mínimo do BusyTeX (`mini/`), derivado do pacote `texlive-extra`. O recorte foi semeado com um trace de 198 leituras do Tufte e mantém metadados de 23.883 arquivos; os arquivos não semeados continuam acessíveis pelo fallback lazy `/busytex/mini/file/<índice>`. O que não está no `texlive-extra` simplesmente não existe para o engine. Foi para cobrir essa fronteira que nasceu o catálogo manual de 209 arquivos e as heurísticas por regex de `suplementos.js` e `compilar.js`.

Os fatos confirmados nesta investigação:

- O UCD, na configuração de fonte padrão (`libertinus`), precisa de **44 arquivos únicos** que não estão no `mini`, no `texlive-extra` nem no `texlive-basic`: 31 fontes (7.956.632 bytes) e 13 arquivos de pacote/bibliografia/idioma (225.741 bytes), total **8.182.373 bytes**. O PoC baixou e usou exatamente esses 44 arquivos.
- O `texlive-basic` é um subconjunto do `texlive-extra` (0 arquivos exclusivos). O `texmfrepo.txt` é uma listagem de origem do ISO do TeX Live, não um índice de arquivos instalados nem um repositório de bytes. Os assets do pacote npm e o tarball de release não trazem o TeX Live completo.
- O engine BusyTeX já embarcado possui o resolver remoto de kpathsea (`KPSE_REMOTE`, `TEXLIVE_REMOTE_ENDPOINT`) e o `busytex_pipeline.js` já expõe um argumento `remote_endpoint` para `compile()`. O worker do app simplesmente passa o endpoint vazio (`''`). O endpoint público do TeXlyre serve os 44 arquivos do UCD, os arquivos do Tufte e os do UNIP.
- A prova de conceito, fora do repositório e sem o catálogo manual, compilou o **UCDThesis.tex** com **77 páginas** (PDF de 522.444 bytes), exit code 0, usando 44 arquivos remotos. Também compilou um documento sintético com fontes STIX Two e outro com o pacote Cochineal, ambos fora do catálogo e do bundle.
- Tudo isso é o mecanismo **remoto do próprio engine**. Ele não substitui o catálogo local como caminho offline: hoje o service worker só cacheia mesma origem (`/busytex` e `/tex-suplementos`), e o endpoint remoto responde com `cache-control: no-cache`.

**Recomendação:** tratar o resolver remoto do engine como o mecanismo de execução para pacotes fora do acervo local (alternativa **d**), dentro de uma estratégia **híbrida (e)**: ativar o endpoint atrás de configuração, manter o catálogo como fallback offline e, em seguida, colocar um proxy de mesma origem com cache e snapshot fixado. Detecção estática de `\documentclass`/`\usepackage`/fontes deve entrar como otimização de prefetch, não como a única fonte de verdade. Ampliar o catálogo manual (status quo) não escala; `texlive-basic` não acrescenta nada; um trace por projeto no servidor é útil para gerar corpus, mas não como caminho principal de compilação.

## 2. Método e limites

Foram inspecionados os scripts, manifests, workers, assets e resultados de profiling já existentes no repositório, além do código público do TeXlyre-BusyTeX e do servidor de pacotes. As medições de arquivos e tamanhos vieram dos próprios manifests e arquivos em disco. A prova de conceito rodou fora do repositório (`/tmp/poc-root`), servida por um HTTP local em porta separada, com o Chromium via Playwright, usando o engine `mini` sem modificação e chamando `engine.compile(..., remoteEndpoint, false)` diretamente; o catálogo manual e os extras de `compilar.js` foram deliberadamente desligados.

**Limites do PoC:** ele não usa os ganchos de captura (`captura.tex`, `capture.lua`, `arvore.json`), não usa o service worker e não copia todo o pré-processamento do worker de produção. Por isso os tempos do harness não são comparáveis aos do profiling, e a prova é sobre resolução/carregamento de arquivos e geração de PDF, não sobre a extração de páginas que o app faz. O UCD passou no motor com o ajuste de Biber que o próprio `compilar.js` já contém (gravação dos `.bib` no diretório de trabalho); sem esse ajuste o Biber não encontrava `FrontBackmatter/Bibliography.bib`.

## 3. Diagnóstico confirmado

### 3.1 O bundle atual e o que ele cobre

O [`build-busytex-mini.py`](../../frontend/scripts/build-busytex-mini.py) lê o manifest e os dados de `texlive-extra`, extrai apenas os caminhos presentes no [`busytex-mini-seed.txt`](../../frontend/scripts/busytex-mini-seed.txt) (198 linhas `read`, todas únicas, geradas a partir de uma compilação do Tufte) e remonta um `texlive-mini.js/.data`. Os metadados mantêm **todos os 23.883 caminhos** do extra; para cada caminho há um arquivo estático em `mini/file/<índice>`, servido pelo endpoint `/busytex/mini/file/<índice>`. O engine foi alterado para, ao encontrar um arquivo sem `at` no seed, requisitar esse índice de forma síncrona (`XMLHttpRequest`) antes de o kpathsea desistir.

| Componente | Conteúdo | Tamanho observado | Uso em runtime |
|---|---|---:|---|
| `texlive-extra.js` / `.data` | 23.883 arquivos | `.data`: 341.568.560 bytes | Fonte do mini; não é carregado pelo worker |
| `texlive-basic.js` / `.data` | 7.185 arquivos | `.data`: 92.785.062 bytes | Nenhum uso no código do app; 0 arquivos exclusivos em relação ao extra |
| `mini/texlive-mini.js` / `.data` | Seed de 198 arquivos + metadados dos 23.883 | `.data`: 42.868.226 bytes; Brotli: 13.447.612 bytes | Pack pré-carregado pelo worker |
| `mini/file/` | 23.883 arquivos extraídos | 521.791.361 bytes | Fallback lazy por índice |
| `mini/mini-files.json` | índice caminho → índice/start/end | 2.815.381 bytes | Apoio ao fallback |
| `public/tex-suplementos/` | 221 arquivos (209 no catálogo `catalogo/`) | 24.732.197 bytes no total; 24.489.976 no catálogo | Carregado por heurísticas de `suplementos.js`/`compilar.js` |

O worker [`compilar.js`](../../frontend/public/busytex/compilar.js) monta `packs = [url('mini/texlive-mini.js')]` e passa esse pack ao `BusytexPipeline` e a `engine.compile`; as chamadas de compilação usam `packs,'',false` — ou seja, **endpoint remoto vazio** (linhas 170 e 177 no estado observado). O `texlive-basic.data`, baixado por [`preparar-busytex.mjs`](../../frontend/preparar-busytex.mjs) conforme [`busytex-assets.json`](../../frontend/busytex-assets.json), não é referenciado pelo runtime. Além disso, `texlive-extra` é fonte, mas o runtime só usa o mini.

O `texmfrepo.txt` (17.643 entradas, 944 KB) lista `source/texmfrepo/archive`, `tlpkg`, `source` etc. É a listagem da árvore de origem do ISO do TeX Live 2026; não traz o conteúdo dos arquivos nem o índice de arquivos instalados (`texlive.tlpdb` é apenas referenciado, não incorporado). O pacote npm `texlyre-busytex@1.4.1` também não carrega os assets no tarball: o `download-assets` baixa o release `assets-v1.4.1`, que publica um único `busytex-assets.tar.gz` de 498 MB; o projeto fixa por SHA-256 e copia apenas `texlive-basic`/`texlive-extra`, `biber` e os JS/WASM usados. Nenhum desses caminhos contém os 44 arquivos do UCD.

### 3.2 O caminho manual que existe hoje

O [`suplementos.js`](../../frontend/public/busytex/suplementos.js) inspeciona o texto do projeto com regex (`libertinus`, `EBGaramond`, `Cabin`, `FiraMono`, `classicthesis`, APA, `euler`, nomes de algoritmos etc.) e baixa nomes fixos do catálogo local. O [`compilar.js`](../../frontend/public/busytex/compilar.js) adiciona extras próprios de `portugues/brazil`, `abntex2` e `inslrmin`, além de sintetizar `uarial.sty` como `\RequirePackage{tgheros}` quando o projeto pede `{uarial}`. O serviço de cache [`tex-cache.js`](../../frontend/scripts/tex-cache.js) só intercepta GET de mesma origem em `/busytex` ou `/tex-suplementos`; a versão do cache é derivada dos assets e do catálogo.

O profiling confirma a dependência:

| Projeto | Arquivos de `/tex-suplementos/` carregados | Observação |
|---|---:|---|
| Tufte | 1 | `algorithm.sty` (catálogo) — mesmo o caso «mínimo» já depende do catálogo |
| UNIP | 10 | `abntex2*`, `inslrmin.sty` e os quatro `.ldf` no nível superior |
| UCD | 62 | 58 do `catalogo/` + 4 `.ldf` do nível superior |

Os números acima são do [`RELATORIO.md`](../../testes/profiling-latex/RELATORIO.md) e dos JSONs em `testes/profiling-latex/resultados/`. No UCD, o catálogo é carregado por causa de 44 necessidades reais e de mais 14 arquivos que a heurística pede sem que a compilação padrão os use (por exemplo `algorithmic.sty`, `euler-math.sty`, variantes `classicthesis-*` e vários `*-apa.lbx`). O catálogo também não cobre outras opções de fonte do próprio UCD (por exemplo `FiraMath-Regular.otf`, `NotoSans-Regular.ttf`, `Cochineal-Roman.otf`, `STIXTwoText-Regular.otf` não estão nele).

### 3.3 A lacuna, quantificada

A compilação do UCD pelo motor com o endpoint remoto, sem `suplementos.js` e sem os extras de idioma do `compilar.js`, obteve 44 nomes únicos com HTTP 200. A interseção por basename com os manifests de `mini`, `texlive-basic` e `texlive-extra` é vazia (0/44): esses arquivos não estão em nenhum dos três bundles. A divisão é:

| Categoria | Arquivos | Bytes | Exemplos |
|---|---:|---:|---|
| Fontes OTF/TTF | 31 | 7.956.632 | `LibertinusSerif-Regular.otf`, `LibertinusMath-Regular.otf`, `EBGaramond-Regular.otf`, `FiraMono-Regular.otf`, `Cabin-Regular.otf`, `DejaVuSansMono.ttf`, `Euler-Math.otf` |
| Pacotes, classes, estilos biblatex e arquivos de idioma | 13 | 225.741 | `libertinus.sty`, `libertinus-otf.sty`, `classicthesis.sty`, `apa.bbx`, `apa.cbx`, `apa.dbx`, `apa.lua` (pedido como `apa`), `american-apa.lbx`, `english-apa.lbx`, `algorithm.sty`, `algorithmicx.sty`, `algpseudocode.sty`, `mathpartir.sty` |
| **Total** | **44** | **8.182.373** | |

Assim, o problema não é o seed do Tufte (os arquivos não semeados do extra já são acessíveis) nem a falta do `texlive-basic` (subconjunto do extra). O problema é que o acervo inteiro disponível no repositório (`texlive-extra`) não contém os pacotes/fontes que projetos reais pedem, e o app responde a qualquer lacuna com listas manuais.

### 3.4 O que o upstream TeXlyre/BusyTeX já oferece

O engine em [`busytex.js`](../../frontend/public/busytex/busytex.js) contém `KPSE_REMOTE` (linha 6896 no estado observado), o hook `_kpse_remote_fetch_js` (linha 7036) e lê `TEXLIVE_REMOTE_ENDPOINT` do ambiente (linha 6985). O `wrap` de `kpse_find_file` chama o JS somente depois que a busca local falha. O [`busytex_pipeline.js`](../../frontend/public/busytex/busytex_pipeline.js) já aceita `remote_endpoint` em `compile()` (linhas 573/618-619) e também expõe `write_texlive_remote_files()` e `write_texlive_remote_misses()` para pré-registrar arquivos ou negativas.

O contrato do servidor (README e `server.py` do TeXlyre) é `GET /<format_id>/<filename>`. O servidor indexa por basename a árvore `texmf-dist` completa, tenta o nome exato e, se o pedido não tiver extensão, usa um fallback por extensões esperadas do formato. Exemplos de formatos: 26 = TeX/estilos (`tex`, `sty`, `cls`, `ldf`, `bbx`, `cbx`, `lbx`...); 36 = TTF; 47 = OTF; 7 = BST; 6 = BIB; 50/51 = Lua. A resposta inclui `fileid` e `Access-Control-Allow-Origin: *`. O endpoint público indicado pelo upstream é `https://texlive2026.texlyre.org`; a versão do servidor e do engine é AGPL-3.0, baseada no BusyTeX (MIT).

Para fontes, o upstream documenta dois caminhos: `busytex-fontindex.txt` servido pelo servidor para XeTeX e `luaotfload-names.lua.gz` embutido nos data packages para LuaLaTeX. O mini atual já tem o banco de nomes de luaotfload com nomes como `LibertinusSerif` e `STIXTwo`, e o PoC confirmou que o LuaHBTeX busca os OTF/TTF por demanda quando o arquivo não está local. O app usa LuaHBTeX; XeLaTeX não foi testado aqui.

Para operar sem depender do endpoint público, o próprio TeXlyre publica o `texlive-server` e um release com a árvore completa (`texlive-full-2026.1.0`) para o ambiente de infraestrutura; o servidor exige `TEXMF_ROOT` apontando para uma árvore TeX Live 2026. O repositório atual não possui essa árvore completa (possui basic/extra), então um servidor próprio exigiria baixar/armazenar o acervo completo.

## 4. Prova de conceito fora do repositório

**Montagem:** `/tmp/poc-root` com symlink para `frontend/public/busytex`, os ZIPs de `/home/nuwell/Downloads`, uma página de teste e um worker que chama o engine `mini` dirigindo LuaHBTeX. O worker replicou o ajuste de Biber de `compilar.js`; o endpoint foi passado como `'https://texlive2026.texlyre.org'`; o catálogo e os extras de `compilar.js` ficaram desligados. A chamada central foi:

```js
engine.compile(files, main, null, null, true, true, 'silent', 'luahbtex_bibtex8', packs, 'https://texlive2026.texlyre.org', false)
```

| Caso | Catálogo/ extras do app | Resultado | Páginas / PDF | Arquivos remotos únicos / bytes | Requisições (200/404) | Tempo de parede |
|---|---|---|---:|---:|---:|---:|
| `\usepackage{libertinus}` sem endpoint (controle) | desligados | exit 1; `File 'libertinus.sty' not found` | — | 0 | 0 | 1,7 s |
| `\usepackage{libertinus}` com endpoint | desligados | exit 0 | 1 / 7.508 B | — | — | 24,1 s |
| UCDThesis (ZIP completo) com endpoint | desligados | exit 0; Biber ok | 77 / 522.444 B | 44 / 8.182.373 B | 183 (44/139) | 114,0 s |
| Sintético STIX Two (`fontspec` + `unicode-math`) com endpoint | desligados | exit 0 | 1 / 8.929 B | 2 / 1.130.776 B | 18 (2/16) | 11,9 s |
| Sintético Cochineal (`\usepackage{cochineal}`) com endpoint | desligados | exit 0 | 1 / 27.317 B | 6 / 949.626 B | 39 (6/33) | 24,9 s |

Os 404 são majoritariamente sondagens normais do kpathsea/luaotfload (por exemplo `*.fontspec`), não arquivos que o documento pediu. Os tempos são de um harness sem captura e com passes completos; servem para provar que o mecanismo funciona, não para comparar desempenho com o profiling do app. A contagem de requisições inclui as sondagens repetidas entre passes; os arquivos baixados ficam no sistema de arquivos do módulo Emscripten durante a vida do worker.

**O PoC não validou tudo.** A compilação direta do Tufte falhou no `\MakeTextLowercase` antes de qualquer arquivo remoto ser baixado (as 24 requisições foram 404) e a do UNIP falhou em `uarial.sty`, que o worker de produção sintetiza como `\RequirePackage{tgheros}`. Esses dois casos usam pré-processamento do `compilar.js` que o harness não replicou; eles precisam ser validados no worker real. O UCD passou no mesmo harness porque não depende desses ganchos. A prova fecha a lacuna de arquivos ausentes, mas não substitui o teste de integração com o worker de produção.

**Um limite adicional do engine:** um teste sintético com o pacote legado `stix2` falhou mesmo com o endpoint ativo (`font 3_stix2-mathrm ... not found`, após `mktexpk: fork(): Function not implemented`). O endpoint serviu os `.fd` e `.tfm`, mas o pacote tentou gerar fonte bitmap que o LuaHBTeX no WASM não cria. Ou seja, ter todos os arquivos resolve a resolução de arquivos, não corrige incompatibilidades do engine ou pacotes que não suportam LuaLaTeX. A UI não deve prometer «qualquer projeto LaTeX»; deve mostrar o erro e oferecer o caminho atual.

## 5. Alternativas comparadas

| Alternativa | Compatibilidade entregue | O que exige | Offline / cache | Integridade e versão | Esforço / veredito |
|---|---|---|---|---|---|
| (0) Catálogo manual atual | Só o que foi adicionado por nome/regex; cobre o UCD padrão, mas não fontes/opções novas | Curadoria contínua, repositório maior, caso a caso | Offline e cacheada pelo SW | Arquivos locais; versão implícita no build | **Não escala.** É o status quo que falhou no UCD |
| (a) Detecção estática + índice completo via CDN/servidor + cache | Alta para dependências declaradas; não descobre dependências condicionais, transitivas ou nomes de fonte resolvidos por cada pacote | Índice `arquivo → pacote/URL` do TeX Live completo (tlpdb/arquivo), servidor/CDN, parser LaTeX confiável | Pode ser offline se o prefetch for cacheado | Controlável: hashes e snapshot próprios | **Alto.** Boa como prefetch; insuficiente como única fonte de verdade |
| (b) Expor o fallback lazy de todo o `texlive-extra` e outros data packages | Só acrescenta o que já está no extra/basic; **0 dos 44 arquivos** do UCD | Para o extra, já está implementado; para o resto, seria preciso gerar data packages do TeX Live completo | Offline, mas com tamanho enorme | Herda a versão do bundle | **Não resolve a lacuna.** `texlive-basic` é subconjunto do extra |
| (c) Trace por projeto em servidor/nativo e baixar só o necessário | Exata para aquele projeto (incluindo fontes e arquivos dinâmicos) | TeX Live completo no servidor, upload do projeto, segunda compilação, cadeia de confiança; privacidade e custo | Só depois de o projeto ter sido traçado; projeto novo exige servidor | Pode ser controlada, mas é outro serviço | **Alto para o dia a dia.** Útil para gerar corpus/seeds; não para compilação local-first |
| (d) Resolver remoto do próprio engine/kpathsea | Amplo: serve pacotes, classes, estilos, fontes e arquivos do TeX Live completo sob demanda | Endpoint online; nenhum asset novo no bundle; `remote_endpoint` já existe | Não cacheia hoje (SW ignora origem cruzada; endpoint manda `no-cache`) | Sem hash no protocolo; snapshot não fixado; endpoint de terceiro | **Baixo esforço, comprovado.** É a base da recomendação |
| (e) Híbrido: (a) prefetch + (d) em runtime + cache | Máxima: preflight barato para os casos comuns e resolução de última hora para o que escapar | Proxy/servidor próprio ou endpoint com cache, manifesto de hash e versionamento, detecção estática opcional | Cache de mesma origem via SW/HTTP; offline após o primeiro uso | Snapshot fixado, hashes, cache versionado | **Recomendado como alvo.** Evolução natural da (d) |

### 5.1 Por que não só (b) ou só (a)

O `mini` já expõe todo o `texlive-extra` (23.883 caminhos) e ainda possui `mini/file` para todos; portanto (b) já é, em grande parte, o estado atual. O UCD precisa de arquivos que não existem nessa árvore. Baixar e montar o TeX Live completo como data package resolveria a compatibilidade, mas colocaria gigabytes no cliente e conflita com a promessa local-first; isso nem é oferecido pelo pacote npm atual. `texlive-basic` não acrescenta arquivos ao extra.

A análise estática (a) é valiosa para prever o que será baixado e prefetch em paralelo, mas não é um oráculo: o UCD demonstra que dependências como estilos biblatex, `.lbx`, arquivos `.fontspec`/fontes e classes são resolvidas em cadeia por macros e pelo próprio kpathsea. Um detector simples erra; um detector completo é, na prática, reimplementar o TeX. Por isso o fallback remoto em tempo de execução é necessário.

### 5.2 Segurança, integridade e licenças

- **URL não vem do documento.** O endpoint é configuração do app/worker; o engine só monta `endpoint/<formato>/<nome>` depois de kpathsea falhar e rejeita nomes com `/` e acima de 255 caracteres. Ainda assim, um projeto pode induzir buscas por nomes arbitrários no servidor fixo (inclusive `*.fontspec`, opcionais e erros); isso é tráfego e privacidade, não injeção de URL. O servidor deve continuar sendo um destino fixo e allowlisted.
- **Conteúdo remoto é confiável de fato.** O que chega é código TeX/fonte executado pelo engine; um endpoint comprometido ou um arquivo trocado é supply chain. Hoje não há verificação por hash no protocolo (`fileid` e ETag não são integridade criptográfica). Para produção, usar proxy/servidor próprio com snapshot imutável e, idealmente, manifesto SHA-256 por arquivo; nunca aceitar URL arbitrária.
- **Versão.** O endpoint público é um domínio fixo servindo uma árvore TeX Live 2026 que pode ser atualizada; o build do app não muda quando o servidor muda. Caches e testes ficam não determinísticos. Fixar um snapshot (por exemplo o release `texlive-full-2026.1.0` ou um mirror próprio) e versionar o cache por snapshot é obrigatório para reprodutibilidade.
- **Licenças.** BusyTeX é MIT; TeXlyre-BusyTeX e o servidor são AGPL-3.0; os pacotes/fontes do TeX Live têm licenças heterogêneas (LPPL, GPL, OFL e outras). Servir do endpoint de terceiros não coloca os arquivos no nosso build, mas cachear/redistribuir em proxy ou service worker reabre a obrigação de avisos. O `NOTICE` do projeto já registra auditoria de terceiros pendente; o mesmo vale para pacotes baixados e guardados.
- **Desempenho.** A busca remota é um `XMLHttpRequest` **síncrono** com timeout de 30 s, executado dentro do worker; cada falha local vira uma requisição bloqueante. O UCD gerou 183 requisições (139 404) para 44 arquivos úteis. Se o endpoint estiver ligado para todo projeto — inclusive os que compilam localmente — o próprio `kpse_find_file` chamará o remoto em toda busca perdida. Isso pesa em latência e loga nomes de pacotes (e IP do usuário) no terceiro. Prefetch, cache de mesma origem e, se o produto exigir, um modo «local primeiro, remoto só após erro de arquivo ausente» mitigam isso.
- **Offline/PWA.** O endpoint remoto não é cacheado pelo service worker atual (origem cruzada) e não funciona offline até existir cache de mesma origem. O catálogo atual e o mini continuam sendo o caminho offline; é importante não removê-los antes de um cache remoto testado. O desktop (app Rust) também não deve depender de service worker, conforme já registrado em [`APP-DESKTOP-RUST.md`](./APP-DESKTOP-RUST.md).

## 6. Recomendação

Adotar a alternativa **(e)** tendo o resolver remoto do engine **(d)** como execução. A sequência recomendada é:

1. **Ativar (d) primeiro, atrás de configuração.** O pipeline já tem `remote_endpoint` e o engine já tem `KPSE_REMOTE`; o worker de produção só precisa receber o endpoint e repassá-lo. Manter o catálogo e os extras atuais como fallback local. Se o produto aceitar depender do endpoint público do TeXlyre, esta é a menor mudança com maior ganho; se não aceitar (privacidade, disponibilidade, versão), o proxy/servidor próprio é pré-requisito.
2. **Mover o ponto de acesso para um proxy de mesma origem com snapshot fixado.** Rota `GET /api/texlive/<formato>/<nome>` validando formato e nome, sem aceitar URL do documento; o proxy consulta o endpoint próprio ou a árvore TeX Live 2026 fixada. Isso resolve CORS, permite aplicar rate limit/tamanho, registrar métricas e cachear no service worker (ou em cache de borda/CDN) com cabeçalhos de cache corretos. O endpoint remoto público pode ficar como fallback de desenvolvimento, não como dependência silenciosa de produção.
3. **Tratar (a) apenas como prefetch/otimização.** Detectar `\documentclass`, `\usepackage`, `\RequirePackage`, `\addbibresource`, `\bibliographystyle`, `\setmainfont`/`\setsansfont`/`\setmonofont`/`\setmathfont` e estilos biblatex; mapear nomes para arquivos por um índice do TeX Live; baixar em paralelo pelo proxy e pré-registrar/cachear. Continuar com o fallback remoto para o que a análise não previu. Só depois remover heurísticas manuais e arquivos do catálogo, e preferencialmente gerar um pacote offline a partir dos projetos de referência.

**Decisão prática:** se o critério for compatibilidade ampla e prazo, a Fase 0 (d) resolve o UCD e casos semelhantes. Se o critério for experiência de produto em produção (privacidade, offline, versão, integridade, carga), a Fase 1 (proxy/cache/snapshot) não é opcional; sem ela o ganho vem acoplado a um serviço de terceiro sem SLA e sem cache durável.

## 7. Plano de implementação, critérios de aceite e testes

### Fase 0 — Ativar o resolver remoto com segurança e medir

- Expor o endpoint em configuração de runtime (por exemplo, variável de ambiente lida pelo backend e devolvida em `/api/config`, como já ocorre com outros parâmetros do app), com padrão vazio/desligado e possibilidade de desligar por feature flag.
- Levar o endpoint até o worker (mensagem de `compilarNavegador`) e alterar as chamadas de `engine.compile` de `packs,'',false` para `packs,endpoint,false`. Atenção: [`compilar.js`](../../frontend/public/busytex/compilar.js) está sendo editado em paralelo por outro agente; coordenar para não haver perda de mudança.
- Manter `suplementos.js`, os extras de `compilar.js` e o bundle local. Quando o endpoint estiver desligado, nenhuma requisição remota deve ocorrer. Quando estiver ligado, registrar no resultado (métricas/avisos) quantos arquivos remotos, bytes e falhas; não silenciar a origem externa.
- Limitar tempo/uso pelo timeout já existente do compile; não criar retry infinito. Em erro de arquivo ausente, manter a mensagem atual e anexar a dica de conexão/pacote quando aplicável.
- **Aceite:** perfil de compilação dos três ZIPs (Tufte, UNIP, UCD) pelo worker real, agora com endpoint configurável; UCD deve permanecer em 77 páginas e os demais nos valores de referência (40 e 13) sem regressão. Cenário com endpoint desligado deve ser idêntico ao atual (nenhuma requisição ao domínio remoto). UCD com catálogo desligado e endpoint ligado deve compilar (a prova de conceito já mostra o caminho).
- **Aceite de segurança:** um ZIP contendo `\usepackage{http://...}` ou nomes com `/`/`..` não pode alterar o endpoint nem sair do allowlist do servidor. A configuração não pode ser lida do documento.

### Fase 1 — Proxy de mesma origem, cache e snapshot

- Criar a rota de proxy no backend (por exemplo `/api/texlive/<int:formato>/<nome>`) com allowlist de formatos, validação de nome (`[A-Za-z0-9._-]+`, sem barras, limite de tamanho), upstream fixo e limite de resposta. Não aceitar `endpoint` como parâmetro de requisição. Aplicar rate limit por IP e cachear respostas 200; tratar 404 como miss e não como erro de servidor.
- Injetar `Cache-Control` adequado e ETag; apontar o worker para o proxy (`remote_endpoint = '/api/texlive'`). Como o endpoint é de mesma origem, o service worker pode cachear. Estender [`tex-cache.js`](../../frontend/scripts/tex-cache.js) para `/api/texlive` em um cache **separado** do cache de build, com versão de snapshot do TeX Live, limite de tamanho e política de eviction; não invalidar todo o cache remoto a cada build do app.
- Fixar a fonte: usar o endpoint público apenas como transição ou subir o `texlive-server` com uma árvore TeX Live 2026 fixada (a infraestrutura do TeXlyre usa o release `texlive-full-2026.1.0`). Gerar/registrar manifesto de hashes do snapshot para auditoria e verificação no proxy; o cache deve ser nomeado pela versão do snapshot, não pela versão do bundle.
- Opcional e útil: usar `write_texlive_remote_files` para pré-registrar arquivos baixados de forma assíncrona (o pipeline já expõe a API) e `write_texlive_remote_misses` para introduzir negativas conhecidas, reduzindo os 404 repetidos. Isso exige conhecimento do formato kpse de cada arquivo; por isso fica atrás do prefetch da Fase 2.
- **Aceite:** UCD compila offline após um primeiro compile online no mesmo perfil de navegador; os arquivos remotos persistem entre recarregamentos até o limite de cache; versão do snapshot invalida o cache remoto de forma controlada; nenhum arquivo de fora do allowlist é servido; a tela não perde o caminho offline atual quando a rede falha. Medir taxa de acerto do cache e bytes.

### Fase 2 — Prefetch estático e redução do catálogo manual

- Implementar um analisador leve (fora do parser completo) que percorra o(s) `.tex`/`.sty`/`.cls` principais e resolva nomes declarados; usar um índice gerado a partir do TeX Live 2026 (tlpdb/arquivo) para transformar nomes em listas de arquivos por formato. Nomes que não apareçam no índice não bloqueiam a compilação; o fallback remoto continua.
- Baixar os candidatos em paralelo pelo proxy e colocar no cache antes de chamar o engine, mostrando uma estimativa de pacotes/bytes. A detecção deve ser conservadora: nunca remover arquivos necessários por engano.
- Com a Fase 1 estável, reduzir `suplementos.js` e os extras hardcoded de `compilar.js` a um conjunto pequeno de casos offline/engine (por exemplo `uarial.sty`), em vez de regras regex por template. O catálogo pode virar um pacote opcional de seed offline gerado a partir de traces dos projetos de referência, sem ser a única via de compatibilidade.
- **Aceite:** o prefetch não altera o resultado das compilações (quando falha, o runtime remoto ainda resolve); nenhum caso do UCD passa a depender do catálogo manual; a lista de pacotes prevista é confrontada com os arquivos efetivamente baixados em teste e o delta é registrado.

### Testes propostos

| Teste | Condição | Critério de aceite |
|---|---|---|
| Tufte/UNIP/UCD pelo worker de produção | endpoint ligado, catálogo/suplementos desligados; depois com o caminho padrão | Mesmas páginas do profiling (40, 13, 77) e nenhum erro de arquivo; UCD deve mostrar os 44 arquivos remotos no resultado |
| UCD com opções alternativas de fonte (`euler`, `fira`, `times`, `cm` etc.) | endpoint ligado, catálogo desligado | Compila sem arquivo ausente para cada opção; arquivos de fonte fora do catálogo (ex.: `FiraMath-Regular.otf`, `STIXTwoMath-Regular.otf`) resolvidos |
| Sintético STIX Two (`fontspec` + `unicode-math`) | endpoint ligado, catálogo desligado | exit 0, PDF válido, como no PoC (2 arquivos remotos) |
| Sintético Cochineal (`\usepackage{cochineal}`) | endpoint ligado, catálogo desligado | exit 0, PDF válido, como no PoC (pacote + 4 OTF) |
| Falha de arquivo ausente | endpoint ligado, pacote inexistente | erro claro com nome do arquivo; sem retry infinito; o worker não trava |
| Offline após cache (Fase 1) | desligar rede após um compile online | mesmo projeto recompila usando o cache; o botão de fallback local continua disponível |
| Segurança | nomes com `..`, `/`, formato inválido, URL no `.tex` | proxy rejeita; endpoint inalterado; nenhum acesso a host arbitrário; arquivo acima do limite rejeitado |
| Regressão de cache/versão | mudar snapshot do TeX Live vs mudar build do app | cache remoto invalida pela versão de snapshot e não pelo hash do bundle |

Os perfis atuais de referência estão em [`testes/profiling-latex`](../../testes/profiling-latex/RELATORIO.md). O teste deve registrar, por projeto, arquivos remotos únicos, bytes, requisições 200/404, tempo de passe e páginas. O `stix2` legado (falha de `mktexpk`) deve ficar como caso de diagnóstico conhecido, sem ser critério de bloqueio de pacotes modernos.

## 8. Riscos e mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| Dependência de serviço de terceiro sem SLA | Compilação de projetos com pacotes fora do acervo falha ou fica lenta | Proxy/servidor próprio com snapshot; fallback local; feature flag; monitorar latência/erros |
| Conteúdo remoto sem hash ou versão fixa | Supply chain e builds não reprodutíveis | Snapshot imutável, HTTPS, manifesto SHA-256, allowlist, auditoria de licenças |
| Exposição de nomes de pacotes/IP ao terceiro | Privacidade e ruído operacional | Modo local primeiro + retry remoto; proxy próprio; cache; documentar a coleta |
| Requisições 404 e XHR síncrono | Lentidão; servidor sobrecarregado por buscas opcionais | Cache de mesma origem; negative cache (`write_texlive_remote_misses`); prefetch; rate limit; limite de concorrência |
| Ausência de cache no SW cross-origin | Sem offline e downloads repetidos | Fase 1 com proxy de mesma origem e SW; cache separado por snapshot |
| Licenças heterogêneas de pacotes/fontes | Obrigações de aviso/atribuição | Auditoria no `NOTICE`; não redistribuir sem avisos; manter arquivos de licença; revisar cache próprio |
| Pacotes que não funcionam no engine (ex.: `stix2` legado) | Expectativa frustrada de «qualquer LaTeX» | Mensagem clara; testes de compatibilidade; não prometer além do que o LuaHBTeX WASM suporta |
| Concorrência com a otimização de passes em `compilar.js` | Conflito e regressão | Alterar em coordenação; testes de perfil/aceite antes de mesclar |

## Anexo A — Arquivos remotos do UCD (44 únicos)

Fontes (31): `Cabin-Bold.otf`, `Cabin-BoldItalic.otf`, `Cabin-Italic.otf`, `Cabin-Regular.otf`, `DejaVuSansMono-Bold.ttf`, `DejaVuSansMono-BoldOblique.ttf`, `DejaVuSansMono-Oblique.ttf`, `DejaVuSansMono.ttf`, `EBGaramond-Bold.otf`, `EBGaramond-BoldItalic.otf`, `EBGaramond-Italic.otf`, `EBGaramond-Regular.otf`, `Euler-Math.otf`, `FiraMono-Bold.otf`, `FiraMono-BoldOblique.otf`, `FiraMono-Oblique.otf`, `FiraMono-Regular.otf`, `LibertinusKeyboard-Regular.otf`, `LibertinusMath-Regular.otf`, `LibertinusMono-Regular.otf`, `LibertinusSans-Bold.otf`, `LibertinusSans-Italic.otf`, `LibertinusSans-Regular.otf`, `LibertinusSerif-Bold.otf`, `LibertinusSerif-BoldItalic.otf`, `LibertinusSerif-Italic.otf`, `LibertinusSerif-Regular.otf`, `LibertinusSerif-Semibold.otf`, `LibertinusSerif-SemiboldItalic.otf`, `LibertinusSerifDisplay-Regular.otf`, `LibertinusSerifInitials-Regular.otf`.

Pacotes, estilos e idioma (13): `algorithm.sty`, `algorithmicx.sty`, `algpseudocode.sty`, `american-apa.lbx`, `apa` (o servidor devolve `apa.lua` pelo fallback de extensão), `apa.bbx`, `apa.cbx`, `apa.dbx`, `classicthesis.sty`, `english-apa.lbx`, `libertinus-otf.sty`, `libertinus.sty`, `mathpartir.sty`.

Esses nomes foram obtidos das respostas HTTP 200 do PoC, não do catálogo. O catálogo tem 58 arquivos carregados pelo perfil do UCD; 14 deles não foram requisitados na compilação padrão.

## Anexo B — Detalhes de reprodução do PoC

- Harness: `/tmp/poc-root` com `poc.html`, `poc-zip.html`, `poc-worker.js`, symlink `busytex -> frontend/public/busytex` e os ZIPs; servidor HTTP local em `127.0.0.1:5311` (porta separada do Vite de 5273).
- O worker importa `busytex/busytex_biber.js`, `busytex/busytex_pipeline.js` e replica a sobrescrita de `BusytexBiber.prototype.run` de `compilar.js` (para gravar `.bib` no `work_dir`); em seguida chama o engine `mini` com `remote_endpoint`. O catálogo e os extras do app não são carregados.
- O UCD foi extraído do ZIP em `/home/nuwell/Downloads/UCD_PhD_Thesis_Template.zip`, com `UCDThesis.tex` como principal. A coleta de respostas registrou status e `content-length`; o total de bytes é a soma dos 200.
- O controle sem endpoint falhou em `libertinus.sty`; o mesmo documento com endpoint gerou PDF de 7.508 bytes. A tabela do UCD usa a execução com o ajuste de Biber e sem o catálogo; a primeira execução sem esse ajuste chegou a 71 páginas e falhou no Biber por não encontrar o `.bib`.
- Os resultados brutos do PoC ficaram em `/tmp/poc-ucd.json`, `/tmp/poc-sint2.json`, `/tmp/poc-coch.json` e `/tmp/poc-result-remoto.json`, fora do repositório.

## 9. Referências

- TeXlyre-BusyTeX build e documentação do servidor de pacotes: https://codeberg.org/TeXlyre/texlyre-busytex-build/raw/branch/main/README.md e https://codeberg.org/TeXlyre/texlyre-busytex-build/raw/branch/main/texlive-server/README.md
- Implementação do servidor: https://codeberg.org/TeXlyre/texlyre-busytex-build/raw/branch/main/texlive-server/server.py
- Resolver remoto no engine: https://codeberg.org/TeXlyre/texlyre-busytex-build/raw/branch/main/kpse_remote.js e https://codeberg.org/TeXlyre/texlyre-busytex-build/raw/branch/main/kpse_remote.c
- Anúncio/técnica de carregamento sob demanda do TeXlyre: https://texlyre.github.io/blog/latex-wasm-engine-upgrade
- Pacote npm e release de assets: https://www.npmjs.com/package/texlyre-busytex/v/1.4.1 e https://github.com/TeXlyre/texlyre-busytex/releases/tag/assets-v1.4.1
- Preparação do servidor próprio e arquivo `texlive-full-2026.1.0`: https://github.com/TeXlyre/texlyre-infrastructure/blob/main/ADVANCED.md
- BusyTeX original: https://github.com/busytex/busytex

**Arquivos locais consultados:** [`build-busytex-mini.py`](../../frontend/scripts/build-busytex-mini.py), [`busytex-mini-seed.txt`](../../frontend/scripts/busytex-mini-seed.txt), [`compilar.js`](../../frontend/public/busytex/compilar.js), [`suplementos.js`](../../frontend/public/busytex/suplementos.js), [`tex-cache.js`](../../frontend/scripts/tex-cache.js), [`busytex_pipeline.js`](../../frontend/public/busytex/busytex_pipeline.js), [`busytex.js`](../../frontend/public/busytex/busytex.js), [`compilar-navegador.mts`](../../frontend/src/latex/compilar-navegador.mts), [`preparar-busytex.mjs`](../../frontend/preparar-busytex.mjs), [`busytex-assets.json`](../../frontend/busytex-assets.json), [`mini-files.json`](../../frontend/public/busytex/mini/mini-files.json), [`texlive-basic.profile`](../../frontend/public/busytex/texlive-basic.profile), [`texlive-extra.profile`](../../frontend/public/busytex/texlive-extra.profile), [`texlive-extra.txt`](../../frontend/public/busytex/texlive-extra.txt), [`texmfrepo.txt`](../../frontend/public/busytex/texmfrepo.txt), [`RELATORIO.md`](../../testes/profiling-latex/RELATORIO.md) e o JSON do UCD em `testes/profiling-latex/resultados/UCD_PhD_Thesis_Template.json`.