# Plano de Separação de Código: Frontend e Backend
## Com Arquitetura Freemium (Zero-Login para Uso Gratuito e VOIP + Contas para Pagantes)

Este documento estabelece a estratégia técnica, arquitetural e operacional para separar as responsabilidades de **Frontend** (cliente de edição, renderização e interface) e **Backend** (serviços de persistência, empacotamento LaTeX, gestão de mídia, sinalização em tempo real, contas de usuário e pagamentos) dentro do projeto `web/`.

> [!IMPORTANT]
> **Diretriz de Projeto (Fase Preliminar de Testes):**
> Antes de executar a separação física de diretórios ou refatoração estrutural de Frontend e Backend, **serão realizados testes empíricos adicionais** (benchmarks de renderização de componentes Svelte vs. Vanilla JS, testes de consumo de memória sob carga contínua, validação de latência do VOIP WebRTC e simulação de contratos de API). Nenhuma migração de pastas ocorrerá antes da conclusão e aprovação dessa bateria de testes.

---

## 1. Diagnóstico da Arquitetura Atual

Atualmente, o diretório `web/` opera como um monólito local fortemente acoplado ao sistema de arquivos do computador e ao diretório pai do repositório (`exemplo_default/`).

```
                    ┌────────────────────────────────────────────────────────┐
                    │                      web/ (Monólito)                   │
                    │                                                        │
                    │   ┌─────────────────────┐   ┌──────────────────────┐   │
                    │   │  Frontend (Cliente) │   │   Backend (Servidor) │   │
                    │   │                     │   │                      │   │
                    │   │  • index.html       │   │  • serve.py          │   │
                    │   │  • src/ (ESM)       │   │  • projeto_ndjson.py │   │
                    │   │  • css/             │   │  • cola/sinalizador  │   │
                    │   │  • fonts/           │   │  • porta.sh          │   │
                    │   │  • vendor/          │   │                      │   │
                    │   └──────────┬──────────┘   └──────────┬───────────┘   │
                    │              │                         │               │
                    │              └───────► /api/* ◄────────┘               │
                    │                   (mesma porta 8765)                   │
                    └───────────────────────────┬────────────────────────────┘
                                                │
                 ┌──────────────────────────────┴──────────────────────────────┐
                 ▼ Fallback para filesystem pai                                ▼
        ../artbook.cls                     ../fonts/                     ../imagens/
```

### 1.1. Pontos de Acoplamento Críticos Identificados

1. **Servidor Híbrido de Estáticos e API (`serve.py`)**:
   - O processo Python instancia um `ThreadingHTTPServer` derivado de `SimpleHTTPRequestHandler`.
   - Executa `os.chdir(ROOT)` apontando para a pasta `web/`.
   - Serve diretamente os arquivos estáticos da interface (`index.html`, scripts em `src/`, folhas de estilo em `css/`, binários WASM em `vendor/`) e intercepta caminhos iniciados por `/api/` no mesmo método (`do_GET`, `do_POST`, `do_PUT`, `do_DELETE`).

2. **Acoplamento com a Raiz do Repositório Pai (`PROJ`)**:
   - `serve.py` faz resolução de caminhos usando `ROOT.parent`:
     - Resolução de fontes e imagens no método `translate_path`.
     - Coleta do arquivo `artbook.cls` e de fontes `.otf` na exportação de pacotes LaTeX (`/api/exportar`).
     - Destino de imagens temporárias (`IMAGENS_SEM_PROJETO = PROJ / 'imagens'`).
   - Isso impede que o frontend ou o backend sejam executados ou conteinerizados fora da estrutura de diretórios do repositório pai.

3. **Chamadas de API Espalhadas no Frontend**:
   - As chamadas HTTP estão dispersas no código do cliente sem um serviço centralizado ou cliente HTTP parametrizável:
     - `src/ui/persistencia.mjs`: gerencia `/api/projetos`, `/api/projetos/{id}`, `/api/exportar`, `/api/status`, `/api/imagens/orfas`, `/api/imagens/limpar-orfas`.
     - `src/app.js`: realiza chamada direta `fetch('/api/imagens')` para upload de imagens arrastadas/coladas.
   - Todas as requisições utilizam caminhos relativos absolutos (`/api/...`), assumindo estritamente que a API reside na mesma origem (`origin`) do frontend.

4. **Multiplicidade de Runtimes no Backend**:
   - A persistência REST e o empacotamento LaTeX rodam em **Python 3**.
   - A sinalização WebRTC para edição colaborativa e voz (`sinalizador.mjs`) roda em **Node.js** (porta 8766).
   - O script `abrir.sh` orquestra ambos em segundo plano.

---

## 2. Modelo de Acesso e Monetização: Princípio Zero-Friction

O modelo do produto é estritamente **Freemium com Barreira Zero**:

```
               ┌────────────────────────────────────────────────────────┐
               │              VISITANTE / USUÁRIO NO EDITOR             │
               └───────────────────────────┬────────────────────────────┘
                                           │
                    Quer apenas usar?      │      Quer pagar/assinar?
             ┌─────────────────────────────┴─────────────────────────────┐
             ▼                                                           ▼
  ┌─────────────────────────────────────┐     ┌─────────────────────────────────────┐
  │         USO GRATUITO (FREE)         │     │         USO PAGO (PREMIUM)          │
  │                                     │     │                                     │
  │  • ZERO CADASTRO / ZERO LOGIN       │     │  • CONTA & LOGIN OBRIGATÓRIOS       │
  │  • Edição completa no navegador     │     │  • Checkout integrado (Stripe/Pix)  │
  │  • Salva localmente em disco        │     │  • Sincronização em nuvem           │
  │  • Exportação básica (.tex, .zip)   │     │  • Backup automático multi-device   │
  │  • Chamada VOIP / Áudio liberada    │     │  • Compilação TeX Live pesada       │
  │  • Colaboração em tempo real        │     │  • Histórico de faturas e recibos   │
  │  • Auditoria ABNT nativa            │     │  • Gestão de assinatura / cartões   │
  └─────────────────────────────────────┘     └─────────────────────────────────────┘
```

### 2.1. Regras do Uso Gratuito (Sem Login)
- **Nenhum login é exigido**: o usuário entra no site ou sobe o editor local e começa a escrever imediatamente.
- **Chamada VOIP e Colaboração WebRTC 100% livres**:
  - Para entrar ou criar uma sala de edição com chamada de voz (VOIP), **não se pede cadastro, e-mail nem login**.
  - A conexão com o sinalizador WebSocket (`sinalizador.mjs`) é aberta e utiliza identificador de sala e senha simétrica P2P.
  - O tráfego de áudio é peer-to-peer (via WebRTC DataChannel / MediaStream), sem retenção de dados pessoais no servidor.
- **Armazenamento Local**: os projetos são gravados localmente em NDJSON (`web/projetos/` ou via File System do navegador).

### 2.2. Por que Conta e Login são Obrigatórios Apenas para Pagantes?
1. **Vínculo Fiscal e Financeiro**: cobranças de cartão ou Pix e emissão de notas fiscais exigem identificação e e-mail do titular.
2. **Ciclo de Vida da Assinatura**: renovações, cancelamentos, webhooks de falha de pagamento e reembolsos precisam de um `user_id` persistente.
3. **Acesso Multi-Dispositivo**: o aluno que paga pelo plano Pro quer abrir seu documento do notebook pessoal no laboratório da universidade ou no desktop sem perder seus créditos ou licença.
4. **Segurança de Recursos de Nuvem**: serviços pesados de servidor (compilação remota TeX Live de 500 páginas, download de acervos) custam computação real e exigem autenticação rigorosa para evitar abusos.

---

## 3. Arquitetura Alvo

### 3.1. Visão Geral da Segregação

```
                                    ┌───────────────────────┐
                                    │    Navegador Web      │
                                    └───────────┬───────────┘
                                                │
       ┌────────────────────────────────────────┴────────────────────────────────────────┐
       │ Requisições HTTP / WS                                                           │
       ▼                                                                                 ▼
┌─────────────────────────────┐                                           ┌─────────────────────────────┐
│     FRONTEND (Cliente)      │                                           │      BACKEND (Serviços)     │
│  Porta Dev: 5173 ou 8765    │                                           │                             │
│                             │           HTTP REST (Público)             │  ┌───────────────────────┐  │
│  • Interface / Editor       ├──────────────────────────────────────────►│  │     Rotas Públicas    │  │
│  • Motor de Paginação       │  (Status, Projetos Locais, Imagens)       │  │ • /api/status         │  │
│  • Módulo VOIP WebRTC       │                                           │  │ • /api/projetos       │  │
│                             │           HTTP REST (Autenticado)         │  │ • /api/imagens        │  │
│  • authService.js           ├──────────────────────────────────────────►│  └───────────────────────┘  │
│    (Estado de Login)        │  (Bearer JWT: Checkout, Nuvem, Perfil)    │  ┌───────────────────────┐  │
│  • paymentService.js        │                                           │  │  Rotas Auth / Pagto   │  │
│    (Stripe / Pix Modal)     │                                           │  │ • /api/auth/*         │  │
│                             │                                           │  │ • /api/pagamentos/*   │  │
│                             │                                           │  │ • /api/cloud/*        │  │
│                             │                                           │  └───────────┬───────────┘  │
│                             │                                           │              │              │
│                             │           WebSocket (Livre de Login)      │              ▼              │
│  • cola/sala.js             ├───────────────────────────────────────────┼──┐   ┌───────────────────┐  │
│    (Yjs + Áudio VOIP P2P)   │  (Sinalização aberta via sala/tópico)     │  │   │  Banco de Dados   │  │
│                             │                                           │  │   │  (SQLite/Postgres)│  │
│                             │                                           │  │   │  Usuários/Planos  │  │
│                             │                                           │  │   └───────────────────┘  │
│                             │                                           │  │                          │
│                             │                                           │  │   ┌───────────────────┐  │
└─────────────────────────────┘                                           │  └──►│   Sinalizador WS  │  │
                                                                          │      │  (VOIP/Yjs - Node)│  │
                                                                          │      │   Porta: 8766     │  │
                                                                          │      └───────────────────┘  │
                                                                          └─────────────────────────────┘
```

---

## 4. Nova Estrutura de Diretórios Proposta

```
web/
├── docs/                               # Documentação e checklists técnicos
│   ├── PLANO-SEPARACAO-FRONTEND-BACKEND.md
│   └── ...
│
├── frontend/                           # CLIENTE WEB (100% estático / SPA ESM)
│   ├── index.html                      # Ponto de entrada HTML
│   ├── css/                            # Folhas de estilo (artbook.css, ui.css, etc.)
│   ├── fonts/                          # Fontes TeX Gyre Heros versionadas
│   ├── vendor/                         # MathLive, Bergamot, KaTeX, Yjs
│   └── src/                            # Código-fonte ESM da aplicação cliente
│       ├── app.js                      # Inicialização da interface
│       ├── services/                   # Camada de serviços e comunicação externa
│       │   ├── config.js               # URLs base e flags de ambiente
│       │   ├── apiClient.js            # Cliente HTTP com injeção condicional de Token
│       │   ├── projetoService.js       # Operações de CRUD de projeto e imagens
│       │   ├── authService.js          # [NOVO] Gestão de sessão (login/logout/token)
│       │   └── paymentService.js       # [NOVO] Integração de checkout e assinaturas
│       ├── blocks/                     # Registro e renderizadores de blocos
│       ├── ui/                         # Componentes de interface e diálogos
│       │   ├── auth-modal.mjs          # [NOVO] Modal de Login/Cadastro sob demanda
│       │   ├── plano-upgrade-modal.mjs # [NOVO] Modal de planos e checkout
│       │   ├── user-badge.mjs          # [NOVO] Indicador de conta (Grátis vs Pro)
│       │   └── persistencia.mjs        # Persistência de projetos
│       ├── cola/                       # Colaboração em tempo real e VOIP (Sem login)
│       │   ├── sala.js                 # Gerenciador da sala de áudio/edição
│       │   └── voz/                    # Captura de microfone e streams WebRTC
│       └── paginar.js                  # Motor de diagramação de páginas
│
├── backend/                            # SERVIÇOS E APIS
│   ├── api/                            # Servidor HTTP / REST
│   │   ├── serve_api.py                # Entrada principal do servidor REST
│   │   ├── rotas/                      # Módulos segregados de rotas
│   │   │   ├── __init__.py
│   │   │   ├── status.py               # GET /api/status (público)
│   │   │   ├── projetos.py             # /api/projetos (público / local)
│   │   │   ├── imagens.py              # /api/imagens (público)
│   │   │   ├── exportar.py             # /api/exportar (público)
│   │   │   ├── auth.py                 # [NOVO] /api/auth (cadastro, login, me)
│   │   │   └── pagamentos.py           # [NOVO] /api/pagamentos (checkout, webhooks)
│   │   ├── middlewares/                # Middlewares HTTP
│   │   │   ├── cors.py                 # Suporte a CORS
│   │   │   └── auth_opcional.py        # Identifica usuário se token existir; senão anônimo
│   │   ├── servicos/                   # Regras de negócio do backend
│   │   │   ├── storage.py              # Leitura/escrita atômica em disco
│   │   │   ├── ndjson.py               # Parser de projeto.ndjson
│   │   │   ├── empacotador_latex.py    # Montagem do pacote .zip
│   │   │   ├── usuarios.py             # [NOVO] CRUD de contas e hash de senhas
│   │   │   └── gateway_pagamento.py    # [NOVO] Integração Stripe / Asaas / Pix
│   │   ├── banco/                      # Camada de banco de dados
│   │   │   ├── db.py                   # Conexão (SQLite dev / PostgreSQL prod)
│   │   │   └── modelos.py              # Tabelas: Usuario, Assinatura, Fatura
│   │   └── config.py                   # Configurações via variáveis de ambiente
│   ├── realtime/                       # Servidor de colaboração e sinalização VOIP
│   │   ├── sinalizador.mjs             # Servidor WebSocket WebRTC (Acesso 100% público)
│   │   └── package.json
│   ├── storage/                        # Dados locais gerenciados pelo backend
│   │   ├── projetos/                   # Pastas com projeto.ndjson e imagens
│   │   ├── espera_imagens/             # Área de espera de imagens
│   │   └── templates_latex/            # artbook.cls e fontes para empacotamento
│   └── scripts/
│       └── porta.sh                    # Gestão de portas Linux
│
├── scripts/                            # Scripts de orquestração do projeto
│   ├── abrir.sh                        # Sobe frontend, backend e sinalizador
│   └── check.sh                        # Testes estáticos e de integração
└── testes/                             # Suíte de testes automatizados
```

---

## 5. Contrato de API (REST + WebSocket)

### 5.1. Rotas Públicas (Zero-Login / Acesso Livre)

Qualquer usuário anônimo tem acesso a estas rotas:

| Método | Rota | Cabeçalhos | Descrição |
|---|---|---|---|
| `GET` | `/api/status` | - | Status do servidor e verificação de saúde |
| `GET` | `/api/projetos` | - | Lista projetos locais em disco |
| `POST` | `/api/projetos?nome=...` | `Content-Type: application/x-ndjson` | Cria novo projeto local |
| `GET` | `/api/projetos/{id}` | - | Carrega arquivo `projeto.ndjson` |
| `PUT` | `/api/projetos/{id}` | `If-Match: "..."` | Salva projeto com controle de revisão |
| `DELETE`| `/api/projetos/{id}` | - | Exclui projeto local |
| `POST` | `/api/projetos/{id}/renomear` | `Content-Type: application/json` | Renomeia projeto |
| `POST` | `/api/imagens` | `X-Artbook-Upload: 1` | Upload de imagem para o projeto atual |
| `GET` | `/api/imagens/orfas` | - | Lista imagens não utilizadas |
| `POST` | `/api/imagens/limpar-orfas`| `X-Artbook-Upload: 1` | Remove imagens não utilizadas |
| `POST` | `/api/exportar` | `Content-Type: application/json` | Gera pacote LaTeX básico em `.zip` |

### 5.2. Rotas de Autenticação e Conta de Usuário (Apenas para Pagantes)

| Método | Rota | Autenticação | Descrição | Payload / Resposta |
|---|---|---|---|---|
| `POST` | `/api/auth/registrar` | Pública | Cria conta antes ou durante o checkout | `{ email, senha, nome }` → `{ token, usuario }` |
| `POST` | `/api/auth/login` | Pública | Login com credenciais | `{ email, senha }` → `{ token, usuario }` |
| `GET` | `/api/auth/me` | `Bearer <token>` | Retorna dados do usuário e plano ativo | `{ id, email, plano: "pro", ativo: true }` |
| `POST` | `/api/auth/recuperar-senha` | Pública | Envia link de recuperação | `{ email }` → `{ ok: true }` |

### 5.3. Rotas de Pagamento e Assinatura

| Método | Rota | Autenticação | Descrição |
|---|---|---|---|
| `POST` | `/api/pagamentos/checkout` | `Bearer <token>` | Cria sessão de checkout (Stripe / Pix) com `user_id` anexado |
| `POST` | `/api/pagamentos/webhook` | Assinatura Gateway | Recebe confirmação de pagamento do gateway e ativa a assinatura |
| `GET` | `/api/pagamentos/portal` | `Bearer <token>` | Gera URL do Portal do Cliente para gerenciar cartão ou cancelamento |

### 5.4. WebSocket: Sinalizador de Colaboração e VOIP (Acesso 100% Livre)

- **URL**: `ws://127.0.0.1:8766` (ou `wss://sinalizador.dominio.com`)
- **Sem autenticação de usuário**: não exige token JWT nem sessão.
- **Isolamento de Salas**:
  - Mensagem `subscribe`: registra o cliente no tópico da sala (`sala-id`).
  - Troca de ofertas e respostas SDP/ICE (`announce`, `signal`).
  - Troca de áudio WebRTC: ocorre diretamente P2P entre os navegadores conectados na mesma sala.

---

## 6. Fluxo de Conversão: Do Anônimo ao Assinante Pagante

O usuário nunca é interrompido por uma tela de login enquanto faz seu trabalho normal. A solicitação de conta só surge no momento em que ele decide assinar um serviço premium:

```
[ Usuário utiliza o editor de graça ]
           │
           ▼
[ Clica em "Assinar Plano Pro" ou recurso em nuvem ]
           │
           ▼
[ Modal de Upgrade & Checkout ]
           │
     Já tem conta?
     ├── NÃO ──► [ Formulário simplificado: E-mail e Senha (ou Google OAuth) ]
     │                         │
     │                         ▼
     │              [ Conta criada no backend ]
     │                         │
     └── SIM ──► [ Informa login ]
                               │
                               ▼
        [ Inicia Checkout Stripe / Pix via /api/pagamentos/checkout ]
                               │
                               ▼
          [ Usuário conclui pagamento no Gateway ]
                               │
                               ▼
     [ Webhook notifica Backend -> Ativa plano "Pro" no banco de dados ]
                               │
                               ▼
  [ Frontend recebe confirmação e atualiza badge para "Pro" na barra superior ]
```

---

## 7. Modelagem do Banco de Dados (Usuários e Pagamentos)

Para os usuários pagantes, o backend utiliza um banco relacional leve (SQLite no desenvolvimento local ou PostgreSQL em produção):

```sql
-- Tabela de Usuários Pagantes
CREATE TABLE usuarios (
    id VARCHAR(36) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    senha_hash VARCHAR(255) NOT NULL,
    nome VARCHAR(100),
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de Assinaturas e Planos
CREATE TABLE assinaturas (
    id VARCHAR(36) PRIMARY KEY,
    usuario_id VARCHAR(36) REFERENCES usuarios(id) ON DELETE CASCADE,
    gateway VARCHAR(50) NOT NULL,            -- 'stripe', 'asaas', 'mercadopago'
    customer_id VARCHAR(100) NOT NULL,       -- ID do cliente no gateway
    subscription_id VARCHAR(100) UNIQUE,     -- ID da assinatura no gateway
    plano VARCHAR(50) NOT NULL,              -- 'pro_mensal', 'pro_anual', 'tcc_pass'
    status VARCHAR(50) NOT NULL,             -- 'active', 'past_due', 'canceled'
    expira_em TIMESTAMP,
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabela de Faturas e Pagamentos Avulsos (ex: Pix)
CREATE TABLE pagamentos (
    id VARCHAR(36) PRIMARY KEY,
    usuario_id VARCHAR(36) REFERENCES usuarios(id),
    valor_centavos INTEGER NOT NULL,
    moeda VARCHAR(3) DEFAULT 'BRL',
    metodo VARCHAR(50) NOT NULL,             -- 'pix', 'cartao'
    status VARCHAR(50) NOT NULL,             -- 'pago', 'pendente', 'falhou'
    gateway_pagamento_id VARCHAR(100),
    pago_em TIMESTAMP
);
```

---

## 8. Implementação no Frontend (`frontend/src/services/`)

### 8.1. `frontend/src/services/authService.js`

Controla a sessão local do usuário pagante. Se o usuário nunca fez login, o estado permanece `null` sem interferir em nenhuma funcionalidade:

```javascript
// frontend/src/services/authService.js
import { requisicao } from './apiClient.js';

const CHAVE_TOKEN = 'artbook_auth_token';
const CHAVE_USUARIO = 'artbook_user_data';

let usuarioAtual = JSON.parse(localStorage.getItem(CHAVE_USUARIO) || 'null');
let ouvintes = [];

export const authService = {
  getUsuario: () => usuarioAtual,
  estaLogado: () => !!usuarioAtual,
  eAssinantePro: () => usuarioAtual?.plano === 'pro' && usuarioAtual?.status === 'active',
  getToken: () => localStorage.getItem(CHAVE_TOKEN),

  async login(email, senha) {
    const res = await requisicao('/api/auth/login', {
      metodo: 'POST',
      corpo: { email, senha },
    });
    const dados = await res.json();
    this.definirSessao(dados.token, dados.usuario);
    return dados.usuario;
  },

  async registrar(email, senha, nome) {
    const res = await requisicao('/api/auth/registrar', {
      metodo: 'POST',
      corpo: { email, senha, nome },
    });
    const dados = await res.json();
    this.definirSessao(dados.token, dados.usuario);
    return dados.usuario;
  },

  logout() {
    localStorage.removeItem(CHAVE_TOKEN);
    localStorage.removeItem(CHAVE_USUARIO);
    usuarioAtual = null;
    this.notificar();
  },

  definirSessao(token, usuario) {
    localStorage.setItem(CHAVE_TOKEN, token);
    localStorage.setItem(CHAVE_USUARIO, JSON.stringify(usuario));
    usuarioAtual = usuario;
    this.notificar();
  },

  aoMudarEstado(callback) {
    ouvintes.push(callback);
    return () => { ouvintes = ouvintes.filter((cb) => cb !== callback); };
  },

  notificar() {
    for (const cb of ouvintes) cb(usuarioAtual);
  }
};
```

### 8.2. Injeção Transparente no `frontend/src/services/apiClient.js`

O cliente HTTP injeta o token JWT **apenas se ele existir**. Para usuários gratuitos, as requisições fluem limpas sem nenhum cabeçalho de autenticação:

```javascript
// frontend/src/services/apiClient.js
import { authService } from './authService.js';
import { CONFIG } from './config.js';

export async function requisicao(caminho, { metodo = 'GET', corpo, headers = {}, ndjson = false } = {}) {
  const url = `${CONFIG.API_BASE_URL}${caminho}`;
  const hdrs = { ...headers };

  // Injeta token automaticamente se o usuário for pagante e estiver autenticado
  const token = authService.getToken();
  if (token) {
    hdrs['Authorization'] = `Bearer ${token}`;
  }

  if (corpo !== undefined) {
    hdrs['Content-Type'] = ndjson ? 'application/x-ndjson' : 'application/json';
  }

  const resposta = await fetch(url, {
    method: metodo,
    headers: hdrs,
    body: corpo === undefined ? undefined : (ndjson ? corpo : JSON.stringify(corpo)),
  });

  return resposta;
}
```

---

## 9. Plano de Execução em Fases
```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   FASE 0     │     │   FASE 1     │     │   FASE 2     │     │   FASE 3     │     │   FASE 4     │     │   FASE 5     │
│ Testes e     │ ──► │ Abstração de │ ──► │ Modularização│ ──► │ Reorganização│ ──► │ Módulo de    │ ──► │ Testes e     │
│ Benchmarks   │     │  Serviços no │     │  do Backend  │     │ de Pastas    │     │ Auth, Contas │     │  CI / Smoke  │
│ Preliminares │     │   Frontend   │     │  em Python   │     │  Físicas     │     │ e Pagamentos │     │              │
└──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘
```

### Fase 0: Bateria Preliminar de Testes e Validação Empírica (EM ANDAMENTO)
- **Objetivo**: Garantir dados quantitativos de desempenho, memória e viabilidade antes de tocar na estrutura física dos arquivos.
- **Ações**:
  1. Execução de benchmarks comparativos de renderização e reatividade (Svelte vs. Vanilla JS) — *concluído em `web/testes/benchmark-svelte/`*.
  2. Testes de estresse de memória com documentos longos (50+ páginas e centenas de blocos simultâneos).
  3. Testes de latência de áudio do sinalizador WebRTC (VOIP anônimo P2P).
  4. Validação de contratos simulados de API para projetos, autenticação e checkout.

### Fase 1: Abstração de Serviços no Frontend
- Implementar `config.js`, `apiClient.js` e `projetoService.js`.
- Isolar todas as chamadas de rede de `src/ui/persistencia.mjs` e `src/app.js`.
- Manter o VOIP e a sinalização 100% livres de autenticação.

### Fase 2: Modularização e Desacoplamento do Backend
- Dividir `serve.py` em módulos de rotas (`rotas/status.py`, `rotas/projetos.py`, `rotas/imagens.py`, `rotas/exportar.py`).
- Implementar suporte nativo a CORS (`OPTIONS` + headers `Access-Control-*`).
- Tornar caminhos de storage e templates LaTeX configuráveis por variáveis de ambiente.

### Fase 3: Reorganização Física das Pastas
- Mover o código de cliente para `frontend/` e os serviços para `backend/`.
- Isolar templates LaTeX em `backend/storage/templates_latex/`.
- Atualizar scripts de desenvolvimento (`abrir.sh`) e verificação (`check.sh`).

### Fase 4: Módulo de Contas de Usuário e Pagamentos
- Implementar as tabelas `usuarios`, `assinaturas` e `pagamentos` via SQLite/SQLAlchemy.
- Criar rotas `/api/auth/*` para cadastro e login sob demanda.
- Integrar gateway de pagamento (Stripe / Pix) via `/api/pagamentos/*`.
- Adicionar componentes visuais no frontend: `auth-modal.mjs` e chip de usuário na barra superior.

### Fase 5: Testes Integrados e Validação
- Testar uso anônimo completo (criar documento, editar, salvar localmente, abrir chamada VOIP).
- Testar conversão para usuário pagante (abrir checkout, autenticar, simular webhook de pagamento e verificar ativação da assinatura).
- Rodar suíte automatizada de testes estáticos e funcionais.

---

## 10. Checklist de Conclusão e Critérios de Aceite

- [ ] **Zero-Login para Free**: Usuário sem cadastro edita, salva localmente e exporta sem ver tela de login.
- [ ] **VOIP Livre**: Chamadas de voz e colaboração WebRTC via `sinalizador.mjs` funcionam sem autenticação de usuário.
- [ ] **Login Condicional**: Tela de login/cadastro surge **apenas** quando o usuário clica em contratar um plano pago.
- [ ] **Integração de Pagamento**: Webhook processa confirmação de pagamento e vincula assinatura ao `usuario_id`.
- [ ] **Token Condicional**: O frontend só envia cabeçalho `Authorization` se houver usuário autenticado; chamadas anônimas continuam limpas.
- [ ] **Desacoplamento Físico**: Pastas `frontend/` e `backend/` totalmente separadas e com builds/execução independentes.
- [ ] **Suporte a CORS**: API responde com headers adequados permitindo origens cruzadas.
- [ ] **Preservação de Scripts**: `./web/abrir.sh` continua iniciando tudo com um único comando em modo de desenvolvimento local.
