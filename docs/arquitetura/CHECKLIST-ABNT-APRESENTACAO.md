# Checklist de apresentação — o que a ABNT fixa, o que a instituição decide

> **Para que serve.** O editor tem quatro perfis (`tg-ita`, `tcc-unip`,
> `tese-ita`, `tese-unifesp`) e todos são variações da ABNT. Quando a
> universidade não publica exemplo de um elemento, o CSS fica com um buraco
> silencioso: nada quebra, nada avisa, e a folha sai diferente do que a banca
> espera. Esta lista existe para transformar esse silêncio em decisão.
>
> Toda linha tem duas perguntas: **a ABNT fixa isso?** e **o que o perfil faz
> hoje?**. Onde a ABNT fixa e o perfil não faz, é buraco. Onde a ABNT não fixa e
> o perfil não decidiu, é buraco também — só que o conserto é escolher e
> documentar, não copiar a norma.

## Como ler as colunas

| Coluna | Significado |
| --- | --- |
| **ABNT** | O que a norma vigente diz, com a norma e a seção. `—` quer dizer que a ABNT **não** trata do elemento: a instituição decide. |
| **Varia?** | `fixo` = a ABNT determina o valor; `livre` = cada instituição escolhe; `misto` = a ABNT fixa a existência ou a ordem, mas não o valor. |
| **Se calar** | O que fazer quando o documento da instituição não fala do elemento: `ABNT` = adota o padrão acima com segurança; `decidir` = escolher um valor, escrever no CSS e registrar a decisão. |
| **TG ITA / UNIP / ITA pós / UNIFESP** | `ok` segue a ABNT · `≠` a instituição manda diferente (a nota diz o quê) · `—` o perfil não tem o elemento · `?` a confirmar na fonte institucional |

Os códigos por perfil descrevem o **CSS e o gerador de hoje**, não a intenção.
Ver `frontend/css/tg-ita.css`, `tcc-unip.css`, `tese-ita.css`,
`tese-unifesp.css` e `frontend/src/perfis/pretextuais-{ita,unip,tese-ita,tese-unifesp}.mts`.

---

## 1. As normas e as edições vigentes

| Norma | Edição | O que governa |
| --- | --- | --- |
| ABNT NBR 14724 | **2024** (4.ª ed., 16.12.2024; versão corrigida 01.04.2025) | Trabalhos acadêmicos — apresentação. É a norma-mãe: formato, espaçamento, paginação, estrutura, ilustrações, tabelas |
| ABNT NBR 10520 | **2023** | Citações em documentos |
| ABNT NBR 6023 | **2025** | Referências — elaboração (substitui a 2018) |
| ABNT NBR 6024 | **2012** | Numeração progressiva das seções |
| ABNT NBR 6027 | **2012** | Sumário |
| ABNT NBR 6028 | **2021** | Resumo |
| ABNT NBR 6034 | **2004** | Índice |
| ABNT NBR 12225 | **2023** | Lombada |
| ABNT NBR 6029 | **2023** | Livros e folhetos |
| ABNT NBR 15287 | **2025** | Projeto de pesquisa — repete as regras de formato da 14724 |
| ABNT NBR 6022 | **2018** | Artigo em periódico |
| ABNT NBR 5892 | **2019** | Datas e horas — representação (2.ª ed.) |
| IBGE | **1993** (3.ª ed.) | Normas de apresentação tabular — é a norma que a NBR 14724 manda seguir para tabelas |

**Canceladas — não implementar:** a NBR 10522 (abreviação na descrição
bibliográfica) foi cancelada em setembro de 2003 sem substituta.

**NBR 6023:2025 não é reescrita:** o prefácio da própria norma diz que ela
"equivale ao conjunto ABNT NBR 6023:2018 e Emenda 1, de 21.05.2025". As
referências de livro e de artigo da edição de 2018 continuam válidas; o que mudou
está listado abaixo.

### O que mudou na NBR 14724:2024 (o que o CSS precisa acompanhar)

Levantado em [nota de orientação da UNIFAP](https://www2.unifap.br/educacaodocampo/files/2025/03/Nota_Orientacao_Sobre_Atualizacao_da_ABNT_NBR_14724_Trabalhos_Academicos.docx.pdf)
sobre a 4.ª edição:

1. **Não se divide o trabalho em capítulos** — a divisão é em **seções**.
2. **Epígrafe também nas folhas de abertura das seções primárias** (além da
   pré-textual), e nesse caso a citação segue a NBR 10520. A regra não vale para
   a epígrafe pré-textual.
3. **Título de tabela e de ilustração entra na exceção do espaço simples** — na
   2011 não estava na lista e saía em 1,5. A 2024 pede exemplo com título
   centralizado e recomenda que tipo, título, numeração, fonte e legenda
   acompanhem **a margem da ilustração**, não a da mancha.
4. **Ilustração do próprio autor declara isso na fonte** — "elaborado pelo
   próprio autor", "elaboração própria", "o próprio autor".
5. **Apêndice e anexo usam o mesmo destaque tipográfico das seções primárias.**

### O que mudou na NBR 6023:2025

Levantado no texto oficial da norma (3.ª ed., 21.05.2025):

| Item | Até 2018 | Na 2025 | Seção |
| --- | --- | --- | --- |
| Jurisprudência | data por extenso, sem expressão | precedida de "julgado em", com data abreviada | 7.11.3 |
| ISSN de periódico | elemento essencial | elemento complementar | 7.7.2, 7.7.3 |
| Coleção de periódico | exigia ISSN | não exige mais | 7.7.1, 7.7.3 |
| Suplemento ou número especial | podia ser omitido | deve constar após a data | 7.7.4 |
| Evento no todo | cidade obrigatória | cidade, **se houver** | 7.8.1, 7.8.2 |

Regras de apresentação que um CSS implementa (§6 e §8): espaço simples, alinhadas
à margem esquerda, uma linha em branco entre entradas; pontuação uniforme;
recurso tipográfico (negrito, itálico ou sublinhado) **uniforme em todas as
referências**, e nenhum quando a entrada é o próprio título; entrada em **letras
maiúsculas**; título em destaque e **subtítulo sem destaque**, depois de
dois-pontos; dois ou mais autores separados por ponto e vírgula; meses com as
três primeiras letras em minúsculas e ponto, **maio sempre por extenso** (Anexo A,
normativo); páginas não numeradas entre colchetes (§8.7.2).

### O que mudou na NBR 10520:2023

1. A chamada do autor **dentro dos parênteses** passa a ser grafada **só com a
   inicial maiúscula**: `(Silva, 2020)`, não `(SILVA, 2020)`.
2. Siglas continuam em caixa alta: `(FEAM, 2018)`.
3. Supressão de título sem autor usa **`[...]`**, não só reticências.
4. Título de uma palavra só **não** leva reticências.
5. "Grifo do autor" sai de uso — fica **"grifo nosso"** ou **"grifo próprio"**.
6. Não se usam aspas duplas dentro de aspas duplas; a de dentro é **simples**.

### A régua: o que a ABNT realmente fixa, e o que é convenção de manual

Antes da lista, a distinção que mais economiza tempo. O levantamento completo,
com a seção de cada regra e o URL da fonte, está em
[`REGRAS-ABNT-2026.md`](REGRAS-ABNT-2026.md).

**A ABNT FIXA** — não transforme em opção por instituição:

- **Margens 3 cm (topo e esquerda) e 2 cm (base e direita), espelhadas no verso**
  (14724:2024 §5.1). Margem não é escolha da instituição.
- **Fólio no canto superior direito, a 2 cm das bordas; no verso, superior
  esquerdo; pré-textuais contados e não numerados; o verso da folha de rosto não
  pode ser contado nem numerado** (14724:2024 §5.3).
- A4, texto preto, entrelinha 1,5 e espaço simples nas exceções (§5.1, §5.2).
- **No máximo cinco níveis de seção** — a seção quinária (6024:2012 §4.1 b).
- **Nenhum sinal entre o indicativo e o título**: "3 Método", nunca "3. Método"
  (6024:2012 §4.1 d).
- Títulos sem indicativo numérico **centralizados** (6024:2012 §4.1 h).
- **Moldura de tabela com no mínimo três traços horizontais e sem traço vertical
  externo** (IBGE §4.3.1 e §4.3.3).
- Ordem do rodapé da tabela: **Fonte → Nota geral → notas específicas**
  (IBGE §4.10 a §4.12).
- Tabela que continua: **"continua" / "continuação" / "conclusão"**, com fonte e
  notas só na página de conclusão (IBGE §8.3).
- **Fonte e legenda depois da ilustração** (14724:2024 §5.8) — o que varia é o
  alinhamento e o corpo, não o lugar.
- Referências separadas entre si por **uma linha em branco de espaço simples**
  (§5.2) e o trabalho **organizado em seções, não em capítulos** (§4.2.2).

**A ABNT NÃO FIXA** — é aqui que nasce o buraco. Busca textual nos PDFs oficiais
da 14724:2024 e da 15287:2025: as palavras `Times`, `Arial`, `recuo`, `1,25`,
`versalete` e o tamanho `10` têm **zero ocorrências**.

1. **Família tipográfica** — nenhuma norma nomeia família.
2. **Recuo de primeira linha** — o famoso 1,25 cm é 100% institucional.
3. **Corpo de citação longa, notas, fontes, legendas e paginação** — a norma só
   diz "menor e uniforme", sem número. O 10 é convenção.
4. **Alinhamento justificado** — convenção, não cláusula.
5. **Versalete** — ausente das normas.
6. **Destaque das seções e o mapa nível → caixa/estilo** — a 6024:2012 §4.1 j)
   **abre a escolha** e só exige hierarquia. "Primária em caixa alta e negrito"
   é convenção de manual, não cláusula.
7. **Tipografia da capa, da folha de rosto e da folha de aprovação** — a 14724
   fixa **só a ordem** dos elementos.
8. **Pontilhado do sumário e das listas** — ausente da 6027:2012 e da 6034:2004.
9. **"SUMÁRIO" em caixa alta e o tamanho do título** — a 6027 §6.1 só pede
   centralizado e "mesmo **tipo** de fonte".
10. **Alinhamento do título de tabela** e **caixa da palavra "Tabela"**.
11. **Valor do recuo da citação longa** — a 10520:2023 passou a exigir recuo
    *padronizado* e apenas **recomenda** 4 cm; o que é obrigatório é a
    uniformidade.
12. **Reinício da numeração de notas por capítulo** — recomendado, não exigido.
13. **Grafia de "julgado em"** (6023:2025 §7.11.3) — o exemplo oficial usa
    minúsculas e sem dois-pontos; manuais usam `Julgado em:`.
14. **Caixa de pessoa jurídica** — a própria 10520:2023 se contradiz (§6.1.1.2 ×
    Exemplo 3 de §5.1): deixe configurável.
15. **Sistema de chamada** (autor-data ou numérico), **ordenação das referências**
    e **onde a lista fica**.
16. **Ficha catalográfica** — depende do código de catalogação vigente e da
    biblioteca.
17. **Limites de resumo expandido e nota prévia** — fora da 6028:2021.
18. **Posição do fólio em livro e folheto** — a 6029:2023 §5.1 deixa a critério do
    projeto gráfico, desde que fora da mancha.
19. **Margem de encadernação** — não prevista em norma nenhuma.

O `Varia?` e o `Se calar` de cada linha da lista abaixo já refletem essa régua:
onde está `fixo`, o perfil que divergir está **errado**, não "adaptado"; onde
está `livre`, o perfil precisa **decidir e registrar**, porque a norma não vai
responder por ele.

---

## 2. O mapa

### 2.1 Papel, mancha e encadernação

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Tamanho do papel | A4 210 × 297 mm (14724:2024 §5.1) | fixo | ABNT | ok | ok | ok | ok |
| 2 | Margem superior | **3 cm** (14724:2024 §5.1) | fixo | ABNT | ≠ 30 mm | ≠ 30 mm | ≠ 30 mm | ≠ 30 mm |
| 3 | Margem inferior | **2 cm** (14724:2024 §5.1) | fixo | ABNT | ≠ 20 mm | ≠ 20 mm | ≠ 20 mm | ≠ 20 mm |
| 4 | Margem esquerda/interna | **3 cm** no anverso; **2 cm** no verso (14724:2024 §5.1) | fixo | ABNT | ≠ 25 mm no texto | ≠ 30 mm (espelha) | ≠ 30 mm | ≠ 30 mm |
| 5 | Margem direita/externa | **2 cm** no anverso; **3 cm** no verso (14724:2024 §5.1) | fixo | ABNT | ≠ 20 mm | ≠ 20 mm (espelha) | ≠ 20 mm | ≠ 20 mm |
| 6 | Margens na capa e no rosto | As mesmas do corpo — a norma não abre exceção (14724:2024 §5.1) | fixo | ABNT | ok | ? | ok | ≠ a capa começa na mancha (o `.docx` viola) |
| 7 | Frente e verso (frente única ou dupla face) | — | livre | decidir | ≠ anverso | ≠ `twoside` | ≠ `oneside` | ? |
| 8 | Espelhamento de margens ímpar/par | — | livre | decidir | ≠ não espelha | ≠ espelha | ≠ não espelha | ? |
| 9 | Lombada (14724:2024 §4.1.2 · NBR 12225:2023) | Nome do autor, título, cidade e ano, **na vertical** | misto | ABNT | — prevista na Tabela 3.1? **não** | ≠ opcional: 2 cm do topo e 3 cm da base, em três sentidos | — | ≠ prevista para capa dura (4.1.2) |
| 10 | Capa dura / encadernação | — | livre | decidir | — | — | — | — |
| 11 | Cor do texto | Preto (14724:2024 §5.1); ilustrações podem ser coloridas | fixo | ABNT | ok | ok | ok | ok |
| 12 | Uso de frente e verso na impressão | — | livre | decidir | ? | ? | ? | ? |

### 2.2 Tipografia do texto

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 13 | Família tipográfica | — | livre | decidir | ≠ Times New Roman | ≠ Arial | ≠ Latin Modern (Computer Modern) | ≠ Arial |
| 14 | Corpo do texto | — | livre | decidir | ≠ 12 pt | ≠ 12 pt (11,9552) | ≠ 12 pt (11,9552) | ≠ 12 pt |
| 15 | Entrelinha do texto | **1,5** (14724:2024 §5.2) | fixo | ABNT | ≠ 20,7 pt | ≠ 21,6687 pt | ≠ 17,9327 pt | ≠ 20,7 pt |
| 16 | Alinhamento do texto | — | livre | decidir | ≠ justificado | ≠ justificado | ≠ justificado | ≠ justificado |
| 17 | Recuo de primeira linha | — o "1,25 cm" é **institucional**: a norma não usa a palavra "recuo" | livre | decidir | ≠ 12,5 mm | ≠ 12,5 mm | ≠ 6,35 mm (1,5 em) | ≠ 12,5 mm |
| 18 | Espaço entre parágrafos | — | livre | decidir | ≠ 0 | ≠ 0 | ≠ 6 pt (`\parskip .5em`) | ≠ 0 |
| 19 | Itálico para estrangeirismo, nome científico, `in`, `et al.` | — (a NBR 14724 não fixa; é convenção) | livre | decidir | ? | ≠ indicado no guia | ? | ? |
| 20 | Corpo de citação longa | — | livre | decidir | ≠ 10 pt (modelo §4.2) | ≠ 10,9091 pt | ≠ 9,9626 pt (10 pt) | ≠ 11 pt |
| 21 | Corpo de nota de rodapé | Menor que o do texto (14724:2024 §5.2.1) | misto | ABNT | ≠ 10 pt | ≠ 10 pt | ≠ 9,9626 pt | ≠ 10 pt |
| 22 | Corpo de legenda e fonte de ilustração/tabela | Menor que o do texto (14724:2024 §5.9) | misto | ABNT | ≠ **não fixa** — 12 pt no modelo | ≠ 10 pt | ≠ 12 pt | ≠ 10 pt |
| 23 | Corpo da paginação (fólio) | Menor que o do texto (14724:2024 §5.3) | misto | ABNT | ≠ **não fixa** | ≠ 10 pt (guia) / 11 pt no arquivo | ≠ 12 pt | ≠ 11 pt |
| 24 | Corpo do texto na natureza do trabalho | Espaço simples (14724:2024 §5.2) | misto | ABNT | ? | ≠ 12 pt | ≠ 14,3462 pt | ≠ 12 pt |
| 25 | Aspas: simples dentro de duplas | NBR 10520:2023 | fixo | ABNT | ≠ indicado no guia UNIP | ≠ indicado | ? | ? |
| 26 | Travessão, meia-risca e hífen no lugar certo | — | livre | decidir | ok | ok | ok | ok |

### 2.3 Títulos e seções

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 27 | Numeração progressiva em arábicos (14724:2024 §5.4 · NBR 6024:2012) | Arábicos, do 1 ao 5.º nível; não passar da seção quinária | fixo | ABNT | ok | ok | ok | ok |
| 28 | Indicativo antes do título, separado por um espaço de caractere | NBR 6024:2012 | fixo | ABNT | ok | ok | ok | ok |
| 29 | Sem ponto, hífen ou travessão depois do indicativo | NBR 6024:2012 | fixo | ABNT | ok | ok | ok | ok |
| 30 | Hierarquia de destaque (primária → quinária) | Só exige **hierarquia**, e abre a escolha: "maiúscula, negrito, itálico ou sublinhado e outros" (6024:2012 §4.1 j). **"Primária em caixa alta e negrito" não é cláusula normativa** — é convenção de manual | misto | decidir | ≠ 18/14/12 pt negrito | ≠ 12 pt: primária caixa alta, terciária regular | ≠ 24,79/17,22/14,35 pt negrito | ≠ 13 pt negrito; primária caixa alta |
| 31 | Título de seção primária começa em página nova | — | livre | decidir | ≠ sim | ≠ sim (ímpar) | ≠ sim | ≠ sim |
| 32 | Título sem indicativo numérico — centralizado (14724:2024 §5.2.3) | Agradecimentos, listas, resumo, sumário, referências, glossário, apêndice, anexo, índice | fixo | ABNT | ok desde a correção | ok | ok | ok |
| 33 | Título que ocupa mais de uma linha | 2.ª linha abaixo da 1.ª letra da 1.ª palavra (NBR 6024:2012 §4.1 i) | fixo | ABNT | ok desde a correção | ok desde a correção | ok desde a correção | ok desde a correção |
| 34 | Separação título ↔ texto por uma linha de 1,5 | 14724:2024 §5.2.2 e §5.2.3 | fixo | ABNT | ? | ≠ indicado | ≠ medido | ≠ medido |
| 35 | Epígrafe na abertura de seção primária | **A norma NÃO prevê**: a epígrafe é elemento **pré-textual** (14724:2024 §4.2.1, Esquema 1: depois dos agradecimentos, antes do resumo) e o §5.2.4 só diz como formatá-la (do meio da mancha até a margem direita, na parte inferior). Não há cláusula que a autorize na abertura de uma seção | livre | decidir | — | — | — | — |
| 36 | Alíneas (a), b), c)…) e subalíneas | Recuo, minúscula, ponto e vírgula, última com ponto final | fixo | ABNT | ? | ≠ indicado no guia | ? | ≠ indicado |
| 37 | Sigla entre parênteses precedida do nome completo na 1.ª menção (14724:2024 §5.6) | Obrigatório | fixo | ABNT | — não trata | ≠ indicado (guia) | — | ≠ indicado (4.1.16) |

### 2.4 Paginação e fólios

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 38 | Onde a contagem começa | A partir da folha de rosto, contada e não numerada; **o verso da folha de rosto não pode ser contado nem numerado** (14724:2024 §5.3) | fixo | ABNT | ok | ok | ok | ≠ conta os pré-textuais e numera a partir da folha de identificação |
| 39 | Posição do número | **Canto superior direito, a 2 cm das bordas; no verso, superior esquerdo** (14724:2024 §5.3). A **norma UNIFESP 2.6** pede o texto a **1,5 cm** do topo, com o último algarismo a 2 cm da direita, e permite ("se quiser") o **título da seção no cabeçalho antes do número** | misto | ABNT | ≠ alto à direita | ≠ externo (ímpar direita, par esquerda) | ≠ alto à direita | ≠ 1,5 cm ✓ no pré-textual (rodapé centralizado) e **cabeçalho corrente** ✓ nas folhas de continuação — "Introdução \| 2" no alto à direita, como os dois templates. Divergência que fica: o modelo numera a folha de ABERTURA no pé; nós não a numeramos (norma 2.6) — ver §3.3 |
| 40 | Distância do número à borda | **2 cm do topo e 2 cm da direita** (14724:2024 §5.3) | fixo | ABNT | ≠ 2 cm, medido 1,19 cm | ≠ 2 cm da margem, medido 1,26 cm | ≠ 19,4 mm | ≠ 1,5 cm |
| 41 | Algarismos romanos nos pré-textuais | — a norma conta e **não numera** os pré-textuais | livre | decidir | ≠ romanos da aprovação em diante | ≠ não usa | ≠ romanos (`\frontmatter`) | ≠ romanos, minúsculos |
| 42 | Algarismos romanos nos pré-textuais | — | livre | decidir | ≠ romanos da folha de aprovação em diante | ≠ **não** — só arábicos | ≠ romanos (`\frontmatter`) | ≠ romanos, minúsculos |
| 43 | Páginas que não recebem número | Capa, rosto, ficha e aprovação contam sem número (14724:2024 §5.3); a **norma UNIFESP 2.6** acrescenta: "a página de início de cada seção é contada, porém não é numerada" — e a divisória também | misto | ABNT | ≠ capa e rosto | ≠ ficha não conta nem numera | ≠ capa e rosto | ≠ **abertura de seção e divisória contam sem número** ✓ (implementado). O MODELO diverge: numera a abertura no PÉ e as continuações no CABEÇALHO — ver §3.3 |
| 44 | Início da numeração visível | — | livre | decidir | ≠ a partir da introdução | ≠ a partir da introdução | ≠ a partir da introdução | ≠ a partir da folha de identificação |
| 45 | Apêndices e anexos continuam a numeração | 14724:2024 §5.3 | fixo | ABNT | ok | ok | ok | ≠ sim, continuando |
| 46 | Numeração por seção vs sequencial | — | livre | decidir | ≠ por capítulo (figuras) | ≠ sequencial | ≠ por capítulo | ≠ sequencial |

| 142 | Fólio em livro e folheto | Fora da mancha, a critério do projeto gráfico (NBR 6029:2023 §5.1) | livre | decidir | — | — | — | — |
| 146 | **A capa entra na contagem da numeração?** | A norma diz só que a contagem "inicia na folha de rosto" (14724:2024 §5.3) e **não diz** se a capa, que vem antes, é contada | misto | decidir | ≠ **conta**: o modelo imprime "iv" na 4.ª folha (capa, rosto, ficha, aprovação) | ≠ **não conta**: o manual manda contar "a partir da folha de rosto" e não contar o verso | ≠ o modelo da pós não tem capa e não numera as pré-textuais | ≠ **não conta**: a 4.ª folha (identificação) sai "iii" |

### 2.5 Elementos pré-textuais

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 47 | Capa — existência e ordem dos dados (14724:2024 §4.1.1) | Instituição, curso, autor, título, subtítulo, local, ano | misto | ABNT | ok | ok | ≠ o modelo da pós não tem capa | ok |
| 48 | Capa — caixa alta e negrito no título | — | livre | decidir | ≠ 20 pt negrito caixa alta | ≠ 14 pt negrito caixa alta | — | ≠ 14 pt negrito caixa alta |
| 49 | Capa — logomarca da instituição | Não prevê na 14724; a prática institucional inclui | livre | decidir | ≠ marca do ITA | — | — | — |
| 50 | Folha de rosto — dados (14724:2024 §4.2.1) | Autor, título, subtítulo, volume, natureza, orientador, local, ano | fixo | ABNT | ok | ok | ok (natureza + banca) | ok |
| 51 | Folha de rosto — natureza em corpo menor e espaço simples | 14724:2024 §5.2 | misto | ABNT | ? | ≠ 10 pt | ≠ 14,3462 pt | ≠ 12 pt, recuo de 8 cm |
| 52 | Ficha catalográfica — no **verso** da folha de rosto | 14724:2024 §4.2.1 | fixo | ABNT | ok | ok | ok | ok |
| 53 | Ficha catalográfica — não conta e não numera | 14724:2024 §5.3 | fixo | ABNT | ok | ok | ok | ok |
| 54 | Errata — página própria | 14724:2024 §4.2.1; na UNIP, logo após a folha de rosto (guia §3.2.1.3) | misto | ABNT | ≠ gerada, e **depois do sumário** (Tabela 3.1) | ≠ gerada, logo após a ficha | — | ≠ prevista, em papel avulso (4.1.5) |
| 55 | Folha de aprovação — dados (14724:2024 §4.2.1) | Autor, título, natureza, data de aprovação, banca, orientador | fixo | ABNT | ok | ok | ≠ banca na própria folha de rosto | ok |
| 56 | Folha de aprovação — data por extenso, linha individual por examinador | — | livre | decidir | ? | ? | ≠ banca após a natureza | ≠ membros com instituição |
| 57 | Folha de identificação (só UNIFESP) | Não existe na ABNT | livre | decidir | — | — | — | ≠ obrigatória |
| 58 | Dedicatória — página própria, sem título | Elemento **sem título e sem indicativo** (14724:2024 §5.2.4); do meio da mancha até a margem direita, na parte inferior | fixo | ABNT | ok | ok | — | ok |
| 59 | Agradecimentos — título centralizado | 14724:2024 §5.2.3 | fixo | ABNT | ok | ok | — | ok |
| 60 | Agradecimentos — citar financiamento e nº do processo | — | livre | decidir | — | — | — | ≠ obrigatório quando há fomento |
| 61 | Epígrafe pré-textual | Do meio da mancha até a margem direita, na parte inferior (14724:2024 §5.2.4) | fixo | ABNT | ok | ok | — | ≠ entre aspas, com autoria, metade inferior, à direita |
| 62 | Declaração de uso de IA generativa | Não existe na ABNT | livre | decidir | — | — | — | ≠ obrigatória, com texto padrão |
| 63 | Resumo — extensão (NBR 6028:2021: 150–500 palavras) e parágrafo sem recuo | Obrigatório | fixo | ABNT | ≠ até 500 palavras | ≠ 150 a 500 palavras, parágrafo único | — | ≠ resumo **estruturado** em quatro subdivisões (Objetivo, Métodos, Resultados e **Conclusões**), **sem recuo** — x=30,04 no `.docx` — e "recomenda-se não ultrapassar 500 palavras" (norma 4.1.12) |
| 64 | Palavras-chave — "Palavras-chave:", separadas por ponto e vírgula | NBR 6028:2021 | fixo | ABNT | ≠ separa por ponto | ≠ indicado (guia §3.2.1.8) | — | ≠ indicado |
| 65 | Abstract / resumo em língua estrangeira | Obrigatório (14724:2024 §4.2.1) | fixo | ABNT | ok | ok | ? | ≠ abstract **estruturado** (Objective / Methods / Results / **Conclusions**) |
| 66 | Lista de ilustrações — designação, travessão, título e página | 14724:2024 §4.2.1 | fixo | ABNT | ≠ "Lista de Figuras" | ≠ "LISTA DE ILUSTRAÇÕES" | — | ≠ só quando há 5 ou mais |
| 67 | Lista de tabelas | 14724:2024 §4.2.1 | fixo | ABNT | ok | ok | — | ≠ junto com a de figuras |
| 68 | Lista de abreviaturas e siglas | 14724:2024 §4.2.1 | misto | ABNT | ok | ok | — | ≠ lista única com símbolos |
| 69 | Lista de símbolos | 14724:2024 §4.2.1 | misto | ABNT | ok | ok | — | ≠ junto com a de siglas |
| 70 | Sumário — último pré-textual (NBR 6027:2012) | Obrigatório | fixo | ABNT | ok | ok | ok | ok |
| 71 | Sumário — **indicativos de seção alinhados à esquerda** | NBR 6027:2012 §5.1 (é regra: "são alinhados") | fixo | ABNT | ok | — não há coluna: o indicativo vai dentro do texto | ok | ok |
| 147 | Sumário — **títulos alinhados pela margem do indicativo mais extenso** | NBR 6027:2012 §5.2 — a norma **recomenda** ("recomenda-se"), não exige; o exemplo dela recua por hierarquia | misto | decidir | ≠ **alinhados** em 46,89 mm, como o modelo (níveis 2 a 4) | ≠ **indicativo em coluna de 1,5 em** na mancha (30,00 mm), título em 36,32 mm, com **pontilhado** e a página à direita — não é linear (medido no template oficial COMPILADO) | ≠ escalonado (o `tese.pdf` da pós não traz sumário) | ≠ **escalonado**, como o `.docx` (35,05 / 42,05 / 52,03 mm) — a norma 4.1.14 oferece escalonado **ou** linear |
| 148 | Sumário — entradas **sem indicativo** (REFERÊNCIAS, APÊNDICE A) | NBR 6027:2012 §5.2 (exemplo oficial) | misto | decidir | ≠ na **mancha** (30,01 mm), como o modelo — não na coluna dos títulos | ≠ na mancha, dentro do texto | — | ≠ na coluna do nível 1 |
| 149 | Sumário — **seção primária em caixa alta e negrito**, com vão extra antes | — a norma não trata do destaque; manda usar a mesma apresentação das seções (§6.2) | livre | decidir | — | — | — | ≠ caixa alta e negrito no indicativo **e** no título, com 2,11 mm a mais antes |
| 152 | **Página divisória de seção primária** | A NBR 14724:2024 §5.2.2 manda a seção primária começar em nova página (ou página ímpar, no frente/verso); a **norma da UNIFESP 2.4.3** oferece DUAS formas: (1) no topo da mancha, à esquerda, ou (2) numa **página divisória**, com o título na parte inferior alinhada à **direita** — e aí o texto começa na folha seguinte **sem repetir o título**. A divisória é **contada e não numerada** | misto | ABNT | — | — | — | ≠ implementada como opção (`temDivisorias`), desligada por padrão: o Template 1 a usa, o Template 2 não |
| 150 | Sumário — **quantos níveis** desce | A NBR 6024:2012 §4.1 b) admite até **5 níveis** (a seção quinária, `1.1.1.1.1`) | misto | ABNT | ≠ **5** ✓ | ≠ **5** ✓ | ≠ **5** ✓ | ≠ **5** ✓ (o `.docx` desenha a quinária) |
| 151 | **Elementos pré-textuais no sumário** | NBR 6027:2012 §6.3: pré-textuais **não podem** constar | fixo | ABNT | ok (não constam) | ok | ok | ≠ o `.docx` oficial **lista** Dedicatória, Resumo, Abstract e as listas — conflito real com a norma; decisão do dono, ver §3.3 |
| 72 | Sumário — paginação alinhada à direita | NBR 6027:2012 | fixo | ABNT | ok | ok | ok | ok |
| 73 | Sumário — pontilhado entre título e página | A ABNT **não** exige pontilhado | livre | decidir | ≠ pontilhado | ≠ pontilhado | ≠ pontilhado | ≠ pontilhado |
| 74 | Sumário — pré-textuais entram? | **Não podem constar** (NBR 6027:2012 §6.3) | fixo | ABNT | ≠ não entram | ≠ não entram | ≠ não entram | ≠ **entram** no modelo (Dedicatória, Resumo, listas) |

### 2.6 Elementos textuais

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 75 | Introdução, desenvolvimento, conclusão | Obrigatórios (14724:2024 §4.2.2) | fixo | ABNT | ok | ok | ok | ≠ e mais objetivos, revisão, métodos, resultados, discussão |
| 76 | Nome da seção final | — a NBR 6022:2018 trocou "Conclusão" por "Considerações finais" para artigo; para trabalho acadêmico a escolha é da instituição | livre | decidir | ? | ? | ? | ≠ **"Conclusões"**, no plural: o capítulo e a entrada do sumário do `.docx` oficial dizem "Conclusões" (a norma 4.2.8 titula a seção no singular — a lista e o exemplo divergem, como no resumo) |
| 77 | Referências dentro ou fora dos elementos textuais | A NBR 14724 põe referências nos **pós-textuais** | fixo | ABNT | ok | ok | ok | ≠ a norma da UNIFESP lista em 4.2.9, dentro dos textuais |

### 2.7 Elementos pós-textuais

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 78 | Referências — título centralizado, sem indicativo | 14724:2024 §4.2.3 | fixo | ABNT | ok | ok | ≠ é seção numerada? | ≠ é a seção "REFERÊNCIAS" numerada |
| 79 | Glossário — ordem alfabética | 14724:2024 §4.2.3 | fixo | ABNT | ok | — | — | — |
| 80 | Apêndice — identificação e destaque | "APÊNDICE A – TÍTULO", com o mesmo destaque das seções primárias (14724:2024 §4.2.3) | fixo | ABNT | ok | ok | ok | ≠ "**Apêndice 1 – Título**", numerado em **arábicos** e consecutivo (norma 4.3.1) ✓ implementado |
| 81 | Anexo — identificação e destaque | "ANEXO A – TÍTULO", mesmo destaque | fixo | ABNT | ok | ok | ok | ≠ "**Anexo 1 – Título**", em arábicos (norma 4.3.2) ✓ implementado |
| 82 | Índice (NBR 6034:2004) — entrada = cabeçalho + indicativo de localização (§3.1/§3.4) | **Opcional**; o título define a função (§6.4), o índice é impresso no **fim** (§5) e o subcabeçalho tem recuo progressivo (§6.7) | misto | ABNT | ok — bloco disponível (a **Tabela 3.1** do TG não o lista) | ok — o guia o lista como pós-textual **opcional** | ok — bloco disponível (o `tese.pdf` não o traz) | ok — bloco disponível (a norma não o cita) |
| 83 | Bibliografia consultada | Não é elemento da NBR 14724 | livre | decidir | — | — | — | ≠ prevista |
| 84 | Citação dos apêndices/anexos no texto | Devem ser citados (14724:2024) | fixo | ABNT | ? | ? | ? | ≠ em arábicos, sequencial |

### 2.8 Ilustrações, tabelas e quadros

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 85 | Identificação: termo + número + travessão + título | 14724:2024 §5.9 | fixo | ABNT | ok | ok | ≠ separador é travessão curto (`endash`) | ≠ ponto, não travessão |
| 86 | **Posição da identificação da figura** (acima ou abaixo) | — | livre | decidir | ≠ abaixo | ≠ acima (guia) | ≠ abaixo | ≠ abaixo |
| 87 | **Posição da identificação da tabela** | **No topo**, com número e título (IBGE 1993 §4.1, §4.2; 14724:2024 §5.9) | fixo | ABNT | ≠ acima | ≠ acima | ≠ acima | ≠ acima |
| 88 | **Posição da fonte** | **Imediatamente após a ilustração** (14724:2024 §5.8); o que varia é o alinhamento e o corpo, não o lugar | fixo | ABNT | ≠ dentro da legenda, entre parênteses | ≠ linha "Fonte:" abaixo da ilustração | ≠ junto do título | ≠ antes do título da figura; abaixo da tabela |
| 89 | Fonte obrigatória, inclusive para produção própria | 14724:2024 §5.9 | fixo | ABNT | ok | ok | ok | ok |
| 90 | Texto da fonte para produção própria | "Elaborado pelo autor" / "Elaboração própria" (14724:2024 §5.9) | fixo | ABNT | ≠ **dispensa** — e o modelo registra o conflito com a ABNT 2024 | ≠ obriga: "Elaborado pelo autor (ano)" | ? | ≠ indicado |
| 91 | Legenda e notas da ilustração | 14724:2024 §5.9 | misto | ABNT | ? | ≠ legenda editável | ? | ≠ notas após a fonte |
| 92 | Corpo e espaçamento da identificação, fonte e legenda | 10 pt e espaço simples (14724:2024 §5.9) | misto | ABNT | ≠ **não fixa** — 12 pt no modelo | ≠ 10 pt | ≠ 12 pt | ≠ 10 pt |
| 93 | Margem: a **identificação acompanha as margens da ilustração** | "tipo, número de ordem, título, fonte, legenda e notas acompanham as margens da ilustração" (14724:2024 §5.8 e §6.6). A norma **não fixa** alinhamento nem centralização do texto — só a caixa | misto | ABNT | ≠ a `ita.cls` usa a mancha inteira | ok | ok | ok |
| 94 | Tabela — moldura sem traços verticais nas laterais | IBGE 1993 §4.3.3 | fixo | ABNT | ≠ **não invoca o IBGE** | ≠ remete ao IBGE, sem detalhar | ≠ | ≠ |
| 95 | Tabela — no mínimo 3 traços horizontais (topo, cabeçalho, rodapé) | IBGE 1993 §4.3.1 | fixo | ABNT | ? | ? | ? | ? |
| 96 | Tabela — cabeçalho obrigatório | IBGE 1993 §4.4 | fixo | ABNT | ? | ? | ? | ? |
| 97 | Tabela — unidade de medida e indicador de linha | IBGE 1993 §4.5 e §4.6 | fixo | ABNT | ? | ? | ? | ? |
| 98 | Tabela — quadro é a mesma coisa? | Não: quadro usa traços em todos os lados | fixo | ABNT | — não menciona "quadro" | ≠ quadro é **tipo de ilustração** (guia §2.6) | — | ≠ guia trata quadro como ilustração |
| 99 | Tabela/quadro que continua em outra página | IBGE 1993 §8.3: a), c) cada página repete o **conteúdo do topo e o cabeçalho**; b) cada parte traz **"continua"** (1.ª) / **"continuação"** (demais) / **"conclusão"** (última); d) o **traço do rodapé** só na página da última linha; e) a **fonte/notas** só na página de conclusão | fixo | ABNT | ok | ok | ok | ok |
| 100 | Símbolos de célula vazia | `–` zero não arredondado · `...` não se aplica · `..` não disponível · `X` omitido · `0` arredondamento positivo · `-0` arredondamento negativo (IBGE 1993 §4.8.1), explicados em **nota geral** §4.8.2 | fixo | ABNT | — | — | — | ≠ quadro de símbolos no guia |
| 101 | Dados dentro da tabela | Arial, mínimo 10 (UNIFESP); IBGE padroniza | misto | decidir | ? | ? | ? | ≠ 10 pt |

| 140 | Ordem do rodapé da tabela | **Fonte → Nota geral → notas específicas** (IBGE 1993 §4.10 a §4.12) | fixo | ABNT | ≠ **fonte abaixo da grade** ✓, com o rótulo "Fonte:" do mockup medido, e **nota geral depois dela** ✓ | ≠ fonte abaixo ✓ (`legenda-unip-fonte`) + nota ✓ | ≠ fonte abaixo ✓ + nota ✓ | ≠ fonte abaixo ✓ (`unifesp-fonte`) + nota ✓ |
| 141 | Unidade de medida na tabela | No espaço do cabeçalho ou nas colunas indicadoras, **entre parênteses** (IBGE 1993 §4.6) | fixo | ABNT | ? | ? | ? | ? |

### 2.9 Equações e fórmulas

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 102 | Destaque no texto | 14724:2024 §5.9 | fixo | ABNT | ok | ok | ok | ok |
| 103 | Numeração entre parênteses, à direita | 14724:2024 §5.9 | fixo | ABNT | ok | ok | ok | ok |
| 104 | Entrelinha maior quando no meio do texto | 14724:2024 §5.9 | fixo | ABNT | ? | ? | ? | ? |
| 105 | Menção posterior só pelo número | Permitido (14724:2024 §5.9) | misto | ABNT | ? | ? | ? | ? |

### 2.10 Citações (NBR 10520:2023)

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 106 | Citação direta curta (até 3 linhas) | No texto, entre aspas duplas, com autor-data | fixo | ABNT | ok | ok | ok | ≠ aspas mantidas, mas a chamada é o **número** `(1)` |
| 107 | Citação direta longa (mais de 3 linhas) | Recuo de 4 cm, espaço simples, corpo menor, sem aspas | fixo | ABNT | ≠ 10 pt; recuo não enunciado → 4 cm | ≠ 4 cm e 10,9091 pt | ≠ 4 cm e 9,9626 pt | ≠ 4 cm e 11 pt |
| 108 | Sobrenome do autor na chamada | **Inicial maiúscula** dentro e fora dos parênteses (NBR 10520:2023) | fixo | ABNT | ok desde a correção | ok desde a correção | ok desde a correção | — não se aplica: a chamada é o número |
| 109 | Sigla na chamada | Caixa alta: `(FEAM, 2018)` | fixo | ABNT | ? | ? | ? | ? |
| 110 | `et al.` em itálico | NBR 10520:2023 | fixo | ABNT | ? | ? | ? | ? |
| 111 | Supressão de título sem autor | `[...]` | fixo | ABNT | ? | ? | ? | ? |
| 112 | Citação de citação (`apud`, em itálico) | NBR 10520:2023 | misto | ABNT | ? | ? | ? | ? |
| 113 | "Grifo nosso" / "grifo próprio" | NBR 10520:2023 | fixo | ABNT | ? | ? | ? | ? |
| 114 | Indicação de tradução/adaptação | NBR 10520:2023 | misto | ABNT | ? | ? | ? | ? |
| 115 | Sistema autor-data | Um dos dois sistemas aceitos (NBR 10520:2023) | misto | ABNT | ok | ok | ok | — **não usa** |
| 116 | Sistema numérico | O outro sistema aceito | misto | ABNT | — | — | — | ≠ **obrigatório**: implementado em `bibliografia-vancouver.mts` — `(1)`, `(1,4)`, `(1-3)`, `(1-3,7)` |

| 143 | Sistema numérico e notas de rodapé | **Não coexistem** (NBR 10520:2023 §6.2.2) | fixo | ABNT | — | — | — | ≠ a UNIFESP usa numérico; as notas precisam de outro recurso |

### 2.11 Referências (NBR 6023:2025)

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 117 | Ordenação alfabética (autor-data) ou numérica | Depende do sistema de citação | misto | ABNT | ≠ enunciada conforme o sistema (§5.5) | — guia **não enuncia** | ok alfabética | ≠ numérica, na ordem de citação (implementado) |
| 118 | Alinhamento à margem esquerda | NBR 6023:2025 | fixo | ABNT | ok | ok | ok | ok |
| 119 | Entrelinha simples | 14724:2024 §5.2 | fixo | ABNT | ok | ok | ok | ok |
| 120 | Separadas entre si por uma linha em branco simples | 14724:2024 §5.2 | fixo | ABNT | ok | ok | ok | ok |
| 121 | Sobrenome em caixa alta, restante em caixa de frase | NBR 6023:2025 | fixo | ABNT | ok | ok | ok | ≠ Vancouver: "Faylona JM." |
| 122 | Destaque do título (negrito ou itálico) | NBR 6023:2025 | misto | ABNT | ≠ subtítulo **sem** destaque; sem regra geral | ≠ negrito nos exemplos | ≠ negrito | ≠ sem destaque |
| 123 | Recuo pendurado | A ABNT não prevê pendurado | livre | decidir | ≠ não | ≠ não | ≠ não | ≠ sim, 7,5 mm — medido contra o `.docx` |
| 124 | Obra sem autor entra pelo título | NBR 6023:2025 | fixo | ABNT | ok | ok | ok | ? |
| 125 | `et al.` na referência | NBR 6023:2025 | misto | ABNT | ? | ? | ? | ≠ NLM: até 6 autores por extenso, do 7.º em diante "et al." |
| 126 | DOI, URL e data de acesso | NBR 6023:2025 | misto | ABNT | ? | ? | ? | ? |
| 127 | Repetição de autor na sequência | NBR 6023:2025 | misto | ABNT | ? | ? | ? | — não se aplica: a lista é numerada pela ordem de citação |

### 2.12 Notas de rodapé

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 128 | Dentro das margens | 14724:2024 §5.2.1 | fixo | ABNT | ok | ok | ok | ok |
| 129 | Filete de 5 cm a partir da margem esquerda | 14724:2024 §5.2.1 | fixo | ABNT | — **não trata notas de rodapé** | ≠ detalha (não enuncia filete) | ok (50 mm) | ok |
| 130 | 2.ª linha alinhada abaixo da 1.ª letra da 1.ª palavra | 14724:2024 §5.2.1 | fixo | ABNT | — não trata | ≠ indicado (§4.1.9) | ok | ok |
| 131 | Corpo menor e espaço simples | 14724:2024 §5.2.1 | misto | ABNT | — não trata | ≠ 10 pt | ≠ 9,9626 pt | ≠ 10 pt |
| 132 | Notas de fim (em vez de rodapé) | A ABNT trata de notas de rodapé | livre | decidir | — | — | — | — |

### 2.13 Diversos

| # | Elemento | ABNT | Varia? | Se calar | TG ITA | UNIP | ITA pós | UNIFESP |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 133 | Lombada impressa | NBR 12225:2023 | misto | ABNT | — | — | — | ≠ prevista para capa dura |
| 134 | Folha de registro do documento (FRD) | Não existe na ABNT | livre | decidir | ≠ obrigatória no ITA ✓ | — | ≠ **formulário da biblioteca** ✓ (`\itaFRD` do `ita.cls`, a última folha do `tese.tex`) | — |
| 135 | Páginas em branco para fechar paridade | — | livre | decidir | ? | ≠ sim | ? | ? |
| 136 | Ordem dos pré-textuais (14724:2024 §4.2.1) | Capa, rosto, ficha, aprovação, dedicatória, agradecimentos, epígrafe, resumo, abstract, listas, sumário | fixo | ABNT | ok | ok | — | ≠ com errata, identificação e declaração de IA |
| 137 | Uso de "p." / "f." / "v." nas referências e citações | NBR 6023:2025 e NBR 10520:2023 | misto | ABNT | ? | ? | ? | ? |
| 138 | Numeração de volume | 14724:2024 §4.2.1 | misto | ABNT | — | — | — | — |
| 139 | Trabalho em língua estrangeira (título bilíngue) | — | livre | decidir | — | ≠ opção no perfil | ≠ opção `eng` na classe | — |

| 144 | O trabalho **não** se divide em capítulos | Organiza-se em seções (14724:2024 §4.2.2); a palavra "capítulo" não deve aparecer | fixo | ABNT | ok | ok | ok | ok |
| 145 | Datas | Dia, mês e ano, em arábicos, separados por ponto e sem espaço; mês abreviado com as três primeiras letras minúsculas e ponto, **exceto maio, sempre por extenso** (NBR 5892:2019 §3.1) | fixo | ABNT | ? | ? | ? | ? |

---

## 3. Os buracos

### 3.0 Como um buraco é fechado, e como fica provado

Dois conferidores, porque são duas perguntas diferentes:

| Ferramenta | Pergunta | Precisa de |
| --- | --- | --- |
| `testes/mockup-tcc/conferir-perfis.py` | o CSS reproduz o **modelo da instituição**? | o PDF oficial da instituição |
| `testes/mockup-tcc/conferir-conformidade.py` | o CSS cumpre a **regra escrita**? | nada além do CSS |
| `testes/mockup-tcc/conferir-pretextuais-gerados.py` | o **gerador** produz a folha que o modelo tem? | o PDF/DOCX oficial da instituição |
| `testes/mockup-tcc/medir-sumario.py` | as **colunas do sumário** seguem o modelo do perfil? | o modelo (só para os números) |
| `testes/mockup-tcc/auditar-css.mjs` | alguma classe que o **CSS do perfil estiliza** o gerador não emite? | nada |
| `testes/mockup-tcc/conferir-citacoes.py` | a **seção citada** em cada item existe no levantamento? | nada |

O primeiro mede tinta contra tinta, âncora por âncora, nos quatro perfis. O
segundo abre `testes/mockup-tcc/conformidade/<perfil>.html` — uma amostra de cada
elemento — e lê o estilo computado, cobrando a cláusula que sustenta cada regra.
Ele também MEDE geometria onde a regra é uma relação entre duas caixas: a quebra
do título (2.ª linha sob a 1.ª letra) e a legenda da figura (mesma margem da
ilustração) não estão em nenhuma propriedade de CSS.
É o segundo que enxerga o buraco silencioso: onde a instituição não publica
exemplo, o primeiro não tem com o que comparar e o defeito passa.

O terceiro é o único que exercita o **código do editor**: ele roda o gerador de
pré-textuais de verdade, rasteriza o HTML no Chromium com o CSS real e compara a
tinta com o modelo — é ele que prova as folhas pré-textuais, que no mockup
estático não existem. Sem ele, um gerador podia estar errado sem que nada
avisasse.

O quarto existe porque o sumário tem uma geometria que os outros não alcançam: a
coluna em que o título começa depende do **conteúdo** (do indicativo mais largo do
documento), e o y de cada linha depende de quantas entradas vêm antes. Ele lê a
posição no DOM, não na tinta, e cobra uma regra por perfil — porque as
instituições escolheram desenhos diferentes (ver item 147).

Toda regra da tabela de conformidade carrega a **origem**: a norma e a seção, o
modelo da instituição, ou a decisão registrada no CSS.

### 3.1 Fechados nesta rodada

| # | Buraco | O que era | Conserto |
| --- | --- | --- | --- |
| 108 | Chamada do autor em caixa alta | `autorNaCitacao` devolvia `SILVA`, regra da NBR 10520 até 2018 | `frontend/src/bibliografia.ts` grafou a chamada em caixa de frase, mantendo a sigla de instituição em caixa alta; provado por `frontend/src/bibliografia.test.mjs` |
| 94-98 | Listra zebrada na tabela | o perfil acadêmico herdava o bege do Artbook (`--codetop`) e a tabela chegava listrada na banca | `frontend/css/academico.css` zera o fundo das linhas listradas nos quatro perfis |
| 20 e 107 | Citação longa em itálico, sem recuo e com o corpo do texto | `.citacao` do `artbook.css` é itálica e o perfil acadêmico não a corrigia; o TG ITA saía em 12 pt sem recuo nenhum | `tg-ita.css` (10 pt, recuo de 4 cm, espaço simples) e `tese-ita.css` (9,9626 pt, 4 cm). `tcc-unip` e `tese-unifesp` já estavam certos |
| 33 | Título de seção quebrado em duas linhas voltava para a borda da mancha | indicativo e título eram dois pedaços INLINE: a 2.ª linha não ficava sob a 1.ª letra da 1.ª palavra, como manda a NBR 6024:2012 §4.1 i | `academico.css` põe o título numa caixa própria (`display: flex`, só quando há indicativo) e a quebra acontece dentro dela. Medido nos quatro perfis, antes e depois — o conferidor passou a cobrar a regra |
| 32 | Pós-textuais do TG ITA alinhados à esquerda | o `tg-ita.css` não tinha regra de centralização para `capitulo-pos-textual`, então Apêndice, Anexo e Glossário saíam à esquerda — contra o modelo do ITA §4.3 e a NBR 14724:2024 §5.2.3. Achado pelo próprio conferidor | `tg-ita.css` centraliza; o `tcc-unip.css` passou a reconhecer o mesmo gancho, para os quatro perfis usarem um só |
| — | **A Tese ITA não tinha nenhuma folha pré-textual** (era o buraco T8 da fila) | `tese-ita` só sabia paginar o corpo: sem folha de rosto, sem ficha, sem sumário — um perfil que não produz documento entregável | `perfis/pretextuais-tese-ita.mts` gera as folhas na ordem da `ita.cls`; o MESMO bloco `pretextuais-ita` serve graduação e pós, escolhendo o gerador pelo perfil. Provado por `conferir-pretextuais-gerados.py`, que roda o gerador e compara a TINTA com `tese.pdf` página por página, e por `pretextuais-tese-ita.test.mjs` |
| — | Autor da folha de rosto dentro de `<p>` | `autoresEditaveis` devolve `<div>`, e um `<div>` dentro de `<p>` faz o navegador fechar o parágrafo — a folha inteira descia ~10 mm. O CSS estava certo; o HTML do gerador é que era inválido | o bloco de autor virou `<div class="ita-rosto-autor">`; teste de regressão em `pretextuais-tese-ita.test.mjs` |
| — | `[data-estilo-pagina]` nunca era escrito | três perfis tinham regra de CSS para `empty`/`plain` que **nunca casava**: o fólio das folhas pré-textuais saía vazio por acaso, não por decisão | `app/folhas.ts` marca `data-estilo-pagina="empty"` quando a folha é sem fólio (o `semFolio` mora direto na folha comum, ou dentro de `paginaEspecial` na pré-textual) |
| — | **A Tese UNIFESP não tinha nenhuma folha pré-textual** (a outra metade do T8) | só o corpo: sem capa, sem ficha, sem resumo estruturado — um perfil que não produz documento entregável | bloco **próprio** (`pretextuais-unifesp`, e não o da UNIP: são instituições diferentes e a lista de folhas diverge) + `perfis/pretextuais-tese-unifesp.mts`, na ordem da norma 4.1. Provado por `conferir-pretextuais-gerados.py` contra o `.docx` oficial e por `pretextuais-tese-unifesp.test.mjs` |
| — | **A capa na contagem da numeração** (item 146) | `numerarFolios` contava todas as folhas, sem distinguir o que cada manual manda. A UNIFESP quer o 1.º número na folha "iii" (norma 2.6) — logo a capa **não** conta; o manual da UNIP manda contar "a partir da folha de rosto" e não contar o verso — idem; mas o **modelo do TG ITA imprime "iv" na 4.ª folha**, ou seja lá a capa **conta** | `numerarFolios` ganhou um contador de FÓLIO separado do número da página, e cada gerador marca as folhas que não contam (`contaFolha: false`): UNIFESP na capa, UNIP na capa e na ficha, ITA TG em **nenhuma**. A primeira tentativa aplicou a regra da UNIFESP também ao TG ITA, e o conferidor pegou: `conferir-pretextuais-gerados.py tg-ita` prende "iv"/"v"/"vi" contra o `4.Modelo_TG.pdf` e o caso `tese-unifesp` prende "iii"/"iv" contra o `.docx` oficial, os dois com Δ ≤ 0,05 mm |
| — | **`[data-estilo-pagina]` só marcava `empty`** | as folhas pré-textuais COM número não tinham gancho, então a UNIFESP não conseguia pôr o fólio romano no pé (norma 2.6) | o paginador marca `pretextual` nas pré-textuais que exibem fólio, e a regra do perfil deixou de ser decorativa |
| — | **Capa da UNIFESP com cidade e ano na mesma linha** | quando o bloco do local trocou `grid` por `padding`, os dois `<span>` ficaram inline e saíram juntos — e nenhuma âncora cobria aquele trecho | `grid` de volta e duas âncoras novas ("São Paulo", "2026") no `conferir-perfis.py`, que agora exigem a LINHA EXATA (o mesmo texto aparece dentro da natureza do trabalho) |
| 82 | **O Índice não existia em gerador nenhum** | a NBR 6034:2004 o define (cabeçalho + indicativo de localização, §3.1/§3.4) e a NBR 14724:2024 o põe como **último** pós-textual (Esquema 1); o guia da UNIP o lista como opcional — e nenhum dos quatro perfis o produzia. As páginas de cada termo só existem **depois** de numerar as folhas: é o mesmo problema do sumário | `blocks/indice.mts` (puro) ordena sem acento e sem caixa, descarta o cabeçalho repetido, monta as **faixas** de páginas consecutivas (§6.12 a)) e separa as remissivas `ver` / `ver também` (§3.7); o bloco `indice` é pós-textual, com o campo `termos` (um por linha), e o paginador o abre como capítulo — é o último elemento. `preencherIndice` roda no fim do `paginar()` e escreve as páginas nos ganchos. Os **subcabeçalhos** entram pelo traço no começo da linha (`- Combate`, `-- Químico`), com o recuo progressivo do §6.7, e um subcabeçalho só aponta para a folha que traz o assunto **e** o aspecto; a folha que continua o índice repete o título e diz "(continuação)" (§6.8). Provado por `blocks/indice.test.mjs` (9 casos), por `paginar.indice.test.mjs` (7, com a faixa, o nível no DOM e a continuação) e por **5 regras comuns** do `conferir-conformidade.py`, uma delas **geométrica** (a escada do recuo, medida no DOM — as 4 primeiras tentativas mediam a borda do `<li>`, que o `padding` não move) |
| — | **O medidor falso contava uma lista como texto corrido** | o `test-dom.mts` estimava a altura pelo texto visível, e um `<ul>` de 25 entradas virava três linhas: um índice de 80 termos "cabia" numa folha só, e o caso de continuação (§6.8) não tinha como ser provado — o teste mediria uma mentira | `</li>` passou a encerrar **linha** no medidor (uma entrada = uma linha), que é o modelo certo para qualquer lista. A suíte inteira rodou depois (745 testes) e as 6 falhas de base continuam **as mesmas** — nenhuma nova. O caso de continuação foi conferido nos **dois** sentidos: com o aviso desligado, o teste falha |
| — | **A folha de continuação não tem `capituloId`** | o paginador só marca o `capituloId` na folha de **abertura** do capítulo, então um índice de várias folhas aparecia com uma só — e as folhas de continuação imprimiriam os próprios termos, fazendo o cabeçalho "achar a si mesmo" | o índice identifica as folhas dele pelo `data-id` do bloco em cada fatia (`folhaDoBloco`), que o `attr()` já emite; sem essa chave o subcabeçalho saía sem página e a marca de continuação não aparecia. Achado pelo próprio teste novo — e o mesmo defeito valia para a exclusão da busca |
| — | **O gancho do subcabeçalho vinha escapado do HTML** | o gancho é qualificado pelo pai (`cupim>combate`) e o `esc()` do bloco grava `&gt;`; o paginador procurava a chave crua no mapa, não achava, e o subcabeçalho saía **sempre** sem página — em silêncio | `preencherIndice` desescapa o atributo antes de consultar o mapa. O separador é o `>` porque é o que se lê na hierarquia; a alternativa seria um caractere de controle no DOM, que é pior de depurar |
| 63, 65 | **O resumo estruturado da UNIFESP saía com o valor em outra linha, recuado, e o rótulo no singular** | a norma 4.1.12 fecha as subdivisões do resumo estruturado e o `.docx` oficial (p.11) imprime cada uma com o **rótulo e o valor na MESMA linha**, começando na mancha (x=30,04). O gerador saía com o valor em **bloco** — linha própria, logo abaixo do rótulo — e o parágrafo recuado 12,5 mm (x=42,49): o `display: block` do `.pretextual-editavel` empurrava o valor para a linha de baixo, e o `text-indent` do `.par` do perfil recuava a linha do rótulo. De quebra, a 4.ª subdivisão saía no singular | `tese-unifesp.css` passou a `display: inline` no editável do resumo e `text-indent: 0` no parágrafo, e o rótulo virou **"Conclusões"** — "Conclusions" no abstract. O plural **não** é descuido: a norma **lista** "Conclusão" no singular, mas o **exemplo dela mesma** (p.37) e os **dois templates oficiais** imprimem "Conclusões:", e o produto reproduz o modelo que a instituição publica. Provado em duas camadas independentes: as âncoras novas do `conferir-pretextuais-gerados.py` medidas contra o `.docx` (x 30,00 × 30,04 — com o CSS antigo o conferidor acusa Δ +12,45 mm) e duas regras do `conferir-conformidade.py` (`display: inline` e `text-indent: 0`, que também acusam o CSS antigo); o `pretextuais-tese-unifesp.test.mjs` prende o plural e falha se o rótulo voltar ao singular |
| 32 (USP) | **O título sem indicativo não estava centralizado nos dois perfis da USP** | a NBR 14724:2024 §5.2.3 manda CENTRAR o título que não tem indicativo numérico (REFERÊNCIAS, APÊNDICE, ANEXO, ÍNDICE). A regra mora no CSS de CADA perfil acadêmico (não no `academico.css`), e o `css/usp-ifsc.css` nasceu sem ela: as Referências da USP sairiam à esquerda | uma regra no CSS da USP, e o `conferir-conformidade.py` passou a cobrir os SEIS perfis (172 regras): as regras comuns — inclusive esta — agora valem também para os dois templates novos. Foi o próprio conferidor que achou o buraco, na primeira vez que rodou com a USP na lista |
| 152 (frente/verso, USP) | **As medidas da USP não estavam presas por nenhuma ferramenta** | o `auditar-css.mjs` derivava o arquivo de CSS do NOME do perfil (`usp-ifsc-en.css` não existe — os dois compartilham um) e a lista de perfis era fixa em quatro, então o CSS novo não era auditado por ninguém | a auditoria passou a ler a lista de perfis e o CSS **do catálogo**, e cobre os seis perfis (a USP entrou com zero classe morta); o `conferir-conformidade.py` ganhou a amostra dos dois perfis da USP, com uma folha de VERSO, e as regras da mancha espelhada (anverso 30 mm, verso 20 mm), do título em caixa alta a 12 pt, do recuo de 1,3 cm e do fólio a 18,48 mm — as duas primeiras conferidas nos dois sentidos |
| 152 (frente/verso) | **A folha em branco de paridade era um `if (perfil === 'tcc-unip')` cravado no paginador** | o manual da UNIP exige o anverso em quatro lugares, e a ABNT 14724:2024 §5.2.2 admite as duas formas; mas o mecanismo estava partido em dois — as pré-textuais usavam o campo genérico `paridadeAlvo` (só a UNIP o preenchia) e a seção primária usava o nome do perfil cravado, então nenhum outro perfil conseguia imprimir frente e verso | um interruptor SÓ, "Frente e verso (anverso)", no bloco pré-textual dos três perfis, e **uma** condição no paginador (`frenteVerso`, calculada por `frenteVersoAtivo(doc)`) nos DOIS pontos — pré-textuais e seção primária. O padrão vem da instituição, no catálogo: a UNIP nasce **ligada**, TG ITA / Tese ITA / UNIFESP nascem **desligados**. A ficha catalográfica continua no VERSO (a exceção do manual). Provado por `paginar.frente-verso.test.mjs` (10 casos: o padrão de cada perfil, ligado e desligado, a seção primária no anverso e a ficha no verso) — conferido que **4 dos 10 falham** se a regra voltar a ser cravada no perfil |
| 134 | **A folha de registro aparecia num documento em branco** (e o mesmo valia para a Tese ITA) | o `temFolhaRegistro` nascia `true` — "obrigatória na versão final" — e a folha era empilhada sem nenhuma outra condição: o TG ITA recém-inserido terminava numa folha de formulário vazio. Pior: cada perfil se comportava de um jeito, porque só as Referências tinham o gate de conteúdo (`documentoTemConteudo`) | o `temFolhaRegistro` do catálogo nasce **`false`**, como as demais pós-textuais opcionais, e o paginador ganhou um gate único (`posTextuaisAtivas`) para TODAS as pós-textuais — referências, apêndice, anexo, glossário, índice e folha de registro: exige **conteúdo** (a pré-textual não conta) **e** o bloco pré-textual no documento; a referência continua entrando sempre que houver citação, porque é a única obrigatória. `folhaRegistroAtiva` passou a responder `false` para o campo ausente (antes dizia "ligada"), para o padrão do catálogo ser a única fonte de verdade — e o mesmo no inspetor. Provado por `paginar.pos-textuais.test.mjs` (15 casos: os quatro perfis com template recém-inserido, com conteúdo, e com conteúdo sem o bloco pré-textual; mais os interruptores ligados e o caso do Artbook) — conferido que **8 dos 15 falham** se o gate for removido |
| 54 | **Errata** não existia em nenhum gerador | o TG ITA (Tabela 3.1) e o TCC UNIP (guia §3.2.1.3) preveem a folha; o editor não a produzia | `temErrata`/`errata` nos dois blocos pré-textuais, folha com a lista de correções em duas colunas, botão de ocultar e caixa no inspetor. No ITA entra **depois do sumário** (ordem da instituição); na UNIP, logo após a ficha. Provado por `pretextuais-ita.test.mjs` e `pretextuais-unip.test.mjs` |
| 117-127 | **Referências no estilo Vancouver** (UNIFESP) | a UNIFESP não usa autor-data: a chamada é numérica, entre parênteses, e a lista segue a **ordem de citação**, com a entrada no formato NLM | `bibliografia-vancouver.mts` (autoria com 6 nomes + "et al.", artigo/livro/tese/capítulo, `(1)`, `(1,4)`, `(1-3,7)` e a abreviação de páginas do NLM) e `estilo-citacao.mts`, que escolhe o sistema **pelo perfil**. O `meio()` do registry passou a repassar o estilo — sem isso a lista saía numérica e a chamada no texto continuava autor-data. Provado por `citacao-vancouver.paginar.test.mjs` e por `conferir-pretextuais-gerados.py referencias-vancouver`, que mede a lista gerada contra o `.docx` oficial |
| — | **Campo lido pelo gerador e ausente do catálogo** | `pretextuais-tese-unifesp.mts` lia `orientadorInstituicao`, que não existia nos defaults: o campo não aparecia no inspetor e o `artbook.schema.json` (com `additionalProperties: false`) **recusaria** o projeto que o trouxesse | `orientadorInstituicao` entrou nos defaults de `pretextuais-unifesp`, e a regra "todo campo estático que um gerador lê existe no catálogo" ficou presa em `frontend/src/perfis/campos-dos-geradores.test.mjs` (conferido: sem o campo, o teste falha) |
| — | **`null` nos defaults derrubava o schema** | as três listas automáticas da UNIFESP (`temListaFiguras`, `temListaTabelas`, `temAbreviaturas`) têm três estados — sim, não e **automático** — e o automático é `null`. O schema tira o tipo do default (`typeof null === 'object'`), então o próprio default do bloco era recusado | `CampoCatalogo` ganhou `anulavel`, os campos de default nulo viram `booleano` anulável e o schema emite `anyOf: [boolean, null]` (mesma forma já usada no campo `m` do cabeçalho). Provado por `schema.test.mjs` |
| — | **A chave curta `U` não existia no codec Python** | o frontend grava o bloco UNIFESP como `"T":"U"`, mas `TIPO_PARA_CHAVE` em `backend/projeto_ndjson.py` não conhecia o tipo: o servidor escrevia o nome por extenso e não sabia reler a chave `U` | `'pretextuais-unifesp': 'U'` no codec; o teste "chaves curtas do frontend coincidem com o codec Python" prende as duas tabelas |
| — | **A skill da UNIFESP mandava editar o bloco errado** | `montarRegrasDoTemplate` tratava tudo que não fosse UNIP como ITA: a skill (e o `AGENTS.md`) da UNIFESP dizia para editar `pretextuais-ita` e ensinava campos de gênero e titulação que **não existem** naquele bloco — o agente criaria um campo inventado, que o schema recusaria | o bloco pré-textual virou um mapa por perfil (nome + chave curta) e a UNIFESP ganhou texto próprio, listando só `orientador`, `orientadorInstituicao`, `coorientador`, `temCoorientador`, `banca0..4`/`bancaNInstituicao` e `dataAprovacao`. `VERSAO_ARQUIVOS_INSTRUCOES` subiu para 6, senão as pastas já criadas ficariam com o texto errado para sempre |
| 147 | **A coluna de títulos do sumário do TG ITA marchava para a direita** | o CSS tinha `flex-basis` FIXO por nível (8,5 / 16,9 / 21 / 25,2 mm), então os títulos iam para 38,50 → 46,89 → 55,19 → 63,59 mm a cada nível. O modelo do TG faz o contrário: medidos os spans do `4.Modelo_TG.pdf`, os títulos dos níveis 2 e 3 começam **ambos** em 46,95 mm, com o indicativo recuando (30,01 → 34,25) — é a recomendação da NBR 6027:2012 §5.2 | `margensDosIndicativos` (em `pretextuais-ita.mts`) calcula a margem a partir do indicativo MAIS LARGO do documento, com 46,95 mm de piso, e emite `--ita-soma-num-*` no `<ul>`; o `tg-ita.css` lê a variável. Agora os títulos dos níveis 2-4 saem em 46,89 mm (modelo 46,95, Δ 0,06) e um indicativo de dois dígitos abre espaço em vez de invadir o título. Provado por `pretextuais-ita.test.mjs` e por `medir-sumario.py tg-ita modelo --conferir` |
| 147 (UNIFESP) | **A coluna de títulos do sumário da UNIFESP estava 1,9 mm à esquerda** | o `.docx` oficial tem coluna própria por nível — indicativo em 30,04 / 35,05 / 42,03 e título em 35,05 / 42,05 / 52,03 mm — e o nosso `.texto` começava em 33,12 / 41,35 / 51,59. Faltava a caixa do indicativo (o `gap` de um espaço não chega) | `flex-basis` por nível no `.num` (4,08 / 6,08 / 9,06 mm), com o nível 4 sem caixa (o modelo põe indicativo e título na mesma linha). Agora 35,04 / 42,04 / 52,02 (Δ 0,01). Provado por `conferir-pretextuais-gerados.py`, com âncora **por span** — a âncora por linha mede o x do INDICATIVO, e era por isso que a coluna do título nunca tinha sido conferida |
| 149 (UNIFESP) | **A seção primária do sumário da UNIFESP não saía em caixa alta nem em negrito** | o modelo traz o indicativo E o título em negrito e caixa alta, com 2,11 mm a mais de vão antes da linha (8,69 mm contra os 6,58 do passo). O CSS mirava `.indicativo` — classe que o **mockup** emite e o **gerador** não emitia: a regra valia só no conferidor, nunca no editor | o gerador passou a emitir `indicativo` nas entradas COM número, e a regra ficou em `.nivel-1.indicativo` (só a primária: no modelo as secundárias e terciárias são regulares e em caixa de frase). Provado por `pretextuais-tese-unifesp.test.mjs` e pela âncora "INTRODUÇÃO" |
| 128-131 | **As notas de rodapé do TG ITA não tinham decisão registrada** | o modelo oficial do TG **não trata** de notas de rodapé (nem exemplo, nem medida), e o perfil segue a ABNT por decisão própria — mas nada dizia isso | o `tg-ita.css` ganhou o bloco de decisão (filete de 5 cm do §5.2.1, espaço simples, 10 pt contra os 12 do texto, 2.ª linha sob a 1.ª letra), e o filete e o corpo já eram conferidos pelo `conferir-conformidade.py` nos quatro perfis |
| 9 | **A lombada** | o checklist dizia "a NBR 12225:2023 não foi obtida na íntegra", como se faltasse fonte. A **norma da UNIFESP tem a regra** (§4.1.2): é a parte dorsal da **versão em capa dura**, com autor, título, cidade e ano na vertical — e vários programas não a exigem | não é buraco de CSS: é PEÇA separada da encadernação. Virou decisão do dono (peça separada ou fora de escopo), com a norma citada |
| — | **Três regras de CSS sem fonte ou sem uso** | `.unip-legenda-multilinha` (o guia da UNIP não trata de legenda multi-linha e nenhum mockup a usa), `.unifesp-capa-instituicao` (não está na norma 4.1.1 nem em nenhuma das duas capas oficiais, que começam pelo nome do autor) e `.unip-float` (que era buraco: o mockup medido marca a figura como FLUTUANTE do LaTeX) | as duas primeiras foram removidas; o `unip-float` passou a ser emitido na figura da UNIP, e a auditoria ganhou a lista `REDUNDANTES` para não confundir redundância declarada com CSS morto |
| 150 | **O editor só tinha quatro níveis de seção** | a NBR 6024:2012 §4.1 b) admite **cinco** (a seção quinária), e os dois modelos oficiais desenham cinco: o sumário do `4.Modelo_TG.pdf` e o da UNIFESP chegam a `3.2.1.2.1`. O catálogo parava em `subsubsecao` — um trabalho com hierarquia de cinco níveis não era representável | o tipo `subsubsubsecao` entrou no `TIPO_BLOCO`, no catálogo (com o bloco no `registry` e na paleta), na normalização da IA, na TABELA DE VÃOS, no contador da numeração (indicativo de cinco partes, incluindo o dos apêndices) e no filtro do sumário dos QUATRO perfis, com o CSS dos quatro (o 5.º nível com o corpo e os vãos do 4.º, e a coluna própria no sumário do TG). O vão foi MEDIDO, não escolhido: no `Template_2` da UNIFESP (p.24) o vão depois do título quinário é 15,22 mm e o do quaternário 15,23 mm — o mesmo. Provado por `paginar.nivel-quinario.test.mjs` (o indicativo `1.1.1.1.1`, o contador próprio e a entrada no sumário dos quatro perfis) e pelo teste de cobertura do `projeto.test.mjs`, que exige um bloco de CADA tipo no documento de prova — foi ele que avisou que o tipo novo faltava no fixture |
| 134 | **A Tese ITA não tinha a Folha de Registro do Documento** | o formulário é o `\itaFRD` do `ita.cls` (l.1216) — doze campos, o MESMO do TG — e o `tese.tex` o chama na última linha, antes do `\end{document}`. O `tese-ita.css` já estilizava `.ita-frd` (`resumo` de 118 mm = o `\parbox[t][12cm]` do cls; `rotulo-campo` de 7,9696 pt = os rótulos `\scriptsize`): era CSS morto, sem gerador | `htmlFolhaRegistroTeseIta` monta o formulário com as classes medidas (rótulo em cima, valor embaixo, como o `tabularx` do cls) e a classificação derivada do tipo do trabalho (o cls imprime `TC`/`DM`/`TD`); a folha entra como ÚLTIMA página, fora da numeração e do sumário, com o interruptor `temFolhaRegistro` que o TG já tinha. Provado por `pretextuais-tese-ita.test.mjs` (os doze rótulos na ordem, a classificação por tipo e os campos 2/3 em branco) e por `paginar.divisorias.test.mjs` (é a última folha, não numerada, e desaparece com o interruptor), mais três regras de perfil no `conferir-conformidade.py` |
| 39 | **O corpo da UNIFESP não tinha cabeçalho corrente** | a norma 2.6 diz, sobre a numeração do texto: "se quiser poderá colocar o título de cada seção primária no cabeçalho **antes do número da página**". Os DOIS templates oficiais fazem isso nas folhas de continuação — "Introdução \| 2" a 14,42 mm do topo, à direita em 190,06 mm, 11 pt (`Template_2` p.20/23/24; `Template_1` p.20/21) — e o editor não tinha nada disso | o capítulo passou a carregar o **texto puro** do título (`tituloSecao`), o paginador marca as folhas de continuação com `cabecalhoCorrente`, e o `numerarFolios` guarda o número em `numeroCorrente` e **deixa o fólio do canto vazio** (senão o número sairia duas vezes). O `app/folhas.ts` desenha o cabeçalho e o `tese-unifesp.css` o posiciona na medida dos templates. Provado por `paginar.divisorias.test.mjs` (a abertura NÃO leva cabeçalho, a continuação leva a seção e o número, e o fólio fica vazio) e por duas regras de perfil no `conferir-conformidade.py` |
| 80, 81 | **A UNIFESP não tinha apêndice nem anexo** | a norma 4.3.1/4.3.2 pede o elemento "precedido da palavra Apêndice, identificado por **números consecutivos**, travessão e pelo respectivo título" — `Apêndice 1 – Questionário inicial (maternidade)`, e não as letras da ABNT. O bloco `pretextuais-unifesp` não tinha campo nenhum para isso | o perfil passou a usar o MESMO mecanismo da UNIP (`_posTextual`, que permite vários elementos com blocos dentro): o bloco ganhou `temApendice`/`tituloApendice`/`conteudoApendice` e os equivalentes de anexo — os MESMOS nomes do bloco da UNIP —, e `gerarPaginasPosTextuaisUnifesp` monta o rótulo em arábico. O esquema de IA passou a aceitar número no campo `letra` (`^[A-Z0-9]+$`), e as instruções do template explicam o grupo `__apendice-unifesp`. Provado por `pretextuais-tese-unifesp.test.mjs` (os três títulos, o `tituloDireto` do primeiro e o placeholder) e por `paginar.divisorias.test.mjs`, que pagina um documento com apêndice e confere a folha e o gancho do inspetor |
| 100 e 140 | **A tabela não tinha NOTA GERAL, e os sinais do IBGE não existiam no código** | o IBGE 1993 §4.8.2 manda explicar os sinais convencionais numa **nota geral**, e o §4.10 a §4.12 fixam a ordem do rodapé: **Fonte → Nota geral → notas específicas**. O bloco da tabela tinha só `credito` (fonte e notas no mesmo campo), e os seis sinais do §4.8.1 a)–f) não estavam em lugar nenhum do código — nem como catálogo, nem como conferência | `blocks/tabela-ibge.mts` (novo, puro) traz os seis sinais com a seção de cada um, `sinalDaCelula`, `sinaisUsados`, `celulasVazias` e `sinaisNaoExplicados`; o bloco ganhou o campo **`nota`** (a nota geral), renderizado DEPOIS da fonte nos quatro perfis, com `order: 4` no TG — sem `order` ela cairia no zero e subiria para cima da identificação. Provado por `tabela-ibge.test.mjs` (5 casos), por `tabela.test.mjs` (a ordem fonte → nota nos quatro perfis) e por uma regra de perfil no `conferir-conformidade.py` |
| 140 | **A fonte da tabela do TG ITA saía ACIMA da grade** | o mockup medido (`sections/08-textuais.html`) traz o `<caption>` acima e um `<span class="legenda">` com "**Fonte:**" DEPOIS da tabela — e o IBGE 1993 §4.10, que a NBR 14724:2024 §5.9 manda seguir, põe a fonte no rodapé. O gerador emitia UMA legenda (identificação + fonte juntas) e o `order: 1` do CSS subia as duas | a tabela passou a sair, nos QUATRO perfis acadêmicos, com **identificação acima e fonte abaixo**, cada uma com as classes que o CSS do perfil já estilizava (`legenda-ita` + `legenda-ita-fonte`, `legenda-unip-identificacao` + `legenda-unip-fonte`, `legenda-ita-tabela`, `unifesp-identificacao-tabela` + `unifesp-fonte`); o TG ganhou `order: 3` na fonte. O Artbook fica como estava: ali a legenda pertence à tabela inteira e sai uma vez, no fim. Provado por `tabela.test.mjs` (os quatro perfis) e por duas regras de perfil no `conferir-conformidade.py`, que cobram os `order` 2 e 3 |
| 43 | **A abertura de cada seção da UNIFESP era numerada** | a norma 2.6 é taxativa — "a página de início de cada seção é contada, porém **não é numerada**" — e todas as folhas do corpo saíam com o fólio no alto à direita | o paginador marca a folha que ABRE a seção (`semFolio`), mantendo a contagem: a folha some da numeração visível e o número das seguintes não anda. Vale para as seções primárias e para REFERÊNCIAS, que no modelo também é seção primária. Provado por `paginar.divisorias.test.mjs` (com uma tabela comprida, para haver folha de continuação de verdade — a continuação segue numerada) |
| 152 | **A página divisória da UNIFESP existia só no CSS** | o `.unifesp-divisoria` estava estilizado (título no pé, à direita, 20 pt negrito) desde que o perfil nasceu, e **nada o emitia** — nem o mockup, nem o gerador. A norma 2.4.3 (exemplo 2) e o `Template_1_com_paginas_divisorias.pdf` (p.19: título a 255,22 mm, alinhado à direita em 190,02, 14 pt, e o texto começando na p.20 SEM repetir o título) dizem o que ele é | o bloco `pretextuais-unifesp` ganhou `temDivisorias` (desligado por padrão: é opção do Template 1); o paginador emite uma folha antes de cada seção primária com o título, marcada `semFolio` — **contada e não numerada**, como a norma pede. Provado por `paginar.divisorias.test.mjs` (uma por seção, contada, e a folha do capítulo logo depois) e por duas regras de perfil no `conferir-conformidade.py` |
| 92 | **A identificação da tabela da Tese ITA saía ABAIXO da grade** | o `tese.pdf` (p.19) traz "TABELA 2.1 – Exemplo de uma Tabela" ACIMA dos filetes (identificação a 239,47 mm, primeiro filete a 251,04 mm), centrada e com o rótulo em caixa alta. O `.tese-ita.css` já estilizava `.legenda-ita-tabela` ("No modelo a legenda de TABELA fica acima da grade") — e o gerador não emitia a classe: a legenda saía abaixo, com a de figura | o bloco separa as duas: identificação ACIMA (`legenda legenda-ita-tabela`, rótulo em caixa alta pelo `text-transform` do perfil) e fonte ABAIXO (`legenda legenda-ita-fonte`), como manda a NBR 14724:2024 §5.8. Provado por `tabela.test.mjs` e por duas regras de perfil no `conferir-conformidade.py` |
| 148 | **As listas e o sumário da UNIP saíam SEM pontilhado** | o template oficial compila as entradas com o indicativo em coluna, pontilhado (`\cftdotfill`, `configurações.tex` l.51) e a página à direita — e o `.tcc-unip.css` já estilizava `.unip-lista-numero` / `.unip-pontilhado` / `.unip-lista-pagina`. O gerador emitia `<span>`/`<i>`/`<b>` **sem classe nenhuma**: nenhuma das três valia, e o sumário e as listas saíam sem pontilhado e sem coluna | o gerador emite as classes, com o indicativo separado do texto (`Figura 1.` / `1`) e o `<ul>` distinguindo sumário de lista. Provado por `pretextuais-unip.test.mjs` e por `medir-sumario.py tcc-unip` |
| — | **Eu tinha marcado a UNIP como "linear", olhando o gerador e não o modelo** | na rodada 5 concluí "linear: o indicativo vai dentro do texto" a partir do que o GERADOR fazia, e codifiquei isso no `medir-sumario.py` como `{"linear": 30.00}` — o conferidor passava a *exigir* o defeito. O template oficial (compilado agora) põe o indicativo em coluna de 1,5 em e o título em 36,32 mm | COMPILEI o template: `lualatex` na pasta `TemplateTCC_Unip_Noel` (o `pdflatex` não serve, o preâmbulo usa `fontspec`; a Arial não existe nesta máquina e a Liberation Sans, metricamente igual, entra no lugar). Daí saíram as medidas das p.7/9/13. A expectativa do conferidor virou `indicativo_na_mancha` + `primeira_coluna` |
| 99 | **A tabela partia entre páginas sem dizer que continuava** | o paginador já fatiava a tabela e já emitia a classe `tabela-continuacao`, mas nada escrevia as indicações do IBGE 1993 §8.3 b) — a parte do meio terminava como se a tabela acabasse ali, e o traço de fechamento (§8.3 d) aparecia em TODAS as partes | `indicacaoDaParte()` (em `blocks/tabela.mts`) decide o texto pela parte (`(continua)` / `(continuação)` / `(conclusão)`) e o bloco emite `tabela-ultima`, que o `academico.css` usa para zerar o traço nas partes que não são a última. Provado por `tabela.test.mjs`, por `paginar.documento.test.mjs` (a tabela de 120 linhas) e por duas regras novas no `conferir-conformidade.py` — uma cobra o traço ausente na parte do meio, a outra lê a indicação de cada parte no DOM |
| — | **A tabela da UNIFESP perdia o desenho medido do `.docx`** | o `tese-unifesp.css` estiliza `.unifesp-identificacao-tabela` (identificação acima, negrito, vão de 9,08 mm), `.unifesp-tabela` (grade afastada 4,32 mm) e `.unifesp-fonte` (fonte abaixo) — e o GERADOR não emitia nenhuma das três: a tabela saía com o `legenda` genérico DEPOIS da grade. Mesma família do `.indicativo` do sumário: a classe existe no mockup medido e não existe no gerador | o bloco emite as três classes na ordem do `.docx` (p.30), com a identificação repetida em toda parte (IBGE §8.3 a) e a fonte só na última (§8.3 e). Provado por `tabela.test.mjs` e por duas regras de perfil no `conferir-conformidade.py`, que agora cobram os vãos medidos |
| 93 | **A legenda da figura atravessava a mancha inteira** | a norma manda a identificação "acompanhar as margens da ilustração" (14724:2024 §5.8) e o `artbook.css` centraliza tudo na mancha: a legenda era uma caixa de 165 mm mesmo com a figura em 60%. Medidos, os DOIS modelos oficiais começam a legenda no x da imagem — TG do ITA (`4.Modelo_TG.pdf` p.26/40/42: 57,19 contra 56,81; 57,07 contra 56,81; 58,63 contra 58,76; 58,17 contra 57,91) e `.docx` da UNIFESP (p.24/26/27/28: Δ ≤ 0,33 mm) | o gerador envolve imagem e legenda numa `figura-moldura` que leva o MESMO teto de largura da imagem, e o `academico.css` centra a moldura na mancha com o texto à esquerda. Provado pelo `conferir-conformidade.py`, que passou a MEDIR as duas caixas no DOM (a amostra ganhou uma imagem de 60% e uma legenda longa de propósito) — conferido que a regra falha com a estrutura antiga. **Exceção do ITA (2026-12-17):** a `ita.cls` (pacote `caption`) compõe a legenda na mancha inteira, justificada, e só a centra quando cabe numa linha; medido num TG compilado com a classe (legenda de 30 a 190 mm com a figura em 70%). TG e Tese do ITA seguem a classe |
| 150 (UNIFESP) | **O sumário não tinha regra para o nível 5** | a NBR 6024 admite cinco níveis e o `.docx` da UNIFESP desenha a seção quinária a 65,05 mm; sem `.nivel-5` a entrada caía na mancha (30 mm) | `.nivel-5 { padding-left: 35mm }`; âncora nova no `conferir-perfis.py` ("3.2.1.2.1 Seção quinária"): 65,00 contra 65,05 do modelo. O editor ainda só oferece quatro níveis de bloco — ver §3.2 |
| 58, 61 | **Dedicatória e epígrafe do TG ITA ~2,7 mm abaixo do modelo** | as duas são ancoradas pelo rodapé e o alinhamento nunca tinha sido medido — o valor de `bottom` era a distância do modelo até a última linha, ignorando que a caixa de linha do Chromium desce mais que a do Word | `bottom` de 26 → 28,7 mm (dedicatória) e 22 → 23 mm (epígrafe), com a razão comentada no CSS; as duas entraram no caso `tg-ita` do conferidor, que agora mede o texto do modelo **palavra por palavra** (o y da 1.ª linha depende de quantas linhas o parágrafo ocupa) |

### 3.2 Abertos, e valem para todos ou quase todos

| # | Buraco | Por que importa | Onde mora o conserto |
| --- | --- | --- | --- |
| 9 | **Lombada** | **A norma da UNIFESP TEM a regra** (§4.1.2): é a "parte dorsal do trabalho **na versão em capa dura**", com autor, título, cidade e ano impressos na vertical, de cima para baixo — e vários programas **não a exigem**. Não é página do documento: é peça separada da encadernação | decisão do dono — peça separada (um PDF de lombada) ou fora de escopo, ver §3.3 |
| 100 | **Símbolos de célula vazia — falta o AVISO ao autor** | o IBGE 1993 §4.8.1 a)–f) define SEIS casos (`–`/`-`, `...`, `..`, `X`, `0`/`0,0`, `-0`/`-0,0`) — não há `/` — e o §4.8.2 manda explicá-los em **nota geral**. O **catálogo** dos seis sinais e o campo de nota geral **já existem** (`blocks/tabela-ibge.mts` + campo `nota`, provados por `tabela-ibge.test.mjs` e por duas regras de tabela); o que falta é **avisar** o autor — o `diagnostico.mts` grava metadados técnicos em `localStorage` e nada os consome, então um aviso ali seria invisível | a faixa de avisos (ver a linha "Os avisos do paginador são DESCARTADOS") — o `tabela-ibge.mts` já sabe QUAIS sinais faltam explicar |
| 35 | Epígrafe na abertura de **seção primária** | a norma **não** a prevê: a epígrafe é pré-textual (14724:2024 §4.2.1, Esquema 1) e o §5.2.4 só dá a formatação. Se o dono quiser oferecê-la, é decisão de produto — e entra no bloco de seção, não no pré-textual | campo no bloco de seção (decisão do dono, ver §3.3) |
| 90 | Fonte em ilustração do **próprio autor** | a ABNT 2024 manda declarar "elaborado pelo autor"; a UNIP obriga; o modelo do ITA **dispensa** e registra o conflito | decisão do dono — ver 3.3 |
| 63, 65 | **A extensão do resumo não é conferida** | a NBR 6028:2021 pede 150–500 palavras, o modelo do ITA até 500 e a UNIFESP "recomenda-se não ultrapassar 500" (4.1.12) — e nada no editor conta palavras. O resumo **estruturado** e o rótulo plural **já saíram** (ver §3.1) | contar as palavras é trivial; **avisar** depende da faixa de avisos — ver a linha seguinte |
| — | **Os avisos do paginador são DESCARTADOS** | o `paginar()` devolve `avisos` com problemas que são do AUTOR, não do desenvolvedor — "bloco mais alto que a coluna", "a figura na dobra começa numa página par" — e o `adapterVanilla.renderizar()` aproveita só `resultado.paginas`: os avisos somem sem chegar a ninguém. É isto que trava os itens 100, 82 e 63/65, os três parados no mesmo "falta tela" | uma faixa de **pendências** no editor. O texto já existe (o paginador o produz); o que falta é decidir **onde** ele mora — é decisão de produto, e resolve os três itens de uma vez |
| 151 | **Pré-textuais no sumário (UNIFESP)** | o `.docx` oficial lista Dedicatória, Resumo, Abstract e as listas no sumário; a NBR 6027:2012 §6.3 proíbe | conflito norma × instituição — decisão do dono, ver §3.3 |
| 82 | **Aviso ao autor sobre o cabeçalho do índice (§6.9.1)** | a NBR 6034 manda evitar artigo, adjetivo e conjunção no início do cabeçalho. **Transformar** é o que não se pode: cortar o "A" de "A Rocha" mutilaria um nome próprio. **Avisar** é o que falta — e depende do mesmo inspetor | a mesma faixa de avisos — a conferência do §6.9.1 precisa virar código puro, como a dos sinais do IBGE |
| 92 | **O resto do inventário do CSS** | o CSS tem regras medidas que o gerador não alcança; a lista fechada, com o que cada uma é, está no §3.2.1 | classe emitida ou a regra removida, conforme o caso |

### 3.2.1 Inventário do CSS que o gerador não emite

`node testes/mockup-tcc/auditar-css.mjs` renderiza todos os tipos de bloco em cada
perfil e compara as classes do CSS do perfil com as do HTML gerado. O que sobrou
depois das rodadas 7 a 17, e o que cada coisa é — a `tese-ita` já saiu da lista
(o `\itaFRD` fechou as últimas, e duas regras que não podiam casar foram
removidas: `.papel-folha-registro` e `.papel-em-branco` sem o sufixo, que o app
nunca emite — quem cria folha em branco é o perfil da UNIP, com
`.papel-em-branco-unip`):

**Hoje não há CSS morto de verdade.** O que a auditoria ainda lista é uma das
duas coisas, e as duas são declaradas:

1. **estado** que o documento de prova não alcança (a classe só aparece com uma
   opção ligada — foi por isso que `unifesp-divisoria` apareceu como morta até a
   rodada 10);
2. **redundante**, na lista `REDUNDANTES` do próprio script: o gerador usa
   `.legenda`/`.capitulo-pos-textual` e a regra já vale por `:is(...)`, mas os
   mockups medidos usam a classe antiga — apagá-la mudaria o mockup.

Três regras foram REMOVIDAS por não terem fonte nem uso: `.unip-legenda-multilinha`
(o guia da UNIP não trata de legenda multi-linha e nenhum mockup a usa),
`.unifesp-capa-instituicao` (não está na norma 4.1.1 nem em nenhuma das duas
capas oficiais, que começam pelo nome do autor) e as duas que não podiam casar
(`.papel-folha-registro`, `.papel-em-branco` sem sufixo). O `unip-float`, ao
contrário, era buraco: o mockup medido marca a figura como flutuante do LaTeX, e
a classe dá o vão de `--unip-float-gap` — passou a ser emitida.

### 3.3 Decisões que não são do agente

1. **Ilustração de produção própria.** A NBR 14724:2024 manda declarar
   "elaborado pelo próprio autor". A UNIP **obriga** a declaração. O modelo do
   ITA diz que "não é necessário nenhum tipo de citação" e registra, com todas as
   letras, que isso **não está em consonância com a ABNT 2024**. Como o ITA é a
   instituição que o próprio modelo representa, o editor não pode escolher
   sozinho: ou segue a instituição em cada perfil, ou padroniza na norma e avisa.
2. **Numeração de figuras: única ou por capítulo.** O modelo do ITA deixa "a
   critério do autor"; o perfil já decide por capítulo. Decisão registrada, mas
   não óbvia.
3. **Pré-textuais no sumário da UNIFESP (item 151).** A NBR 6027:2012 §6.3 é
   taxativa — "elementos pré-textuais **não podem** constar no sumário" — e o
   `.docx` oficial da UNIFESP **lista** Dedicatória, Agradecimentos, Declaração
   de uso de IA, Resumo, Abstract e as listas antes de "1 INTRODUÇÃO" (medido na
   p.13). Hoje o gerador segue a norma e o mockup de conferência segue o modelo,
   e é por isso que o `conferir-perfis.py` casa as linhas do sumário com o
   modelo enquanto o gerador produz outro conjunto. Não é para o agente escolher:
   ou o perfil reproduz a instituição (e o editor avisa que contraria a 6027), ou
   mantém a norma (e avisa que contraria o modelo da UNIFESP).
4. **A divisória e a abertura de seção da UNIFESP levam número?** A norma é
   taxativa nos dois casos (§2.4.3 para a divisória, §2.6 para a abertura:
   "contada, porém **não é numerada**"), e os DOIS templates oficiais **numeram**
   a abertura, com o fólio no **pé** (`Template_2`, p.19/21/22). O que já está
   feito: o **cabeçalho corrente** das continuações, com o número nele (é o que a
   norma permite e os dois templates fazem); a abertura e a divisória seguem sem
   número visível, pela norma. Resta UMA diferença para o dono decidir: o modelo
   imprime o número no pé da folha de abertura — ligar isso é trocar o `semFolio`
   da abertura por um fólio de rodapé.
5. **A lombada (item 9).** A norma da UNIFESP §4.1.2 a define (autor, título,
   cidade e ano, na vertical) para a **versão em capa dura**, e observa que
   alguns programas não a exigem; a UNIP dá medidas parecidas. Ela não é página
   do trabalho: é uma **peça separada** da encadernação, com outra largura. O
   editor entrega o PDF do documento — gerar a lombada seria um segundo produto
   (um PDF estreito, de uma página). Decisão do dono: peça separada ou fora de
   escopo.
6. **Oferecer epígrafe na abertura de seção?** A ABNT não prevê (a epígrafe do
   Esquema 1 é pré-textual), mas é prática corrente em monografias. Enquanto o
   checklist dizia "permitida pela 14724:2024", o item era um buraco de
   implementação; corrigido o texto, ele passa a ser escolha do dono — e o
   conserto (campo no bloco de seção) só vale se a resposta for sim.
7. **Publicar ou não o material de terceiros** (os PDFs das normas e os modelos
   `.docx`/`.cls`) — a fila de trabalho já trata disso em T4/T5.
8. **Quando as folhas pós-textuais existem** (decidido pelo dono). Um template
   recém-inserido **não** mostra referências, apêndice, anexo, glossário, índice
   nem folha de registro: elas só entram quando o documento tem **conteúdo** — a
   pré-textual não conta — **e** o bloco pré-textual está no documento. Dentro do
   grupo, a **referência é obrigatória** (não tem interruptor) e **todas as
   demais nascem desligadas**, inclusive a folha de registro, que o modelo do ITA
   diz ser obrigatória na versão final: ela é ligada no inspetor quando o trabalho
   vai para a entrega. O padrão do **catálogo** é a fonte de verdade —
   `folhaRegistroAtiva` responde `false` para o campo ausente, para não haver duas
   respostas para a mesma pergunta. Vale nos quatro perfis acadêmicos; no Artbook,
   que não tem pré-textual, a pós-textual (o índice) depende só do conteúdo.

9. **Frente e verso (as folhas em branco de paridade).** A ABNT 14724:2024
   §5.2.2 admite as duas formas — "nova página **ou** página ímpar, no
   frente/verso" — e cada instituição escolheu a sua: o **manual da UNIP exige o
   anverso**, em quatro lugares ("TODA SEÇÃO PRIMÁRIA DEVE SER INICIADA NO
   ANVERSO DA FOLHA, PÁGINA ÍMPAR" e "ELEMENTOS PRÉ-TEXTUAIS DEVEM SER
   IMPRESSOS NO ANVERSO DA FOLHA **COM EXCEÇÃO DA FICHA CATALOGRÁFICA**"), e os
   modelos do **TG ITA, da Tese ITA e da UNIFESP são só frente**. Decidido pelo
   dono: **um interruptor só**, "Frente e verso (anverso)", no bloco pré-textual
   de cada perfil — a UNIP nasce **ligada** (o manual dela exige) e os outros
   três nascem **desligados** —, com **uma** regra no paginador para os quatro.
   Antes o mecanismo era partido: as pré-textuais usavam o campo genérico
   `paridadeAlvo` e a seção primária usava um `if (perfil === 'tcc-unip')`
   cravado no meio do `montarPaginas`.

10. **A USP entra como DOIS templates, um por língua** (decidido pelo dono). O
   Pacote USPSC entrega o modelo do IFSC em português e em inglês, e a variação
   não é um parâmetro do documento: ela está espalhada em **linhas comentadas**
   dentro do `USPSC-pre-textual-IFSC.tex` (o `\titulo{}` português com o inglês
   logo abaixo comentado) e no preâmbulo dos dois `.tex` (idioma, estilo
   bibliográfico, código do Programa e a ordem resumo/abstract). Cada língua vira
   um template próprio (`usp-ifsc` e `usp-ifsc-en`) porque é isso que o aluno
   escolhe de fato na hora de escrever — e porque um seletor de "idioma" no meio
   do documento teria de mexer em campos espalhados. O layout é o mesmo, então os
   dois compartilham o `css/usp-ifsc.css`.

### 3.4 Por perfil

| Perfil | Pré-textuais que gera | O que falta |
| --- | --- | --- |
| `tg-ita` | capa, rosto, ficha, aprovação, dedicatória, agradecimentos, epígrafe, resumo, abstract, listas (figuras, tabelas, siglas, símbolos), sumário, errata, apêndices, anexos, glossário, referências, folha de registro — e o **índice** como bloco opcional | lombada · lista de ilustrações genérica |
| `tcc-unip` | capa, rosto, ficha, aprovação, dedicatória, agradecimentos, epígrafe, resumo, abstract, listas, sumário, errata, apêndices, anexos, referências — e o **índice** (o guia o lista como pós-textual opcional) | lombada · glossário |
| `tese-ita` | folha de rosto (com natureza e banca), verso com CIP + referência + cessão, dedicatória, agradecimentos, epígrafe, resumo, abstract, listas e sumário — mais a errata e o índice opcional | glossário · lombada |
| `tese-unifesp` | capa, folha de rosto, ficha no verso, folha de identificação, folha de aprovação, declaração de uso de IA, resumo e abstract **estruturados**, sumário, listas, errata e as demais folhas opcionais — com as referências e as chamadas no estilo **Vancouver** | bibliografia consultada · lombada · exportação LaTeX do estilo numérico (`toTeX` ainda devolve vazio nos perfis acadêmicos) · botão na interface para trocar o sistema de citação |
| `usp-ifsc` | **em andamento** — o corpo já sai no modelo (Latin Modern Roman 12/1,5, títulos em Latin Modern **Sans** caixa alta, mancha ESPELHADA 30/20 no anverso e 20/30 no verso, fólio no alto à direita a 18,48 mm) | **o gerador das folhas pré-textuais** (capa, rosto, ficha, errata, aprovação, dedicatória, agradecimentos, epígrafe, resumo, abstract, listas e sumário) · as regras de CSS dessas folhas (entram junto com o gerador, para a auditoria não acusar regra sem quem a emita) · o `frenteVerso` do bloco pré-textual nasce **ligado** (o modelo é `twoside, openright`) · o estilo de citação **numérico da ABNT** (`abntex2-num`), que não é o autor-data nem o Vancouver |
| `usp-ifsc-en` | **em andamento** — o MESMO layout e o mesmo CSS do `usp-ifsc`; muda a língua | o mesmo do `usp-ifsc`, mais o que é da língua: `\selectlanguage{english}`, o estilo numérico **em inglês** (`abntex2-numeng`) e o **abstract ANTES do resumo** (o modelo em português faz o contrário) |

**O sumário, perfil a perfil** (tudo medido com `medir-sumario.py`, que também
cobra a regra de cada um):

| Perfil | Desenho | Coluna dos títulos | Fonte da regra |
| --- | --- | --- | --- |
| `tg-ita` | indicativos à esquerda, títulos alinhados | 46,89 mm nos níveis 2 a 4 (o modelo: 46,95) | `4.Modelo_TG.pdf` + NBR 6027:2012 §5.2 |
| `tcc-unip` | indicativo em coluna, **sem recuo por nível** (`\cftsecindent 0pt`) | indicativo na mancha (30,00 mm), título em 36,32 mm | template oficial compilado (`main.pdf` p.13) |
| `tese-ita` | escalonado, como o `\tableofcontents` | por nível (sem evidência: o `tese.pdf` da pós não traz sumário) | — |
| `tese-unifesp` | **escalonado** (a norma oferece escalonado ou linear) | 35,05 / 42,05 / 52,03 mm por nível | norma 4.1.14 + `.docx` oficial p.13 |

**O índice, perfil a perfil.** O bloco é o mesmo nos quatro (a NBR 6034 não muda
por instituição) e nenhum dos quatro **modelos** oficiais traz um índice — o que
muda é só se a instituição o prevê: a UNIP o lista como pós-textual opcional, a
Tabela 3.1 do TG ITA não o inclui, e a norma da UNIFESP não o cita. Duas coisas
da NBR 6034 ficam **declaradamente de fora**, e as duas por não serem mecânicas:

- **§6.5** (recomendação) — imprimir no canto superior externo de cada página as
  letras iniciais ou a 1.ª e a última entradas. É recomendação, e depende de
  cabeçalho corrente, que só a UNIFESP tem;
- **§6.9/§6.9.1** — "evitar artigos, adjetivos e conjunções no início dos
  cabeçalhos" é orientação a quem **elabora** o índice. O editor não corta o
  cabeçalho que o autor escreveu: cortar o "A" de "A Rocha" mutilaria um nome
  próprio. Um **aviso** ao autor (não uma transformação) depende do inspetor de
  índice, como o aviso dos sinais do IBGE depende do inspetor de tabela — os dois
  estão na mesma família, e a §3.2 os registra juntos.

## 4. Fontes

### O levantamento completo

- [`REGRAS-ABNT-2026.md`](REGRAS-ABNT-2026.md) — 241 regras no formato
  `REGRA | SEÇÃO | FONTE`, cobrindo as treze normas mais a 14724:2024, com a
  seção **"Onde a ABNT deixa em aberto"** e uma lista de **lacunas e incertezas
  declaradas** (a NBR 12225:2023 não foi obtida na íntegra; as regras de lombada
  estão marcadas como edição 2004 superada, sem cláusula inventada). É a fonte
  deste checklist.

### Normas e reproduções

- ABNT NBR 14724:2024 — sumário de seções conferido em cópia publicada pela
  [UFES](https://engenhariaedesenvolvimentosustentavel.ufes.br/sites/engenhariaedesenvolvimentosustentavel.ufes.br/files/field/anexo/abnt_nbr_14724.pdf).
- Mudanças da 4.ª edição — [nota da UNIFAP](https://www2.unifap.br/educacaodocampo/files/2025/03/Nota_Orientacao_Sobre_Atualizacao_da_ABNT_NBR_14724_Trabalhos_Academicos.docx.pdf).
- NBR 6027:2012 — [guia rápido do Unichristus](https://unichristus.edu.br/downloads/biblioteca/Guia-rapido-de-Sumario-ABNT-NBR-6027.pdf).
- NBR 10520:2023 — [resumo das mudanças da UFMG](https://sites.arq.ufmg.br/biblioteca/wp-content/uploads/2024/05/Cita%c3%a7%c3%b5es.pdf).
- IBGE, *Normas de apresentação tabular*, 3.ª ed., 1993 —
  [PDF no site do IBGE](https://biblioteca.ibge.gov.br/visualizacao/livros/liv23907.pdf).
- Regras da 14724 reunidas com número de seção — manual da
  [UFSJ](https://repositorio.ufsj.edu.br/server/api/core/bitstreams/659b26e2-ca8a-4661-89b0-09ff8a8a0816/content).

### Modelos institucionais (locais, em `testes/mockup-tcc/`)

- `Tese_ITA_Pos/` — `ita.cls` (pós-graduação do ITA) e o `tese.pdf` compilado.
- `Tese_Unifesp/` — normas 2026 e os `.docx` oficiais.
- `TemplateTCC_Unip_Noel/` — guia UNIP 2025 e o template, **com as fontes LaTeX**.
  Ele COMPILA, e é a melhor fonte de medida da UNIP: `lualatex main.tex`
  (`pdflatex` não serve — o preâmbulo usa `fontspec`). A Arial não existe nesta
  máquina; trocar por **Liberation Sans**, que é metricamente igual, dá o PDF
  inteiro sem erro. As medidas das listas e do sumário da UNIP saíram daí
  (p.7/9/13) — ver o item 148 do §3.1.
- `Trabalhos_de_graduacao/` — norma processual do TG e o `4.Modelo_TG.pdf`,
  que é onde estão as regras **escritas** de formatação do ITA.
