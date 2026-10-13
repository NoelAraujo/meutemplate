# Revisão assíncrona por arquivo (aluno ⇄ orientador)

> Estado: **plano** (2026-10-12). Nada daqui está implementado ainda.

## O fluxo que queremos

1. O aluno escreve e clica em **Enviar para revisão**. O navegador gera um
   `.zip` com o documento, as imagens e as revisões, e o aluno manda o arquivo
   pelo canal que preferir (e-mail, WhatsApp, Moodle, Drive).
2. O orientador abre o `.zip` no meutemplate. O trabalho abre **em modo
   Sugerir**, e ele comenta, propõe substituições, adições e remoções.
3. O orientador clica em **Devolver ao aluno**, e o navegador gera outro `.zip`.
4. O aluno **importa a devolução** no projeto dele. As sugestões aparecem
   ancoradas no texto, mesmo que ele tenha continuado escrevendo nesse meio-tempo.
   Ele aceita, recusa e responde. A próxima rodada repete o passo 1.

O conteúdo do trabalho **não passa pelo servidor**: o zip é montado e lido no
navegador. O site só entrega o aplicativo (HTML/JS).

## O que já existe e serve

| Peça | Onde | Por que serve |
|---|---|---|
| Revisões ancoradas na fonte | `src/revisoes/modelo.mts`, `servico.ts` | A revisão guarda `original`, `contextoAntes/Depois` e `textoBase`, e `reancorarRevisao` a reposiciona depois de o texto mudar. Se não conseguir, marca conflito em vez de aplicar errado. É exatamente o que a volta assíncrona precisa. |
| Revisões moram **no documento** | chaves `_revisao_<id>`, `_revisaoResposta_<id>`, `_revisaoAceita_/Recusada_/Resolvida_<id>` em `bloco.dados` | Viajam junto com o NDJSON sem formato novo. Ids são UUID e cada voto ou resposta é uma chave própria, então **unir** dois lados é unir chaves (idempotente). |
| Metadado não vira conteúdo | `revisoes/conteudo.mts` (`ehMetadadoRevisao`) | Paginação, numeração, citações e exportação já ignoram as chaves `_revisao*`. |
| UI do modo Sugerir | `src/ui/modo-sugerir.ts` | Já existem marcar, comentar, aceitar, recusar, responder, "próxima revisão" e o aviso de conflito. |
| NDJSON | `src/projeto.mts` (`serializar`, `paraNDJSON`, `abrir`) | `serializar` copia `dados` inteiro. `migrar` só renomeia chaves legadas específicas, então as revisões sobrevivem (falta um teste que **prove** isso). |
| Imagens citadas | `ui/armazem.mts` (`imagensCitadas`), `ui/persistencia.mts` (`buscarImagemNoServidor`, `imagensLocaisParaExportacao`, `urlImagemProjetoLocal`) | Já se sabe quais `imagens/<hash>.png` o projeto cita e como lê-las do servidor ou da pasta local. |
| Pacote `.artbook` | `src/cola/pacote.mts` | Manifesto, checksum e validação na leitura são um bom molde. **Não** serve para a união aqui (ver a decisão 2). Também não está ligado à interface e não leva imagens (pendência C1 de `COLABORACAO-FLUXO-E-PENDENCIAS.md`). |

## O que falta (achados da investigação)

- **Identidade fora da sala.** `autorDaRevisao` (`src/app.ts:820`) devolve
  `{ id: 'local', nome: 'Você' }` quando não há sala, de modo que aluno e
  orientador seriam a mesma pessoa, "Você". É preciso um id estável por
  instalação e um nome.
- **Zip no navegador.** Hoje o `.zip` (Pacote LaTeX) é montado pelo backend
  (`POST /api/exportar`). O frontend não tem biblioteca de zip.
- **Onde o orientador guarda o trabalho recebido.** O armazém é `servidor` ou
  `pasta` (`ui/armazem.mts:57`). Abrir o zip no armazém do servidor **enviaria o
  trabalho do aluno ao servidor**, que em produção é efêmero e compartilhado (o
  serviço web não tem Volume). É preciso uma sessão que viva só no navegador.
- **Imagens sem servidor.** `app/imagens.ts:116` só resolve imagem local via
  pasta escolhida. As imagens que vêm do zip precisam virar `blob:` URLs.
- **Permissão dividida.** `podeRevisar` hoje é "pode editar". O orientador
  precisa de "pode sugerir, não pode editar direto".
- **União de revisões.** Não existe função que traga as revisões de outro
  arquivo para o documento aberto.

## Decisões

1. **Link sem servidor não existe.** Um link que outra pessoa abre precisa de
   alguém hospedando os bytes. A v1 é **arquivo**: download, mais o
   `navigator.share({ files })` onde houver, que abre o menu nativo do sistema
   (WhatsApp, e-mail…). Opções para depois, a escolher:
   - (a) o aluno compartilha o zip pelo Drive/OneDrive dele (zero código);
   - (b) relay com **criptografia ponta a ponta**: o navegador cifra o zip
     (AES-GCM), sobe só o cifrado e a chave vai no `#fragmento` do link, que
     nunca chega ao servidor. Exige o Volume (T1 da `FILA-DE-TRABALHO.md`),
     expiração e limite de tamanho, e pela fronteira open core é uma
     **capacidade** (`cloud.compartilhar`), não código de conta aqui;
   - (c) a sala P2P que já existe. Só funciona com os dois online, ou seja, não
     é assíncrona.
2. **Unir por chaves de revisão, não por CRDT.** Fora da sala não há `Y.Doc`
   persistente. Dois `Y.Doc` criados a partir do mesmo NDJSON têm histórias
   diferentes, e o `mergeUpdates` **duplicaria** o conteúdo (a decisão 5 do
   `PLANO-CRDT-HISTORICO-VERSOES.md`). Quem manda no texto é o aluno; o
   orientador só acrescenta revisões, respostas e votos. A união copia essas
   chaves, e a âncora textual (`textoBase` + contexto) reposiciona.
3. **O orientador não edita direto** na sessão de revisão: o modo é Sugerir,
   travado. Assim a devolução nunca tem texto divergente para conciliar.
4. **Zip com `fflate`** (MIT, ~8 KB gz, zip e unzip no navegador). A
   alternativa é escrever um zip STORE à mão (CRC32 + cabeçalhos, ~120 linhas).
   O `fflate` também comprime o NDJSON.

## Formato do pacote: `<titulo>-revisao-r<N>.zip`

```
manifesto.json     { formato: "meutemplate/revisao/1", papel: "envio" | "devolucao",
                     projetoId, rodada, remetente: { id, nome }, criadoEm,
                     versaoDocumento, baseRevisao, arquivos: { caminho: checksum } }
projeto.ndjson     o documento completo, com as chaves _revisao*
imagens/<hash>.png só as que o projeto cita
revisoes.html      relatório ESTÁTICO (sem JS): cada sugestão com o trecho,
                   o contexto, o autor e as respostas, legível sem o app
LEIA-ME.html       o que é o arquivo e o link para abrir no meutemplate
```

`revisoes.html` é o "abro o zip e já vejo tudo", mesmo sem o app aberto.

## Checklist

Cada item diz como provar. O critério de pronto é o teste passando, não "parece
funcionar".

### Fase 0: pré-requisitos

- [ ] **0.1 Identidade fora da sala.** `autorDaRevisao` usa um id estável por
      instalação (`crypto.randomUUID()` guardado no `localStorage`) e um nome
      pedido uma vez ("Como você quer assinar as revisões?"). Na sala, continua
      a identidade da presença.
      *Prova:* teste de que duas instalações geram ids distintos e o nome aparece
      na thread do popover.
- [ ] **0.2 Round-trip das revisões no NDJSON.** Um teste com
      `serializar → paraNDJSON → abrir` (incluindo `migrar`) mostra que
      `_revisao_*`, `_revisaoResposta_*` e os votos sobrevivem intactos.
- [ ] **0.3 Separar as permissões.** `podeEditarTexto` e `podeRevisar` passam a
      ser coisas distintas no `app.ts` e no `criarModoSugerir`, e o botão
      "Editar" some quando só é possível sugerir.
      *Prova:* em modo só-sugestão, `beforeinput` direto não altera `dados`.

### Fase 1: o formato (módulo puro, sem DOM)

- [ ] **1.1 `src/revisoes/pacote-revisao.mts`:** `montarPacoteRevisao({ projeto,
      imagens, papel, rodada, remetente })` devolve `Uint8Array`, e
      `lerPacoteRevisao(bytes)` devolve `{ ok, manifesto, projeto, imagens }` ou
      `{ ok: false, erro }`.
- [ ] **1.2 Validação na leitura:** formato e versão conhecidos, checksum por
      arquivo, caminhos só `imagens/[A-Za-z0-9._-]+` (bloqueia zip-slip), teto
      de tamanho descompactado (bloqueia zip-bomb) e NDJSON válido via
      `parsear`/`validar`.
- [ ] **1.3 `revisoes.html` estático** gerado a partir de
      `listarRevisoes(blocos)`, com o HTML escapado.
- [ ] **1.4 Testes Node** (`pacote-revisao.test.mjs`): round-trip, zip
      adulterado recusado, caminho malicioso recusado, sem imagens ok, e um
      projeto de outro formato recusado com mensagem clara.

### Fase 2: o aluno envia

- [ ] **2.1 Menu Revisão → "Enviar para revisão…"** (`menus-da-barra.ts`). Junta
      o NDJSON e as imagens citadas (do servidor ou da pasta), monta o zip e
      baixa. Usa `navigator.share({ files })` quando `navigator.canShare` aceitar.
- [ ] **2.2 Marco da rodada:** grava no `meta` do documento `rodadaRevisao` e
      `enviadoEm`, e cria uma **versão nomeada** ("Enviado para revisão · r2")
      no histórico, para comparar depois.
- [ ] **2.3 Aviso de imagem faltando** (citada mas não encontrada). O zip sai
      mesmo assim, avisando quais faltam, como o Pacote LaTeX já faz.

### Fase 3: o orientador abre

- [ ] **3.1 "Abrir pacote de revisão…"** no menu Arquivo e **soltar o `.zip` na
      bancada**.
- [ ] **3.2 Sessão de revisão só no navegador:** o documento carrega sem
      armazém de servidor e o autossalvar vai para o IndexedDB (chave
      `projetoId + rodada`), para fechar e retomar depois. **Nenhuma** chamada a
      `/api/projetos` ou `/api/imagens`.
      *Prova:* teste Playwright que intercepta a rede e falha se alguma rota
      `/api/projetos*` ou `POST /api/imagens` for chamada.
- [ ] **3.3 Imagens do zip:** registro de resolvedores em `app/imagens.ts`
      (`imagens/<hash>` → `blob:`), revogados ao sair da sessão.
- [ ] **3.4 Faixa da sessão:** "Revisando o trabalho de *Fulano* · rodada 2 ·
      [Devolver ao aluno] [Sair]", com o modo Sugerir travado (0.3).
- [ ] **3.5 Proteção ao abrir:** usa o `podeTrocarDocumento` existente, para que
      abrir um pacote nunca descarte o que estava na tela sem perguntar.

### Fase 4: o orientador devolve

- [ ] **4.1 "Devolver ao aluno"** monta o zip com `papel: "devolucao"`, a mesma
      `rodada`, o remetente = orientador e o mesmo `revisoes.html`.
- [ ] **4.2 Contador antes de gerar:** "Você fez 14 sugestões e 3 comentários.
      Devolver?" Uma devolução vazia é permitida, mas avisada.

### Fase 5: o aluno importa a devolução

- [ ] **5.1 Função pura `unirRevisoes(local: Projeto, recebido: Projeto)`**
      (`src/revisoes/unir.mts`). Copia as chaves `_revisao*` que faltam
      localmente. Se a mesma revisão tem status diferente, o **decidido vence o
      pendente**. Devolve `{ projeto, relatorio: { novas, respostas, votos,
      orfas, conflitos } }`.
- [ ] **5.2 Testes da união:** importar duas vezes dá o mesmo resultado que uma
      (idempotência); bloco apagado pelo aluno conta como órfã e não quebra;
      texto alterado depois do envio é reancorado ou marcado como conflito, nunca
      aplicado no lugar errado; uma devolução de **outro projeto** é recusada.
- [ ] **5.3 Ação "Importar revisões…"** no projeto aberto: confere o
      `projetoId`, faz `st.checkpoint()` e uma versão nomeada antes ("Antes de
      importar r2"), aplica, salva e mostra o relatório ("12 sugestões novas,
      3 respostas, 1 conflito").
- [ ] **5.4 Se o pacote tiver texto diferente da base** (outra versão do app,
      edição manual do NDJSON): o texto é ignorado, só as revisões entram, e um
      aviso lista os blocos.

### Fase 6: rodadas seguintes

- [ ] **6.1** O aluno decide e responde, e envia a rodada N+1 (Fase 2). O
      orientador abre o novo pacote; a sessão da rodada anterior é substituída,
      porque o texto do aluno é a fonte da verdade e o pacote novo já carrega
      tudo.
- [ ] **6.2 Respostas do aluno aparecem para o orientador** na rodada N+1.
      *Prova:* E2E de duas rodadas com dois contextos de navegador e identidades
      distintas.

### Fase 7: link (só depois de escolher entre as opções da decisão 1)

- [ ] **7.1** Escolher entre (a), (b) e (c).
- [ ] **7.2** Se for (b): T1 (Volume) primeiro, a capacidade
      `cloud.compartilhar` em `contracts/capabilities.json`, a cifra no cliente,
      a expiração e o `node scripts/verificar-fronteira.mjs` limpo.

## Armadilhas conhecidas

- **Campos sem sugestão:** o modo Sugerir não cobre tabela, equação, código, URL
  ou rótulo (`suportado()` em `modo-sugerir.ts`). Lá, o orientador só comenta,
  e é bom dizer isso na faixa da sessão.
- **Âncora relativa do Yjs:** `ancorasRelativas` de uma sala não resolve fora
  dela. O `localizar` já cai na âncora textual ("Projeto importado em outra
  sala").
- **Checksum FNV não é assinatura:** ele detecta arquivo corrompido, não
  remetente falso. Para orientação é suficiente; não chame isso de "seguro".
- **Módulos de UI no boot:** use `document.getElementById`, não o `$` de
  `app/dom.ts` (ver AGENTS.md, import circular).
- **Privacidade:** o nome do remetente vai no manifesto (pendência D1). O mesmo
  aviso vale aqui.
