# `referencia/classes/usp/` — a classe do Pacote USPSC, versionada

A `USPSC.cls` (+ `USPSC1.cls`) é a classe oficial das unidades do campus USP de
São Carlos, usada pelos perfis **USP IFSC** (`usp-ifsc`) e **USP IFSC em inglês**
(`usp-ifsc-en`). Não é escrita por nós: vai aqui inteira, intocada.

## De onde veio

| Peça | Origem |
| --- | --- |
| `USPSC.cls`, `USPSC1.cls`, `ABNT6023-10520.sty` | **Pacote USPSC 3.2** (classe v3.2, 16/06/2016), mantido pela Biblioteca da Prefeitura do Campus USP de São Carlos: <http://biblioteca.puspsc.usp.br/index.php/pacote-uspsc-modelo-para-teses-e-dissertacoes-em-latex/> — zip em <http://biblioteca.puspsc.usp.br/wp-content/uploads/2024/02/USPSC-3.2.zip> |
| `ABNT6023-10520.sty` | `294535f93df4d5fa60980bd61cd1d83bac68ed37485028887d43b2536061d1dc` |
| `LPPL-1.3.txt` | texto da licença, copiado do TeX Live desta máquina (`/usr/share/texlive/licenses/lppl.txt`) |
| cópia de conferência (medidas, não versionada) | `testes/mockup-tcc/Tese_USP_IFSC/` |

Baixada e vendorizada em **2026-10-06** (o zip oficial é de 2024-02-27).

## Licença

A `USPSC.cls` **não** traz arquivo de licença no pacote oficial, e o cabeçalho
declara o que ela é: uma derivada da `abntex2.cls` v1.9.5 (grupo abnTeX2), que é
**LPPL 1.3-ou-later** com status `maintained`. Como obra derivada, a `USPSC.cls`
segue a LPPL — e já está renomeada em relação à `abntex2.cls`, que é o que a
LPPL exige de uma versão modificada. O texto da licença está em `LPPL-1.3.txt`.

## Dependências que **não** estão aqui (decisão do dono: vendorizar o mínimo)

A `USPSC.cls` **não compila sozinha**: ela faz `\LoadClass{memoir}` (declarada no
arquivo como "extensão da abntex2") e as citações do modelo oficial vêm da
`abntex2cite`, do pacote `abntex2`. Nenhum dos dois é vendorizado:

```sh
tlmgr install memoir abntex2      # ou texlive-memoir / texlive-abntex2 na distro
```

O README do pacote exportado repete isso. Se um dia a decisão for "compila sem
instalar nada", são esses dois pacotes que entram aqui.

## Nada aqui foi modificado

| Arquivo | sha256 |
| --- | --- |
| `USPSC.cls` | `63e5f6e335c594a5c95263ae9cd56c0546fe5e2f60ff25a22b89a5b910c293b4` |
| `LPPL-1.3.txt` | `5f05fcf6ef25a6c31bccd2df7c0c46b23107bbeb2ce5cdba74efb5cc357f4dbb` |

`testes/conferir-classes-vendorizadas.py` refaz essa conta.

## O que **não** veio, e por quê

- `USPSC1.cls` — a variante de cabeçalho (pares/ímpares) do mesmo pacote. O
  próprio modelo oficial a deixa comentada e usa a `USPSC`; a `USPSC` **não** a
  carrega (conferido).
- ~~`ABNT6023-10520.sty`~~ — **fica**: o modelo oficial do IFSC o carrega
  (`\usepackage{USPSC-classe/ABNT6023-10520}`, linha 159) para a formatação das
  citações/referências das NBR 6023/10520. A classe sozinha não o pede, por isso
  ele só apareceu quando conferimos o modelo — e não o `\RequirePackage` dela.
- `abntex2-alf-USPSC.bst`, `abntex2-num-USPSC.bst` (e as duas em inglês) — os
  `.bst` **próprios da USP**. O pacote do editor usa o `.bst` numérico que vem
  com a `abntex2`; a formatação das entradas pode divergir em detalhe, e o
  README do pacote exportado avisa disso.
- `USPSC-modelo-*.tex`, `USPSC-pre-textual-*.tex`, `USPSC-TA-*`, `USPSC-img/`,
  `USPSC-fichacatalografica.docx` — modelos e conteúdo de exemplo do pacote.
