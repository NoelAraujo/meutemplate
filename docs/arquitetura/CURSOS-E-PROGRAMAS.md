# Cursos e programas por template — de onde vem cada lista

O editor oferece um **menu de cursos/programas** nos campos que nomeiam o curso
(graduação) ou o programa/área (pós-graduação). A lista não é inventada nem
copiada de um site qualquer: cada uma tem **fonte oficial, data da última
conferência e cidade**, e é isso que permite saber quando ela envelheceu.

**Fonte no código:** `frontend/src/perfis/cursos.mts` — é de lá que o menu da
folha (`ui/comodidades-campos.mts`) e o seletor do inspetor leem, pelo par
(perfil do documento, campo do bloco). Este documento é o registro legível do
mesmo conteúdo; o teste `frontend/src/perfis/cursos.test.mjs` compara os dois.

## Por que a data e o link ficam junto da lista

Curso e programa **abrem e fecham**, mudam de nome, mudam de campus e mudam de
área de concentração. Uma lista sem procedência envelhece em silêncio: o autor
escolhe no menu um programa que a instituição já desativou e o trabalho sai
errado sem ninguém perceber. Por isso o inspetor mostra, embaixo do seletor, a
unidade, a cidade, a data da conferência, o link da fonte e a nota do que mudou.

## As listas

| perfil | campo | instituição | unidade | cidade | nível | itens | fonte | conferida em |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `tcc-unip` | `cidade` | Universidade Paulista (UNIP) | Campi e polos da UNIP | várias cidades no Brasil | graduação | 330 | [www.unip.br](https://www.unip.br/cursos/graduacao/index.aspx) | 2026-10-06 |
| `tcc-unip` | `curso` | Universidade Paulista (UNIP) | Campi e polos da UNIP | campi e polos em várias cidades | graduação | 98 | [www.unip.br](https://www.unip.br/cursos/graduacao/index.aspx) | 2026-10-06 |
| `tg-ita` | `curso` | Instituto Tecnológico de Aeronáutica (ITA) | ITA — campus do DCTA | São José dos Campos | graduação | 8 | [www.ita.br](https://www.ita.br/grad/cursosdagraduacao) | 2026-10-06 |
| `tese-ita` | `curso` | Instituto Tecnológico de Aeronáutica (ITA) | ITA — campus do DCTA | São José dos Campos | pós-graduação | 6 | [www.ita.br](https://www.ita.br/posgrad) | 2026-10-06 |
| `usp-ifsc` | `area` | Universidade de São Paulo (USP) | Instituto de Física de São Carlos (IFSC) | São Carlos | pós-graduação | 3 | [www4.ifsc.usp.br](https://www4.ifsc.usp.br/pos/apresentacao-do-programa/) | 2026-10-06 |
| `usp-ifsc` | `opcao` | Universidade de São Paulo (USP) | Instituto de Física de São Carlos (IFSC) | São Carlos | pós-graduação | 2 | [www4.ifsc.usp.br](https://www4.ifsc.usp.br/pos/apresentacao-do-programa/) | 2026-10-06 |
| `usp-ifsc` | `unidade` | Universidade de São Paulo (USP) | Instituto de Física de São Carlos (IFSC) | São Carlos | pós-graduação | 1 | [www4.ifsc.usp.br](https://www4.ifsc.usp.br/pos/) | 2026-10-06 |
| `usp-ifsc-en` | `area` | Universidade de São Paulo (USP) | Instituto de Física de São Carlos (IFSC) | São Carlos | pós-graduação | 3 | [www4.ifsc.usp.br](https://www4.ifsc.usp.br/pos/apresentacao-do-programa/) | 2026-10-06 |
| `usp-ifsc-en` | `opcao` | Universidade de São Paulo (USP) | Instituto de Física de São Carlos (IFSC) | São Carlos | pós-graduação | 2 | [www4.ifsc.usp.br](https://www4.ifsc.usp.br/pos/apresentacao-do-programa/) | 2026-10-06 |
| `usp-ifsc-en` | `unidade` | Universidade de São Paulo (USP) | Instituto de Física de São Carlos (IFSC) | São Carlos | pós-graduação | 1 | [www4.ifsc.usp.br](https://www4.ifsc.usp.br/pos/) | 2026-10-06 |
| `tese-unifesp` | `cidade` | Universidade Federal de São Paulo (UNIFESP) | UNIFESP | várias — a unidade escolhida define a cidade | pós-graduação | 6 | [ppg.unifesp.br](https://ppg.unifesp.br/) | 2026-10-06 |
| `tese-unifesp` | `unidade` | Universidade Federal de São Paulo (UNIFESP) | UNIFESP | São Paulo, Guarulhos, Osasco, Diadema, São José dos Campos e Santos | pós-graduação | 9 | [ppg.unifesp.br](https://ppg.unifesp.br/) | 2026-10-06 |
| `tese-unifesp` | `programa` | Universidade Federal de São Paulo (UNIFESP) | UNIFESP | São Paulo, Guarulhos, Osasco, Diadema, São José dos Campos e Santos | pós-graduação | 56 | [ppg.unifesp.br](https://ppg.unifesp.br/) | 2026-10-06 |

## Filtro em cascata: a cidade estreita a lista

Na UNIFESP o catálogo de **programas** e o de **unidades** dependem do campo
`cidade`: escolhido São José dos Campos, o menu mostra só os programas do ICT (e
as unidades daquela cidade), em vez de misturar a Escola Paulista de Medicina na
lista. O mapa cidade × programa vive em `PROGRAMAS_POR_CIDADE` e
`UNIDADES_POR_CIDADE`, em `perfis/cursos.mts`.

Três regras fazem a cascata ser segura:

1. **Sem cidade escolhida, sai tudo** — a cascata só estreita depois que há valor.
2. **O que não está mapeado aparece em qualquer cidade.** Hoje só o PPG Física
   está sem cidade no mapa; esconder uma opção que pode ser válida é pior do que
   mostrar uma a mais.
3. **Ao trocar a cidade, escolhas incompatíveis são limpas.** Unidade e programa
   que não existem no novo campus saem do bloco; seus menus voltam a `— Selecione —`
   e mostram apenas as opções da cidade escolhida. Itens que existem em mais de
   uma cidade (ou não têm cidade mapeada) são preservados.

**A lista se refaz na hora, e nos dois sentidos.** O inspetor só se redesenha
quando a *seleção* muda (`desenhar()`), então a troca de cidade precisa atualizar
as opções por conta própria — `atualizarCascata`, em `ui/inspetor.ts`, chamada
tanto pelo campo do inspetor quanto pela edição **na folha**. Sem isso o filtro
valia só na primeira montagem, e a lista ficava velha na segunda troca (foi o
defeito que o `testes/perfis/cascata-catalogo.py` passou a pegar no navegador).

**A UNIP filtra por cidade e localidade.** A página oficial de graduação usa os
campos estado, cidade, campus/polo e modalidade e consulta
`/v1/cursos/localidades` na API oficial. O snapshot de 2026-10-06 agrega as
ofertas de todos os campi/polos e modalidades em 330 nomes únicos de cidade.
Cidades com o mesmo nome em estados diferentes foram reunidas porque o campo
do template guarda apenas a cidade. Cursos sem oferta retornada no snapshot
continuam visíveis em todas as cidades, pois a página de cursos e a API podem
ter ciclos de atualização diferentes.

## O que a conferência de 2026-10-06 deixou registrado

### UNIP — graduação

A página oficial continua sendo `https://www.unip.br/cursos/graduacao/index.aspx`
(a canônica do próprio site) e separa **Curso Superior Tradicional** de **Curso
Superior de Tecnologia**. Oito cursos estavam marcados pelo site como **novos**:
Comunicação Institucional, Engenharia Agrícola, Engenharia Ambiental, Gestão da
Produção Industrial, Gestão de Startups e Empreendedorismo Digital, Manutenção
Industrial, Mídias Sociais Digitais e Sistemas Embarcados. **A lista não foi
comparada item a item** (não havia uma versão anterior para diff): o que se pode
afirmar é que a página está no ar e segue sendo a fonte.

A UNIP é uma **rede nacional**: o mesmo curso não existe em todas as
localidades, e a disponibilidade muda por campus e modalidade. O menu do
inspetor e o menu aberto nos campos da folha usam a mesma relação oficial. Ao
trocar a cidade, um curso selecionado que não aparece mais na nova localidade é
limpo; cursos sem cidade confirmada no snapshot permanecem disponíveis.

### ITA — graduação

A lista que existia no editor tinha **seis** cursos e estava **incompleta**.
Faltavam **Engenharia de Energia** e **Engenharia de Sistemas** (a página
oficial lista oito cursos profissionais). O **Curso Fundamental** (os dois
primeiros anos, sem diploma de engenheiro) e os **Programas de Formação
Complementar** (PFC-F, PFC-I, PFC-B, PFC-C, PFC-D) **não** entram: não são curso
de graduação concluído. O ITA tem campus único, em São José dos Campos.

### ITA — pós-graduação

Seis programas (EAM, EEC, FIS, EIA, CTE, PO). Duas ressalvas declaradas na nota
do catálogo: as páginas de mestrado e doutorado falam em **"cinco"** programas
enquanto o índice lista **seis** (o PG/PO é em associação com a UNIFESP) — a
contagem **não está confirmada**; e as áreas de concentração do **PG/EIA** não
estão expostas na página principal, então não entraram.

### USP — IFSC

Para graduação, a relação oficial do IFSC lista quatro cursos no Campus USP São
Carlos: Bacharelado em Física, Bacharelado em Física Biomolecular, Bacharelado
em Física Computacional e Licenciatura em Ciências Exatas. Esta última é
interunidades. A relação cidade × curso foi registrada em
[`USP-IFSC-CURSOS-POR-CIDADE.csv`](USP-IFSC-CURSOS-POR-CIDADE.csv), consultada
em 2026-10-06. É somente um registro de referência: não foi ligado aos menus,
catálogos ou lógica do site.

O Programa de Pós-Graduação em Física do IFSC tem **três áreas de concentração
desde 2019**: Física Teórica e Experimental, Física Biomolecular e Física
Computacional. **Não existem mais "opções"/"ênfases"** — o próprio programa
explica que a divisão em três áreas evitou "desnecessárias subdivisões em
ênfases".

O **Pacote USPSC 3.2**, que este template reproduz, ainda carrega os nomes
**anteriores** (Física Aplicada e Física Básica) e o comando `\opcao`. É por isso
que o campo `opcao` tem um catálogo separado, marcado como **nomes usados até
2019**: um projeto que venha do modelo do pacote pode legitimamente precisar
deles, e o autor precisa saber que a instituição não os usa mais.

O domínio antigo `www2.ifsc.usp.br/pos/` **redireciona** para
`www4.ifsc.usp.br/pos/` — a fonte canônica é o `www4`.

### UNIFESP

A UNIFESP tem **sete campi**: São Paulo (Escola Paulista de Medicina, Escola
Paulista de Enfermagem e Reitoria), São Paulo/Zona Leste (Instituto das Cidades,
em implementação), Guarulhos (EFLCH), Osasco (EPPEN), Diadema (ICAQF), São José
dos Campos (ICT) e Baixada Santista/Santos (ISS e IMAR). **Não há campus em
Bauru** — "Bauru" não aparece em nenhuma lista oficial consultada.

Programas: a lista é a **união de duas fontes oficiais**, porque nenhuma sozinha
cobre tudo — o índice canônico `https://ppg.unifesp.br/` (de onde saem a maioria
dos nomes) e o mapa **"Os sete campi"** da Apresentação Institucional 2024, que
lista programas que o índice não expõe com nome legível (Biotecnologia
Interunidades, Engenharia Biomédica, Engenharia e Ciência de Materiais, Inovação
Tecnológica, Matemática Pura e Aplicada, Análise Ambiental Integrada, Bioprodutos
e Bioprocessos, Saúde da Família, Ciências do Movimento Humano e Reabilitação,
Pesquisa Operacional ITA–UNIFESP, entre outros). **Ressalva declarada:** no PDF as
colunas de graduação e pós-graduação se embaralham na extração, então o **campus**
de cada programa deve ser conferido na página do próprio programa.

Os nomes que o índice mostra como "PPG em X" foram **abertos** para "Programa de
Pós-Graduação em X", que é a forma que a folha de rosto espera. Ficaram **fora**
os programas que o índice mostra só pela sigla (PPG DCH, PPG-DDI, PPG DMIP, PPG
PECMA, PPG Guarulhos) — sigla impressa na capa é pior do que a pessoa digitar o
nome — e as **áreas de concentração** de boa parte deles, porque as páginas as
renderizam por JavaScript e não entregam o texto.

Duas armadilhas que a conferência encontrou e que valem para a próxima rodada:
**não existe** PPG de História nem PPG chamado "Ciências Ambientais" na UNIFESP (o
de Diadema é **Análise Ambiental Integrada**); e o host `site.unifesp.br` devolve
**HTTP 200 com uma página-stub** para qualquer caminho inexistente, então 200
naquele host não confirma nada — os hosts confiáveis são `ppg.unifesp.br`,
`campus.unifesp.br`, `ppgaai.unifesp.br` e `profei.unifesp.br`.

## Como atualizar uma lista

1. Abra a **fonte** (a URL da tabela acima) e confira os nomes **como a
   instituição os escreve hoje** — é esse texto que sai impresso.
2. Atualize `itens` em `frontend/src/perfis/cursos.mts` e mude
   `fonte.verificadoEm` para a data de hoje.
3. Se a mudança tiver contexto (curso novo, programa extinto, nome que mudou),
   escreva isso na `fonte.nota` e replique neste documento.
4. Rode `node frontend/src/perfis/cursos.test.mjs` — ele cobra fonte https, data
   válida, cidade, item sem repetição e o campo existindo no bloco.

## Regra para template novo

Se o template tem um campo que **nomeia curso, programa, área, opção ou
unidade**, ele precisa de catálogo — o teste falha se o campo sair na folha e não
houver entrada em `perfis/cursos.mts`. Os campos que o autor nomeia são
justamente os que a instituição publica em lista oficial; os demais (título,
autores, resumo) são texto livre por natureza.
