# web/fonts/ — as fontes do livro, dentro do repositório

Cópia versionada das quatro `.otf` que o editor usa e inclui nos pacotes
LaTeX. O runtime é independente da pasta pai de `web/`. O projeto Overleaf pode
manter sua própria cópia ao lado do `main.tex`:

```tex
\setmainfont{texgyreheros}[
  Path = fonts/, Extension = .otf, ...]
```

## Por que a cópia existe

O repositório é autossuficiente: `css/artbook.css` carrega os arquivos locais e
a hospedagem estática funciona sem depender de um fallback do servidor.

Foi também a cópia que permitiu trocar a URL do `@font-face` de `../../fonts/`
para `../fonts/`. As duas dão no mesmo quando o site está na raiz, mas só
`../fonts/` funciona publicado numa **subpasta** (`usuario.github.io/repo/`),
onde `../../` sai do site e a folha cai para Arial.

## Não edite esta cópia

Se atualizar as fontes do projeto LaTeX, sincronize a cópia local a partir da
raiz do projeto:

```sh
cp -p fonts/*.otf web/fonts/
```

## A cópia não pode divergir

O `testes/check.sh` confere a cada execução os hashes entre a cópia local e a
cópia do projeto LaTeX quando ambas estão disponíveis.
