# `docs/privado/` — material que **não** pertence ao repositório público

> **Este diretório não faz parte do produto aberto.** Ele existe aqui apenas
> como área de retenção enquanto os dois repositórios não foram separados: o
> destino dele é o repositório privado `meutemplate-cloud`.

## O que tem aqui

| Arquivo | Por que não é público |
|---|---|
| `PLANO-MONETIZACAO.md` | catálogo de **preços**, pacotes e custos de operação |
| `PLANO-GERENCIAMENTO-USUARIOS.md` | desenho de contas, sessões, auditoria e administração |

Os dois descrevem **como o dinheiro é feito** e **como as contas funcionam** —
exatamente a parte que o `PLANO-OPEN-CORE.md` §3.2 mantém fechada.

## A regra

1. **Nada aqui pode ser importado, citado ou referenciado por código.** Um
   comentário apontando para um arquivo daqui é um vazamento de contexto.
2. **Nada aqui pode entrar no histórico do git.** A verificação é:

   ```sh
   node scripts/verificar-fronteira.mjs --publicacao
   ```

   Ela não olha o disco: olha **o que está versionado** (`git ls-files`), que é o
   que seria publicado. O conteúdo deste diretório está no `.gitignore`
   (`docs/privado/*` com exceção para este README), então hoje ela **passa** — e
   passa a reprovar no instante em que alguém forçar o `git add` de um plano
   daqui para dentro.

   > **Por que ignorar, e não só apagar depois:** `git rm` não limpa o
   > **histórico**, e o histórico é publicado junto. Um arquivo que entrou no
   > histórico continua recuperável por qualquer pessoa que clone o repo — a
   > única saída seria reescrever o histórico (filter-repo/BFG). Ignorar agora
   > evita esse trabalho.

   Os arquivos **continuam no disco** e é isso que se quer: o destino deles é o
   repo privado. Enquanto ele não existir, este diretório é a única cópia —
   **faça backup antes de mexer**.

## Quando os repos forem separados

O conteúdo daqui **migra** para o repositório privado — a árvore de destino já
está desenhada no `PLANO-OPEN-CORE.md` §4.2 (`meutemplate-cloud/docs/`). Depois
disso, este diretório é **apagado**, e a verificação `--publicacao` deixa de ter
o que checar (e passa a ser uma garantia barata de que ninguém recriou a pasta).

## Enquanto isso: cuidado no `git`

O repositório **ainda é um só**, mas o conteúdo deste diretório **não está no
histórico**: `docs/privado/*` é ignorado (só este README é versionado). Isso quer
dizer que, enquanto o split não acontecer, **estes arquivos não têm versionamento
nenhum** — o disco é a única cópia. Se for mexer neles, copie antes.

Não torne este repositório público antes de rodar
`node scripts/verificar-fronteira.mjs --publicacao`, que também lista o material
de terceiros ainda versionado (`frontend/public/mockup-tcc/`, `referencia/`).
