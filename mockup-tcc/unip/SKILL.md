---
name: tcc-unip-template
description: Reproduzir a formatação do TemplateTCC_Unip_Noel no editor ou em mockups HTML, a partir da configuração LaTeX local e da base acadêmica compartilhada. Não tratar o template como norma oficial da UNIP.
---

# Formatação TCC UNIP do template Noel

Aplicar ao perfil `tcc-unip`. O pacote LaTeX usa `article[12pt,a4paper,twoside]`, sem classe `.cls` própria. Tratar como fontes de formatação o [Guia UNIP 2025](../TemplateTCC_Unip_Noel/manual_de_normalizacao_abnt.pdf), o [modelo DOCX](../TemplateTCC_Unip_Noel/template_trabalhos_academicos_unip.docx) e [configurações.tex](../TemplateTCC_Unip_Noel/configurações.tex). O `main.tex` só identifica a classe; seu conteúdo não define estilo.

Para medidas, origem de cada regra, defaults da classe e limites do ensaio, ler [references/formatacao.md](references/formatacao.md). Não assumir que o template satisfaz uma norma vigente da instituição; o objetivo é reproduzir o pacote entregue.

## Implementação

- Carregar `frontend/css/artbook.css`, depois `frontend/css/academico.css` e por último [frontend/css/tcc-unip.css](../../../frontend/css/tcc-unip.css). Ativar `data-perfil-documento="tcc-unip"` e `data-composicao="uma-coluna"` no `html`.
- Compartilhar a base A4, grade de uma coluna, medidor, edição e impressão. Não copiar a moldura, Times New Roman, títulos 18/14 pt, pré-textuais ou contadores específicos do TG ITA.
- Papel 210×297 mm, mancha 160×247 mm. Margens superior/inferior 30/20 mm; interna/externa 30/20 mm. Usar `data-paridade="impar"`/`"par"` em cada `.papel`: a margem esquerda é 30 mm no anverso e 20 mm no verso, independente do modo revista.
- Fonte: o template LaTeX fixa Arial; manter Liberation Sans como fallback explícito. O guia aceita Arial ou Times New Roman. Corpo 12 TeX pt, passo 21,75 TeX pt; converter valores TeX por `CSS pt = TeX pt × 72/72,27`. Não usar o passo do ITA nem `line-height:1.5` sobre a fonte CSS.
- A seção primária usa corpo 12, negrito e maiúsculas; secundárias usam corpo 12, negrito; terciárias e quaternárias usam corpo 12 regular conforme o DOCX. Títulos numerados ficam à esquerda, com separação número/título de 1 em definida em `titlesec`. Títulos sem número ficam centralizados. O texto fornece a capitalização dos títulos sem número e nomes como SUMÁRIO, LISTA DE FIGURAS, REFERÊNCIAS e RESUMO.
- O exemplo de capa do Guia UNIP 2025 mostra “NOME DO ALUNO” em maiúsculas, mas não formula uma regra geral explícita para a grafia dos nomes. No perfil, exibir os nomes dos autores em maiúsculas nas páginas pré-textuais usando `text-transform: uppercase`; manter o valor editável original sem convertê-lo no dado salvo.
- O modelo DOCX mostra a cidade como “CIDADE” tanto na capa quanto na folha de rosto. Exibir o campo de cidade dessas páginas em maiúsculas com `text-transform: uppercase`, sem alterar o valor salvo.
- O inspetor oferece um menu alfabético com os cursos de graduação do catálogo oficial da UNIP e a opção “Outro curso” para nomes personalizados. Um segundo menu permite especificar o título como bacharel, licenciado, tecnólogo ou outro título. O título escolhido e o curso aparecem na natureza do trabalho na folha de rosto; a fonte do catálogo está documentada em `frontend/src/perfis/cursos-unip.mjs`.
- O guia pede citação longa em tamanho 10, espaço simples e recuo esquerdo de 40 mm. O DOCX de exemplo especifica tamanho 11 para esse bloco; registrar essa divergência. O CSS preserva o tamanho 11 do ambiente `\\small`/modelo atual até que uma decisão institucional indique qual fonte prevalece. Não aplicar itálico ou sublinhado automaticamente.
- O guia pede notas, paginação, legendas e fontes de ilustrações em tamanho 10 e espaço simples. Citações curtas, corpo do texto e títulos usam 12. Para ilustrações, o guia determina identificação (termo, número, travessão e título) acima e fonte consultada abaixo, obrigatória mesmo para autoria própria. O DOCX de exemplo diverge e mostra a identificação abaixo em alguns exemplos; no perfil UNIP prevalece a instrução escrita do guia. O renderer UNIP põe a identificação antes da imagem e uma linha `Fonte:` editável depois dela.
- Para crédito padrão de autoria própria, a fonte deve sair como `Fonte: Elaborado pelo autor (ano).`, seguindo o DOCX. Preencher o ano atual automaticamente e mantê-lo editável, tanto na folha quanto no inspetor.
- Fólio externo: ímpares à direita, pares à esquerda, sem régua nem rodapé. Páginas `plain`/`empty` não exibem número; indicar isso com `data-estilo-pagina`. Não copiar numeração romana ou ordem pré-textual ITA sem fonte adicional.

## Limites que afetam a integração

O perfil está registrado no seletor e integrado ao paginador. Ao alterar o renderer, preservar a ordem da identificação e da fonte definida acima e adaptar os espaços de títulos/floats e contadores à classe `article`; não afirmar fidelidade integral apenas porque fontes e margens coincidem.

O guia define a ordem geral dos pré-textuais, mas suas coordenadas específicas devem vir do DOCX ou de referência visual. Não reutilizar as coordenadas ITA. A ficha catalográfica fica no verso da folha de rosto; o guia diz que esse verso não é contado nem numerado. Elementos pré-textuais são impressos no anverso, salvo essa ficha. Seções primárias começam em página ímpar. Essas regras de sequência e paginação dependem do paginador, não só deste CSS.

## Conferência

Abrir [index.html](index.html), que usa os CSS reais do editor e conteúdo sintético. Conferir ímpar/par, recuo de 12,5 mm, citação longa, fonte, títulos, líderes e impressão A4. O medidor deve ler os mesmos tokens do papel. Alternar com Artbook/TG ITA deve preservar seus estilos.

Para comparação LaTeX, gerar um corpus independente com `article` e a configuração. Registrar substituições de fonte/idioma exigidas pelo ambiente. Não chamar um ensaio com Liberation Sans de comparação pixel a pixel com Arial. Validar este arquivo com o `quick_validate.py` da skill-creator se disponível.
