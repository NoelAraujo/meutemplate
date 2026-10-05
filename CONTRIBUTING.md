# Como contribuir

Obrigado pelo interesse. Este projeto é **open core**: o editor é aberto e
completo; o produto hospedado (contas, cobrança, execução de servidor) é
proprietário e mora em **outro repositório**. Antes de contribuir, vale entender
essa divisão — ela explica várias regras abaixo.

- Licença do código: **AGPL-3.0** (`LICENSE`).
- **CLA obrigatório** para contribuições de código (`CLA.md`).
- Marca: `TRADEMARK.md`.
- Arquitetura e a divisão aberto × nuvem: `docs/arquitetura/PLANO-OPEN-CORE.md`.

## Antes de abrir uma pull request

1. Leia `AGENTS.md` — ele lista **armadilhas que já causaram bug em produção**,
   em especial a distinção entre módulo puro (`.mts`) e módulo de wiring (`.js`)
   no `frontend/src`. Trocar um import desses quebra botões silenciosamente.
2. Aceite o CLA na descrição da pull request (texto em `CLA.md`).
3. Rode a verificação (abaixo) e relate o resultado.

## A regra da fronteira

Este repositório **não** pode conter, em hipótese alguma:

- tabela, migração, rota ou tela de **usuário, sessão, senha ou pagamento**;
- nome de plano, preço, gateway de pagamento (`Stripe`, `Pix`) ou lógica de
  checkout;
- verificação de permissão que decida sozinha (`if (plano === 'pro')`).

O que existe aqui é **capacidade**, não plano: o código pergunta
`capacidades.tem('cloud.compilar')` e quem responde é o produto hospedado
(`docs/arquitetura/PLANO-OPEN-CORE.md` §5).

Isso não é estilo: é a fronteira que mantém o editor livre. Quem revisa vai
reprovar a contribuição que a cruzar — e há verificação automática para isso.

Se você precisar citar uma capacidade inexistente de propósito (uma **fixture
negativa**: um teste que prova que capacidade inventada é descartada), marque a
linha com `fronteira-ok`. O marcador fica visível no diff, então quem revisa vê
que a exceção foi deliberada.

Para trabalhar no lado proprietário, o acoplamento é por caminho local
(`docs/arquitetura/PLANO-OPEN-CORE.md` §9.1), sem dependência declarada aqui.

## Verificação

```sh
cd frontend && npm run build          # build do frontend (Vite)
node frontend/src/**/*.test.mjs       # testes Node — baseline conhecido: 4 falhas
                                      # em paginar* + 3 em traducao-resumo
node scripts/verificar-fronteira.mjs  # a fronteira aberto × nuvem
```

`testes/` é local (está no `.gitignore`): os testes de ponta a ponta que dependem
dele só rodam na máquina de quem já tem a pasta.

## Estilo

- Código e comentários em **português**, como o resto do repositório.
- Módulo **puro** (sem DOM, sem `localStorage`, sem listeners) vai para `.mts` e
  tem teste ao lado. Módulo de **wiring** (registra listener, mexe no DOM) fica
  separado — não misture os dois no mesmo arquivo.
- Comente **por que**, não o quê. O repositório tem um contrato de fidelidade com
  a classe LaTeX: quando um número vem de lá, cite a origem (arquivo e linha) ou
  diga que foi medido.

## Onde pedir ajuda

Abra uma issue descrevendo o problema com o máximo de contexto (o que você
esperava, o que aconteceu, como reproduzir).
