# Plano — Open core: editor aberto, controle de usuários e cobrança fechados

**Status:** plano de arquitetura; nada implementado.
**Pesquisa:** o levantamento das fontes (Overleaf, GitLab, Sentry, Metabase,
Mattermost, Cal.com, Plausible, n8n, Odoo) está em
[`PESQUISA-OPEN-CORE.md`](PESQUISA-OPEN-CORE.md), com a comparação dos quatro
modelos e o que adotar/evitar.
**Nome:** o produto passa a operar em **meutemplate.com.br**; `meutemplate` e
`meutemplate-enterprise` neste documento são os nomes propostos para os dois repos.
O que pode e o que **não pode** ser renomeado está em
[`RENOMEACAO-MEUTEMPLATE.md`](RENOMEACAO-MEUTEMPLATE.md) — em especial
`\documentclass{artbook}`, o cabeçalho do `projeto.ndjson` e o `id` do perfil,
que são contrato e não marca.
**Objetivo:** publicar o editor (frontend + um pouco do backend) como software
livre, e manter **fechados** o controle de usuários, a cobrança e a execução
pesada de servidor — de modo que o produto hospedado seja o que gera receita,
sem que o editor aberto seja uma versão capenga.

---

## 1. Princípio que decide tudo

> **O que roda na máquina do usuário é aberto e completo.
> O que roda na sua conta de nuvem, com custo marginal, é fechado.**

Não é "aberto com recursos bloqueados": é **aberto e completo** para tudo que
não custa dinheiro por uso, e **fechado** apenas onde existe (a) dado de
terceiro que precisa de cuidado legal — identidade, pagamento — ou (b) custo
real por execução — GPU, compilação LaTeX, banda, armazenamento.

**A régua que confirma isso vem do Sentry, e é melhor que a minha:** o fechado
é *"coisas que é impossível a maioria das pessoas hospedar, mais o que é de
cobrança"* — limite legal (símbolos que a Apple/Sony não deixam redistribuir),
contrato de terceiro (PlayStation), IA de fornecedor fechado e o sistema de
faturamento. O self-hosted deles é, nas palavras deles, *"o plano Business sem
nenhuma limitação de software e sem tier pago"*. Ver
[`PESQUISA-OPEN-CORE.md`](PESQUISA-OPEN-CORE.md) §4 e §7.1.

Isso resolve três coisas de uma vez:

1. **Licença.** Um build aberto que não faz nada sozinho não serve para nada;
   o build aberto precisa passar em toda a suíte de testes **sem** a nuvem.
2. **Marca e comunidade.** Quem quiser rodar o editor na própria faculdade
   pode, de graça, para sempre.
3. **Receita.** O que se cobra é conveniência de servidor (Overleaf cobra
   compilação, histórico, colaboração e limites — não o editor).

Os cinco princípios já registrados em `docs/privado/PLANO-MONETIZACAO.md` (TCC completo sem
pagar, caminho grátis nunca some, sem dark patterns, privacidade por padrão,
sem paywall de funcionalidade) **continuam válidos e passam a ser garantidos
pela física do repositório**: no modo self-host o código de cobrança nem existe.

---

## 2. Decisão central: **dois repositórios** (não uma pasta `ee/`)

Existe um caminho tentador que **não** atende ao pedido: o modelo do GitLab, com
uma pasta `ee/` dentro do repo público sob licença proprietária. Ele é
publicamente **legível** — a licença é que proíbe o uso. Se o requisito é que
o código de usuários e pagamento **não fique disponível**, `ee/` está fora de
questão: o fonte estaria no GitHub.

| Modelo | Código fechado fica oculto? | Custo de manutenção | Serve aqui? |
|---|---|---|---|
| Pasta `ee/` no repo público (GitLab) | ❌ não (é visível, só não é licenciado) | baixo | ❌ |
| **Dois repos, ligados pelo contrato** | ✅ sim | médio | ✅ **decidido** |
| Um repo privado, público como submódulo | ✅ sim | alto (submódulo é hostil) | ❌ |

**Decisão:** dois repositórios independentes, ligados pelo **contrato
versionado** e, durante o protótipo, por um **checkout irmão no disco** — sem
build de imagem, para o ciclo de desenvolvimento não ficar lento (§9.1). A
ligação por artefato publicado fica para quando houver o que publicar (§9.2).

- `meutemplate` — **público**, AGPL-3.0-or-later. O editor e o servidor
  local.
- `meutemplate-enterprise` — **privado**, proprietário. Contas, cobrança, cotas,
  armazenamento em nuvem, execução pesada e console de administração.

O repo privado **consome** o público, nunca por submódulo e nunca por cópia de
arquivos: ou por caminho local (§9.1, protótipo), ou por versão fixada (§9.2,
publicação).

---

## 3. A fronteira: o que é aberto e o que é fechado

### 3.1 Aberto (repo público)

| Peça | Hoje | Por que é aberto |
|---|---|---|
| Motor de paginação, blocos, inline, perfis | `frontend/src/paginar*.ts`, `blocks/`, `perfis/` | roda no navegador, custo zero |
| **Os templates** (Artbook, TG ITA, TCC UNIP) e o catálogo | `frontend/src/perfis/documento.mts`, `pretextuais-*.mts`, `css/*.css` | §5.7: são o produto, e o catálogo é ponto de extensão |
| Edição na folha, formatação, inspetor, paleta, listas | `frontend/src/{editar,formatar}.ts`, `src/ui/`, `frontend/svelte/` | idem |
| Exportação `.tex`, `.bib`, `.zip` | `frontend/src/exportar.ts`, `bibliografia.ts` | idem |
| Figuras: MathLive, nuwell-plot, campo vetorial | `frontend/src/math/`, `vendor/` | idem |
| Colaboração CRDT + sinalizador WebSocket | `backend/realtime/cola/sinalizador.mjs` | é P2P, custo zero |
| Servidor local: projetos em disco, imagens, `/api/config`, `/api/exportar` | `backend/serve.py`, `backend/projeto_ndjson.py` | é a entrega principal gratuita |
| Aplicativo web (shell Vite + Svelte) | `frontend/` | idem |
| **Contrato** entre aberto e fechado | a criar (`contracts/`) | precisa ser auditável por quem self-hospeda |
| **Ponto de extensão vazio** (`enterprise-stub`) | a criar | permite o slot sem código fechado |

### 3.2 Fechado (repo privado)

| Peça | Por que é fechado |
|---|---|
| Contas, sessões, senha, recuperação, 2FA | dado pessoal + o ativo comercial |
| Organizações, membros, convites, papéis (orientador/laboratório) | é o produto B2B |
| Planos, preços, checkout, webhooks Stripe/Pix, faturas, reembolso | dinheiro |
| Emissão de *entitlements* (chaves de assinatura) | é o cadeado |
| Cotas, medição de uso, rate limit, antifraude | é o que protege o custo |
| Console de administração, auditoria, suspensão | operação |
| Nuvem: armazenamento, snapshots, histórico versionado, retenção/LGPD | custo + dado de terceiro |
| Execução pesada: compilação LaTeX, IA (slides, resumo, transcrição), LTTB, ficha catalográfica, originalidade, RDKit | custo por execução |
| TURN/SFU de voz | custo por banda |

### 3.3 A linha, em uma frase

- `serve.py` **local** (uma pessoa, arquivos no disco) → **aberto**.
- Qualquer coisa que precise saber **quem é você** ou **quanto você já usou**
  → **fechado**.

---

## 4. Estrutura de pastas

### 4.1 Repo público `meutemplate/`

A árvore de hoje (`frontend/`, `backend/`, `testes/`) é reorganizada em
*workspaces* para que a fronteira seja uma **dependência declarada**, não um
costume.

```
meutemplate/                     # PÚBLICO — AGPL-3.0-or-later
├── LICENSE                            # ⚠️ não existe hoje — passo zero
├── NOTICE
├── TRADEMARK.md                       # a marca não vai junto com o código
├── CONTRIBUTING.md
├── CLA.md                             # ver §7
├── README.md
├── package.json                       # npm workspaces (raiz, hoje não existe)
├── contracts/                         # ⭐ a fronteira, versionada
│   ├── README.md
│   ├── capabilities.json              # NOMES de capacidade (nunca preços)
│   ├── control-plane.v1.yaml          # OpenAPI do plano de controle
│   ├── entitlements.v1.schema.json    # formato do token de capacidade
│   └── testes/                        # testes de contrato (rodam nos dois repos)
├── packages/
│   ├── motor/                         # NÚCLEO PURO: blocos, inline, paginação,
│   │                                  # projeto.ndjson. Sem DOM, sem rede.
│   ├── templates/                     # ⭐ os templates, um pacote cada (§5.7)
│   │   ├── artbook/                   #   perfil + css/artbook.css
│   │   ├── tg-ita/                    #   perfil + orientacao-ita, pretextuais-ita*
│   │   ├── tcc-unip/                  #   perfil + cursos-unip, pretextuais-unip*
│   │   └── _academico/                #   base compartilhada (css/academico.css)
│   ├── exportar/                      # .tex, .bib, .zip (puro)
│   ├── citacoes/                      # ABNT 6023/10520, ano desambiguado
│   ├── figuras/                       # ponte MathLive/Plotly/campo vetorial
│   ├── colaboracao/                   # Yjs/CRDT + cliente do sinalizador
│   ├── capacidades/                   # ⭐ TIPOS + provedores (aberto, genérico)
│   ├── enterprise-stub/                    # ⭐ implementação VAZIA dos slots
│   ├── editor/                        # edição na folha (DOM)
│   ├── bancada/                       # shell Svelte: barra, paleta, inspetor, folha
│   └── ui-kit/                        # tokens de tema
├── apps/
│   ├── web/                           # app Vite+Svelte (hoje frontend/svelte)
│   │   └── vite.config.js             # resolve '@app/enterprise' → enterprise-stub
│   │                                  # (ou o irmão, via MEUTEMPLATE_ENTERPRISE_UI)
│   └── server-local/                  # hoje backend/ (serve.py + projeto_ndjson)
│       ├── roteador.py
│       ├── autorizacao.py             # Autorizador local + remoto (porta)
│       └── encaminhador.py            # proxy burro para a nuvem (opcional)
├── docs/
│   ├── arquitetura/
│   │   └── ABERTO-VS-NUVEM.md         # a versão pública desta divisão
│   └── adr/                           # decisões de arquitetura
├── testes/                            # E2E, check-*.py, retrato-app.py
├── scripts/abrir.sh
└── vendor/                            # de terceiros, intacto
```

### 4.2 Repo privado `meutemplate-enterprise/`

```
meutemplate-enterprise/                         # PRIVADO — proprietário
├── control/                           # API do plano de controle (FastAPI)
│   ├── identidade/                    # users, sessions, senha, reset, 2FA
│   ├── organizacoes/                  # orgs, membros, convites, papéis
│   ├── cobranca/                      # planos, assinaturas, checkout, webhooks
│   ├── licencas/                      # emissão/rotação das chaves Ed25519
│   ├── cotas/                         # medição, limites, rate limit
│   ├── admin/                         # console, auditoria, suspensão
│   └── migracoes/                     # esquema versionado (SQLite→Postgres)
├── workers/                           # execução pesada, isolada
│   ├── latex/                         # tectonic/xelatex em sandbox efêmero
│   ├── ia/                            # slides, resumo, transcrição
│   ├── dados/                         # LTTB, Likert
│   └── originalidade/
├── enterprise-ui/                          # ⭐ implementa os slots: conta, upgrade, admin
├── console/                           # Svelte: faturamento + administração
├── deploy/                            # compose, IaC, Railway, runbooks
├── e2e/                               # sobe o app aberto + a nuvem e testa o fluxo
└── docs/
    ├── PLANO-MONETIZACAO.md           # ⬅ movido do repo público
    └── PLANO-GERENCIAMENTO-USUARIOS.md# ⬅ movido do repo público
```

---

## 5. Arquitetura de código: a costura

Cinco mecanismos. Nenhum deles coloca lógica de cobrança no repo aberto.

### 5.1 Capacidades — nomes, nunca planos

O repo aberto conhece **nomes de capacidade**, jamais nomes de plano, preços ou
limites. Um preço muda no painel de cobrança e o repo aberto não é tocado.

`contracts/capabilities.json` (fonte única, consumida pelos dois repos):

```json
{
  "versao": 1,
  "local": [
    "editor.completo", "exportar.tex", "exportar.bib", "exportar.zip",
    "colaboracao.p2p", "figuras.plotly", "figuras.mathlive", "traducao.local"
  ],
  "templates": [
    "template.artbook", "template.tg-ita", "template.tcc-unip"
  ],
  "nuvem": [
    "cloud.compilar", "cloud.sincronizar", "cloud.historico",
    "cloud.org", "ia.slides", "ia.resumo", "ia.transcricao",
    "dados.lttb", "dados.likert", "meta.ficha", "meta.originalidade",
    "voz.turn", "voz.sfu", "voz.gravar"
  ]
}
```

Cada template do catálogo é **uma capacidade** (§5.7), pelo mesmo motivo que
`cloud.compilar`: o aberto precisa saber *se pode oferecer*, sem saber *quanto
custa*.

Regra de ouro: **nenhuma capacidade pode ser referenciada no código sem estar
neste arquivo** — e o CI reprova quem tentar (§6).

### 5.2 Entitlements assinados — o aberto verifica, o fechado decide

O plano de controle emite um JWT curto assinado com **Ed25519**. O repo aberto
guarda **apenas a chave pública**:

```
payload = { sub, org, caps: ["cloud.compilar", ...], iat, exp, jti }
alg     = EdDSA            TTL = 15 min          renovação: /api/cloud/v1/entitlements
```

Consequências:

- Não existe tabela de usuários, plano ou pagamento no repo aberto.
- Não existe chamada ao Stripe no repo aberto.
- Não existe "plano Pro" no `localStorage` — o cliente **nunca** decide sozinho.
- Se a nuvem sumir, o editor continua inteiro (as capacidades `local` são
  constantes, não vêm de rede).

### 5.3 Portas e adaptadores no servidor

`apps/server-local/autorizacao.py` define a porta; o adaptador é escolhido por
ambiente. É a fronteira em **um arquivo**, auditável por quem self-hospeda.

```python
class Autorizador(Protocol):
    def decidir(self, cap: str, ctx: Contexto) -> Decisao: ...

class AutorizadorLocal:      # MEUTEMPLATE_MODE=self-host  (padrão)
    """Libera TODA capacidade local. Nega toda capacidade de nuvem."""
class AutorizadorRemoto:     # MEUTEMPLATE_MODE=cloud
    """Verifica o JWT do plano de controle com a chave pública. Nada mais."""
```

O `AutorizadorLocal` **não é um modo degradado**: é o produto completo.

### 5.4 Slots de UI + composição no build

O app aberto renderiza pontos de extensão que, no self-host, são vazios:

```svelte
<!-- App.svelte — imports apontam para o stub -->
import { ContaSlot, UpgradeSlot, AdminSlot } from '@app/enterprise';
<ContaSlot />        <!-- self-host: renderiza nada -->
<UpgradeSlot />      <!-- self-host: renderiza nada -->
```

`frontend/package.json` (raiz do workspace) resolve:

```js
// apps/web/vite.config.js
resolve: {
  alias: {
    '@app/enterprise': process.env.MEUTEMPLATE_ENTERPRISE_UI
      ? process.env.MEUTEMPLATE_ENTERPRISE_UI          // repo privado: @meutemplate/enterprise-ui
      : '@meutemplate/enterprise-stub'                 // repo público: no-op
  }
}
```

O repo privado builda **o mesmo shell** apontando o alias para o `enterprise-ui`.
Um shell, dois produtos. O repo público nunca vê o `enterprise-ui`.

### 5.5 Proxy burro para a execução premium

O navegador precisa de mesma origem (cookie `HttpOnly`). O repo aberto traz um
**encaminhador sem conhecimento de negócio**:

```
/api/cloud/v1/*  →  MEUTEMPLATE_ENTERPRISE_URL  (allowlist de prefixos, sem lógica)
```

Sem `MEUTEMPLATE_ENTERPRISE_URL`: responde `503 cloud_nao_configurado` e a UI mostra o
slot genérico. O proxy não sabe o que é um plano, não guarda preço, não assina
token — só repassa e preserva o IP para a cota.

> Alternativa descartada por padrão: o navegador falar direto com
> `cloud.exemplo.com` (CORS + cookie de terceiro). Fica registrada como plano B
> se o proxy virar gargalo.

### 5.6 O contrato

`contracts/` é a única coisa que os dois repos compartilham. Ele contém os
nomes de rota, os esquemas e os testes. O repo privado roda os testes de
contrato do repo público no seu CI: **a deriva quebra o build do lado fechado**,
não a experiência do usuário.

### 5.7 Templates: a unidade que dá nome ao produto

O produto se chama **Meu Template** e já hospeda **três templates** — o catálogo
está em `frontend/src/perfis/documento.mts` e o código **já o trata como dado
externo validado**, não como lista fixa:

| `id` | `nome` | CSS | Composição |
|---|---|---|---|
| `artbook` (padrão) | Artbook | `css/artbook.css` | duas colunas |
| `tg-ita` | TG ITA | `css/academico.css` + `css/tg-ita.css` | uma coluna |
| `tcc-unip` | TCC UNIP | `css/academico.css` + `css/tcc-unip.css` | uma coluna |

`criarCatalogoPerfis()` valida id (slug), CSS (sem `..`), duplicata e **versão** —
ou seja, o contrato de um template já existe. O que falta é ele ser um **pacote**:

```
packages/templates/
├── artbook/          # perfil + css/artbook.css
├── tg-ita/           # perfil + css/tg-ita.css + orientacao-ita, espacos-academico,
│                     #   figura-composta-ita, pretextuais-ita*
├── tcc-unip/         # perfil + css/tcc-unip.css + cursos-unip, pretextuais-unip*
└── _academico/       # base COMPARTILHADA (css/academico.css), usada por tg-ita e unip
```

Três razões para isto ser estrutura, e não arrumação:

1. **Extensão.** O catálogo vira ponto de extensão: um template novo é um pacote
   que declara o perfil e os seus CSS, sem tocar no motor. É o que permite a
   faculdade parceira escrever o template dela.
2. **Portfólio.** `template.<id>` como capacidade (§5.1) deixa o produto vender
   ou liberar templates por plano — inclusive templates de terceiros, com a
   cobrança no plano fechado.
3. **Isolamento.** O que é de um template (`pretextuais-ita`, `cursos-unip`)
   para de vazar para o motor, e o self-host ganha um jeito óbvio de instalar só
   os templates que quer.

#### O aviso honesto sobre vender template

**CSS não se protege.** Um template entregue ao navegador é um `.css` e um
punhado de JS puro: qualquer pessoa abre o DevTools e copia. O `PLANO-OPEN-CORE`
resolve isso para o resto do produto (o fechado é o que roda no servidor, que
nunca desce), mas **não resolve para um asset de cliente** — nenhuma licença
impede a cópia de bytes que já foram baixados.

Então o valor cobrável de um template **não é o CSS**. É o que só existe com
servidor ou com manutenção contínua:

| Vendável de verdade | Não vendável |
|---|---|
| Regras que rodam no servidor (ficha catalográfica, Cutter, originalidade) | O arquivo `.css` do template |
| Conformidade mantida quando a norma muda (NBR 14724:2024 → 20xx) | O perfil no catálogo |
| Serviços do template (compilação homologada, figuras oficiais) | O rótulo e a diagramação |
| Suporte, atualização e a chancela da instituição | O `.cls` |

A consequência prática para a Fase 2: **não desenhe o negócio como "loja de
templates"** sem antes decidir o que vem junto que não é copiável. Se a intenção
for vender acesso, o mecanismo natural é o template liberar capacidades de
servidor (`template.tcc-unip` → inclui `meta.ficha` + `cloud.compilar`), e é aí
que o entitlement faz o trabalho.

---

## 6. As regras que impedem a erosão (CI)

Sem isto, em seis meses o repo aberto terá um `if (plano === 'pro')` e a divisão
terá morrido. Cinco verificações, todas no CI do repo público:

| Verificação | Reprova quando |
|---|---|
| `build-self-host` | `npm run build` + toda a suíte falha com `MEUTEMPLATE_ENTERPRISE_URL` vazio e o `enterprise-stub` no lugar |
| `fronteira` (lint) | algum arquivo importa `@meutemplate/enterprise-*`, ou referencia capacidade fora de `capabilities.json` |
| `sem-cobranca` (lint, **em código**) | aparecem `R$`, `Stripe`, `Pix`, `checkout`, `assinatura`, `preço` ou nome de plano em arquivo de **código** (`js/ts/mts/mjs/py/svelte/css/html`) |
| `sem-segredo` | qualquer chave, token ou `.env` real no diff |
| `sem-pii` | migração/esquema com tabela de usuário, sessão ou pagamento |
| `sem-preco-doc` | aparece **valor** (`R$`) nos documentos públicos |

> **Por que `sem-cobranca` vale só para código.** Os documentos deste repositório
> **precisam** poder dizer "Stripe", "Pix" e "checkout" — é assim que eles
> descrevem onde fica a fronteira. Proibir a palavra na prosa tornaria o próprio
> plano impossível de escrever (e o `README.md` tem "assinatura" no sentido de
> *hash*, que é falso positivo). O que não pode existir é **código** que fale de
> plano ou preço, e **valor em reais** em documento público. O catálogo de preços
> mora em `docs/privado/`.

#### Duas armadilhas que a implementação do lint revelou

O verificador existe (`scripts/verificar-fronteira.mjs`) e as duas primeiras
versões dele **reprovaram por ruído**, não por violação. As lições ficam aqui
porque valem para quem for mexer nas capacidades:

1. **Nome de capacidade colide com vocabulário do domínio.** A primeira versão
   inferia capacidade de qualquer literal com ponto (`dados.figura`,
   `exportar.js`, `editor.html`) — mas isso é chave de campo e nome de arquivo
   neste produto. **Só o namespace `cloud.` é inequívoco**, e é o único
   verificado automaticamente; a heurística de "está dentro de `.tem()`/`.has()`"
   também falhou (`.has()` é o `Set` do JavaScript). Consequência de projeto: ao
   escolher nomes de capacidade, prefira prefixos que **não** sejam palavras do
   domínio — `cloud.`, `ia.`, `meta.`, `voz.` funcionam; `dados.`, `editor.`,
   `exportar.` e `figuras.` já estão ocupados por conceitos do editor.
2. **"Assinatura", "plano" e "preço" são palavras legítimas aqui.** A primeira
   versão da regra `sem-cobranca` reprovou 148 ocorrências corretas: assinatura
   de hash e o bloco de assinatura da folha de aprovação do TG. Um gate que
   grita errado é um gate que alguém desliga — a regra ficou só com termos
   inequívocos (`R$`, `Stripe`, `Pix`, `checkout`, `PLANO_PRO`/`isPro`).

Mais duas do lado privado:

- **`contrato`**: roda `contracts/testes/` contra a implementação real.
- **`e2e-nuvem`**: sobe a imagem pública + o plano de controle e prova o fluxo
  completo (login → comprar → receber entitlement → usar recurso de nuvem →
  degradar sem assinatura).

E uma prova de cidadania, que é a mais importante: **o build self-host nasce só
do repo público** — `./scripts/abrir.sh` (e, mais tarde, a imagem Docker). Se
ele não funciona sozinho, o build vermelho avisa.

---

## 7. Licença, CLA e marca

### 7.1 Licença

**Decidido: AGPL-3.0-or-later** (como o [Overleaf community
edition](https://github.com/overleaf/overleaf), confirmado AGPL-3.0). É a
licença que preserva a liberdade do usuário **e** protege o seu modelo: quem
hospedar um fork tem que publicar as modificações. Como o produto pago é
justamente *hospedagem*, é a licença que fecha o cerco de graça.

| Licença | Efeito no seu caso |
|---|---|
| MIT/Apache-2.0 | máxima adoção; um concorrente hospeda seu fork sem devolver nada |
| **AGPL-3.0** | ✅ **decidida**: fork hospedado tem que abrir o código |
| FSL (Sentry) | proíbe uso concorrente por 2 anos; **não é OSI**, então não é "open source" |

A alternativa de ter `packages/*` puros em **MIT** e só `apps/*` em AGPL ficou
**descartada por ora**: uma licença só é mais simples de explicar e de defender.

### 7.2 CLA (não é detalhe burocrático)

Contribuição externa sem CLA **destrói a opção de relicenciar** e de manter o
`meutemplate-enterprise` fechado sobre código de terceiros. Adote antes da primeira
contribuição de fora:

- **CLA** (licença de contribuição irrevogável a seu favor), não só DCO; ou
- DCO, se você aceitar que nunca poderá relicenciar.

Recomendo **CLA** + bot no CI verificando o aceite.

### 7.3 Marca

O código vai embora; o nome não. `TRADEMARK.md` explícito: forks podem existir e
se chamar outra coisa. Sem isso, um fork "oficial" hospedado grátis canibaliza
a conversão — o único risco real que a AGPL não cobre.

### 7.4 Passo zero

Hoje o repositório **não tem licença** (nem `LICENSE`, nem `"license"` no
`package.json`): juridicamente é "todos os direitos reservados". Antes de
qualquer coisa, `LICENSE` + `"license": "AGPL-3.0-or-later"` em cada
`package.json`.

---

## 8. Migração do estado atual — o que sai do repo aberto

Auditoria do que existe hoje e precisa mudar de casa. **Isto é a parte urgente:
é código de cobrança dentro do que vai ser público.**

### 8.1 Sai para o repo privado

| Arquivo hoje | Conteúdo |
|---|---|
| `frontend/svelte/src/services/authService.ts` | login simulado, `mock-jwt-*`, concede `PLANO_PRO` |
| `frontend/svelte/src/stores/authStore.svelte.ts` | `isPro` derivado do estado local |
| `frontend/svelte/src/services/paymentService.ts` | checkout simulado (com as rotas reais comentadas) |
| `frontend/svelte/src/componentes/ModalAuth.svelte` | cadastro/login |
| `frontend/svelte/src/componentes/ModalConta.svelte` | perfil + plano + badge PRO/FREE |
| `frontend/svelte/src/componentes/ModalCheckout.svelte` | tabela de preços e fluxo de pagamento |
| `frontend/svelte/src/componentes/QrSimulado.svelte` | Pix |
| `frontend/svelte/src/componentes/ContaEditor.svelte` | chip de conta + "Assinar Pro" |
| `frontend/svelte/src/constants.ts` (parte) | `USUARIO`, `PLANO`, `PLANOS`, `ETAPA_CHECKOUT`, preços, prazos em meses |

### 8.2 Conflito a resolver nos planos já escritos

`docs/privado/PLANO-GERENCIAMENTO-USUARIOS.md` propõe criar `users`, `sessions`,
`password_reset_tokens`, `login_attempts` e `audit_logs` **em
`backend/`** — que é o repo público. Pelo desenho deste plano, **essas tabelas
nascem no repo privado** (`control/identidade/`). O plano continua válido como
especificação; muda o endereço.

Idem `docs/privado/PLANO-MONETIZACAO.md`: o `servidor/pago/*` inteiro (cotas, licença,
checkout, webhooks) e os workers (TeX Live, GPU, SFU/TURN) são do repo privado.
Também vale para `src/licenca.mjs` e `src/ui/licenca-barra.mjs`: viram
`enterprise-ui` no repo privado.

Ou seja: os dois documentos devem **sair** do repo público (levando junto o
catálogo de preços) e o repo público fica com um `ABERTO-VS-NUVEM.md` sem
números.

### 8.3 As duas portas de acesso (decidido)

`docs/privado/PLANO-MONETIZACAO.md` dizia "**sem login**, identidade = chave de licença" e
`docs/privado/PLANO-GERENCIAMENTO-USUARIOS.md` dizia "contas reais". **Ficaram as duas:**

| Porta | Quando | Por quê |
|---|---|---|
| **Conta** (primária) | assinatura, organização, nuvem, histórico | sobrevive a troca de máquina, permite orientador/laboratório |
| **Chave de licença** (secundária) | micro-compra Pix avulsa, de valor baixo | exigir cadastro para uma compra de poucos reais mata a conversão |

As duas usam **a mesma** emissão de entitlement (§5.2) — a chave de licença é
só um `sub` sem senha. Isso é o melhor dos dois planos e não custa arquitetura
extra.

---

## 9. Como os dois repos se ligam

### 9.1 Protótipo: checkout irmão, sem imagem e sem build

Enquanto o produto está sendo feito, compilar imagem a cada mudança é atrito
puro. O acoplamento é por **caminho no disco**, com os dois repos lado a lado
dentro de uma pasta única (`~/Documents/meutemplate.com.br/`):

```
meutemplate.com.br/              # a pasta única (não é repo)
├── meutemplate/                 # público — frontend, backend, scripts
└── enterprise/                  # privado — control, workers, enterprise-ui
```

> **Por que não aninhar `enterprise/` dentro de `meutemplate/`**, ignorando no
> `.gitignore`: `git clean -xdf` apaga arquivos ignorados e levaria junto o
> `enterprise/.git` inteiro. Com os dois lado a lado, nada que se rode dentro de
> `app/` alcança `enterprise/`.

Duas variáveis, dois processos, HMR nos dois lados:

```sh
# terminal 1 — repo privado, sem Docker
uvicorn control.app:app --port 8081 --reload

# terminal 2 — repo público, com a UI fechada montada de fora
MEUTEMPLATE_ENTERPRISE_UI=../../enterprise/enterprise-ui/src \
MEUTEMPLATE_ENTERPRISE_URL=http://127.0.0.1:8081 \
npm run dev
```

O caminho é relativo ao `frontend/` (é assim que o `vite.config.js` resolve, para
o valor não mudar de sentido conforme o terminal): de `app/frontend` até
`enterprise/enterprise-ui/src` são dois níveis acima.

O `resolve.alias` de `@app/enterprise` aponta para o diretório irmão e o Vite serve
os **dois** com HMR — não existe passo de build do lado fechado. O
`server.fs.allow` do `vite.config.js` já existe hoje (`fs: { allow: [raizWeb] }`)
e só precisa incluir o caminho do irmão.

Por que isto **não** fere a fronteira: `MEUTEMPLATE_ENTERPRISE_UI` é um **caminho**, não
uma dependência. O `package.json` público continua sem nenhuma referência ao
repo privado e o lint `fronteira` (§6) continua passando. Com a variável vazia,
o build é o self-host completo — e é assim que o CI público roda.

Para as bibliotecas puras que o repo privado importa (`motor`, `exportar`,
`capacidades`, `contracts`), o caminho é `file:` no `package.json` privado:

```json
"@meutemplate/motor":       "file:../meutemplate/packages/motor",
"@meutemplate/capacidades": "file:../meutemplate/packages/capacidades"
```

Duas armadilhas conhecidas: o `optimizeDeps` do Vite precisa **excluir** esses
pacotes (`optimizeDeps: { exclude: ['@meutemplate/motor'] }`), senão o pré-bundle
congela a versão e o HMR não vê a mudança; e o build de produção do repo privado
precisa dos mesmos caminhos, então o CI privado faz **checkout dos dois repos**
lado a lado antes de buildar.

### 9.2 Publicação (depois): artefato versionado

Quando houver o que distribuir — self-host para o público, nuvem em produção —,
a ligação vira artefato:

| Artefato | Onde | Para quem |
|---|---|---|
| Imagem `ghcr.io/<org>/meutemplate-selfhost:<versão>` | GHCR | quem self-hospeda |
| npm `@meutemplate/motor`, `@meutemplate/exportar`, `@meutemplate/capacidades`, `@meutemplate/contracts` | npm público | quem embute o motor; e o repo privado **fixa a versão** |
| `meutemplate-<versão>.tar.gz` | Releases | universidade/laboratório sem Docker |

Do lado privado, as imagens `meutemplate-enterprise` (control + workers) e
`meutemplate-web-cloud` (shell aberto + `enterprise-ui`) são construídas no CI, com os
dois repos lado a lado; o `deploy/docker-compose.yml` junta as quatro.

`MEUTEMPLATE_ENTERPRISE_UI` e `MEUTEMPLATE_ENTERPRISE_URL` são as **duas únicas** variáveis que
ligam o mundo aberto ao fechado — e são o inventário da fronteira.

**Sequência recomendada:** na Fase 1 publicar só o **repositório** (código +
`./scripts/abrir.sh`, como hoje) e as tags do `contracts/`. Nada de imagem
Docker ainda: ela entra quando alguém de fora pedir, no fim da Fase 2.

---

## 10. Roadmap por fases

### Fase 0 — Higiene da fronteira (1–2 semanas, sem recurso novo)

É o **portão de publicação**: nada aqui é opcional, porque o repo fica público
logo em seguida.

1. ✅ `LICENSE` (AGPL-3.0, texto canônico), `"license"` em `frontend/package.json`,
   `NOTICE`, `TRADEMARK.md`, `CLA.md`, `CONTRIBUTING.md`. **Falta** o bot de
   aceite do CLA e preencher o titular do copyright em `NOTICE` (está
   `<TITULAR — PREENCHER>`).
2. ✅ Os dois planos com preço **saíram** para `docs/privado/`, com
   `docs/privado/README.md` explicando que o diretório **não faz parte do
   repositório público** e é o que o split leva embora. A regra de publicação
   está implementada (`verificar-fronteira.mjs --publicacao`) e **reprova hoje de
   propósito**.
3. ⏳ `npm workspaces` na raiz + `packages/motor` absorvendo o que já é puro.
   **Os templates ficam de fora deste passo** (§5.7): separá-los é refatoração
   mecânica, mas mexe em `perfis/`, `blocks/` e no CSS — não convém fazer isso
   durante a migração TS/Svelte em andamento.
4. ⏳ `packages/templates/` (§5.7) com `artbook`, `tg-ita`, `tcc-unip` e a base
   `_academico`, quando a migração estabilizar — sem recurso novo, só mudança de
   lugar.
5. ✅ `packages/capacidades` (vocabulário + provedores, 8 testes contra o
   contrato de verdade) e `packages/enterprise-stub` (os dois pontos de extensão
   vazios), ligados pelo alias `@app/enterprise` no `vite.config.js`.
   **A prova de que a costura funciona:** o build self-host compila os `.svelte`
   do stub, que moram *fora* da raiz do Vite (`packages/`), sem nenhuma
   configuração extra além do alias.
6. ✅ **O login/checkout simulados foram apagados** — 8 arquivos removidos
   (`ModalAuth`, `ModalConta`, `ModalCheckout`, `QrSimulado`, `ContaEditor`,
   `authService`, `authStore`, `paymentService`), mais as constantes de
   plano/preço e o token em `localStorage` que o `apiClient` injetava.
   `App.svelte` caiu de 113 para 40 linhas: o caminho de boot ficou **menor**,
   não maior — o risco veio de mexer nele, não de deixá-lo.
   Provado no navegador: `testes/reconstrucao-svelte/testes-isolados.py` com
   **8/8 cenários**, incluindo um cenário novo que verifica que o slot da conta
   está vazio e que não existe na página nenhuma ocorrência de "assinar",
   "checkout", "pix" ou "mensalidade" — e que edição, undo/redo, perfis e
   multipaginação continuam funcionando. O cenário antigo (clique em "Assinar
   Pro") saiu: aquele fluxo agora vive no repo privado.
7. ✅ **Lint da fronteira** em `scripts/verificar-fronteira.mjs`, com as seis
   regras: `fronteira`, `sem-cobranca`, `sem-segredo`, `sem-pii`,
   `sem-preco-doc` e `publicacao` (esta só com `--publicacao`). Estado de hoje:
   **as cinco regras passam**; `--publicacao` reprova só no material de terceiros
   (item 9), que é uma decisão sua e não um defeito de código.
   Fixtures negativas (um teste que prova que capacidade inventada é descartada)
   usam o marcador `fronteira-ok` na linha — uma escotilha **visível no diff**,
   em vez de ignorar arquivos de teste inteiros, que esconderia violações reais
   neles.
8. 🔴 **Auditoria de licenças — as dependências e, à mão, todo o `vendor/`.**
   `vendor/mathlive`, `vendor/nuwell-plot`, `vendor/sortable`,
   `frontend/vendor/cola` e `frontend/vendor/bergamot` foram copiados à mão, e o
   GitLab documenta que a ferramenta automática (License Finder) **não vê código
   vendorizado** (`PESQUISA-OPEN-CORE.md` §3). Com AGPL isto é pré-requisito do
   push público, não item de polimento.
9. 🟡 **Material de TERCEIROS versionado, que não é software** — bloqueio de
   publicação por direito autoral e marca, não por licença de código. Boa parte
   já foi resolvida por decisão sua: **`mockup-tcc/` foi removido** (os 5
   documentos normativos do ITA, o manual ABNT/template/ficha da UNIP e a logo),
   e o gate caiu de 12 para **3** itens:

   | O que | Onde | Situação |
   |---|---|---|
   | classe LaTeX de referência | `referencia/artbook.cls` | **único item que resta**; **necessária** ao `check-latex.py`; confirmar autoria/licença |

   `node scripts/verificar-fronteira.mjs --publicacao` lista 1.

   **Resolvido por decisão do autor:** `mockup-tcc/` e `legado/` saíram do
   repositório (o material foi para `testes/`, que é local e não versionado), e
   depois saíram também a `testes/TemplateTCC_Unip_Noel.zip` e as **duas** cópias
   da logo do ITA. A do `frontend/public/` era a mais séria — ia para o `dist/` e
   era entregue a todo usuário.

   **O que a marca da capa exigiu:** removê-la não é apagar arquivo e pronto. O
   `<img class="marca-ita">` da capa do TG ITA ficaria **quebrado**, e o
   `testes/perfis/browser_flow.py` **afirmava que a marca carregava**
   (`el.complete && el.naturalWidth > 0`). Então: o `<img>` saiu de
   `pretextuais-ita-folhas.mts`, a regra CSS `.marca-ita` ficou **comentada e sem
   uso** (guarda a posição e o tamanho medidos, para a marca própria do produto
   entrar no mesmo lugar), e o teste passou a garantir o **contrário**: que
   ninguém reintroduza marca institucional de terceiros na folha.

   **O que a remoção de `mockup-tcc/` custou:** os números de fidelidade do TG
   ITA (vãos de título, entrelinha, geometria da Folha de Registro) foram
   **medidos** naqueles PDFs e continuam registrados no código e nos testes, mas
   deixaram de ser reproduzíveis a partir do repositório. Anotado no `README.md`
   (perto da tabela de vãos do TG ITA) para que quem citar um número saiba que a
   fonte não está mais aqui.

   > **O gate passou a olhar o que está VERSIONADO, não o disco** — e foi essa
   > mudança que revelou as duas cópias esquecidas da logo (uma delas servida),
   > quando a varredura de disco só via `mockup-tcc/`. A pergunta certa é sempre
   > "o que seria publicado".
   >
   > **Um `.zip` contornava o gate.** A varredura olhava só a extensão final e
   > por isso não viu `testes/TemplateTCC_Unip_Noel.zip`, versionado com o
   > wallpaper e o fluxograma institucionais dentro. Arquivos compactados
   > (`.zip`, `.tar.gz`, `.tgz`, `.7z`, `.rar`) entraram na lista.
   >
   > **Conferido depois de cada remoção:** o build passa e os 8 cenários do E2E
   > seguem verdes.
10. ✅ **Prefixo de ambiente `MEUTEMPLATE_*`** com queda para `ARTBOOK_*`
    (`ambiente()` em `backend/serve.py`), testado nos quatro casos (só novo, só
    antigo, nenhum, ambos). Atualizados `AGENTS.md` e `DEPLOY-RAILWAY.md`.
11. ✅ **Cabeçalho do `projeto.ndjson`**: escreve `meutemplate/ndjson/1` e **lê os
    dois**. O literal estava em 6 arquivos (não em um): além de `projeto.mts`, o
    `ia/extrair.mts`, o `ia/schema.mts`, o `ia/pasta-instrucoes.mts` (2 sítios),
    o `ia/cli-python.mts` e o **`backend/projeto_ndjson.py`** — que é quem indexa
    projetos no servidor. Ninguém importa o literal agora: todos importam a
    lista de `projeto.mts`, e um teste novo **cruza as duas linguagens** para que
    a divergência não possa mais ser silenciosa.
12. ⏳ Acoplamento de protótipo (§9.1): `MEUTEMPLATE_ENTERPRISE_UI` / `MEUTEMPLATE_ENTERPRISE_URL`
    no Vite + os `file:` no repo privado. Sem imagem Docker.

*Critério de aceite:* `./scripts/abrir.sh` funciona, o editor está completo,
não existe uma linha de cobrança no repo, e o repo privado consegue montar a
`enterprise-ui` de fora com HMR nos dois lados.

### Fase 1 — Contrato e primeira publicação (1–2 semanas)

1. `contracts/control-plane.v1.yaml`, `capabilities.json`, `entitlements.v1`.
2. `Autorizador` (porta) + `AutorizadorLocal`; `/api/config` publica as
   capacidades ativas.
3. `enterprise-stub` de verdade (degrada com elegância) + testes de contrato.
4. Documento público `ABERTO-VS-NUVEM.md` (a divisão, sem números) e README
   reescrito com os caminhos atuais.
5. **O repositório passa a ser público**: tag `v0.1.0`. Sem imagem Docker —
   publicar só o código e a tag do `contracts/`.

*Critério de aceite:* qualquer pessoa clona, roda `./scripts/abrir.sh` e tem o
editor completo, offline, sem conta e sem uma linha de nuvem; e o repo privado
aponta para o irmão e preenche os slots sem tocar no aberto.

### Fase 2 — Plano de controle (privado, 3–5 semanas)

1. `control/identidade`: cadastro, login, sessão em cookie `HttpOnly`,
   recuperação, hash de senha moderno, limite de tentativas.
2. `control/organizacoes`: org, convite, papéis.
3. `control/cobranca`: planos, Stripe Checkout, Pix, webhooks, faturas.
4. `control/licencas`: emissão do entitlement Ed25519 + rotação de chave.
5. `control/cotas`: medição e limite por capacidade.
6. `enterprise-ui`: os slots preenchidos + console de administração.

*Critério de aceite:* comprar libera a capacidade, cancelar revoga em ≤ 15 min
(TTL do token), e o repo público não mudou uma linha.

### Fase 3 — Execução pesada

Ordem por valor/custo, aproveitando o `docs/privado/PLANO-MONETIZACAO.md`:

1. **Compilação LaTeX em sandbox** — é a maior alavanca (o `.zip` já existe).
2. **Nuvem**: armazenamento, histórico versionado, sincronização.
3. **IA**: slides da defesa, resumo, transcrição diarizada.
4. **Metadados**: ficha catalográfica, DOI/PubMed, jurisprudência.
5. **Voz**: TURN e SFU.

### Fase 4 — Endurecimento

Rate limit por IP e por chave, antifraude, retenção e exclusão de conta (LGPD),
backup e restauração, 2FA, runbooks, e `TRADEMARK`/CLA em vigor.

---

## 11. Riscos e armadilhas

| Risco | Mitigação |
|---|---|
| **Erosão da fronteira** (alguém põe `if (isPro)` no aberto) | os cinco lints do CI; o `capabilities.json` como fonte única |
| **Dois produtos divergentes** (self-host apodrece) | `build-self-host` é *required check*; a imagem pública é a mesma que a nuvem usa por baixo |
| **Contrato quebra em silêncio** | testes de contrato rodam no CI privado; versionamento `/v1/` |
| **Fork hospedado concorrente** | AGPL + marca; aceitar como risco residual |
| **Sem CLA** | adotar antes da primeira contribuição externa |
| **Vazar preço no aberto** | lint `sem-cobranca`; preços vêm de `GET /offers` |
| **Dado pessoal no aberto** | lint `sem-pii`; nada de tabela de usuário em `apps/server-local` |
| **O usuário anônimo perder o editor** | o `AutorizadorLocal` é o padrão e é completo; nenhuma tela exige conta |

---

## 12. Decisões

### 12.1 Tomadas

| # | Decisão | Efeito no plano |
|---|---|---|
| 1 | **AGPL-3.0-or-later em tudo** | §7.1 — uma licença só, sem mistura com MIT |
| 2 | **Conta (primária) + chave de licença para o Pix avulso** | §8.3 — as duas portas usam a mesma emissão de entitlement |
| 3 | **Dois repos, acoplados por caminho local no protótipo** | §2 e §9.1 — a imagem Docker sai do caminho crítico |
| 4 | **Repo público logo após a Fase 0** | a Fase 0 vira portão de publicação: o CI de fronteira tem de existir antes do primeiro push público |
| 5 | **O produto é uma plataforma de templates; "Artbook" é um template** (com TG ITA e TCC UNIP) | §5.7 — o template vira capacidade e pacote; o nome dele não muda na renomeação |

### 12.2 Em aberto

1. **Templates de terceiros** entram no catálogo aberto (qualquer faculdade
   publica o seu) ou só os seus? A resposta decide se `template.<id>` é
   capacidade de plano ou só um pacote instalável (§5.7).
2. Se houver template pago: **o que vem junto que não é copiável** — serviço de
   servidor, atualização de norma ou chancela institucional (§5.7).
3. Onde mora o repo privado (mesma org do público? outro provedor?).
4. Domínio do produto hospedado e do sítio de self-host.
5. Se a `enterprise-ui` é buildada no CI privado desde já ou só quando existir o
   console de administração.
6. Cobrança: Stripe internacional + um gateway brasileiro para Pix, ou um
   gateway só que faça os dois (Asaas / Mercado Pago)?
