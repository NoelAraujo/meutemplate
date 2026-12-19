# Parser LaTeX em várias threads: medições, desenho e recomendação

Data: 2026-12-19. Escopo: importação de ZIP LaTeX
(`persistencia.mts` → `analisarZipComProgresso` → `cliente.mts` →
`worker.mts` → `analisarProjetoLatex`). Este documento mede, compara opções e
propõe um plano. **Nenhum arquivo de produção do parser foi alterado**; os
benchmarks estão em `/tmp/parser-bench` e usam os módulos reais de
`frontend/src/latex`.

## Resumo executivo

1. O parser **já roda fora do fio principal**, em um `Worker` de módulo criado
   em `cliente.mts`. O que não existe é **paralelismo entre tarefas/arquivos**:
   um único worker executa extração, includes, macros e blocos em sequência.
2. Nos três ZIPs grandes, a análise inteira (ZIP → `blocosDoProjeto`) leva
   **64 / 251 / 85 ms** no Node (mediana quente) e **56 / 203 / 94 ms** no
   worker real do Chrome (mediana de 3 chamadas). A compilação BusyTeX, na mesma máquina, leva
   **4,6 / 48,3 / 9,2 s** (rodada quente do relatório
   `testes/profiling-latex/RELATORIO.md`). O parser é **0,4% a 1,2%** do
   tempo de importação com compilação.
3. Dentro do parser, quem domina é `parseLatex`. E dentro dele, na UCD,
   **162,5 ms de 207,5 ms** são `expandirMacros(original, macros)` chamado
   **só para ler os metadados** (`\title`, `\author`, `\date`), depois
   repetido no corpo por `expandirCorpo` (39,4 ms). O parsing de blocos
   propriamente dito custa uns **4 ms**. A extração do ZIP custa 32–56 ms.
4. **Recomendação: não criar um pool de workers agora.** Primeiro eliminar o
   trabalho repetido do parser (expansão de macros para metadados e passadas
   sobre o texto inteiro). Medido num protótipo, a expansão de macros pode
   rodar em blocos com 4 workers e produzir o **mesmo texto** (172.018
   caracteres), mas isso só vira ganho relevante quando o parser passar de
   ~0,5 s no documento real — o que não acontece nesta amostra.
5. Se e quando houver esse caso, o desenho recomendado é um **map-reduce de
   duas fases**: (a) o worker coordenador coleta as definições de macros e as
   remove do texto (uma vez, globalmente); (b) os workers auxiliares expandem
   **pedaços** do texto com a tabela de macros já pronta; (c) o coordenador
   junta os pedaços em ordem e faz o parsing sequencial dos blocos. **Sem
   SharedArrayBuffer e sem COOP/COEP** — o custo de copiar texto é da ordem de
   3 ms por 5 MB, e não é o gargalo.

## 1. Fluxo atual e onde ele para

```
fio principal
  persistencia.mts → cliente.mts
    └─ new Worker(worker.mts)            (um único worker)
         └─ analisarProjetoLatex
             1. extrairArquivosZip      (deflate-raw, entrada por entrada)
             2. lerTextos  (.tex/.ltx/.tikz/.pgf)
             3. candidatosAPrincipal    (varre cada .tex)
             4. expandirIncludes        (DFS textual, com origem por trecho)
             5. removerComentarios
             6. pacotesLocais           (.sty/.cls)
             7. parseLatex
                 7a. metadados: expandirMacros(documento inteiro)
                 7b. expandirCorpo (ambientes + macros)
                 7c. parseBlocos (títulos, ambientes, parágrafos)
                 7d. pós-processamento (referências, rótulos, capa)
             8. resolverImagens / lerBibliografias
             9. resultado → fio principal
fio principal
  10. blocosDoProjeto                    (conversão para blocos do editor)
```

Também é um `Worker` separado o compilador BusyTeX
(`compilar-navegador.mts` → `/busytex/compilar.js`). Ou seja: em uma
importação com compilação existem dois workers, usados **em momentos
diferentes**; não há concorrência entre eles.

## 2. Metodologia

- **Entrada**: os três ZIPs de `/home/nuwell/Downloads`:
  `Modelo_Unip_v2.zip` (principal `UNIP.tex`),
  `UCD_PhD_Thesis_Template.zip` (`UCDThesis.tex`) e
  `A_Tufte_Style_Book_with_VDQI_Title_and_Contents_Page.zip` (`main.tex`).
- **Node v24.12.0**: importa diretamente os `.mts` de produção
  (`zip.mts`, `includes.mts`, `pacotes.mts`, `parser.mts`, `imagens.mts`,
  `blocos.mts`) e reproduz `converterParaProjeto` com `performance.now()`
  entre as etapas. Mediana de 5 rodadas quentes (a primeira é descartada).
- **Navegador**: Chromium 159 headless via CDP, página em
  `http://127.0.0.1:5273` (Vite dev já em execução), com import dinâmico de
  `/src/latex/cliente.mts` e `/src/latex/projeto.mts`. Os ZIPs foram servidos
  por um servidor local temporário na porta 5274 (com CORS), sem copiá-los
  para `frontend/public`. Foram medidas: chamada direta na página, chamada
  pelo worker de produção (com warmup, 3 medidas) e `structuredClone` do
  resultado.
- **Compilação**: números da rodada quente de
  `testes/profiling-latex/RELATORIO.md` (mesma máquina, worker real do
  BusyTeX). O parser não foi medido junto com a compilação no mesmo processo;
  a comparação é pela soma dos tempos medidos separadamente.
- **Protótipos**: `/tmp/parser-bench/bench.mjs` (fases),
  `inside.mjs` (interior de `parseLatex`), `perfile.mjs` (custo por
  arquivo), `browser.mjs` (navegador), `macro-parallel2.mjs` (expansão em
  blocos). Nada disso é versionado nem faz parte da produção.

Limitações: Node e Chrome têm o mesmo motor V8, mas a extração de ZIP e a
inicialização de worker foram medidas no navegador; os números de fase fina
são do Node. Rodadas em `localhost`, sem latência de rede. O parser medido é
o da árvore de trabalho atual (incluindo as mudanças não commitadas da
integração BusyTeX em `imagens.mts`/`persistencia.mts`).

## 3. Medições

### 3.1 Tamanho dos projetos

| Projeto | ZIP | Entradas | .tex lidos | Texto expandido | Includes | Estilos locais | Blocos neutros / editor | Imagens (assets) | .bib |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| UNIP | 7,34 MB | 39 | 24 | 14.945 chars | 11 | 1 (41 KB) | 41 / 46 | 0 | 1 |
| UCD | 6,21 MB | 78 | 30 | 153.041 chars | 26 | 1 (27 KB) | 283 / 332 | 7 (279 KB) | 2 |
| Tufte | 181 KB | 13 | 1 | 50.951 chars | 0 | 0 | 257 / 265 | 11 (183 KB) | 1 |

### 3.2 Fases (ms, mediana quente, Node)

| Etapa | UNIP | UCD | Tufte |
|---|---:|---:|---:|
| Extrair ZIP (`extrairArquivosZip`) | 56,0 | 31,8 | 1,7 |
| Ler/decodificar textos | 0,1 | 0,1 | <0,1 |
| Detectar candidatos | 0,5 | 1,7 | 0,4 |
| Expandir includes | 0,8 | 3,7 | 0,7 |
| Remover comentários | 0,2 | 1,6 | 0,3 |
| Resolver pacotes locais | 1,0 | 0,5 | <0,1 |
| Comandos bibliográficos (regex) | <0,1 | 0,1 | 0,1 |
| **`parseLatex`** | **5,2** | **207,7** | **81,1** |
| Mapear origem dos blocos | <0,1 | 0,1 | <0,1 |
| Resolver imagens | 0,1 | 0,5 | 0,2 |
| Ler bibliografias | <0,1 | <0,1 | <0,1 |
| `blocosDoProjeto` (**fio principal**) | 0,5 | 1,9 | 0,5 |
| **Total da análise** | **63,7** | **250,9** | **85,0** |

### 3.3 Interior de `parseLatex` (ms, rodada dedicada)

Mesma máquina; a coluna "resto" é o que sobra para `parseBlocos` +
pós-processamento. Pequenas diferenças para a tabela 3.2 são ruído de medição.

| Etapa interna | UNIP | UCD | Tufte |
|---|---:|---:|---:|
| `removerComentarios` | 0,2 | 1,7 | 0,4 |
| `lerModeloIta` | 0,2 | 0,2 | <0,1 |
| **`expandirMacros(original, macros)` (metadados)** | **1,4** | **162,5** | **50,0** |
| **`expandirCorpo` (ambientes + macros)** | **1,0** | **39,4** | **30,5** |
| `parseBlocos` + pós-processamento (resto) | 1,1 | 3,7 | ~0,0 |
| **Total `parseLatex`** | **3,9** | **207,5** | **80,8** |

O custo de metadados é expansão de macros do **documento inteiro** para
depois procurar `\title`, `\author` e `\date`. É trabalho duplicado: o
mesmo corpo volta a ser expandido em `expandirCorpo`.

Escala (UCD replicando o corpo, mesmo parser): 153k chars → 250 ms; 248k →
423 ms; 437k → 755 ms; 721k → 1.217 ms. O crescimento é praticamente linear,
**~170 ms por 100k chars**, com a expansão de macros dominando.

Custo por arquivo (UCD, 22 arquivos com `.tex`): a soma dos tempos de
`parseLatex` parando cada arquivo isoladamente é **44 ms**, e o maior deles
(`tex/classicthesis-config.tex`) custa 16 ms. O documento inteiro custa
208 ms. Isolar arquivos, portanto, **não é** uma forma correta nem suficiente
de acelerar: os arquivos não são independentes (§4) e o custo está na
expansão global do texto concatenado.

### 3.4 No navegador (ms)

| Medida | UNIP | UCD | Tufte |
|---|---:|---:|---:|
| Chamada direta na página (`analisarProjetoLatex`) | 27,6 | 165,9 | 53,8 |
| Worker de produção (mediana de 3) | 56,2 | 203,2 | 94,3 |
| Overhead de worker + clone + cópia | ~29 | ~37 | ~41 |
| `structuredClone` do resultado | 0,1 | 2,4 | 1,0 |

A chamada direta na página foi medida depois de aquecida (3 rodadas) para
não atribuir ao worker o custo de JIT. Os valores absolutos diferem dos do
Node porque a descompressão e o JIT do navegador são outros; a comparação
que importa é worker × chamada direta no **mesmo** ambiente: o worker custa
~29–41 ms a mais, soma de inicialização do worker (13–16 ms), do grafo de
módulos, da cópia do ZIP e do agendamento.

Inicialização de worker (Blob module worker, 5 medidas em Chrome): worker
módulo vazio **3,1–5,2 ms**; worker que importa o grafo do parser
(`projeto.mts`) **13,2–16,0 ms**. Portanto, um pool de 4 workers pagaria
~15–25 ms de partida (se criados em paralelo) antes do primeiro trabalho.

Cópias de dados (Node, `structuredClone`): string de 5 MB **~2,9 ms**;
`Uint8Array` de 20 MB **~8 ms**; ~1 MB de objetos **~2,9 ms**. O resultado
da UCD tem 3,4 MB em `JSON.stringify`, mas isso é inflado porque os bytes
das imagens são serializados como números; o clone estruturado real custa
1,7 ms.

### 3.5 Parser × compilação

| Projeto | Parser no worker (ms) | Compilação BusyTeX, quente (ms) | Parser / (parser + compilação) |
|---|---:|---:|---:|
| UNIP | 56 | 4.628 | 1,2% |
| UCD | 203 | 48.340 | 0,4% |
| Tufte | 94 | 9.205 | 1,0% |

A compilação domina de forma decisiva (75–95% do próprio tempo está nos
passes do LuaTeX; ver `RELATORIO.md`). Mesmo que o parser fosse 4× mais
rápido, a importação completa encurtaria cerca de 0,3% (UCD) a 0,9% (UNIP)
nestes projetos.
O único cenário em que o parser é o custo principal é **"importar
simplificado" sem compilação** — e mesmo ali ele custa ~0,2 s.

## 4. Mapa de dependências e o que é paralelizável

| Etapa | Entrada → saída | Depende de | Pode paralelizar? | Custo medido |
|---|---|---|---|---:|
| Inflar ZIP | bytes → arquivos | diretório central; cada entrada é independente | Sim, por entrada (ordenar na volta) | 1,7–56 ms |
| Decodificar textos | bytes → strings | independente por arquivo | Sim, por arquivo | ~0,1 ms |
| Candidatos a principal | textos → nomes | independente por arquivo | Sim, por arquivo | 0,4–1,7 ms |
| Expandir includes | textos → texto + trechos | DFS ordenado, ciclos, pasta base, `subfile`/`import` | Não (ou só a varredura por arquivo, depois juntar em ordem) | 0,7–3,7 ms |
| Estilos locais | preâmbulo + .sty/.cls | ordem do preâmbulo, `\endinput` | DAG; varredura pode, decisão é sequencial | 0,5–1 ms |
| Comentários | texto → texto | linear, global | Sim, por trecho, mas barato | 0,2–1,7 ms |
| **Definir macros** | texto + preâmbulo → tabela | **global**: `definicoesDoCorpo` conta definições no documento todo | **Não** (fase de preparação) | 4,7 ms (protótipo) |
| **Expandir macros/ambientes** | texto + tabela → texto + mapa | tabela pronta; **não** pode cortar chamada de macro ao meio | **Sim, por pedaços seguros** | **162,5 + 39,4 ms** (UCD) |
| `parseBlocos` e pós | texto → blocos | estado compartilhado: título atual, rótulos, citações, sobras, referências entre capítulos | Não sem redesenhar o contexto | 3,7 ms (UCD) |
| Imagens/bibliografia/blocos | resultado → projeto/blocos | mapa de arquivos, pequeno | Não compensa | 0,1–2 ms |

Detalhes importantes de acoplamento:

- **Macros atravessam arquivos.** O preâmbulo, os `.sty`/`.cls` e definições
  únicas feitas no corpo valem para o documento inteiro. `definicoesDoCorpo`
  tira as definições do texto com base na contagem **global** de cada nome.
  Na UCD, o `providecommand{\cs}` no início de um capítulo é preservado na
  expansão sequencial, mas removido se o capítulo for expandido isoladamente
  (protótipo ingênuo: saídas de 173.360 × 172.018 chars, primeira divergência
  nesse comando). Ou seja: **não dá para chamar `expandirMacros` por arquivo
  como está**.
- **O parser de blocos tem estado sequencial.** `ctx.tituloAtual`,
  `ctx.rotulos`, `ctx.citacoes`, `ctx.sobras` e o pós-processamento
  `ajustarReferencias`/`juntarTitulosEmLinha` dependem da ordem global.
- **O mapa de origem é parte do resultado.** `parseLatex` devolve posições
  no texto expandido e o projeto as traduz para arquivo:linha; qualquer
  paralelização precisa devolver mapas com deslocamento global e juntá-los em
  ordem, sem perder um caractere.
- **Determinismo exige merge ordenado.** Não pode depender da ordem de
  chegada dos resultados nem do número de workers.

### 4.1 Protótipo: expansão de macros em blocos

Para testar a hipótese sem tocar na produção, foi feita uma cópia de
`macros.mts` em `/tmp` que separa **preparação** (coletar definições e
remover as do corpo, globalmente) de **expansão** (usar a tabela pronta).
O texto foi cortado em pedaços em fronteiras de linha em branco, fora de
chaves, de verbatim e depois de nomes de comando. Resultado na UCD
(`worker_threads` do Node, workers já iniciados; não inclui startup):

| Modo | Parede (ms) | Soma do trabalho (ms) | Texto idêntico ao sequencial? |
|---|---:|---:|---|
| Sequencial (`expandirMacros` original) | 170,6 | 170,6 | referência |
| Preparar tabela + 2 workers | 4,7 + 95,4 | 101,6 | sim (172.018 chars) |
| Preparar tabela + 4 workers | 4,7 + 54,1 | 81,7 | sim |
| Preparar tabela + 8 workers | 4,7 + 33,6 | 75,4 | sim |

Isso mostra duas coisas: o caminho **correto** é viável e escala; e a
**divisão errada** (chamar a API atual por arquivo/pedaço) muda o resultado.
Não foi medido o custo de carregar as tabelas de macros nos workers (elas são
grandes) nem o mapa de posições real — no protótipo os workers criaram um
mapa identidade local; a integração precisa enviar/derivar mapas e medir isso.

## 5. Opções de arquitetura comparadas

| Opção | O que muda | Ganho esperado | Custos/riscos | Recomendação |
|---|---|---|---|---|
| **A. Continuar em 1 worker** | nada | referência: 56/203/94 ms no Chrome | nenhum novo | base |
| **B. Otimizar o algoritmo (sem threads)** | expandir metadados sem varrer o documento inteiro; reaproveitar a expansão; passada única em `expandirMacros`; mapa mais barato | UCD pode cair de 208 para ~60–100 ms (estimativa a validar); remove trabalho duplicado | refatorar `macros.mts`/`parser.mts`; exige testes de equivalência | **fazer primeiro** |
| **C. Pool de workers com preparação global + expansão em pedaços** | dois workers ou mais; map-reduce de duas fases; parsing de blocos continua sequencial | no protótipo, 4 workers levam a expansão de 171 → ~59 ms na UCD; no total do parser, ganho de ~100–150 ms | protótipo + refatoração para API pura; startup ~15 ms/worker; testes de equivalência; complexidade de orquestração | condicional: só se o parser real passar de ~0,5 s |
| **D. SharedArrayBuffer + COOP/COEP** | memória compartilhada entre workers | zero-copy; mas cópia já custa ~3 ms por 5 MB de texto | cabeçalhos em Vite dev/preview e `backend/serve.py`; `crossOriginIsolated`; afeta recursos de terceiros (TikZJax, Crossref), service worker e BusyTeX; HTTPS/localhost; complexidade de ciclo de vida | **não** |
| **E. Paralelizar `parseBlocos`/por ambiente** | dividir o parser de blocos | no máximo ~4 ms na UCD | contexto e referências compartilhados; resultados não determinísticos se mal cortado; granularidade fina demais | **não** |
| **F. Pool para inflar ZIP** | paralelizar DecompressionStream por entrada | no máximo ~50 ms na UNIP; 32 ms na UCD | memória de várias entradas infladas ao mesmo tempo; pouca relevância | só se extração passar a dominar |
| **G. Acelerar a compilação** | reduzir passes LuaTeX / primeira passagem | dezenas de segundos na UCD | fora do escopo deste documento; é o maior ganho real | **maior prioridade depois de A/B** |

### Sobre COOP/COEP e SharedArrayBuffer

- `SharedArrayBuffer` exige **contexto seguro** e `crossOriginIsolated`, obtido
  com `Cross-Origin-Opener-Policy: same-origin` e
  `Cross-Origin-Embedder-Policy: require-corp` (ou `credentialless`, que não é
  universal).
- No dev, os cabeçalhos teriam de entrar na configuração do Vite
  (`server.headers` e `preview.headers`); na produção, em um único ponto de
  `backend/serve.py` (`end_headers`, ao lado do `Cache-Control`) e no
  servidor de estáticos/preview.
- Isso atinge **tudo** que a página carrega de outra origem: o `fetch` do CSS
  e das fontes do TikZJax (`tikzjax.com`), o `fetch` do Crossref, e qualquer
  recurso do BusyTeX/serviço que não envie `Cross-Origin-Resource-Policy`
  ou CORS. O service worker do BusyTeX também passa a operar em outro
  contexto de isolamento. Há risco concreto de regressão de funcionalidades
  que hoje funcionam.
- **Não precisamos disso** para o desenho C: os textos são clonados por
  `postMessage` (string é imutável, custo medido ~3 ms para 5 MB) e os
  resultados são pequenos. Bytes de imagem podem ir por transferência
  (`transfer` do `ArrayBuffer`), sem cópia e sem SAB. O caso em que uma
  transferência desanexa o buffer merece cuidado: o ZIP em
  `persistencia.mts` é cacheado e reutilizado na escolha de principal/compilação;
  não transferir esse buffer sem redesenhar quem o possui.

## 6. Desenho recomendado

### Fase obrigatória antes de threads: otimizar o trabalho repetido

Prioridades, todas sem novos workers:

1. **Metadados sem expandir o documento inteiro.** Ler `\title`, `\author`,
   `\date` a partir de uma expansão localizada (grupos dos comandos) ou
   reaproveitar a expansão que `expandirCorpo` já fará. Elimina a chamada
   dupla que hoje custa 162,5 ms na UCD.
2. **Refatorar `expandirMacros`** para uma varredura por caracteres/tokens,
   em vez de repetir, para cada macro e por até 8 passadas, um
   `texto.matchAll`, `intervalosLiterais` e a reconstrução do texto **e do
   mapa** inteiros. O protótipo de separação preparação/expansão mostra que a
   API pode ser dividida sem mudar o resultado.
3. **Mapa de posições mais barato** (por exemplo, `Int32Array` em vez de
   `number[]`, e só quando necessário), para reduzir GC e pico de memória.
4. Opcional e só se houver tarefa longa no fio principal: mover
   `blocosDoProjeto` para o worker (hoje 0,5–1,9 ms, então é baixa
   prioridade) e transferir os buffers das imagens de volta.
5. Meta de saída: UCD ≤ ~100 ms no parser, mantendo `ProjetoLatex` idêntico.
   Se isso for atingido, **não** implementar o pool.

### Fase condicional: pool de workers (se o parser continuar > ~0,5 s)

Se o parser continuar caro em documentos reais (ex.: arquivo único de 700k+
chars, ou vários MB), o desenho é:

**Topologia.** O fio principal continua sendo a porta de progresso e
cancelamento. O `worker.mts` atual vira o coordenador: extrai o ZIP, expande
includes, prepara a tabela de macros e faz o parsing sequencial final. Para as
tarefas de expansão, cria (ou recebe do fio principal, por `MessagePort`) N−1
workers auxiliares — todos criados pelo fio principal, para **não depender de
workers aninhados**. O coordenador distribui pedaços e junta os resultados.
Nada de transformar o fio principal em parser.

**Número de workers.** `k = clamp(hardwareConcurrency − 1, 1, 4)`; em celular,
1 ou 2. Deixar um núcleo livre para o worker do BusyTeX (a compilação vem
logo depois) e para a interface. Não criar o pool para documentos pequenos:
usar o worker único atual abaixo de um limiar medido (por exemplo, texto
expandido < ~300k chars). O pool é efêmero por importação; termina ao final ou
no cancelamento. Não reutilizar workers entre importações sem política de
ociosidade.

**Particionamento.** Depois da fase global de preparação (comentários
removidos, definições coletadas e removidas), o texto é cortado em pedaços
ordenados:
- preferir fronteiras de arquivo dadas por `TextoExpandido.trechos`;
- em arquivo único, cortar em linha em branco de nível superior, **fora** de
  chaves, de ambientes `verbatim`/`lstlisting`/`minted`, de literais inline e
  **nunca** imediatamente depois de um comando (o argumento poderia ficar no
  pedaço seguinte);
- guardar para cada pedaço o deslocamento absoluto no texto, para remontar o
  mapa de origem;
- tamanho-alvo de 100–250k chars e no máximo 2k pedaços, para limitar o
  número de mensagens.
Cada pedaço é uma unidade pura: recebe `{ texto, tabelaDeMacros }` e devolve
`{ textoExpandido, mapa, deslocamentos }`. A expansão de ambientes/macros roda
aí. O parser de blocos **não** vai para os auxiliares: continua no
coordenador, em ordem, com o contexto atual.

**Ordem e determinismo.** O coordenador junta os pedaços **pelo índice**, não
pela ordem de chegada; os mapas são concatenados com deslocamento global. A
tabela de macros e os limites de corte são determinísticos (não dependem de
tempo nem de qual worker pegou qual pedaço). Ids de blocos continuam sendo
gerados depois, na ordem final. Resultado deve ser idêntico ao do caminho
sequencial, byte a byte no texto e com a mesma ordem de avisos, citações,
descarte e blocos.

**Mensagens.** Enviar só texto (strings) e a tabela de macros; nunca o mapa de
imagens nem o ZIP inteiro. Se a tabela de macros for grande, serializá-la uma
vez e reutilizá-la nas tarefas, medindo o custo de clone. Resultados são
strings + mapas compactos. Transferir buffers de imagem só na resposta final
ao fio principal, com `transfer`, e só se ninguém mais os usar.

**Progresso e cancelamento.** O progresso passa a ser
`etapasFixas + (pedaçosConcluídos / total)`, sempre monotônico e
determinístico; o worker atual já reporta 16/32/48/68/86/96%. Cancelar deve
terminar o coordenador e todos os auxiliares, fechar os `MessagePort`, limpar
listeners e não deixar promessas pendentes. Abortar durante a criação do pool
também precisa encerrar os que já subiram.

**COOP/COEP/SAB.** Nenhum. Se um dia o custo de cópia virar gargalo (não é o
caso: ver §5), reavaliar com medição antes de mexer em cabeçalhos.

## 7. Plano de implementação em etapas

1. **Etapa 0 — base de comparação.** Versionar um harness de benchmark fora do
   código de produção (ou em `testes/profiling-latex`, como o relatório da
   compilação) e um teste de equivalência do parser sobre os três ZIPs e as
   fixtures de `frontend/src/latex/fixtures`. Guardar como baseline o
   `ProjetoLatex` e o resultado de `blocosDoProjeto` com ids determinísticos.
   Critério: números reproduzíveis e baseline salvo.
2. **Etapa 1 — otimização sem threads.** Remover a expansão de metadados do
   documento inteiro; dividir `macros.mts` em preparação/expansão; passada
   única; mapa mais barato. Critério: saídas idênticas em todos os casos do
   corpus; UCD ≤ ~100 ms no parser local (medir); nenhum teste existente
   quebra.
3. **Etapa 2 — limpeza no fio principal (opcional).** Se houver tarefa longa,
   mover `blocosDoProjeto` para o worker e transferir assets; medir tarefas
   longas com `PerformanceObserver('longtask')`. Hoje o ganho é ~1–2 ms.
4. **Etapa 3 — pool condicional.** Só se projetos representativos
   continuarem acima do limiar (definir em ≥ 500 ms de parser após a Etapa 1).
   Implementar: API pura de expansão por pedaço; cortador com invariantes;
   coordenador com tabela pronta; pool limitado a 4; atrás de flag
   (constante de comportamento, não de plano). Critério: equivalência total
   com o caminho sequencial; ganho medido no parser ponta a ponta ≥ ~25% no
   corpus grande; nenhum uso do pool em documento pequeno; custo de startup
   contabilizado.
5. **Etapa 4 — acompanhar a importação completa.** Medir parser + compilação;
   se o ganho no total ficar abaixo de ~1%, não evoluir o pool e voltar o
   esforço para os passes da compilação (o maior custo). Só então considerar
   paralelizar a extração de ZIP ou outras etapas.

## 8. Critérios de aceite e testes

- **Equivalência**: para cada ZIP/fixture, `analisarProjetoLatex` no caminho
  paralelo deve ser profundamente igual ao sequencial em todos os campos:
  blocos, avisos (mesma ordem), citações, descartes, includes, bibliografias,
  comandos bibliográficos, assets (bytes iguais), usados/ignorados, metadados e
  origem (`arquivo`/`linha`). Comparar também `blocosDoProjeto` com gerador de
  id determinístico.
- **Casos de risco**: definições de macro no corpo (`providecommand` repetido,
  `newcommand` único), `\ifstrequal`/`\mtIfDifferent`, redefinição no meio do
  texto, ambientes `verbatim`/`lstlisting`/`minted`, `subfile`, `import`,
  includes repetidos/ciclo, `label`/`ref` entre capítulos, vários candidatos a
  principal, figuras TikZ/imagens, bibliografia BibTeX/biblatex.
- **Determinismo**: rodar com 1, 2, 3 e 4 workers e com atrasos artificiais
  diferentes nos auxiliares; o resultado deve ser sempre o mesmo. Nenhuma
  decisão de corte pode depender do relógio ou da carga.
- **Invariantes do corte**: nenhum pedaço pode terminar dentro de grupo,
  literal, definição de macro ou entre comando e argumento; a concatenação dos
  pedaços deve reproduzir exatamente o texto preparado e o mapa global.
- **Desempenho**: pool só acima do limiar; documentos pequenos não podem
  regredir mais de 5%; ganho de parede do parser no corpus grande, incluindo
  startup e mensagens; nenhuma tarefa > 50 ms no fio principal durante a
  análise; medir CPU e memória.
- **Cancelamento e ciclo de vida**: abortar em cada fase (extração, preparação,
  expansão, merge) encerra todos os workers, não deixa mensagens tardias e
  rejeita com `AbortError`; progresso monotônico até 100%; importações
  repetidas não acumulam workers.
- **Compatibilidade**: Chrome, Firefox e Safari; `Worker` ausente → caminho
  atual; `hardwareConcurrency` 1/2/4; sem depender de workers aninhados; sem
  mudança de isolamento. Se algum dia houver SAB: testar Vite dev, preview e
  `backend/serve.py`, `crossOriginIsolated`, e que TikZJax, Crossref, service
  worker e BusyTeX continuam funcionando.
- **Regressão funcional**: `node frontend/src/**/*.test.mjs` e os testes de
  importação existentes devem continuar passando (respeitando as falhas
  preexistentes conhecidas descritas no `AGENTS.md`).

## 9. Riscos

| Risco | Consequência | Mitigação |
|---|---|---|
| Semântica de macros atravessar pedaços | resultado diferente do sequencial (já observado no protótipo ingênuo) | preparação global obrigatória; cortes fora de grupos/literais/comandos; teste de equivalência como porteira |
| Mapa de origem errado | arquivo:linha incorretos e `label` ligado ao título errado | mapa global por deslocamento; testes de origem; não cortar dentro de macro/ambiente |
| Ordem de avisos/citações/blocos | saída não determinística | juntar por índice; definir todas as coleções no coordenador, em ordem |
| Startup e mensagens anularem o ganho | pool mais lento que o worker único | limiar de tamanho; pool reutilizado só na importação; medir parede com startup |
| Oversubscrição/competição com a compilação | UI e compilação mais lentas | limitar a 4 (ou 2); liberar workers antes da compilação; medir com CPU ocupada |
| Memória (mapas e texto em vários workers) | pico alto em celular | `Int32Array`; pedaços limitados; desligar pool em memória baixa; medir |
| Clonar/desanexar buffers | ZIP reutilizado para compilação/candidatos quebra | não transferir o ZIP cacheado; transferir só assets finais |
| COOP/COEP e SAB | recursos de terceiros, service worker e BusyTeX podem quebrar | evitar SAB; se necessário, mudança de cabeçalhos em um só lugar e matriz de testes de compatibilidade |
| Complexidade e dois caminhos | regressões difíceis de ver | uma única implementação, decisão apenas de agendamento; equivalência automatizada |
| Limites (5 MB de texto, 240 MB de imagens) | pior caso maior que a amostra | medir caso sintético; não paralelizar antes de resolver o custo algorítmico; memória do pool |

## 10. O que considerar antes de implementar

- **Há projeto real em que o parser domina?** A amostra tem 3 ZIPs e o pior
  parser (UCD) leva 0,2 s contra 48 s de compilação. Sem esse caso, o pool não
  se paga. Definir o limiar com dados, não com a intuição.
- **"Importar simplificado"** pode ter outro orçamento (sem compilação). Se
  esse modo for o alvo, a Etapa 1 (algoritmo) ainda vem antes do pool.
- **Concorrência**: o pool competirá com o worker do BusyTeX na mesma
  máquina; decidir se o parser deve manter workers vivos durante a compilação
  (a recomendação é encerrá-los).
- **Navegador e dispositivo**: `hardwareConcurrency` baixa, celular, memória
  e bateria; a política de N precisa ser conservadora.
- **Custo de manutenção**: o parser é uma das poucas peças com semântica
  sutil de macros e origem; cada novo caminho paralelo multiplica testes.
  Manter um caminho só, com o pool apenas como estratégia de execução, é
  menos arriscado.
- **Antes de qualquer merge**: provar equivalência nos casos de risco
  (tabela da §8) e comparar com a compilação; se o objetivo for o tempo
  percebido de importação, atacar os passes do LuaTeX tem mais retorno.

## 11. Resultado da implementação (Fase 1 — sem threads)

Implementado em 2026-12-19, sem workers novos. Arquivos de produção alterados:
`frontend/src/latex/macros.mts`, `frontend/src/latex/ambientes.mts` e
`frontend/src/latex/parser.mts` (mais dois testes de regressão em
`frontend/src/latex/latex.test.mjs`).

O que mudou:

- **Metadados sem expandir o documento inteiro.** `parseLatex` prepara a
  tabela de macros uma vez e `expandirTrechosComComandos` devolve só os
  trechos que podem conter `\title`, `\author`, `\date` ou
  `\publisher` (inclusive comandos produzidos por macros, com a ordem do
  texto expandido). A leitura de `lerMetadados` continua a mesma.
- **Preparação separada da expansão.** `prepararMacros` coleta definições,
  remove as definições únicas do corpo e monta uma tabela de macros reutilizável;
  `expandirMacros` continua exportada com o mesmo contrato (agora com mapa
  `Int32Array`). Cada passada faz uma única varredura dos nomes da tabela
  (regex combinada) em vez de um `matchAll`/`intervalosLiterais`/reconstrução
  por macro; macro chamada dentro do corpo de outra é expandida na mesma
  passada com controle de recursão. `\ifstrequal`/`\mtIfDifferent` também
  roda numa varredura única.
- **Mapa mais barato.** `TextoComMapa.mapa` passou de `number[]` para
  `Int32Array`, montado por segmentos (cópia com `set/subarray` e
  preenchimento com `fill`), e só é construído quando pedido; a leitura de
  metadados e `expandirAmbientes` sem trocas não alocam mapa.
- `intervalosLiterais` evita `slice` do texto a cada ambiente literal e tem
  caminho rápido quando não há literal; `definicoesDoCorpo` usa um ponteiro
  sobre os intervalos já ordenados.

### Medições (Node, mediana quente, mesma máquina)

| Etapa (ms) | UNIP antes → depois | UCD antes → depois | Tufte antes → depois |
|---|---:|---:|---:|
| `parseLatex` total | 3,25 → 2,66 | 221,2 → 10,7 | 89,2 → 8,5 |
| fase de metadados | 1,52 → 0,50 | 170,1 → 2,9 | 48,2 → 2,4 |
| `expandirCorpo` | 0,89 → 0,58 | 41,9 → 2,2 | 31,9 → 2,8 |

Meta da §6 atingida com folga: UCD em **~10,7 ms** no `parseLatex`
(≤ ~100 ms). O total da análise de um ZIP (inclui extração) caiu de 257 ms
para 48–80 ms na UCD e de 92 ms para 13 ms na Tufte; na UNIP a extração do ZIP
domina e o total fica em ~36–43 ms (variação de carga).

No Chrome real (Chromium 159, Vite em `127.0.0.1:5273`, mediana de 3):

| Medida (ms) | UNIP antes → depois | UCD antes → depois | Tufte antes → depois |
|---|---:|---:|---:|
| chamada direta na página | 27,6 → 26,2 | 165,9 → 44,8 | 53,8 → 11,6 |
| worker de produção (`analisarZipLatex`) | 56,2 → 53,0 | 203,2 → 77,6 | 94,3 → 43,2 |

O worker real da UCD agora fica abaixo de 100 ms. A importação real pela
interface (Tufte, “importar simplificado”) foi validada no navegador: projeto
criado com 26 páginas e metadados/capa preenchidos.

### Equivalência e testes

- `parseLatex`, `ProjetoLatex` completo e `blocosDoProjeto` (ids
  determinísticos) têm o mesmo SHA-256 canônico antes/depois nos três ZIPs
  (UNIP, UCD e Tufte), incluindo meta/modelo, blocos, origem/fonte, avisos,
  descartes, citações, imagens, bibliografias e usados/ignorados.
- Fuzz diferencial antigo × novo: 400 casos de expansão de macros/corpo e 800
  casos de metadados, sem divergências (exceto uma construção artificial em que
  uma macro redefinida como `\title` era expandida dentro da própria
  declaração; o resultado novo é o texto correto e o caso não ocorre no corpus
  nem nos testes).
- `node --test frontend/src/latex/*.test.mjs`: 93 passando, 2 pulados (faltam
  `brazil.ldf`/pacotes abnTeX2 nesta máquina), 0 falhas.
- `cd frontend && npm run build`: build e prebuild passam (o prebuild não
  alterou `frontend/public/busytex/`). `npm run typecheck` também passa.

