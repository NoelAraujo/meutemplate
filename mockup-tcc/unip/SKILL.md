---
name: tcc-unip-template
description: Reproduzir a formatação do TemplateTCC_Unip_Noel no editor ou em mockups HTML, a partir da configuração LaTeX local e da base acadêmica compartilhada. Não tratar o template como norma oficial da UNIP.
---

# Formatação TCC UNIP do template Noel

Aplicar ao perfil `tcc-unip`. O pacote fornecido não contém classe `.cls` própria: usa `article[12pt,a4paper,twoside]`. As regras institucionais do template estão em [configurações.tex](../TemplateTCC_Unip_Noel/configurações.tex). Consultar apenas a declaração de classe quando precisar das opções; o texto do `main.tex` não é fonte de formatação.

Para medidas, origem de cada regra, defaults da classe e limites do ensaio, ler [references/formatacao.md](references/formatacao.md). Não assumir que o template satisfaz uma norma vigente da instituição; o objetivo é reproduzir o pacote entregue.

## Implementação

- Carregar `frontend/css/artbook.css`, depois `frontend/css/academico.css` e por último [frontend/css/tcc-unip.css](../../../frontend/css/tcc-unip.css). Ativar `data-perfil-documento="tcc-unip"` e `data-composicao="uma-coluna"` no `html`.
- Compartilhar a base A4, grade de uma coluna, medidor, edição e impressão. Não copiar a moldura, Times New Roman, títulos 18/14 pt, pré-textuais ou contadores específicos do TG ITA.
- Papel 210×297 mm, mancha 160×247 mm. Margens superior/inferior 30/20 mm; interna/externa 30/20 mm. Usar `data-paridade="impar"`/`"par"` em cada `.papel`: a margem esquerda é 30 mm no anverso e 20 mm no verso, independente do modo revista.
- Fonte Arial; fallback explícito Liberation Sans. Corpo fonte 12 TeX pt, passo 21,75 TeX pt. Converter pontos por `CSS pt = TeX pt × 72/72,27`; não usar o passo Word 20,7 pt do ITA nem `line-height:1.5` sobre a fonte CSS.
- Títulos numerados de seção/subseção: corpo normal, negrito, à esquerda, separação número/título de 1 em. Títulos sem número de seção: centralizados. Nomes SUMÁRIO, LISTA DE FIGURAS, LISTA DE TABELAS, REFERÊNCIAS e RESUMO são texto do modelo.
- Citação longa: recuo esquerdo 40 mm, sem recuo direito, regular, `small` 10,95/13,6 TeX pt em espaço simples. Não herdar itálico, sublinhado ou 10 pt do ITA.
- Resumo sem recuo; legendas com meia-risca `–`. O modelo deve fornecer o separador e os rótulos. CSS não decide contagem, prefixo de capítulos ou ordem título/imagem/grade.
- Fólio externo: ímpares à direita, pares à esquerda, sem régua nem rodapé. Páginas `plain`/`empty` não exibem número; indicar isso com `data-estilo-pagina`. Não copiar numeração romana ou ordem pré-textual ITA sem fonte adicional.

## Limites que afetam a integração

O CSS está preparado, mas esta entrega não registra o perfil no seletor nem modifica o paginador. Ao integrá-lo, adaptar os espaços de títulos/floats e os contadores à classe `article`; não afirmar fidelidade integral apenas porque as fontes e margens coincidem. O renderer atual põe crédito antes da legenda e tem decisões próprias de figura/tabela: normalizar seu HTML quando necessário, sem esconder conteúdo do autor.

As posições de capa, rosto, aprovação e CIP não são definidas na configuração lida. Não reutilizar as coordenadas ITA como se fossem UNIP. Manter esses elementos pendentes até ler os arquivos estruturais correspondentes ou receber um PDF de referência; isso não exige ler o conteúdo do documento principal.

## Conferência

Abrir [index.html](index.html), que usa os CSS reais do editor e conteúdo sintético. Conferir ímpar/par, recuo de 12,5 mm, citação longa, fonte, títulos, líderes e impressão A4. O medidor deve ler os mesmos tokens do papel. Alternar com Artbook/TG ITA deve preservar seus estilos.

Para comparação LaTeX, gerar um corpus independente com `article` e a configuração. Registrar substituições de fonte/idioma exigidas pelo ambiente. Não chamar um ensaio com Liberation Sans de comparação pixel a pixel com Arial. Validar este arquivo com o `quick_validate.py` da skill-creator se disponível.
