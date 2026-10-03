# Separação entre o nome da instituição e a moldura

Referência: primeira página de `mockup-tcc/Trabalhos_de_graduacao/4.Modelo_TG.pdf`.
Comparação raster a 144 dpi (PDF rasterizado por PyMuPDF; navegador Chromium
com zoom 1 e device scale factor 1,5). Coordenadas relativas ao topo da folha.

| Medida | PDF | CSS anterior | CSS corrigido |
|---|---:|---:|---:|
| Borda superior, y em pixels | 170 | 170 | 170 |
| Primeira linha principal de letras, y em pixels | 181 | 171 | 182 |

A linha principal é detectada numa janela do nome por mais de 100 pixels
escuros na linha, excluindo a própria moldura. Acentos ficam acima dessa linha:
no CSS corrigido, as linhas 171 e 172 estão livres de tinta, separando-os da
moldura. A diferença residual de 1 pixel na linha principal é compatível com
as diferenças de rasterização/fontes: o PDF incorpora Times New Roman,
e o Chromium neste ambiente usa Liberation Serif como fallback.

O cabeçalho passou de `top: 28.7mm` para `top: 30.5mm`, deslocamento de 1,8mm.
A moldura, o logotipo e os outros elementos mantiveram suas coordenadas.

Verificação: `python3 testes/teste-capa-ita.py` passou. O teste verifica a linha
principal com tolerância de 2 pixels e a ausência de tinta nas duas linhas após
a borda. Capturas completas e o recorte comparativo estão em
`docs/relatorios/figuras-capa-ita/`.
