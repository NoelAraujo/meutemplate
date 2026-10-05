# Fila de trabalho — o que fazer, em ordem

> **Para quem chega agora:** leia `AGENTS.md` (armadilhas que já quebraram em
> produção) e `PLANO-OPEN-CORE.md` (a arquitetura e o *porquê* de cada decisão).
> Este documento é só a **ordem de execução**: o quê, onde, como provar, e onde
> tem armadilha.
>
> O plano diz *por que a fronteira é assim*. A fila diz *o que fazer amanhã*.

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

**Por quê:** `railway volume list` devolve `[]`. Não existe volume nenhum, e o
container grava em `/data` (`MEUTEMPLATE_DATA_DIR`, no `Dockerfile`). Resultado:
**todo projeto e toda imagem criados no site somem no próximo deploy** — inclusive
nos que já aconteceram. O `DEPLOY-RAILWAY.md` manda criar o volume desde sempre; e
isso nunca foi feito.

**Onde:** Railway, serviço `meutemplate` (o web). O sinalizador não guarda dados.

**Como:**
```sh
railway link -p meutemplate -e production -s meutemplate   # ⚠️ o link hoje aponta ao sinalizador
railway volume add --mount-path /data
railway volume list
```

**Aceite:** `railway volume list` mostra um volume em `/data`; criar um projeto
no site, fazer um redeploy, e o projeto **continuar lá**.

**Armadilha:** o volume é por serviço. Se rodar sem relinkar, ele vai para o
sinalizador — que não usa `/data` para nada, e o web continua efêmero *parecendo*
resolvido.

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
- T3 e T4 concluídos, e `--publicacao` passando (hoje reprova em 1 item:
  `referencia/artbook.cls` — confirmar autoria/licença).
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
2. **Domínios no Railway.** Continuam `chimera-templates-production.up.railway.app`
   e `chimera-sinalizador-production.up.railway.app` — renomear serviço **não**
   recria o domínio gerado. Trocar exige **gerar** outro e atualizar
   `MEUTEMPLATE_SIGNALING_WS_URL`, e muda a URL pública.
3. **Templates de terceiros no catálogo** (qualquer faculdade publica o seu?) —
   decide se `template.<id>` é capacidade de plano ou pacote instalável.
4. **Se houver template pago: o que vem junto que não é copiável?** CSS não se
   protege. O vendável é serviço de servidor, atualização de norma ou chancela
   institucional.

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

O histórico dos commits conta o **porquê** de cada um — vale ler antes de mexer.
