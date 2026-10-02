# referencia/ — cópia versionada do `artbook.cls`

O `artbook.cls` desta pasta é uma **cópia de leitura** da classe LaTeX de
verdade. A fonte mora **fora** deste repositório:

```
../../artbook.cls        <- a FONTE (é ela que o Overleaf e o main.tex compilam)
```

## Por que a cópia existe

O `README.md` da raiz e o `artbook.css` citam o `.cls` **linha por linha** no
"contrato de fidelidade" (ex.: `--folio-topo` sai de `.cls` l.106). Sem o arquivo
aqui, essas citações só podem ser conferidas por quem tem o projeto LaTeX
inteiro aberto. Com a cópia versionada, quem lê o `web/` consegue verificar cada
número — e o histórico do git registra como o contrato mudou.

## Não edite esta cópia

Quem manda é `../../artbook.cls`. Editar aqui **não muda o PDF nem o Overleaf** —
só cria divergência. Depois de mexer na classe de verdade, recopie:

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
