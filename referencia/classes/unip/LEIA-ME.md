# `referencia/classes/unip/` — não há classe de terceiro para vendorizar

O perfil **TCC UNIP** (`tcc-unip`) não usa classe de terceiro: o modelo oficial
da UNIP é um documento comum com o layout no **preâmbulo**:

```tex
\documentclass[12pt, a4paper, twoside]{article}  % twoside para margens espelhadas
\input{configurações}                            % o preâmbulo com as medidas
```

Ou seja: a `article` é do LaTeX (LPPL) e o que define o visual é o preâmbulo, que
o pacote do editor vai gerar. Esta pasta existe para **registrar a decisão**, não
para guardar arquivo alheio.

## A fonte

| Peça | Onde |
| --- | --- |
| modelo `.tex` (capa, folhas, capítulos, `configurações.tex`) | `testes/mockup-tcc/TemplateTCC_Unip_Noel/` (conferência, não versionado) |
| norma escrita | `Guia de Normalização ABNT` — **Universidade Paulista (UNIP)**, no mesmo pacote (`manual_de_normalizacao_abnt.pdf`) |
| o que o editor reproduz | `frontend/css/tcc-unip.css`, `frontend/src/perfis/pretextuais-unip.mts` |

A pasta de conferência não registra a URL de origem do pacote `.tex` (nem autoria
nos arquivos). Ao reconferir, anotar aqui a URL e a data.

## Licença

Não há arquivo de terceiro nesta pasta — nem haverá, enquanto o modelo da UNIP
continuar sendo `article` + preâmbulo. O adaptador que vai entrar aqui é **nosso**
(AGPL-3.0), como o resto do editor.

O único arquivo do pacote oficial que *poderia* vir (o `myurlstyle.sty`) fica de
fora, e o motivo está abaixo.

## O que NÃO foi vendorizado — e por quê

- **`myurlstyle.sty`** (do pacote `.tex` da UNIP): **não declara licença nem
  autoria**, e sem licença a obra é "todos os direitos reservados" — não entra
  num repositório que vai ser publicado. O efeito dele são duas linhas de
  adequação de URL da ABNT (`\def\UrlLeft{}` e `\def\UrlRight{}` dentro de
  `\AtBeginDocument`), que o nosso adaptador faz — e o adaptador é nosso
  (AGPL-3.0), escrito a partir da necessidade, não copiado do arquivo.
- O preâmbulo do modelo (`configurações.tex`) **não** é copiado: as medidas que o
  editor usa saem do CSS medido contra o modelo, com a fonte citada em cada
  número (`frontend/css/tcc-unip.css`). Preâmbulo de terceiro com medidas
  próprias seria uma segunda fonte de verdade.

## O que entra aqui (a fazer)

`meutemplate-unip.sty` — o adaptador **nosso** que dá à `article` o vocabulário
que o gerador emite (`\chapterhead`, `\subheading`, `\referencias`), com as
medidas do perfil. Fase 2 da exportação por perfil; o README do pacote exportado
explica isso a quem for compilar.
