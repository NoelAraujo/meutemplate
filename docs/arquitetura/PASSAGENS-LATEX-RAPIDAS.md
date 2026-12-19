# Passagens LaTeX mais rápidas: onde está o custo e o que é viável in-house

**Data:** 2026-12-19
**Estado:** investigação, medições e provas de conceito fora do repositório
(`/tmp/poc-passagens`). Nenhum arquivo de produção foi alterado.
**Escopo:** as passagens do LuaHBTeX no worker BusyTeX usadas para importar
Tufte/UNIP/UCD (3 passagens após a redução 4→3). Complementa
[`RELATORIO.md`](../../testes/profiling-latex/RELATORIO.md),
[`COMPILADOR-REESCRITA-RUST-DATAFLOW.md`](./COMPILADOR-REESCRITA-RUST-DATAFLOW.md)
e [`PACOTES-LATEX-SOB-DEMANDA.md`](./PACOTES-LATEX-SOB-DEMANDA.md); não
repete as conclusões contra reescrever o motor, trocar a quebra de linha ou
substituir o `capture.lua`.

**Nota sobre a árvore:** o working tree tem alterações não commitadas de outros
agentes. Esta investigação não fez stash/reset/commit, não tocou em
`docs/design/mockups`, em `MODO-LATEX-EXPERIENCIA.md`, no refactor de
`listas.ts` nem em código de produção. As medições e os POCs ficaram em
`/tmp/poc-passagens`.

## 0. Resumo executivo

1. **Para um documento novo e complexo (Tufte/UNIP/UCD), 3 passagens é o
   piso do estado atual.** A primeira passagem não tem TOC, citações nem
   bibliografia; a segunda usa esses auxiliares e ainda muda a paginação; a
   terceira usa a paginação final. O `compilar.js` atual já faz o corte
   oportunista: a passagem estável captura `arvore.json` e o comando final
   (PDF/captura extra) é interceptado. A redução 4→3 já está no código; a
   captura final não é um gargalo (≈0,15–0,34 s no relatório anterior).
2. **A passagem 2 e a passagem 3 não são intercambiáveis.** Depois da
   passagem 2 os arquivos auxiliares já estão estáveis (Tufte/UNIP: nada muda
   na 2→3; UCD: só `UCDThesis.run.xml`, que o worker já ignora). Mas a
   passagem 2 foi composta com os auxiliares da passagem 1; a passagem 3 é a
   única que compõe com os auxiliares finais. O `arvore.json` das duas
   passagens **difere** nos três projetos (Tufte 443.789→444.211 bytes, UNIP
   32.271→32.285, UCD 1.396.413→1.409.482). Resolver referências "por fora"
   ou reescrever o JSON sem re-layout não é fiel: os auxiliares mudam números
   de página e comprimentos de texto, que alteram quebra de linha e paginação.
3. **A maior alavanca teórica continua sendo não pagar o preâmbulo em cada
   passagem.** Num formato TeX personalizado isso não é possível de forma
   confiável neste motor: formatos do LuaTeX **não guardam o estado Lua nem
   informações de fontes OpenType**. Testamos um formato com o preâmbulo do
   Tufte: ele é gerado em ≈2,8 s, mas o carregamento perde os globais Lua
   (`shellesc`), e mesmo restaurando-os por `--lua` o estado do preâmbulo
   leva a erro de LaTeX ("Missing \begin{document}"). Não é um caminho de
   baixo risco.
4. **Os ganhos seguros e in-house são de pipeline, não de uma passagem
   isolada:** cache de resultado final e de `.bbl` por conteúdo, worker
   quente por template/sessão, comparação semântica de auxiliares e
   captura/estabilidade mais seletivas. Eles ajudam **recompilações e
   segundas importações**, não a primeira importação de um ZIP novo. Para
   reimportação idêntica, o cache de resultado elimina tudo; para edição, o
   worker já tem um caminho incremental de uma passagem.
5. **Números realistas para uma primeira importação:** além de cortar uma
   captura intermediária (≈0,15–0,34 s), o único ganho grande e seguro seria
   esconder a inicialização do motor (≈1,0 s) com um worker pré-aquecido.
   Isso é ~3% do UCD (≈41 s), ~12% do Tufte (≈9,5 s) e ~23% do UNIP
   (≈4,4 s). Reusar um worker já aquecido para um documento novo do **mesmo
   template** dá mais: no Tufte a passagem 1 caiu de 3,03 s para 1,93 s e o
   total de 9,83 s para 7,27 s (medido; inclui ≈1 s de inicialização do
   motor). Na UCD o reuso do mesmo template recuperou só ≈0,9–1,5 s da
   passagem 1 (total 3,4–6,6 s), não o excedente inteiro de ≈6,5 s. É o caso
   de quem importa vários documentos do mesmo modelo, com ganho variável.
6. **Não vale a pena** reescrever LuaTeX, quebra de linha, shaping, captura
   ou resolução de referências; nem threads WASM, passagens paralelas
   especulativas, persistir só `luatex-cache`/banco de fontes, ou um "fast
   path" para os templates complexos. Para a primeira importação de uma tese
   como a UCD, não há, hoje, uma otimização in-house segura que produza ganho
   perceptível sem resolver o problema de estado do preâmbulo.

## 1. Modelo do problema

### 1.1 O que muda em cada passagem

O worker atual ([`compilar.js`](../../frontend/public/busytex/compilar.js))
roda o motor com `luahblatex_bibtex8`, `rerun` habilitado e até 3 passagens
de rerun no pipeline ([`busytex_pipeline.js`](../../frontend/public/busytex/busytex_pipeline.js),
`max_tex_passes = 3`). O estado do worker é:

- **Passagem 1 (inicial):** o TeX não encontrou `.aux`, `.toc`, `.bbl`
  nem `.ind`. Escreve os primeiros auxiliares. Depois dela rodam biber ou
  BibTeX8 e, se houver índice, makeindex.
- **Passagem 2:** lê os auxiliares e o `.bbl`/`.ind` produzidos na rodada
  anterior. Compõe com referências ainda provisórias e gera a próxima versão
  dos auxiliares.
- **Passagem 3:** lê os auxiliares da passagem 2. Em todos os três projetos,
  os auxiliares saem iguais aos que entraram e o log não pede mais rerun. O
  worker detecta `estavel`, captura `arvore.json` nessa passagem e
  **intercepta** o comando final (`--output-format=pdf`): a 4ª passagem
  completa não acontece. É a redução 4→3 já observada.

A decisão de estabilidade atual compara a saída de auxiliares de uma passagem
com a saída da passagem anterior, ignorando `.run.xml`, e combina com os
avisos de rerun do log. Em outras palavras, o `fixpoint` é dos **auxiliares**,
mas o layout produzido numa passagem depende dos auxiliares da passagem
**anterior**. Por isso "estável" só vale depois de uma passagem composta com
os auxiliares finais.

### 1.2 Por que não basta resolver referências em memória

Seria tentador ler os rótulos/refs, resolvê-los em JS e pular a passagem 3.
O problema é que o TeX não começa a paginar de novo a partir de um texto com
referências trocadas: mudar "Figura 3.1" por "Figura 3.12", um número de página
no sumário ou uma citação pode mudar a largura das linhas, a quebra de linha
e, portanto, a paginação das páginas seguintes. As medições mostram mudanças
reais e grandes entre a passagem 1 e a 2:

- **UCD:** `FrontBackmatter/Abstract.aux` muda a página de 8 para 12;
  `Acknowledgments` de 20 para 24; `Dedication` de 22 para 26; o
  `UCDThesis.aux` e os 8 auxiliares de capítulos, `.toc`, `.lof`, `.lot`
  e `.bbl` também mudam. São 25 arquivos alterados (23 são lidos pelo TeX;
  `.bcf` e `.run.xml` não são). Isso desloca a frente da tese em várias
  páginas.
- **Tufte:** a passagem 1→2 acrescenta a entrada "Index" no `.toc`,
  `\@abspage@last` passa de 38 para 40, aparece `.bbl` (biber), aparece
  `.ind` (makeindex) e `.lof`/`.lot` mudam.
- **UNIP:** `UNIP.aux` ganha os `\bibcite` e `\@abspage@last` passa de
  12 para 13; o `.bbl` do BibTeX8 aparece.

Conclusão: a passagem 2 produz um layout com dados provisórios. O
`arvore.json` final tem que vir de uma passagem composta com os auxiliares
finais. Um "fixpoint" in-house só seria correto se soubesse refazer a
paginação afetada, o que é outro motor. A única forma segura de evitar a
passagem 3 é **já começar** com auxiliares convergidos (cache de uma
compilação anterior do mesmo documento ou edição incremental).

### 1.3 O que é "estado quente" (e o que não é)

Cada passagem do LuaTeX começa um processo TeX novo. Testamos se um global Lua
criado numa execução sobrevive à execução seguinte do mesmo módulo: **não**;
o global foi `nil` na execução seguinte. Os ganhos de "quente" entre as
passagens vêm de estado persistente do módulo/FS (por exemplo, caches de
fontes/pacotes), não de carregar macros, fontes TeX ou variáveis Lua de uma
passagem para outra. Isso explica por que o preâmbulo continua custando 4,4 s
por passagem quente na UCD (relatório anterior: `classicthesis-config.tex`
3,67 s e `libertinus.sty` 1,60 s), enquanto a primeira passagem da UCD é
≈6,5 s mais cara que as quentes.

Testamos também o experimento de formato de preâmbulo, que é a única forma
clássica de reaproveitar estado TeX entre execuções. O resultado está na
seção 2.4.

### 1.4 Onde o tempo está (referência do relatório anterior e reprodução)

O relatório anterior mediu, por passagem, preâmbulo, corpo, captura e quebra
de linha. Resumo do que importa aqui:

- **UCD, passagem quente ≈10,3 s:** preâmbulo ≈4,4 s, corpo ≈5,5 s, captura
  ≈0,33 s, quebra de linha ≈0,05 s.
- **Tufte, passagem quente ≈2,1 s:** preâmbulo ≈1,06 s, corpo ≈0,70 s,
  captura ≈0,14 s.
- **Primeira passagem:** UCD +6,5 s (quase todo no preâmbulo), Tufte ≈+2,0 s.
- **Biber:** 1,1–1,5 s (Tufte/UCD); BibTeX8 ≈21 ms (UNIP); makeindex ≈15 ms.
- **Motor:** ≈1,0 s quente, ≈1,3–1,5 s frio.
- **Captura:** 0,15–0,34 s; o próprio relatório já dizia que não é o gargalo.

A reprodução desta investigação (Chrome headless, servidor local, sem service
worker, worker instrumentado) confirmou as ordens de grandeza:

| Projeto | Págs. | Total (ms) | Pass. 1 | Pass. 2 | Pass. 3 | Soma das passagens | `arvore.json` p2 / p3 (bytes) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Tufte | 40 | 9.510,2 | 2.903,1 | 2.034,5 | 2.036,0 | 6.973,6 | 443.789 / 444.211 |
| UNIP | 13 | 4.430,3 | 1.350,1 | 855,1 | 835,4 | 3.040,6 | 32.271 / 32.285 |
| UCD | 77 | 41.058,0 | 17.222,8 | 10.120,6 | 10.706,5 | 38.049,9 | 1.396.413 / 1.409.482 |

A diferença entre total e soma das passagens inclui inicialização do motor
(≈1 s), biber/BibTeX8 e pré/pós-processamento; os tempos de biber e motor
desta tabela vêm do relatório anterior (não instrumentamos biber à parte).
O worker de produção usa uma instância do motor por worker e mantém o motor
quente entre passagens e entre recompilações do mesmo documento por 5 minutos
([`compilar-navegador.mts`](../../frontend/src/latex/compilar-navegador.mts)).

## 2. Medições e experimentos desta rodada

### 2.1 O que muda entre as passagens (dados dos três projetos)

| Projeto | Passagem 1→2 (arquivos alterados) | Passagem 2→3 | Consequência |
|---|---|---|---|
| Tufte | 7 arquivos (`.aux`, `.bbl`, `.ind`, `.lof`, `.lot`, `.toc`, `.run.xml`); 6 lidos pelo TeX | nenhum | A passagem 2 ainda usa auxiliares da 1; a 3 compõe com os finais. |
| UNIP | 2 (`.aux`, `.bbl`) | nenhum | Idem; `\@abspage@last` 12→13 e `\bibcite` entram. |
| UCD | 25 arquivos; 23 lidos pelo TeX (todos os capítulos, `.toc`, `.lof`, `.lot`, `.bbl`; `.bcf` e `.run.xml` não são lidos) | só `.run.xml` (já ignorado) | A passagem 2 ainda compõe com páginas provisórias (frente deslocada em até 4 páginas). |

Pontos importantes:

- O worker já ignora `.run.xml`. **Ignorar também `.bcf` e `.idx`** na
  decisão de rerun é uma melhoria conceitual (não são entradas do TeX), mas
  nos três projetos não mudaria a contagem de passagens: as mudanças 1→2
  incluem arquivos que o TeX lê. Não há ganho de passagem aqui.
- A passagem 2→3 ser "sem mudanças" **não** autoriza pular a passagem 3: ela
  é a diferença entre o layout com auxiliares provisórios e o layout com
  auxiliares finais. Os tamanhos diferentes de `arvore.json` provam que a
  saída muda.
- Por isso, a estratégia de apontar a passagem 3 como "só para verificar" é
  falsa. A passagem extra que a captura oportunista eliminou foi a 4ª (a
  captura/PDF final), não a 3ª.

### 2.2 Reuso do worker entre documentos (experimento P2)

POCs feitos em `/tmp/poc-passagens` com dois jobs sequenciais no mesmo
worker/módulo. O segundo job foi forçado a recompilar do zero (um arquivo
dummy altera a lista de entradas, derrubando o caminho incremental).

| Experimento | 1º job (total / pass. 1) | 2º job (total / pass. 1) | Leitura |
|---|---:|---:|---|
| Tufte → UNIP, workers reusados | 9.573,1 / 2.928,2 ms | 2.958,5 / 1.187,3 ms | Fresh do UNIP era 4.430,3 / 1.350,1 ms; ganha-se sobretudo motor + pacotes comuns. |
| Tufte → UCD, workers reusados | 9.706,7 / 3.009,5 ms | 38.652,6 / 16.817,1 ms | Fresh da UCD era 41.058,0 / 17.222,8 ms; a passagem 1 só caiu ≈0,4 s. |
| Tufte → Tufte (mesmo template, full forçado) | 9.825,0 / 3.032,6 ms | 7.270,1 / 1.925,2 ms | Mesmo template: a passagem 1 cai 1,1 s e o total 2,55 s; passagens 2/3 ficam iguais. |
| UCD → UCD (mesmo template, full forçado) | 44.336,3 / 16.574,9 ms | 37.704,1 / 15.686,9 ms | O total caiu 6,63 s, mas a passagem 1 só caiu ≈0,9 s (fresh: 41.058,0 / 17.222,8). A 1ª execução teve passagem 2 lenta (13,59 s); a 2ª ficou 10,30/10,31 s. O excedente de ≈6,5 s da passagem 1 **não** foi recuperado inteiro. |

Leitura: reusar o worker entre **documentos de templates diferentes** economiza
a inicialização do motor (≈1 s) e alguns pacotes/fontes comuns, mas não o
preâmbulo específico do novo documento. Reusar para um **novo documento do
mesmo template** aproveita os caches de pacotes/fontes daquele template na
passagem 1; no Tufte isso rendeu 1,1 s na passagem 1 (e o total de 9,83 s para
7,27 s). Na UCD, o mesmo teste recuperou só parte do excedente: a passagem 1
caiu ≈0,9–1,5 s (17,22 s → 15,69–16,57 s) e o total 3,4–6,6 s, não os ≈6,5 s
de excesso da primeira passagem. Ou seja, o ganho "quente" dentro de uma
compilação não se transfere integralmente para a compilação seguinte; parte
dele parece depender do estado montado durante as próprias passagens. O reuso
é condicional (mesmo template/preamble) e exige manter o worker/módulo vivo,
com custo de memória ainda não medido. O código atual
encerra o worker quando muda `[arquivo.name, main]`
([`compilar-navegador.mts`](../../frontend/src/latex/compilar-navegador.mts)),
então hoje esse reuso só ocorre ao reimportar o mesmo arquivo com o mesmo nome.

### 2.3 Captura oportunista e o estado atual do `compilar.js`

O worker atual já:
- captura nas passagens não iniciais (passagem 2 em diante) e na passagem
  final, se ela rodar;
- interrompe o comando final quando a passagem anterior já estava estável e
  já tinha capturado `arvore.json`;
- compara auxiliares e log para decidir rerun.

Isso está alinhado com a recomendação 1 do documento anterior, que ainda a
listava como pendente. Não há uma passagem "só de captura" nos três projetos
desta rodada: a captura acontece nas passagens 2 e 3, e o comando final é
devolvido do cache. Micro-otimizações possíveis:
- pular a captura da passagem 2 quando se prevê que a passagem 3 será
  necessária (economia de ≈0,15–0,34 s, mas com risco de, se a previsão
  errar, precisar de uma passagem extra completa para capturar);
- capturar na passagem 1 apenas num "fast path" estático de documentos sem
  referências/TOC/bibliografia. Isso não ajuda Tufte/UNIP/UCD e adiciona
  ≈0,15–0,34 s a todo documento complexo, então não vale como padrão.

### 2.4 Formato de preâmbulo: experimento negativo

Tentamos gerar um formato TeX a partir do preâmbulo do Tufte, no estilo
`mylatexformat` (carregar o formato padrão, executar o preâmbulo e chamar
`\dump`). Achados:

1. **O `\dump` do BusyTeX falha** por causa de um detalhe do
   `lua-uni-stage-tables.lua`: o `__index` de tabela de um estágio acessa
   uma chave string durante a serialização. É possível contornar com um guarda
   Lua que troca o `__index` para devolver `nil` em chaves não numéricas
   (21 metatabelas ajustadas no Tufte). Depois disso, o Tufte gera
   `main.fmt` em ≈2,8 s; o artigo mínimo gera e carrega.
2. **Formatos do LuaTeX não guardam o estado Lua.** Um global Lua criado numa
   execução (mesmo módulo) é `nil` na execução seguinte; um `myglobal`
   criado antes do `\dump` também é `nil` ao carregar o formato. O Tufte
   perde, por exemplo, o global `shellesc`, que o pacote `shellesc` usa na
   redefinição de `\write`. O carregamento do formato morre em
   `attempt to index a nil value (global 'shellesc')`.
3. **`--lua=restore.lua` funciona no BusyTeX** e executa antes do formato/do
   corpo, então é possível restaurar globais Lua específicos. Restaurado o
   `shellesc`, o Tufte ainda falha com um erro de estado do preâmbulo
   (`LaTeX Error: Missing \begin{document}.`) ao carregar o formato; o
   mesmo teste com um formato mínimo de `article` funciona.
4. **O LuaTeX conhecidamente não salva estado Lua nem informação de fontes
   OpenType em formatos.** A lista de desenvolvimento do LuaTeX (março/2025)
   diz exatamente isso e que `mylatexformat` não serve para `fontspec`,
   `polyglossia`, TikZ etc. sem reimplementar a serialização do estado Lua.
   Tufte/UCD/UNIP usam fontes OpenType/`fontspec`.

Link: [discussão na lista luatex](https://tug.org/pipermail/luatex/2025-March/008066.html).
Veredito: o formato de preâmbulo **não é viável** para os documentos reais
neste motor sem um projeto de serialização/restauração de estado Lua e
equivalência de fontes OpenType; não é uma otimização de baixo risco. Fica
como pesquisa, não como entrega.

### 2.5 O que os números eliminam como alvo

- **Trocar a passagem 3 por uma reescrita do JSON/árvore:** os layouts diferem
  em tamanho e em paginação; a passagem 3 é composição, não verificação.
- **Persistir só `luatex-cache`/banco de fontes:** o experimento anterior não
  reproduziu o ganho em worker novo; nosso teste de Lua mostra que o estado
  quente não é o estado Lua. Não há evidência de que exportar arquivos de cache
  resolva o custo do preâmbulo.
- **Passagem única com dois layouts:** o TeX é global e as passagens são
  serialmente dependentes; não há como sobrepor duas passagens de um mesmo
  documento.
- **Captura como gargalo:** 0,15–0,34 s; o trabalho está no preâmbulo/corpo.

## 3. Catálogo de alternativas in-house

Legenda de esforço: B = baixo (dias), M = médio (semanas), A = alto (meses).
Fidelidade é o risco de o layout/medidas divulgados mudarem em relação ao
LaTeX atual.

| Opção | Como funciona | Ganho esperado | Esforço | Risco / fidelidade | Veredito |
|---|---|---|---|---|---|
| (a1) Cache do resultado final por conteúdo | Chave = hashes dos arquivos do ZIP + versão do motor/bundle + pacotes/fontes resolvidos + opções; guarda `pages/medidas/fontes/cores` (e auxiliares) em IndexedDB/Cache API | Até 100% numa reimportação idêntica; 0 na primeira importação | B–M | Baixo se a chave for completa; um cache incompleto serve geometria errada. Fidelidade exata quando a chave bate | **Fazer** (repetição real) |
| (a2) Cache do `.bbl`/biber | Chave = `.bcf` + `.bib` + estilo/opções + versão do biber; pula `_run_biber` se o `.bbl` já foi gerado | ≈1,1–1,5 s por compilação com bibliografia não alterada | B | Baixo; um `.bcf`/estilo novo precisa invalidar | **Fazer** (recompilação/edição/reimportação) |
| (a3) Worker quente por template/sessão | Manter o módulo/engine vivo entre documentos; hoje há uma sessão por `[nome, main]` | ≈1 s de motor por reuso + passagem 1 do mesmo template (Tufte: 1,1 s; total 2,55 s no teste). UCD: passagem 1 −≈0,9–1,5 s e total −3,4–6,6 s no mesmo template (medido), sem recuperar todo o excedente de 6,5 s | M | Médio: memória do worker, estado residual entre documentos, risco de contaminação. Fidelidade exata se o módulo for mantido isolado e correto | **POC promissor** para múltiplos documentos; não para uma importação única |
| (a4) Persistir arquivos de cache de fontes/pacotes | Exportar/importar `luatex-cache` ou banco de fontes | Nenhum comprovado; experimento anterior foi negativo | B–M | Pode esconder versões erradas de pacotes/fontes | **Não** (sem novo mecanismo) |
| (b1) Formato de preâmbulo (`mylatexformat`-style) | Gerar `.fmt` com preâmbulo e carregar em cada passagem | Teto alto (pouparia ≈4,4 s/passagem quente na UCD), mas não obtido: falha no carregamento real | M–A | Altíssimo: LuaTeX não salva Lua/OpenType; exige serialização própria; layout pode divergir | **Não agora**; pesquisa condicionada |
| (b2) "Compilar o preâmbulo uma vez" sem formato | Manter estado TeX entre passagens | Inatingível sem mecanismo de formato/snapshot; cada `callMain` é um TeX novo | A | Altíssimo | **Não** com o motor atual |
| (c1) Recompilação por capítulo/página/bloco | Grafo de dependências por capítulo/bloco e recompilar só o que mudou | Ganho teórico em edição; numa passagem completa não há como executar um capítulo isolado com referências/counters globais corretos | A | Alto: paginação, floats, counters e refs são globais; layout divergiria | **Não** dentro do TeX; só com outro motor |
| (c2) "Fixpoint" in-house de auxiliares/refs em memória | Ler auxiliares, resolver refs em JS e pular a passagem 3 | ≈2 s (Tufte) / ≈10 s (UCD) por passagem, se fosse correto | M | **Incorreto** nos casos reais: as refs afetam quebra/paginação (UCD desloca a frente em até 4 páginas; árvores p2/p3 diferem) | **Não** como substituto de layout; só como pós-processo depois de uma passagem estável |
| (d1) Ignorar auxiliares que o TeX não lê | Comparar só `.aux/.toc/.lof/.lot/.bbl/.ind/.out`; ignorar `.bcf/.idx/.run.xml` | Nenhum nos 3 projetos (mudanças 1→2 são em arquivos lidos); evita falsos reruns em outros documentos | B | Muito baixo; um arquivo lido pelo TeX precisa continuar na comparação | **Higiene barata**; não reduz os 3 no corpus |
| (d2) Detecção de estabilidade/early cutoff | Manter a comparação de auxiliares + log; já implementada; captura oportunista | Já eliminou a 4ª passagem (4→3) | — | Baixo (já em produção) | **Manter**; não prometer 2 |
| (d3) Evitar captura em passagem intermediária | Só capturar quando há chance de ser a estável | ≈0,15–0,34 s por documento, se a previsão acertar | B | Médio se errar: pode exigir uma passagem extra completa | **Baixo ganho**; só com bom preditor |
| (d4) Biber especulativo/cache em paralelo | Rodar biber enquanto a passagem 1 roda, usando `.bcf` de compilação anterior; refazer se mudou | ≈1,1–1,5 s em recompilação; 0 na primeira importação | M | Médio: chave/versão e possibilidade de biber obsoleto; exige reconciliar | **Opcional** para edição/recompilação; cache (a2) é mais simples |
| (e1) Vários workers para o mesmo documento | Paralelizar passagens ou capítulos | Nenhum: passagens são seriais e o layout é global; capítulos isolados não fecham contas/refs/paginação | M | Alto de incorreção | **Não** |
| (e2) `SharedArrayBuffer`/threads WASM | Compilar partes em threads | Nenhum ganho no motor single-thread; exige build multi-thread, COOP/COEP e mexer no engine | A | Alto de compatibilidade | **Não** |
| (e3) Pré-aquecer para outro documento em paralelo | Worker ocioso carrega pacotes/fontes comuns | Não acelera a importação atual; pode ajudar a próxima se o template for previsto | B–M | Baixo/médio (memória) | **Opcional** (segundo documento do mesmo template) |
| (f1) Reimplementar em Rust/WASM/JS quebra de linha, captura, parser ou orquestração | Substituir peças | Line break 0,3–0,5% da passagem; captura 0,15–0,34 s; parser 10–80 ms; orquestração é ms | M–A | Médio/alto (perda de fidelidade/semântica) | **Não** (confirmado pelos relatórios) |
| (f2) Componente Rust/WASM para carga de fontes | Cache/serialização de fontes fora do LuaTeX | Só se houver hotspot isolado após (a)/(b); não medido | A | Alto: integração com `luaotfload` e equivalência | **Condicional**, não agora |
| (g1) Fast path para documentos simples | Se não há refs/TOC/bib, capturar na passagem 1 e aceitar 1–2 passagens | Pode poupar 1 passagem em documentos triviais; 0 no corpus complexo | M | Médio: detecção estática incompleta pode pular passagem necessária; fallback obrigatório | **Não prioritário** |
| (g2) Fast path para templates conhecidos | Ignorar compilação e usar geometria pré-pré-calculada | Só para conteúdo idêntico ao corpus; conteúdo do usuário difere e invalida | M | Altíssimo de fidelidade | **Não** |
| (h) Trocar o motor (Tectonic/Typst/reescrita) | Outro compilador | Já avaliado; perde `capture.lua`/classes/Lua/Biber | A | Altíssimo | **Não** (já descartado no documento anterior) |

### 3.1 Prós e contras em resumo

- **Cache por conteúdo (a1/a2):** o maior ganho seguro; não muda layout
  nenhum quando a chave é correta. O ponto fraco é a chave: precisa incluir
  motor/formato, arquivos do projeto, pacotes/fontes efetivamente resolvidos e
  versão do biber. Sem isso, um cache antigo vira geometria errada silenciosa.
- **Worker quente por template (a3):** ganho condicional e mensurável, mas
  memória e contaminação entre projetos precisam de avaliação. Não resolveria
  a primeira importação de um documento novo.
- **Formato/preâmbulo (b1):** o único caminho para cortar o preâmbulo por
  passagem, mas o custo de desenvolvimento e o risco de divergência são
  incompatíveis com o prazo e com a fidelidade exigida; o teste real falhou.
- **Fixpoint de refs (c2):** conceitualmente elegante, incorreto como
  substituto de layout porque as refs entram na composição. A única parte
  aproveitável é a comparação semântica de auxiliares (d1).
- **Paralelismo/in-house de layout (e/f):** não há trabalho independente
  dentro de uma passagem; as peças que dariam para reimplementar são pequenas
  no orçamento total.

## 4. POCs e experimentos recomendados

| ID | Pergunta | Como | Critério de sucesso | Estado |
|---|---|---|---|---|
| P1 | Onde o tempo vai em cada passagem e o que muda entre elas? | Worker instrumentado em `/tmp/poc-passagens`: tempo por passagem, mapa de auxiliares, log e tamanho/hash de `arvore.json` | Reproduzir 3 passagens e explicar por que a 3ª é necessária | **Feito** (seção 2) |
| P2 | Reusar o worker entre documentos ajuda? | Dois jobs no mesmo worker; segundo forçado a full compile | Correção (páginas iguais) e ganho de tempo/memória | **Feito**; ganho condicional (seção 2.2) |
| P3 | Formato de preâmbulo é viável? | Gerar `.fmt` com preâmbulo Tufte; carregar e comparar árvore | Redução do preâmbulo e árvore idêntica | **Feito, negativo** (seção 2.4) |
| P4 | O ganho quente é estado Lua? | Global Lua entre execuções e entre `\dump`/carga | Determinar o que precisa ser persistido | **Feito**: estado Lua não persiste |
| P5 | Cache de resultado e `.bbl` por conteúdo | Implementar em POC fora do repo; medir acerto e invalidação | Reimportação idêntica salta passagens; mudança de qualquer dependência invalida; saída idêntica | **Pendente** (recomendado) |
| P6 | Comparação de auxiliares só com arquivos lidos | Filtrar `.bcf/.idx/.run.xml` e testar corpus + sintéticos | Não piora passagens e evita falsos reruns | **Pendente** (barato) |
| P7 | Pool de workers por template | Manter engine quente, medir memória, correção cruzada e contaminação | Reuso seguro com teto de memória e expiração | **Pendente** (condicional) |
| P8 | Serialização de estado Lua para formato | Pesquisa separada; `--lua` init para restaurar globais + fontes OpenType | Árvore idêntica em corpus; ganho que pague o risco | **Não recomendado agora** |
| P9 | Captura apenas na passagem prevista como estável | Preditor a partir de log/auxiliar; fallback para passagem extra se errar | Economia ≥150 ms sem nunca aumentar passagens | **Baixo valor**; só se sobrar tempo |

Artefatos de P1–P4: `/tmp/poc-passagens/worker-pass.js`,
`worker-fmt.js`, `run.js`, `run-chain.js`, `run-repeat.js`,
`run-fmt.js`, `server.py`, JSONs de medição e `probe.lua` (este último
reaproveitado de `/tmp/latex-prof`). O servidor de teste usado foi
`http://127.0.0.1:5391`; o Vite de 5273 e o backend de 8765 não foram
usados nem encerrados.

## 5. Recomendação priorizada

1. **Não tentar reduzir 3→2 na primeira importação de um documento complexo.**
   O estado atual (captura oportunista + early cutoff) já está no piso
   correto para Tufte/UNIP/UCD. Documentar isso e evitar que uma "otimização"
   de reescrita de refs introduza geometria errada.
2. **Cache de conteúdo para recompilação/reimportação** (P5), nesta ordem:
   - resultado final (`pages/medidas/fontes/cores` + auxiliares) por hash de
     todos os arquivos e versões;
   - `.bbl` por `.bcf` + `.bib` + estilo/opções + versão do biber.
   Ganho máximo em reimportação idêntica (até o tempo total) e ≈1,1–1,5 s
   quando só a bibliografia está cacheada. Não muda a primeira importação.
3. **Pool/sessão de worker quente com afinidade de template** (P7), se o
   produto tiver fluxo de vários documentos do mesmo modelo. Ganho medido no
   Tufte: 2,55 s no total (passagem 1 3,03→1,93 s). Medir memória e contaminação
   antes de estender o tempo de vida do worker; hoje ele morre ao mudar o
   arquivo/nome principal.
4. **Higiene de convergência:** ignorar `.bcf`, `.idx` e `.run.xml` ao
   comparar auxiliares (P6). Baixo risco, ajuda a evitar passagens falsas em
   outros documentos; não muda os 3 projetos.
5. **Se e somente se** houver necessidade de primeira importação mais rápida
   para documentos reais: reabrir o problema de formato **como pesquisa** (P8),
   com serialização de estado Lua + fontes OpenType e corpus de equivalência.
   O teste desta rodada não autoriza investir nisso como entrega.
6. **Evitar** as opções da seção 6; em especial não mexer no motor, na quebra
   de linha, na captura ou na resolução de refs, e não prometer ganho de
   primeira importação que dependa de pular uma passagem.

### 5.1 Impacto esperado em números

| Cenário | Ganho seguro estimado | Observação |
|---|---:|---|
| Primeira importação UCD (≈41 s) | ≈1,0 s de motor (se pré-aquecido) + ≈0,15–0,34 s de captura = **<4%** | Biber/motor/preâmbulo continuam; 3 passagens ficam |
| Primeira importação Tufte (≈9,5 s) | ≈1,0 s + captura = **≈12%** | idem |
| Primeira importação UNIP (≈4,4 s) | ≈1,0 s + captura = **≈23%** | BibTeX8 e 3 passagens ficam |
| Reimportação idêntica | até **100%** | cache de resultado (P5) |
| Novo documento do mesmo template (worker quente) | Tufte medido **2,55 s** no total; UCD medido 3,4–6,6 s no total (passagem 1 só −0,9–1,5 s) | condicional e com custo de memória; não recupera todo o excedente da 1ª passagem |

## 6. O que NÃO vale a pena

- **Reescrever o LuaTeX/LuaHBTeX, a quebra de linha, o shaping ou a captura.**
  O relatório anterior já mostrou que a quebra de linha é <0,5% da passagem, a
  captura 0,15–0,34 s e o parser 10–80 ms. Nada disso paga o custo de manter
  outro motor ou perder a semântica de nós.
- **Formato de preâmbulo como entrega agora.** O `\dump` só funciona com
  gambiarra no `lua-uni-stage-tables`; o estado Lua e as fontes OpenType não
  são salvos; o carregamento real do Tufte falha. Seria um projeto de
  serialização de estado, não uma otimização.
- **Fixpoint in-house de referências para pular a passagem 3.** Referências
  mudam quebra de linha e paginação; a UCD desloca a frente em até 4 páginas.
  O resultado seria silenciosamente diferente do LaTeX.
- **Persistir só `luatex-cache`/banco de fontes.** O experimento anterior foi
  negativo; o estado quente não é o estado Lua.
- **Passagens paralelas, threads WASM/`SharedArrayBuffer`, recompilar
  capítulos em paralelo.** A passagem é single-thread e o layout é global; a
  soma de resultados de capítulos isolados não reproduz contadores, floats e
  referências.
- **Biber especulativo como caminho principal.** Só ajuda quando há um
  `.bcf` anterior; cache por conteúdo é mais simples e mais seguro para o
  mesmo ganho.
- **Fast path para os templates complexos.** O conteúdo do usuário muda a
  paginação; geometria pré-calculada só valeria para um documento idêntico e
  seria uma bomba de fidelidade.
- **Otimizar o parser/captura antes das passagens.** O relógio está nas
  passagens e no preâmbulo.

## 7. Limitações, riscos e coordenação

- As medições desta rodada são locais (Chrome headless, sem service worker,
  servidor em `127.0.0.1:5391`), com instrumentação que adiciona mensagens por
  passagem. Os valores absolutos variam alguns pontos percentuais; as
  conclusões são sobre proporções e sobre o que os arquivos auxiliares
  demonstram.
- Não medimos memória do worker nem o comportamento em sessões longas; isso é
  pré-requisito para o pool (P7).
- O cache (P5) precisa de invalidação por conteúdo e versão; um cache bom
  demais sem chave completa é pior que não ter cache.
- O POC de formato não chegou a compilar os documentos reais; a conclusão
  negativa se apoia no mecanismo do LuaTeX (documentado e confirmado pelos
  testes de estado Lua) e no erro observado no Tufte. Não foi feito um
  levantamento exaustivo de todas as classes/pacotes.
- Qualquer implementação de cache/pool mexe em `compilar.js` e/ou
  `compilar-navegador.mts`, que são arquivos compartilhados e podem estar
  sendo editados por outros agentes. A investigação não alterou nenhum deles.
  Não há dependência do refactor de `listas.ts` nem dos arquivos do Claude
  para as recomendações; a dependência é da arquitetura atual do worker e do
  motor BusyTeX.

## Referências

- [RELATORIO.md](../../testes/profiling-latex/RELATORIO.md) e JSONs em
  `testes/profiling-latex/resultados/`.
- [COMPILADOR-REESCRITA-RUST-DATAFLOW.md](./COMPILADOR-REESCRITA-RUST-DATAFLOW.md).
- [PACOTES-LATEX-SOB-DEMANDA.md](./PACOTES-LATEX-SOB-DEMANDA.md).
- [compilar.js](../../frontend/public/busytex/compilar.js),
  [busytex_pipeline.js](../../frontend/public/busytex/busytex_pipeline.js),
  [capture.lua](../../frontend/public/busytex/capture.lua),
  [captura.tex](../../frontend/public/busytex/captura.tex),
  [medidas.tex](../../frontend/public/busytex/medidas.tex).
- [compilar-navegador.mts](../../frontend/src/latex/compilar-navegador.mts)
  (vida do worker e cache de serviços).
- Lista de desenvolvimento do LuaTeX, "Compatibility mylatex and lipsum"
  (março/2025): https://tug.org/pipermail/luatex/2025-March/008066.html —
  formatos do LuaTeX não salvam estado Lua nem fontes OpenType.
- Manual do LuaTeX, opção de script de inicialização `--lua`.
- POCs e medições: `/tmp/poc-passagens`.
