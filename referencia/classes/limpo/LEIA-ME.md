# Página limpa — classe `article`

Os templates **Página limpa · 1 coluna** e **Página limpa · 2 colunas** não
usam classe de terceiro: a base é a `article` do próprio TeX Live (11 pt, A4),
mais o adaptador nosso `meutemplate-limpo.sty` (medidas e tipografia) e, na
versão de duas colunas, `meutemplate-limpo-duas-colunas.sty` (grade `paracol`).

Por isso esta pasta não tem `.cls`: ela existe porque o contrato
`frontend/exportacao-latex.json` exige uma pasta de classe para todo perfil, e é
ela que o `serve.py` varre ao montar o `.zip` do pacote. O README do pacote
explica o motor (`xelatex`) e as dependências.

As medidas do adaptador saem de `frontend/css/pagina-limpa.css` (A4, 17,5 mm de
margem, mancha de 175 × 262 mm, duas colunas de 83,5 mm com 8 mm de vão).
