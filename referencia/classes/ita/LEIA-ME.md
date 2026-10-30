# `referencia/classes/ita/` — a classe oficial do ITA, versionada

A `ita.cls` é a classe LaTeX oficial da pós-graduação do ITA (e do TG), usada
pelos perfis **TG ITA** (`tg-ita`) e **Tese ITA** (`tese-ita`) quando o pacote
LaTeX é montado. Ela **não** é escrita por nós: vai aqui inteira, intocada.

## De onde veio

| Peça | Origem |
| --- | --- |
| `ita.cls`, `itabr.babel`, `itaeng.babel`, `*.def`, `makeglo.*` | <https://github.com/rvlobato/Modelo-de-Tese-ITA> — a classe distribuída pela APGITA (`$HeadURL: http://www.apgita.org.br/apgita/teses-e-latex.php`, `$Id: ita.cls 43 2019-05-27$`) |
| `LICENSE` | o texto da GPL-2 que veio **dentro** do pacote oficial |
| cópia de conferência (medidas, não versionada) | `testes/mockup-tcc/Tese_ITA_Pos/` |

Baixada e vendorizada em **2026-10-06**.

## A marca do ITA na capa do TG

A capa do TG (`\maketgcover`, l.534) inclui `Cap0/ita_logo` — por isso a pasta
`Cap0/` vem junto, com o arquivo no caminho que a classe procura. É a MESMA
decisão de produto registrada para o editor: o produto reproduz o modelo que a
instituição publica, e a marca do ITA já está na capa do TG ITA do editor
(`.marca-ita`, em `css/tg-ita.css`, no lugar medido do modelo). O arquivo vem do
mesmo pacote oficial da classe.

Em **2026-10-30**, o responsável pelo projeto confirmou que obteve o logo do
ITA na **Wikipedia, sob licença livre**. Essa é a declaração de procedência
registrada para a revisão do gate; a página exata e a modalidade da licença
não foram fornecidas. Não atribuímos automaticamente a licença da classe ao
logo. O gate reconhece somente o JPG com o hash abaixo.

Este JPG horizontal não é o escudo `frontend/imagens/instituicoes/ita.svg`:
a atribuição específica de CC BY-SA 4.0 desse SVG está no LEIA-ME daquela pasta
e não deve ser transferida entre variantes.

## Licença

**GPL-2.0-ou-later**, declarada no cabeçalho do próprio `ita.cls` ("either
version 2 of the License, or (at your option) any later version"). O texto está
em `LICENSE`, como a licença exige. O projeto é AGPL-3.0 e a GPL-2+ permite o uso
sob GPLv3, que é compatível com a AGPLv3 (GPLv3 §13).

## Nada aqui foi modificado

Cada arquivo abaixo é **byte a byte** igual ao original; o `sha256` está
registrado para que a conferência não dependa da pasta de mockup (que é local):

| Arquivo | sha256 |
| --- | --- |
| `ita.cls` | `921eebefd4d9b5fbc153c7deac33a245e2a145a8e7a551541820f45f159a043a` |
| `Cap0/ita_logo.jpg` | `7cb2e1a8c4eb96cb037c022979511b8b3b839bfa189fc244226424a95733cff1` |
| `defaults.def` | `eeeed548fb26199abd1af3354eee235ac5c9f40face9f9cf3952ff5088d7d9f7` |
| `tg.def` | `eba4a0b0075df87f6118c27bef4ce5c4c062887d4ecf06f6740031341351c9d3` |
| `tgfem.def` | `692c35e84c38fe355ab69c356caeebdaafe355cf04c5060ec2c72405498330c6` |
| `msc.def` | `eaa5ebf90aa172ac8d8afa30300311190d377c826dd4369a05ec96b068d86347` |
| `mscfem.def` | `76cf912bb34595391d55abfa29c045618353cd5b6efb2b152ab1d0ef01b224fe` |
| `dsc.def` | `e5d3cda52eecd37acfebcd784ae1b002d9baa19fb8b677752bb0c3b8bc08c8b7` |
| `dscfem.def` | `557f189652f040fa6687d375fc4d694c38b6758a3ecb463d5a4fac1cd35efdd6` |
| `quali.def` | `ee9f408448f8b330bf85a11bc5ba8ac6fc9e8e0da8cd1ac4699052f0889d663c` |
| `qualifem.def` | `75a042243a37942c6ed61f909f9da80399b17be5fb5d4ec2646caba7f490b94a` |
| `makeglo.sty` | `9b43abad1fc90b9ec41c037bf328383730bdd137f68c64bccce08c16ee2ad545` |
| `itabr.babel` | `557afe14c31cad49343c92532fac9621205b1d760b7f3ced72ec2ba0c3a85000` |
| `itaeng.babel` | `030fbe0cd7d447673824f11b301a7c53d1f549e08c482f40a65aacddbf2680a9` |
| `LICENSE` | `8177f97513213526df2cf6184d8ff986c675afb514d4e68a404010521b880643` |

A `ita.cls` carrega a `abntex2cite` (linha 195, opções `alf,abnt-emphasize=bf,…`),
que vem do pacote **`abntex2`** do TeX Live — por isso ele é dependência do
pacote exportado, e não um arquivo vendorizado aqui.

`testes/conferir-classes-vendorizadas.py` refaz essa conta.

## A versão daqui é a **UTF-8**

O pacote oficial distribui a classe e converte o arquivo para latin1 para
compilar o modelo. Aqui vale a variante **`ita.cls.utf8-orig`** do pacote — que
é o **mesmo conteúdo** em UTF-8 (conferido: converter o `.cls` de latin1 para
UTF-8 dá o arquivo idêntico). Assim os acentos que a própria classe imprime
("Sumário") saem certos sem ninguém reescrever o arquivo.

## Como compilar (provado nesta máquina)

O `ita.cls` faz `\RequirePackage[latin1]{inputenc}`, e isso é **erro** no
`xelatex` (`inputenc is not designed for xetex or luatex`). O caminho que
funciona, com o `.tex` do editor em UTF-8:

```tex
\documentclass[tg]{ita}
\inputencoding{utf8}     % depois da classe: o corpo é UTF-8, a classe já foi lida
\begin{document}
Olá — acentuação, travessão e aspas “assim”.
\end{document}
```

```sh
pdflatex -interaction=nonstopmode capitulo.tex     # exit 0, zero erros
```

O modelo **oficial** compila em ISO-8859-1 puro (`tese.tex` não tem um byte
sequer entre `0x80` e `0x9F`), e é por isso que o `inputencoding` é obrigatório
para nós: nosso conteúdo é UTF-8 e traz travessão e aspas curvas.

## O que **não** veio, e por quê

- `abntex-abrev.sty` e `abntex-abrev-pt_BR.def` — a classe **não** os carrega
  (conferido na lista de `\RequirePackage`/`\input` dela). O modelo oficial os
  usa para a lista de abreviaturas, que o editor gera sozinho.
- `makeglo.ist` — o estilo do `makeindex` para o glossário do modelo oficial. O
  **`makeglo.sty` fica** (a `ita.cls` o carrega na linha 157); o `.ist` só entra
  na hora de rodar o `makeindex`, que o editor não usa.
- `*.bst` (`abnt-alf.bst`, `abnt-num.bst`), `cvs-id.def`, `abnt-options.bib` — o
  estilo bibliográfico do modelo oficial; a classe já pede a `abntex2cite`, que
  traz os `.bst` dela no TeX Live.
- `tese.tex`, `Cap*/`, `AneA/`, `ApeA/`, `Referencias/`, `.aux/.log/.dvi/.ps` —
  conteúdo de exemplo do modelo, não classe.
- `ita.cls.bak` e a versão latin1 do `.cls` — a versão é a UTF-8 (acima).
