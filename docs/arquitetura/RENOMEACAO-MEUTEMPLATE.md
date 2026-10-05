# Renomeação para `meutemplate.com.br` — o que muda, o que não pode mudar

**Status:** plano; nada executado.
**Contexto:** o produto deixa de se chamar *Chimera Templates* e passa a operar
em **meutemplate.com.br**. Este documento separa o que é **marca** (renomeia à
vontade) do que é **contrato** (quebrar é perder dado ou documento).

---

## 1. O diagnóstico que muda tudo

O nome **"chimera" aparece 30 vezes** no repositório — e, fora de `testes/`
(ruído de caminhos absolutos em HTML gerado), apenas **4 arquivos**, todos de
documentação. **Não existe uma linha de código com "chimera".**

Já **"artbook" aparece 1311 vezes** — é o nome que está de fato embutido no
produto, porque o editor nasceu espelhando o `artbook.cls`.

| | Ocorrências | Natureza |
|---|---|---|
| `chimera` | 30 (4 reais) | **marca** — só em prosa |
| `artbook` | **1311** | mistura de marca, contrato de dados e contrato externo |

Ou seja: **renomear o projeto é fácil; o trabalho real é decidir o que fazer com
"artbook"** — e a resposta (§2, Camada C) é que a maior parte desses 1311 é
**nome de template, não marca**, e fica. O que resta são contrato de dado (que
migra) e contrato de deploy (que muda junto).

---

## 2. As três camadas

### Camada A — renomear livremente (marca, sem contrato)

| Item | De | Para |
|---|---|---|
| Título do `README.md` | `# Chimera Templates — editor de blocos do Artbook` | `# Meu Template — editor de TCC…` |
| `AGENTS.md`, docs de arquitetura | `chimera-*` | `meutemplate-*` |
| Serviços no Railway | `chimera-templates`, `chimera-sinalizador` | `meutemplate`, `meutemplate-sinalizador` |
| Repositório público | `chimera-templates` | `meutemplate` |
| Repositório privado | `chimera-cloud` | `meutemplate-enterprise` |
| Pacote npm do frontend | `artbook-frontend` | `meutemplate-frontend` |
| Escopo npm (novo) | — | `@meutemplate/motor`, `@meutemplate/capacidades`, … |
| Imagens (quando houver) | — | `ghcr.io/<org>/meutemplate-selfhost`, `meutemplate-enterprise`, `meutemplate-web-cloud` |

Nada aqui toca dado do usuário. É o grosso do "rebranding" e é barato.

### Camada B — renomear **exige migração** (contrato com o dado do usuário)

| Item | Onde | Se renomear sem cuidado |
|---|---|---|
| **Cabeçalho do `projeto.ndjson`** | `frontend/src/projeto.mts:29` — `FORMATO_NDJSON = 'artbook/ndjson/1'` | **todo projeto já salvo deixa de abrir** |
| **Chaves do `localStorage`** | 19 chaves/namespaces `artbook-*` (ver §3.1) | preferências, zoom, memória de página e **documentos em rascunho** somem |
| **Variáveis de ambiente** | `ARTBOOK_DATA_DIR`, `ARTBOOK_SIGNALING_WS_URL`, `ARTBOOK_ICE_SERVERS`, `ARTBOOK_FRONTEND_DIR` | deploy perde o caminho do volume e a URL de sinalização |
| **Nome do pacote npm** | `artbook-frontend` | é o app do **produto** (hospeda todos os templates), então vira `meutemplate-frontend` |

### Camada C — **não renomear**: são os templates, não a marca

O produto (**Meu Template**) é uma plataforma que hospeda **templates**. O
catálogo em `frontend/src/perfis/documento.mts` já tem três:

| `id` | `nome` | CSS | Composição |
|---|---|---|---|
| `artbook` (**padrão**) | Artbook | `css/artbook.css` | duas colunas |
| `tg-ita` | TG ITA | `css/academico.css` + `css/tg-ita.css` | uma coluna |
| `tcc-unip` | TCC UNIP | `css/academico.css` + `css/tcc-unip.css` | uma coluna |

"Artbook" não é dívida técnica nem marca antiga: é **o nome de um template** — e
o padrão do catálogo (`PERFIL_PADRAO = 'artbook'`). Tudo que carrega esse nome
pertence a ele, e fica:

| Item | Por quê |
|---|---|
| `id: 'artbook'` e `nome: 'Artbook'` (`documento.mts:37`) | identidade do template no catálogo e no `projeto.ndjson` |
| `PERFIL_PADRAO = 'artbook'` | o template padrão da plataforma |
| `css/artbook.css` | a folha de estilo **do template Artbook** |
| `referencia/artbook.cls` e `\documentclass{artbook}` (`exportar.ts:77`) | a classe LaTeX **do template Artbook**; é o contrato do `.tex` exportado e o `check-latex.py` compila contra ela |
| skills e fixtures com "artbook" no nome | operam o template, não o produto |

> **A regra geral:** o que é do **produto** usa o nome do produto (pacote npm,
> variáveis de ambiente, chaves de `localStorage`, o cabeçalho do arquivo de
> projeto). O que é de um **template** mantém o nome do template.

---

## 3. Inventário do que está em jogo

### 3.1 `localStorage` — 19 chaves/namespaces

```
artbook-doc-v2            artbook-doc              artbook-projeto-atual
artbook-projetos          artbook-pasta-local      artbook-bancada-v1
artbook-leitura-v1        artbook-zoom-v1          artbook-diagnosticos-v1
artbook-pretextuais-empilhados-v1                    artbook-figuras
artbook-midia             artbook-p2p              artbook-cola
artbook-cola-salas        artbook-versoes-         artbook-formato-
artbook-cli-
```

As três primeiras guardam **documentos**; `artbook-doc-v2` é o rascunho vivo.
Quatro são **namespaces dinâmicos** (`artbook-cola-<sala>`,
`artbook-versoes-<id>`, `artbook-cli-<x>`, `artbook-formato-<n>`) — o shim de
migração precisa tratar prefixo, não só chave exata.

> O padrão `artbook-` casa **25 vezes** no código, mas 6 são outra coisa: o nome
> do pacote npm (`artbook-frontend`), um caminho de diagnóstico em `/tmp`
> (`artbook-insercao-5200.jsonl`, no `vite.config.js`), um fragmento solto e
> nomes de classe no bundle. Contar o grep cru como "chaves" superestima o
> problema.

### 3.2 Variáveis de ambiente — 4 reais + 4 ainda no papel

**Já existem em código** (contagem de ocorrências):

```
ARTBOOK_ICE_SERVERS (5)   ARTBOOK_DATA_DIR (4)
ARTBOOK_SIGNALING_WS_URL (3)   ARTBOOK_FRONTEND_DIR (2)
```

**Só existem em plano, ainda não escritas** — é aqui que o prefixo definitivo
sai de graça, porque não há nada para migrar:

| Variável proposta | Onde |
|---|---|
| `ARTBOOK_CLOUD_UI`, `ARTBOOK_CLOUD_URL`, `ARTBOOK_MODE` | `PLANO-OPEN-CORE.md` |
| `ARTBOOK_ADMIN_EMAILS` | `docs/privado/PLANO-GERENCIAMENTO-USUARIOS.md` |

> `VITE_USE_MOCK_BACKEND` e `VITE_BACKEND_URL` **não entram**: o prefixo `VITE_`
> é imposto pelo Vite, não é escolha de marca.

---

## 4. Política recomendada, item por item

### 4.1 `projeto.ndjson` — escrever o novo, **ler os dois**

```ts
export const FORMATO_NDJSON = 'meutemplate/ndjson/1';
// arquivos anteriores continuam abrindo para sempre (custo: uma linha)
const FORMATOS_ACEITOS = ['meutemplate/ndjson/1', 'artbook/ndjson/1'];
```

Ler os dois é obrigatório, não opcional: o `.ndjson` é o **arquivo do usuário**
— a proposta do produto é justamente que ele sobreviva fora do editor. Um
arquivo salvo ontem não pode virar lixo.

O motivo de trocar **não é a marca**, é o modelo: `artbook/ndjson/1` é o formato
do **projeto**, e um projeto pode estar no template TG ITA ou TCC UNIP e ainda
assim carregar o nome de um terceiro template no cabeçalho. Nomear o formato da
plataforma com o nome de um dos seus templates é o mesmo erro de antes, só que
invertido.

> **A alternativa honesta é não mexer.** Zero risco, zero trabalho — e o
> cabeçalho continua sendo um identificador interno que ninguém lê. Se preferir
> não abrir a exceção, deixe `artbook/ndjson/1` como está e risque o passo 2 da
> §6. É a única mudança deste plano que é *correção de modelo*, não necessidade.

### 4.2 `localStorage` — **migrar agora**, com shim de uma versão

A janela é agora: o repo ainda não é público, então não há base de usuários a
quebrar. Migrar depois custa a mesma coisa e arrisca documento de terceiro.

```ts
// boot: copia artbook-* → meutemplate-* e mantém o original
for (const chave of Object.keys(localStorage))
  if (chave.startsWith('artbook-'))
    localStorage.setItem('meutemplate-' + chave.slice(8), localStorage.getItem(chave));
```

O shim fica **uma versão** e sai. Alternativa (defensável, mas pior a longo
prazo): manter o prefixo `artbook-` para sempre como namespace legado, como o VS
Code faz com `vscode-*` — zero risco, porém namespace misto e eterno.

### 4.3 Variáveis de ambiente — decidir **antes** de escrever `ARTBOOK_CLOUD_*`

As quatro propostas (`ARTBOOK_CLOUD_UI`, `ARTBOOK_CLOUD_URL`, `ARTBOOK_MODE`,
`ARTBOOK_ADMIN_EMAILS`) ainda **não existem em código** — estão só nos planos.
Elas devem nascer já com o prefixo definitivo (`MEUTEMPLATE_ENTERPRISE_UI`,
`MEUTEMPLATE_ENTERPRISE_URL`, `MEUTEMPLATE_MODE`, `MEUTEMPLATE_ADMIN_EMAILS`).
Definir o prefixo depois seria renomear contrato de deploy duas vezes, de graça.

Para as quatro que já rodam, o rename tem de ser **atômico com o Railway**:

1. o código passa a ler `MEUTEMPLATE_X` **com fallback** para `ARTBOOK_X`;
2. as variáveis do Railway são atualizadas;
3. o fallback é removido numa release seguinte.

Sem o passo 1, o intervalo entre o deploy do código e o ajuste do painel derruba
o volume (`ARTBOOK_DATA_DIR`) ou a sinalização (`ARTBOOK_SIGNALING_WS_URL`) —
falha silenciosa, que é o pior tipo.

### 4.4 Perfil de documento — não é renomeação, é o template

```ts
{ id: 'artbook', versao: 1, nome: 'Artbook', css: ['css/artbook.css'], … }
```

**Os três campos ficam.** `id` e `nome` são a identidade do **template Artbook**
(Camada C), e `css` aponta para a folha de estilo dele. Trocar o `id` obrigaria a
migrar todo projeto salvo — porque ele é gravado no `projeto.ndjson` — para ganho
zero: o `id` não aparece para ninguém.

O que a renomeação muda aqui é **outra coisa**, e é estrutural: os perfis viram
pacotes (`packages/templates/<id>/`, ver `PLANO-OPEN-CORE.md` §5.7). É para lá
que `pretextuais-ita.mts`, `cursos-unip.mts` e `css/tg-ita.css` vão — cada
template com o seu, e o `css/academico.css` na base compartilhada de
`tg-ita` e `tcc-unip`.

### 4.5 Serviços no Railway — renomear tem custo de coordenação

O nome do serviço é o que o CLI usa: `railway up -s chimera-templates`. Renomear
exige atualizar, no mesmo passo: o nome no painel, `AGENTS.md:18` e
`docs/arquitetura/COLABORACAO-FLUXO-E-PENDENCIAS.md:160-173`. **Não** renomeie os
dois serviços em momentos diferentes: o `abrir.sh` e o deploy dependem de qual
deles é o alvo.

---

## 5. O menu de formato é o catálogo de templates

*Documento → Formato da página* lista **Artbook × TG ITA × TCC UNIP** — os três
templates do catálogo. Eles não são marcas: são **produtos dentro do produto**, e
é isso que dá sentido ao nome `meutemplate.com.br`.

Consequência para a renomeação: **nada a fazer**. O rótulo "Artbook" descreve a
aparência de um template e continua correto com o produto chamado Meu Template —
como o Canva tem templates com nomes próprios.

Consequência para o **open core** (registrada no `PLANO-OPEN-CORE.md` §5.7): se o
negócio é "meu template", o template é a unidade de primeira classe — e o
catálogo precisa ser um **ponto de extensão**, não uma lista fixa de três. O
código já está desenhado para isso: `criarCatalogoPerfis()` valida uma lista
externa (id com slug, CSS sem `..`, duplicata rejeitada, versão conferida), em
vez de embutir os perfis.

---

## 6. Ordem de execução

O que é atômico **precisa** ser feito junto; o resto pode ir em commits
separados.

1. **Camada A inteira** (docs, README, npm, repos) — um commit, sem risco.
2. **`FORMATO_NDJSON` + aceitar os dois** — um commit; adicionar o teste que
   abre um arquivo `artbook/ndjson/1` de fixture.
3. **Prefixo de ambiente definitivo** (`MEUTEMPLATE_*`) **antes** de escrever
   `MEUTEMPLATE_ENTERPRISE_UI`/`MEUTEMPLATE_ENTERPRISE_URL` no `vite.config.js`.
4. **Rename das variáveis no Railway + fallback no código** — mesmo dia.
5. **Shim do `localStorage`** — um commit, removido uma versão depois.
6. **Serviços do Railway** — painel + `AGENTS.md` + `COLABORACAO-FLUXO-E-PENDENCIAS.md`
   no mesmo passo.
7. `meutemplate-frontend` no `package.json`.

O que **não** entra em nenhum passo: `referencia/artbook.cls`,
`\documentclass{artbook}`, `css/artbook.css`, o `id: 'artbook'` do perfil e o
rótulo do formato.

---

## 7. Aviso sobre a marca (não é jurídico, é estratégico)

`meutemplate.com.br` é **descritivo**: "meu template" descreve exatamente o que o
produto é. Isso traz três consequências para o plano de open core:

1. **Marca registrada fraca.** Marca descritiva tem proteção estreita e difícil
   de defender — justamente o mecanismo que o `PLANO-OPEN-CORE.md` §7.3 usa para
   impedir que um fork hospedado se apresente como oficial. Um nome descritivo
   não sustenta essa função.
2. **Colisão provável.** "Template" é saturado; a confusão com concorrentes
   (Mettzer e afins) é fácil, e a busca orgânica fica disputada.
3. **`.br` limita o alcance.** Coerente com o foco em TCC/ABNT no Brasil —
   mas um domínio `.com` é necessário se o produto for além.

Sugestão: usar `meutemplate.com.br` como **domínio e produto** (é claro e
memorável para o público brasileiro) e escolher um **nome distintivo** para ser
a marca registrada e o nome do repositório — a marca que o `TRADEMARK.md` vai
proteger. Os dois não precisam ser a mesma palavra.
