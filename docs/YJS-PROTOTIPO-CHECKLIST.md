# Protótipo — edição colaborativa sem armazenamento central (Yjs)

## Contexto para o próximo agente

Quero que este editor ofereça uma experiência próxima à do Google Docs: abrir o
mesmo projeto em PCs diferentes, ver alterações rapidamente e conseguir editar
ao mesmo tempo sem sobrescrever o trabalho do outro. **Não quero depender de
um servidor que guarde o documento ou as figuras.** Um serviço de sinalização
WebSocket, sem persistência, é aceitável para os PCs se encontrarem. Os dados
duráveis devem ficar nos próprios PCs. Este documento pede **um protótipo para
validar Yjs**, não a migração completa do editor.

O editor atual usa `src/state.js` para manter `doc.blocks` (IDs de bloco já são
estáveis, gerados aleatoriamente) e salvar um snapshot em `localStorage` na
chave `artbook-doc-v2` (via `salvar()`, chamado a cada renderização em
`src/app.js`); `src/ui/persistencia.mjs` também salva `projeto.ndjson` pelo
`servidor/serve.py` com autosave de 1200 ms via `PUT /api/projetos/{id}`
(com `If-Match`/revisão). O desfazer/refazer é por snapshot inteiro
(`src/state.js`, pilha de 120) — simples, mas propenso a misturar entradas
remotas no histórico se plugado ingenuamente. O texto é editado na folha em
`src/editar.js` (contenteditable), convertido de volta para marcação por
`paraMarcacao()` e paginado por `src/app.js` e `src/paginar.js`; **o
texto-fonte guardado no estado é a marcação (`dados.texto`), não o HTML**. Um
bloco pode aparecer fatiado em vários nós quando cruza páginas. Figuras guardam
um caminho `imagens/<nome>`; o upload atual é `POST /api/imagens` (limite
40 MB, nome = sha256) via `src/app.js` e `servidor/serve.py`. Essas rotas não
devem virar a fonte de verdade da sala colaborativa. Evite que o autosave de
snapshots sobrescreva alterações remotas — hoje o PUT grava o documento inteiro
por cima, e a proteção por revisão só detecta corrida, não faz merge.

Detalhes de infraestrutura relevantes: o projeto não tem `package.json` nem
build — é ES modules nativos com imports relativos (`vendor/mathlive`,
`vendor/sortable`), sem importmap; o `servidor/serve.py` é HTTP puro,
escuta apenas em `127.0.0.1`, não tem suporte a WebSocket e não
persiste sessão; não há IndexedDB, Service Worker nem pub-sub de documento. A
suíte em `testes/check.sh` é Node + checks estáticos, mas existe
`testes/retrato-app.py`, que executa o app num Chromium headless via Playwright
— há como testar no navegador de verdade (ver "Laboratório de teste").

## Desenho proposto

- Um `Y.Doc` por projeto/sala. Ordem dos blocos em estrutura compartilhada;
  texto editável em `Y.Text`, com IDs estáveis para os blocos. Transmitir
  alterações incrementais, nunca o `projeto.ndjson` inteiro a cada tecla.
- O `Y.Text` de cada bloco espelha a **string de marcação** (`dados.texto`),
  não o HTML renderizado; cada PC deriva o HTML localmente para exibição.
  Evite regravar o `Y.Text` inteiro a cada tecla por causa do vaivém
  DOM↔marcação — o binder deve aplicar só o delta.
- `y-indexeddb` guarda a cópia do documento em cada navegador (será o
  primeiro uso de IndexedDB no projeto). `y-webrtc` conecta os participantes;
  um servidor de sinalização (processo separado do `serve.py`, por exemplo o
  `y-webrtc-server` em outra porta) apenas ajuda a formar a conexão, sem
  persistir conteúdo. Na rede local, o teste pode começar em `localhost`
  (`serve.py` precisará escutar em `0.0.0.0` para dois PCs — hoje ele faz bind
  fixo em `127.0.0.1`); atenção: fora de
  `localhost` não há contexto seguro, e sem ele o `password` do provider
  **lança um `TypeError` sincronamente** ao construir o provider, em vez de
  falhar em silêncio (medido — ver "Resultados já medidos"). Note que
  `http://127.0.0.1` **é** contexto seguro, então o defeito só aparece no IP da
  LAN: HTTPS deixa de ser "acesso remoto" e vira pré-requisito do teste
  em dois PCs (item 5), com a sinalização em WSS.
- Conferir o MIME com que `serve.py` serve arquivos `.mjs` (depende do
  `mimetypes` do sistema; se vier `application/octet-stream`, o navegador
  recusa o módulo). Neste ambiente já está resolvido — o `mimetypes` do
  Python 3.14 devolve `text/javascript` para `.mjs` —, mas isso é do sistema,
  não do projeto: a lista `ROUTES` de `testes/check.sh` é a rede de segurança.
- A paginação e o HTML continuam locais em cada PC. Presença e cursores são
  estados temporários (`awareness` do y-webrtc basta para contar pares); o
  conteúdo do documento é persistido localmente.
- Figuras não entram como bytes no `Y.Doc`: ele guarda hash, nome/tipo e
  referência. Cada PC solicita o arquivo ausente a um par conectado, confere
  o hash e o salva em armazenamento local. A prévia pode usar uma URL de objeto;
  a exportação precisa continuar capaz de montar `imagens/<nome>`. `y-webrtc`
  sincroniza o documento; a transferência de arquivos precisa de um canal
  próprio (por exemplo, uma biblioteca de transferência WebRTC).
- Não há pub-sub de documento no app: para aplicar updates remotos, basta
  atualizar o estado e chamar `renderizar()` diretamente, como as ações da UI
  já fazem.

## Esboço de API do módulo colaborativo

Provável, não contratual — o protótipo pode divergir, mas mantenha os pontos
de contato com o código existente. Módulo novo em `src/cola/`, carregado como
ESM sem build, seguindo o estilo do projeto (nomes em português, eventos
customizados `artbook:*` **no `window`**, como o `artbook:revista` existente —
conferido: `src/bancada.js` faz `window.dispatchEvent` e os ouvintes em
`src/app.js` e `src/ui/navegador-paginas.mjs` escutam `window`; este documento
dizia `document`, e seguir isso criaria eventos que ninguém recebe. Hoje
`artbook:revista` é o **único** evento `artbook:*` do projeto, então é ele que
define a convenção).

**Estrutura do `Y.Doc` por sala:**

```
meta      → Y.Map    { projetoId, versaoFormato, estilo }
blocos    → Y.Map    idBloco → Y.Map { tipo, posicao, dados: Y.Map { texto: Y.Text, codigo: Y.Text, ... } }
```

`versaoFormato` agora é `3`. Texto de parágrafo e fonte do bloco Código são
`Y.Text`; o perfil visual fica em `meta.estilo` e acompanha a sala. A ordem é calculada por `posicao` em cada bloco,
com desempate por ID; isso evita IDs repetidos quando peers movem o mesmo bloco
concorrentemente. A `Y.Array ordem` de documentos v1 é mantida no histórico Yjs,
mas não é mais lida. Ao carregar um IndexedDB v1, o app preenche `posicao`; em
v2, converte `codigo` atômico em `Y.Text`. As duas migrações atualizam o meta
para v3 antes de conectar. O tópico WebRTC recebe o prefixo
`artbook-formato-3:` para impedir mistura com abas de esquemas anteriores.

`doc.blocks` local continua sendo o que a UI renderiza; o `Y.Doc` é a fonte
compartilhada a partir da qual o estado local é derivado.

**`src/cola/sala.js` — ciclo de vida da sala**

```js
entrarNaSala({ projetoId, urlSinalizacao, sala? }) → Promise<Sala>
  // sala: ler do mapa local `projetoId → { sala, senha }`; se não houver,
  // sortear um ID aleatório e gravar (não derivar de projetoId — item 4).
  // Carrega IndexedDB (`artbook-cola-<projetoId>`), migra v1→v2 se necessário,
  // depois conecta WebrtcProvider no tópico versionado e hidrata doc.blocks.
sairDaSala() → Promise<void>
sala.modo → 'observando' | 'editando' | 'offline'
```

Eventos no `document`: `artbook:cola-conexao` (`{ estado, pares }`, com
contagem vinda do `awareness` do y-webrtc), `artbook:cola-doc-pronto`
(cópia local do y-indexeddb carregada — pré-requisito para editar sem
reescrever o que veio do par), `artbook:cola-erro`.

**`src/cola/doc.js` — ligação entre `Y.Doc` e `src/state.js`**

```js
ligarBloco(idBloco, campo = 'texto') → { obter() → string, inserir(delta) }
  // binder por bloco: edição local aplica delta no Y.Text com
  // transact(doc, origemLocal); observador do Y.Text aplica alterações
  // remotas em dados[campo] e dispara renderizar() (debounce, como app.js).
const origemLocal = 'artbook-cola'  // tag de origem: dentro do observer,
  // ignora updates com essa origem para não reenviar em ciclo nem poluir
  // o undo/redo (que continua snapshot inteiro por ora).
aplicarRemotas() → void  // chamado pelo observer: Y.Doc → state.doc.blocks
desligarBloco(idBloco) → void
```

Seleção/cursor: reusar `guardarCaret`/`restaurarCaret` de `src/editar.js`
antes/depois de aplicar update remoto; só não reconstruir o campo ativo.
**Conferido:** as duas funções existem e são exportadas (`src/editar.js`), e já
são usadas assim no caminho de redesenho do próprio editor — guardar antes,
redesenhar, restaurar depois. O plano de reúso é sólido.

**`src/cola/modo.js` — comportamento por modo (single source of truth)**

```js
definirModo('local' | 'colaborativo')
noModoColaborativo() → boolean
```

No modo `colaborativo`, o gate desativa: snapshot `artbook-doc-v2`
(`state.salvar`), autosave/agendamento de `src/ui/persistencia.mjs`, o
`PUT /api/projetos/{id}` e o `POST /api/imagens` de `guardarImagem()`.
Volta ao modo `local` ao sair da sala (aí o fluxo antigo reassume). Idealmente
implementado como early-return nessas funções, não como remoção de código —
o modo local deve continuar funcionando intacto.

**`src/cola/figuras.js` — transferência sob demanda (canal próprio)**

```js
publicarFigura(hash, bytes, { nome, tipo, tamanho }) → void
  // anuncia disponibilidade no Y.Doc: figuras → Y.Map
  //   hash → { nome, tipo, tamanho, detentores: Y.Array [peerId] }
solicitarFigura(hash) → Promise<Blob>
  // pede ao detentor via canal de dados WebRTC (biblioteca de transferência
  // P2P), em partes com progresso (evento `artbook:cola-figura-progresso`);
  // confere tamanho e sha256 antes de resolver; grava em IndexedDB
  // (`artbook-midia`) para não retransferir após recarregar.
estadoFigura(hash) → 'local' | 'transferindo' | 'aguardando-par' | 'erro'
  // 'aguardando-par' quando nenhum detentor está online → prévia com
  // placeholder; exportar só monta imagens/<nome> para figuras 'local'.
aoReceberPedido(callback) → void  // lado do detentor: responde com os bytes
```

**Boot em modo colaborativo** (`src/app.js`): o `restaurarUltimoProjeto()` de
`src/ui/persistencia.mjs` é substituído por `entrarNaSala()`; o GET
`/api/projetos/{id}` não roda, então o servidor nunca vê o documento. Se o
`y-indexeddb` estiver vazio e nenhum par estiver online, mostrar estado
"aguardando alguém que já tenha o projeto" em vez de abrir vazio.
**O predicado exato foi medido** (ver "O vazio ambíguo"): enquanto
`persistSynced === true && roomSynced === false`, o app **não sabe** se o
projeto está vazio ou se o par não chegou — esse é o estado de espera, e
`synced` só vira `true` depois de um `syncStep2` de algum par, então "vazio
confirmado" não existe sem par. Esperar o evento `synced` sem timeout trava
para sempre (`null` eterno).

**Limite inevitável:** sem cópia central, um PC novo só recebe o projeto quando
algum PC que já o possui estiver online. Se todos perderem suas cópias locais,
não haverá de onde recuperar o projeto. Armazenamento do navegador também não
substitui um backup exportável.

## Pontos abertos para discussão

Pontos que vão aparecer durante a implementação — anotar antes de começar
para não tropeçar neles em pleno teste. A lista vem de escolhas de design
(acesso, identidade, backup) que ficaram subentendidas nas seções acima.

**Ordem por prioridade arquitetural, não por gravidade percebida.** Os itens
abaixo estão agrupados por dependência: um grupo só entra em discussão depois
que o anterior estiver fechado, e dentro do grupo cada item declara do que
depende. A regra é literal — se o item 1 não estiver resolvido, os itens 2 em
diante não têm sobre o que decidir; um item marcado com *Depende de* não pode
ser fechado antes do item citado. As seções que vêm depois desta
(Escalabilidade, Criptografia, Voz, Marcos) tratam de problemas que só existem
depois que a sala e o documento compartilhado estiverem de pé — a exceção é a
senha da sala, decidida no item 6 e detalhada em "Criptografia em trânsito e
em repouso".

### A. Fundação — sem isso não existe sala nem documento

1. **Como o projeto existente entra na sala pela primeira vez.** O checklist
   presume a sala pronta, mas não diz como um `projeto.ndjson` atual vira o
   `Y.Doc` inicial: quem abre primeiro cria a sala a partir da cópia local?
   E se dois PCs abrirem "primeiro" ao mesmo tempo — duas salas com mesmo
   ID, o CRDT faz merge, mas vale explicitar o critério (o que vence quando
   ambas as cópias estão vazias de `Y.Doc` e cheias de `localStorage`?).
   *Depende de:* nada. Bloqueia todos os itens seguintes.

2. **Vendorizar não é copiar arquivo — decidir o bundle.** Conferido nos
   pacotes publicados: só o `yjs` traz um ESM de arquivo único
   (`dist/yjs.mjs`, ~300 KB), vendorizável no padrão de `vendor/mathlive`;
   `y-webrtc` e `y-indexeddb` publicam apenas `.cjs` mais `src/` com imports
   nus (`lib0/websocket`, `simple-peer/simplepeer.min.js`, `y-protocols/sync`),
   que não resolvem no navegador sem importmap nem bundler. Escolher entre
   (a) um bundle único commitado, gerado uma vez por esbuild/rollup, ou
   (b) importmap mais `lib0`/`y-protocols`/`simple-peer` vendorizados soltos.
   Dois efeitos no harness — e **um deles este documento descrevia errado**
   (ver "Resultados já medidos"): o `testes/check-imports.py` **não** reprova
   import nu, porque especificador sem `./`, `../` ou `/` é ignorado, e ele
   varre só `.js`; o bundle novo em `vendor/` passa sem editar allowlist (não
   existe allowlist). O que ele **não** faz é proteger contra alguém
   reintroduzir um import nu que só quebra no navegador — essa guarda precisa
   ser escrita. A lista `ROUTES` do `check.sh` precisa ganhar as rotas novas,
   mas ela só compara sha256 do disco com o do fio: **não confere
   `Content-Type`**, então conferir o MIME de `.mjs` é item separado. Números
   medidos: bundle com esbuild = **466,3 KiB (96,1 KiB gzip), zero flags** —
   nada de remendo de builtin do Node. Registrar também o risco: o `y-webrtc`
   depende de `simple-peer` (abandonado em ~2021, e a seção de voz manda
   evitar) — a prova mostrou que ele **funciona** hoje no Chrome 154, mas isso
   é dívida de manutenção, não bug.
   *Depende de:* nada. É o primeiro código do protótipo (bloco 1 do checklist).

3. **Servidor de sinalização: processo, dependência e ICE.** É um segundo
   processo, sem persistência. O `bin/server.js` do `y-webrtc` precisa de
   `ws` — é o único lugar do projeto onde npm aparece, então isolar (por
   exemplo `servidor/cola/` com o próprio `package.json`) para não contaminar
   a regra "sem npm" do app; hoje o `web/abrir.sh` sobe só o `serve.py`, então
   decidir se ele passa a subir os dois (reservando a porta, como
   `servidor/porta.sh` já faz) ou se a sinalização fica como comando separado
   documentado. E o `y-webrtc` não traz STUN próprio: repassa `peerOpts` ao
   `simple-peer`, cujo padrão aponta para `stun.l.google.com` e Twilio — em
   LAN sem internet isso vira espera de timeout, então explicitar `iceServers`
   (vazio/host-only no teste local, coturn depois).
   *Depende de:* 2 — as bibliotecas precisam estar vendorizadas para o teste.
   **Confirmado na prova:** o `bin/server.js` **já existe** dentro do pacote
   `y-webrtc` (nome `y-webrtc-signaling`), com porta default 4444 lida de
   `$PORT` — **não é preciso escrever servidor**. A decisão que sobra é só se o
   `abrir.sh` sobe os dois processos.
   **Cuidado com a porta 4444 (verificado):** a disciplina de porta do projeto
   (`servidor/porta.sh`) não reserva — ela **mata quem estiver escutando**
   (`liberar_porta`, TERM e depois KILL). Isso é seguro para a 8765, que é o
   próprio servidor do app, mas adotar o default 4444 para a sinalização é
   convidar acidente: é porta que outras ferramentas usam. Na própria rodada de
   provas isto aconteceu — dois sinalizadores disputaram a 4444 e um teve de
   migrar para 4455. Escolher uma porta reservada explícita, diferente do
   default da biblioteca, e nunca chamar `liberar_porta` nela sem checar
   `porta_em_uso` antes.
   **E o default da sinalização é de terceiros (verificado no fonte de
   `y-webrtc` 10.3.0):** quem não passa `signaling` fica apontado para
   `wss://y-webrtc-eu.fly.dev`, um servidor público operado por outros. Como
   esta seção já decide que a sala é derivada de um ID aleatório justamente
   para o servidor não enxergar o nome do projeto, esse default anula a
   decisão em silêncio. **`signaling` tem de ser sempre explícito**, e uma
   asserção do harness deveria falhar se ele vier vazio.

4. **Colisão e identidade da sala.** Dois projetos distintos abertos com o
   mesmo identificador = desastre silencioso: as duas histórias se fundem sem
   aviso. Guardar um hash do conteúdo no `meta` do `Y.Doc` e comparar na
   conexão — divergência avisa antes de misturar. Aqui também se resolve a
   contradição do documento: o esboço de API diz "sala padrão derivada de
   `projetoId`", enquanto a seção de criptografia e o checklist pedem ID
   aleatório (para o servidor de sinalização não enxergar o nome do projeto).
   Com ID aleatório é preciso um mapa local persistido
   `projetoId → { sala, senha }`, senão reabrir o projeto não reencontra a
   sala.
   *Depende de:* 1 — só faz sentido nomear e comparar a sala depois de saber
   quem a cria.
   **Medido:** o tópico que o servidor de sinalização vê é **literalmente a
   string passada ao construtor** (`Room.name = name`, `topic: room.name`) — o
   `y-webrtc` **não sorteia nem deriva nada**; o único valor aleatório que ele
   cria é o `peerId` (UUID v4). Passar o `projetoId` como nome de sala entrega o
   `projetoId` ao servidor. A aleatoriedade é responsabilidade do app, e o
   default de `signaling` apontando para servidor de terceiros (item 3) torna
   isso mais urgente, não menos.

5. **Contexto seguro (HTTPS/TLS) — pré-requisito do `password`.** O
   `WebrtcProvider` deriva a chave da senha com `crypto.subtle` (PBKDF2 mais
   AES-GCM, em `src/crypto.js`) e só abre a sala dentro de `key.then(...)`.
   `crypto.subtle` não existe fora de contexto seguro, e o checklist manda
   testar em dois PCs com o `serve.py` em `0.0.0.0` — `http://` num IP de LAN.
   **Medido (o texto anterior estava errado):** não é `connected: true` com
   zero pares em silêncio — `new WebrtcProvider(...)` **lança sincronamente**
   `TypeError: Cannot read properties of undefined (reading 'importKey')`,
   porque `deriveKey` é uma arrow não-`async` chamada dentro do construtor. Só
   vira silêncio se o app engolir o throw, e aí a UI mostra "sem provider" para
   sempre. Duas consequências que o teste tem de declarar: **`http://127.0.0.1`
   é contexto seguro** (loopback), então a senha funciona para quem desenvolve
   e falha só no IP da LAN; e **sem `password` a origem insegura conecta
   normalmente** — o que quebra é exclusivamente o caminho da senha. Vale
   igualmente para o sha256 das figuras e para qualquer plano de E2E com
   WebCrypto. Decidir antes do primeiro teste: certificado local
   (mkcert/self-signed) servido pelo `serve.py`, túnel, ou a flag de origem
   insegura do navegador — lembrando que página HTTPS não pode falar `ws://`
   (mixed content) e que a sinalização passará a exigir WSS. **Tentativa de
   verificar isso em 2026-10-01: inconclusiva.** Com `https://` de certificado
   self-signed aceito por flag, o `ws://` **abriu** para o IP da LAN, sem
   bloqueio (e para loopback também, mas aí já se esperava: loopback é
   *potentially trustworthy* e não conta como conteúdo misto). O resultado não
   fecha a questão porque o bypass de certificado pode ter desativado a própria
   checagem de conteúdo misto — para decidir, é preciso TLS de verdade (túnel).
   **Manter WSS como requisito**, que é a hipótese segura, e tratar a afirmação
   como não verificada. No laboratório, o
   túnel HTTPS resolve isso para o teste remoto (ver "Laboratório de teste"),
   mas não para o cenário de dois PCs na LAN em `http://`, que é o caso real.
   *Depende de:* 3 — o certificado é do mesmo endereço que serve app e
   sinalização.

6. **Acesso à sala = qualquer um com o link.** Sem contas, convite é
   compartilhar o link (e a senha). Revogar alguém é trocar a senha — e a
   chave nova precisa chegar a quem deve ficar. Resumir como "controle de
   acesso = posse do segredo" e registrar a consequência: o link é a
   credencial, perdê-lo vaza o documento.
   *Depende de:* 4 e 5 — o segredo é atributo da sala e só funciona em
   contexto seguro. É decisão de fundação porque o `password` do
   `WebrtcProvider` entra desde o primeiro teste (bloco 1 do checklist).
   **Medido, e o item precisa dizer isto:** trocar a senha **revoga acesso
   futuro de forma efetiva** — com senhas diferentes os dois lados não
   negociam (`peers = 0`, sem corrupção). Mas a falha é **silenciosa** na UI: só
   aparece um `unhandledrejection: OperationError` no lado que tenta decifrar, e
   nada do lado do outro; o `connected` continua `true` porque o WebSocket de
   sinalização está aberto. Quem for revogado mantém o que já sincronizou —
   trocar a senha não apaga cópia local de ninguém. Avisar "senha incorreta" é
   trabalho de aplicação, não da biblioteca.

7. **Versão do Yjs no formato.** Updates de CRDT não são compatíveis
   entre versões principais. `meta.versaoFormato` (já previsto na API)
   precisa guardar a versão do `yjs` no momento da criação, para
   recusar joins incompatíveis em vez de corromper o documento
   silenciosamente.
   *Depende de:* 4 — o `meta` é escrito uma única vez, na criação da sala;
   sem identidade de sala não há onde gravar a versão.

### B. Escopo do documento e o binder

8. **Os outros campos do documento.** O estado não é só `blocks` — também
   `literal` e `nocite` (`src/state.js`). O protótipo sincroniza esses
   campos também ou declara explicitamente fora do escopo? Hoje está
   subentendido, precisa ser dito.
   *Depende de:* 1 — a hidratação inicial é o que define quais campos têm
   lugar no `Y.Doc`.

9. **Identidade e autoria.** CRDT atribui `clientID` aleatório por sessão,
   não dá para saber quem escreveu o quê de forma durável. Mínimo viável:
   nome/cor via `awareness` (efêmero, barato). Atribuição por parágrafo
   exigiria atributos no `Y.Text` (`Y.Map` por trecho com autor) — fora do
   protótipo, mas registrar como decisão consciente no relatório.
   *Depende de:* 8 — a resposta decide se o schema (já fechado no item
   anterior) carrega atributos por trecho ou não; é a última chance de mudar
   o schema sem migração.

10. **De onde sai o delta do binder.** O documento exige aplicar só o delta no
    `Y.Text`, mas `paraMarcacao()` devolve a string inteira — falta nomear o
    mecanismo (diff de prefixo/sufixo contra um espelho local, ou delta
    explícito), senão o binder reescreve o
    texto todo a cada tecla, que é justamente o vaivém que o desenho proíbe.
    **Corrigido: `Y.Text.diff` não existe.** Conferido em yjs 13.6.33 —
    `Y.Text.prototype.diff` é `undefined`. O que existe é
    `Y.Text.toDelta()` / `applyDelta()` (representação em deltas, não diff) e
    `Y.diffUpdate()`, que compara **updates**, não strings. Ou seja: o diff de
    texto tem de vir de fora — prefixo/sufixo contra um espelho local é a via
    sem dependência nova, que é o que o estilo do projeto pede.
    Junto disso: adiar a aplicação de update remoto enquanto o campo está em
    composição (`isComposing`, teclas mortas de acento, IME), que é o que
    quebra o cursor de quem digita `´`, `` ` `` e `~`.
    *Depende de:* 8 — o mecanismo segue o schema fechado no item anterior.

### C. Comportamento no modo colaborativo

11. **Desfazer/refazer contra updates remotos.** O desfazer atual troca
    `doc.blocks` inteiro por um snapshot antigo (`src/state.js`). Em modo
    colaborativo, um Ctrl+Z local depois de edições remotas empurra o snapshot
    velho como edição local no `Y.Text` — apaga o que o par escreveu, para
    todos. Não basta ignorar a origem no histórico: decidir entre
    `Y.UndoManager` com `trackedOrigins` (desfazer por autor) ou desligar
    desfazer/refazer enquanto se está na sala, e registrar a escolha no bloco 2
    do checklist.
    *Depende de:* 8 e 10 — precisa do schema e da tag de origem do binder.
    **Confirmado na auditoria do código:** `undo()` e `redo()` trocam
    `doc.blocks`, `doc.literal` e `doc.nocite` inteiros pelo `JSON.parse` de um
    snapshot (`snapshot()` em `src/state.js`), sem nenhum delta. O que o item
    chama de "tag de origem" **não existe hoje** — a string `origemLocal` não
    aparece em lugar nenhum do projeto, e não há nenhuma origem de edição em
    `src/state.js`; o campo `origem` que existe é do contexto de renderização
    (`{ id, campo }`). Não há colisão a evitar, mas convém não confundir os dois
    conceitos.

12. **Backup e exportação com figuras vindas por P2P.** Com autosave e `PUT`
    desligados, a única cópia durável é o `IndexedDB` de cada par — mais
    frágil que o fluxo atual, e a exportação periódica `.zip`/`.tex` segue
    sendo o backup. Só que `servidor/serve.py` monta o pacote com o tex/bib
    vindos do cliente mas busca `artbook.cls`, `fonts/` e `imagens/` no disco
    do servidor, devolvendo `X-Artbook-Faltando`: figura recebida por P2P vive
    no `IndexedDB` e sai faltando no zip — justamente o backup em que este item
    confia. **Decisão para o protótipo:** aceitar a exportação parcial e avisar
    com `X-Artbook-Faltando`, em vez de adicionar agora um segundo montador de
    ZIP no cliente. A figura P2P precisa ser exportada antes de fechar a sala;
    se ainda não estiver no disco do servidor, o pacote não a contém.
    *Depende de:* 8 e do bloco 3 do checklist — só há o que exportar depois que
    o documento compartilhado e as figuras locais existem.
    **Confirmado na leitura de `_exportar_pacote`:** o zip recebe `artbook.cls`
    e `fonts/*.otf` lidos do disco do servidor e as imagens procuradas por
    `achar_imagem(nome, projeto)`; o que não é encontrado entra em `faltando` e
    sai no cabeçalho `X-Artbook-Faltando`. O ensaio `python3
    testes/cola-figuras-exportacao.py` confirmou que o ZIP conserva o `.tex`,
    omite a figura P2P que não chegou ao servidor e lista seu caminho no
    cabeçalho. **Nuance que vale anotar:** o
    `faltando` só rastreia **imagens** — se o `artbook.cls` não estiver no disco
    do servidor, ele é simplesmente omitido do zip (`if classe.is_file()`) sem
    entrar na lista de faltantes. Ou seja, o aviso que este item usa como
    sinal de "backup incompleto" é cego para a classe.

13. **Saída da sala: o gate fica no boot, não no salvamento.** Desligar
    `state.salvar()` (snapshot `artbook-doc-v2`) junto com o `PUT` faz o modo
    local reabrir o snapshot antigo ao sair da sala — o projeto "volta no
    tempo". O gate deve valer para a *restauração* (boot) e para o `PUT`; o
    espelho local pode continuar sendo escrito, porque é local e não fere a
    premissa.
    *Depende de:* 8 — o gate incide sobre o mesmo estado que o binder hidrata.
    **Pontos exatos a desligar (auditados; citar o símbolo, não a linha, porque
    o arquivo está em movimento):** o snapshot sai de `st.salvar()`, chamado em
    `src/app.js` e em `src/editar.js` (no `blur`, para campos de texto cru); o
    autosave é `agendarAutoSalvar()` / `salvarAgora()` em
    `src/ui/persistencia.mjs`, com a espera em `ESPERA_AUTO_SALVAR = 1200` ms; a
    gravação no servidor é o `api('PUT', rotaProjeto(...))` dentro de
    `salvarAgora()`, mais um `fetch(rotaProjeto(...))` no caminho de
    fechamento da aba; e o envio de figura é o `fetch('/api/imagens', ...)` em
    `src/app.js`. É essa lista que o modo colaborativo tem de emudecer — sem
    esquecer o caminho de fechamento, que é o mais fácil de passar batido.

14. **Múltiplas abas do mesmo usuário.** Hoje o app carrega `localStorage`
    por aba. Em modo colaborativo, duas abas com o mesmo projeto se veem
    pelo `BroadcastChannel` do `y-webrtc` — definir se isso é aceitável
    (espelhamento), se trava uma das abas, ou se cada aba entra como par
    separado.
    *Depende de:* 4 e 9 — exige saber qual é a identidade de uma sessão antes
    de decidir se duas abas são um par ou dois.
    **O comportamento default já está medido no fonte (y-webrtc 10.3.0):**
    `filterBcConns` vem `true`, e com ele um anúncio de sinalização vindo de um
    par que já está no `BroadcastChannel` é **descartado**
    (`y-webrtc.js:502` pula quando `room.bcConns.has(data.from)`). Ou seja: por
    padrão, duas abas do mesmo navegador **não** formam conexão WebRTC entre si
    — sincronizam só pelo `BroadcastChannel`, e o provider reporta esses pares
    à parte, no campo `bcPeers` do evento `peers` (linhas 110 e 220). Isso
    resolve o como medir: a UI pode contar `peers` e `bcPeers` separadamente e
    a decisão do item deixa de ser adivinhação — resta escolher o que fazer com
    o número, e isso é produto. Consequência de escala a não esquecer: abas
    ligadas por `BroadcastChannel` **não** ocupam vaga de `maxConns`.
    **E foi medido:** duas abas do mesmo context sincronizam sem travar
    (`webrtcConns = 0` nos dois, `bcConns = 1` em cada, convergência em ~4 ms),
    e um terceiro context vê as duas como **dois** clientIDs no awareness e
    **um** `bcPeer` — cada aba mantém uma única conexão WebRTC, com ele. Não há
    travamento de aba, então a opção "travar uma das abas" não é necessária por
    limitação técnica.

### D. Robustez — só testável com A–C de pé

15. **Sleep/wake e troca de rede.** Notebook dormindo mata conexões P2P
    silenciosamente — como o app detecta (`iceConnectionState` em
    `disconnected`/`closed` por mais de N ms) e dispara a reconexão? Trocar
    de WiFi para cabo no meio da edição é o cenário mais comum de "parou
    de funcionar e ninguém sabe por quê". Vale um teste automatizado que
    derruba a interface e mede o tempo até a reconvergência.
    *Depende de:* 11–14 — o transporte só se testa com a sala, o schema e o
    modo colaborativo funcionando. É o cenário de falha mais frequente, por
    isso vem antes da recuperação destrutiva.
    **Já há números para comparar.** Reconexão do transporte depois de uma queda
    forçada: `webrtcConns 1 → 0` em 5-7 ms no lado remoto, reconvergência em
    **27-37 ms**. Reconexão da sinalização é automática e barata: o
    `bin/server.js` pinga a cada **30 s** e derruba quem não responde, mas o
    cliente só materializa o `close` quando a rede volta, e o
    `lib0/websocket.js` reabre em **~1 ms** com backoff
    `min(log10(n+1)*1200, 2500)` ms — sem ninguém chamar `connect()`. E o lado
    feio, que é o que este item existe para consertar: quando um par **fecha o
    context**, o sobrevivente leva **15,1 s** para ver `webrtcConns → 0` e
    **32,9 s** para a awareness cair de 2 para 1. Ou seja, há **meio minuto de
    par fantasma** — se a UI mostrar "quem está na sala", ela mente por 33
    segundos. É o alvo do detector de `iceConnectionState` que este item pede.

16. **Recuperação destrutiva.** Apagar/corromper o `IndexedDB` e ressincronizar
    da rede (cobre "navegador novo + disco cheio"); um par com cópia muito
    antiga reconectando a uma sala evoluída — o Yjs lida, mas vale um teste
    explícito para não virar surpresa na primeira vez que acontecer.
    *Depende de:* 15 — recuperar uma cópia perdida pressupõe que a reconexão
    já é confiável.

17. **Durabilidade local: `persist()` e fechamento da aba.** Sem
    `navigator.storage.persist()`, o navegador pode evictar o `IndexedDB` sob
    pressão de disco — e "os dados duráveis ficam nos PCs" passa a ser
    best-effort. Além disso, o `y-indexeddb` grava update por transação
    assíncrona: fechar a aba logo depois de digitar, com todos os pares
    saindo, pode perder as últimas teclas. Pedir persistência, usar
    `estimate()` para mostrar a cota e testar o fechamento abrupto.
    **Medido — este item não pode ser portão:** `navigator.storage.persist()`
    devolveu `false` em **todas** as configurações testadas (context efêmero,
    context persistente, Chromium e Chrome do sistema), então o harness não
    consegue provar persistência concedida; isso passa a best-effort, medido em
    perfil humano. E a perda por fechamento abrupto **não se confirmou**: com
    `page.close()` a 5-10 ms da última tecla foram 0/5 perdas, e com `SIGKILL`
    nos renderers 0/3 — a transação do IndexedDB já emitida é concluída pelo
    processo do navegador. O teste não pode afirmar que perde (nem que sempre
    salva: num bulk de 500 `put` sem `await` foi 500/500 de perda). Números de
    crescimento e cota em "Resultados já medidos".
    *Depende de:* 12 — é a mesma garantia durável em que o backup se apoia.

### E. Operação e decisão de produto — só depois de o protótipo provar valor

18. **Custos operacionais.** VPS pequeno para sinalização é irrisório
    (centenas de salas por mês cabem em instância de US$ 5); TURN é
    variável por banda relayada e é o item a orçar com cuidado; PartyKit
    ou similar entram na conta só se migrar para relay.
    *Depende de:* as métricas do bloco 4 do checklist (fração de pares que
    precisa de TURN, bytes relayados); sem números medidos o orçamento é
    chute.

19. **Caminho pós-protótipo.** O que sobra para virar produto depois do
    Marco B: integrar todos os blocos (não só Parágrafo), presença
    visível, gestão de chaves, backup automático, e o eventual relay
    para ≥10 pares. O relatório já pede esforço estimado — uma lista
    honesta desses marcos ajuda a decidir se o protótipo vale virar
    investimento.
    *Depende de:* 18 e do relatório do Marco B — o caminho pós-protótipo só
    se decide com os custos reais na mão.

## Escalabilidade — problemas esperados, ferramentas e métricas

### Problemas esperados

1. **Malha WebRTC cresce em O(n²):** o `y-webrtc` conecta cada par a todos os
   outros. Na prática, ~6–10 pares por sala já degradam (latência de
   convergência, falhas de ICE, gasto de CPU por conexão).
2. **Servidor de sinalização como gargalo:** o `y-webrtc-server` é um processo
   único em memória. Não persiste conteúdo (ok pela premissa), mas com muitas
   salas ou entradas simultâneas vira ponto de indisponibilidade.
3. **Awareness em malha:** updates de presença a cada movimento de cursor são
   replicados para todos os pares — tráfego desproporcional com muitos pares.
4. **Crescimento do `Y.Doc`:** o histórico de deleções (delete set) faz o
   estado codificado crescer mesmo com o texto estável; documentos longos e
   muito editados pesam e encarecem cada join.
5. **Cota de armazenamento do navegador:** o `y-indexeddb` acumula updates;
   navegadores limitam/evictam IndexedDB sob pressão de disco.
6. **Burst de sincronização:** cada novo par recebe o estado inteiro; N entradas
   simultâneas multiplicam o tráfego (em malha, saem do detentor).
7. **Figuras P2P:** o detentor original vira gargalo de upload — todo par novo
   baixa os bytes dele.
8. **Custo de merge:** aplicar updates é proporcional ao tamanho do documento;
   repaginação a cada alteração remota agrava em docs grandes.

**Limite escolhido pelo usuário:** no máximo **10 participantes simultâneos por
sala**. O ensaio abaixo cobre esse tamanho. O sinalizador aplica esse teto por
inscrição no tópico (uma sessão/aba conta como participante), recusa novas
inscrições e libera a vaga quando uma conexão sai. Isso não equivale a limitar
identidades autenticadas, que ainda não existem no protótipo.

### Ferramentas e saídas possíveis

- **Manter `y-webrtc` (malha)** para o protótipo e salas pequenas: zero
  infraestrutura, zero persistência. É o ponto de partida.
- **Relay efêmero (topologia estrela):** `y-websocket`, Hocuspocus ou PartyKit
  segurando o `Y.Doc` apenas em memória, sem disco — se o relay cair, os pares
  ainda têm cópia local e um novo relay reconstrói a sala. Continua dentro da
  premissa (servidor não guarda nada durável). PartyKit (Cloudflare Durable
  Objects) dá uma sala por objeto e escala horizontalmente.
- **Várias instâncias de relay:** `y-redis` para sincronizar relays entre si,
  com roteamento "sala afetiva" no balanceador.
- **TURN (ex.: coturn):** necessário quando a conexão direta falha (rede
  simétrica, CGNAT). A fração de pares que precisa de TURN é um custo
  recorrente de banda — medir antes de decidir.
- **Compactação periódica:** rebase com `Y.snapshot`/`encodeStateAsUpdate` e
  limpeza dos updates antigos do `y-indexeddb` (o par mais antigo da sala pode
  publicar o snapshot de base).
- **Figuras:** depois de baixar, cada par vira seed (modelo torrent), aliviando
  o detentor original. Aceitar um objeto de armazenamento (S3/MinIO) para
  figuras é uma decisão de produto que **viola a premissa atual** — só
  reavalie com dados.

### Largura de banda no servidor

Verificado no [código-fonte do y-webrtc](https://github.com/yjs/y-webrtc/blob/master/src/y-webrtc.js): na malha, o servidor de sinalização carrega apenas `subscribe`/`announce`/`signal` (SDP/ICE) — poucos KB por entrada, sem tráfego contínuo. Updates e awareness vão só para as conexões WebRTC (P2P) e para o BroadcastChannel (abas na mesma máquina, quando `filterBcConns`, padrão `true`). Ou seja: **o custo de banda do servidor é essencialmente TURN + sinalização**, e o gargalo do `y-webrtc-server` é conexões simultâneas (escalar com mais instâncias, não com mais banda).

- **`maxConns` do provider (padrão 20–35, aleatório)** já limita o tamanho da malha por par — conhecer esse teto ao definir o limite de usuários; pares além dele podem ficar sem conexão até vagarem.
- **TURN é o único custo grande de banda.** Alavancas: STUN primeiro, TURN só como último recurso; preferir TURN/UDP (TCP/TLS quase dobra o overhead); IPv6 quando disponível (muitos pares conectam direto sem relay); coturn com cotas por usuário.
- **Awareness com throttle** (≥ 100–150 ms) reduz proporcionalmente também o que o TURN teria que relayar.
- **Voz — Opus DTX** (supressão de silêncio): corta ~50%+ dos bytes de áudio em silêncio; na malha reduz o upload de cada par, no TURN reduz o relay.
- **Figuras com seeding**: cada par que baixou vira fonte, sem custo de servidor.
- **Se migrar para relay** (y-websocket/Hocuspocus/PartyKit), aí os updates cruzam o servidor. Minimização, em ordem de impacto: manter sync incremental (só estado cheio no join), transações que agrupam updates por mensagem, awareness com throttle, sem eco ao remetente, fanout via `y-redis` com afinidade de sala. `permessage-deflate` tem ganho marginal em updates binários pequenos e custa CPU — avaliar com dados.

### Se for impor limite de usuários: métricas para decidir

Instrumentar no protótipo (parte destas medições já existe; os itens abaixo
marcados ainda estão pendentes):

- Nº de pares por sala (via `awareness`) e distribuição ao longo do tempo.
- Bytes/s de updates por sala e tamanho do estado codificado (state vector) —
  define o custo de cada join e o teto prático de crescimento.
- **Latência de convergência p50/p95:** tempo da tecla local até aparecer
  aplicada no par remoto — a métrica principal de experiência.
- Tempo de sync de um par novo (join time), do pedido ao `synced`.
- Taxa de falha de ICE / fração de pares que só conecta via TURN, com bytes
  relayados (coturn expõe estatísticas de tráfego) — o custo real de banda do
  servidor.
- Uso de IndexedDB e memória do `Y.Doc` após N edições (crescimento real).
- Mensagens/s no servidor de sinalização por sala.

**Medição local em 2026-10-03:** `python3 testes/cola-usuarios-banda.py
--usuarios N` abre até 10 BrowserContexts isolados, sem STUN, e forma uma malha
WebRTC completa. Cada cenário sincroniza um `Y.Text` inicial de 65.536
caracteres e depois simula 20 edições de 256 caracteres por usuário, a cada
20 ms. O teste conta o payload aceito por `RTCDataChannel.send()` e as mensagens
WebSocket de sinalização. Não inclui cabeçalhos UDP/IP/DTLS/SCTP, retransmissões
nem tráfego de uma rede real. Conta `BroadcastChannel` à parte: houve posts
locais, mas nenhum recebimento entre os contexts, então esses bytes não foram
tratados como tráfego de rede.

| Participantes | Conexões WebRTC | Sync inicial de 64 KiB | Burst IA (texto gerado → payload enviado) | Sinalização recebida agregada | Tráfego total medido |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 1 | 131.379 B | 10.240 B → 22.482 B (2,20×) | 8.710 B | 167.011 B (0,167 MB) |
| 5 | 10 | 1.318.460 B | 25.600 B → 560.600 B (21,90×) | 167.590 B | 2.088.038 B (2,088 MB) |
| 10 | 45 | 5.765.485 B | 51.200 B → 5.052.780 B (98,69×) | 1.373.264 B | 12.375.266 B (12,375 MB) |

O tráfego total soma `RTCDataChannel.send()` e os bytes de sinalização WebSocket
enviados/recebidos pelos contextos; não soma de novo as mensagens recebidas no
DataChannel. Inclui a sinalização de conexão inicial, mas não overhead de rede.
Portanto, no ensaio atual o cenário de 10 participantes totalizou **12,375 MB**.

| Participantes | Entrada até convergência p50/p95 | Edição até aplicar no peer p50/p95 | Pares ICE ativos | Candidato / RTT p50 |
| ---: | ---: | ---: | ---: | --- |
| 2 | 380 / 548 ms | 1 / 3 ms | 2 | host / 0,5 ms |
| 5 | 514 / 942 ms | 2 / 5 ms | 20 | host / 1 ms |
| 10 | 941 / 1.550 ms | 23 / 51 ms | 90 | host / 1 ms |

As latências de edição vieram de 40/400/1.800 marcadores sintéticos recebidos,
com relógios no mesmo host; não representam internet. O join mede navegação até
convergência do texto. Todos os candidatos selecionados foram `host` com
`iceServers: []`; isso confirma o caminho local, não mede necessidade de TURN.
Com 10 participantes, a malha formou os 45 enlaces esperados e manteve p95 de
51 ms no burst. Como o usuário considera aceitável o tráfego observado, a
decisão atual é manter `y-webrtc` em malha no protótipo com teto planejado de 10
participantes; não há evidência local para escolher um relay para uso entre
redes.

Em todos os cenários, o texto convergiu e, após drenar a fila, os bytes enviados
e recebidos pelo DataChannel coincidiram. Com 10 usuários, o burst de 51.200 B
de texto gerou 55.342 B em updates Yjs locais e 5.052.780 B enviados pelo
DataChannel em cerca de 792 ms. A amplificação acompanha a malha e o reenvio de
updates recebidos; reduzir o tamanho da codificação sozinho não elimina esse
fator. Mesmo assim, o volume final é aceitável para o usuário e não será
otimizado agora. Os relatórios por usuário estão em
`testes/cola-usuarios-banda-{2,5,10}-65536.json`.

**Limite de mensagem resolvido localmente:** o primeiro ensaio registrou que
262.144 caracteres geravam um update de 262.169 B, acima do
`maxMessageSize = 262.144` do Chromium. O transporte agora divide mensagens
Yjs acima de 60 KiB e as remonta antes de `Y.applyUpdate`. Repeti a carga com
262.144 caracteres e com 1.048.576 caracteres: ambos convergiram, incluindo
20 edições por usuário, sem erros de navegador. Falhas de envio ou remontagem
emitem avisos estruturados `[y-webrtc-fragment]` no console. Os relatórios novos estão em
`testes/cola-usuarios-banda-fragmentacao-262144.json` e
`testes/cola-usuarios-banda-fragmentacao-1048576.json`; o relatório histórico da falha fica preservado em
`testes/cola-usuarios-banda-limite-mensagem.json`.

Regras de bolso iniciais (ajustar com os dados medidos, não fixar de antemão):

- Malha `y-webrtc`: teto de **6–10 pares por sala**; com ≥5 pares, se
  convergência p95 > ~500 ms ou join time > ~5 s, bloquear novos entrantes
  ou migrar a sala para relay.
- Awareness: desligar ou aplicar throttle ≥ 100–150 ms acima de ~8 pares.
- Documento: se o estado codificado > ~1–2 MB ou join time crescer de forma
  sustentada, introduzir compactação periódica (rebase).
- Decisão malha × relay: migrar quando a fração de salas com >10 pares passar
  de ~20%, ou quando pares via TURN passar de ~20–30% (custo de banda deixa a
  malha cara e o relay passa a ser mais barato que TURN para todos).

## Criptografia em trânsito e em repouso

**Já criptografado (sem trabalho):**

- Canais de dados WebRTC usam DTLS e mídia usa SRTP por obrigação de
  especificação — updates do Yjs, transferência de figuras e voz já trafegam
  cifrados P2P automaticamente. Na malha `y-webrtc` não há intermediário que
  leia o conteúdo.
- O `y-webrtc` aceita `password` no `WebrtcProvider`, mas **não é o que este
  documento dizia** (medido, ver "A senha da sala: o que ela protege de
  verdade"): ele cifra as mensagens que passam pela **sinalização** e pelo
  **BroadcastChannel** — nunca a carga do documento entre pares, que vai em
  claro no datachannel e cuja confidencialidade ali é só do DTLS. E o payload
  de sincronização **nunca passa pelo servidor de sinalização**: por lá só
  trafegam `announce`, SDP e ICE. O que a senha esconde do servidor é o
  **UUID do peer e o SDP completo** (IPs locais, credenciais ICE, fingerprint) —
  valor real de privacidade, mas outro valor. Exige contexto seguro: a derivação
  da chave usa `crypto.subtle`, que não existe em `http://` fora de `localhost`
  (item 5).
- Relay por WSS (previsto para acesso remoto) cifra o trecho PC↔relay.

**Gap real — E2E na camada de aplicação:**

- TLS/WSS é por trecho: um relay (`y-websocket`/Hocuspocus) **vê o documento em
  claro na própria memória**. Se o modelo de ameaças excluir o operador do
  relay, cifrar os updates do Yjs (e o awareness) com **AES-GCM via WebCrypto**
  — API nativa do navegador, sem dependência nova. Chave da sala compartilhada
  fora de banda: fragmento da URL (`#chave=...`, que não chega ao servidor) ou
  derivada de senha (PBKDF2). Na malha isso é opcional; importa sobretudo se
  migrar para relay. Referência: discussão da comunidade Yjs sobre E2E.

**Limites honestos (registrar no relatório, não resolver no protótipo):**

- Em repouso, `y-indexeddb` e localStorage ficam em claro no disco — a fronteira
  é a criptografia de disco do SO; cifrar o armazenamento local quebraria o
  sync incremental.
- Gestão de chaves é a parte difícil: rotação, entrada de membro novo, ausência
  de forward secrecy. Mínimo aceitável: senha de sala + confiança no primeiro
  uso (TOFU).
- Metadados: o servidor de sinalização enxerga nomes de sala — usar ID de sala
  aleatório em vez de derivar de `projetoId`.

**Ferramentas, por camada:**

- **WebCrypto API (`crypto.subtle`)** — nativa do navegador: AES-GCM, PBKDF2,
  HKDF, ECDH. Cobre o caso do protótipo (cifrar updates com chave de sala
  derivada de senha) sem vendorizar nada, e roda em hardware — o estudo do
  CryptPad mediu WebCrypto AES-GCM praticamente instantâneo contra ~60 ms do
  TweetNaCl/libsodium.js em JS puro.
- **@noble/ciphers** — auditada, ~3 KB gzip, AES-GCM/ChaCha20/XChaCha20; ESM
  puro, trivial de vendorizar em `vendor/` (XChaCha20 permite nonce aleatório
  sem contador). **@noble/curves** — X25519/Ed25519 se evoluir para troca de
  chaves assimétrica.
- **libsodium.js** — canivete suíço (secretbox, sealed box, Argon2id pronto
  para KDF forte); mais pesado (build wasm), maduro (CVE de validação de ponto
  Ed25519 em 2025, já corrigido). **TweetNaCl** — minimalista, usado pelo
  CryptPad, mas lento em JS puro.
- **Sem "yjs-encrypted" maduro:** a prática recomendada pela comunidade Yjs é
  cifrar a carga das mensagens no próprio provider (é o que a seção descreve).
  **Matrix-CRDT** é provider Yjs pronto com E2E (Olm/Megolm) sobre Matrix —
  boa referência de arquitetura, mas exige servidor Matrix (fora da premissa).
- **Voz em SFU (futuro):** Insertable Streams (`RTCRtpScriptTransform`) cifra o
  frame codificado antes do SFU — o que Jitsi/LiveKit usam para E2E de mídia.
  Na malha P2P não precisa: o SRTP já é ponta-a-ponta.

Recomendação para o protótipo: WebCrypto puro (ou @noble/ciphers, ~3 KB, se
quiser XChaCha20) + `password` do y-webrtc desde o dia 1 — **sabendo o que o
`password` é e o que não é** (medido acima): ele esconde metadados do servidor
de sinalização e cifra o BroadcastChannel, mas **não** é E2E da carga, porque
esta já vai cifrada pelo DTLS e a senha não toca nela. E2E de aplicação de
verdade é o que a subseção anterior descreve, e só passa a importar se o
transporte virar relay. libsodium/wasm só se a gestão de chaves evoluir para
exigir KDF forte (Argon2id).

## Chamada de voz na sala (opcional, pós-Marco B)

Voz é o caso mais simples de WebRTC e reaproveita a infraestrutura da sala:
o navegador entrega captura (`getUserMedia({audio: true})`), codec Opus
(~20–30 kbps por stream) e cancelamento de eco/supressão de ruído por padrão.
A premissa "sem servidor central" se mantém: o áudio flui P2P, usando o mesmo
servidor de sinalização (as mensagens de oferta/resposta podem circular pelo
mesmo WebSocket do y-webrtc) e o mesmo STUN/TURN.

Detalhes importantes:

- O `y-webrtc` é só dados — não carrega mídia. A voz exige `RTCPeerConnection`s
  próprios, um por par, com o *perfect negotiation pattern* de boilerplate.
  Em vanilla JS são ~150–250 linhas sem dependência nova (estilo do projeto).
- Malha de áudio serve bem até ~4–6 pares (upload de cada par cresce ×(n−1));
  acima disso, a saída é SFU self-hosted (LiveKit, mais leve; Jitsi, pesado).
  É o mesmo limite da malha de dados — as métricas de ICE/TURN já previstas
  informam essa decisão.
- Renegociação ao entrar/sair de pares durante a chamada é a maior parte da
  complexidade; mudo é `track.enabled = false`; "quem está falando" sai barato
  via Web Audio API (`AnalyserNode`).
- Bibliotecas: PeerJS segue ativo, mas traz sinalização própria/cloud;
  simple-peer está abandonado (~2021) — evitar. Atenção: o `y-webrtc` depende
  dele (item 2 dos pontos abertos); é risco assumido do protótipo, não
  detalhe da voz.

## Laboratório de teste (quando faltar dispositivo, rede ou privilégio)

O que dá para validar sem segundo dispositivo, sem servidor e sem senha de
administrador — e o que usar quando faltar alguma dessas três coisas. Nada
disto é arquitetura: o laboratório é efêmero e não guarda documento.

**Já existe nesta máquina (verificado):** Node 24 e npm funcionando sem
privilégio (basta `npm i` local para bundlar com `esbuild` e para subir a
sinalização com `ws`); Playwright lançando o Chrome do sistema, com o
precedente `testes/retrato-app.py` já executando o app em Chromium headless;
ngrok instalado (3.39.11, com authtoken já configurado), com o `serve.py` do
projeto rodando em `127.0.0.1` (o túnel conecta nele sem mexer no bind); 8
núcleos e memória para vários Chromium em paralelo.

**Playwright sem navegador próprio (verificado):** `~/.cache/ms-playwright` não
existe nesta máquina — `chromium.launch()` puro falha com `Executable doesn't
exist`. Todo lançamento precisa de
`executable_path="/usr/bin/chromium-browser"` (ou `google-chrome`).

**Dois pares sem segundo dispositivo.** Dois *contexts* isolados do Playwright
são dois pares — cada um com seu IndexedDB e seu `localStorage` — ligados pelo
caminho real de WebRTC; duas abas no *mesmo* context exercitam o caminho do
`BroadcastChannel` (item 14). `context.set_offline(true/false)` cobre o ciclo
desconectar → editar nos dois → reconectar do Marco A, e
`launch_persistent_context` cobre a recarga com IndexedDB preservado.

**Dispositivo ou rede real — ngrok.** O túnel dá TLS válido (resolve o contexto
seguro do item 5 no teste remoto, porque o `crypto.subtle` passa a existir),
deixa o outro dispositivo entrar mesmo em 4G e cria a assimetria de NAT que a
LAN não tem — peer atrás do NAT de casa contra peer em outra rede, que é o que
permite medir a fração de TURN. O inspector em `127.0.0.1:4040` registra toda
requisição HTTP e serve de prova de que nenhum endpoint recebeu documento ou
bytes de figura. Sem conta, o `cloudflared` em quick tunnel faz o mesmo
(binário baixa sem privilégio); `tailscale` não está instalado. **Medido:** o
TLS do quick tunnel é válido (`curl -sI` → HTTP/2 200, `ssl_verify_result=0`,
sem `-k`) e a origem é contexto seguro; o free tier serve um *interstitial*
para User-Agent de navegador, que se contorna com o cabeçalho
`ngrok-skip-browser-warning: true` (não relaxa o TLS). Formato do endereço:
`https://<três-palavras>.ngrok-free.dev`.

**Railway também serve.** O CLI tem `ssh` e `logs`, então dá para subir e
iterar de fora; é bom para sinalização WebSocket, para o app estático com TLS
de verdade e para um peer headless remoto — dois peers automatizados em redes
diferentes, sem humano. Ressalva a verificar antes de contar com ele: a rede
pública é TCP/HTTP com TLS na borda, então **UDP para coturn precisa ser
testado** (um eco UDP responde isso em minutos); o caminho garantido é TURN
sobre TCP/TLS na 443, com overhead maior — que é justamente o número a medir.

**Preparação local (sem deploy):** `testes/cola-remota.html` é uma página
diagnóstica estática, isolada da API de projetos. Ela recebe a URL `wss://`
do sinalizador e a sala pelos campos ou parâmetros `sig`/`sala`, registra
updates e candidatos ICE e permite inserir marcadores. Para o teste de campo,
servir essa página e `vendor/cola/cola.mjs` por HTTPS acessível aos dois PCs;
abrir a mesma URL e sala em redes distintas, inserir marcadores em ambos e
guardar os painéis de conexão/ICE e a igualdade final do texto.
`localCandidateType` e `remoteCandidateType` iguais a `host` indicam caminho
direto; `relay` indicaria TURN. O
teste local com dois contexts validou a página e a sincronização básica, mas
não substitui essa medição entre redes. Nesta máquina o executável `railway`
não está instalado e não há sessão CLI detectável, então nenhum recurso
Railway foi criado nem publicado. Instalação oficial do CLI, se o usuário
quiser habilitar essa etapa: `npm i -g @railway/cli`; depois autenticar com
`railway login` e linkar um projeto de teste antes de qualquer `railway up`.
Por decisão do usuário, a etapa entre redes/dispositivos fica adiada; por ora
executamos apenas dois contexts locais. `SERVIR_DIAGNOSTICO=1` no sinalizador
local serve só `/`, a página diagnóstica e o bundle `cola.mjs`; o teste
`python3 testes/cola-remota-navegador.py` confirma sincronização WebRTC entre
dois contexts e recebe 404 para a API de projetos e caminhos arbitrários.

**Regra de segurança: não tunelar o `serve.py` inteiro.** Ele expõe API sem
autenticação — listar, ler, gravar e apagar projetos, enviar e remover imagens,
exportar. Para o teste, subir um servidor mínimo (estático + sinalização) em
porta separada, com túnel de vida curta. Isso ainda força a decisão certa do
modo colaborativo: bootar sem a API de projetos.

**O que o laboratório não resolve:** julgamento de experiência (sensação ao
digitar, layout paginado), voz (precisa de microfone e de ouvido humano),
comportamento das operadoras reais e navegadores fora da matriz (WebKit/iOS,
sem aparelho). Instalações com privilégio (`dnf install coturn`, dependências
do WebKit) dependem do dono da máquina.

## Resultados já medidos (2026-10-01)

Cinco provas pequenas e independentes rodaram antes de escrever qualquer
código. O que elas estabeleceram, o que derrubaram deste documento e o que
travou. Elas vivem em `/tmp/cola-provas/`, que é **efêmero**: o que virar teste
permanente tem de ser commitado em `testes/` (o laboratório não guarda
documento, mas a memória entre sessões é o repositório).

**Versões do veredito:** yjs 13.6.33 · y-webrtc 10.3.0 · simple-peer 9.11.1 ·
y-indexeddb 9.0.12 · ws 8.22.0 · esbuild 0.28.2 · Chromium 154.0.8037.57
(Fedora 44), em 2026-10-01. **O veredito envelhece — reconferir antes de
retomar.**

### O portão de risco passou: seguir com o `y-webrtc`

| Configuração | par WebRTC nos dois | convergência |
|---|---|---|
| headless, sem flag, STUN default | sim | sim |
| `iceServers: []` | sim | sim |
| mDNS desabilitado | sim | sim |
| headful (`DISPLAY=:0`) | sim | sim |
| dois **processos** de browser | sim | sim |

Nenhuma das hipóteses de falha se confirmou. mDNS **não** foi a causa
(candidatos `.local` estão presentes e conecta assim mesmo); headless **não**
foi; STUN é desnecessário em loopback. **esbuild não precisou de flag nenhuma**
— as ocorrências de `global` no bundle são `typeof`-guardadas, então o risco de
"remendar builtin do Node" não existe. E o `bin/server.js` **já vem dentro do
pacote** `y-webrtc` (porta default 4444, configurável por `$PORT`): não é
preciso escrever servidor de sinalização.

Ressalva: isto é **dois pares na mesma máquina**. Duas máquinas físicas na LAN
não foi testado — é o único cenário em que mDNS ainda poderia morder.

### Capacidades do harness confirmadas

Dois `new_context()` isolados são dois pares de verdade (IndexedDB e
`localStorage` separados, cada um sobrevive à recarga);
`launch_persistent_context` preserva o IndexedDB ao **fechar e reabrir o
navegador**; duas abas do mesmo context compartilham IndexedDB e conversam por
`BroadcastChannel` (o caminho do item 14 é exercitável — a *decisão* é que é de
produto); 4 contexts simultâneos rodam sem interferência (2,38 s, +1,9 GB de
RSS). `set_offline` bloqueia o `fetch` e o JS da página continua rodando.

### Quatro afirmações deste documento estavam erradas

1. **`synced` é vacuamente verdadeiro — e a contagem de pares pelo `awareness`
   é traiçoeira.** `checkIsSynced`
   (`y-webrtc/src/y-webrtc.js:39-54`) inicializa `let synced = true` e itera as
   conexões; com zero pares o laço não roda e ele emite `synced: true`. E o
   `get connected()` é só `room !== null && shouldConnect`. Pior: o estado
   inicial do `awareness` tem clock `0`, e `applyAwarenessUpdate` exige
   `currClock < clock` — `0 < 0` é falso, então **o par rejeita esse estado em
   silêncio**, e a contagem só se corrige quando o clock é renovado (~15 s).
   Medido: sem tocar no awareness, `size - 1 > 0` levou de **14,84 a 15,15 s**,
   embora a conexão WebRTC existisse em ~40 ms. **A cura é barata e já estava
   prevista no desenho:** chamando `awareness.setLocalStateField(...)` nos
   **dois** lados — que é o que o item 9 quer fazer de qualquer forma, para
   publicar nome/cor — a contagem fica certa em **~10 ms** (medido, dois
   `awareness = 2`). Com o campo posto em **um** lado só, o outro vê 2 e o lado
   que publicou continua vendo 1, porque o estado clock-0 do parceiro segue
   sendo rejeitado. **Conclusão para o implementador:** o indicador de pares
   exige `setLocalStateField` dos dois lados; para o harness, o sinal mais
   direto é `provider.room.webrtcConns.size > 0`.
2. **O sintoma do `password` em `http://` não é silencioso.** Em vez de
   `connected: true` com zero pares e nenhum erro, `new WebrtcProvider(...)`
   **lança sincronamente** `TypeError: Cannot read properties of undefined
   (reading 'importKey')`: `deriveKey` (`lib0/crypto/aes-gcm.js:112`) é uma
   arrow **não-`async`** que toca `crypto.subtle.importKey` no corpo, e o
   construtor a chama (`y-webrtc.js:625`), sem `try/catch`. Só fica silencioso
   se o app engolir o throw — e aí a UI lê "sem provider" para sempre,
   indistinguível de "ainda não chegou par". **O silêncio seria do app, não do
   `y-webrtc`.** Ainda: **`http://127.0.0.1` É contexto seguro** (loopback é
   *potentially trustworthy*), então a senha funciona para quem desenvolve e
   falha apenas no IP da LAN: "funciona na minha máquina" é estrutural, não
   mistério. E sem `password` a origem insegura conecta normalmente — o que
   quebra é **exclusivamente** o caminho da senha.
3. **`testes/check-imports.py` não rejeita import nu.** Especificador que não
   começa com `./`, `../` ou `/` leva `continue`: é **ignorado, não
   reprovado**. E o script varre só `.js` (`rglob('*.js')`), deixando todos os
   `.mjs` fora da checagem — o passo 1 do `check.sh` usa `find web -name
   '*.js'` e tem o mesmo ponto cego. Efeito prático: um bundle novo em
   `vendor/` **passa sem editar nada** (não existe lista fechada), mas nada
   impede alguém de introduzir um import nu que só quebra no navegador.
4. **O laço `ROUTES` do `check.sh` não confere `Content-Type`.** Ele compara
   código 200 e sha256 (linhas 128-138) — sha256 igual não diz nada sobre MIME.
   **Demonstrado, não só lido:** com um servidor que serve `.mjs` como
   `text/plain`, uma réplica exata do laço imprime
   `ok    /prova.mjs → 200, sha256 bate` — passa verde. Enquanto isso o Chrome
   recusa o módulo (`Failed to load module script: Expected a JavaScript-or-Wasm
   module script but the server responded with a MIME type of "text/plain"`).
   **Conferir MIME é item novo, não herdado.**

### O que o laboratório não consegue fazer

- **`set_offline` não derruba o data channel WebRTC.** Com o `fetch` bloqueado
  nos dois lados e `navigator.onLine = false`, o datachannel continua
  entregando (convergência em 3-8 ms **durante** a queda), `webrtcConns` nunca
  muda de 1 e o `iceConnectionState` fica `connected` o tempo todo. O WebSocket
  de sinalização também sobrevive: ficou `readyState = 1` por **45 s** de
  offline, sem um único evento `close`. O caso "Offline" do bloco 1 passaria
  **vacuamente**: falso-positivo demonstrado. O ciclo offline tem de ser
  exercido por gancho explícito (`provider.disconnect()` / `connect()`), com o
  qual a queda é real e medida.
- **`navigator.storage.persist()` devolve `false` em todas as configurações
  testadas** (context efêmero e persistente, Chromium e Chrome do sistema).
  Não é verificável no harness: o item 17 vira best-effort medido em perfil
  humano, não portão.
- **Perda de escrita não confirmada é dependente de carga**: um bulk de 500
  `put` sem `await` perdeu 500/500, mas um `put` único pequeno sobreviveu. Já o
  caso que o item 17 temia — fechar a aba logo depois de digitar — **não perde**:
  0/5 com `page.close()` a 5-10 ms da última tecla e 0/3 com `SIGKILL` nos
  renderers, porque a transação já emitida é concluída pelo processo do
  navegador. O teste não pode exigir nenhum dos dois extremos.
- **Julgamento humano continua fora**: sensação ao digitar, layout paginado,
  voz real, operadoras e navegadores fora da matriz.

### O vazio ambíguo — o achado mais grave (medido)

O caso "Cópia local ausente" do bloco 1 existia para não abrir folha em branco
para quem entra na sala. A prova mostrou que **as bibliotecas não dão esse sinal
sozinhas** — e que o risco é real.

Cenário A: sala que nunca teve conteúdo, aberta sozinha. Cenário B: sala **com**
conteúdo, cujo autor gravou e fechou o navegador, aberta num dispositivo limpo,
com o autor offline. Dez segundos de observação, estado final **idêntico em 15
de 16 campos**:

```
texto="" len=0 | persistSynced=true | providerSynced=null | roomSynced=false
peers=0 webrtcConns=0 awarenessSize=1 | connected=true sigReadyState=[1]
idb_updates=1 idb_bytesUpdates=2 | updateSize=2 | erros=[]
```

O único campo que difere é o **nome do banco** IndexedDB — que é o nome da sala,
já conhecido pelo app e sem relação nenhuma com conteúdo.

**Mecanismo:** `checkIsSynced` (`y-webrtc.js:43`) só roda ao receber `syncStep2`
(`:138`) ou no fechamento de uma conexão WebRTC (`:223`). Com zero pares ele
**nunca roda**, então `room.synced` fica `false` e o evento `synced` **nunca é
emitido** — medido como `null`, não `false`. O sinalizador também não guarda
estado de sala: a única mensagem nos dois casos é o `announce` de volta com
`"clients": 1` (assinantes conectados naquele instante).

**Consequências que o desenho tem de assumir:**

- `persistSynced === true && roomSynced === false` é um estado **"não sei"**
  confiável. Nesse estado o app mostra "aguardando alguém que já tenha o
  projeto" — **nunca** folha em branco editável.
- **Não existe "vazio confirmado" sem par.** `synced` só vira `true` depois de
  um `syncStep2` de algum par, então o app **jamais** pode concluir sozinho que
  o projeto está vazio.
- Esperar o evento `synced` sem timeout **trava para sempre** (`null` eterno) em
  vez de mostrar o estado de espera.
- Via construtiva: `IndexeddbPersistence.set()` no store `custom` sobrevive ao
  reload (gravou-se `projeto_visto` e ele reapareceu) e serve como "este
  dispositivo já viu o projeto". **Isso não resolve o cenário B** — primeira vez
  no dispositivo *e* par offline. Para esse caso só um marcador fora do
  dispositivo (metadado no back-end, ou publicado na sala).
- O sinal que distingue é presença de par, e ele é **tardio**: no cenário em que
  o autor voltou online, o conteúdo apareceu **14,91 s** depois.

Ou seja: o evento `artbook:cola-doc-pronto` do esboço **não basta** para decidir
que é seguro editar — falta o predicado do "não sei".

### Durabilidade e tamanho (medido)

- **Fechar a aba logo depois de digitar não perdeu nada**: 0/5 perdas com
  `page.close()` a 5-10 ms da última tecla, e **0/3** até com `SIGKILL` nos
  renderers. A transação do IndexedDB já emitida é concluída pelo processo do
  navegador — não morre junto com o renderer. **A hipótese do item 17 estava
  errada**, e o teste não deve afirmar que perde.
- **Hidratação idempotente:** 6/6 recargas com texto final idêntico e nenhum
  bloco duplicado; 3/3 com o `y-webrtc` ligado. Fechar e reabrir o navegador
  (mesmo `user_data_dir`) também preserva sem duplicar.
- **Crescimento linear**, ~46 B de disco por caractere; de 500 a 3000 inserções
  a razão entre `usage` e estado codificado ficou entre 43,5× e 46×.
- **Cota ≈ 10,0 GiB**; `persist()` e `persisted()` = `false` (reconfirmado).
- O `trim` do `y-indexeddb` (`PREFERRED_TRIM_SIZE = 500`) colapsa os registros,
  mas o `usage` **sobe** no mesmo instante (347 KB para um estado de 9,7 KB),
  porque o LevelDB não devolve espaço na hora — não confundir com vazamento.
- Colateral: cada abertura de página grava 1 registro de 2 B sem nenhuma edição
  (`y-indexeddb` l.87), depois colapsado pelo trim.

### A senha da sala: o que ela protege de verdade (medido)

A premissa anterior deste documento — "a senha cifra o payload de sincronização
que passa pelo servidor" — está **errada em dois pontos**, e a correção muda o
que se pode prometer.

**O payload de sincronização nunca passa pelo servidor de sinalização.** Por lá
só trafegam `announce`, `signal` (SDP) e ICE. O texto do documento não aparece
no servidor **nem com senha nem sem**.

**A senha não cifra a carga entre pares.** Interceptando `channel.send()` do
datachannel **antes do DTLS**, o texto vai em claro nas duas configurações
(medido com e sem senha, e também pelo túnel `https://`). A confidencialidade
P2P é do **DTLS**, não da senha. A fonte confere: `broadcastRoomMessage()` chama
`broadcastWebrtcConn(room, m)` sem `cryptoutils.encrypt`; só
`broadcastBcMessage` (BroadcastChannel) e `publishSignalingMessage`
(sinalização) usam `room.key`.

**O que a senha realmente compra**, comparando o que o servidor vê na mesma
sala:

- Sem senha, ele lê o `announce` com o UUID do peer e o `signal` com o **SDP
  inteiro** — IPs locais, `ice-pwd` e fingerprint, em claro.
- Com senha, `data` é um envelope AES-GCM
  (`074145532d47434d0c…` = prefixo, IV, ciphertext): UUID e SDP ficam
  escondidos dele.

Ou seja: a senha protege **metadados** (e o BroadcastChannel), não o conteúdo
do documento — que aliás já estava protegido do servidor de qualquer forma.
Continua valendo a pena: esconder IPs internos e credenciais ICE de um servidor
de terceiros é privacidade real. Mas o relatório não pode afirmar mais do que
isso.

**Senha errada:** os dois lados não negociam (`peers = 0`), **sem corrupção** —
o AES-GCM falha na autenticação antes de qualquer merge. A falha é silenciosa:
um `unhandledrejection: OperationError` no lado que tenta decifrar, nada no
outro, e a UI segue mostrando conexão. Serve como porteiro, não como aviso.

### Métricas medidas (loopback, dois contexts, `y-indexeddb` desligado)

Números de piso, não de campo — sem STUN/TURN, sem rede real, mesma máquina.
Servem para comparar depois e para não decidir no escuro.

| grandeza | medida |
|---|---|
| Latência tecla→aplicado no par | p50 **1 ms**, p95 **2 ms**, máx 2 ms, 0/120 perdas |
| Piso de resolução | `Date.now()` quantiza em 1 ms — p50/p95 estão **no piso** |
| Update de 1 caractere | **18 B** |
| Update de 10 caracteres | **29 B** |
| Update de bloco JSON (144 B de texto) | **164 B** |
| Sessão de 120 teclas | 2 161 B de updates; **5 042 B no fio = 42 B/tecla** |
| Estado completo | ~**1,00 B por caractere** + ~19 B fixos (linear) |
| State vector | 7-8 B, praticamente constante |
| Entrada de um par novo (join) | p50 **142 ms** (135-143 ms) |

Três leituras que mudam decisão:

- **O tráfego é o dobro do update.** O peer que **não editou nada** envia
  exatamente os mesmos bytes de volta: `_docUpdateHandler` do `y-webrtc` não
  filtra origem e re-broadcasta updates que acabou de receber (o eco volta e é
  descartado como duplicata). Cabecalho do y-webrtc: 3 B por mensagem. Numa
  malha isso tende a ~(N−1)² — **não medido**, só projetado.
- **Teclar é caro por caractere.** 18 B por tecla contra ~1 B por caractere no
  estado completo: editar avulso custa ~18× o mesmo conteúdo em lote. Isso é
  argumento a favor do delta local já ser pequeno e contra reescrita de texto
  inteiro (item 10).
- **A pegadinha do `Y.Text.insert`:** o terceiro argumento é **`attributes`**,
  não a origem. Marcar origem exige `doc.transact(fn, origemLocal)`. Um binder
  que passe a origem no `insert` (como um harness desta rodada fez, e teve de
  refazer todas as medições) contamina o documento com formatação e faz o
  update local parecer remoto.

**Duas abas do mesmo context (item 14, medido):** sincronizam **sem travar**,
por `BroadcastChannel` — `webrtcConns = 0` dos dois lados e `bcConns = 1` em
cada. Reconhecimento em ~95 ms, texto convergido em ~4 ms. Com um terceiro
context observando, ele vê **3 clientIDs distintos**: as duas abas contam como
**dois** no awareness e como **um** `bcPeer`, e cada aba mantém 1 conexão WebRTC
(com o terceiro) — ou seja, abas ligadas por `BroadcastChannel` não ocupam vaga
de malha.

### Bloqueadores que as provas revelaram

- **O bundle é obrigatório, não opcional.** Só o `yjs` publica ESM de navegador
  (`dist/yjs.mjs`, ~300 KB). `y-webrtc` e `y-indexeddb` publicam apenas `.cjs`
  mais `src/` com imports nus (`lib0/*`, `y-protocols/*`,
  `simple-peer/simplepeer.min.js`); `lib0/dist` e `y-protocols/dist` são 100%
  `.cjs` e o `simple-peer` só traz CJS + UMD. Import nu no Chrome falha com
  `Failed to resolve module specifier "yjs"`. Bundle medido com esbuild:
  **466,3 KiB (477 490 bytes), 96,1 KiB gzip**.
- **`servidor/serve.py` faz bind fixo em `127.0.0.1`**
  (`ThreadingHTTPServer(('127.0.0.1', port), NoCacheHandler)`): o teste de dois
  PCs na LAN do bloco 4 é impossível sem tornar o host configurável. É edição
  no repositório — decisão, não teste.
- **O MIME de `.mjs` está certo, mas por herança.** O `serve.py` só registra
  `.otf`/`.ttf`; o `text/javascript` vem do `mimetypes` da stdlib do Python
  (3.14) e de `/etc/mime.types`. Depende da versão do Python e do sistema, não
  de código do projeto — por isso o `check.sh` precisa conferir o cabeçalho em
  vez de confiar nele.

### A paginação não depende do modo (confirmado, e de propósito)

A palavra `revista` aparece em `src/paginar.js` **só em comentários** — não há
nenhuma decisão de código que olhe o modo. `numerarFolios` calcula **os dois**
textos de fólio para toda página (`folio` e `folioSimples`) e quem escolhe qual
mostrar é o CSS, via o atributo `data-revista` no `<html>` (ligado por
`src/bancada.mjs`). O comentário no arquivo diz o motivo: trocar de modo não
deve exigir repaginar. Consequência útil para o bloco 2: **o hash da paginação é
independente do modo**, então a comparação de convergência entre os dois pares
não precisa fixar o modo de exibição antes de comparar.

### A API esboçada existe? (conferido nos pacotes instalados)

Checagem de superfície contra yjs 13.6.33, y-webrtc 10.3.0 e y-indexeddb
9.0.12 — tudo o que o esboço acima usa existe, **com uma exceção**:

- Existem: `Y.Doc`/`Map`/`Array`/`Text`, `Y.transact`, `Y.applyUpdate`,
  `Y.encodeStateAsUpdate`, `Y.encodeStateVector`, `Y.UndoManager` (e a opção
  `trackedOrigins` é real, não inventada), as opções do provider `signaling`,
  `password`, `awareness`, `peerOpts`, `maxConns`, `filterBcConns`, e em
  `IndexeddbPersistence` o `whenSynced`, `clearData()` e `destroy()`.
- **Não existe `Y.Text.diff`** — o item 10 citava essa API como opção. O que há
  é `toDelta()`/`applyDelta()` (deltas, não diff) e `Y.diffUpdate()` (compara
  updates, não strings).
- **`maxConns` default é `20 + random(0..15)`**, sorteado por cliente. É ponto
  de partida para o teto de malha da seção de escalabilidade, e explica por que
  duas sessões idênticas podem terminar com números de conexão diferentes.
- O docstring do `get connected()` diz, na fonte, que ele "não significa estar
  conectado a nenhum par físico" e "não muda a menos que você chame
  `disconnect()`" — corrobora por que a contagem do `awareness` não serve como
  prova e por que o indicador tem de ser `webrtcConns.size`.
- O default de `signaling` é `wss://y-webrtc-eu.fly.dev`, servidor público de
  terceiros: precisa ser sempre explícito (ver item 3).

### Um nome que estava errado no papel

O código **não tem nenhuma noção de origem de edição**: `src/state.js` não usa
tag de origem nenhuma, e a string `origemLocal` **não existe** no projeto. O
`origem` que aparece em `src/blocks/inline.js`, `src/blocks/registry.js` e
`src/paginar.js` é o contexto de *renderização* (`{ id, campo }` — de onde o nó
veio na folha), conceito diferente. Escolher um discriminador novo para o
binder é livre: não há nada com que colidir. (O nome `origemLocal` pode ser
mantido, mas convém não confundir os dois conceitos no código.)

## Checklist de implementação do protótipo

**Como usar.** Cada bloco é um portão: não comece o seguinte sem os itens de
*pré-requisito* e *aceite* do anterior marcados. Cada caso descreve a ação, o
resultado esperado e onde fica a evidência — item sem evidência anotada não
conta como feito. `- [ ]` pendente, `- [x]` feito; quando um caso falhar, abra
um item novo em "Pontos abertos" em vez de reescrever o caso.

### 0. Portão de risco — o transporte ainda existe?

Objetivo: decidir se o `y-webrtc` serve **antes** de investir em vendorização.
Roda local, sem segundo dispositivo, sem privilégio e fora do repositório.

- [x] Bundlar `yjs` + `y-webrtc` + `simple-peer` + `ws` num diretório de
      rascunho (ex.: `/tmp/cola-spike`) e servir uma página mínima.
      **Feito em 2026-10-01.** Bundle esbuild de 466,3 KiB (96,1 KiB gzip),
      **zero flags** — nenhum remendo de builtin do Node foi necessário.
- [x] Subir o servidor de sinalização local e confirmar no log que os dois
      clientes entram na mesma sala.
      **Feito.** O `bin/server.js` já vem no pacote `y-webrtc`
      (`y-webrtc-signaling`, porta default 4444 via `$PORT`) — não foi preciso
      escrever servidor.
- [x] Abrir dois *contexts* isolados do Playwright e confirmar par nos
      dois — `connected: true` não serve de prova (o provider fica "conectado"
      mesmo sem par nenhum), **`synced` também não** (`checkIsSynced` emite
      `synced: true` com zero conexões) e **a contagem do `awareness` engana**:
      o estado inicial tem clock `0` e é rejeitado em silêncio pelo par, então
      ela só se corrige aos ~15 s — **a não ser que os dois lados chamem
      `awareness.setLocalStateField(...)`**, que é o que o item 9 pretende fazer
      e derruba a espera para ~10 ms. Para o harness, o indicador direto é
      **`provider.room.webrtcConns.size > 0`**.
      **Feito, 1/1 par WebRTC nos dois lados**, em seis configurações (headless
      e headful, mDNS ligado e desligado, `iceServers: []` e STUN default, e
      dois *processos* de browser separados). Nenhuma flag foi necessária.
- [x] Confirmar convergência de um `Y.Text` com digitação simultânea.
      Evidência: `testes/cola-navegador.py`. **Feito** — as duas strings finais
      idênticas (`AAABBB`), sem caractere duplicado nem perdido. **Pendência de
      harness:** o script ainda não foi commitado em `testes/`; hoje a prova
      vive em `/tmp/cola-provas/s1-portao/`.
- [x] Registrar a versão do Chrome e a data do veredito — ele envelhece.
      **Feito:** Chromium 154.0.8037.57 (Fedora 44), 2026-10-01, com yjs
      13.6.33 · y-webrtc 10.3.0 · simple-peer 9.11.1 · y-indexeddb 9.0.12 ·
      ws 8.22.0 · esbuild 0.28.2.
- [x] **Decisão registrada:** o `simple-peer` **não falhou**. Seguir com o
      `y-webrtc`, com a dívida anotada (dependência abandonada em ~2021) e sem
      gastar tempo com shims de bundler ou flags de mDNS/headless. O portão do
      bloco 1 está **liberado**. Ressalva declarada: a prova foi de dois pares
      **na mesma máquina** — duas máquinas físicas na LAN não foi testado, e é
      o único cenário em que mDNS ainda poderia morder.

### 1. Prova isolada de sincronização

Objetivo: provar CRDT e transporte fora do editor, com harness que roda
sozinho.

**Pré-requisitos (portões do bloco)**

- [x] Bundle produzido com comando documentado e artefato commitado (item 2).
      **Feito.** `vendor/cola/cola.mjs`, 477 157 bytes, autocontido (nenhum
      `import` no corpo), gerado por `sh vendor/cola/construir.sh` — versões
      fixadas no script, instalação em `/tmp`, **o único uso de npm no projeto**.
      Verificado reprodutível: regerar dá o mesmo sha256, byte a byte. O mesmo
      artefato serve o navegador e os testes Node, de propósito: duas instâncias
      de yjs no mesmo processo quebram as checagens de construtor do Yjs.
      Decisão registrada: **bundle único commitado**, não importmap.
- [x] `testes/check-imports.py` continua passando com o `vendor/` novo e as
      rotas novas entraram na lista `ROUTES` de `testes/check.sh`. **Feito** — a
      rota `vendor/cola/cola.mjs` está em `ROUTES`. **Mas a guarda que este item
      pedia não foi escrita:** o `check-imports.py` continua ignorando import nu
      e sem varrer `.mjs` (medido). Fica como pendência declarada, não como
      cumprida.
- [x] MIME conferido ponta a ponta: `curl -sI` da rota `.mjs` devolve
      `text/javascript` e o sha256 do disco bate com o do fio. **Feito e
      automatizado:** o laço `ROUTES` agora confere `Content-Type` por extensão
      além do sha256. Verificado nos dois sentidos — passa nas rotas boas e
      **reprova** um `.mjs` servido como `text/plain` (a função real, extraída do
      `check.sh`, aplicada contra um servidor de MIME errado imprime FAIL). O
      MIME hoje está certo, mas por herança do `mimetypes` do Python e do
      `/etc/mime.types` — daí a conferência.
- [x] **Gancho de desconexão explícito** para o caso "Offline". **Feito:** o
      harness usa `provider.disconnect()`/`connect()` e **asserta a queda**
      (`webrtcConns.size === 0` nos dois lados). Provado que não passa vacuamente:
      neutralizando o `disconnect()` numa cópia do harness, o caso 3 reprova com
      a mensagem de vácuo e exit 1.
- [x] Servidor de sinalização isolado subindo com um comando, em porta própria
      reservada. **Feito:** `servidor/cola/sinalizador.mjs`, com
      `node servidor/cola/sinalizador.mjs <porta>`; porta padrão **8766**, não a
      4444 da biblioteca (o `servidor/porta.sh` não reserva, ele mata o ocupante
      da porta — herdar o default é convidar acidente). Sem `node_modules`: o
      `ws` vai vendorizado em `vendor/cola/ws.cjs`. Oito testes em
      `servidor/cola/sinalizador.test.mjs`, descobertos pelo `check.sh`. Duas
      correções em relação ao `bin/server.js` do pacote: escuta só em loopback
      por padrão (o original atende em **todas** as interfaces e ainda imprime
      "running on localhost") e `REGISTRAR=1` imprime o payload cru, que é o
      mecanismo de evidência da prova de senha.
- [x] Contexto seguro resolvido e testado **nos dois sentidos**: `https://`
      (cert local ou túnel) funciona, e `http://` no IP da LAN falha de forma
      visível, não opaca (item 5). **Verificado em 2026-10-01:** pelo túnel
      `https://` do ngrok o provider conecta e converge com senha
      (`isSecureContext=true`, `crypto.subtle` presente, sinalização em `wss:`);
      em `http://` no IP da LAN, `new WebrtcProvider` com senha **lança
      `TypeError`** na hora (falha visível). Ressalvas medidas: a senha é
      inútil em `http://127.0.0.1`? **Não** — loopback já é contexto seguro, e
      ali funciona; o defeito é exclusivo do IP da LAN.
- [x] Endereço de sinalização **sempre explícito**. **Feito em código:**
      `entrarNaSala` **lança** sem `urlSinalizacao`, porque o default do
      `y-webrtc` é `wss://y-webrtc-eu.fly.dev`, servidor público de terceiros.
      Coberto por teste em `src/cola/sala.test.mjs`.
- [x] `iceServers` explícito no `peerOpts`, em vez do STUN herdado do
      `simple-peer`. **Feito:** `src/cola/sala.js` passa
      `peerOpts: { iceServers }`, com lista vazia por padrão — em LAN e loopback
      o candidato host basta (medido: converge com `iceServers: []`).
- [x] `Y.Doc` + `y-webrtc` + `y-indexeddb` montados para um parágrafo de teste
      (`Y.Text` espelhando a marcação), antes de tocar no editor real.
      **Feito:** o esquema em `src/cola/doc.js` (`meta`, `ordem`, `blocos`, com o
      campo de texto como `Y.Text`) e a montagem em `src/cola/sala.js`.
- [x] Página ou modo experimental separado, sem alterar o fluxo padrão de
      projetos, marcado como protótipo. **Feito no escopo isolado:** o harness
      tem página própria e o app não foi tocado. O *modo* dentro do editor é o
      bloco 2.
- [x] Sala com identificador compartilhável e endereço de sinalização
      configurável; mapa local `projetoId → { sala, senha }` gravado (item 4).
      **Feito:** `src/cola/sala.js`, com 16 bytes de `crypto.getRandomValues` no
      sorteio e o mapa em `localStorage` sob `artbook-cola-salas`. Os testes
      cobrem o formato, a entropia (200 sorteios, 200 ids distintos), a ida e
      volta do mapa e o JSON corrompido.

**Casos de teste**

- [x] Node: dois `Y.Doc` com updates aplicados um no outro — conteúdo e ordem
      convergem. **Feito:** `src/cola/doc.test.mjs`, descoberto pelo `check.sh`
      (nove testes).
- [x] Node: duas inserções concorrentes no mesmo ponto do `Y.Text` — resultado
      determinístico e idêntico nos dois documentos. **Feito**, com aplicação
      cruzada e em **ordem invertida** de um dos lados: é o que separa
      convergência de coincidência de ordem de chegada.
- [x] Node: inserção e reordenação concorrente de blocos — mesma ordem final
      nos dois, com IDs estáveis. **Feito.**
- [x] Navegador: dois contexts entram na sala — cada um conta 1 par; fechar um
      context faz o outro ver o par sair. **Feito:** casos 1 e 5 do
      `testes/cola-navegador.py`; após fechar o context, o sobrevivente observa
      `webrtcConns = 0`. A awareness não foi usada como critério porque pode
      demorar ~33 s para remover o estado remoto.
- [x] Navegador: digitação simultânea nos dois — converge sem duplicar
      caractere; anotar a latência de tecla→aplicado no peer remoto.
      **Feito:** caso 2 do `testes/cola-navegador.py` (texto final `AAABBB`).
      Latência medida em isolamento: p50 **1 ms**, p95 **2 ms**, 0/120 perdas —
      no piso de resolução do `Date.now()`, e em loopback, então é piso e não
      valor de campo.
- [x] Senha (**caso reescrito — a versão anterior pedia a prova errada**): o
      servidor de sinalização **nunca** vê payload de sincronização, com ou sem
      senha. A prova correta é comparar o que ele vê nas duas: sem senha, o
      `announce` traz o UUID do peer e o `signal` traz o SDP inteiro (IPs,
      `ice-pwd`, fingerprint) **em claro**; com senha, `data` é um envelope
      AES-GCM. A comparação observada está resumida em "A senha da sala". Também
      foi provado o que a senha **não** faz:
      interceptar `channel.send()` do datachannel antes do DTLS e mostrar o
      texto ainda em claro — a confidencialidade P2P é do DTLS, não da senha.
      (Já medido em isolamento; ver "A senha da sala", nos "Resultados já
      medidos".)
- [x] Senha errada: dois peers com senhas diferentes não negociam (`peers = 0`)
      e não corrompem o conteúdo. **Feito:** caso 6 do
      `testes/cola-navegador.py`; os dois lados mantiveram apenas seu texto
      local. A falha continua sem aviso visível, comportamento medido como
      `unhandledrejection: OperationError` só no lado que tenta decifrar.
- [x] Metadados: o log do servidor mostra ID de sala **aleatório**, nunca o
      `projetoId`; reabrir a página reencontra a mesma sala pelo mapa local.
      Lembrar que **o `y-webrtc` não sorteia nada**: o tópico é literalmente a
      string passada ao construtor, então a aleatoriedade é responsabilidade do
      app (item 4). `src/cola/sala.test.mjs` testa 200 IDs distintos e o caso 11
      registra o tópico aleatório real, separado do identificador do projeto.
- [x] Offline: **com o gancho de `disconnect()`/`connect()`** (não com
      `set_offline`, que não derruba o data channel), editar nos dois enquanto
      um lado está desconectado e reconectar — as duas alterações aparecem nos
      dois lados. **Feito no harness** (caso 3, com a queda assertada) e medido
      em isolamento: o par remoto vê `webrtcConns 1 → 0` em **5-7 ms**, os
      documentos divergem durante a queda e a reconvergência levou **27 ms**
      (queda de 8 s) e **37 ms** (queda de 45 s) fora do harness — e **~50 ms**
      dentro dele. O custo é o handshake ICE, não o tamanho do documento. Com
      `context.set_offline` no lugar, a convergência acontece **durante** a
      "queda", em 3-8 ms, e `webrtcConns` **nunca muda**: é o falso-positivo, e a
      guarda de vácuo do harness reprova esse caminho.
- [x] Recarga: recarregar as duas páginas seis vezes — conteúdo preservado e
      **sem duplicação**. **Feito:** caso 4 do `testes/cola-navegador.py`, seis
      recargas em dois contexts isolados com IndexedDB; texto final
      `AAAABBBB`, uma ocorrência de cada edição. O teste cobre recarga da
      página no mesmo processo do navegador.
- [x] Cópia local ausente: context novo, sem IndexedDB e sem par online —
      permanece em modo somente leitura, sem campo de edição nem conteúdo
      fabricado. **Feito:** caso 10 de `testes/cola-navegador.py` cria a sala
      com conteúdo, fecha o único autor e abre o convite num perfil novo. O
      convidado fica `editavel=false`, sem pares e sem nenhum
      `[data-campo][contenteditable=true]`; o status mostra `AGUARDANDO` e o
      `title` informa que a cópia compartilhada ainda não chegou. Execução
      focada: 1/1 passou; evidência append-only em
      `testes/logs/diagnostico-local.jsonl`.
      **Este é o caso de maior risco de perda de dados do bloco, e a prova já
      mostrou que ele é armadilha:** em isolamento, uma sala nova e uma sala com
      conteúdo cujo autor está offline produzem estado **idêntico em 15 de 16
      campos**. As bibliotecas não distinguem os dois. O predicado seguro é
      `persistSynced === true && roomSynced === false` → "não sei" → tela de
      espera; e note que **não existe "vazio confirmado" sem par**. Pormenores e
      números em "O vazio ambíguo", nos "Resultados já medidos".
- [x] Estados úteis na tela: conexão, pares conectados e cópia local carregada.
      O selo visível `#status-colaboracao` mostra contagem e estado, e seu título
      detalha WebRTC, abas locais, cópia e projeto. Os casos 9 e 10 do
      `testes/cola-navegador.py` verificam respectivamente sala pronta e cópia
      ausente, sem confiar isoladamente em `connected` ou `synced`.
- [x] Duas abas do mesmo perfil (caminho `BroadcastChannel`). **Feito:** caso
      7 do `testes/cola-navegador.py`; `bcConns = 1`, `webrtcConns = 0` e as
      duas edições convergiram para `aba-Aaba-B`.
- [x] Entrada pelo ciclo real da sala: `entrarNaSala()` devolve a sessão e
      permite encerrá-la. **Feito:** caso 8 do `testes/cola-navegador.py`;
      durante o teste foi corrigido o retorno da variável inexistente
      `sala_` para `sessao`.

**Aceite do bloco**

- [x] `testes/check.sh` verde, já com o teste de convergência incluído.
      **Feito:** o harness entrou no fim do `check.sh`. Quando falta Playwright
      ou Chromium ele **avisa e pula** em vez de reprovar — o portão estático é o
      que tem de rodar em qualquer máquina, mesma razão pela qual o
      `retrato-app.py` é manual.
- [x] Dois contexts convergem, reconciliam depois de offline e sobrevivem a
      recarga, tudo pelo harness automatizado (sem passo manual). **Feito:**
      `testes/cola-navegador.py`, 9/9 casos, `exit=0`, sem passo manual;
      executado em 2026-10-03. O caso 9 do editor real está detalhado no Bloco 2.
- [x] O sintoma exato do `http://` na LAN está registrado no relatório.
      **Feito:** `TypeError: Cannot read properties of undefined (reading
      'importKey')` lançado sincronamente por `new WebrtcProvider` — ver "A senha
      da sala" e o item 5, nos "Resultados já medidos".

### 2. Prova dentro do editor real

Objetivo: um bloco Parágrafo real editável pelos dois, sem depredar a folha.

**Progresso em 2026-10-03:** o caso 9 de `testes/cola-navegador.py` cobre dois
editores reais em contexts isolados: edição simultânea, caret, seleção,
composição, undo/redo, persistência, saída e autosave. O stress de 256 edições
passou. O teste XKB headful passou; tentei também o engine IBus m17n instalado,
mas o XTest não produziu eventos de teclado/composição no Chromium neste
ambiente, registrado em `testes/logs/diagnostico-local.jsonl`. Os casos 12 e 13
testam o teto de participantes e a figura pela UI real, inclusive recarga.
Testes focados de Node passaram **44/44**. Os harnesses registram erros e
diagnósticos append-only; `check.sh` não foi executado nesta rodada.

**Pré-requisitos (portões do bloco)**

- [x] Bloco 1 aceito localmente: os casos automatizados 1–11 passaram antes;
      nesta rodada, os casos 9 e 10 passaram de novo com o indicador de estado.
      A validação física entre dispositivos fica no bloco de campo.
- [x] Bloco Parágrafo escolhido, com ID estável. **Feito:** o harness abre o
      bloco `paragrafo-colaborativo` e um segundo parágrafo fatiado entre páginas.
- [x] Tag de origem definida sem colisão: `ORIGEM_LOCAL = 'artbook-cola'` em
      `src/cola/doc.js`; `src/state.js` não usa origem em transações Yjs.
- [x] Decisão do desfazer tomada (item 11): `Y.UndoManager` com
      `trackedOrigins = { ORIGEM_LOCAL }`. **Testado:** Ctrl+Z/redo remove e
      restaura a edição local, preservando o texto que chegou do outro par.
- [x] Gate do modo colaborativo definido na restauração e no `PUT`, com o
      espelho local mantido. **Testado:** snapshot antigo do convidado não vence
      a cópia compartilhada, não há mutação `/api/projetos` durante a sala e,
      ao sair, o snapshot atual reabre após recarga.

**Casos de teste**

- [x] Edição local aplica **só o delta** no `Y.Text`. **Feito:**
      `src/cola/ponte.test.mjs` prova inserção/apagamento do trecho comum em uma
      transação Yjs e no-op sem transação; `estado().atualizacoesTexto` conta as
      operações efetivas enviadas pelo editor.
- [x] Update remoto com o campo ativo: o texto chega e o **caret não pula**.
      **Feito:** caso 9 mede a posição colapsada antes/depois do redesenho
      remoto e confirma que uma seleção de intervalo não colapsada permanece
      ativa com o mesmo texto após a edição remota.
- [x] Bloco fatiado entre páginas: a edição da última fatia chega ao peer uma
      vez, sem duplicar nem perder o marcador `[FIM-DO-PARAGRAFO]`; a instância
      do `Y.Text` conserva sua identidade antes/depois da repaginação (caso 9).
- [x] Conversão/hidratação inicial não gera update espúrio. **Feito:** no caso
      9, os dois editores começam com zero operações locais no binder antes da
      primeira digitação.
- [x] Teclas mortas XKB em Chromium headful: `testes/cola-ime-headful.py` envia
      `dead_acute`+`a` e `dead_tilde`+`a` por XTest ao Xwayland sob `us(intl)`;
      o navegador gera `compositionstart/update/end`, preserva uma edição remota
      durante a composição e ambos os peers convergem para `á`/`ã`. É input
      injetado no servidor gráfico e processado por XKB, não Playwright
      `Keyboard`, teclado físico nem teste de método IBus externo.
- [ ] IME externo: XKB e composição simulada passaram, mas o teste com IBus
      m17n não gerou eventos no DOM do Chromium (sem `keydown`/`composition*`),
      apesar de o engine estar ativo e a página focada. É uma limitação deste
      ambiente gráfico; o diagnóstico está em `testes/logs/diagnostico-local.jsonl`.
- [x] Sem eco: após o update remoto, o contador de operações locais de B fica
      estável após a janela de composição; não há ciclo de update ocioso.
- [x] Desfazer local **depois** de edição remota não apaga o que o par escreveu.
      **Feito:** Ctrl+Z desfaz a composição de B mantendo `[remoto]` e o texto de
      A; Ctrl+Shift+Z a restaura.
- [x] Inserção e reordenação concorrente de dois blocos simples — ordem
      converge, IDs estáveis, nenhum bloco duplicado, inclusive após
      reconexão. **Feito no formato 3 integrado:** `testes/cola-estrutura-browser.py`
      testa dois Chromium locais; move e insere pela UI, depois desconecta ambos,
      faz inserções simultâneas no mesmo índice e movimentos opostos do mesmo
      ID, confirma divergência local e reconvergência ao reconectar. Os IDs
      ficam únicos e o DOM da lista bate com o Y.Doc nos dois peers. Passaram
      14 testes de documento, 2 de publicação estrutural e o browser test.
- [x] Migração de dados locais v1→v2 antes da conexão. **Feito e testado:** o
      caso 11 de `testes/cola-navegador.py` semeia um IndexedDB v1, preserva os
      textos e a ordem (removendo IDs repetidos), migra o meta, encerra e reabre
      a sessão já em v2. O tópico inclui a versão do formato.
- [x] Gate ativo: o snapshot local antigo do convidado não sobrescreve o
      documento compartilhado e não há `POST`/`PUT`/`PATCH`/`DELETE` em
      `/api/projetos` durante a sala (caso 9). O espelho local é atualizado ao
      sair, conforme item 13.
- [x] Saída da sala: ao voltar ao modo local, o projeto reabre com o conteúdo
      atual, não com o snapshot antigo (item 13). **Feito:** caso 9 sai da sala,
      verifica `artbook-doc-v2` e recarrega o app.

**Aceite do bloco**

- [x] Dois contexts editando o mesmo Parágrafo sem perda, duplicação ou eco:
      caso 9 executa 256 inserções alternadas e verifica cada marcador nos dois
      Y.Text, estados locais e DOM, conta operações para detectar eco e reporta
      latência por edição. Não há espera fixa por vários minutos.
- [x] A paginação converge ao mesmo layout nos dois — o caso 9 compara SHA-256
      das páginas e caracteres por página após a condição de convergência.
      **Na primeira rodada**, o stress revelou que editar após uma quebra de
      página convertia a continuação em novo parágrafo. `paginar.js` agora marca
      o espaço de continuação e `editar.js` o preserva ao remontar o campo; o
      stress completo de 256 edições passou depois da correção.

### 3. Prova de figura sob demanda

Objetivo: a figura sai de um PC e chega ao outro sem passar por servidor.

**Integração local em 2026-10-03 (testada em loopback; sem teste de campo):**
`src/cola/figuras.js` anuncia referência pequena no `Y.Map` `figuras`, guarda
os bytes no IndexedDB `artbook-midia` e transfere por um `RTCDataChannel`
dedicado, em partes de 48 KiB. `testes/cola-figuras.html` continua disponível
como laboratório. A UI do editor também já permite anexar figura colaborativa:
compacta em q40, grava a referência no Y.Doc e resolve a cópia local de Blob
sem mudar o documento persistido. A sinalização reutiliza o servidor WebSocket
existente, num tópico separado, e só encaminha SDP/ICE;
os bytes são enviados pelo canal WebRTC. O limite foi reduzido de 40 MiB para
16 MiB após medir o Chromium: com 40 MiB, o heap JavaScript chegou a 88.946.877
bytes e a estimativa conservadora do pico transitório foi 120 MiB; em duas
rodadas com 16 MiB, o heap ficou entre 38.481.889 e 43.458.137 bytes e a
estimativa foi 48 MiB. A estimativa soma buffers
de partes, Blob e buffer temporário de SHA-256; o heap não mede toda memória
nativa e não garante o mesmo resultado em outros navegadores/dispositivos.
**Decisão registrada:** converter para WebP no cliente antes de compartilhar,
guardar e calcular o SHA-256. Após comparar q0–q100 em cinco imagens, o usuário
considerou q40 ideal para essas amostras. O protótipo usa libwebp WASM, método 4;
qualidade e método ficam concentrados em `src/cola/compressao-figura.js` para
facilitar ajustes. A conversão está ativa por padrão na página de prova. O
benchmark e a galeria visual reproduzíveis ficam em
`testes/compactacao-figuras/`.
Não há autenticação/senha neste canal experimental: usar somente em laboratório
local. **Teste local executado:** `python3 testes/cola-figuras-navegador.py`
abriu dois contexts Chromium e transferiu 120.068 bytes em três partes, com
progresso, SHA-256 e prévia; o estado codificado do `Y.Doc` cresceu só 193 bytes.
Após recarga, o receptor reutilizou a cópia IndexedDB sem nova transferência;
apagando essa cópia e desligando o detentor, o harness observou "Aguardando um
par". Também confirmou zero `POST`/`PUT` para `/api/imagens` e, com
`REGISTRAR=1`, não encontrou nome nem bytes do PNG nem do WebP q40 nos logs do
sinalizador.
Com q40 ativo, o ensaio converteu a prancha PNG de 34.273 para 4.746 bytes
WebP antes do hash, metadados e armazenamento; o outro peer recebeu, validou o
hash e exibiu a prévia. O harness aceita `--tamanho-bytes` até 16 MiB, testa rejeição acima do limite e
acumula eventos estruturados em `testes/logs/cola-figuras.jsonl`. Pedido feito
sem par fica enfileirado; a volta do detentor retoma a transferência sem
recarregar. Um ensaio com cinco contexts confirmou uma cópia binária por
destinatário e zero ofertas SDP durante cinco segundos ociosos, depois de
corrigir pedidos duplicados e renegociação periódica. O ZIP parcial está
decidido e testado; não há montagem local do pacote. Teste entre redes fica
adiado por decisão do usuário.

**Pré-requisitos (portões do bloco)**

- [x] Bloco 2 passou localmente: os cenários do harness passaram, inclusive
      conflito IME/seleção simulado. O engine IBus real segue pendente por
      limitação de injeção de teclado neste ambiente; isso não invalida XKB nem
      a composição simulada, mas requer validação quando houver entrada IBus.
- [x] Canal de transferência decidido: implementação própria sobre
      `RTCDataChannel` dedicado.
- [x] Limite de memória do receptor definido para este protótipo: 16 MiB por
      figura e estimativa de até 48 MiB transitórios; medido em Chromium, não
      representa garantia para outros navegadores ou dispositivos.
- [x] Nome do banco local de mídia definido (`artbook-midia`).
- [x] Decisão do pacote de exportação tomada (item 12): aceitar exportação
      parcial e avisar a figura ausente em `X-Artbook-Faltando`.

**Casos de teste**

- [x] `POST /api/imagens` desligado no protótipo colaborativo: inspeção de
      requisições no Chromium não encontrou `POST`/`PUT` para a rota; o harness
      também captura page errors, console e falhas de rede.
- [x] O `Y.Doc` guarda só hash, nome, tipo e tamanho: no harness, anexar
      120.068 bytes cresceu o update codificado do `Y.Doc` em 193 bytes.
- [x] WebP q40 ocorre antes de calcular o hash e publicar metadados: PNG de
      34.273 bytes virou WebP de 4.746 bytes, transferido e validado no peer.
- [x] PC A anexa uma imagem; PC B recebe a referência e pede os bytes ao par.
      **Feito no teste local:** dois contexts Chromium e `RTCDataChannel`
      dedicado (`testes/cola-figuras-navegador.py`).
- [x] Transferência em partes, com progresso visível — caso local de 120.068
      bytes, três partes e logs nos dois peers.
- [x] Pico de memória dentro do orçamento estimado: arquivo de 16 MiB transferido
      em partes; heap reportado pelo Chromium entre 38.481.889 e 43.458.137
      bytes e estimativa conservadora de 48 MiB. Um ensaio a 40 MiB chegou a
      88.946.877 bytes de heap e justificou baixar o limite.
- [x] Destino confere tamanho e sha256 **antes** de exibir uma imagem válida
      (caso de sucesso local, dois browsers).
- [x] Hash/tamanho divergente é rejeitado antes de gravar/exibir: `node
      src/cola/figuras.test.mjs` cobre bytes alterados, arquivo truncado e tamanho
      anunciado incorreto; o recebimento emite erro e retorna antes da prévia.
- [x] Bytes gravados no IndexedDB: recarregar o PC B não retransfere (o log do
      detentor não registra novo pedido).
      **Feito:** após recarga, o teste recebe o estado `Guardada localmente` e
      exibe a prévia sem uma nova transferência.
- [x] Detentor offline: o protótipo deixa placeholder e mostra "Aguardando um
      par"; a exportação parcial avisa a figura ausente pelo cabeçalho que a UI
      já exibe em alerta (comprovado no teste HTTP do ZIP).
- [x] Sem detentor e sem cópia local, o receptor mostra "Aguardando um par";
      coberto após recarga no teste de dois navegadores.
- [x] Quando o detentor volta, o pedido enfileirado retoma e a transferência
      conclui sem recarregar nem clicar de novo.
- [x] Exportação `.zip` de figura P2P ausente no servidor: o pacote omite os
      bytes, preserva o `.tex`, responde `X-Artbook-Faltando` e a decisão de
      exportação parcial está registrada.
- [x] Prova local: a inspeção não viu requisição a `/api/imagens`, e os logs
      `REGISTRAR=1` não contêm nome nem bytes das figuras PNG e WebP q40. A prova
      entre máquinas e redes continua adiada até o teste de campo autorizado.

**Aceite do bloco**

- [x] Integração local no editor: `python3 testes/cola-navegador.py
      --somente-figuras-editor` compactou via UI, transferiu aos pares, renderizou
      Blob local nos dois editores, reabriu do IndexedDB depois de recarga e não
      enviou bytes a `/api/imagens`. O laboratório isolado também continua
      passando em `python3 testes/cola-figuras-navegador.py`. Só o teste físico
      entre dispositivos/redes permanece para o campo.

### 4. Verificação e relatório

Objetivo: transformar o que funcionou em números e limites declarados.

**Testes de campo (precisam de dispositivo ou rede real — ver "Laboratório de teste")**

- [ ] Dois PCs na **mesma rede** em `http://`: registrar o sintoma exato do
      contexto inseguro e o bind do `serve.py` em `0.0.0.0`. **Bloqueado hoje:**
      o `serve.py` faz bind fixo em `127.0.0.1`
      (`ThreadingHTTPServer(('127.0.0.1', port), ...)`) — sem tornar o host
      configurável, este teste não roda. A edição é pré-requisito, e não é
      trivial: expor a API sem autenticação na LAN é o que a regra de segurança
      do laboratório proíbe, então o host configurável deve vir junto com um
      modo que sirva só o estático.
- [ ] Dois PCs em **redes diferentes** (ngrok ou Railway, com um deles no 4G):
      confirmar convergência e anotar se a conexão direta bastou.
- [x] Prova local equivalente com dois BrowserContexts independentes: pedido
      sem cópia, transferência, recarga do receptor, detentor offline/retorno e
      retomada foram verificados em `testes/cola-figuras-navegador.py`. Falta
      repetir com dispositivos físicos, que é o teste de campo acima.
- [ ] Edições simultâneas, reconexão e recarga no cenário real, não só no
      harness.
- [ ] Anotar o MIME de `.mjs` e o bind do servidor em cada cenário.

**Durabilidade**

- [x] `navigator.storage.persist()` chamado e cota lida com `estimate()`;
      no Chromium local, `persist()` solicitou e recebeu `false`, `persisted()`
      continuou `false`, e a cota reportada foi 10 GiB. A medição está no log
      `metricas-memoria` de `testes/logs/diagnostico-local.jsonl`; é best-effort,
      não garantia de produto.
- [x] Fechar a aba logo depois de digitar: medição anterior registrou 0/5 perdas
      com `page.close()` e 0/3 com `SIGKILL` dos renderers; o caso de recarga
      também preserva o texto. Um bulk de 500 `put` sem espera perdeu 500/500,
      por isso não se promete durabilidade para gravações em massa sem await.
- A inclusão de bytes P2P no `.zip` não se aplica à decisão vigente: o pacote é
  parcial e avisa figuras ausentes em `X-Artbook-Faltando`. O teste
  `testes/cola-figuras-exportacao.py` confirmou esse comportamento; não existe
  montagem client-side de pacote nesta prova.

**Métricas a instrumentar e anotar**

- [x] Pares por sala e distribuição no sync de 2/5/10 participantes; as amostras
      registraram 1/4/9 pares por pessoa, totalizando 1/10/45 enlaces. A malha
      ficou completa em cada cenário.
- [x] Bytes/s de updates e tamanho do estado codificado/state vector medidos em
      carga local com 2/5/10 participantes; state vector de 9 B no texto inicial
      de 64 KiB. Ver `testes/cola-usuarios-banda-{2,5,10}-65536.json`.
- [x] Latência local de convergência p50/p95: 2 participantes 1/3 ms, 5
      participantes 2/5 ms, 10 participantes 23/51 ms. São marcadores sintéticos
      e relógios no mesmo host, não latência WAN.
- [x] Tempo de entrada até convergência p50/p95: 2 participantes 380/548 ms,
      5 participantes 514/942 ms, 10 participantes 941/1.550 ms.
- [x] ICE local: 2/20/90 pares ativos, todos com candidatos `host`; RTT p50
      entre 0,5 e 1 ms. TURN e bytes relayados não existem neste teste porque
      `iceServers` está vazio; medição de TURN depende do teste de campo.
- [x] Memória medida no núcleo e no editor real: o probe
      `testes/metricas-memoria-cola.py --edicoes 1000` registrou +17.681 B no
      update Yjs e +32.038 B no IndexedDB. No editor, dois Chromium aplicaram
      1.000 edições colaborativas; p50/p95 de convergência 24,9/40,2 ms,
      update Yjs +22.383 B, IndexedDB +32.870 B, 1.000 structs e heap do
      renderer +34.639.675 B. Esse heap é uma proxy do renderer inteiro, não
      memória isolada do Y.Doc. Log append-only em
      `testes/logs/diagnostico-local.jsonl`; cargas prolongadas acima de 1.000
      edições continuam sem medição.
- [x] Bytes e mensagens/s de sinalização medidos no mesmo ensaio; ver os
      contadores e taxas agregadas nos relatórios `cola-usuarios-banda-*.json`.
- [x] Comparação local: 10 participantes formaram os 45 enlaces da malha e
      chegaram a p95 de 51 ms para aplicar edições sintéticas. O tráfego total
      medido foi 12,375 MB na carga de 64 KiB + burst IA; o usuário considerou
      esse volume aceitável. Mantemos mesh e o teto planejado de 10 no protótipo.
      O sinalizador agora rejeita a 11ª inscrição por tópico; o caso 12 abre 11
      contexts Chromium e confirma que os dez primeiros editam e o 11º fica
      somente leitura, com aviso visível. A unidade do teto é inscrição/sessão
      no tópico, não identidade autenticada de pessoa.

**Prova negativa e relatório**

- [x] Prova local de que nenhum endpoint recebeu documento ou imagem: o caso 9
      do editor não observou mutação de `/api/projetos`, e o teste de figuras
      não observou upload para `/api/imagens`; sinalização só viu SDP/ICE e o
      teste registra que bytes de imagem não aparecem no log local.
- [x] Relatório local: os testes browser/Yjs, estrutura, figuras, armazenamento,
      banda e seus limites estão anotados nesta seção e nos JSONs referenciados.
- [x] Postura de criptografia: o que ficou cifrado em trânsito
      (DTLS/SRTP, senha da sala, WSS), o que não foi resolvido (E2E de
      aplicação, repouso, gestão de chaves) e sob qual modelo de ameaças isso é
      aceitável. Ver "A senha da sala" e "Criptografia em trânsito e em
      repouso"; o protótipo ainda não cifra o documento de ponta a ponta.
- [x] Esforço e lacunas listados: a colaboração está integrada para Parágrafo,
      conteúdo do bloco Código, perfil visual do documento, ordem/quantidade de
      blocos e figuras. Os demais campos ricos ainda precisam de binders próprios.
      Produto ainda requer presença/identidades,
      autenticação, chave de sala, recuperação/backup e teste de campo. Estimativa
      de integração dos campos restantes: 1–2 semanas de implementação e testes
      locais, a validar após inventário dos blocos; segurança e infraestrutura
      ficam fora dessa estimativa.
- [x] Veredito local: manter a malha para até 10 sessões no protótipo; o
      volume observado é aceitável para o usuário. A escolha não cobre WAN/TURN;
      a admissão local aplica o teto no servidor de sinalização.

### 5. Opcional — chamada de voz na sala (só após o Marco B)

- [ ] Criar `src/cola/voz.js` com o botão "entrar na chamada": `getUserMedia`
      de áudio, um `RTCPeerConnection` por par (perfect negotiation),
      sinalização pelo mesmo WebSocket do `y-webrtc`. Sem dependência nova.
- [ ] Mecânica primeiro com dispositivo falso
      (`--use-fake-device-for-media-stream`): entrar, sair e renegociar sem
      erro de console nos dois lados.
- [ ] Tratar entrada e saída de pares durante a chamada (renegociação), com
      mudo (`track.enabled`) e indicador de "quem está falando"
      (`AnalyserNode`).
- [ ] Medir e anotar por par: codec, bitrate de upload, RTT, jitter e perda
      (`getStats`), com 2 pares e com 4–6 pares.
- [ ] Fração de conexões que precisou de TURN e bytes relayados.
- [ ] Teste humano em dois dispositivos com voz real: registrar a avaliação de
      quem falou e de quem ouviu — aqui o julgamento é humano, não métrica.
- [ ] Veredito: a malha de áudio basta ou se justifica SFU (LiveKit), com os
      números acima.

## Marcos de validação

Os marcos são os pontos de decisão do projeto: cada um fecha quando os blocos
de checklist indicados tiverem o *aceite* marcado e a evidência registrada.

**Marco A — Yjs validado** (blocos 0, 1 e 2)

Dois PCs editam simultaneamente o mesmo parágrafo, ficam offline e reconciliam
as alterações ao voltar. A inserção e a ordenação de blocos convergem, e cada
PC recupera sua cópia local após recarregar. A convergência também é coberta
pelo teste automatizado de dois `Y.Doc` no Node.

- [x] Portão 0 passou: `y-webrtc`/`simple-peer` funcionam no Chromium atual; a
      prova headless/headful e sem flags está registrada nos resultados locais.
- [x] Bloco 1 aceito localmente, com os casos 1–13 do harness; sem repetir
      `check.sh` nesta rodada, conforme a preferência por testes focados.
- [x] Bloco 2 aceito localmente: Parágrafo real sem perda, sem eco e sem undo
      destrutivo em dois contexts. O teste de IBus externo não gerou eventos
      neste ambiente; validação com entrada IBus física continua pendente.
- [x] Veredito local: Yjs serve para a edição colaborativa de Parágrafo, do
      código-fonte e do perfil visual, além da ordem/quantidade de blocos no
      formato 3; isso foi provado com dois
      editores, reconexão, edição concorrente e persistência local. A avaliação
      de todos os campos dos 12 tipos de bloco ainda é trabalho de integração.

**Marco B — arquitetura completa validada** (bloco 3 e prova negativa do 4)

Uma figura criada em um PC aparece no outro por transferência sob demanda e
continua disponível após recarregar. O servidor de sinalização não persiste
documento nem imagem.

- [x] Bloco 3 aceito localmente: a UI real do editor envia figura q40 por P2P,
      ambos editores renderizam e a recarga recupera a cópia IndexedDB. O teste
      físico entre dispositivos/redes foi adiado pelo usuário e permanece como
      validação de campo.
- [x] Prova local: nenhum endpoint recebeu o documento ou bytes da figura; ver
      casos 9 do editor e `testes/cola-figuras-navegador.py`.
- [x] Decisão do pacote de exportação aplicada: ZIP parcial, com lacuna de figura
      informada em `X-Artbook-Faltando`; ver `testes/cola-figuras-exportacao.py`.
- [x] Fragmentação/reassemblagem de updates maiores que 60 KiB implementada e
      testada com 256 KiB e 1 MiB, mais edições concorrentes; relatório da falha
      anterior preservado em `testes/cola-usuarios-banda-limite-mensagem.json`.

**Marco C — números na mesa** (bloco 4)

- [x] Métricas locais instrumentadas e anotadas; p50/p95, join, bytes/s, ICE
      host e IndexedDB foram medidos. TURN e tráfego relayado aguardam rede real.
- [x] Limite de 10 inscrições por tópico aplicado no servidor; o caso 12
      confirmou a recusa visível do 11º contexto e a liberação de vaga.
- [x] Decisão local: manter mesh até 10 no protótipo; decidir relay após campo.
- [x] Relatório local de criptografia, limites, resultados e esforço incluído
      nesta seção; permanecem ressalvas de IBus, memória prolongada e campo.

**Marco D — voz (opcional, bloco 5)**

- [ ] Chamada funcionando entre dois dispositivos com voz real.
- [ ] Veredito malha × SFU registrado.

## Fora do escopo desta prova

Migração de todos os tipos de bloco, contas de usuário, permissões, histórico
visual de revisões, cursores coloridos, colaboração com muitos participantes e
garantia de acesso ao projeto quando nenhum PC detentor estiver online.

## Referências técnicas

- [Yjs: atualizações e sincronização](https://docs.yjs.dev/api/document-updates)
- [y-webrtc: conexão entre pares e sinalização](https://github.com/yjs/y-webrtc)
- [y-indexeddb: persistência local](https://docs.yjs.dev/ecosystem/database-provider/y-indexeddb)
- [Yjs: posições relativas para cursores](https://docs.yjs.dev/api/relative-positions)
- [MDN: canais de dados WebRTC](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels)
- [MDN: `Crypto.subtle` exige contexto seguro](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/subtle)
- [Playwright para Python](https://playwright.dev/python/) — harness de navegador
- [ngrok: túnel e inspector](https://ngrok.com/docs) — ver "Laboratório de teste"
- [Railway CLI: `ssh` e `logs`](https://docs.railway.com/cli/ssh)
- [Railway CLI: instalação](https://docs.railway.com/cli)
- [cloudflared: quick tunnel sem conta](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
