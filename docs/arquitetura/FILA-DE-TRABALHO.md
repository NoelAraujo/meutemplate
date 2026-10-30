# Fila de trabalho — o que fazer, em ordem

> **Para quem chega agora:** leia `AGENTS.md` (armadilhas que já quebraram em
> produção) e `PLANO-OPEN-CORE.md` (a arquitetura e o *porquê* de cada decisão).
> Este documento é só a **ordem de execução**: o quê, onde, como provar, e onde
> tem armadilha.
>
> O plano diz *por que a fronteira é assim*. A fila diz *o que fazer amanhã*.
>
> **CSS em camadas — concluído em 2026-10-30:** 105 → 1 importante
> estrutural, zero em componentes/perfis/impressão; orçamento conferido no
> prebuild. Plano e provas em `PLANO-CAMADAS-CSS.md` e
> `css-camadas/RESULTADO.md` (inclui a resolução dos alertas do gate de publicação).

---

## Como trabalhar aqui (o que não é óbvio)

**Os dois repositórios.** O produto são dois repos irmãos dentro da pasta única:

```
~/Documents/meutemplate.com.br/
├── meutemplate/      ← PÚBLICO: o editor (é aqui que quase tudo acontece)
└── enterprise/       ← PRIVADO: contas, cobrança, execução de servidor
```

**Verificação obrigatória antes de dizer "pronto":**

```sh
cd ~/Documents/meutemplate.com.br/meutemplate
node scripts/verificar-fronteira.mjs              # as cinco regras da fronteira
node scripts/verificar-fronteira.mjs --publicacao # + o portão de publicar
cd frontend && npm run build                       # o build (Vite)
node --test src/**/*.test.mjs                      # 6 falhas PRÉ-EXISTENTES, não suas
cd .. && node --test packages/capacidades/src/index.test.mjs
python3 testes/reconstrucao-svelte/testes-isolados.py   # 8/8 no Chromium
```

**Três armadilhas que custam tempo:**

1. **`X.mts` ≠ `X.js`** — módulo puro vs. wiring do DOM. Trocar um import desses
   mata botões **sem erro no console**. Detalhe em `AGENTS.md`.
2. **O link do CLI do Railway é chaveado pelo caminho absoluto da pasta.** Depois
   de mover o repo, `railway link` de novo — senão `volume`, `domain` e
   `deployment` reclamam de *"no service linked"*.
3. **O repo está linkado ao SINALIZADOR, não ao web.** Comandos como
   `railway volume add` (que não aceitam `--service`) agem no serviço linkado.
   **Relink ao serviço certo antes de qualquer mutação de infra.**

**A fronteira, em uma frase:** o editor pergunta por **capacidade**
(`cloud.compilar`), nunca por plano. Preço, conta e sessão não entram neste
repositório — o lint `sem-cobranca` reprova, e ele é sobre **código**, não sobre
prosa (o plano precisa poder escrever "Stripe" para descrever a fronteira).

---

## A fila

### T1 · Volume no Railway — os dados somem a cada deploy

**Por quê:** o serviço web **não tem Volume**, e o container grava em `/data`
(`MEUTEMPLATE_DATA_DIR`, no `Dockerfile`). Resultado: **todo projeto e toda imagem
criados no site somem no próximo deploy** — inclusive as figuras geradas pelo
painel de nuvem. O `DEPLOY-RAILWAY.md` manda criar o volume desde sempre; nunca
foi feito.

**Onde:** Railway, serviço `meutemplate` (o web). O sinalizador não guarda dados.

**Não confunda com o volume do enterprise (conferido em 2026-10-06).** O projeto
tem **um** volume — `meutemplate-enterprise-volume`, do serviço
`meutemplate-enterprise`, montado em `/data` para o banco de contas. Ou seja:
`railway volume list` **devolvendo um volume não significa que o web está
resolvido**; confira a qual serviço ele pertence:

```sh
railway api 'query($id: String!) { project(id: $id) { volumes { edges { node { name volumeInstances { edges { node { mountPath serviceId } } } } } } } }' \
  --variables '{"id":"0dc3d365-dee0-4652-a2bd-28677e935aa4"}'
```

**Como:**
```sh
cd ~/Documents/meutemplate.com.br/meutemplate
railway link -p meutemplate -e production -s meutemplate   # ⚠️ o link aponta ao sinalizador
railway volume add --mount-path /data                      # NÃO aceita --service: age no serviço LINKADO
railway volume list
```

**Aceite:** o volume aparece ligado ao serviço `meutemplate` (não ao sinalizador
nem ao enterprise); criar um projeto no site, gerar uma figura no painel de nuvem,
fazer um redeploy, e **os dois continuarem lá**.

**Armadilhas:**
1. O volume é por serviço e `railway volume add` **não aceita `--service`** (CLI
   5.63.1): sem relinkar, ele vai para o sinalizador — que não usa `/data` para
   nada — e o web continua efêmero *parecendo* resolvido.
2. **Anexar o volume não ressuscita os dados de agora.** Ele nasce vazio e o
   primeiro deploy depois de anexar troca o container: o que estiver em `/data`
   naquele instante se perde. O conserto vale do deploy em diante — avise quem
   estiver com trabalho no site.

---

### T2 · Remote e backup — o repo privado não tem cópia nenhuma

**Por quê:** `git remote -v` está vazio nos **dois** repos. O `enterprise/` não tem
cópia além deste disco, e é onde estão os preços e o desenho de contas.

**Como:** crie **primeiro o repositório privado** (`meutemplate-enterprise`) — ele
não tem pendência de licença. O público só depois de T3 e T4.

```sh
cd ~/Documents/meutemplate.com.br/enterprise
git remote add origin <url-privada> && git push -u origin master
cd ../meutemplate
git remote add origin <url-publica> && git push -u origin main   # ver T5 antes!
```

**Aceite:** `git remote -v` mostra `origin` nos dois; um clone de teste recupera
os arquivos.

**Armadilha:** **não** torne o repositório público antes de T3 e T4. O gate
`--publicacao` existe para isso — e ele só cobre o que está **versionado**.

---

### T3 · Fechar a renomeação: as chaves de `localStorage`

**Por quê:** é o **último item de substância** do
`RENOMEACAO-MEUTEMPLATE.md`, e a janela é **agora**: a base de usuários é zero.
Depois custa o mesmo e arrisca documento de terceiro. Hoje há **15 chaves**
`artbook-*` no código.

**Onde:** espalhadas em `frontend/src/` e `frontend/svelte/src/`. Levante com:
```sh
grep -rhoI "'artbook-[a-z0-9-]*'" --exclude-dir=node_modules --exclude-dir=dist \
  frontend/src frontend/svelte | sort -u
```

**Como:** **centralize** num módulo único (ex.: `frontend/src/armazenamento.mts`)
que monta a chave e faz a migração no boot. Quatro delas são **namespaces
dinâmicos** e o shim precisa tratar prefixo, não chave exata:
`artbook-cola-<sala>`, `artbook-versoes-<id>`, `artbook-cli-<x>`,
`artbook-formato-<n>`.

**Aceite:** teste Node que prova (a) a chave antiga é lida, (b) o valor é copiado
para a nova, (c) o shim é idempotente; e o E2E mostrando que tema, zoom e memória
de página sobrevivem.

**Armadilha — esta é séria:** `artbook-doc-v2`, `artbook-projeto-atual` e
`artbook-projetos` guardam **documentos do usuário**. O shim **copia**, nunca
move; a origem só sai depois de a leitura nova estar confirmada.

---

### T4 · Auditoria de licenças do `vendor/`

**Por quê:** é o **último bloqueio técnico** de publicar sob AGPL. O GitLab
documenta que ferramenta automática **não vê código vendorizado**
(`PESQUISA-OPEN-CORE.md` §3), e o `NOTICE` de hoje ainda diz "auditoria PENDENTE".

**Onde — os caminhos são `frontend/vendor/`, não `vendor/`:**
`frontend/vendor/{mathlive,nuwell-plot,sortable,cola,bergamot}`. Já têm licença
própria: `mathlive/LICENSE.txt`, `cola/LICENSES`, `bergamot/LICENSE`+`NOTICE.md`.
Confirmar os outros dois.

**Como:** para cada uma, identificar a licença, conferir compatibilidade com
AGPL-3.0 e preencher o `NOTICE` com **nome, licença e origem**. Opcional: um
`license-checker` no CI para as dependências npm.

**Aceite:** `NOTICE` sem o aviso de pendência, listando cada biblioteca; a mesma
lista no `PLANO-OPEN-CORE.md` §3.1 (hoje com caminhos errados).

**Armadilha:** `frontend/vendor/nuwell-plot/motor.mjs` é um **bundle gerado**
(Plotly + mathjs + nerdamer). Vale a licença de **cada componente embutido**, não
a do arquivo. O `construir.sh` e o `origem/` da pasta dizem de onde veio.

---

### T5 · Publicar o repositório (só depois de T3 + T4)

**Por quê:** é o objetivo do `PLANO-OPEN-CORE.md`, e agora está bloqueado por
T3/T4 e por dois itens pequenos.

**Pré-requisitos:**
- T3 e T4 concluídos, e `--publicacao` passando (gate aprovado em 2026-10-30
  após confirmação autoral da classe e registro de procedência do logo ITA).
- Preencher o titular no `NOTICE` (está `<TITULAR — PREENCHER>`).
- Bot de aceite do CLA (hoje o aceite é manual na PR).
- **Resolver a branch.** O repo está em `feat/lista-blocos-por-pagina`, com um
  `main` que ficou para trás e várias outras branches. Publicar um repo numa
  branch de feature é confuso: consolide em `main` e publique essa.

**Aceite:** clone limpo roda `./scripts/abrir.sh` e tem o editor **completo**,
offline, sem conta e sem uma linha de nuvem; `--publicacao` passa.

---

### T6 · Compilação LaTeX em sandbox — **antes** das contas e da cobrança

**Por quê:** é a maior alavanca das três — e o plano estava na ordem errada.

- **É o maior custo** e a comodidade que ninguém replica em casa.
- **É o paywall mais defensável:** sem sandbox, o usuário tem acesso ao
  filesystem, à rede e às variáveis do container durante a compilação. O Overleaf
  documenta exatamente isso como motivo de o recurso ser exclusivo da versão paga.
- **É o que torna a costura real:** hoje `packages/capacidades` **não tem
  consumidor no app** — só o próprio teste. O que está ligado são os *slots* de
  conta (`@app/enterprise`). O primeiro recurso que pergunta
  `tem('cloud.compilar')` prova a arquitetura de ponta a ponta.

**Onde:** `enterprise/workers/latex/` (privado) + a capacidade pedida pela
`enterprise-ui`. No aberto, **nada** — a degradação é o stub.

**Desenho de referência** (o do CLSI do Overleaf): API de compilação numa porta,
relatório de carga noutra, **container efêmero por compilação**, `--no-shell-escape`,
limite de tempo e fila.

**Aceite:** no build hospedado o botão compila pelo servidor; no self-host ele não
existe e o `Ctrl+P` do navegador continua funcionando. Nenhuma linha disso no
repositório público.

---

### T7 · Plano de controle (contas, cobrança) — só com usuário real

O `PLANO-MONETIZACAO.md` (privado) tem um catálogo de ~20 comodidades. **A chance
de acertar quais duas importam sem ninguém usando é baixa.** O que vem antes:
colocar o editor na mão de ~10 alunos e ver onde travam — o catálogo encolhe
sozinho. O desenho de contas está em `PLANO-GERENCIAMENTO-USUARIOS.md` (privado).

---

### T8 · Pré-textuais das teses ITA e UNIFESP, e o estilo Vancouver da UNIFESP — feito

**Onde:** `frontend/src/perfis/pretextuais-{ita,unip}.mts` são o modelo a copiar;
o registro do bloco está em `src/blocks/registry/blocos/pretextuais-*.ts` e em
`src/blocks/catalogo.mts`; o paginador monta as folhas em
`src/paginar/capitulos.ts` (`fatiasPretextuaisUnip`, e o ramo `tgIta` no fim).

**Feito:** as DUAS teses geram folhas pré-textuais.

- `tese-ita`: folha de rosto com natureza e banca, verso com CIP + referência +
  cessão, dedicatória, agradecimentos, epígrafe, resumo, abstract, listas,
  sumário e errata — na ordem da `ita.cls`. O bloco `pretextuais-ita` serve
  graduação e pós, e o gerador é escolhido pelo perfil.
- `tese-unifesp`: bloco **próprio** (`pretextuais-unifesp`), porque a lista de
  folhas divergem da UNIP. Capa, folha de rosto, ficha no verso, folha de
  identificação, aprovação, declaração de uso de IA, resumo e abstract
  ESTRUTURADOS, sumário, listas e errata — na ordem da norma 4.1, com a
  numeração romana começando em "iii" na folha de identificação.
- **Vancouver da UNIFESP — feito.** `frontend/src/bibliografia-vancouver.mts`
  (autoria com até 6 nomes e "et al.", artigo/livro/tese/capítulo, `(1)`,
  `(1,4)`, `(1-3,7)`, abreviação de páginas do NLM e `doi:`) e
  `frontend/src/perfis/estilo-citacao.mts`, que escolhe o sistema **pelo
  perfil** (`tese-unifesp` → numérico, o resto → autor-data). A numeração sai da
  ORDEM DE CITAÇÃO, não da ordem dos blocos no arquivo. Cuidado: o `meio()` do
  registry precisa repassar `estiloCitacao`, senão a lista sai numérica e a
  chamada no texto continua autor-data — foi o primeiro bug.
- **A capa na contagem da numeração** (item 146 do checklist): o modelo do TG
  ITA imprime "iv" na 4.ª folha, logo lá a capa CONTA; o manual da UNIP e o
  modelo da UNIFESP contam a partir da folha de rosto, logo a capa NÃO conta.
  `contaFolha` marca folha a folha, e cada perfil tem a sua convenção — não
  unifique as duas.

Provados por `testes/mockup-tcc/conferir-pretextuais-gerados.py` (roda o gerador
e compara a tinta com `Tese_ITA_Pos/tese.pdf`, com o `4.Modelo_TG.pdf` do TG,
com o `.docx` da UNIFESP e com a lista de referências Vancouver) e por
`pretextuais-tese-ita.test.mjs` / `pretextuais-tese-unifesp.test.mjs` /
`citacao-vancouver.paginar.test.mjs`.

**O que falta:** a bibliografia consultada, a exportação LaTeX do estilo numérico (o
`toTeX` devolve vazio nos perfis acadêmicos) e um botão na interface para trocar
o sistema de citação. Os apêndices/anexos em arábicos da UNIFESP, a folha de
registro da Tese ITA e a errata **já saíram** (itens 80/81, 134 e 54 do
checklist).

**O sumário (item 147 do checklist) — feito, e com uma armadilha.** A coluna de
títulos não pode ser um `flex-basis` fixo por nível: o modelo do TG alinha os
títulos dos níveis 2 a 4 numa coluna só (46,95 mm), e a UNIFESP desenha colunas
escalonadas (35,05 / 42,05 / 52,03). São desenhos DIFERENTES, e os dois estão
certos para a sua instituição:

- `tg-ita`: a margem sai do indicativo mais largo do documento
  (`margensDosIndicativos`, em `pretextuais-ita.mts`), com o modelo como piso;
- `tese-unifesp`: `flex-basis` por nível no `.num`, com o nível 4 sem caixa;
- `tcc-unip`: linear, sem coluna nenhuma.

A armadilha: o CSS da UNIFESP mira `.indicativo`, classe que o **mockup** emite e
o **gerador** não emitia — a regra valia no `conferir-perfis.py` e não valia no
editor. Ao mexer nesse CSS, rode os DOIS: `conferir-perfis.py` (mockup) e
`conferir-pretextuais-gerados.py` (gerador). E cuidado com
`li.nivel-1 { margin-top }`: o mockup usa `nivel-1` também nas entradas
pré-textuais, e o vão de 2,11 mm entrava em nove linhas (17 mm de deslocamento).

Quem mede as colunas é `medir-sumario.py` (`--conferir` cobra a regra de cada
perfil); a âncora do `conferir-pretextuais-gerados.py` é **por span**, porque a
âncora por linha devolve o x do INDICATIVO e não o do título.

**O índice (item 82 do checklist) — feito, e é o último elemento que faltava.**
A NBR 6034:2004 é a norma mais pobre das treze em regra de FORMATO: não fixa
pontilhado (verificado) nem a posição do número de página, e nenhum dos quatro
modelos oficiais traz um índice. O que ela fixa está implementado, com a seção:

- `blocks/indice.mts` (puro): ordena sem acento e sem caixa, descarta o cabeçalho
  repetido, monta as **faixas** de páginas consecutivas (`12-15`, §6.12 a)) e
  separa as remissivas `ver` / `ver também` (§3.7).
- O bloco `indice` é pós-textual e o paginador o abre como capítulo: é o ÚLTIMO
  elemento (NBR 14724:2024, Esquema 1).
- `paginar/indice.ts` (`preencherIndice`) roda no FIM do `paginar()`, depois de
  `numerarFolios`: as páginas de cada termo só existem depois de numerar. É o
  mesmo caminho do sumário, e o `item.f.html` é mutável de propósito.
- **Subcabeçalho** (§6.7): o traço no começo da linha (`- Combate`, `-- Químico`)
  dá o nível, com recuo progressivo. Um subcabeçalho só aponta para a folha que
  traz o **assunto E o aspecto** — procurar o subcabeçalho sozinho acharia a
  palavra em qualquer contexto.
- **Continuação** (§6.8): a folha que continua o índice repete o título e diz
  "(continuação)".

Três armadilhas cobraram preço aqui, e as três eram SILENCIOSAS:

1. **A folha de continuação não tem `capituloId`.** O paginador só marca o
   `capituloId` na folha de **abertura** do capítulo. Identificar as folhas do
   índice por ele dá UMA folha — e as folhas seguintes ainda imprimiriam os
   próprios termos, fazendo o cabeçalho "achar a si mesmo". O certo é identificar
   pelo `data-id` do bloco em cada fatia (o `attr()` já emite).
2. **O gancho do subcabeçalho vem escapado.** O gancho é `pai>filho`, e o `esc()`
   grava `&gt;` no atributo: quem procurar a chave crua no mapa não acha, e o
   subcabeçalho sai sem página **sem erro nenhum**. Desescape antes de consultar.
3. **O medidor falso contava lista como texto corrido.** O `test-dom.mts` estima
   a altura pelo texto visível, então um `<ul>` de 25 entradas valia três linhas
   e um índice de 80 termos "cabia" numa folha — o caso de continuação não tinha
   como ser provado. `</li>` passou a encerrar LINHA. Depois disso a suíte
   inteira foi rodada: as 6 falhas de base continuam as mesmas.

Provado por `blocks/indice.test.mjs` (9 casos), por `paginar.indice.test.mjs`
(7 — a faixa, o nível no DOM, a continuação) e por 5 regras comuns do
`conferir-conformidade.py`, uma delas **geométrica**: o recuo progressivo é uma
RELAÇÃO entre linhas, e medir a borda do `<li>` não serve — ele é um flex
container, e o `padding-left` empurra o conteúdo.

**O resumo estruturado da UNIFESP (itens 63 e 65) — feito, e o defeito era medido.**
O `.docx` oficial (p.11) imprime as subdivisões com o **rótulo e o valor na mesma
linha**, começando na mancha (x=30,04). O gerador saía com o valor em **bloco**
(linha própria, logo abaixo do rótulo, x=42,49) e o parágrafo recuado 12,5 mm:

- o `display: block` do `.unifesp-resumo .pretextual-editavel` empurrava o valor
  para a linha de baixo;
- o `text-indent: var(--unifesp-indent)` do `.par` do perfil recuava a linha do
  rótulo — e o `:first-child` que devia desfazer isso **nunca casava**, porque o
  `<b>Objetivo:</b>` é o primeiro filho do `<p>`, não o span.

E o rótulo da 4.ª subdivisão saía no SINGULAR. A norma 4.1.12 **lista**
"Objetivo, Métodos, Resultados e Conclusão", mas o **exemplo dela mesma** (p.37) e
os **dois templates oficiais** imprimem "**Conclusões**:" — e o inglês acompanha
("Conclusions:"). O produto reproduz o modelo publicado, então vale o plural; a
mesma divergência aparece no título da seção final (o `.docx` diz "Conclusões").

Provado em duas camadas: âncoras novas do `conferir-pretextuais-gerados.py`
medidas contra o `.docx` (x 30,00 × 30,04 — com o CSS antigo acusam Δ +12,45 mm) e
duas regras do `conferir-conformidade.py` (`display: inline` e `text-indent: 0`,
que também acusam o CSS antigo), mais o plural preso em
`pretextuais-tese-unifesp.test.mjs`.

**O que a rodada descobriu de quebra:** o `paginar()` devolve `avisos` ao autor
("bloco mais alto que a coluna", "figura na dobra") e o
`adapterVanilla.renderizar()` os **descarta** — usa `resultado.paginas` e joga
`resultado.avisos` fora. Não existe superfície de avisos no editor, e é isso que
trava os itens 100 (sinais do IBGE), 82 (§6.9.1 do índice) e 63/65 (extensão do
resumo): os três são "falta tela", não "falta regra". Uma faixa de pendências
resolve os três — e é decisão de produto.

**Folhas pós-textuais só depois do trabalho começar — decisão do dono, feita.** Um
template recém-inserido mostrava a folha de registro vazia (a última folha do TG
ITA e da Tese ITA) porque o `temFolhaRegistro` nascia `true`, e cada perfil se
comportava de um jeito: só as Referências tinham gate de conteúdo.

A regra agora é uma só, no `montarCapitulos` (`paginar/capitulos.ts`):

- `posTextuaisAtivas = documentoTemConteudo(doc) && (!academico || temBlocoPretextual)`
  — **conteúdo** (a pré-textual não conta, ver `blocoTemConteudo`) **e** o bloco
  pré-textual no documento;
- ela vale para referências, apêndice, anexo, glossário, **índice** e folha de
  registro;
- a **referência é a única obrigatória** (`refsCitadas.length ||` continua valendo,
  para nunca perder a lista de quem cita) e **todas as demais nascem desligadas**;
- no **Artbook** não há pré-textual: lá a pós-textual (o índice) depende só do
  conteúdo, senão o bloco ficaria inalcançável no perfil.

O `temFolhaRegistro` do catálogo virou `false` e o `folhaRegistroAtiva` passou a
responder `false` para o campo ausente — antes ele dizia "ligada" enquanto o
catálogo dizia o contrário, e um projeto antigo que passasse pela migração mudava
de comportamento sem ninguém mexer nele. Quem quer a folha (obrigatória na versão
final) liga o interruptor no inspetor.

Provado por `paginar.pos-textuais.test.mjs` (15 casos, 8 deles falham se o gate
sai). O resto da suíte não mudou: as 6 falhas de base continuam as mesmas.

**Frente e verso: um interruptor só (o `if (perfil === 'tcc-unip')` saiu do
paginador) — decisão do dono, feita.** A folha em branco de paridade existia só
na UNIP e por dois caminhos diferentes: as pré-textuais usavam `paridadeAlvo`
(só a UNIP preenchia) e a seção primária usava o NOME DO PERFIL cravado no
`montarPaginas`. Nenhum outro perfil conseguia imprimir frente e verso, e o
mecanismo não tinha um lugar só.

O que ficou:

- **uma condição** no paginador, `frenteVerso`, calculada por
  `frenteVersoAtivo(doc)` (o interruptor `frenteVerso` do bloco pré-textual), nos
  DOIS pontos: elemento pré-textual no anverso (a ficha catalográfica é a
  exceção, no verso) e seção primária no anverso;
- **um interruptor** no inspetor, "Frente e verso (anverso)", nos três blocos
  pré-textuais;
- **o padrão vem da instituição**, no catálogo: UNIP **ligada** (o manual exige,
  em quatro lugares: "TODA SEÇÃO PRIMÁRIA DEVE SER INICIADA NO ANVERSO DA FOLHA,
  PÁGINA ÍMPAR"), TG ITA / Tese ITA / UNIFESP **desligados** (os modelos deles
  são só frente). A NBR 14724:2024 §5.2.2 admite as duas formas.

Provado por `paginar.frente-verso.test.mjs` (10 casos; 4 falham se a regra voltar
a ser cravada no perfil). A numeração NÃO mudou: quem conta as folhas (e quem não
imprime número nas pré-textuais) continua sendo a convenção da instituição, no
`numerarFolios` — o interruptor só insere ou deixa de inserir a branca.

**Os dois templates da USP (IFSC, português e inglês) — em andamento.** O modelo
oficial é o **Pacote USPSC 3.2** da Biblioteca da Prefeitura do Campus USP de São
Carlos (classe derivada da `abntex2`); o IFSC tem `USPSC-modelo-IFSCp.tex` e
`USPSC-modelo-IFSCe.tex`, que diferem em 26 linhas (idioma, estilo bibliográfico
`num`/`numeng`, código do Programa e a ordem resumo/abstract) — o resto da
variação de língua está em `USPSC-pre-textual-IFSC.tex`, com as duas versões de
cada campo como linhas comentadas. Por isso são DOIS templates.

Feito nesta rodada:

- o material baixado e compilado em `testes/mockup-tcc/Tese_USP_IFSC/` (o pacote,
  os exemplos oficiais já compilados que a biblioteca publica, e o `README.md`
  com a procedência e as DUAS trocas para compilar nesta máquina: `french` e
  `spanish` fora das opções, porque o TeX Live do Fedora não tem os `.ldf`, e o
  `chemmacros` fora, que não é usado nenhuma vez);
- os dois perfis no catálogo (`usp-ifsc` e `usp-ifsc-en`, grupo USP), com um CSS
  só para os dois;
- `css/usp-ifsc.css` com o corpo medido no exemplo oficial: Latin Modern Roman a
  12 pt com entrelinha de 1,5, títulos em **Latin Modern Sans** caixa alta, recuo
  de 1,3 cm e `parskip` de 0,2 cm, fólio no alto à direita a 18,48 mm — e a
  **mancha ESPELHADA** (anverso 30/20 mm, verso 20/30 mm, 160 mm nos dois), que
  nenhum outro perfil acadêmico faz;
- as fontes `lmsans10-{regular,bold}.otf` versionadas (GUST Font License, do
  mesmo TeX Live de onde vieram as `lmroman`);
- `PERFIS_ACADEMICOS` exportado no `capitulos.ts`, com o teste
  `paginar.perfis-academicos.test.mjs` cobrando que TODO perfil `uma-coluna` do
  catálogo esteja na lista — sem isso a página de Referências de uma tese da USP
  só sairia se houvesse citação no texto;
- a auditoria de CSS passou a ler a lista de perfis e o CSS **do catálogo** (dois
  perfis podem compartilhar um arquivo): ela agora cobre os SEIS perfis, e a USP
  entrou com zero classe morta.

Mais nesta rodada:

- o `auditar-css.mjs` passou a ler a lista de perfis e o CSS **do catálogo**, e
  cobre os SEIS perfis (a USP entrou com zero classe morta);
- o `conferir-conformidade.py` ganhou a amostra dos dois perfis da USP — com uma
  folha de VERSO, que é onde a mancha espelhada se prova — e as regras da mancha
  (anverso 30 mm × verso 20 mm), do título em caixa alta a 12 pt, do recuo de
  1,3 cm e do fólio a 18,48 mm. São **172 regras em 6 perfis**;
- e foi ele que achou o primeiro buraco do perfil: o título SEM indicativo
  (REFERÊNCIAS, APÊNDICE) não estava centralizado — a NBR 14724:2024 §5.2.3
  manda centrar, e a regra mora no CSS de cada perfil, não no `academico.css`.

**As folhas da USP estao provadas contra os DOIS exemplos oficiais** (portugues
e ingles) pelo `conferir-pretextuais-gerados.py`: a tinta das folhas geradas bate
com o PDF que a biblioteca publica (resumo/abstract com Δ ≤ 0,07 mm; a capa, a
folha de rosto — inclusive o bloco da natureza, x 106,62 → 106,64 — e o sumario
ancorados). No exemplo em INGLES o abstract esta na p.15 e o resumo na p.17: a
ORDEM inverte, e e isso que o gerador faz por perfil.

**Armadilha que custou uma rodada:** o harness de conferencia atribuia
`data-paridade` pelo INDICE da folha, e o modelo (como o editor, com o
`frenteVerso`) poe cada elemento pre-textual no ANVERSO, com o verso em branco. O
resultado foi a folha de rosto cair no "verso" no harness e pegar o padding
ESPELHADO — 10 mm a esquerda do modelo, um erro que parecia de CSS e era de
medicao. O harness passou a contar a paridade como o paginador conta (avancando
uma folha quando o `paridadeAlvo` do elemento nao casa). Antes de mexer no CSS de
uma folha pre-textual, confira se quem esta errado nao e o conferidor.

**O fólio do corpo, que era a pendência, está fechado.** O modelo da USP imprime
"29" na p.31 e essa conta só fecha com as folhas em BRANCO fora (a capa e os
versos não contam) — e o manual da UNIP diz o mesmo por escrito ("contar a partir
da folha de rosto e não contar o verso"). A folha em branco de paridade passou a
nascer com `contaFolha: false`, e o `numerarFolios` passou a respeitar esse flag
na FOLHA (antes só olhava o da página especial). A regra vale para os dois
perfis que inserem branca, UNIP e USP.

**NÃO é defeito: o teste de navegador aponta para a PRODUÇÃO por padrão.** O
`testes/perfis/logos-seletor.py` usa `URL = os.environ.get("URL",
"https://www.meutemplate.com.br/")`, ou seja, ele confere o site PUBLICADO — foi
escrito assim de propósito, porque o defeito que ele caça é o logo que não sobe
no deploy (o `.gitignore` que engolia `frontend/imagens/`). Enquanto o commit
com a USP não for publicado, ele roda contra a versão antiga e acusa o que falta
lá: 4 instituições · 5 templates, sem cartão da USP.

Eu tinha lido isso como defeito de RENDERIZAÇÃO do modal e gastei uma rodada
atrás de um bug que não existe (`instituicoesDoCatalogo` devolve os cinco grupos
nos dois lados). **Antes de acusar a UI, confira contra QUAL endereço o teste
está rodando**: `URL=http://127.0.0.1:5200/ python3 testes/perfis/logos-seletor.py`
(o dev server entrega a árvore de trabalho).

**O gerador das folhas pré-textuais do IFSC e as regras de CSS dessas folhas —
feitos** (`perfis/pretextuais-usp-ifsc.mts` e o bloco `pretextuais-usp-ifsc`, com
o `frenteVerso` ligado por padrão). **O estilo de citação numérico da ABNT também
está feito:** o `estilo-citacao.mts` passou a devolver TRÊS formatos — `autor-data`
(ITA, UNIP, Artbook), `numerico` (Vancouver, UNIFESP) e `numerico-abnt` (USP, que
mostra o número na chamada e mantém a ENTRADA ABNT, como o `abntex2-num-USPSC`
imprime). Os dois numéricos se confundem fácil porque só a entrada difere; o
`citacao-usp-numerica.test.mjs` trava a diferença.

**O apêndice/anexo com BLOCOS dentro também está feito** — era a última opção que
faltava para a USP ter o mesmo que a UNIP e a UNIFESP. O mecanismo é o da UNIP
(letra maiúscula consecutiva, `_posTextual`, capítulo com `marcador` para os
extras), com `gerarPaginasPosTextuaisUspIfsc`, o ramo no `capitulos.ts` e o CSS
das folhas.

**O esquema pós-textual ganhou FONTE ÚNICA** (`perfis/pos-textuais.mts`): a skill,
o `artbook.py` gravado na pasta e o paginador leem a MESMA tabela. Antes cada um
tinha a sua lista, e elas divergiram — o `artbook.py` só conhecia a UNIP e
RECUSAVA o `_posTextual` que a skill da UNIFESP mandava usar (skill e script
entregues juntos, dizendo coisas diferentes). O
`instrucoes-apendices.test.mjs` cobra a coerência das quatro pontas: catálogo ⇄
fonte única ⇄ regras da skill ⇄ CLI gerada. A regra para template novo ficou
escrita em `ia/instrucoes.mts` (onde as regras são escritas) e em
`.devin/skills/artbook-editor/SKILL.md`.

**O que falta no gerador da USP:** só a LISTA DE QUADROS — e não é pendência de
implementação, é falta de FONTE: o editor não tem tipo de bloco "quadro", então
não há o que listar.

**A legenda da figura acompanha a ilustração (item 93) — feito.** O gerador
envolve imagem e legenda numa `figura-moldura` que leva o MESMO teto de largura
da imagem (`figuraLargura`), e o `academico.css` centra a moldura na mancha com o
texto à esquerda. Antes a legenda era uma caixa de 165 mm e atravessava a mancha,
mesmo com a figura em 60% — contra a NBR 14724:2024 §5.8 ("acompanham as margens
da ilustração"), medida nos dois modelos oficiais.

**A numeração do corpo da UNIFESP (itens 39 e 43) — feito.** O cabeçalho corrente
sai nas folhas de continuação ("Nome da seção | número", no alto à direita, na
medida dos dois templates) e a folha de abertura/divisória continua contada e sem
número, pela norma. Detalhe de implementação: o capítulo carrega o TEXTO PURO do
título (`tituloSecao`) — o `cabecalho.html` é HTML pronto e não serve para o
cabeçalho corrente. E o número vai para `numeroCorrente` com `folio`/`folioSimples`
VAZIOS: sem isso o número sairia duas vezes (canto e cabeçalho). O que resta é
decisão do dono: o modelo imprime o número no pé da folha de ABERTURA.

**A numeração do corpo da UNIFESP (itens 39 e 43) — registro anterior.** A norma
2.6 manda numerar o TEXTO no alto à direita a 1,5 cm e diz que a folha que ABRE
cada seção é contada e não numerada — e que a divisória também. O paginador marca
essas folhas com `semFolio` (contadas, sem número visível). O que FALTA é o
cabeçalho corrente: os dois templates oficiais põem "Seção | página" no alto das
folhas de continuação e o número no PÉ da folha de abertura. A norma permite o
cabeçalho ("se quiser"), então decidir antes se o número migra para ele — as duas
mudanças andam juntas (§3.3, item 4, do checklist).

**Limpeza do CSS e dois itens fechados (rodada 19).** O `unip-float` era buraco
(o mockup medido marca a FIGURA da UNIP como flutuante do LaTeX) e passou a ser
emitido; `.unip-legenda-multilinha` e `.unifesp-capa-instituicao` foram REMOVIDAS
por não terem fonte (o guia da UNIP não trata de legenda multi-linha; a norma
4.1.1 e as duas capas oficiais começam pelo nome do autor) nem uso em mockup. As
notas de rodapé do TG (itens 128-131) ganharam o bloco de decisão no `tg-ita.css`
— o modelo não trata do assunto e o perfil segue a ABNT por escolha. A lombada
(item 9) saiu de "falta fonte" para decisão do dono: a norma da UNIFESP §4.1.2 a
define, mas é peça separada da capa dura.

A auditoria agora fecha em ZERO CSS morto: o que sobra é ou estado que o
documento de prova não alcança, ou redundância DECLARADA na lista `REDUNDANTES`
do `auditar-css.mjs` (a regra vale por `:is(...)` e o mockup medido usa a classe).

**O 5.º nível de seção (item 150) — feito.** A NBR 6024 admite cinco níveis e o
tipo `subsubsubsecao` entrou no catálogo, no registry, na paleta, na normalização
da IA, na tabela de vãos, no contador da numeração e no sumário dos quatro
perfis. O vão NÃO foi escolhido: medido no `Template_2` da UNIFESP (p.24), o
título quinário tem o MESMO vão do quaternário (15,22 contra 15,23 mm depois).

Armadilha: o teste `serializar cobre todos os tipos do registry` do
`projeto.test.mjs` exige um bloco de CADA tipo no documento de prova — ao
acrescentar um tipo ao catálogo, acrescente-o TAMBÉM no `docCompleto` (e a
contagem de blocos e o vetor de colunas, que são fixos). É de propósito: sem ele
um tipo novo entraria sem nunca passar por serializar/abrir.

**A Folha de Registro da Tese ITA (item 134) — feito.** O formulário é o
`\itaFRD` do `ita.cls` (l.1216), o MESMO de doze campos do TG, e o `tese.tex` o
chama na última linha. O `.tese-ita.css` já trazia o desenho medido do cls
(`.resumo` de 118 mm = o `\parbox[t][12cm]`; `.rotulo-campo` de 7,9696 pt = os
rótulos `\scriptsize`), então o trabalho foi o gerador + a ligação no paginador.
Armadilha: a classe `.resumo` vai no `<tr class="valor">`, não no rótulo — é a
CAIXA que o `\parbox` dimensiona.

**Apêndice e anexo da UNIFESP (itens 80 e 81) — feito.** A norma numera em
arábico (`Apêndice 1 – Título`), e não com as letras da ABNT. O perfil usa o
MESMO mecanismo da UNIP — `_posTextual`, que já permite vários elementos com
blocos dentro — com os mesmos nomes de campo (`temApendice`, `tituloApendice`,
`conteudoApendice`, …), então o que muda é o rótulo e o esquema de numeração:
`gerarPaginasPosTextuaisUnifesp` monta "Apêndice N" e o grupo é
`__apendice-unifesp` / `__anexo-unifesp`. O esquema de IA aceita número no campo
`letra`. Armadilha: o grupo fica GRAVADO no projeto (`d._posTextual.grupo`) e é o
que liga um bloco ao seu apêndice — mudar o nome do grupo quebra os projetos
salvos, então o sufixo é por perfil (`-unip` / `-unifesp`).

**A nota geral e os sinais do IBGE (itens 100 e 140) — feito em parte.** O bloco
da tabela ganhou o campo `nota` (a nota geral do §4.8.2), que sai DEPOIS da
fonte, e `blocks/tabela-ibge.mts` traz os seis sinais do §4.8.1 a)–f) com a seção
de cada um e as conferências (`sinaisUsados`, `celulasVazias`,
`sinaisNaoExplicados`). O que FALTA é o aviso ao autor: o `diagnostico.mts` é um
log técnico em `localStorage` sem tela que o consuma, então a conferência precisa
do inspetor de tabela. Cuidado ao mexer: a tabela do `tg-ita` é uma coluna FLEX —
todo elemento do rodapé precisa de `order` (1 identificação, 2 grade, 3 fonte,
4 nota geral), senão ele sobe para cima da identificação.

**A fonte da tabela (item 140) — feito.** Nos quatro perfis acadêmicos a tabela
sai com a **identificação acima e a fonte abaixo**, cada uma com as classes que o
CSS do perfil já estilizava. O Artbook é a exceção de propósito: ali a legenda
pertence à tabela inteira e sai uma vez, no fim — o teste da tabela comprida
prende isso. O que falta do item 140 é o campo de **nota geral** (hoje um único
`credito` carrega fonte e notas), que também é o que o item 100 pede para
explicar os sinais convencionais do IBGE.

**A tabela continuada (item 99) — feito.** `indicacaoDaParte()` decide o texto
de cada parte (`(continua)` / `(continuação)` / `(conclusão)`, IBGE 1993 §8.3 b)
e o bloco emite `tabela-ultima`, que o CSS usa para zerar o traço de fechamento
nas partes que não são a última (§8.3 d). A tabela da UNIFESP passou a emitir as
três classes que o CSS do perfil já estilizava e o gerador não emitia
(`unifesp-identificacao-tabela`, `unifesp-tabela`, `unifesp-fonte`).

Há uma ferramenta para essa família: `node testes/mockup-tcc/auditar-css.mjs`
renderiza um documento com TODOS os tipos de bloco em cada perfil e lista as
classes que o CSS do perfil estiliza e o HTML gerado não tem. Foi ela que achou
as sete da UNIP (`.unip-lista-*`, `.unip-pontilhado`) e as cinco da tese ITA.
Há um conferidor da própria lista: `python3 testes/mockup-tcc/conferir-citacoes.py`
checa que toda seção CITADA num item existe no `REGRAS-ABNT-2026.md` (citação
pendurada) e separa os itens "para leitura" — aqueles cuja seção citada não fala
nenhuma palavra do elemento. Ele é um TRIAGEM, não um juiz: casa por substring e
por isso deixa passar troca fina (foi assim que o item 35 ficou dizendo
"permitida pela 14724" para uma epígrafe em seção, que a norma não prevê). Achado
um suspeito, LEIA a cláusula.

A lista é de candidatas: classes de estado só aparecem em certas condições —
e a auditoria LIGA as opções do bloco pré-textual (`temDivisorias`, `temErrata`,
as listas) para não acusar de morto o que só está desligado. Se acrescentar uma
classe de estado, ligue a opção dela no `opcoes` do `auditar-css.mjs`.
O que sobrou depois das rodadas 7 a 9 está no §3.2.1 do
`CHECKLIST-ABNT-APRESENTACAO.md`, com o que cada classe é: a folha de registro da
Tese ITA, as páginas divisórias da UNIFESP (há modelo oficial) e três redundantes
que ficam porque os mockups medidos as usam.

Armadilha desta família — **classe que existe no mockup e não existe no
gerador**. Já aconteceu três vezes (`.indicativo` do sumário, a legenda da
figura, as três da tabela da UNIFESP): a regra passa no `conferir-perfis.py`
(que mede o MOCKUP) e não vale no editor. Antes de confiar num CSS de perfil,
confira que o GERADOR emite a classe — `grep -rl <classe> frontend/src/`.

Armadilha: **não desfaça a moldura**. Ela parece um `div` decorativo, mas é o que
dá à legenda a caixa da ilustração. O `conferir-conformidade.py` mede as duas
caixas no DOM (a amostra tem uma imagem de 60% e uma legenda longa de propósito)
e falha se a legenda voltar a atravessar a mancha; `frontend/src/blocks/figura.test.mjs`
prende a estrutura.

**Como provar:** estender `conferir-perfis.py` (as âncoras das páginas
pré-textuais já estão lá) e rodar `provar-perfis-editor.py`.

**A armadilha:** as classes CSS das folhas pré-textuais **já existem e já foram
medidas** contra os PDFs oficiais — `.ita-rosto*`, `.ita-cip`, `.ita-sumario`,
`.ita-frd`, `.unifesp-capa*`, `.unifesp-identificacao`, `.unifesp-sumario`. O
mockup `testes/mockup-tcc/tese-{ita,unifesp}/index.html` mostra a estrutura que o
gerador tem de produzir. Escrever CSS novo em vez de usar essas classes joga
fora a conferência; e há medida que depende do `padding-top` do `.capitulo` (o
vão de 50 pt do `\vspace*`, que o paginador reserva) — mexer nele desalinha as
duas páginas.

---

### T9 · Exportação LaTeX em TODOS os perfis — **Fase 1 feita**

**Por quê:** o dono decidiu que o projeto é open source e que as classes de
terceiros **devem** ficar no repositório. Com isso cai o motivo do portão
Autoral-only (`exportacaoLatexDisponivel`): o pacote só podia sair no Autoral
porque as classes não estavam versionadas — e ele embutia a `artbook.cls` fixa em
qualquer perfil, o que **não reproduz** o template escolhido.

**Fase 2 — feito (2026-10-06):** o pacote sai POR PERFIL. O contrato é um só,
`frontend/exportacao-latex.json`, lido pelos DOIS lados: o frontend monta o
preâmbulo (`perfis/exportacao-latex.mts` → `\documentclass[opções]{classe}` +
`\inputencoding`/`inputenc` + adaptador) e o backend monta o `.zip`
(`pacote_do_perfil`/`arquivos_da_classe`/`readme_do_pacote`, em `serve.py`), com a
classe vendorizada, os adaptadores, a LICENÇA junto e um README que diz o motor,
as dependências do TeX Live e o que é aproximação. O manifesto mora dentro de
`frontend/` de propósito: o estágio de build da imagem copia `frontend/` e
`packages/`, não `referencia/`.

Os adaptadores são NOSSOS (AGPL), em `referencia/adaptadores/`:
`meutemplate-academico.sty` (o corpo ABNT comum: `\chapterhead`, `\subheading`,
grade que vira nada, citação longa de 40 mm/simples, figura, programa, referências)
e um por família de classe (`-ita`, `-unip`, `-unifesp`, `-usp`). Números com a
fonte citada (CSS medido ou o modelo oficial).

**Armadilhas pagas nesta fase:** (a) a `memoir` — que a `USPSC.cls` carrega —
EMULA o `setspace` e não define `\singlespacing` (o log diz "Package setspace
emulated by memoir"): sem `\providecommand{\setstretch}`/`\singlespacing` o
documento da USP morre em "Undefined control sequence"; (b) o `listings` exige
`\lstnewenvironment` (um `\begin{lstlisting}` dentro de `\newenvironment`
quebra) e não lê UTF-8 sem a lista `literate` — as duas já estavam documentadas
no `artbook.cls`; (c) a `ita.cls` exige o GRAU na opção da classe (`tg`/`msc`/
`dsc`), e o grau sai do campo `tipoTrabalho` da folha de rosto — a regra está no
manifesto (`opcoesDeGrau`), não espalhada no código; (d) o `helvet` (aproximação
do Arial na UNIFESP) pode não estar instalado: o adaptador usa `\IfFileExists` e
avisa no log em vez de morrer.

**Fase 1 — feito (2026-10-06):** `referencia/classes/{ita,usp,unip,unifesp}/`,
cada uma com `LEIA-ME.md` (origem, licença, `sha256` de cada arquivo) e o texto
da licença junto: `ita/LICENSE` (GPL-2, do próprio pacote oficial) e
`usp/LPPL-1.3.txt`. Os 20 arquivos de `ita`/`usp` estão **byte a byte** iguais ao
original, e a `ita.cls` daqui é a variante **UTF-8** do pacote. `unip` e
`unifesp` não têm classe de terceiro (o modelo da UNIP é `article` + preâmbulo;
a UNIFESP não publica LaTeX). Decisão registrada: **vendorizar o mínimo** —
`abntex2`/`memoir` ficam de fora e o README do pacote manda instalar.

**Motor (provado):** os dois modelos oficiais compilam com **pdflatex**. A
`ita.cls` faz `\RequirePackage[latin1]{inputenc}`, que é **erro** no `xelatex`;
o caminho é `\inputencoding{utf8}` logo depois do `\documentclass[tg]{ita}`,
mantendo o nosso `.tex` em UTF-8. Provado com acento, travessão e aspas curvas:
exit 0, zero erros, texto certo no PDF.

**Prova:** `python3 testes/conferir-classes-vendorizadas.py` (hashes contra o
`LEIA-ME`, licença presente, nada ignorado pelo git, e um documento mínimo
compilando por classe). Testado nos dois sentidos: mexer num `.def` ou soltar um
arquivo novo sem registrar **falha**.

**Provas:** `testes/check-exportacao-perfil.py` (sobe o servidor, pede
`/api/exportar` para os SETE perfis e abre o zip: classe, adaptadores, licença,
`fonts/` só no artbook, README com motor/dependências/aviso) e
`testes/conferir-pacotes-latex.py` (gera o `.tex` pelo MESMO código do editor e
roda `motor → bibtex → motor → motor`: **os sete compilam**, zero erros), ambos no
`testes/check.sh`. No Node, `perfis/exportacao-latex.test.mjs` prova que o
manifesto cobre o catálogo inteiro, que todo caminho citado existe no disco e que
o grau do ITA sai do documento.

**Fase 3 — ITA feito (2026-10-06):** o bloco `pretextuais-ita` (TG e Tese) emite
TeX de verdade (`perfis/pretextuais-ita-tex.mts`). DECISÃO DE DESENHO: **onde a
classe oferece a folha, quem a imprime é ela** — `\maketitle` monta a capa do TG,
a folha de rosto da tese e o VERSO com o CIP a partir dos metadados
(`\author`, `\advisor`, `\course`, `\area`, `\date`, `\boss`, `\kwcip`…), como
o modelo oficial faz (`tese.tex` l.60-152); nós emitimos os metadados e as folhas
que dependem do texto do autor, nas macros da classe (`itadedication`,
`itathanks`, `abstract`/`englishabstract` + `\keywords`, `\listoffigures`,
`\listoftables`, `\listofabbreviations`, `\listofsymbols`, `\tableofcontents`),
fechando com `\frontmatter`/`\mainmatter`. Reescrever capa/rosto/ficha em TeX
nosso seria repetir pior o que a classe já mediu.

Prova: `testes/conferir-pacotes-latex.py` compila o pacote do `tg-ita` (16
páginas) e do `tese-ita` (15) e confere **as folhas no TEXTO do PDF** (9 e 7,
respectivamente) — "compila" não bastava, porque um pacote sem capa, rosto,
ficha, resumo e sumário também compila. O extrator devolve acento decomposto e o
`ı` sem ponto da fonte do ITA: o conferidor normaliza os dois lados.

**Armadilhas pagas (ITA):** (a) a `\thethesistitlepage` imprime `\@boss` e a
`\thetgtitlepage` imprime `\@bosscourse` **sempre** — sem `\boss`/`\bosscourse`
chamados, o `\maketitle` morre em "Undefined control sequence"; (b) a capa do TG
inclui `Cap0/ita_logo` (l.534): a pasta da classe passou a ser levada
RECURSIVAMENTE no zip, e a marca entrou vendorizada com procedência no LEIA-ME
(mesma decisão de produto já registrada para o editor); (c) o default de gênero
da classe imprime "Orientadora" para um orientador homem — a palavra passa a ser
a que o AUTOR escreveu no campo de vínculo (`\advisor[palavra]{}{nome}{}`), em vez
de adivinhar gênero.

**Buracos DECLARADOS do ITA (sem dado no editor):** gênero do autor/orientador
(`\authorgender`/`\advisorgender`), coordenador do curso (`\bosscourse`, sai
vazio), mês/dia da folha de rosto do TG (só há `ano`), a folha de registro do TG
(`\itaFRD`: data, número do documento, órgão interno) e a errata (o modelo do ITA
não tem essa folha).

**Fase 3 — USP feito (2026-10-06):** o bloco `pretextuais-usp-ifsc` (os dois
perfis) emite TeX de verdade, pelo mesmo caminho do ITA: a `USPSC.cls` tem
`\imprimircapa`, `\imprimirfolhaderosto*` e os ambientes `fichacatalografica`,
`errata`, `dedicatoria`, `agradecimentos`, `epigrafe`, `resumo` (com título
opcional), `siglas` e `simbolos` — nós emitimos os metadados
(`\autor`, `\autorficha`, `\autorabr`, `\cutter`, `\titulo`, `\titleabstract`,
`\orientador` + `\orientadorname` pelo gênero, `\preambulo`, `\tipotrabalho` e
`\tipotrabalhoabs`…) e as folhas. Prova: `testes/conferir-pacotes-latex.py`
compila os DOIS perfis (25 páginas cada) e confere 9 folhas no texto do PDF; os
títulos conferem com o modelo oficial em português **e** em inglês.

**Armadilhas pagas (USP):** (a) a folha de rosto da classe usa `\nohyphens`, do
pacote `hyphenat`, e o resumo/ficha usam `\pageref{LastPage}`, do `lastpage` —
nenhum dos dois vem pela classe (o modelo oficial os carrega no documento); (b) o
modelo em inglês usa as MESMAS opções de classe (brazil por último) e troca o
idioma com `\selectlanguage{english}` no começo do documento — sem isso os
títulos das folhas sairiam em português; (c) o rótulo das palavras-chave é da
FOLHA, não do perfil ("Palavras-chave" no resumo, "Keywords" no abstract, nos dois
perfis); (d) `\tituloresumo` é o TÍTULO (o `tituloObtido` do editor é o GRAU);
(e) o rótulo do trabalho também muda por folha (`\imprimirtipotrabalho` ×
`\imprimirtipotrabalhoabs`).

**Divergência anotada (editor × modelo, NÃO mexida):** o HTML do perfil em inglês
usa o rótulo do PERFIL nas duas folhas de resumo — sai "Keywords:" também na
página do RESUMO. O modelo oficial (e agora o LaTeX) imprime "Palavras-chave" na
folha em português e "Keywords" na folha em inglês. Se o HTML for corrigido, é em
`perfis/pretextuais-usp-ifsc.mts` (`folhaResumo`), com o conferidor de
pré-textuais gerados cobrindo.

**Buracos DECLARADOS da USP:** a folha de aprovação é um PDF ASSINADO no pacote
oficial (`\includepdf`) — não há como gerar assinatura, então fica de fora; e a
lista de quadros (`\listofquadro*`) não existe porque o editor não tem bloco de
quadro.

**Fase 3 — UNIP feito (2026-10-06):** o bloco `pretextuais-unip` emite TeX de
verdade (`perfis/pretextuais-unip-tex.mts`). Aqui as folhas são **NOSSAS**: a
UNIP não tem classe que as imprima (o modelo oficial é `article` + preâmbulo), e o
`.tex` do modelo **não foi copiado** (o pacote não declara licença) — o que entrou
foram os FATOS medidos no `css/tcc-unip.css`, cada um citado no comentário:
capa (autores a 30 mm do topo, título e cidade em caixa alta), folha de rosto
(natureza e orientação no bloco de **82 mm** encostado à direita), ficha
catalográfica (quadro de 123 × 80,3 mm, padding 5,5 mm, corpo 8,5/11,5 pt,
cabeçalho a 178 mm do topo), folha de aprovação (banca com três linhas de
assinatura), dedicatória/agradecimentos/epígrafe, resumo e abstract.

Prova: `testes/conferir-pacotes-latex.py` compila o pacote (12 páginas) e confere
10 folhas no texto do PDF; `perfis/pretextuais-unip-tex.test.mjs` cobre a caixa
alta da capa, o bloco de 82 mm, o quadro da ficha, os assuntos numerados, a banca
e as folhas desligadas.

**Armadilhas pagas (UNIP):** (a) o rótulo das palavras-chave é da FOLHA —
"Palavras-chave" no resumo e "Keywords" no abstract (`06-resumo.tex` l.11 e l.26);
(b) os assuntos da ficha vêm "separados por ponto e vírgula" (é o que o campo
pede), então a quebra é por `;` E por linha; (c) o modelo é em **Arial** — no
pdfLaTeX a equivalente é a Helvetica do `helvet`, com a mesma guarda
`\IfFileExists` da UNIFESP; (d) resumo vazio NÃO vira folha (página com título e
nada embaixo é pior que a ausência).

**DIVERGÊNCIA anotada (editor × modelo):** o HTML da UNIP usa "Palavras-chave" nas
DUAS folhas de resumo; o modelo imprime "Keywords" no abstract. Mesmo caso já
anotado na USP. Se for corrigir, é em `perfis/pretextuais-unip.mts` e
`perfis/pretextuais-usp-ifsc.mts` (a linha do rótulo), com o conferidor de
pré-textuais gerados cobrindo.

**Fase 3 — UNIFESP feito (2026-10-06): FASE 3 COMPLETA.** O bloco
`pretextuais-unifesp` emite TeX de verdade (`perfis/pretextuais-unifesp-tex.mts`),
também com folhas NOSSAS (a norma 4.1 sai em Word; não há classe) e as medidas do
`css/tese-unifesp.css` citadas: capa/rosto (autor e título em 14 pt, título a
44,82 mm do autor, natureza em 82 mm à direita a 53,15 mm), ficha, folha de
identificação (vão de 9,08 mm da tabela), folha de aprovação (Presidente da Banca
+ Banca Examinadora + data), resumo e abstract **ESTRUTURADOS**
(Objetivo/Métodos/Resultados/Conclusões), declaração de uso de IAG (obrigatória na
4.1.10 — sai sempre, com o modelo da norma quando o autor não escreveu) e as
listas e o sumário. A capa não conta fólio (2.6) e o `.tex` diz no cabeçalho que é
APROXIMAÇÃO.

Prova: `testes/conferir-pacotes-latex.py` compila (14 páginas) e confere **16
folhas** no texto do PDF; `perfis/pretextuais-unifesp-tex.test.mjs` cobre as
medidas, a ORDEM da norma 4.1, o resumo estruturado nos dois idiomas, a
declaração obrigatória e as folhas opcionais.

**Estado da Fase 3 (os sete perfis):** `artbook` não tem pré-textual (é o livro);
`tg-ita`/`tese-ita` e `usp-ifsc`/`usp-ifsc-en` têm as folhas impressas PELA CLASSE
(metadados + `\maketitle`/`\imprimircapa`); `tcc-unip` e `tese-unifesp` têm
folhas NOSSAS medidas do CSS. O pacote da UNIFESP é
**aproximação declarada** (decisão do dono), e o README dele diz isso.

**Fase 4 — medição feita (2026-10-06):** `testes/conferir-pacotes-latex.py` mede
a MANCHA do corpo do nosso PDF contra a do modelo oficial (PyMuPDF), nas últimas
páginas de TEXTO (as pré-textuais têm bloco recuado: medir margem nelas dá falso
alarme) e comparando o PAR de margens (anverso/verso), porque ITA, USP e UNIP são
`twoside` e a paridade depende do conteúdo. Resultado (nosso / modelo, mm):

| Perfil | margem esquerda | margem direita |
| --- | --- | --- |
| `usp-ifsc` | 29,97 / 29,76–29,97 | 20,07–20,17 / 19,40–20,09 |
| `usp-ifsc-en` | 29,97 / 29,97 | 20,07–20,17 / 20,09 |
| `tese-unifesp` | 30,00 / 30,04 | 19,93–19,98 / 19,94–20,21 |
| `tg-ita` e `tese-ita` | 30,00 (a classe) | 19,97 (a classe) |
| `tcc-unip` | 30,00 | 19,96 |

O corpo compila em A4 com o par ABNT **30/20 mm**, e onde o modelo oficial foi
medido (USP e UNIFESP) a diferença fica **abaixo de 1 mm**. A comparação é
INFORMATIVA, não reprovação: o extremo da tinta pega o elemento mais recuado da
página (tabela larga, citação de 4 cm, anexo), que não é a margem — para virar
portão, a margem teria de sair por MODA entre muitas páginas.

**QUESTÃO RESOLVIDA (o CSS é que estava errado):** a divergência de 5 mm do TG
foi medida no modelo oficial `Trabalhos_de_graduacao/4.Modelo_TG.pdf` (49 páginas,
**sem nenhuma imagem**: não é digitalizado, então a camada de texto não mente).
Páginas de texto corrido (3, 6 e 9): a **tinta** começa a **30,10 mm** da
esquerda e termina a **20,19 mm** da direita; a camada de texto diz 30,01/19,98 —
papel A4, mancha de **160 mm**. Ou seja: a `ita.cls` (opção `tg`) já estava certa, e
o erro era o `--m-lat: 25mm` do `tg-ita.css` (herdado do `academico.css`), que
deixava a mancha 5 mm mais larga e o texto 5 mm à esquerda do modelo.

Conserto: `tg-ita.css` passa a `--m-lat: 30mm` e `--mancha-w: 160mm`, com a
medição no comentário; a expectativa do `conferir-conformidade.py` (que repetia o
25 mm) foi corrigida junto, e `provar-perfis-editor.py` ganhou o `tg-ita` — o
perfil que **nunca** tinha sido conferido contra o modelo, e por isso o número
errado sobreviveu. O erro só apareceu porque a Fase 4 mediu o pacote compilado
contra o modelo.

**Fase 5 — portão ABERTO (2026-10-06):** `exportacaoLatexDisponivel` deixou de
perguntar pelo grupo Autoral e passou a perguntar "este perfil tem pacote no
contrato?" — a mesma pergunta que o backend faz para montar o `.zip`. Os sete
perfis exportam; perfil fora do catálogo continua sem exportar (é o que a segunda
tranca, nos handlers, protege). Os textos que diziam "só nos templates autorais"
nos três pontos de uso foram reescritos, e o teste do portão
(`perfis/documento.test.mjs`) passou a exigir que **todo** perfil do catálogo
exporte.

**Prova de ponta a ponta:** `testes/perfis/latex-por-perfil.py` (navegador +
backend real): os sete perfis com os três itens habilitados, e o pacote da
`tese-ita` baixando com `ita.cls`, `meutemplate-ita.sty`,
`meutemplate-academico.sty`, `README.md` e SEM `artbook.cls` — e o README dizendo
o motor (`pdflatex`).

**Falta da Fase 5:** o `NOTICE` (feito nesta rodada: as classes vendorizadas, com
licença e procedência) e a conferência final da árvore.

**A armadilha:** o `<select>`-ponte tinha a lista de perfis fixa no HTML e o card
da USP não aplicava nada (ver a armadilha registrada em "O que já está feito").
Aqui vale a mesma lição: lista de perfis tem **uma** origem, e teste de perfil
percorre o **catálogo inteiro**.

---

## Fora de escopo de propósito — **não faça**

| Item | Por quê não |
|---|---|
| **`packages/motor` + `packages/templates`** | Refatoração por pureza, **sem consumidor**, que mexe justamente em `perfis/`, `blocks/` e no caminho de boot que já quebrou em silêncio duas vezes. Custo: semanas. Ganho: estético. |
| **`contracts/control-plane.v1.yaml`** (OpenAPI) | Escrever especificação de rotas que não existem é especulação. O contrato que importa (`capabilities.json` + esquema do entitlement) já existe. Escreva quando o control plane tiver os **três primeiros endpoints**. |
| **Fase 2 antes da Fase 3** | Ver T6. Ordem de arquitetura ≠ ordem de negócio. |
| **Ligar o repo público a um CI completo** | O lint + o build já rodam por comando. CI formal entra quando houver contribuidor de fora. |

---

## Decisões que são do dono — **não decida sozinho**

1. **Marca registrada / nome distintivo.** `meutemplate` é descritivo, o que
   enfraquece justamente o mecanismo que impede um fork se passar por oficial
   (`RENOMEACAO-MEUTEMPLATE.md` §7).
2. **Domínios no Railway.** Resolvido em 2026-10-06: os antigos `chimera-*` foram
   apagados e regerados como `meutemplate-production.up.railway.app` (web) e
   `meutemplate-sinalizador-production.up.railway.app` (sinalizador), com
   `MEUTEMPLATE_SIGNALING_WS_URL` atualizada. Segue sendo decisão do dono um
   **domínio próprio** (ex.: `meutemplate.com.br`): exige DNS (CNAME + TXT) e
   muda a URL pública outra vez.
3. **Templates de terceiros no catálogo** (qualquer faculdade publica o seu?) —
   decide se `template.<id>` é capacidade de plano ou pacote instalável.
4. **Se houver template pago: o que vem junto que não é copiável?** CSS não se
   protege. O vendável é serviço de servidor, atualização de norma ou chancela
   institucional.
5. **Exportação LaTeX: só o grupo Autoral** (decidido pelo dono em 2026-02: "não
   tenho que me preocupar com licença"). O pacote `.zip` embute a `artbook.cls`,
   escrita para o editor; nos modelos institucionais a classe é de terceiros
   (ABNTEX2, abntex2-ufsc…) e o editor não a redistribui. O `.bib` sai em
   qualquer perfil — é dado do aluno, não a classe. Reabrir quando existir
   **classe própria + README por perfil**: aí o pacote deixa de carregar a
   classe alheia. Portão: `exportacaoLatexDisponivel` (`perfis/documento.mts`),
   item desabilitado na barra e segundo cadeado nos dois handlers.

---

## O que já está feito (não refaça)

| Feito | Prova |
|---|---|
| Licença AGPL-3.0, `NOTICE`, `TRADEMARK.md`, `CLA.md`, `CONTRIBUTING.md` | `LICENSE`, `frontend/package.json` |
| Catálogo de preços e desenho de contas fora do repo e do histórico | `docs/privado/` (ignorado) + repo `enterprise/` |
| Lint da fronteira, 5 regras + gate de publicação | `node scripts/verificar-fronteira.mjs` |
| Login/checkout simulados apagados; `App.svelte` de 113 → 40 linhas | cenário 8 do E2E |
| Costura `@app/enterprise` (slots) provada nos dois sentidos | build com/sem `MEUTEMPLATE_ENTERPRISE_UI` |
| Prefixo `MEUTEMPLATE_*` com queda para `ARTBOOK_*`, e as antigas já removidas do Railway | `/api/config` respondendo só com o prefixo novo |
| `projeto.ndjson` escreve o nome novo e lê os dois, com teste cruzando Python × TS | `frontend/src/projeto.test.mjs` |
| Renomeação no Railway (projeto + 2 serviços) e no que o usuário vê | `<title>` servido |
| Material de terceiros: de 12 para 1 item | `--publicacao` |
| Exportação LaTeX restrita ao grupo Autoral, com motivo no item e trava nos handlers | `testes/perfis/latex-gate.py` + `documento.test.mjs` |
| As `<option>` do select-ponte saem do catálogo (o card da USP não aplicava nada) | `testes/mockup-tcc/provar-perfis-editor.py` |

**Armadilha registrada:** a ponte da formatação (`#estilo-documento`) tinha a
lista de perfis fixa no HTML. Enquanto o catálogo tinha os mesmos cinco, ninguém
notou; ao chegar a USP, o card existia no modal e a escolha morria em
`perfil "" indisponível`, **sem erro visível no editor** (o aviso do rodapé é
discreto). Lição: lista de perfis tem UMA origem, o catálogo — e o teste de
perfil tem de percorrer o catálogo inteiro, não os perfis que alguém lembrou de
listar.

O histórico dos commits conta o **porquê** de cada um — vale ler antes de mexer.
