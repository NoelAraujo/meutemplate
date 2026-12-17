# web/fonts/ — as fontes do editor, dentro do repositório

As famílias, todas versionadas aqui e carregadas por `@font-face`:

| Família | Arquivos | Quem usa |
| --- | --- | --- |
| TeX Gyre Heros (clone do Helvetica) | `texgyreheros-*.otf` | `css/artbook.css` — o livro; e, por herança, os perfis acadêmicos sem fonte própria |
| Latin Modern Roman (clone do Computer Modern) | `lmroman12-{regular,bold,italic}.otf`, `lmroman10-bolditalic.otf` | `css/tese-ita.css` — a pós-graduação do ITA; e `css/usp-ifsc.css` — o corpo da USP/IFSC |
| Latin Modern Sans (a sans do Computer Modern) | `lmsans10-{regular,bold}.otf` | `css/usp-ifsc.css` — os TÍTULOS da USP/IFSC |
| Hanken Grotesk (variável, subconjunto latino) | `hanken-grotesk-latin-wght.woff2` | `css/ribbon-editor.css` — a interface do ribbon, não o documento |

## `.otf` e `.woff2`: os dois ficam

Cada `.otf` do documento tem um `.woff2` ao lado, gerado dele sem subconjunto:
mesmos glifos, larguras e métricas, cerca de 60% menor.

- O navegador baixa o `.woff2` (é o que os `@font-face` apontam).
- O pacote LaTeX leva o `.otf` (`backend/serve.py` junta `fonts/*.otf`; o
  XeLaTeX não lê woff2). Não apague os `.otf`.

Trocou um `.otf`? Gere o par de novo (`pip install fonttools brotli`):

```sh
fonttools ttLib.woff2 compress frontend/fonts/ARQUIVO.otf
```

## Hanken Grotesk (ribbon)

Só a interface usa; nada aqui entra no PDF nem no pacote LaTeX. Sem este arquivo
a pilha cairia na fonte do sistema, e o ribbon mudaria de máquina para máquina.
Licença SIL OFL 1.1, em `hanken-grotesk-OFL.txt`. Vem do pacote npm
`@fontsource-variable/hanken-grotesk`, arquivo `hanken-grotesk-latin-wght-normal.woff2`.

## Latin Modern (perfil `tese-ita`)

A `ita.cls` não carrega pacote de fonte: o documento de pós-graduação do ITA sai
em Computer Modern, a fonte padrão do LaTeX. Sem os `.otf` o navegador cairia
num serif do sistema e o desenho da letra mudaria.

Copiados do TeX Live desta máquina (GUST Font License, redistribuível), que é
onde o projeto LaTeX de origem também os encontra:

```sh
LM=/usr/share/texlive/texmf-dist/fonts/opentype/public/lm
cp -p $LM/lmroman12-regular.otf    frontend/fonts/
cp -p $LM/lmroman12-bold.otf       frontend/fonts/
cp -p $LM/lmroman12-italic.otf     frontend/fonts/
cp -p $LM/lmroman10-bolditalic.otf frontend/fonts/
```

`lmroman12-*` é o desenho de 12 pt, que é o corpo do documento. LaTeX também não
tem itálico negrito de 12 pt — ele substitui pelo de 10 pt, e é o que a quarta
face faz aqui.

## Latin Modern Sans (perfil `usp-ifsc`)

O Pacote USPSC também não carrega pacote de fonte, e o modelo do IFSC usa DUAS
famílias do Computer Modern: o corpo em `LMRoman12-Regular` e os títulos — de
seção, da capa e o rótulo das listas — em `LMSans10-Bold`. MEDIDO no exemplo
oficial que a biblioteca publica (`Tese_USP_IFSC/ifsc-pdf/`): o capítulo
"1 INTRODUÇÃO" e o "RESUMO" saem em `LMSans10-Bold` a 11,96 pt, e o título da
capa a 17,22 pt (o MESMO desenho de 10 pt escalado, que é o que o `font-size`
faz no navegador).

```sh
LM=/usr/share/texlive/texmf-dist/fonts/opentype/public/lm
cp -p $LM/lmsans10-regular.otf frontend/fonts/
cp -p $LM/lmsans10-bold.otf    frontend/fonts/
```

Mesma licença das outras (GUST Font License, redistribuível).

## TeX Gyre Heros

Cópia versionada das quatro `.otf` que o livro usa e inclui nos pacotes
LaTeX. O runtime é independente da pasta pai de `web/`. O projeto Overleaf pode
manter sua própria cópia ao lado do `main.tex`:

```tex
\setmainfont{texgyreheros}[
  Path = fonts/, Extension = .otf, ...]
```

### Por que a cópia existe

O repositório é autossuficiente: `css/artbook.css` carrega os arquivos locais e
a hospedagem estática funciona sem depender de um fallback do servidor.

Foi também a cópia que permitiu trocar a URL do `@font-face` de `../../fonts/`
para `../fonts/`. As duas dão no mesmo quando o site está na raiz, mas só
`../fonts/` funciona publicado numa **subpasta** (`usuario.github.io/repo/`),
onde `../../` sai do site e a folha cai para Arial.

### Não edite esta cópia

Se atualizar as fontes do projeto LaTeX, sincronize a cópia local a partir da
raiz do projeto:

```sh
cp -p fonts/*.otf web/fonts/
```

### A cópia não pode divergir

O `testes/check.sh` confere a cada execução os hashes entre a cópia local e a
cópia do projeto LaTeX quando ambas estão disponíveis.
