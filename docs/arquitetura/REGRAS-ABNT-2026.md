# Regras ABNT de apresentação — checklist de layout (verificado em 2026)

> Levantamento para implementação em CSS de um editor de trabalhos acadêmicos.
> Cada regra traz a norma, a **edição vigente**, o **número da seção** e o **URL da fonte**.
> Onde não consegui confirmar edição ou seção, está escrito **INCERTO** — nada foi chutado.
> Regras de apresentação visual estão priorizadas; paráfrases de uma linha, sem reproduzir texto longo das normas.

## 0. Edições vigentes confirmadas (2026)

| Norma | Título vigente | Edição vigente | Status | Como confirmei |
|---|---|---|---|---|
| NBR 6023 | Informação e documentação — Referências — Elaboração | **2025** (3.ª ed., 21.05.2025, 68 p.) | Vigente; cancela a 2018 | Capa + Prefácio do PDF oficial |
| NBR 6024 | Numeração progressiva das seções de um documento — Apresentação | **2012** (2.ª ed.) | Vigente | buscanormas + texto oficial |
| NBR 6027 | Sumário — Apresentação | **2012** (2.ª ed., 11.12.2012) | Vigente (08/2022 = *confirmação*, não nova edição) | buscanormas + texto oficial |
| NBR 6028 | Resumo, **resenha e recensão** — Apresentação | **2021** (2.ª ed., 18.05.2021, 3 p.) | Vigente | Capa do PDF + buscanormas |
| NBR 6034 | Índice — Apresentação | **2004** (2.ª ed.) | Vigente | buscanormas + texto oficial |
| NBR 12225 | Lombada — Apresentação | **2023** (⚠️ substitui a 2004) | Vigente | buscanormas |
| NBR 10520 | Citações em documentos — Apresentação | **2023** (19.07.2023) | Vigente; cancela a 2002 | Capa do PDF + buscanormas |
| NBR 15287 | Projeto de pesquisa — Apresentação | **2025** (3.ª ed., 18.03.2025, 9 p.) | Vigente; cancela a 2011 | Capa + Prefácio do PDF oficial |
| NBR 6022 | Artigo em publicação periódica técnica e/ou científica — Apresentação | **2018** | Vigente | buscanormas |
| NBR 6029 | Livros e folhetos — Apresentação | **2023** (⚠️ substitui a 2018) | Vigente | buscanormas |
| NBR 5892 | Representação e formatos de tempo — Datas e horas — Apresentação | **2019** (2.ª ed., 28.11.2019, 4 p.) | **Vigente — NÃO foi cancelada** | Capa do PDF oficial |
| NBR 10522 | Abreviação na descrição bibliográfica | 1988 | **CANCELADA em 09/2003, sem substituta** | buscanormas |
| IBGE | Normas de apresentação tabular | **3.ª ed., 1993** (62 p., ISBN 85-240-0471-1) | Vigente (citada pela NBR 14724:2024) | Folha de rosto + referências da NBR 14724:2024 |

**Bônus obrigatório para layout:** a **NBR 14724:2024** (4.ª ed., 16.12.2024) — *Trabalhos acadêmicos — Apresentação* — é a norma-mãe que fixa margens, fonte, espaçamento e paginação. A NBR 15287:2025 (projeto de pesquisa) repete literalmente as mesmas regras gerais. Ver seção própria abaixo.

### Correções às premissas da tarefa
- **NBR 6028:2021** está correta quanto ao ano, mas o título real é *"Resumo, resenha e recensão — Apresentação"*. Ela **não trata de resumo expandido nem de nota prévia** (busca textual: termos ausentes). Limites de resumo expandido são **institucionais**.
- **NBR 12225** e **NBR 6029** estão **desatualizadas na tarefa**: a vigente é a **2023** para ambas.
- **NBR 5892 NÃO foi cancelada** — está vigente na edição **2019**, com título novo (inclui "horas").
- **NBR 10522** está **cancelada desde 09/2003 sem substituta** — não implementar nada a partir dela.

---

## 1. NBR 6023:2025 — Referências — Elaboração

### 1.1 O que a edição 2025 mudou em relação à 2018

**Fato estrutural (fonte primária):** o Prefácio da própria norma afirma que *"A ABNT NBR 6023:2025 equivale ao conjunto ABNT NBR 6023:2018 e Emenda 1, de 21.05.2025, que cancela e substitui a ABNT NBR 6023:2018."* Ou seja: **não é uma reescrita** — é a 2018 + Emenda 1 consolidada em terceira edição. Referências de livro/artigo escritas na 2018 continuam válidas.

- REGRA (metadado): a edição 2025 é a consolidação de 2018 + Emenda 1; não há reescrita ampla da estrutura. | SEÇÃO: Prefácio | FONTE: https://engenhariaedesenvolvimentosustentavel.ufes.br/sites/engenhariaedesenvolvimentosustentavel.ufes.br/files/field/anexo/abnt_nbr_6023_-_referencias.pdf

**Lista de mudanças 2018 → 2025** (confirmadas por mim página a página no PDF oficial da 6023:2025):

| # | Item | Edição 2018 | Edição 2025 | Seção 2025 | Confirmação |
|---|---|---|---|---|---|
| 1 | Jurisprudência — data de julgamento | por extenso, sem expressão introdutória | precedida da expressão **"julgado em"** + data **abreviada** | 7.11.3 | ✅ texto oficial |
| 2 | ISSN de publicação periódica | elemento essencial | **elemento complementar** | 7.7.2 / 7.7.3 (exemplos) | ✅ texto oficial |
| 3 | Coleção de periódico | exigia ISSN | **não exige mais** | 7.7.1 / 7.7.3 | ✅ texto oficial |
| 4 | Suplemento e número especial | podiam ser omitidos | **devem constar após a data de publicação** | 7.7.4 | ✅ texto oficial |
| 5 | Evento no todo — cidade | obrigatória | **"cidade, se houver"** (opcional) | 7.8.1 / 7.8.2 | ✅ texto oficial |
| 6 | Artigo eletrônico sem paginação | sem previsão específica | admite **e-localização** (ex.: `e0234`) | **INCERTO** — não localizei a cláusula; 7.7.5 fala só em "páginas inicial e final" | ⚠️ não confirmado |

- REGRA (jurisprudência): a data de julgamento é precedida da expressão "julgado em" e grafada de forma abreviada; a jurisdição vai em letras maiúsculas. | SEÇÃO: 7.11.3 | FONTE: PDF oficial (acima)
- REGRA (suplemento): suplementos, números especiais e assemelhados constam na referência **após** a data de publicação. | SEÇÃO: 7.7.4 | FONTE: PDF oficial (acima)
- REGRA (evento): o local do evento é a cidade **se houver** — tornou-se opcional. | SEÇÃO: 7.8.1, 7.8.2 | FONTE: PDF oficial (acima)
- REGRA (ISSN): o ISSN entra como elemento **complementar**, depois dos essenciais, e não é exigido na coleção de periódico. | SEÇÃO: 7.7.2, 7.7.3 | FONTE: PDF oficial (acima)
- ⚠️ **Divergência de grafia a registrar:** o exemplo normativo da 7.11.3 traz `Relatora: Min. Ellen Gracie, julgado em 29 nov. 2005.` (minúsculas, sem dois-pontos). Manuais institucionais (ex.: FADISP 2026) grafam `Julgado em:` com maiúscula e dois-pontos. A norma não fixa maiúscula/dois-pontos — ver seção "Onde a ABNT deixa em aberto".

### 1.2 Regras gerais de apresentação (o que o CSS precisa)

- REGRA: os elementos essenciais e complementares seguem **sequência padronizada**; a ordem é a dos modelos das Seções 7 e 8. | SEÇÃO: 6.1, 6.2 | FONTE: PDF oficial (acima)
- REGRA: referências em **espaço simples**, **alinhadas à margem esquerda** do texto, **separadas entre si por uma linha em branco** de espaço simples. | SEÇÃO: 6.3 | FONTE: PDF oficial (acima)
- REGRA: quando a referência aparece **em nota de rodapé**, ela é alinhada à margem esquerda a partir da **segunda linha**, abaixo da primeira letra da primeira palavra do expoente — e **sem espaço** entre as referências. | SEÇÃO: 6.3 | FONTE: PDF oficial (acima)
- REGRA: a **pontuação deve ser uniforme** em todas as referências. | SEÇÃO: 6.4 | FONTE: PDF oficial (acima)
- REGRA: informações acrescidas seguem o **idioma do texto em elaboração**, não o do documento referenciado. | SEÇÃO: 6.5 | FONTE: PDF oficial (acima)
- REGRA: para documentos *online*, acrescentar o endereço eletrônico precedido de **"Disponível em:"** e a data de acesso precedida de **"Acesso em:"**. | SEÇÃO: 6.6, 8.13 | FONTE: PDF oficial (acima)
- REGRA: o **recurso tipográfico** (negrito, itálico ou sublinhado) usado para destacar o título deve ser **uniforme em todas as referências**; **não se aplica** quando o elemento de entrada é o próprio título. | SEÇÃO: 6.7 | FONTE: PDF oficial (acima)
- REGRA: o **elemento de entrada** (autor, entidade ou título) é registrado em **letras maiúsculas**. | SEÇÃO: 6.7, 8.1.1, 9.1 (exemplos) | FONTE: PDF oficial (acima)
- REGRA: a referência inicia com o elemento de entrada destacado — pessoa física entra pelo **último sobrenome em maiúsculas**, separado do prenome por **vírgula**. | SEÇÃO: 8.1.1 | FONTE: PDF oficial (acima) + https://bibliotecas.ufu.br/sites/bibliotecas.ufu.br/files/media/imagem/referencias_julho_25_0.pdf
- REGRA: título da obra em **destaque**; **subtítulo sem destaque**, separado do título por **dois-pontos**. | SEÇÃO: 8.2 | FONTE: PDF oficial (acima) + https://bibliotecas.ufu.br/sites/bibliotecas.ufu.br/files/media/imagem/referencias_julho_25_0.pdf
- REGRA: dois ou mais autores são separados entre si por **ponto e vírgula**. | SEÇÃO: 8.1.1 | FONTE: https://bibliotecas.ufu.br/sites/bibliotecas.ufu.br/files/media/imagem/referencias_julho_25_0.pdf
- REGRA: a **edição** é abreviada a partir da segunda (`2. ed.`). | SEÇÃO: 8.3 | FONTE: PDF oficial (acima)
- REGRA: ordem canônica dos elementos: **Autor. Título: subtítulo. Edição. Local: Editora, ano.** | SEÇÃO: 6.2, 8.1–8.6 | FONTE: PDF oficial (acima)
- REGRA: meses abreviados pelas **três primeiras letras minúsculas + ponto**; **maio sempre por extenso**. | SEÇÃO: Anexo A (normativo) | FONTE: PDF oficial (acima) — tabela multilíngue PT/ES/IT/FR/EN/DE
- REGRA: descrição física registra o número da última página ou folha de cada sequência, respeitando letras/romanos/arábicos; páginas não numeradas entre **colchetes**. | SEÇÃO: 8.7.2 | FONTE: PDF oficial (acima)
- REGRA: usa-se **`p.`** ou **`f.`** para página/folha e **`v.`** para volume. | SEÇÃO: 8.7.2.1, 8.7.2.2 | FONTE: PDF oficial (acima)
- REGRA: o **ponto final encerra a referência**; abreviaturas da norma constam do Anexo B (uso exclusivo na elaboração de referências). | SEÇÃO: 6.10, Anexo B | FONTE: PDF oficial (acima)

### 1.3 Ordenação (afeta o layout da lista)

- REGRA: **sistema alfabético** — referências reunidas no final do trabalho/artigo/capítulo em **ordem alfabética** dos elementos de entrada. | SEÇÃO: 9, 9.1 | FONTE: PDF oficial (acima)
- REGRA: **sistema numérico** — referências numeradas conforme a **ordem de citação no texto** e mantidas nessa ordem na lista. | SEÇÃO: 9, 9.2 | FONTE: PDF oficial (acima)
- REGRA: o sistema de ordenação acompanha o sistema de chamada adotado na NBR 10520. | SEÇÃO: 9 | FONTE: PDF oficial (acima)
- REGRA: as referências podem aparecer no rodapé, em lista de referências, no fim de textos/partes/seções, e antecedendo resumos/resenhas/recensões/erratas. | SEÇÃO: 5 (a–d) | FONTE: PDF oficial (acima)

---

## 2. NBR 6024:2012 — Numeração progressiva das seções

*Informação e documentação — Numeração progressiva das seções de um documento — Apresentação*, **2.ª ed., 01.02.2012** (válida a partir de 01.03.2012), 4 p. Cancela e substitui a NBR 6024:2003.
FONTE (texto oficial): https://suap.ifgoiano.edu.br/media/documentos/arquivos/Numera%C3%A7%C3%A3o_progressiva_6024_2012.pdf

### 2.1 Seções (§4.1)
- REGRA: usar **algarismos arábicos** na numeração. | SEÇÃO: 4.1 a) | FONTE: idem
- REGRA: a numeração progressiva vai **no máximo até a seção quinária** (5 níveis: `1`, `1.1`, `1.1.1`, `1.1.1.1`, `1.1.1.1.1`). | SEÇÃO: 4.1 b) | FONTE: idem
- REGRA: o **título vem após o indicativo**, **alinhado à margem esquerda**, **separado por um espaço**; e o texto inicia **em outra linha**. | SEÇÃO: 4.1 c) | FONTE: idem
- REGRA: **ponto, hífen, travessão, parênteses ou qualquer sinal NÃO podem** aparecer entre o indicativo da seção e o título. | SEÇÃO: 4.1 d) | FONTE: idem
- REGRA: **todas as seções devem conter texto** relacionado a elas (proibido título órfão). | SEÇÃO: 4.1 e) | FONTE: idem
- REGRA: o indicativo das **seções primárias** é grafado em **números inteiros a partir de 1**. | SEÇÃO: 4.1 f) | FONTE: idem
- REGRA: o indicativo de **seção secundária** = número da primária + **ponto** + número na sequência do assunto; repete-se o processo para os demais níveis. | SEÇÃO: 4.1 g) | FONTE: idem
- REGRA: **errata, agradecimentos, listas, resumos, sumário, referências, glossário, apêndice, anexo e índice** são **centralizados**, **NÃO numerados** e com o **mesmo destaque tipográfico das seções primárias**. | SEÇÃO: 4.1 h) | FONTE: idem
- REGRA: títulos com indicação numérica que ocupem **mais de uma linha** — da 2.ª linha em diante, **alinhados abaixo da primeira letra da primeira palavra** do título. | SEÇÃO: 4.1 i) | FONTE: idem
- REGRA: os títulos são **destacados tipograficamente de forma hierárquica**, da primária à quinária, podendo ser usados **maiúscula, negrito, itálico ou sublinhado e outros**. | SEÇÃO: 4.1 j) | FONTE: idem
- ⚠️ **Correção importante:** a NBR 6024:2012 **NÃO fixa** "primária em CAIXA ALTA e negrito / secundária em caixa alta". Ela exige apenas **destaque hierárquico** e **explicitamente permite escolher** entre maiúscula, negrito, itálico, sublinhado e outros (§4.1 j). Todo manual que prescreve caixa-alta por nível é **convenção institucional**.
- REGRA: a seção primária começa em **página ímpar** (frente/verso) ou em **nova página** (só anverso). | SEÇÃO: NBR 14724:2024 §5.2.2 / NBR 15287:2025 §5.2.2 | FONTE: PDFs oficiais (acima) — a 6024 delega isso à 14724

### 2.2 Alíneas (§4.2)
- REGRA: assuntos sem título próprio dentro da mesma seção são subdivididos em **alíneas**. | SEÇÃO: 4.2 a) | FONTE: idem
- REGRA: o texto que **antecede as alíneas termina em dois pontos**. | SEÇÃO: 4.2 b) | FONTE: idem
- REGRA: alíneas indicadas por **letra minúscula seguida de parêntese** (`a)`, `b)`); usam-se **letras dobradas** quando esgotado o alfabeto. | SEÇÃO: 4.2 c) | FONTE: idem
- REGRA: as letras indicativas das alíneas têm **recuo em relação à margem esquerda**. | SEÇÃO: 4.2 d) | FONTE: idem
- REGRA: o texto da alínea começa por **letra minúscula** e termina em **ponto e vírgula** — exceto a **última**, que termina em **ponto final**. | SEÇÃO: 4.2 e) | FONTE: idem
- REGRA: se houver subalínea, o texto da alínea termina em **dois pontos**. | SEÇÃO: 4.2 f) | FONTE: idem
- REGRA: a **2.ª linha e seguintes** do texto da alínea começam **sob a primeira letra do próprio texto** da alínea (recuo pendente). | SEÇÃO: 4.2 g) | FONTE: idem

### 2.3 Subalíneas (§4.3)
- REGRA: subalíneas começam por **travessão seguido de espaço**. | SEÇÃO: 4.3 a) | FONTE: idem
- REGRA: subalíneas têm **recuo em relação à alínea**. | SEÇÃO: 4.3 b) | FONTE: idem
- REGRA: texto da subalínea começa por **minúscula** e termina em **ponto e vírgula**; a última termina em **ponto final** se não houver alínea subsequente. | SEÇÃO: 4.3 c) | FONTE: idem
- REGRA: a **2.ª linha e seguintes** começam sob a primeira letra do próprio texto da subalínea. | SEÇÃO: 4.3 d) | FONTE: idem

### 2.4 Como citar indicativos no texto (§4.4)
- REGRA: formas normativas — "na seção 3", "ver 3.3", "em 2.2.1.2, § 1.º", "Na alínea a, da seção 3.2", "Na primeira subalínea, da alínea…". | SEÇÃO: 4.4 (Exemplos 1–5) | FONTE: idem

---

## 3. NBR 6027:2012 — Sumário

- REGRA: em monografias, o sumário é o **último elemento pré-textual**. | SEÇÃO: 4.1 a) | FONTE: https://suap.ifgoiano.edu.br/media/documentos/arquivos/Sum%C3%A1rio_6027_2012.pdf
- REGRA: inicia no **anverso** de uma folha e conclui no verso, se necessário. | SEÇÃO: 4.1 b) | FONTE: idem
- REGRA: obra em mais de um volume → sumário de **toda a obra em todos os volumes**. | SEÇÃO: 4.1 c) | FONTE: idem
- REGRA: os **indicativos de seção são alinhados à esquerda**, conforme a NBR 6024. | SEÇÃO: 5.1 | FONTE: idem
- REGRA: títulos e subtítulos sucedem os indicativos e recomenda-se alinhá-los pela **margem do indicativo mais extenso**, inclusive nos elementos pós-textuais. | SEÇÃO: 5.2 | FONTE: idem
- REGRA: a **paginação fica à margem direita**, em uma das três formas: página inicial (`9`), inicial-final com hífen (`9-43`) ou páginas em que o texto se distribui (`15, 18, 20-28`). | SEÇÃO: 5.4 a)–c) | FONTE: idem
- REGRA: o exemplo normativo recua progressivamente por hierarquia e traz **seções primárias em caixa-alta** e subtítulos com maiúscula inicial. | SEÇÃO: 5.2 (EXEMPLO) | FONTE: idem
- REGRA: **REFERÊNCIAS**, **APÊNDICE A – …** e **ANEXO A – …** aparecem no sumário, sem indicativo numérico, no alinhamento dos títulos. | SEÇÃO: 5.2 (EXEMPLO oficial) | FONTE: idem
- REGRA: sumário único pode trazer **traduções** dos títulos após os originais, separadas por **`=`**. | SEÇÃO: 5.5 | FONTE: idem
- REGRA: documento em mais de um idioma → **um sumário por idioma**, em páginas distintas. | SEÇÃO: 5.6 | FONTE: idem
- REGRA: a palavra **"sumário"** (em qualquer idioma) é **centralizada** e usa o **mesmo TIPO de fonte** das seções primárias. | SEÇÃO: 6.1 | FONTE: idem
- REGRA: a subordinação dos itens é destacada com a **mesma apresentação tipográfica** das seções do documento. | SEÇÃO: 6.2 | FONTE: idem
- REGRA: **elementos pré-textuais NÃO podem constar no sumário**. | SEÇÃO: 6.3 | FONTE: idem
- REGRA: reproduzir divisões e seções **na mesma ordem e grafia** em que a matéria sucede. | SEÇÃO: 3.4 | FONTE: idem
- ⚠️ **Ausente (verificado):** a NBR 6027 **não menciona pontos/leaders**, **não exige "SUMÁRIO" em caixa-alta**, **não trata de suprimir o número de página** e diz "mesmo **tipo** de fonte", não "mesmo tamanho". Se o editor implementar leaders ou caixa-alta, atribua à NBR 6024 / NBR 14724 ou à instituição — **não** à 6027.

---

## 4. NBR 6028:2021 — Resumo, resenha e recensão

- REGRA: a **apresentação gráfica** do resumo segue o padrão do documento onde está inserido — a norma **não fixa fonte, margem ou entrelinha próprias**. | SEÇÃO: 3.2 | FONTE: http://www2.uesb.br/biblioteca/wp-content/uploads/2022/03/NBR6028-INFORMA%C3%87%C3%83O-E-DOCUMENTA%C3%87%C3%83O-APRESENTA%C3%87%C3%83O-RESUMOS-RESENHAS-E-RESCENS%C3%83O.pdf
- REGRA: resumo em **parágrafo único**, frases concisas, **sem enumeração de tópicos**. | SEÇÃO: 4.1.2 | FONTE: idem
- REGRA: convém verbo na **terceira pessoa**. | SEÇÃO: 4.1.4 | FONTE: idem
- REGRA: em documento técnico/científico recomenda-se resumo **informativo**. | SEÇÃO: 4.1.3 | FONTE: idem
- REGRA: extensão — **150 a 500 palavras** em trabalhos acadêmicos e relatórios técnico-científicos. | SEÇÃO: 4.1.8 a) | FONTE: idem
- REGRA: extensão — **100 a 250 palavras** em artigos de periódicos. | SEÇÃO: 4.1.8 b) | FONTE: idem
- REGRA: extensão — **50 a 100 palavras** nos demais documentos. | SEÇÃO: 4.1.8 c) | FONTE: idem
- REGRA: **palavras-chave** logo abaixo do resumo, antecedidas de `Palavras-chave` + **dois-pontos**, separadas por **ponto e vírgula**, **finalizadas por ponto**, iniciais minúsculas exceto substantivos próprios e nomes científicos. Ex.: `Palavras-chave: gestação; cuidado pré-natal; Aedes aegypti; IBGE; Brasil.` | SEÇÃO: 4.1.7 | FONTE: idem
- REGRA: resumo fora do documento é precedido pela **referência**; dentro do documento a referência é opcional e fica logo após o título da seção. | SEÇÃO: 4.1.5, 4.1.6 | FONTE: idem
- REGRA: **resenha/recensão** — frases concisas sem tópicos, **sem limite de palavras**, elaboradas por outrem que não o autor. | SEÇÃO: 4.2.1–4.2.4 | FONTE: idem
- ⚠️ **Ausente (verificado):** a norma **não** trata de "resumo expandido" nem de "nota prévia" — esses limites são **institucionais**.

---

## 5. NBR 6034:2004 — Índice

*Informação e documentação — Índice — Apresentação*, **2.ª ed., 2004**, 4 p. (só confirmações em 2011/2015/2019/2024 — sem nova edição).
FONTE: https://unicaldas.edu.br/site-novo/wp-content/uploads/2021/04/nbr-6034-atualizada.pdf

- REGRA: **índice** = relação de palavras ou frases ordenadas segundo um critério, que localiza e remete a informações do texto. | SEÇÃO: 3.6 | FONTE: idem
- REGRA: **não confundir índice com sumário nem com lista** — o sumário é pré-textual (NBR 6027). | SEÇÃO: 3.6 NOTA | FONTE: idem
- REGRA: a **entrada** é composta de **cabeçalho + indicativo de localização**; o **subcabeçalho** complementa o cabeçalho. | SEÇÃO: 3.1, 3.4, 3.8 | FONTE: idem
- REGRA: remissiva **`ver`** elimina a forma de cabeçalho; **`ver também`** remete a assuntos correlatos. | SEÇÃO: 3.7.1, 3.7.2 | FONTE: idem
- REGRA: ordenação pode ser **alfabética, sistemática, cronológica, numérica ou alfanumérica**. | SEÇÃO: 4.1 a)–e) | FONTE: idem
- REGRA: enfoque **especial** (autores, assuntos, títulos, pessoas/entidades, geográficos, citações, anunciantes) ou **geral** (2 ou mais categorias). | SEÇÃO: 4.2 a)–b) | FONTE: idem
- REGRA: no **índice geral**, as entradas de cada categoria são **diferenciadas graficamente**. | SEÇÃO: 6.6 | FONTE: idem
- REGRA: o índice é impresso **no final do documento**, com paginação consecutiva ou em volume separado. | SEÇÃO: 5 | FONTE: idem
- REGRA: o **título do índice** define função/conteúdo ("Índice de assunto", "cronológico", "onomástico"). | SEÇÃO: 6.4 | FONTE: idem
- REGRA: em índice alfabético, recomenda-se imprimir no **canto superior externo** de cada página as letras iniciais ou a 1.ª e a última entradas. | SEÇÃO: 6.5 | FONTE: idem
- REGRA: entradas em **linhas separadas**, com **recuo progressivo da esquerda para a direita** nos subcabeçalhos. | SEÇÃO: 6.7 | FONTE: idem
- REGRA: continuação em outra página/coluna → **repetir cabeçalho (+ subcabeçalho)** e a palavra **"continuação"** entre parênteses ou em itálico. | SEÇÃO: 6.8 | FONTE: idem
- REGRA: destacar **`ver`** e **`ver também`** com recurso tipográfico (negrito, sublinhado, itálico ou outro). | SEÇÃO: 6.11 NOTA | FONTE: idem
- REGRA: indicativo com números **consecutivos** → extremos ligados por **hífen** (`Aleitamento, 3-8`); **não consecutivos** → separados por **vírgula** (`Aleitamento, 3, 8`). | SEÇÃO: 6.12 a)–b) | FONTE: idem
- REGRA: indicativo com volume/parte + página(s)/seção(ões) (`Idade Média, v. 2, 36; v. 3, 81`; `Clorofila, pt. 1, 17`). | SEÇÃO: 6.12 c) | FONTE: idem
- REGRA: o índice abrange também **notas explicativas, apêndice(s) e anexo(s)**. | SEÇÃO: 6.1 | FONTE: idem
- REGRA: usar termos específicos, concisos e uniformes; normalizar singular/plural em índices de assunto; **evitar artigos, adjetivos e conjunções no início dos cabeçalhos**. | SEÇÃO: 6.9, 6.9.1 | FONTE: idem
- ⚠️ **Ausente (verificado):** a NBR 6034 **não menciona dot leaders / linhas pontilhadas** e **não fixa posição nem alinhamento do número de página**.

---

## 6. NBR 12225 — Lombada ⚠️ (vigente = 2023; regras abaixo são da 2004)

A edição vigente é a **NBR 12225:2023** (04/2023, 5 p.) — a **2004 está SUPERADA**. **Não obtive o texto integral da 2023.** As regras abaixo são da edição **2004** e estão **rotuladas como tal**; não inventei cláusulas da 2023. O *Objetivo* da 2023 é idêntico ao da 2004 (caracteres latinos/gregos/cirílicos; editores, encadernadores, livreiros e bibliotecas; outros suportes).
FONTE (2004): https://unicaldas.edu.br/site-novo/wp-content/uploads/2021/04/nbr12225.pdf

- REGRA (2004): a lombada deve conter — a) nome(s) do(s) autor(es), quando houver; b) título; c) elementos alfanuméricos de volume/fascículo/data, se houver; d) logomarca da editora. | SEÇÃO: 3 a)–d) | FONTE: idem
- REGRA (2004): recomenda-se reservar **até 30 mm na borda inferior** da lombada para os elementos de identificação. | SEÇÃO: 3 NOTA | FONTE: idem
- REGRA (2004): o nome do autor é impresso no **mesmo sentido da lombada**; com mais de um autor, um **abaixo do outro** em lombadas horizontais; prenomes podem ser abreviados ou omitidos. | SEÇÃO: 4.1.1 | FONTE: idem
- REGRA (2004): o título é impresso no **mesmo sentido** do(s) autor(es), abreviado quando necessário. | SEÇÃO: 4.1.2 | FONTE: idem
- REGRA (2004): **lombada horizontal** — título impresso horizontalmente com o documento em posição vertical. | SEÇÃO: 4.1.2.1 | FONTE: idem
- REGRA (2004): **lombada descendente** — título impresso longitudinalmente e legível **do alto para o pé** da lombada. | SEÇÃO: 4.1.2.2 | FONTE: idem
- REGRA (2004): elementos alfanuméricos de identificação e logomarca no mesmo sentido da lombada; título de margem de capa é longitudinal, legível do alto para o pé, **ao lado** da lombada, quando esta não comporta inscrições. | SEÇÃO: 4.1.3, 4.1.4, 4.2 | FONTE: idem
- ⚠️ **Ausente (verificado):** a NBR 12225 **não fixa ordem vertical rígida "parte superior/inferior"** (só a nota dos 30 mm na borda inferior) e **não estabelece limiar de páginas** ("só imprimir se > X páginas"). O critério real é **físico**: a NBR 6029:2023 §4.1.4 exige lombada "quando o livro ou folheto a comportar"; a NBR 14724:2024 §4.1.2 a trata como **opcional** em trabalhos acadêmicos. Lombada é impressa, não é layout de página — o editor só precisa gerar o **arquivo/espelho** da lombada.

---

## 7. NBR 10520:2023 — Citações em documentos

### 7.1 Confirmação dos pontos que você já conhecia
- ✅ **Caixa do sobrenome entre parênteses**: em 2002 §5 exigia-se caixa-alta `(DERRIDA, 1967)`; em 2023 §6.1.1.1 exige **"letras maiúsculas e minúsculas"** → `(Silva, 2019, p. 1)`. Confirmado por texto e por render de página.
- ✅ **`[...]` para supressão** de parte do texto/título. | SEÇÃO: 5.2 a)
- ✅ **"grifo do autor" desapareceu**; o destaque do citador passa a **"grifo nosso"** ou **"grifo próprio"**, como último elemento da chamada. Se o destaque já é do original, **não** se informa nada. | SEÇÃO: 7.1.5
- ✅ **Proibido aspas duplas dentro de aspas duplas** — citação dentro de citação usa **aspas simples**. | SEÇÃO: 7.1

### 7.2 Demais regras
- REGRA: pessoa jurídica — nome completo ou sigla em maiúsculas/minúsculas; siglas recomendadas em caixa-alta. Ex.: `(IBGE, 2011, p. 3)`. | SEÇÃO: 6.1.1.2 | FONTE: https://archive.org/download/abnt-nbr-10520-2023/Abnt_nbr_10520_2023.pdf
- REGRA: órgão da administração direta entra pelo nome do órgão superior ou da jurisdição. Ex.: `(Brasil, 1995)`. | SEÇÃO: 6.1.1.3 | FONTE: idem
- REGRA: sem autoria — título de 1 palavra → a palavra; mais de 1 palavra → 1.ª palavra + `[…]`; se iniciar por artigo → artigo + palavra seguinte + `[…]`; se iniciar por monossílabo → monossílabo + palavra seguinte + `[…]`. | SEÇÃO: 6.1.1.4 a)–d) | FONTE: idem
- REGRA: chamada entre parênteses sempre com a data; em citação direta a página/localização vem **após a data**, separada por **vírgula e um espaço**. | SEÇÃO: 6.1.3 | FONTE: idem
- REGRA: na sentença, a data fica **entre parênteses após o sobrenome** — `Tavares (2005, p. 118)`. | SEÇÃO: 6.1.4 | FONTE: idem
- REGRA: sobrenomes coincidentes → inicial do prenome após o sobrenome (`Barbosa, C., 1958`); persistindo, prenome por extenso. | SEÇÃO: 6.1.5 | FONTE: idem
- REGRA: mesmo autor/ano → **letras minúsculas a, b, c após a data, sem espacejamento** (`Reeside, 1927a`). | SEÇÃO: 6.1.6 | FONTE: idem
- REGRA: vários autores dentro dos parênteses → separados por **ponto e vírgula**, recomendada ordem alfabética. | SEÇÃO: 6.1.8 | FONTE: idem
- REGRA: **4 ou mais autores** → primeiro autor + `et al.`, de forma **uniforme** em todo o trabalho. | SEÇÃO: 6.1.2 | FONTE: idem
- REGRA: sistema numérico — numeração consecutiva em algarismo arábico na ordem de aparecimento, **não reiniciada por página**; fonte repetida = mesma numeração. | SEÇÃO: 6.2.1 | FONTE: idem
- REGRA: o sistema numérico **não pode coexistir com notas** de nenhum tipo. | SEÇÃO: 6.2.2 | FONTE: idem
- REGRA: numeração **entre parênteses alinhada ao texto** ou **em expoente**. | SEÇÃO: 6.2.3 | FONTE: idem
- REGRA: citação direta no sistema numérico — página após o número, vírgula + espaço, `p.` minúsculo com ponto (`(1, p. 30)`); localizador com `local.` (`(7, local. 72)`). | SEÇÃO: 6.2.4 | FONTE: idem
- REGRA: o sistema de chamada (autor-data **ou** numérico) é **um só** e consistente em todo o trabalho. | SEÇÃO: 6 | FONTE: idem
- REGRA: citação direta de **até 3 linhas** → entre **aspas duplas**, no corpo do texto, mesma fonte do texto. | SEÇÃO: 7.1 | FONTE: idem
- REGRA: citação direta com **mais de 3 linhas** → recuo padronizado à esquerda (**recomendado 4 cm**), **letra menor que a do texto**, **espaço simples**, **sem aspas**. | SEÇÃO: 7.1.1 | FONTE: idem
- REGRA: o **ponto final encerra a frase, não a citação**. | SEÇÃO: 7.1.2 / 5.2 | FONTE: idem
- REGRA: volume/tomo/seção abreviados **antes** da página; volume e número de periódico não podem ser indicados na chamada. | SEÇÃO: 7.1.3 | FONTE: idem
- REGRA: documento não paginado → indicar localização conforme o documento (`cap. V, art. 49, inc. I`). | SEÇÃO: 7.1.4 | FONTE: idem
- REGRA: **interpolações/acréscimos** do citador → **`[ ]`**. | SEÇÃO: 5.2 b) | FONTE: idem
- REGRA: ênfases/destaques → **sublinhado OU negrito OU itálico** (a 2023 retirou a palavra "grifo" desta alínea). | SEÇÃO: 5.2 c) | FONTE: idem
- REGRA: **tradução própria** → expressão "tradução nossa" ou "tradução própria", como **último elemento da chamada**. | SEÇÃO: 7.1.6 | FONTE: idem
- REGRA: citação **indireta** → página **opcional**, sem aspas e sem recuo. | SEÇÃO: 7.2 | FONTE: idem
- REGRA: **citação de citação** (`apud`) — ordem: autoria/título; data; página do **original**; `apud`; autoria/título; data; página da fonte **consultada**. Só a fonte consultada entra nas referências. | SEÇÃO: 7.3 | FONTE: idem
- REGRA: notas — **números arábicos sequenciais**; notas de referência com numeração única e consecutiva por capítulo/parte. | SEÇÃO: 8, 8.1 | FONTE: idem
- REGRA: notas **no rodapé, nas margens da mancha gráfica ou no final**; a partir da 2.ª linha, alinhadas abaixo da 1.ª letra da 1.ª palavra, **sem espaço entre as notas** e com **fonte menor**. | SEÇÃO: 8 | FONTE: idem
- REGRA: abreviaturas de nota admitidas: `Id.` (mesma autoria, documento diferente, imediatamente anterior, mesma página); `Ibid.` (mesma autoria e mesmo documento, imediatamente anterior); `op. cit.`; `passim`; `loc. cit.`; `Cf.`; `et seq.` | SEÇÃO: 8.1.2.2 a)–g) | FONTE: idem
- ⚠️ **`In:` não pertence à NBR 10520:2023** (verificado por busca textual) — `In:` é da NBR 6023. Não implementar a partir desta norma.
- ⚠️ **"fonte 10" para citação longa NÃO está na NBR 10520** (nem na 2002) — a norma diz apenas "letra menor que a utilizada no texto". O valor 10 vem da **NBR 14724:2024 §5.1**, que diz "tamanho **menor e uniforme**" — o valor numérico exato é convenção institucional.
- ⚠️ **Inconsistência interna da norma:** §6.1.1.2 manda pessoa jurídica em maiúsculas/minúsculas, mas o Exemplo 3 de §5.1 mostra `(WORLD HEALTH ORGANIZATION, [20--?])` em caixa-alta.
- MUDANÇAS 2002→2023: caixa-alta nos parênteses eliminada (5→6.1.1.1); "grifo do autor" eliminado (5.7→7.1.5); "grifo"→"sublinhado" em 5.2 c); recuo de citação longa passa de **4 cm fixo** para **recuo padronizado com 4 cm recomendado** + espaço simples explícito (5.3→7.1.1); aceita "tradução própria" além de "tradução nossa" (7.1.6); `apud` perde o glossário "conforme, segundo"; `et al.` para 4+ autores explicitado em 6.1.2.

---

## 8. NBR 15287:2025 — Projeto de pesquisa

Título: *Informação e documentação — Projeto de pesquisa — Apresentação*, **3.ª ed., 18.03.2025**, 9 p. Cancela e substitui a NBR 15287:2011.

- REGRA: margens **anverso**: esquerda e superior **3 cm**, direita e inferior **2 cm**. | SEÇÃO: 5.1 a) | FONTE: PDF oficial (capa + §5)
- REGRA: margens **verso**: direita e superior **3 cm**, esquerda e inferior **2 cm**. | SEÇÃO: 5.1 b) | FONTE: idem
- REGRA: recomenda-se **fonte tamanho 12** para todo o texto, inclusive a capa. | SEÇÃO: 5.1 | FONTE: idem
- REGRA: usam **tamanho menor e uniforme**: citações diretas com mais de três linhas, notas de rodapé, paginação, dados internacionais de catalogação, fontes e legendas das ilustrações e das tabelas. | SEÇÃO: 5.1 | FONTE: idem
- REGRA: **espaçamento 1,5** entre linhas em todo o texto. | SEÇÃO: 5.2 | FONTE: idem
- REGRA: **espaço simples** em citações diretas com mais de 3 linhas, notas de rodapé, referências, títulos das ilustrações e das tabelas, fontes e legendas, **natureza** e nome da entidade. | SEÇÃO: 5.2 | FONTE: idem
- REGRA: ao final do trabalho, as **referências são separadas entre si por um espaço simples em branco**. | SEÇÃO: 5.2 | FONTE: idem
- REGRA: na **folha de rosto**, a natureza do trabalho é alinhada **do meio da mancha gráfica até a margem direita**. | SEÇÃO: 5.2 | FONTE: idem
- REGRA: **notas de rodapé** dentro das margens, separadas do texto por espaço simples e por **filete de 5 cm a partir da margem esquerda**; alinhadas a partir da 2.ª linha abaixo da 1.ª letra da 1.ª palavra; **fonte menor**. | SEÇÃO: 5.2.1 | FONTE: idem
- REGRA: **indicativo numérico** em algarismo arábico precede o título, **alinhado à esquerda**, separado por **um espaço de caractere**. | SEÇÃO: 5.2.2 | FONTE: idem
- REGRA: títulos das seções primárias começam em **página ímpar** (frente/verso) ou em **nova página** (só anverso), na parte superior da mancha gráfica, separados do texto por **1,5**. | SEÇÃO: 5.2.2 | FONTE: idem
- REGRA: títulos sem indicativo numérico — errata, lista de ilustrações, lista de tabelas, lista de abreviaturas e siglas, lista de símbolos, sumário, referências, glossário, apêndice(s), anexo(s), índice(s) — são **centralizados**. | SEÇÃO: 5.2.3 | FONTE: idem
- REGRA: **paginação** — folhas pré-textuais **contadas mas não numeradas**; numeração em algarismos arábicos **a partir da primeira folha da parte textual**, no **canto superior direito**, a **2 cm da borda superior** e com o último algarismo a **2 cm da borda direita**. | SEÇÃO: 5.3 | FONTE: idem
- REGRA: frente/verso — numeração no **anverso no canto superior direito** e no **verso no canto superior esquerdo**. | SEÇÃO: 5.3 | FONTE: idem
- REGRA: mais de um volume → **sequência única** de numeração; apêndice e anexo numerados **continuamente** ao texto. | SEÇÃO: 5.3 | FONTE: idem
- REGRA: **numeração progressiva** conforme a NBR 6024; títulos das seções destacados gradativamente com negrito, itálico ou sublinhado, **de forma idêntica no sumário e no texto**. | SEÇÃO: 5.4 | FONTE: idem
- REGRA: citações conforme NBR 10520. | SEÇÃO: 5.5 | FONTE: idem
- REGRA: **sigla** na primeira menção entre parênteses, precedida do nome completo — `Associação Brasileira de Normas Técnicas (ABNT)`. | SEÇÃO: 5.6 | FONTE: idem
- REGRA: **equações e fórmulas** destacadas no texto; se numeradas, com algarismos arábicos **entre parênteses, alinhados à direita**. | SEÇÃO: 5.7 | FONTE: idem
- REGRA: **ilustrações** precedidas pela palavra designativa (desenho, esquema, fluxograma, fotografia, gráfico, mapa, organograma, planta, quadro, retrato, figura, imagem), seguida do **número de ordem**, **travessão** e título. | SEÇÃO: 5.8 | FONTE: idem
- REGRA: **imediatamente após** a ilustração, indicar a **fonte**, legenda, notas e informações necessárias; se produzida pelo autor, a fonte deve dizer "elaborado pelo próprio autor" / "elaboração própria" / "o próprio autor". | SEÇÃO: 5.8 | FONTE: idem
- REGRA: **tipo, número de ordem, título, fonte, legenda e notas acompanham as margens da ilustração**. | SEÇÃO: 5.8 | FONTE: idem
- REGRA: **tabelas** padronizadas conforme as **normas de apresentação tabular do IBGE**; fonte conforme NBR 10520. | SEÇÃO: 5.9 | FONTE: idem
- REGRA: **apêndice/anexo** precedidos da palavra APÊNDICE/ANEXO, **letras maiúsculas consecutivas, travessão e título**; destaque tipográfico **o mesmo da seção primária**; ao esgotar o alfabeto, letras dobradas. | SEÇÃO: 4.2.2.3, 4.2.2.4 (via NBR 15287:2025) | FONTE: idem
- REGRA: **glossário** em ordem alfabética; **índice** conforme NBR 6034. | SEÇÃO: 4.2.2.2, 4.2.2.5 | FONTE: idem

---

## 9. NBR 6022:2018 — Artigo em publicação periódica técnica e/ou científica

*Informação e documentação — Artigo em publicação periódica técnica e/ou científica — Apresentação*, **2.ª ed., 2018**, 8 p. (vigente).
FONTES: https://idoc.pub/documents/nbr-6022-artigo-cientifico-2018pdf-ylyxeqvz13nm · (diff 2003) https://idoc.pub/documents/nbr-6022-artigo-cientifico-x4e6j1k8ymn3

- REGRA: o artigo pode ser **original** ou **de revisão**. | SEÇÃO: 4 | FONTE: idem
- REGRA: estrutura = **pré-textuais + textuais + pós-textuais** (Esquema 1). | SEÇÃO: 5 | FONTE: idem
- REGRA (pré-textuais): título no idioma (obrig.), título em outro idioma (opc.), autor (obrig.), resumo no idioma (obrig.), resumo em outro idioma (opc.), datas de submissão e aprovação (obrig.), identificação e disponibilidade (opc.). | SEÇÃO: 5 Esquema 1 | FONTE: idem
- REGRA (textuais): introdução, desenvolvimento, considerações finais — todos obrigatórios. | SEÇÃO: 5 Esquema 1 | FONTE: idem
- REGRA (pós-textuais): referências (obrig.), glossário, apêndice, anexo, agradecimentos (opc.). | SEÇÃO: 5 Esquema 1 | FONTE: idem
- REGRA: **título e subtítulo** na página de abertura, **diferenciados tipograficamente** OU separados por **dois-pontos**, no idioma do texto; o título em outro idioma, se houver, vem **logo abaixo**. | SEÇÃO: 5.1.1 | FONTE: idem
- REGRA: **nome do autor** de forma direta — prenome (abreviado ou não) + sobrenome; com mais de um autor, na **mesma linha separados por vírgula** ou em **linhas distintas**. | SEÇÃO: 5.1.2 | FONTE: idem
- REGRA: **currículo sucinto** de cada autor com vinculação corporativa e contato; recomenda-se em **nota** com sistema de chamada próprio, diferente do de citações. | SEÇÃO: 5.1.2 | FONTE: idem
- REGRA: **resumo** conforme NBR 6028; o resumo em outro idioma **sucede** o resumo no idioma do documento. | SEÇÃO: 5.1.3 | FONTE: idem
- REGRA: indicar as **datas (dia, mês, ano) de submissão e de aprovação**. | SEÇÃO: 5.1.4 | FONTE: idem
- REGRA: pode indicar **endereço eletrônico, DOI, suportes e informações de acesso**. | SEÇÃO: 5.1.5 | FONTE: idem
- REGRA: o **desenvolvimento divide-se em seções e subseções** conforme a NBR 6024. | SEÇÃO: 5.2.2 | FONTE: idem
- REGRA: os títulos das seções, **com ou sem indicativo numérico**, conforme a NBR 6024. | SEÇÃO: 6.2 | FONTE: idem
- REGRA: recomenda-se **fonte tamanho 12 e espaçamento simples** padronizados para todo o artigo; **projeto gráfico do artigo a critério do editor**. | SEÇÃO: 6.1 | FONTE: idem
- REGRA: citações com mais de 3 linhas, paginação, notas, legendas e fontes de ilustrações/tabelas em **tamanho menor e uniforme**. | SEÇÃO: 6.1 | FONTE: idem
- REGRA: **equações** destacadas e, se necessário, numeradas com arábicos **entre parênteses, alinhados à direita**. | SEÇÃO: 6.5 | FONTE: idem
- REGRA: **ilustração** precedida de palavra designativa + número de ordem em arábicos + **travessão** + título; **imediatamente após**, a **fonte** (obrigatória, mesmo sendo do próprio autor) conforme NBR 10520, mais legenda e notas; tudo **acompanha as margens** da ilustração. | SEÇÃO: 6.6 | FONTE: idem
- REGRA: **tabelas** citadas no texto, próximas do trecho, padronizadas conforme o **IBGE**, com fonte obrigatória. | SEÇÃO: 6.7 | FONTE: idem
- REGRA: **apêndice/anexo** = palavra + letra maiúscula consecutiva + **travessão** + título, **mesmo destaque das seções primárias**, **centralizado**; letras dobradas ao esgotar as **26** letras. | SEÇÃO: 5.3.3, 5.3.4 | FONTE: idem

### O que a edição 2018 mudou vs 2003
- Escopo deixa de ser "publicação periódica científica **impressa**" e passa a "periódico **técnico e/ou científico**" em qualquer suporte. | SEÇÃO: 1 | FONTE: diff acima
- "Conclusão" (2003 §6.2.3) passa a **"Considerações finais"** (2018 §5.2.3).
- **Título, resumo e palavras-chave em língua estrangeira** migram de **pós-textuais** (2003 §6.3.1–6.3.3) para **pré-textuais opcionais** (2018 §5.1.1, §5.1.3).
- 2018 **acrescentou** datas de submissão/aprovação (§5.1.4), identificação/disponibilidade com DOI (§5.1.5), agradecimentos como último pós-textual (§5.3.5) e a regra de formato fonte 12 / espaçamento simples (§6.1).
- **Removida** a regra própria de pontuação das palavras-chave de 2003 (§6.1.4) — em 2018 elas seguem a **NBR 6028** (§5.1.3). ⚠️ Não atribua pontuação de palavras-chave à NBR 6022:2018.
- **Ilustrações**: 2003 identificava "na parte inferior" (§6.9); 2018 coloca designativa + nº + travessão + título **antes** e fonte **imediatamente depois** (§6.6).
- Apêndice/anexo: 2003 dizia "esgotadas as **23** letras" (erro) → 2018 corrige para **26**.

---

## 10. NBR 6029:2023 — Livros e folhetos (só paginação/sumário/lombada)

*Informação e documentação — Livros e folhetos — Apresentação*, **3.ª ed., 22.03.2023**, 18 p. (a 2018 está SUPERADA).
FONTE: https://ifrs.edu.br/wp-content/uploads/2024/03/NBR6029.pdf

- REGRA: numeração das páginas em **algarismos arábicos**. | SEÇÃO: 5.1 | FONTE: idem
- REGRA: as **folhas iniciais até o Sumário são contadas mas NÃO numeradas**. | SEÇÃO: 5.1 | FONTE: idem
- REGRA: a **localização do número de página fica a critério do projeto gráfico, desde que FORA DA MANCHA**. | SEÇÃO: 5.1 | FONTE: idem — ⚠️ contraste com a NBR 14724:2024 §5.3, que **fixa** o canto superior direito; para livro/folheto a posição é livre.
- REGRA: a **lombada é elemento OBRIGATÓRIO** quando o livro/folheto a comportar, elaborada conforme a NBR 12225. | SEÇÃO: 4.1.4 | FONTE: idem
- REGRA: o **Sumário é elemento OBRIGATÓRIO**, conforme a NBR 6027. | SEÇÃO: 4.2.1.11 | FONTE: idem
- REGRA: no meio eletrônico também há **tela de Sumário**. | SEÇÃO: 6.2.4 | FONTE: idem
- REGRA: **falsa folha de rosto** (opcional) — anverso = título por extenso; verso = informações da série. | SEÇÃO: 4.2.1.1 a)–b) | FONTE: idem
- REGRA: **anverso da folha de rosto**, nesta ordem: autor (com tipo de participação), título e subtítulo **diferenciados tipograficamente**, outros colaboradores, indicação de edição (a partir da 2.ª), nº de volume/parte/tomo, **editora na parte inferior da página**, local e ano. | SEÇÃO: 4.2.1.2.1 a)–h) | FONTE: idem
- REGRA: **verso da folha de rosto** traz © + ano do contrato + detentor, direito de reprodução, título original se tradução, créditos, dados de catalogação conforme código vigente (com nome e nº CRB do bibliotecário **abaixo** da ficha) e dados da editora. | SEÇÃO: 4.2.1.2.2 a)–g) | FONTE: idem
- REGRA: **título interno** (opcional) destacado por **entrelinhamento maior e/ou outro recurso**; recomenda-se numeração progressiva conforme NBR 6024. | SEÇÃO: 5.2 | FONTE: idem
- REGRA: **folhas de guarda** obrigatórias só em capa dura e **não podem conter texto**. | SEÇÃO: 4.1.3 | FONTE: idem
- REGRA: **prefácio/apresentação** começam em **página ímpar**, sem indicativo de seção e com o **mesmo destaque das seções primárias**. | SEÇÃO: 4.2.2.1 | FONTE: idem
- ⚠️ **Anti-fabricação:** o termo **"foliação" NÃO aparece** em nenhum ponto da NBR 6029:2023 (verificado no texto integral) — a norma usa apenas **paginação**. Não rotule regras da 6029 como "foliação".

---

## 11. NBR 5892:2019 — Datas e horas (VIGENTE, não cancelada)

Título atual: *Informação e documentação — Representação e formatos de tempo — Datas e horas — Apresentação*, **2.ª ed., 28.11.2019**, 4 p.

- REGRA: elementos da data grafados na ordem **dia, mês, ano**; quando só em algarismos arábicos, separados por **ponto e sem espaço entre eles** (`04.04.2018`). | SEÇÃO: 3.1 | FONTE: https://funesa.se.gov.br/wp-content/uploads/2022/10/ABNT-NBR-5892-Representacao-e-formato-de-tempo-Datas-e-Horas.pdf
- REGRA: o **dia** pode ser por extenso ou em algarismos arábicos. | SEÇÃO: 3.1.1 | FONTE: idem
- REGRA: o **mês** pode ser por extenso, em algarismos arábicos, ou **abreviado pelas três primeiras letras, em minúsculo, seguidas de ponto** — **exceto maio, sempre por extenso**. | SEÇÃO: 3.1.2 | FONTE: idem
- REGRA: o **ano** é grafado por extenso ou em **algarismos arábicos com quatro dígitos**. | SEÇÃO: 3.1.3 | FONTE: idem
- REGRA: horas na ordem **hora, minuto, segundo**, por extenso ou em algarismos (`8 h 21 min 32 s`); formato digital `08:21:32`. | SEÇÃO: 3.2 | FONTE: idem
- REGRA: para detalhar data e hora, a ordem é **dia, mês, ano, hora, minuto, segundo**. | SEÇÃO: 3.3.1 | FONTE: idem
- REGRA: **séculos e milênios** — milênios por extenso em ordinal e séculos em cardinal; na forma numérica, **algarismos romanos antepostos para milênios e pospostos para séculos** (`século XX`, `II milênio a.C.`). | SEÇÃO: 3.3.3 | FONTE: idem
- ⚠️ **Nota importante:** para **referências**, a própria norma manda indicar o século em **algarismos arábicos** (nota da §3.3.3). | SEÇÃO: 3.3.3 NOTA | FONTE: idem

---

## 12. NBR 10522 — Abreviação na descrição bibliográfica

**CANCELADA em 09/2003, sem norma substituta.** Publicada em 10/1988 (2.ª ed.), 9 p.

- REGRA: **nenhuma** — não implementar no editor. | SEÇÃO: n/a | FONTE: https://buscanormas.com.br/norma/nbr-10522-abreviacao-na-descricao-bibliografica

---

## 13. IBGE — Normas de apresentação tabular (3.ª ed., 1993)

Fonte primária: https://wp.ufpel.edu.br/clause/files/2020/09/Normas-de-Apresentacao-Tabular.pdf
Confirmada como 3.ª edição, Rio de Janeiro, 1993, 62 p., ISBN 85-240-0471-1, e **citada como referência normativa pela NBR 14724:2024** (§2).

### 13.1 Moldura e traços
- REGRA: toda tabela **deve ter moldura**, inscrita no **centro**, para estruturar dados e termos. | SEÇÃO: 4.3 | FONTE: IBGE (1993)
- REGRA: a estruturação usa **no mínimo três traços horizontais paralelos**: o 1.º separa o **topo**, o 2.º o **espaço do cabeçalho** e o 3.º o **rodapé**. | SEÇÃO: 4.3.1 | FONTE: idem
- REGRA: para destacar parte do cabeçalho ou dos dados, usam-se **um ou mais traços verticais paralelos adicionais**. | SEÇÃO: 4.3.2 | FONTE: idem
- REGRA: a moldura **NÃO deve ter traços verticais delimitando a tabela à esquerda e à direita** (nada de bordas verticais externas). | SEÇÃO: 4.3.3 | FONTE: idem

### 13.2 Número e título
- REGRA: a tabela tem **número inscrito no topo** sempre que o documento apresentar duas ou mais tabelas. | SEÇÃO: 4.1 | FONTE: idem
- REGRA: identificação com **algarismos arábicos crescentes, precedidos da palavra "Tabela"**, podendo ser subordinada a capítulos/seções (`Tabela 16.3`). | SEÇÃO: 4.1.1 | FONTE: idem
- REGRA: toda tabela tem **título inscrito no topo**, indicando natureza e abrangências **geográfica e temporal** dos dados. | SEÇÃO: 4.2 | FONTE: idem
- REGRA: as indicações de natureza e abrangência geográfica são **por extenso, sem abreviações**, de forma clara e concisa. | SEÇÃO: 4.2.1 | FONTE: idem

### 13.3 Cabeçalho e indicadores
- REGRA: toda tabela tem **cabeçalho**, inscrito no espaço do cabeçalho, indicando o conteúdo das **colunas**. | SEÇÃO: 4.4 | FONTE: idem
- REGRA: recomenda-se que a indicação no cabeçalho seja **por extenso, sem abreviações**. | SEÇÃO: 4.4.1, 4.4.2 | FONTE: idem
- REGRA: toda tabela tem **indicadores de linha**, inscritos nas colunas indicadoras, indicando o conteúdo das **linhas**. | SEÇÃO: 4.5 | FONTE: idem

### 13.4 Unidade de medida
- REGRA: a unidade de medida é inscrita **no espaço do cabeçalho ou nas colunas indicadoras**, quando necessário. | SEÇÃO: 4.6 | FONTE: idem
- REGRA: a unidade é indicada por **símbolos ou palavras entre parênteses** — `(m)`, `(t)`, `(%)`. | SEÇÃO: 4.6.1 | FONTE: idem
- REGRA: constante de divisão indicada **entre parênteses, precedendo a unidade** — `(1 000 t)`, `(%)`. | SEÇÃO: 4.6.2 | FONTE: idem
- REGRA: unidades conforme a Resolução do CONMETRO (Quadro Geral de Unidades de Medida). | SEÇÃO: 4.6.3 | FONTE: idem

### 13.5 Dados e símbolos para célula vazia
- REGRA: dados numéricos em **algarismos arábicos**, inscritos nas células. | SEÇÃO: 4.7, 4.7.1 | FONTE: idem
- REGRA: **sinais convencionais** para substituir dado numérico, conforme o caso: `–` (ou `-`) = dado igual a zero **não** resultante de arredondamento; `...` = não se aplica; `..` = dado não disponível; `X` = dado omitido para evitar individualização da informação; `0`/`0,0` = zero resultante de arredondamento de valor originalmente **positivo**; `-0`/`-0,0` = zero resultante de arredondamento de valor originalmente **negativo**. | SEÇÃO: 4.8.1 a)–f) | FONTE: idem
- REGRA: quando houver sinais convencionais, eles devem ser apresentados em **nota geral com os respectivos significados**. | SEÇÃO: 4.8.2 | FONTE: idem
- REGRA: **chamada** para nota específica feita com **algarismos arábicos em destaque**: entre parênteses, entre colchetes ou exponencial. | SEÇÃO: 4.9, 4.9.1 | FONTE: idem
- REGRA: com mais de uma chamada, distribuir **de cima para baixo e da esquerda para a direita, em ordem crescente**. | SEÇÃO: 4.9.2 | FONTE: idem

### 13.6 Fonte e notas (rodapé)
- REGRA: toda tabela tem **fonte**, inscrita **a partir da primeira linha do seu rodapé**, identificando o responsável pelos dados. | SEÇÃO: 4.10 | FONTE: idem
- REGRA: a identificação é precedida da palavra **"Fonte"** ou **"Fontes"**, recomendando-se por extenso e com a referência bibliográfica do documento. | SEÇÃO: 4.10.1–4.10.3 | FONTE: idem
- REGRA: **nota geral** inscrita no rodapé **logo após a fonte**, precedida de **"Nota"** ou **"Notas"**. | SEÇÃO: 4.11, 4.11.1 | FONTE: idem
- REGRA: **nota específica** inscrita no rodapé **logo após a nota geral** (quando existir), precedida da respectiva **chamada**. | SEÇÃO: 4.12, 4.12.1 | FONTE: idem
- REGRA: mais de uma nota específica → na **ordem de numeração das chamadas**, separadas uma das outras por **ponto**. | SEÇÃO: 4.12.2 | FONTE: idem
- REGRA: ordem final do rodapé: **Fonte → Nota geral → Notas específicas**. | SEÇÃO: 4.10–4.12 | FONTE: idem

### 13.7 Tabelas que continuam em outra página
- REGRA: tabela que ultrapassar as dimensões da página é apresentada em **duas ou mais partes**. | SEÇÃO: 8 | FONTE: idem
- REGRA: se exceder em **linhas** com poucas colunas → partes **lado a lado na mesma página**, separadas por **traço vertical duplo**, **repetindo o cabeçalho**. | SEÇÃO: 8.1 | FONTE: idem
- REGRA: se exceder em **colunas** com poucas linhas → partes **uma abaixo da outra na mesma página**, repetindo cabeçalho e indicadores de linha. | SEÇÃO: 8.2 | FONTE: idem
- REGRA: tabela que ultrapassa a página: **cada página** deve ter o **conteúdo do topo e o cabeçalho**; **colunas indicadoras e seus cabeçalhos**. | SEÇÃO: 8.3 a), c) | FONTE: idem
- REGRA: **cada página** deve trazer uma das indicações: **"continua"** (primeira), **"conclusão"** (última) e **"continuação"** (demais). | SEÇÃO: 8.3 b) | FONTE: idem
- REGRA: o **traço horizontal que separa o rodapé** aparece **somente na página que contém a última linha** da tabela. | SEÇÃO: 8.3 d) | FONTE: idem
- REGRA: o **conteúdo do rodapé** (fonte/notas) aparece **somente na página de conclusão**. | SEÇÃO: 8.3 e) | FONTE: idem
- REGRA: recomenda-se que a tabela caiba em **uma única página** e que o número de células com dado numérico supere o de células com sinal convencional. | SEÇÃO: 9.1, 9.2 | FONTE: idem

### 13.8 Abrangência temporal
- REGRA: série temporal consecutiva é apresentada pelos **pontos inicial e final ligados por hífen** — `1981-1985`, `OUT 1991-MAR 1992`, `30.05.1991-06.06.1991`. | SEÇÃO: 5.2 | FONTE: idem
- REGRA: a apresentação de pontos no tempo deve obedecer à **NBR 5892**. | SEÇÃO: 5.1 | FONTE: idem

---

## 14. NBR 14724:2024 — Trabalhos acadêmicos (norma-mãe do layout)

*Informação e documentação — Trabalhos acadêmicos — Apresentação*, **4.ª ed., 16.12.2024**. Fonte: https://tpp-uff.com.br/wp-content/uploads/2025/02/ABNT_NBR_14724_2024-1.pdf
A NBR 15287:2025 reproduz estas mesmas regras gerais para projeto de pesquisa. É esta norma que um editor de TCC precisa implementar.

- REGRA: texto em **cor preta**; outras cores só em ilustrações; papel branco ou reciclado, formato **A4 (21 × 29,7 cm)**. | SEÇÃO: 5.1 | FONTE: NBR 14724:2024 (PDF acima)
- REGRA: elementos pré-textuais iniciam no **anverso**; exceção: dados internacionais de catalogação no **verso da folha de rosto**. | SEÇÃO: 5.1 | FONTE: idem
- REGRA: margens **anverso** — esquerda e superior **3 cm**, direita e inferior **2 cm**; **verso** — direita e superior **3 cm**, esquerda e inferior **2 cm**. | SEÇÃO: 5.1 a)–b) | FONTE: idem
- REGRA: **recomenda-se** fonte **tamanho 12** para todo o texto, inclusive a capa. | SEÇÃO: 5.1 | FONTE: idem
- REGRA: **tamanho menor e uniforme** para citações diretas com mais de três linhas, notas de rodapé, paginação, dados internacionais de catalogação, fontes e legendas de ilustrações e tabelas. | SEÇÃO: 5.1 | FONTE: idem
- REGRA: **espaçamento 1,5** entre linhas em todo o texto. | SEÇÃO: 5.2 | FONTE: idem
- REGRA: **espaço simples** em citações diretas com mais de 3 linhas, notas de rodapé, referências, títulos de ilustrações e tabelas, fontes e legendas, natureza. | SEÇÃO: 5.2 | FONTE: idem
- REGRA: **referências separadas entre si por um espaço simples em branco**, ao final do trabalho. | SEÇÃO: 5.2 | FONTE: idem
- REGRA: na folha de rosto e na folha de aprovação, a **natureza** é alinhada **do meio da mancha gráfica até a margem direita**. | SEÇÃO: 5.2 | FONTE: idem
- REGRA: **notas de rodapé** dentro das margens, separadas do texto por espaço simples e **filete de 5 cm** a partir da margem esquerda; 2.ª linha em diante alinhada abaixo da 1.ª letra da 1.ª palavra; sem espaço entre elas; **fonte menor**. | SEÇÃO: 5.2.1 | FONTE: idem
- REGRA: **indicativo numérico** em algarismo arábico precede o título, **alinhado à esquerda**, separado por **um espaço de caractere**. | SEÇÃO: 5.2.2 | FONTE: idem
- REGRA: seções primárias começam em **página ímpar** (frente/verso) ou **nova página** (só anverso), na **parte superior da mancha gráfica**, separadas do texto por **1,5**. | SEÇÃO: 5.2.2 | FONTE: idem
- REGRA: títulos sem indicativo numérico são **centralizados**: errata, agradecimentos, listas (ilustrações, tabelas, abreviaturas e siglas, símbolos), resumos, sumário, referências, glossário, apêndice(s), anexo(s), índice(s). | SEÇÃO: 5.2.3 | FONTE: idem
- REGRA: **dedicatória e epígrafe** — recomenda-se alinhamento **do meio da mancha gráfica até a margem direita**, na **parte inferior** da página. | SEÇÃO: 5.2.4 | FONTE: idem
- REGRA: **paginação** — pré-textuais **contados, não numerados**; o **verso da folha de rosto não pode ser contado nem numerado**. | SEÇÃO: 5.3 | FONTE: idem
- REGRA: numeração a partir da **primeira folha da parte textual**, em algarismos arábicos, no **canto superior direito**, a **2 cm da borda superior**, com o último algarismo a **2 cm da borda direita**. | SEÇÃO: 5.3 | FONTE: idem
- REGRA: frente/verso — **anverso no canto superior direito**; **verso no canto superior esquerdo**. | SEÇÃO: 5.3 | FONTE: idem
- REGRA: mais de um volume → **sequência única** do primeiro ao último volume; apêndice e anexo **numeração contínua**. | SEÇÃO: 5.3 | FONTE: idem
- REGRA: numeração progressiva conforme **NBR 6024**; títulos destacados com negrito, itálico ou sublinhado, **de forma idêntica no sumário e no texto**. | SEÇÃO: 5.4 | FONTE: idem
- REGRA: **citações** conforme NBR 10520. | SEÇÃO: 5.5 | FONTE: idem
- REGRA: **sigla** na 1.ª menção entre parênteses, precedida do nome completo. | SEÇÃO: 5.6 | FONTE: idem
- REGRA: **equações/fórmulas** destacadas; numeradas com algarismos arábicos **entre parênteses, alinhados à direita**. | SEÇÃO: 5.7 | FONTE: idem
- REGRA: **ilustrações** precedidas por palavra designativa + **número de ordem** + **travessão** + título. | SEÇÃO: 5.8 | FONTE: idem
- REGRA: **imediatamente após** a ilustração vêm **fonte** (conforme NBR 10520), legenda e notas. | SEÇÃO: 5.8 | FONTE: idem
- REGRA: **tipo, número de ordem, título, fonte, legenda e notas acompanham as margens da ilustração**. | SEÇÃO: 5.8 | FONTE: idem
- REGRA: **tabelas** padronizadas conforme as normas do **IBGE**; fonte conforme NBR 10520. | SEÇÃO: 5.9 | FONTE: idem
- REGRA: **capa** — ordem dos elementos: nome da instituição (opcional), nome do autor, título, subtítulo (precedido de dois-pontos), número do volume, local (cidade), ano de depósito. | SEÇÃO: 4.1.1 a)–g) | FONTE: idem
- REGRA: **folha de rosto (anverso)** — nome do autor, título, subtítulo, volume, natureza (tipo do trabalho, objetivo, instituição, área de concentração), orientador/coorientador, local, ano de depósito. | SEÇÃO: 4.2.1.1.1 a)–h) | FONTE: idem
- REGRA: **listas de ilustrações/tabelas** — cada item com palavra designativa, travessão, título e **número da folha ou página**, com **pontos de ligação** no exemplo normativo. | SEÇÃO: 4.2.1.9, 4.2.1.10 | FONTE: idem
- REGRA: ordem dos elementos **pré-textuais**: folha de rosto, errata, folha de aprovação, dedicatória, agradecimentos, epígrafe, resumo vernáculo, resumo estrangeiro, listas, sumário. | SEÇÃO: 4.2.1, Esquema 1 | FONTE: idem
- REGRA: ordem dos elementos **pós-textuais**: referências, glossário, apêndice, anexo, índice. | SEÇÃO: 4.2.3, Esquema 1 | FONTE: idem
- REGRA: o trabalho acadêmico **não pode ser dividido em capítulos** — organiza-se em **seções**. | SEÇÃO: 4.2.2 | FONTE: idem

---

## Onde a ABNT deixa em aberto (variação institucional)

> **Esta é a seção decisiva para o editor.** Ela separa o que o CSS deve **fixar** do que deve ser **configurável por instituição**.
> Legenda de evidência: ❌ = a norma **não fixa** (gap real, virar campo de configuração). ⚠️ = a norma **fixa**, mas a suposição comum de que varia está **errada**.
> Método: busca textual exaustiva nos PDFs oficiais das normas (grep no texto integral da NBR 14724:2024 e da NBR 15287:2025) + comparação entre manuais institucionais.

### Prova quantitativa (busca textual nos PDFs oficiais)
Termos **ausentes** do texto integral da **NBR 14724:2024** e da **NBR 15287:2025** (0 ocorrências cada):

| Termo buscado | NBR 14724:2024 | NBR 15287:2025 | Consequência |
|---|---|---|---|
| `Times` / `Arial` | 0 | 0 | família tipográfica é **institucional** |
| `recuo` / `1,25` | 0 | 0 | recuo de parágrafo é **institucional** |
| `versalete` | 0 | 0 | versalete é **institucional** |
| `centraliz…` | 1 (§5.2.3, títulos sem indicativo) | 1 (§5.2.3) | só os títulos sem indicativo são centrados |
| tamanho `10` | 0 (só nº de página no sumário) | 0 | "fonte 10" é **convenção institucional** |

### A) Tipografia
- ❌ **Família tipográfica** — nenhuma norma ABNT nomeia família. A NBR 14724:2024 §5.1 e a NBR 15287:2025 §5.1 só falam em tamanho. UEL recomenda "Times New Roman **ou** Arial"; UFSJ fixa **somente Times New Roman** e declara ter adaptado a 14724. → **campo de configuração obrigatório**. FONTE: https://sites.uel.br/bibliotecas/wp-content/uploads/2025/02/ABNT-fev.-2025.pdf · https://repositorio.ufsj.edu.br/server/api/core/bitstreams/659b26e2-ca8a-4661-89b0-09ff8a8a0816/content
- ⚠️ **Tamanho do corpo** — a NBR 14724:2024 §5.1 diz "*Recomenda-se* … fonte tamanho 12": é **recomendação**, não requisito. Ainda assim, 12 é o valor quase universal.
- ❌ **Tamanho de citação longa, notas, fontes, legendas e paginação** — a norma exige apenas "tamanho **menor e uniforme**" (§5.1), **sem número**. O valor **10** é convenção institucional (UEL, UFSJ). A NBR 10520:2023 §7.1.1 também só diz "letra menor que a utilizada no texto".
- ❌ **Versalete** — ausente das normas; exigido por manuais institucionais (ex.: UEL, para alguns elementos).
- ❌ **Recuo da primeira linha do parágrafo** — a NBR 14724:2024 **não contém** "recuo" nem "1,25". O famoso **1,25 cm** é 100% institucional.
- ❌ **Alinhamento justificado** — não consta da NBR 14724:2024 (o texto não traz "justificad"); é convenção institucional (UEL e UFSJ exigem justificado, exceto referências, alinhadas à esquerda).

### B) Página e mancha gráfica — **NÃO são variação institucional**
- ⚠️ **Margens são FIXAS**: NBR 14724:2024 §5.1 a)–b) e NBR 15287:2025 §5.1 = **3 cm** (esquerda e superior no anverso) e **2 cm** (direita e inferior), espelhadas no verso. Não trate como configurável.
- ⚠️ **Posição do número de página é FIXA**: NBR 14724:2024 §5.3 e NBR 15287:2025 §5.3 = **canto superior direito**, a **2 cm da borda superior** e com o último algarismo a **2 cm da borda direita**; no verso, **canto superior esquerdo**. Pré-textuais **contados e não numerados**; o verso da folha de rosto **não pode ser contado nem numerado**.
- ⚠️ **Formato é FIXO**: A4 (21 × 29,7 cm), texto em cor preta (§5.1).
- ❌ **Posição do número de página em livro/folheto** — a NBR 6029:2023 §5.1 diz explicitamente que a **localização do número de página é a critério do projeto gráfico, desde que fora da mancha**. Para **trabalho acadêmico** a posição é **fixa** (NBR 14724:2024 §5.3). → o editor precisa de dois perfis: *acadêmico* (fixo) e *livro* (livre).
- ❌ **Pontos (leaders) no sumário e no índice** — **ausentes tanto da NBR 6027:2012 quanto da NBR 6034:2004** (verificado). Só aparecem em **exemplos** de listas da NBR 14724:2024. → opção ligável.
- ❌ **Margem de encadernação / gutter** — não prevista em nenhuma norma.
- ⚠️ **Entrelinha**: **1,5** é fixo (§5.2), com espaço **simples** em citação direta >3 linhas, notas de rodapé, referências, títulos/fontes/legendas de ilustrações e tabelas e natureza. Referências separadas entre si por **um espaço simples em branco**.

### C) Sumário, listas e índices
- ❌ **Pontos (leaders) no sumário** — a NBR 6027:2012 **não menciona pontos**. (Eles aparecem apenas nos **exemplos** de lista de ilustrações/tabelas da NBR 14724:2024 §4.2.1.9–10, e exemplos não são cláusula imperativa.) → implementar como opção ligável.
- ❌ **"SUMÁRIO" em caixa-alta** — a NBR 6027:2012 **não exige**; só diz que a palavra sumário é **centralizada** e usa o **mesmo TIPO de fonte** das seções primárias (§6.1).
- ❌ **Tamanho da fonte do título do sumário** — a norma diz "mesmo **tipo**", não "mesmo tamanho" (§6.1). Variação institucional.
- ⚠️ **Recuo dos itens do sumário** — parcialmente fixo: indicativos **alinhados à esquerda** (§5.1) e títulos alinhados pela **margem do indicativo mais extenso** (§5.2). O valor absoluto do recuo é institucional.
- ⚠️ **O que entra no sumário** — fixo: **elementos pré-textuais NÃO podem constar** (§6.3); REFERÊNCIAS, APÊNDICE e ANEXO **aparecem** (§5.2, por exemplo oficial).
- ❌ **Posição do índice** — a NBR 6034:2004 não fixa posição; a NBR 14724:2024 o coloca como **último elemento pós-textual** (Esquema 1). A ordem interna e a forma de apresentação admitem variação.

### D) Destaques e capitalização
- ❌ **Recurso de destaque das seções é ESCOLHA EXPLÍCITA DA NORMA** — a NBR 6024:2012 §4.1 j) diz que os títulos são destacados de forma hierárquica "podendo ser utilizados os recursos gráficos de **maiúscula, negrito, itálico ou sublinhado e outros**". A única exigência é que seja **idêntico no sumário e no texto** (NBR 14724:2024 §5.4). → campo de configuração.
- ❌ **Caixa das seções por nível** — **RESOLVIDO: é institucional.** A NBR 6024:2012 **não prescreve** "primária em CAIXA ALTA/negrito" nem "secundária em caixa alta". Ela só exige **destaque hierárquico** entre primária e quinária e **abre explicitamente** a escolha do recurso (§4.1 j). O padrão caixa-alta por nível é convenção de manuais, não cláusula normativa. → configurável.
- ❌ **Tipografia da capa e da folha de rosto** — a NBR 14724:2024 §4.1.1 e §4.2.1.1.1 fixam **apenas a ORDEM** dos elementos (instituição, autor, título, subtítulo, volume, local, ano), **nenhuma tipografia**: nada de tamanho, caixa, alinhamento ou negrito. UEL fixa título em tamanho **16** caixa-alta e autor em 12; UFSJ usa **12**. → divergência institucional pura.
- ❌ **Tipografia da folha de aprovação** — §4.2.1.3 fixa só o **conteúdo** (autor, título, natureza, data de aprovação, banca), nenhuma tipografia.

### E) Ilustrações, tabelas e legendas
- ⚠️/❌ **Posição da legenda de figura** — a NBR 14724:2024 §5.8 **fixa a ordem**: palavra designativa + número de ordem + travessão + título **ANTES** da ilustração; **fonte, legenda e notas imediatamente DEPOIS**; e tudo "acompanha as margens da ilustração". **Mas não fixa alinhamento, tamanho nem centralização**, e manuais divergem na prática. → configurável no alinhamento/tamanho; a **ordem** deve ser fixa.
- ❌ **Alinhamento do título de tabela** — o IBGE (1993) §4.2 diz apenas "inscrito no topo", sem alinhamento. Manuais divergem (centralizado é o mais comum). → configurável.
- ❌ **Caixa da palavra "Tabela"/"Quadro"** — o IBGE §4.1.1 diz "precedidos da palavra Tabela" (capitalizada); manuais variam entre `Tabela`, `TABELA` e versalete. → configurável.
- ⚠️ **Moldura da tabela é FIXA** — IBGE §4.3.1 exige **no mínimo três traços horizontais**; §4.3.3 **proíbe traços verticais** delimitando a tabela à esquerda e à direita. Este é o erro de layout mais comum (bordas de grade completas). Não é configurável.
- ⚠️ **Continuação de tabela é FIXA** — IBGE §8.3: cada página repete topo e cabeçalho; usar **"continua"**, **"continuação"** e **"conclusão"**; o traço do rodapé só na página da última linha; fonte/notas só na página de conclusão.
- ⚠️ **Ordem do rodapé da tabela é FIXA** — IBGE §4.10–4.12: **Fonte → Nota geral → Notas específicas**.
- ❌ **Resumo expandido** — **ausente** da NBR 6028:2021 (verificado por busca textual). Limites e formato são **institucionais**, não ABNT.
- ❌ **Título do resumo em negrito, rótulo de palavras-chave** — a NBR 6028:2021 §4.1.7 fixa a forma das palavras-chave (minúsculas, ponto e vírgula, ponto final), mas a tipografia do rótulo é institucional.

### F) Citações
- ⚠️/❌ **Valor do recuo da citação longa** — a NBR 10520:2023 §7.1.1 passou a exigir "**recuo padronizado**" e apenas **recomenda 4 cm** (a edição 2002 §5.3 fixava 4 cm). Como recomendação, admite variação de 4 cm. → configure o valor; mantenha-o **uniforme**.
- ⚠️ **Reinício da numeração de notas por capítulo** — §8.2 diz "recomendado reiniciar por capítulo/parte". É recomendação → opção.
- ⚠️ **Grafia de "julgado em"** (NBR 6023:2025 §7.11.3) — o exemplo oficial usa **minúsculas, sem dois-pontos**; manuais institucionais usam `Julgado em:`. A norma não fixa maiúscula nem dois-pontos → divergência institucional real.
- ⚠️ **Inconsistência interna da NBR 10520:2023**: §6.1.1.2 manda pessoa jurídica em maiúsculas/minúsculas, mas o Exemplo 3 de §5.1 mostra `(WORLD HEALTH ORGANIZATION, [20--?])` em caixa-alta. → deixe a caixa de siglas configurável.

### G) Escolhas estruturais que a norma delega
- ❌ **Sistema de chamada** — autor-data **ou** numérico (NBR 10520:2023 §6); deve ser **um só** e consistente. O numérico **não pode coexistir com notas** (§6.2.2).
- ❌ **Ordenação das referências** — alfabética (§9.1) **ou** numérica por ordem de citação (§9.2), seguindo o sistema de chamada.
- ❌ **Onde ficam as referências** — rodapé, lista final, fim de seções, ou antes de resumos (§5). Escolha institucional.
- ❌ **Ficha catalográfica** — §4.2.1.1.2 remete ao "*código de catalogação vigente*" (AACR2/RDA) e à biblioteca. → integrar com o setor de catalogação, não hard-code.
- ⚠️ **Número máximo de níveis de seção é FIXO**: a NBR 6024:2012 §4.1 b) limita a numeração progressiva **até a seção quinária** (5 níveis). Não é variação institucional — é requisito. (O editor deve bloquear o 6.º nível ou rebaixá-lo a alínea/subalínea.)
- ❌ **Lombada: espessura mínima e quando é aplicada** — **INCERTO**: não obtive o texto integral da NBR 12225:2023. A edição 2004 (substituída) tratava de impressão da parte superior para a inferior com autor/título/elementos identificadores.
- ❌ **Foliação vs paginação** e o que consta no sumário — a NBR 6029:2023 (não obtida na íntegra) é a norma aplicável; **INCERTO**.

### H) Evidência direta de divergência entre instituições
- **UFSJ declara abertamente que adaptou a norma**: *"A apresentação do trabalho deve seguir a norma NBR 14724:2024; entretanto, alguns aspectos de formatação deste manual foram adaptados para atender às exigências específicas da UFSJ."* → https://repositorio.ufsj.edu.br/server/api/core/bitstreams/659b26e2-ca8a-4661-89b0-09ff8a8a0816/content
- **UEL trata a fonte como recomendação e oferece duas famílias**: *"Recomenda-se para digitação o uso de fonte Times New Roman ou Arial com tamanho 12."* → https://sites.uel.br/bibliotecas/wp-content/uploads/2025/02/ABNT-fev.-2025.pdf
- **UFSJ restringe a uma única família** (Times New Roman) — mesma norma-base, resultado diferente.
- **PUC Minas** publica guia completo próprio, com quadros próprios de "antes e depois".

### I) Resumo executivo para o CSS — o que **fixar** vs **configurar**
**Fixar (vem da norma):** A4 · cor preta · margens 3/2 cm espelhadas · entrelinha 1,5 · espaço simples nos casos previstos · paginação contada desde a folha de rosto e exibida a partir da parte textual, no canto superior direito a 2 cm das bordas · **numeração progressiva em arábicos até a seção quinária (máx. 5 níveis), indicativo à esquerda separado do título por um espaço e SEM nenhum sinal entre eles** · **título da seção começando o texto em outra linha** · **títulos multi-linha alinhados sob a 1ª letra da 1ª palavra** · **toda seção deve conter texto** · títulos sem indicativo numérico centralizados, não numerados e com o mesmo destaque das primárias · **alíneas `a)` minúsculas com recuo, terminando em ponto e vírgula (última em ponto final), 2ª linha sob a 1ª letra; subalíneas com travessão + espaço** · ordem dos elementos de capa/folha de rosto · ordem dos pré-textuais e pós-textuais · ilustração = designativa + nº + travessão + título, fonte depois · moldura de tabela com 3 traços horizontais e **sem** verticais externas · "continua/continuação/conclusão" · ordem Fonte→Nota geral→Notas específicas · palavras-chave em minúsculas separadas por ponto e vírgula com ponto final · meses com 3 letras minúsculas + ponto (maio por extenso) · entrada da referência em maiúsculas · imagem de destaque uniforme nas referências · índice com remissivas `ver`/`ver também` destacadas e indicativos consecutivos com hífen.

**Configurar por instituição:** família tipográfica · tamanho dos elementos menores · recuo de parágrafo · alinhamento (justificado ou não) · **recurso de destaque das seções (negrito/itálico/sublinhado) — a NBR 6024 §4.1 j) abre a escolha** · **mapeamento nível→caixa/estilo (a norma só exige hierarquia)** · tipografia de capa/folha de rosto/aprovação · leaders do sumário e do índice · caixa do rótulo SUMÁRIO · alinhamento do título de tabela · caixa de "Tabela"/"TABELA" · valor do recuo da citação longa · reinício da numeração de notas · grafia de "julgado em" · sistema de chamada e ordenação das referências · limites de resumo expandido · **posição do número de página em livro/folheto (NBR 6029:2023 §5.1 deixa a critério do projeto gráfico)**.

---

## Lacunas e incertezas declaradas

Pontos em que **não** afirmo certeza — nada foi chutado:

1. **NBR 12225:2023 — texto integral NÃO obtido.** As regras de lombada listadas são da edição **2004 (superada)**, rotuladas como tal. Não inventei cláusulas da 2023. O *Objetivo* da 2023 é idêntico ao da 2004, o que sugere escopo inalterado, mas **é o único trecho deste relatório apoiado em edição substituída**. Recomendação: adquirir a NBR 12225:2023 no catálogo ABNT antes de congelar o CSS/espelho de lombada.
2. **NBR 6023:2025 — e-localização.** A alegação de que a 2025 passou a admitir *e-localização* para artigo eletrônico sem paginação vem de um manual institucional (FADISP 2026) e **não foi confirmada** por mim no texto oficial: a §7.7.5 fala apenas em "páginas inicial e final". **INCERTO.**
3. **NBR 6023:2025 — grafia de "julgado em".** O texto da §7.11.3 exige a expressão, mas o **exemplo oficial** a grafa em minúsculas e sem dois-pontos, enquanto manuais usam `Julgado em:`. A norma não resolve; trate como divergência institucional.
4. **NBR 10520:2023 — inconsistência interna** entre §6.1.1.2 (pessoa jurídica em maiúsculas/minúsculas) e o Exemplo 3 de §5.1 (`(WORLD HEALTH ORGANIZATION, [20--?])` em caixa-alta).
5. **NBR 10520:2023 — "fonte 10"** em citação longa **não está** na norma (só "letra menor que a utilizada no texto", §7.1.1). O valor numérico é convenção institucional.
6. **NBR 6028:2021 — resumo expandido e nota prévia** estão **ausentes** (verificado por busca textual). Limites são institucionais.
7. **NBR 6024:2012 — mapeamento nível→caixa/estilo** não existe na norma (§4.1 j só exige hierarquia e lista recursos admitidos). Também **não** há regra de "ponto final no título" nem de "seção primária em nova página" na 6024 (esta vem da NBR 14724:2024 §5.2.2).
8. **NBR 6034:2004 e NBR 6027:2012 — dot leaders** não são mencionados por nenhuma das duas.
9. **NBR 6029:2023 — "foliação"** não é termo da norma (verificado no texto integral); ela usa apenas *paginação*.
10. **NBR 6022:2018 — pontuação de palavras-chave** não é regra da 6022 (foi removida em 2018); vale a NBR 6028 §4.1.7.
11. **Seções da NBR 6027:2012** (§§4–6) foram verificadas por render de página de um PDF escaneado/OCR — risco baixo, mas a fonte é OCR nas §§1–3.
12. **Edições**: confirmadas por buscanormas.com.br + capa dos PDFs oficiais. Para a NBR 6027, o "08/2022" do histórico é **confirmação** da edição de 2012, não nova edição.

---

## Fontes utilizadas (URLs completos)

**Textos oficiais das normas (PDFs de edições vigentes):**
- NBR 6023:2025 — https://engenhariaedesenvolvimentosustentavel.ufes.br/sites/engenhariaedesenvolvimentosustentavel.ufes.br/files/field/anexo/abnt_nbr_6023_-_referencias.pdf
- NBR 15287:2025 — https://universidadeniltonlins.com.br/wp-content/uploads/2025/06/NBR-15287_2025_Projeto-de-pesquisa.pdf
- NBR 14724:2024 — https://tpp-uff.com.br/wp-content/uploads/2025/02/ABNT_NBR_14724_2024-1.pdf
- NBR 5892:2019 — https://funesa.se.gov.br/wp-content/uploads/2022/10/ABNT-NBR-5892-Representacao-e-formato-de-tempo-Datas-e-Horas.pdf
- NBR 10520:2023 — https://archive.org/download/abnt-nbr-10520-2023/Abnt_nbr_10520_2023.pdf
- NBR 10520:2002 (para diff) — https://archive.org/download/abnt-nbr-10520/ABNT_NBR_10520.pdf
- NBR 6028:2021 — http://www2.uesb.br/biblioteca/wp-content/uploads/2022/03/NBR6028-INFORMA%C3%87%C3%83O-E-DOCUMENTA%C3%87%C3%83O-APRESENTA%C3%87%C3%83O-RESUMOS-RESENHAS-E-RESCENS%C3%83O.pdf
- NBR 6027:2012 — https://suap.ifgoiano.edu.br/media/documentos/arquivos/Sum%C3%A1rio_6027_2012.pdf
- NBR 6024:2012 — https://suap.ifgoiano.edu.br/media/documentos/arquivos/Numera%C3%A7%C3%A3o_progressiva_6024_2012.pdf
- NBR 6034:2004 — https://unicaldas.edu.br/site-novo/wp-content/uploads/2021/04/nbr-6034-atualizada.pdf
- NBR 12225:**2004** (edição **superada** — a vigente é 2023, não obtida) — https://unicaldas.edu.br/site-novo/wp-content/uploads/2021/04/nbr12225.pdf
- NBR 6029:2023 — https://ifrs.edu.br/wp-content/uploads/2024/03/NBR6029.pdf
- NBR 6022:2018 — https://idoc.pub/documents/nbr-6022-artigo-cientifico-2018pdf-ylyxeqvz13nm
- NBR 6022:2003 (para diff) — https://idoc.pub/documents/nbr-6022-artigo-cientifico-x4e6j1k8ymn3
- IBGE, Normas de apresentação tabular, 3.ª ed. 1993 — https://wp.ufpel.edu.br/clause/files/2020/09/Normas-de-Apresentacao-Tabular.pdf

**Confirmação de edições e status:**
- NBR 5892 — https://buscanormas.com.br/norma/nbr-5892-informacao-e-documentacao-representacao-e-formatos-de-tempo-datas-e-horas-aprese
- NBR 6028 — https://buscanormas.com.br/norma/nbr-6028-informacao-e-documentacao-resumo-resenha-e-recensao-apresentacao
- NBR 10522 (cancelada) — https://buscanormas.com.br/norma/nbr-10522-abreviacao-na-descricao-bibliografica
- NBR 6034 — https://buscanormas.com.br/norma/nbr-6034-informacao-e-documentacao-indice-apresentacao
- NBR 12225 — https://buscanormas.com.br/norma/nbr-12225-lombada-apresentacao

**Manuais institucionais que reproduzem as normas:**
- UEL (2025) — https://sites.uel.br/bibliotecas/wp-content/uploads/2025/02/ABNT-fev.-2025.pdf
- UFSJ (cita e adapta a NBR 14724:2024) — https://repositorio.ufsj.edu.br/server/api/core/bitstreams/659b26e2-ca8a-4661-89b0-09ff8a8a0816/content
- UFU (referências, jul/2025) — https://bibliotecas.ufu.br/sites/bibliotecas.ufu.br/files/media/imagem/referencias_julho_25_0.pdf
- FADISP (2026, com quadros "antes e depois" da 6023:2025 e 10520:2023) — https://fadisp.com.br/wp-content/uploads/2026/08/Manual-de-Normalizacao-FADISP-ABNT.pdf
- PUC Minas (guia completo) — https://www.pucminas.br/biblioteca/DocumentoBiblioteca/ABNT-GUIA-COMPLETO-Elaborar-formatar-trabalho-cientifico.pdf
