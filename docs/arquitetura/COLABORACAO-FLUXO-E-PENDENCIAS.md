# Colaboração — fluxo completo, ferramentas e pendências

Este documento é o retrato do que existe hoje para a colaboração (edição em
conjunto, offline, reconexão, versões e arquivos) e, principalmente, **a lista do
que ainda precisa de resposta**.

Ele complementa — não substitui — o
[`PLANO-CRDT-HISTORICO-VERSOES.md`](PLANO-CRDT-HISTORICO-VERSOES.md) (checkpoints
CP0–CP6) e o [`YJS-PROTOTIPO-CHECKLIST.md`](YJS-PROTOTIPO-CHECKLIST.md) (provas
técnicas medidas).

**Estado:** a colaboração em tempo real (criar/entrar em sala, editar junto,
figuras P2P, cursores, undo e voz) **já está ligada à interface** —
`app/colaboracao.ts` é montado em `app.ts:448`, os botões de sala estão na
barra e os testes de navegador dirigem o app por `window.__artbookCollab`.
Ainda **fora da interface**: versões nomeadas (`historico.mts`) e o arquivo
`.artbook` (`pacote.mts`). As pendências abaixo continuam sendo o que precisa
de resposta.

---

## 1. Mapa dos arquivos

| Arquivo | Papel |
| --- | --- |
| `frontend/vendor/cola/cola.mjs` | bundle único: `yjs` + `y-webrtc` + `y-indexeddb`. **Nunca importe `yjs` de outro caminho** — duas instâncias quebram o Yjs |
| `frontend/src/cola/doc.ts` | o esquema compartilhado: `meta` + `blocos` (`Y.Map`), campos de texto como `Y.Text`. `VERSAO_FORMATO = 4` |
| `frontend/src/cola/sala.ts` | ciclo de vida: `entrarNaSala`, `sortearSala`, `mapaDeSalas`, `estadoDeSala`, `conviteDe`/`lerConvite` |
| `frontend/src/cola/ponte.mts` | binder incremental entre o estado local e o Y.Doc |
| `frontend/src/cola/dados.ts` · `estrutura.ts` | publicar campo / publicar estrutura (ordem do livro) |
| `frontend/src/cola/figuras.ts` · `figuras-editor.mts` · `compressao-figura.ts` | canal P2P das figuras, com WebP; `LIMITE_FIGURA_BYTES = 16 MB` |
| `frontend/src/cola/voz.ts` | chamada de voz WebRTC (tópico próprio no mesmo sinalizador) |
| `frontend/src/cola/modo.ts` | liga/desliga o modo colaborativo |
| `frontend/src/cola/historico.mts` | versões nomeadas: bytes do Y.Doc + NDJSON + checksum; armazém injetável (memória e IndexedDB) |
| `frontend/src/cola/pacote.mts` | o arquivo `.artbook`: manifesto + update em base64; `empacotar`, `unirPacotes`, `abrirPacote`, `lerPacote` |
| `frontend/src/cola/integridade.mts` | checksum FNV-1a (detecta corrupção, não é segurança) |
| `frontend/src/app/colaboracao.ts` | a orquestração na UI (convite, botões, avisos) |
| `backend/realtime/cola/sinalizador.mjs` | o sinalizador: só apresenta os pares, **não guarda o documento** |
| `testes/apresentacao-sincronizacao/index.html` | o mockup do produto (as telas que o aluno veria) |

---

## 2. O fluxo inteiro, ponta a ponta

### 2.1 Criar a sala

O aluno clica em **Colaboração → Criar sala de colaboração**.
`sortearSala()` gera `sala-<32 hex>` a partir de 16 bytes de `crypto.getRandomValues`.

O id **não deriva do `projetoId`** de propósito: se derivasse, o sinalizador
aprenderia o nome do projeto de cada aluno.

### 2.2 Convidar e entrar

O link do convite carrega o endereço inteiro:

```
?cola=<sala>&projeto=<projetoId>&sinalizacao=<wss://…>#senha=<senha>
```

- a **query** tem o que o app precisa para se remontar depois de um F5 (o app
  grava isso com `history.replaceState`);
- a **senha vai no fragmento**, que não é enviado ao servidor nem entra no
  `Referer`.

Quem entra grava o endereço no próprio navegador:
`localStorage['artbook-cola-salas'][projetoId] = { sala, senha }`.

### 2.3 Editar junto

O tópico do sinalizador é `artbook-formato-4:<sala>` — **a versão do formato
entra no tópico**, então clientes de builds diferentes não se misturam.

O documento vive em dois lugares: o `y-indexeddb` local (banco
`artbook-cola-<projetoId>`) e a memória. O que trafega pela rede é **só o delta**
(state vector), não o documento.

### 2.4 Figuras

As imagens **não** vão pelo documento: vão por um canal `RTCDataChannel`
separado (`figuras.ts`), comprimidas em WebP, com limite de 16 MB por figura.

### 2.5 Perder a conexão

Nada bloqueia. `estadoDeSala` decide:

| Situação | Estado | Pode editar? |
| --- | --- | --- |
| cópia local pronta, nenhum par chegou | `nao-sei` | **não** — pode haver conteúdo do outro lado |
| par chegou, mas sem `syncStep2` | `nao-sei` | **não** |
| `syncStep2` recebido | `pronto` | sim |
| desconectado de propósito | `offline` | sim — a cópia local é a que vale |

A regra que evita perda de dados: **"não sei" nunca é "vazio"**.

### 2.6 Reconectar

Os dois trocam o que falta por state vector e convergem. Updates duplicados são
idempotentes (o Yjs é add-only).

### 2.7 Versões e histórico

`historico.mts` guarda versões nomeadas: os **bytes do Y.Doc** (para reconstruir)
+ o render NDJSON (para a prévia legível) + checksum. O armazém é injetável; o
adaptador de navegador usa um banco próprio, `artbook-versoes-<projetoId>`,
**fora** das tabelas internas do `y-indexeddb`.

Restaurar **não** é repor bytes: o Yjs é add-only, então restaurar é uma operação
nova, e o editor cria uma versão de segurança antes (CP0.4/CP3.1).

### 2.8 Exportar e unir

`empacotar()` produz o `.artbook` (JSON + update em base64 + manifesto).
`unirPacotes()` usa `Y.mergeUpdates` — comutativa e idempotente, **o mesmo
mecanismo da sala**. Recusa unir pacotes de projetos ou de formatos diferentes.

### 2.9 Voltar no dia seguinte — as quatro situações

O desenho normal não guarda nada no servidor. Isso funciona enquanto o navegador
ainda tenha o mapa local **e** os dois estejam online ao mesmo tempo. Quando uma
dessas coisas falta, o caminho é outro — e cada um tem teste:

| Situação | Caminho | Teste |
| --- | --- | --- |
| **Aparelho novo** | o `.artbook` leva `sala` + `sinalizacao` no manifesto | `reconexao.test.mjs` 1 |
| **Dados limpos / aba anônima** | o convite remonta o endereço (`lerConvite`) | `reconexao.test.mjs` 2 |
| **Nunca online ao mesmo tempo** | a união de pacotes resolve; o arquivo unido leva o endereço | `reconexao.test.mjs` 3 |
| **Sala com senha** | a senha viaja no convite, no fragmento | `reconexao.test.mjs` 4 |

---

## 3. Ferramentas

### 3.1 Em uso (versões do bundle vendorizado)

| Pacote | Versão | Papel |
| --- | --- | --- |
| `yjs` | 13.6.33 | o CRDT: convergência, offline, merge |
| `y-webrtc` | 10.3.0 | transporte P2P (malha) |
| `y-indexeddb` | 9.0.12 | cópia local durável |
| `simple-peer` | 9.11.1 | dependência do `y-webrtc` |
| `lib0` | 0.2.119 | idem |
| `y-protocols` | 1.0.7 | idem |
| `esbuild` | 0.28.2 | só para gerar o bundle (`vendor/cola/construir.sh`) |

**Aviso de manutenção:** o `simple-peer` está abandonado desde ~2021. Funciona no
Chromium atual (medido), mas é dívida: se quebrar, o conserto é fork ou troca de
transporte.

### 3.2 Rejeitadas (e por quê)

| Alternativa | Por que não |
| --- | --- |
| CRDT próprio | o plano (decisão 1) proíbe. O Yjs já resolve ordenação e convergência |
| **Automerge** | mesma família, mas trocar exigiria refazer transporte e persistência |
| Histórico central (Hocuspocus / y-sweet) | o plano deixa fora do escopo: versões são locais por padrão |
| **Merge de NDJSON** | não é seguro: o NDJSON não tem identidade causal (decisão 5) |
| `Y.snapshot` para versões | exige `gc: false` no documento de origem; o `criarDoc()` usa GC padrão |
| `js-to-ts-converter`, `ts-migrate@0.1.35` | conversores de JS→TS testados e descartados na migração (os experimentos foram removidos em out/2026) |

### 3.3 Infraestrutura

| Peça | Onde | Papel |
| --- | --- | --- |
| `meutemplate` | Railway | o web (builda o Vite no deploy) |
| `meutemplate-sinalizador` | Railway | o WebSocket de sinalização |
| `/api/config` | o web | serve `sinalizadorWsUrl` e `iceServers` em runtime, **sem rebuild** |
| `MEUTEMPLATE_SIGNALING_WS_URL` | env do web | a URL do sinalizador |
| `MEUTEMPLATE_ICE_SERVERS` | env do web | JSON de STUN/TURN |

> **Domínios trocados em 2026-10-06.** Os antigos `chimera-*-production.up.railway.app`
> foram apagados e regerados: o web atende em `meutemplate-production.up.railway.app`
> e o sinalizador em `meutemplate-sinalizador-production.up.railway.app`, com
> `MEUTEMPLATE_SIGNALING_WS_URL` apontando para o novo. Renomear serviço **não**
> recria o domínio gerado (é **um** `*.up.railway.app` por serviço): para trocar,
> ou renomeie com `railway domain update <antigo> --domain <novo>`, ou apague e
> gere outro. Nos dois casos a URL pública muda, e a do sinalizador exige atualizar
> a variável do web e esperar o redeploy.

**Regras que não podem ser quebradas:**

1. **`urlSinalizacao` é obrigatória.** Sem ela, o `y-webrtc` cai no servidor
   público `wss://y-webrtc-eu.fly.dev` de terceiros — levando junto o nome da
   sala e as credenciais ICE. `entrarNaSala` **lança** nesse caso.
2. **`iceServers` explícito.** O default do `simple-peer` aponta para
   `stun.l.google.com` e Twilio; passamos a lista de fora.
3. **Deploy é `railway up -s meutemplate`** (o repo está linkado ao sinalizador,
   não ao web — sem o `-s`, o upload vai para o serviço errado).

---

## 4. Pendências — precisam de resposta

### A. Infraestrutura

- [ ] **A1. TURN.** Hoje só há **STUN** (Google), vindo do `/api/config`. Em NAT
      simétrico — 4G, rede corporativa, algumas operadoras — STUN **não basta** e
      os dois não se conectam. Precisa de um `coturn`? Quem hospeda e paga? Sem
      isso, "não conectou" vira o caso comum fora de LAN, e o aluno não tem como
      resolver.
- [ ] **A2. Escala.** Malha P2P é N². O `y-webrtc` usa por padrão
      `maxConns = 20 + rand(15)` (≈20–34 conexões por par) e **não sobrescrevemos
      isso**. Qual é o alvo: dupla/grupo pequeno (2–5) ou turma inteira? Se for
      turma, o caminho é relay/SFU (ex.: LiveKit) — e aí **volta a existir
      servidor**, o que muda a conversa inteira.
- [ ] **A3. Persistência durável.** O plano deixa fora do escopo. Confirmar que
      "se nunca estiverem online juntos, troquem arquivo" é aceitável para o
      aluno. Ou aceitar um relay com armazenamento (que guardaria o documento, e
      possivelmente metadado).
- [ ] **A4. Sinalizador.** Ele não guarda nada: se cair, quem **já** está
      conectado continua, mas ninguém novo se encontra. Qual é o SLA esperado?
      Vale um aviso na tela quando a sinalização cai?
- [ ] **A5. Backend de documentos.** Confirmar que **não** queremos nenhum. Hoje
      o `.artbook`, as versões e a cópia local são 100% do navegador.

### B. Produto

- [ ] **B1. Senha da sala.** O código aceita senha, mas a interface **não
      oferece**. Sala aberta (o id de 128 bits já é o segredo) ou senha
      obrigatória? Quem define e como o aluno a repassa?
- [ ] **B2. Conflito no mesmo trecho.** Hoje o app só **marca** ("revise este
      trecho"). Quer ação explícita — "manter a minha", "manter a dele", "manter
      as duas"?
- [ ] **B3. Limite de participantes.** O app já mostra "sala cheia · limite N".
      Que número queremos anunciar (e configurar)?
- [ ] **B4. Undo.** O Ctrl+Z usa `Y.UndoManager` com `trackedOrigins:
      [ORIGEM_LOCAL]`, ou seja, **desfaz só o que é seu**. Confirmar que é o
      desejado (o contrário — desfazer o do colega — seria surpreendente).
- [ ] **B5. Expirar / esquecer sala.** `mapaDeSalas.esquecer` existe mas
      **ninguém chama**. "Sair da sala" deveria esquecer o endereço? Salas antigas
      deveriam expirar?
- [ ] **B6. Identidade.** Nome e cor vêm da presença (awareness), não de conta.
      Dois alunos com o mesmo nome — como distinguir? O aluno pode trocar o
      nome/cor?
- [ ] **B7. Voz.** `ChamadaVoz` + `voz.ts` existem e usam o mesmo sinalizador com
      tópico próprio. A voz fica no escopo do produto?

### C. Dados

- [ ] **C1. Imagens no `.artbook`.** **Hoje o arquivo leva só o update do
      Y.Doc.** As imagens vivem em `imagens/` do projeto. Ou seja: um `.artbook`
      sozinho **não reconstrói** um documento com figuras. Incluir as imagens
      (zip) ou não?
- [ ] **C2. Cota do navegador.** Documento + versões + IndexedDB. O que fazer
      quando estourar? Aviso? Descarte automático das versões mais antigas?
      (CP0.3 do plano pede uma decisão de retenção.)
- [ ] **C3. Versionamento do formato.** `VERSAO_FORMATO = 4` e o tópico inclui a
      versão — então uma build nova **não encontra** salas da build antiga. Como
      avisar o aluno disso sem assustar?
- [ ] **C4. Dois formatos para o aluno.** NDJSON (leitura humana) e `.artbook`
      (transporte). O aluno vê os dois, ou o NDJSON fica escondido?
- [ ] **C5. Checksum.** FNV-1a de 32 bits detecta corrupção acidental, não é
      segurança. Suficiente?

### D. Privacidade

- [ ] **D1. O nome do aluno trafega** no awareness, fica no `localStorage` e vai
      no manifesto do `.artbook` (campo `autor`). Precisa de aviso ou
      consentimento?
- [ ] **D2. O id da sala não deriva do projeto** (de propósito). Confirmar que
      isso deve continuar mesmo com o custo de "aparelho novo precisa do link".
- [ ] **D3. Senha no fragmento do convite.** O fragmento não vai ao servidor nem
      no `Referer` — mas fica no histórico do navegador e em qualquer print da
      tela. Ok?

### E. Testes que faltam

- [ ] **E1. Adaptador IndexedDB de `historico.mts`** não tem teste — o Node não
      tem IndexedDB. Precisa de cenário no navegador.
- [ ] **E2. O `.artbook` não está ligado**, então não há E2E de exportar/importar
      de verdade.
- [ ] **E3. Reconexão entre dois navegadores de verdade** depois de fechar e
      reabrir (o `testes/cola-navegador.py` cobre parte disso; conferir o que
      falta).
- [ ] **E4. TURN / NAT** só dá para testar com rede real — depende de A1.
- [ ] **E5. `entrarNaSala` não é testável no Node** (precisa de WebRTC). Os testes
      das 4 soluções provam os **mecanismos**, não o caminho completo pela UI.

### F. Decisões já tomadas (não reabrir sem motivo)

1. **Yjs**, não CRDT próprio nem segunda biblioteca (plano, decisão 1).
2. **NDJSON não é mergeável** — só o `.artbook` carrega identidade causal
   (decisão 5).
3. **Versão = bytes completos**, não `Y.snapshot` (por causa do `gc: false`).
4. **Restaurar é operação nova**, nunca repor bytes (Yjs é add-only).
5. **Senha no fragmento**; **sala + sinalização no manifesto** do `.artbook`.
6. **Sem identidade obrigatória** — sem conta, sem e-mail (decisão 7).
7. **O sinalizador não guarda o documento** (decisão 2).

---

## 5. O que já está provado por teste

| Teste | Cobre |
| --- | --- |
| `frontend/src/cola/doc.test.mjs` (15) | esquema, ordem, convergência, ordem de aplicação, migração de formato |
| `frontend/src/cola/sala.test.mjs` | sorteio da sala, mapa local corrompido, "não sei" ≠ "vazio", guarda da URL |
| `frontend/src/cola/reconexao.test.mjs` (4) | as quatro situações do item 2.9 |
| `testes/cola/sincronizacao-offline.test.mjs` (7) | o merge offline: partes diferentes, mesmo trecho, estrutural, recarga, replay, snapshot velho |
| `testes/cola/historico.test.mjs` (11) | versões: criar, listar, renomear, excluir, prévia, comparação, corrupção |
| `testes/cola/pacote.test.mjs` (9) | `.artbook`: round-trip, união comutativa e idempotente, recusas, arquivo inválido |

**Baseline da suíte de Node:** 412 testes, 405 passam, **7 falhas preexistentes**
(4 em `paginar*` + 3 em `traducao-resumo`) — nenhuma ligada a colaboração.

> Os testes em `testes/` são **locais** (a pasta está no `.gitignore`, exceto
> `testes/apresentacao-sincronizacao/`). Os que precisam durar ficam ao lado dos
> módulos, em `frontend/src/`.

---

## 6. Como rodar

```sh
cd frontend

# mecanismos da colaboração (Node 24, sem navegador)
node --test src/cola/*.test.mjs

# suíte completa + typecheck + lint + build
node --test "src/**/*.test.mjs"
npx tsc --noEmit -p tsconfig.json
npm run lint
npm run build

# funcional, no Chromium (8 cenários)
npm test
```
