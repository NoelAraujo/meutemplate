---
name: ita-tg-mockup
description: Revisar os mockups HTML do Trabalho de Graduação do ITA usando as regras fornecidas e as medidas das páginas do modelo PDF local.
---

# Especificações do mockup de TG do ITA

## Escopo e referências

Aplicar às páginas de `sections/` e à apresentação delas em `index.html`. Preservar conteúdo de exemplo, tema e dados do autor durante correções de layout. Esta é uma especificação local do mockup.

Fontes, relativas a este arquivo:

- [Modelo visual](Trabalhos_de_graduacao/4.Modelo_TG.pdf), páginas físicas 1–49.
- [Norma de TG](Trabalhos_de_graduacao/1.Norma_(TG).pdf).
- [Instruções do PDF final](Trabalhos_de_graduacao/5.Instrucoes_formato_Seguranca_Marcadores_(TG).pdf).

Para a aparência deste mockup, reproduzir o modelo renderizado. Registrar conflitos com a regra escrita; não afirmar que uma exceção visual é uma regra geral do ITA. Para um documento destinado à entrega, aplicar as exigências escritas da instituição.

## Como conferir

1. Ler este arquivo e o HTML correspondente.
2. Renderizar a página equivalente do PDF; extrair fontes/posições quando necessário. Não decidir itálico ou negrito apenas pela impressão visual.
3. Medir relativamente à borda do papel, não ao iframe ou à bancada. Converter pontos PDF: `mm = pt × 25,4 / 72`.
4. Corrigir HTML/CSS e conferir a página renderizada, inclusive dentro do índice. Padding lateral e flex-shrink podem deformar a folha.
5. Não declarar identidade completa se apenas o código foi inspecionado.

Medidas extraídas do PDF com PyMuPDF; coordenadas aproximadas referem-se aos limites do texto/desenho, não ao topo da caixa CSS. Tolerância visual de cerca de 1 mm para tinta e 0,5 mm para geometria do papel.

## Papel, fonte, cor e entrelinhas

- Todas as folhas: **A4, 210 × 297 mm**, brancas, sem redução de largura pelo flex.
- Texto e fios documentais pretos; cor na bancada/navegação é permitida.
- Times New Roman; fallback Liberation Serif/serif. Corpo **12 pt** justificado.
- Capítulos/seções/subseções: **18/14/12 pt**, negrito, à esquerda.
- Títulos sem número: **18 pt**, negrito, centralizados, caixa de frase.
- Dedicatória e epígrafe **não têm título** no modelo.
- Sem réguas decorativas sob títulos. Sem chips dentro das folhas.
- A instrução vermelha no cabeçalho do Registro é própria do exemplo.

A p.24 exige entrelinhas 1,5. O passo efetivo no Word do modelo, em corpo 12 pt, é **20,7 pt (7,3 mm)**. `line-height:1.5` no navegador dá 18 pt e comprime o texto. Para reproduzir a aparência, usar **20,7 pt** no corpo. Referências em espaço simples têm passo **13,8 pt**, mais uma linha vazia entre entradas. Listas e sumário têm passos específicos abaixo.

## Margens: regra escrita e exemplo diferem

A p.24 escreve esquerda/superior **30 mm**, direita/inferior **20 mm**. A margem esquerda efetivamente observada varia:

| Grupo | Esquerda medida | Direita | Arquivos |
| --- | --- | --- | --- |
| Verso, aprovação, agradecimentos, resumos, listas, sumário | 30 mm | 20 mm | 03–07 |
| Texto, referências, apêndice | **25 mm** | 20 mm | 08–10, páginas de conteúdo |
| Capa | moldura própria | moldura própria | 01 |
| Rosto | composição centrada na área 30–190 mm | — | 02 |
| Dedicatória/epígrafe | blocos posicionados | ver abaixo | 04 |
| Registro | formulário x≈25–184 mm | — | última folha de 10 |

Recuo de parágrafo nos capítulos/apêndices: **12,5 mm**. Na p.17, linhas corridas começam em **x≈25 mm** e a primeira em **x≈37,5 mm**. Não compensar a margem alterando o recuo. Agradecimentos p.vi: primeira linha x≈45 mm, recuo específico **15 mm** sobre margem30 mm.

## Paginação e ordem

- Capa não contada/numerada. Contagem começa no rosto, mas rosto/verso não exibem número.
- Primeiro fólio visível **iv**, aprovação; seguem v, vi, vii, folha vazia viii, ix/x, xi–xiv e xv/xvi no sumário quando necessário.
- Introdução continua a sequência em arábicos; o PDF de referência começa em **17**, e este mockup em **16**, pois seu sumário ocupa uma única folha.
- Fólios **12 pt regulares**, alto à direita, último algarismo em x≈190 mm.
- A tinta começa em y≈11,9 mm no PDF. A p.24 escreve 20 mm do topo. Para fidelidade visual usar a posição observada, documentando o conflito; não misturar alturas entre romanos/arábicos.
- Registro é último, não conta nem entra no sumário. O exemplo mostra49, mas a orientação escrita de não numerar a folha prevalece para esse elemento.
- Ordem: capa; rosto; verso com CIP/referência/cessão; aprovação; dedicatória; agradecimentos; epígrafe; resumo; abstract; listas; sumário; texto; referências; apêndices; anexos; glossário quando usado; registro.
- Pré-textuais **não são entradas do sumário** no exemplo. Errata, se usada, segue a tabela de ordem da instituição, sem posição inventada.

## 01 — Capa, p.1

- Moldura preta: x≈**26–192,8 mm**, y≈**30–274,5 mm**, espessura≈0,5 pt.
- Eixo central dos elementos≈109,5 mm. Instituto20 pt negrito/maiúsculas; marca do ITA extraída do PDF abaixo.
- Autor16 pt negrito, região y≈121 mm. Título20 pt negrito/maiúsculas, região y≈140–173 mm para quatro linhas; readequar os espaços para outra quantidade de linhas, conforme o modelo.
- Tipo20 pt **regular**, região y≈205 mm; ano20 pt **regular**, y≈213,5 mm.
- Curso26 pt negrito em **caixa de frase**, y≈241 mm. Sem cidade na capa e sem faixa dourada.

## 02 — Folha de rosto, p.2

- Eixo≈110 mm; autores16 pt negrito, regiões y≈36/46 mm.
- Título20 pt negrito, y≈68–100 mm no exemplo de quatro linhas.
- Orientadores12 pt regulares, y≈120–139 mm, passo20,7 pt. Co-orientadores y≈162–180 mm.
- Curso16 pt negrito/maiúsculas, y≈209 mm. Cidade/instituto12 pt regulares y≈248/253 mm; ano y≈265 mm.
- Sem fólio visível/moldura/régua. Não reduzir a largura A4 no contêiner flex.

## 03 — Verso/aprovação, pp.3–4

- CIP: títulos10 pt negrito à esquerda, y≈36/40 mm. Caixa x≈28,7–191,3 mm, y≈45,4–94,4 mm; corpo10 pt regular, passo≈11,5 pt, recuos internos e nomes em caixa normal.
- Referência: título12 pt negrito à esquerda, y≈115 mm; corpo12 pt/passo13,8 pt, inicia y≈125 mm.
- Cessão: título12 pt negrito à esquerda, y≈164 mm; rótulos10 pt **regulares**, valores12 pt. Permissão inicia y≈198 mm. Duas assinaturas, nome/endereço/CEP12 pt regulares.
- Aprovação: título20 pt negrito; declaração12 pt y≈75 mm; assinaturas centradas, fios y≈94/129/164 mm, nomes/papéis **12 pt regulares, sem itálico**. Data y≈223 mm. Fólioiv.

## 04 — Dedicatória/agradecimentos/epígrafe, pp.v–viii

- Dedicatória no **quadrante inferior direito**: x≈116,2 mm, largura≈74 mm, quatro linhas12 pt **regulares**, alinhadas **à esquerda dentro do bloco**, passo20,7 pt. Último texto termina y≈268 mm. Sem título. Posicionar o bloco, sem simular com grande margin-top.
- Agradecimentos: título18 pt negrito y≈36,5 mm (mais baixo que Resumo), corpo inicia y≈62,3 mm, justificado com recuo inicial15 mm.
- Epígrafe inferior direita: largura≈125 mm, borda direita x≈190 mm. **Citação12 pt em itálico**, alinhada à direita; atribuição12 pt **regular**. Linhas de citação y≈255/262 mm e atribuição y≈269 mm; último texto termina perto de274 mm. Sem título.
- Folha viii vazia no exemplo, com fólio no alto à direita.

## 05 — Resumo/Abstract, pp.ix–x

- Título18 pt negrito y≈29 mm; corpo inicia y≈55 mm.
- Parágrafo único12 pt justificado, **sem recuo**, passo20,7 pt. Resumo até500 palavras; Abstract é tradução.
- Preservar palavras-chave existentes se forem parte do conteúdo do mockup, mas não afirmar que aparecem nessa amostra do PDF.

## 06 — Listas, pp.xi–xiv

- Títulos18 pt negrito y≈29 mm; entradas y≈54–55 mm, fonte **12 pt**, passo **27,6 pt (9,7 mm)**.
- Figuras/tabelas: número + descrição + **pontos separados** + página alinhada à direita. Sem linha sólida. Descrições longas podem quebrar sem empurrar o número para fora da mancha.
- Siglas: código em x≈30 mm e descrição x≈67,5 mm; códigos **regulares**; sem líderes/numeração de páginas.
- Símbolos: descrição x≈42,5 mm; preservar estilo matemático individual em vez de aplicar negrito a todos.

## 07 — Sumário, pp.xv–xvi

- Título18 pt negrito y≈29 mm; primeira entrada y≈59 mm.
- Entradas12 pt: nível1 **maiúsculas/negrito**; nível2 **caixa de frase/negrito**; nível3 caixa de frase/regular. Fontes embutidas confirmam.
- Números níveis1/2 x≈30 mm; títulos nível1 x≈38,5 mm e nível2 x≈46,9 mm; nível3 recua≈4,2 mm.
- Passo subníveis≈19,8 pt; aberturas de capítulos≈25,8 pt. Pontilhado até a página à direita. Sem pré-textuais/Registro nas entradas. Continuar em nova folha quando preciso.

## 08 — Texto, p.17 em diante

- Esquerda visual25 mm; recuo inicial12,5 mm; corpo12 pt justificado/passo20,7 pt. Sem espaço extra arbitrário entre parágrafos.
- Títulos18/14/12 pt negritos, caixa de frase. Separação número/título conforme exemplo.
- Citação longa10 pt/espaço simples/recuo40 mm sobre a margem do texto.
- Figura centrada/legenda abaixo; tabela/legenda acima. Fios horizontais topo/cabeçalho/base, sem grade vertical/fundo colorido. Equações centradas/número à direita.
- Os capítulos são exemplos representativos, com folhas de continuação quando o texto ultrapassa A4; não há correspondência física1:1 com todas as páginas textuais do modelo.

## 09 — Referências, p.47

- Esquerda25 mm; título18 pt negrito centrado; corpo12 pt à esquerda, sem recuo, passo13,8 pt e linha vazia entre entradas.
- Há **negrito em títulos de algumas referências**, incluindo GRIPP/NASA; entradas de normas são regulares. Não eliminar todo destaque com base apenas em observação visual.
- Usar destaque coerente nos títulos das obras segundo o tipo de referência. Links pretos.

## 10 — Apêndices/anexos, p.48, e Registro, p.49

- Apêndice: **18 pt negrito à esquerda**, confirmado pela fonte embutida. SubtítuloA.1:14 pt negrito. Esquerda25 mm; corpo12 pt/passo20,7 pt, recuo12,5 mm inclusive no primeiro parágrafo.
- Letras identificadoras; apêndices após referências, anexos após apêndices; incluir no sumário.
- Registro: **folha externa A4**, formulário interno x≈25–184 mm/y≈38–257 mm (**159×219 mm**). Não substituir a folha por article160 mm; não deixar especificidade CSS anular dimensões da caixa interna.
- Usar tabela HTML real (`table`, `tr`, `th`, `td`), `border-collapse:collapse` e quatro colunas. Cabeçalho e campos5–12 usam `colspan="4"`; somente a linha1–4 tem quatro células. Contorno/grade únicos pretos≈0,75 pt. Cabeçalho12 pt regular com instrução vermelha. Não construir a grade com blocos separados ou cortar conteúdo com `overflow:hidden`.
- Campos1–12 contíguos: rótulos8 pt, valores9–10 pt. Resumo10 pt/passo≈17,3 pt e maior área do formulário.
- Campos2/3/9 reservados à Biblioteca. Campo10 inclui Nacional/Internacional. Grau de Sigilo com opções alinhadas. Sem nota adicional abaixo/sem fólio.

## Geometria no navegador e conferência final

- Todos os estilos ficam em [ita-document.css](ita-document.css), incluindo a base documental, as composições de cada seção e a interface do índice. Os onze HTMLs carregam somente esse arquivo; não usar blocos `<style>` nem atributos `style`. Regras específicas usam `:where(body.ita-secao-XX)` e as do índice `:where(body.ita-index)` para evitar colisões e preservar a especificidade. Papel, margens, fonte, corpo, títulos, fólios, líderes e impressão são definidos na base comum.
- Usar `body.ita-pretextual` para margem esquerda30 mm e `body.ita-textual` para esquerda25 mm. Exceções de composição definem variáveis ou posições locais, sem redefinir a largura/altura do papel.
- Folhas mantêm210×297 mm na tela e impressão; sem width:auto no mobile nem min-height:0 no print.
- Iframe210 mm não pode somar padding lateral do deck: isso desloca o papel e corta a direita. Usar padding horizontal0 ou ampliar o contêiner.
- @page A4/margin0. Conferir folha de rosto flex, ficha height:100%, formulário final e títulos longos: cascata/overflow já causaram falhas.
- Remover réguas/chips antigos do HTML/CSS, sem depender apenas de ocultá-los na impressão.
- Comparar cada tipo de página renderizada com o modelo: papel, margem esquerda, título/texto, fólio, tipografia, pontilhado e grade. Medir as caixas do navegador quando disponível. Registrar limitações reais da conferência.
