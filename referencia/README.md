# referencia/ — cópia versionada do `artbook.cls`

O `artbook.cls` desta pasta é uma cópia versionada da classe LaTeX de
referência. O editor usa este arquivo ao montar o pacote de exportação, então
esta pasta acompanha a aplicação e não depende do diretório pai:

```
../../artbook.cls        <- fonte original do projeto Overleaf, se disponível
```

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
