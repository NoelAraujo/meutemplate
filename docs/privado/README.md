# `docs/privado/` — o que este diretório **não** pode conter

> **Nada de privado mora aqui.** Os dois planos que estavam nesta pasta
> (`PLANO-MONETIZACAO.md`, com o catálogo de preços, e
> `PLANO-GERENCIAMENTO-USUARIOS.md`, com o desenho de contas) **migraram para o
> repositório privado irmão**, em `../meutemplate-enterprise/docs/`, onde têm
> versionamento de verdade.

## Por que este diretório continua existindo

Ele é o **ponto de verificação**. `docs/privado/*` está no `.gitignore` (só este
README é versionado), e o portão de publicação confere que nada de privado
entrou no histórico:

```sh
node scripts/verificar-fronteira.mjs --publicacao
```

Ela não olha o disco: olha **o que está versionado** (`git ls-files`), que é o que
seria publicado. Hoje ela passa; passa a reprovar no instante em que alguém
forçar o `git add` de material privado aqui dentro.

> **Por que ignorar, e não só apagar depois:** `git rm` não limpa o
> **histórico**, e o histórico é publicado junto. Um arquivo que entrou no
> histórico continua recuperável por qualquer pessoa que clone o repo — a única
> saída seria reescrever o histórico (filter-repo/BFG). Ignorar evita esse
> trabalho.

## Onde as coisas privadas moram agora

| O quê | Onde |
|---|---|
| preços, custos, pacotes | `../meutemplate-enterprise/docs/PLANO-MONETIZACAO.md` |
| contas, sessões, auditoria, admin | `../meutemplate-enterprise/docs/PLANO-GERENCIAMENTO-USUARIOS.md` |
| o código do lado fechado | `../meutemplate-enterprise/` (repo git próprio) |
| a divisão aberto × fechado (público) | `../docs/arquitetura/PLANO-OPEN-CORE.md` |

Nada daquele repositório pode ser copiado para cá — nem um trecho, nem um nome
de plano, nem a tabela de preços.
