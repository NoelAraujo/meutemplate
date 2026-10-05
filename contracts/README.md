# `contracts/` — a fronteira entre o aberto e o fechado

Este diretório é a **única coisa compartilhada** entre o repositório público
(`meutemplate`, este) e o repositório privado (`meutemplate-enterprise`: contas,
cobrança, cotas e execução de servidor).

Nada aqui tem lógica: são **nomes, esquemas e testes de contrato**. O repo
privado consome estes arquivos por versão fixada, e roda os testes de contrato
no seu CI — assim a deriva quebra o build **do lado fechado**, e não a
experiência do usuário.

## Arquivos

| Arquivo | O que é |
|---|---|
| `capabilities.json` | os **nomes canônicos de capacidade** — a fonte única |
| `entitlements.v1.schema.json` | o formato do token de capacidade que o plano de controle assina |

## A regra que faz isso funcionar

> O código aberto conhece **capacidade** (`cloud.compilar`, `ia.slides`).
> Ele **nunca** conhece **plano, preço ou limite**.

Um preço muda no painel de cobrança e este repositório não é tocado. Um recurso
novo entra como um nome novo neste arquivo, e o lado fechado decide quem tem
direito — assinando um token que o aberto verifica **só com a chave pública**.

## Por que nomes, e não planos

O GitLab mantém um registro central de recursos licenciados
(`ee/app/models/gitlab_subscriptions/features.rb`) com `PREMIUM_FEATURES` e
`ULTIMATE_FEATURES` — ou seja, **planos embutidos no código**. Isso só é possível
porque o `ee/` é do mesmo dono do CE. Aqui não: o plano de controle é de outro
repositório, então o aberto não tem como (nem deve) saber o que é "Premium". Ver
`docs/arquitetura/PESQUISA-OPEN-CORE.md` §3 e §7.2.

## Verificação

```sh
node scripts/verificar-fronteira.mjs
```

Reprova qualquer capacidade referenciada no código que não esteja em
`capabilities.json`, e qualquer arquivo que importe do lado privado.
