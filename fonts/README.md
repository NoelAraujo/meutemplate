# web/fonts/ — as fontes do livro, dentro do repositório

Cópia fiel das quatro `.otf` que o `artbook.cls` carrega. **A fonte de verdade é
`../../fonts/`**, ao lado do `main.tex`, fora deste repositório — é de lá que o
Overleaf e o pdfLaTeX compilam o PDF:

```tex
\setmainfont{texgyreheros}[
  Path = fonts/, Extension = .otf, ...]
```

## Por que a cópia existe

Antes dela, este repositório **não conseguia desenhar o livro**: o
`css/artbook.css` apontava para fora de `web/` e quem clonava ficava sem os
`.otf`. Funcionava na máquina de quem desenvolvia só porque o `serve.py` tem um
fallback que serve a pasta de fora do `web/` — ou seja, a página dependia de um
detalhe do servidor de desenvolvimento.

A cópia resolve duas coisas de uma vez: o repositório fica autossuficiente, e
hospedagem estática (onde não existe `serve.py` nenhum) passa a funcionar.

Foi também a cópia que permitiu trocar a URL do `@font-face` de `../../fonts/`
para `../fonts/`. As duas dão no mesmo quando o site está na raiz, mas só
`../fonts/` funciona publicado numa **subpasta** (`usuario.github.io/repo/`),
onde `../../` sai do site e a folha cai para Arial.

## Não edite esta cópia

Quem manda é `../../fonts/`. Depois de mexer lá, recopie — da raiz do projeto
LaTeX:

```sh
cp -p fonts/*.otf web/fonts/
```

## A cópia não pode divergir

O `testes/check.sh` confere a cada execução que o que o servidor entrega em
`/fonts/*.otf` tem o **mesmo sha256** do arquivo original em `../fonts/`. Se
alguém editar um lado sem recopiar o outro, a suíte reprova — de propósito,
porque a divergência seria invisível de outro jeito: o PDF sairia com uma fonte
e a tela com outra.
