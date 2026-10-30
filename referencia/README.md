# referencia/ — cópia versionada do `artbook.cls`

O `artbook.cls` desta pasta é uma cópia versionada da classe LaTeX de
referência. O editor usa este arquivo ao montar o pacote de exportação, então
esta pasta acompanha a aplicação e não depende do diretório pai:

```
../../artbook.cls        <- fonte original do projeto Overleaf, se disponível
```

## Autoria e licença

Em 2026-10-30, o responsável pelo projeto confirmou que escreveu a classe
`artbook.cls` com auxílio de IA e que ela é integralmente autoral. A classe
integra o código próprio do projeto, sob a AGPL-3.0 registrada no `NOTICE`.
A referência bibliográfica de inspiração visual no cabeçalho não identifica
uma implementação de terceiros incorporada à classe.

## Por que a cópia existe

O `README.md` da raiz e o `artbook.css` citam o `.cls` **linha por linha** no
"contrato de fidelidade" (ex.: `--folio-topo` sai de `.cls` l.106). Sem o arquivo
aqui, essas citações só podem ser conferidas por quem tem o projeto LaTeX
inteiro aberto. Com a cópia versionada, quem lê o `web/` consegue verificar cada
número — e o histórico do git registra como o contrato mudou.

## Não edite esta cópia

O arquivo original do Overleaf continua sendo a referência do projeto LaTeX.
Ao atualizar a classe original, recopie-a para esta pasta para que o pacote
exportado pelo editor leve a versão atualizada:

```sh
cp ../../artbook.cls referencia/artbook.cls
```

E confira se o `main.tex` continua compilando (a cópia é o retrato fiel, não uma
fonte alternativa):

```sh
cd .. && pdflatex -interaction=nonstopmode main.tex
```

## Ao mudar a classe, confira as citações

As linhas citadas no `README.md` e no `css/artbook.css` **andam** quando o `.cls`
cresce ou encolhe. Depois de recopiar, vale recompilar e conferir se cada
`l.NNN` citado ainda aponta para o que o comentário diz:

```sh
grep -rnoE "l\.[0-9]+(-[0-9]+)?" README.md css/*.css src/
```

## `classes/` — as classes dos perfis institucionais

As classes que os perfis acadêmicos usam ficam em `classes/<perfil>/`, **cada uma
com o seu `LEIA-ME.md`** dizendo de onde veio, sob que licença e com o `sha256`
de cada arquivo. Regra da casa: **arquivo de terceiro entra intocado** (o
`LEIA-ME` traz o hash e o texto da licença junto); se algum dia precisarmos
modificar, a mudança fica registrada no `LEIA-ME`, com data, como a licença
exige.

| Pasta | Perfis | Classe | Licença |
| --- | --- | --- | --- |
| `classes/ita/` | `tg-ita`, `tese-ita` | `ita.cls` (versão UTF-8) + babel/def do pacote | GPL-2.0-ou-later (texto em `LICENSE`) |
| `classes/usp/` | `usp-ifsc`, `usp-ifsc-en` | `USPSC.cls` + `USPSC1.cls` | LPPL 1.3+ (derivada declarada da `abntex2`; texto em `LPPL-1.3.txt`) |
| `classes/unip/` | `tcc-unip` | — (o modelo é `article` + preâmbulo) | nenhum arquivo de terceiro |
| `classes/unifesp/` | `tese-unifesp` | — (não existe classe oficial) | nenhum arquivo de terceiro |

Dependências que **não** são vendorizadas (decisão do dono: vendorizar o mínimo)
e que o README do pacote exportado manda instalar pelo TeX Live: `abntex2` e
`memoir` (a USP precisa das duas).

`testes/conferir-classes-vendorizadas.py` confere os hashes e a presença das
licenças — e falha se alguém editar um arquivo de terceiro sem atualizar o
`LEIA-ME`.
