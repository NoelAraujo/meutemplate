# `referencia/classes/usp/` — a classe do Pacote USPSC, versionada

A `USPSC.cls` (+ `USPSC1.cls`) é a classe oficial das unidades do campus USP de
São Carlos, usada pelos perfis **USP IFSC** (`usp-ifsc`) e **USP IFSC em inglês**
(`usp-ifsc-en`). Não é escrita por nós: vai aqui inteira, intocada.

## De onde veio

| Peça | Origem |
| --- | --- |
| `USPSC.cls`, `USPSC1.cls`, `ABNT6023-10520.sty` | **Pacote USPSC 3.2** (classe v3.2, 16/06/2016), mantido pela Biblioteca da Prefeitura do Campus USP de São Carlos: <http://biblioteca.puspsc.usp.br/index.php/pacote-uspsc-modelo-para-teses-e-dissertacoes-em-latex/> — zip em <http://biblioteca.puspsc.usp.br/wp-content/uploads/2024/02/USPSC-3.2.zip> |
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

A `USPSC.cls` **não compila sozinha**: ela carrega a `abntex2`, que por sua vez
carrega a `memoir`. Nenhuma das duas é vendorizada — instale pelo TeX Live:

```sh
tlmgr install abntex2 memoir      # ou o pacote da distro (texlive-abntex2, texlive-memoir)
```

O README do pacote exportado repete isso. Se um dia a decisão for "compila sem
instalar nada", são esses dois pacotes que entram aqui.

## Nada aqui foi modificado

| Arquivo | sha256 |
| --- | --- |
| `USPSC.cls` | `63e5f6e335c594a5c95263ae9cd56c0546fe5e2f60ff25a22b89a5b910c293b4` |
| `USPSC1.cls` | `66adae368c1de3bb1cc9bc5b6a7eb76d3c53e196c0d5f67619b2bc10f36ee4bd` |
| `ABNT6023-10520.sty` | `294535f93df4d5fa60980bd61cd1d83bac68ed37485028887d43b2536061d1dc` |
| `LPPL-1.3.txt` | `5f05fcf6ef25a6c31bccd2df7c0c46b23107bbeb2ce5cdba74efb5cc357f4dbb` |

`testes/conferir-classes-vendorizadas.py` refaz essa conta.

## O que **não** veio, e por quê

- `abntex2-alf-USPSC.bst`, `abntex2-num-USPSC.bst` (e as duas em inglês) — estilos
  bibliográficos do pacote oficial; o pacote do editor monta a lista de
  referências pelo gerador dele, sem BibTeX.
- `USPSC-modelo-*.tex`, `USPSC-pre-textual-*.tex`, `USPSC-TA-*`, `USPSC-img/`,
  `USPSC-fichacatalografica.docx` — modelos e conteúdo de exemplo do pacote.
