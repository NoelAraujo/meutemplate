# Plano de gerenciamento de usuários do Artbook

**Status:** plano de integração; nenhuma parte do backend de usuários da loteria
foi portada.

## Objetivo

Usar o projeto `Documents/calculos_lotericos-main` como referência para planejar
contas reais e uma tela administrativa no Artbook. O escopo inclui cadastro,
autenticação, sessões e controle administrativo de contas. A edição local e as
salas de colaboração/voz continuam funcionando sem exigir login.

Este plano registra padrões e comportamentos a adaptar. Não propõe copiar o
site, a interface React/Next, as rotas de pagamento nem o backend da loteria.

## O que foi encontrado na referência

O fluxo de usuários está distribuído por duas camadas: a interface Next em
`app/admin/users/page.tsx` e `components/admin/users-table.tsx`, e as APIs do
backend Python em `backend/app/auth.py`, `backend/app/routes/account.py` e
`backend/app/routes/admin.py`. Há também uma implementação anterior em Julia;
ela duplica responsabilidades e não deve ser portada junto com a camada Python.

Os comportamentos reutilizáveis são:

- cadastro e login por e-mail, sessão persistente e consulta da sessão atual;
- atualização do perfil, troca e recuperação de senha;
- listagem e revogação de sessões do próprio usuário;
- painel administrativo com busca, paginação, situação da conta, suspensão e
  reativação;
- suspensão com motivo, invalidação das sessões e registro de auditoria;
- consulta do histórico de atividade de uma conta;
- recuperação de senha com token de uso único e prazo de validade;
- configuração de administradores por e-mail (`ADMIN_EMAILS`), em vez de
  permitir que um cadastro escolha a própria função.

A referência também oferece 2FA por TOTP, códigos de recuperação, e-mail,
assinaturas, pagamentos, cupons, notas administrativas e dados de uso do
domínio de loteria. 2FA é um bom passo posterior. Cobrança, loterias, promoções,
limites de simulação e o painel financeiro não pertencem ao Artbook.

O `password_hash` da camada Python da loteria usa SHA-256 simples para manter
compatibilidade com contas antigas da implementação Julia. Essa decisão de
compatibilidade não deve ser copiada para contas novas do Artbook. O Artbook
precisa começar com hashing de senha resistente a tentativa offline, com salt
individual e parâmetros versionados, além de comparação em tempo constante.

## Diagnóstico do Artbook

- `backend/serve.py` é um servidor Python da biblioteca padrão que serve os
  arquivos e implementa projetos e imagens. Ainda não há persistência nem rotas
  reais de conta.
- `frontend/svelte/src/services/authService.js` simula login e cadastro, cria
  `mock-jwt-*` e grava a sessão em `localStorage`. Esses dados não autenticam
  ninguém no servidor.
- `ModalAuth.svelte` e `ModalConta.svelte` já dão à interface um ponto de partida,
  mas perfil, plano e uso ainda têm trechos simulados.
- O Vite já encaminha `/api/*` ao servidor Python em `127.0.0.1:8765`, então a
  autenticação pode usar a mesma origem vista pelo navegador em `:5200`.
- Os projetos atuais ficam em diretórios compartilhados em `projetos/`; eles não
  têm proprietário nem fronteira de acesso por conta. Criar uma conta, por si
  só, não tornará os documentos privados nem sincronizados entre dispositivos.
- O checkout do Artbook ainda é demonstrativo. O navegador não deve conseguir
  conceder plano Pro, função administrativa ou qualquer permissão alterando o
  estado local.

## Escopo recomendado

### Primeira entrega: identidade e segurança de conta

1. Adicionar um módulo de usuários ao backend existente e um banco SQLite
   separado em `ARTBOOK_DATA_DIR`, com migração de esquema versionada. Tabelas
   iniciais: `users`, `sessions`, `password_reset_tokens`, `login_attempts` e
   `audit_logs`.
2. Normalizar e-mail antes da unicidade e da autenticação. Validar nome e senha
   no servidor. Não armazenar senha, token de sessão ou token de recuperação em
   texto aberto.
3. Implementar hashing moderno de senha com salt e custo versionado. Planejar
   uma migração transparente do formato se o algoritmo precisar mudar no
   futuro.
4. Criar sessões aleatórias, limitadas por prazo, guardando no banco apenas o
   hash do token. Entregar o token em cookie `HttpOnly`, `SameSite=Lax` e
   `Secure` quando a origem for HTTPS. Validar `Origin` nas operações que
   alteram estado e invalidar sessões no logout, suspensão e recuperação de
   senha.
5. Adicionar limitação de tentativas de login e respostas que não revelem se um
   e-mail existe. Registrar eventos de segurança sem gravar senhas, tokens ou
   conteúdo dos documentos.
6. Expor contratos para cadastro, login, logout, sessão atual, perfil, troca de
   senha, listagem/revogação de sessões e recuperação de senha. A recuperação
   envia mensagem genérica; link direto/token de desenvolvimento só pode ser
   habilitado em ambiente local. Em produção fica desabilitada até haver um
   provedor de e-mail configurado.

### Segunda entrega: administração de contas

1. Definir administradores com `ARTBOOK_ADMIN_EMAILS`, lista explícita de
   e-mails normalizados. Não promover automaticamente o primeiro usuário e não
   confiar num `is_admin` vindo do navegador.
2. Proteger cada rota administrativa no backend, ainda que a interface esconda
   os controles para não administradores.
3. Criar API de contagem e listagem com busca por nome/e-mail, paginação,
   situação da conta e quantidade de sessões ativas.
4. Criar suspensão e reativação com motivo e autor registrados. Suspender
   invalida imediatamente todas as sessões. Impedir a suspensão acidental do
   próprio administrador ou de contas administrativas configuradas.
5. Expor histórico de auditoria da conta e uma tela administrativa Svelte com
   busca, paginação, ações e confirmação visível do resultado.
6. Não portar edição de planos, preço, limite, notas de cobrança, reembolsos ou
   envio administrativo de e-mail até esses conceitos existirem no produto
   Artbook e houver regras próprias para eles.

### Terceira entrega: interface de conta e recursos posteriores

1. Trocar o `AuthService` simulado por chamadas à API e restaurar a sessão pelo
   cookie. Remover as credenciais e o usuário simulado de `localStorage`.
2. Adaptar os modais existentes para cadastro, login, perfil, troca de senha e
   sessões. Adicionar entrada para a tela de administração apenas a quem for
   administrador.
3. Manter edição, exportação local, colaboração e voz anônimas. A conta só
   identifica o usuário nos recursos de servidor que forem habilitados no
   futuro.
4. Integrar recuperação por e-mail quando houver serviço de envio e domínio
   configurados. Depois disso, avaliar TOTP e códigos de recuperação, inspirados
   na referência, como melhoria opcional de segurança.
5. Planejar separadamente a propriedade de projetos, sincronização em nuvem e
   exclusão de conta. Isso exige definir migração dos diretórios atuais,
   compartilhamento colaborativo, retenção e remoção de dados antes de prometer
   privacidade por usuário.

## Contratos HTTP propostos

Os nomes podem ser harmonizados com as rotas atuais ao implementar; manter os
erros no formato usado pelo Artbook (`{"erro": "..."}`).

| Método e rota | Acesso | Resultado |
|---|---|---|
| `POST /api/auth/register` | público | Cria conta e inicia sessão |
| `POST /api/auth/login` | público | Autentica e inicia sessão |
| `POST /api/auth/logout` | sessão | Revoga a sessão atual e limpa o cookie |
| `GET /api/auth/session` | público | Informa se há sessão e devolve perfil mínimo |
| `GET /api/auth/me` | sessão | Devolve perfil e situação atuais do servidor |
| `PATCH /api/auth/me` | sessão | Atualiza campos permitidos do próprio perfil |
| `POST /api/auth/change-password` | sessão | Confere senha atual, troca e revoga sessões antigas |
| `GET /api/auth/sessions` | sessão | Lista sessões próprias sem expor tokens |
| `DELETE /api/auth/sessions/{id}` | sessão | Revoga uma sessão própria |
| `POST /api/auth/sessions/revoke-others` | sessão | Revoga sessões próprias exceto a atual |
| `POST /api/auth/forgot-password` | público | Solicita recuperação sem confirmar existência do e-mail |
| `POST /api/auth/reset-password` | token temporário | Troca a senha uma única vez e revoga sessões |
| `GET /api/admin/users` | administrador | Pesquisa e pagina contas |
| `GET /api/admin/users/count` | administrador | Devolve totais de contas ativas e suspensas |
| `POST /api/admin/users/{id}/suspend` | administrador | Suspende, registra motivo e revoga sessões |
| `POST /api/admin/users/{id}/activate` | administrador | Reativa e registra auditoria |
| `GET /api/admin/users/{id}/activity` | administrador | Devolve eventos de auditoria daquela conta |

## Validação e critérios de aceite

- Testes com SQLite temporário cobrem cadastro duplicado com variação de
  maiúsculas, senha nunca devolvida, hash com salt, login correto/incorreto,
  limitação de tentativas e expiração de sessão.
- Testes HTTP verificam `HttpOnly`, `SameSite`, `Secure` em HTTPS, limpeza do
  cookie, bloqueio sem sessão, bloqueio de não administrador e escopo de cada
  usuário nas rotas de conta.
- Recuperação de senha usa token armazenado como hash, expira, só funciona uma
  vez e invalida as sessões antigas; respostas não permitem enumerar e-mails.
- Suspender uma conta invalida suas sessões imediatamente e deixa ator, alvo,
  ação, data e motivo na auditoria. Reativar permite novo login.
- O navegador consegue registrar, fazer login, recarregar a página mantendo a
  sessão, sair e ver o painel administrativo somente quando autorizado.
- Usuário anônimo ainda consegue abrir e editar o editor e entrar em colaboração
  e chamada de voz.
- A validação deixa explícito que os projetos em diretórios compartilhados ainda
  não têm isolamento por conta; nenhuma tela deve apresentá-los como privados.

## Referências exploradas

- Loteria: `app/admin/users/page.tsx`,
  `components/admin/users-table.tsx`, `backend/app/auth.py`,
  `backend/app/routes/account.py`, `backend/app/routes/admin.py`,
  `backend/app/helpers.py` e `backend/app/config.py`.
- Artbook: `backend/serve.py`, `frontend/vite.config.js`,
  `frontend/svelte/src/services/authService.js`,
  `frontend/svelte/src/stores/authStore.svelte.js`,
  `frontend/svelte/src/componentes/ModalAuth.svelte` e
  `frontend/svelte/src/componentes/ModalConta.svelte`.
