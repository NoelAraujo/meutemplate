# `referencia/classes/unifesp/` — não existe classe oficial; o pacote é APROXIMAÇÃO

A **Tese UNIFESP** (`tese-unifesp`) é o único perfil cujo pacote LaTeX não tem
modelo oficial por trás. A Biblioteca da UNIFESP publica a norma e modelos em
**Word**, não em LaTeX. Esta pasta registra essa decisão — ela não guarda classe
de terceiro.

## A fonte oficial (Word/PDF, não LaTeX)

| Peça | Onde |
| --- | --- |
| *Normas para formatação de dissertações e teses*, 6.ª ed. rev. ampl., 2026, 137 p. | <https://site.unifesp.br/bibliotecacsp/servicos/normas-teses-dissertacoes> → `testes/mockup-tcc/Tese_Unifesp/` |
| `Template_1/2_*.docx` (modelos da Biblioteca) | mesma página; o PDF de referência sai do `Template_2` (39 páginas) |
| o que o editor reproduz | `frontend/css/tese-unifesp.css`, `frontend/src/perfis/pretextuais-tese-unifesp.mts` |

Onde o `.docx` diverge da norma escrita, o perfil segue a **norma**, e o desvio
está registrado no cabeçalho de `frontend/css/tese-unifesp.css`.

## O template LaTeX que existe é da comunidade — e não entra

`github.com/awcasella/Template-TCC-LaTeX-UNIFESP-SJC-EngBio` (um `TCC.tex` com o
preâmbulo, Engenharia de Biossistemas/SJC, **MIT**, © 2020 Ayrton Casella) foi
guardado em `testes/mockup-tcc/Tese_Unifesp/` só como ponto de partida da
investigação. **Não é vendorizado aqui** por dois motivos:

1. não é o modelo oficial da Biblioteca, e o layout dele diverge do que o perfil
   reproduz (o perfil segue a norma, não o template);
2. se algum dia aproveitarmos código dele, a MIT exige manter o aviso de
   copyright do autor — coisa que só faz sentido fazer com o arquivo junto.

## DECISÃO: o pacote da UNIFESP é aproximação declarada

Decisão do dono (2026-10-06): os **7 perfis** exportam LaTeX, e o da UNIFESP sai
assumidamente aproximado. Consequências obrigatórias:

- o `README.md` **do pacote exportado** diz, em letra grande, que o `.tex` é uma
  aproximação nossa do modelo da UNIFESP — não o modelo oficial — e que o
  caminho fiel para este perfil continua sendo **Imprimir / PDF** (que reproduz a
  folha medida);
- a base planejada é a `abntex2` (mesma dependência já documentada em
  `../usp/LEIA-ME.md`) mais um adaptador **nosso** para Arial 12 pt e as medidas
  do CSS — `meutemplate-unifesp.sty`, Fase 2 da exportação por perfil.

Nenhum número deste perfil pode ser inventado para "fechar" o pacote: o que não
estiver medido no CSS fica declarado como aproximação.
