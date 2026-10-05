# Pesquisa — como Overleaf e outros projetos abertos-e-pagos se dividem

**Objetivo:** verificar, com fontes primárias, como projetos que publicam o
código e ainda assim cobram resolvem a mesma pergunta que o
`PLANO-OPEN-CORE.md` enfrenta: **onde exatamente fica a fronteira**.

> **Nota de método.** O `web_search` desta sessão está fora do ar (HTTP 402,
> *Insufficient Balance*, no endpoint de busca) e os três subagentes de pesquisa
> falharam. O levantamento abaixo foi feito com `web_fetch` e com a API do
> GitHub (`curl`), que funcionaram — então **todos os dados vêm de fonte
> primária** (README, `LICENSE`, docs oficiais, listagem de diretório), não de
> resumos de terceiros. O que não pôde ser confirmado está marcado como
> **não confirmado**.

---

## 1. Panorama

| Projeto | Licença do núcleo | Onde mora o fechado | Como libera | O que é pago |
|---|---|---|---|---|
| **Overleaf** | AGPL-3.0 | **fora** do repo público | imagem/licença do Server Pro | histórico, track changes, integrações, SSO, IA, performance, **compilação em sandbox** |
| **GitLab** | **MIT** (CE) | pasta `ee/` **no** repo público | licença encriptada | Premium/Ultimate |
| **Sentry** | **FSL** (não-OSI) | billing + IA (closed source) | — (self-host é completo) | hospedagem, quotas, IA |
| **Cal.com** | **MIT** (`cal.diy`) | repo/produto separado | assinatura | produção, enterprise |
| **Plausible** | AGPL-3.0 | **fora** do repo (sem `ee/`) | enterprise | enterprise |
| **Metabase** | AGPL-3.0 | pasta `enterprise/` no repo | licença paga | EE |
| **Mattermost** | misto | pasta `server/enterprise/` | ToS | enterprise |
| **n8n** | Sustainable Use (não-OSI) | arquivos `.ee.` no repo | licença | enterprise |
| **Odoo** | LGPL-3.0 | `odoo/enterprise` (separado) | licença | enterprise |
| **Supabase** | Apache-2.0 | serviço hospedado | — | hospedagem |
| **Grafana** | AGPL-3.0 (desde 2021) | plugins enterprise | licença | enterprise |

Fontes: licenças via `api.github.com/repos/<owner>/<repo>`; textos de licença e
READMEs via `raw.githubusercontent.com`. `NOASSERTION` na API significa **licença
mista ou customizada que o GitHub não classifica**, não ausência de licença.

---

## 2. Overleaf — o caso mais próximo (e o mais instrutivo)

### 2.1 A topologia: 11 microserviços

O repo público é um monorepo Yarn com `services/`
([listagem oficial](https://api.github.com/repos/overleaf/overleaf/contents/services)):

```
chat  clsi  docstore  document-updater  filestore  git-bridge
history-v1  notifications  project-history  real-time  web
```

Mais `libraries/` (código compartilhado), `server-ce/` (a montagem do CE:
`Dockerfile`, `Dockerfile-base`, `runit/`) e `tools/`.

O **CLSI** é o serviço de compilação
([README](https://raw.githubusercontent.com/overleaf/overleaf/main/services/clsi/README.md)):
uma API REST (porta 3013) que reporta carga na 3048 e é controlada na 3049. O
`Dockerfile` dele **monta o socket do Docker** para que o container do CLSI
converse com o host — ou seja, **cada compilação roda em container efêmero**.
O relatório de carga na porta separada é o que permite ordenar/priorizar
compilações ("Enhanced performance" na lista de planos).

### 2.2 Não existe pasta `ee/` no repo público

A raiz do repo
([listagem](https://api.github.com/repos/overleaf/overleaf/contents/)) é:

```
.github  bin  doc  libraries  server-ce  services  tools
CONTRIBUTING.md  LICENSE  README.md  docker-compose.yml  package.json  yarn.lock
```

**Não há `ee/`, `enterprise/` nem `server-pro/`.** O README é explícito: o repo
constrói a imagem *community* (`sharelatex/sharelatex`), e o **Server Pro** é uma
oferta à parte
([README](https://raw.githubusercontent.com/overleaf/overleaf/main/README.md)).

**É a validação mais direta do nosso plano:** o projeto que o usuário citou como
modelo mantém o código pago **fora** do repositório público — exatamente o que
`PLANO-OPEN-CORE.md` §2 decidiu (dois repos), e não o modelo `ee/` do GitLab.

### 2.3 A compilação em sandbox é a linha paga — e o motivo é honesto

O README do CE traz um aviso oficial e incomum:

> *"Overleaf Community Edition is intended for use in environments where **all**
> users are trusted. Community Edition is **not** appropriate for scenarios where
> isolation of users is required **due to Sandbox Compiles not being
> available**."* — e explica que, sem sandbox, **o usuário tem acesso de leitura
> e escrita ao filesystem, à rede e às variáveis de ambiente do container** nas
> compilações.

A doc do recurso está literalmente no caminho `server-pro-only-configuration/sandboxed-compiles`
([docs](https://docs.overleaf.com/on-premises/configuration/overleaf-toolkit/server-pro-only-configuration/sandboxed-compiles)).

Três lições que valem para o `workers/latex` do meutemplate:

1. **Compilar LaTeX de terceiros é execução de código não confiável.** Sem
   isolamento, é uma vulnerabilidade — não uma feature a menos.
2. Por isso a fronteira paga aqui **não é artificial**: ela coincide com o custo
   (container por compilação, CPU) e com o risco (isolamento). É o tipo de
   paywall que se defende em público.
3. O CE aceita a versão insegura para não mutilar o produto — e avisa. Isso é o
   oposto de "paywall de funcionalidade".

### 2.4 O que de fato se cobra

Da [página de enterprise](https://www.overleaf.com/for/enterprises), o que está
marcado como **Premium**:

- *Real-time track changes* (marcado Premium)
- *Full project history* (Premium) — sustentado pelo serviço `project-history`
- *Integrations* (Git, GitHub, Dropbox, Zotero, ReadCube, Mendeley) — Premium
- *Find missing references, verified against Dimensions* (Premium)
- *Ready-made prompts* de IA (Premium)
- SSO (plano Pro), colaboradores ilimitados, "Enhanced performance"
- **On-premises Server Pro** = ambiente próprio + "enhanced administrative
  control over projects and user access"

Padrão claro: **o que se cobra é o que precisa de servidor** — histórico,
sincronização, integrações com serviços externos, SSO/administração, prioridade
de compilação e IA. O editor em si nunca é o produto pago.

### 2.5 AGPL + CLA

O repo é AGPL-3.0
([API](https://api.github.com/repos/overleaf/overleaf)) e o `CONTRIBUTING.md`
tem uma seção **"Contributor License Agreement"**, com formulário, "to ensure
that you own the copyright of your contribution"
([fonte](https://raw.githubusercontent.com/overleaf/overleaf/main/CONTRIBUTING.md)).

É exatamente a combinação recomendada no `PLANO-OPEN-CORE.md` §7: **AGPL no
aberto + CLA para poder manter o Server Pro fechado em cima de contribuição de
terceiros.** Não é teoria — é o que o modelo faz.

---

## 3. GitLab — o modelo `ee/` (o que nós **não** escolhemos)

A doc oficial de contribuição
([EE features](https://docs.gitlab.com/development/ee_features/)) descreve a
mecânica:

- **Todo o código EE no diretório `ee/`**; o resto o mais próximo possível do CE.
- **Extensão do CE por injeção de uma linha**: `User.prepend_mod` na última
  linha do arquivo CE. A justificativa é textual: *"This makes conflicts less
  likely to happen during CE to EE merges because only one line is added to the
  CE class"* — isto é, **o modelo admite que o merge CE→EE é um problema real** e
  cria um mecanismo só para sobreviver a ele. (`prepend_mod`/`extend_mod`/
  `include_mod`, com `ee/app/models/ee/user.rb` para o override.)
- **Registro central de capacidades por plano**: `ee/app/models/gitlab_subscriptions/features.rb`
  com `PREMIUM_FEATURES`, `ULTIMATE_FEATURES`, `GLOBAL_FEATURES`, guardadas por
  `project.licensed_feature_available?(:x)` ou `License.feature_available?(:x)`.
- **Quatro modos de execução**: EE sem licença, EE licenciado, GitLab.com (SaaS)
  e CE — e *"GitLab Enterprise Edition works like GitLab Community Edition when
  no license is active"*.
- **Switch de build para o CE**: `FOSS_ONLY=1`, ou apagar `ee/`.
- **CI separado para o FOSS**: a label `~"pipeline:run-as-if-foss"` dispara o
  pipeline no contexto CE. Corrobora o `build-self-host` como *required check*
  que propusemos.

Licenciamento
([docs](https://docs.gitlab.com/development/licensing/)): **CE é MIT**
(`gitlab-org/gitlab-foss`) e **EE tem licença própria mais restritiva**. As
licenças são **encriptadas** e descriptografadas com chave embutida
(`GITLAB_LICENSE_MODE=test` usa a chave de teste) — o entitlement offline real.

E um achado que vale ouro para o nosso caso:

> *"CSS, JavaScript, or Ruby libraries which are not included by way of Bundler,
> npm, or Yarn (for instance those **manually copied into our source tree in the
> `vendor` directory**), must be verified manually and independently."*

O GitLab roda o **License Finder** (Pivotal) a cada commit para garantir que
nenhuma dependência conflite com a licença do CE **ou** do EE — e documenta que
**código vendorizado passa batido pela ferramenta**.

**Isto é um risco concreto e imediato para nós**: o meutemplate tem
`vendor/mathlive/`, `vendor/nuwell-plot/`, `vendor/sortable/`,
`frontend/vendor/cola/` e `frontend/vendor/bergamot/` — bibliotecas copiadas à
mão. Adotar AGPL obriga a auditar isso à mão.

---

## 4. Sentry — a melhor régua para decidir *o que* fechar

A doc de self-hosted é a formulação mais clara que encontrei do princípio
([fonte](https://develop.sentry.dev/self-hosted/)). Primeiro, a régua:

> *"The difference only resides on a few things that are **impossible to be
> hosted by most people and billing/payment-related**."*

A lista fechada, completa:

- **Pricing tiers & billing system**
- **Spike protection** e **Spend Allocation** — *"tightly coupled with Billing
  Quotas"*
- **Seer e outros recursos de IA/ML** — *"as these are currently **closed
  source**"*
- **Data Storage Location** — *"because you own your data"*
- **Symbolication de iOS** e símbolos de sistema do Android — **limite legal**
  (a Apple não permite redistribuir os arquivos; a Sony/Nintendo idem)
- Suporte a PlayStation/Nintendo — **contratos de parceria**

E a frase que resume o modelo:

> *"consider self-hosted as the **Business plan without any software
> limitations** and no paid tier."*

Traduzindo para o nosso plano: **o fechado é (a) cobrança e (b) o que não pode
ser hospedado** — por limite legal, por contrato ou por IA de terceiro. Tudo o
mais que roda na máquina do usuário é completo. É uma régua defensável e
verificável, e é melhor que "os recursos que eu quero cobrar".

Licença: **FSL-1.1-Apache-2.0** ("Functional Source License, Version 1.1, Apache
2.0 Future License" —
[fonte](https://raw.githubusercontent.com/getsentry/sentry/master/LICENSE.md)).
A própria doc explica: *"Fair Source is **not under the OSI umbrella**, it becomes
literally open source under Apache 2.0 after **2 years**, and is practically open
source before that **except when you are a Sentry competitor**"*. Proíbe vender
self-hosted como oferta e proíbe uso por concorrente direto.

Dois detalhes operacionais reaproveitáveis: **telemetria opt-in** com beacon
desligável (`SENTRY_BEACON = False`) e **suporte a air-gap**
(`SENTRY_AIR_GAP = True`, instalação sem rede) — o mesmo requisito que o nosso
`AutorizadorLocal` sem rede atende.

---

## 5. Os modelos de "repo separado" e "source available"

| Projeto | Achado |
|---|---|
| **Cal.com** | `calcom/cal.com` **redireciona** para **`calcom/cal.diy`**, **MIT**. O README diz: *"open source community edition… intended for users who want to self-host… **strictly recommended for personal, non-production use**"*, e manda uso comercial para o Cal.com. Modelo: edição comunitária permissiva, explícita e **não-para-produção**; o dinheiro está na hospedagem/enterprise. |
| **Plausible** | `plausible/analytics` é **AGPL-3.0** e a raiz **não tem `ee/`** (`config, lib, priv, test, tracker…`). `plausible/enterprise` retorna 404 — consistente com repo **privado** (não confirmado; 404 sem autenticação não distingue privado de inexistente). |
| **Metabase** | `enterprise/` **no repo público**, com `LICENSE.txt`: *"subject to the Metabase Commercial License… and **conditional on having a fully-paid-up license**"* e *"Access to files… does not constitute permission to use this code"*. |
| **Mattermost** | `server/enterprise/` no repo público sob **Mattermost Source Available License**: *"may only be used in production, if you… have agreed to, and are in compliance with, the Mattermost Terms of Service"*. O diretório contém `elasticsearch`, `message_export`, `metrics`… **e um `placeholder.go`** — o stub que permite ao build CE compilar sem o código EE. É o nosso `enterprise-stub`, em produção, há anos. |
| **PostHog** | `ee/` no repo público sob **PostHog Enterprise license** (mesmo padrão "só em produção com ToS"). |
| **n8n** | **Sustainable Use License** (fair-code). O `LICENSE.md` define a fronteira **por convenção de nome de arquivo**: *"Source code files that contain `.ee.` in their filename or `.ee` in their dirname are NOT licensed under the Sustainable Use License"*. E: *"Content of branches other than the main branch… are not licensed"*. |
| **Odoo** | Núcleo **LGPL-3.0**; o enterprise é `odoo/enterprise`, repo separado (o `LICENSE` do core é explícito sobre LGPLv3 + bibliotecas de terceiros com outras licenças). |
| **Supabase** | **Apache-2.0** no núcleo; o fechado é o serviço hospedado. |
| **Grafana** | **AGPL-3.0** (migrou em 2021); plugins enterprise à parte. |

---

## 6. Síntese: os quatro modelos e o preço de cada um

| Modelo | Código fechado oculto? | Custo de engenharia | Casos |
|---|---|---|---|
| **Pasta `ee/` no repo público** | ❌ **não** — é legível; a licença é que proíbe | **alto**: merge CE→EE, `prepend_mod`, registry de planos, pipeline FOSS separado (tudo isso é trabalho que o GitLab documenta) | GitLab, Metabase, Mattermost, PostHog, n8n |
| **Repo separado + artefato** | ✅ sim | médio (interface a manter) | **Overleaf**, Plausible, Odoo, **Cal.com** |
| **Serviço hospedado + tudo aberto** | ✅ (não há o que esconder) | baixo | Sentry (quase), Supabase |
| **FSL / fair-code** | ✅ sim | baixo | Sentry, n8n |

**Conclusão para o meutemplate:** o modelo que escolhemos (§2 do
`PLANO-OPEN-CORE.md`: dois repos, contrato versionado) é o que **os dois casos
mais parecidos com o nosso** usam — Overleaf (AGPL, editor + compile farm, CLA,
sem `ee/`) e Plausible (AGPL, sem `ee/`). O modelo `ee/` é o mais comum, mas é o
que traz dívida de engenharia auto-declarada — e, no nosso caso, é
**incompatível com o requisito** de o código de cobrança não ficar disponível.

---

## 7. O que aplicar no plano (mudanças concretas)

### 7.1 Adotar agora

1. **A régua do Sentry para a fronteira.** Trocar a justificativa "é o que dá
   dinheiro" por **"é cobrança, ou é o que não pode ser hospedado"** — limite
   legal, contrato de terceiro, IA de fornecedor fechado, custo que só existe em
   nuvem. É defensável e evita paywall de funcionalidade (§1 do plano já aponta
   para isso; isto dá o critério).
2. **Auditoria de licenças de dependência no CI** (License Finder ou
   equivalente) **+ auditoria manual obrigatória do `vendor/`**. O GitLab
   documenta que a ferramenta não vê código vendorizado — e temos cinco
   bibliotecas copiadas à mão (`mathlive`, `nuwell-plot`, `sortable`, `cola`,
   `bergamot`). Com AGPL, isso é pré-requisito do primeiro push público.
3. **Sandbox de compilação como o recurso premium de estreia (Fase 3), com a
   fronteira explicada como segurança, não como conveniência.** É o que o
   Overleaf faz, e é o item em que a nossa lista de workers coincide com a
   deles. Container efêmero por compilação + limite de tempo + sem shell escape
   + fila com relatório de carga (o desenho do CLSI: porta de API, porta de
   carga, porta de controle).
4. **Air-gap e ausência de rede como requisito de primeira classe** — Sentry
   documenta `SENTRY_AIR_GAP`; o nosso `AutorizadorLocal` já assume isso, mas
   vale virar critério de aceite explícito do Fase 1.
5. **Telemetria opt-in, desligável, e nunca por padrão.** Sentry usa um beacon
   explícito. Para um produto acadêmico, "sem telemetria por padrão" é argumento
   comercial, não só ética.

### 7.2 Manter o que já decidimos (agora com evidência)

| Decisão nossa | Corroboração |
|---|---|
| Dois repos, não `ee/` | Overleaf não tem `ee/`; Plausible não tem `ee/` |
| AGPL-3.0 | Overleaf, Plausible, Grafana, Metabase (todos AGPL) |
| **CLA** | Overleaf exige CLA com formulário, sob AGPL + Server Pro fechado |
| Capacidade, nunca nome de plano, no aberto | GitLab tem registry central, mas **com planos embutidos** — só é possível porque o `ee/` é do mesmo dono. O nosso controle é privado, então o aberto só pode ver nomes de capacidade |
| `build-self-host` como *required check* | GitLab roda pipeline "as-if-FOSS" e usa `FOSS_ONLY` justamente para provar o build CE |
| `enterprise-stub` para os slots vazios | Mattermost tem `placeholder.go` no `server/enterprise/` pelo mesmo motivo |

### 7.3 Evitar

- **FSL / fair-code / "source available"**: o usuário decidiu **open source**.
  FSL não é aprovado pela OSI (a própria Sentry diz) e o n8n licencia **por
  convenção de nome de arquivo**, o que é frágil e confuso.
- **`ee/` no repo público**: entrega legibilidade do código de cobrança e cobra
  em trabalho de merge.
- **Edição comunitária "não-para-produção"** (o caminho do Cal.com): é honesto,
  mas contraria o princípio nº 1 do nosso plano — *"qualquer aluno faz o TCC
  inteiro de graça"*, e a faculdade pode querer self-hostar de verdade.

---

## 8. Lacunas (não confirmado nesta sessão)

1. **Relicenciamentos polêmicos** (HashiCorp/BSL, Redis, MongoDB/SSPL, Elastic) e
   os forks (OpenTofu, Valkey): não consegui fonte primária com o `web_search`
   fora. É o material que mais embasaria o risco "relicenciar depois quebra a
   confiança da comunidade" — **retomar quando a busca voltar**.
2. **Como o Server Pro é distribuído e verificado** (imagem privada?
   `sharelatex/sharelatex` + chave de licença?). Só confirmei que o código dele
   **não** está no repo público e que a doc do recurso é `server-pro-only`.
3. **Se `plausible/enterprise` é privado ou inexistente** — 404 sem autenticação
   não distingue os dois.
4. **CLA do GitLab**: a página do handbook redirecionou para fora; só confirmei
   o CLA do **Overleaf** por fonte primária. (Para GitLab, a combinação
   CE=MIT + EE=restritivo só é juridicamente sustentável com CLA — mas isso é
   inferência minha, não fonte.)
