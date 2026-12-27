/**
 * REGRAS DESTE MÓDULO — leia antes de acrescentar um template ao catálogo.
 *
 * Este arquivo é onde as regras por template são ESCRITAS, e é dele que saem as
 * skills gravadas na pasta de cada projeto (`ia/pasta-instrucoes.mts`). Duas
 * obrigações valem para qualquer perfil novo:
 *
 * 1. O bloco pré-textual nomeado aqui tem de EXISTIR no perfil (o mapa
 *    `BLOCO_PRETEXTUAL` e o teste "todo template acadêmico tem bloco
 *    pré-textual" cobram isso). Não há padrão silencioso: um perfil fora do
 *    mapa não recebe a seção — antes ele herdava o bloco do ITA e a skill
 *    mandava editar uma linha que o projeto não tinha.
 *
 * 2. Se o MODELO OFICIAL da instituição traz apêndice ou anexo, o template só
 *    está completo com o mecanismo INTEIRO — não basta escrever a seção aqui:
 *      a. campos `temApendice`/`tituloApendice`/`conteudoApendice` (e o par de
 *         anexo) no bloco pré-textual, em `blocks/catalogo.mts`;
 *      b. uma entrada em `perfis/pos-textuais.mts` — a FONTE ÚNICA do esquema,
 *         que este arquivo, o `artbook.py` da pasta e o paginador leem;
 *      c. `gerarPaginasPosTextuais<Perfil>` no módulo do perfil, com o esquema
 *         de identificação da instituição (LETRA na UNIP e na USP, NÚMERO na
 *         UNIFESP);
 *      d. o ramo do perfil em `paginar/capitulos.ts` (a lista `posTextual`);
 *      e. as regras de CSS das folhas.
 *    Enquanto isso não existir, a seção de apêndices desta função tem de dizer
 *    ao agente, com todas as letras, que o template não os gera — e não
 *    deixá-lo inventar `_posTextual`. O teste `ia/instrucoes-apendices.test.mjs`
 *    cobra a coerência entre o catálogo, esta função e a CLI.
 */
import { esquemaPosTextual } from '../perfis/pos-textuais.mts';
import { EXEMPLO_FIGURA_MISTA } from './exemplo-figura-composta.mts';

/** Instruções-base versionadas para orientar a edição de um trecho com IA. */
export const VERSAO_INSTRUCOES = 'instrucoes v8';
/** A sintaxe dos campos de texto: vale para a resposta colada e para o arquivo. */
export const SINTAXE_INLINE = `SINTAXE INLINE
Nos campos de texto, preserve a sintaxe inline do editor: **negrito**,
*itálico*, \`código\`, ==termo-chave==, __sublinhado__, ~~riscado~~ e ~nota~.
Equações no texto usam $x=3$ (em linha, no meio da frase).
NÃO use $$x=3$$ no meio de uma frase: $$ é display e QUEBRA o parágrafo.
Para equação em linha própria, use o bloco Equação do documento (não $$ no parágrafo).
Citações usam \\cite{chave} ou \\citeonline{chave}; referências cruzadas usam
\\ref{fig:chave} e equações referenciadas usam \\eqref{eq:chave}. Não converta
essas marcações em HTML ou formatação Markdown diferente.
`;

/**
 * Produz instruções sem dependências de navegador ou estado do editor.
 * Dados variáveis do documento, perfil, catálogo e referências são anexados
 * pelo montador do pacote; aqui fica apenas o contrato estável para a IA.
 */
export function montarInstrucoes(): string {
  return `${VERSAO_INSTRUCOES}

Você está ajudando a editar um trecho de um trabalho no editor Artbook. Preserve
o sentido e o estilo do texto e devolva o trecho inteiro, na nova ordem.

FORMATO DA RESPOSTA
Responda somente com NDJSON: um objeto JSON por linha, sem cercas Markdown,
comentários ou texto antes ou depois. Cada objeto representa um bloco. Mantenha
o id de cada bloco que continuar, inclusive quando alterar seu conteúdo. Um
bloco sem id ou com id novo será tratado como adição; ids que não aparecerem
serão tratados como remoções. Devolva também os blocos que não foram alterados.

REGRAS
Use somente tipos e campos existentes no catálogo fornecido junto do trecho.
Não invente tipos, campos nem ids. Nesta resposta em NDJSON, só aponte para
imagens que já existam na pasta do projeto; nunca alegue que um arquivo de
imagem foi criado se você não o gravou no disco. Agentes que editam diretamente
os arquivos do projeto podem criar imagens seguindo as instruções de direitos
autorais da skill do projeto. Preserve a estrutura dos dados e não altere
informações fora do pedido. Para citar uma obra, use somente uma
chave de referência fornecida, com a sintaxe \\cite{chave}; se a obra ainda não
estiver na lista, acrescente um bloco de referência ao trecho.
Use dados._posTextual SOMENTE nos templates que têm apêndice ou anexo no modelo
oficial — a receita de cada um está na seção APÊNDICES E ANEXOS abaixo. Nos
demais perfis não invente _posTextual.

EDIÇÃO DIRETA DO PROJETO
Quando editar os arquivos locais do projeto, altere projeto.ndjson: é um arquivo
NDJSON UTF-8, com um objeto JSON por linha (cabeçalho primeiro, depois blocos).
Consulte artbook.schema.json e use apenas os tipos e campos do perfil em
AGENTS.md. Preserve ids, metadados, ordem dos blocos e imagens existentes; não
reescreva nem formate o arquivo como um único array JSON. Não edite
projeto.ndjson.backup: ele é a cópia de segurança. Depois de salvar, abra ou
recarregue o projeto no Artbook para validar a alteração. Esta pasta contém os
dados do documento, não o código-fonte da aplicação Artbook.

${SINTAXE_INLINE}`;
}

/**
 * Instruções operacionais que dependem do template ativo, para quem edita o
 * projeto.ndjson direto (skills e AGENTS.md da pasta). Escritas em passos, com
 * o caso mais comum resolvido sem pergunta: modelos pequenos seguem a ÚLTIMA
 * instrução que leem, e um "pergunte se faltar" solto vencia a regra certa.
 */
/**
 * Bloco de pré-textuais de cada template. O nome e a chave curta andam juntos:
 * escrever "pretextuais-ita" na skill da UNIFESP manda o agente editar um bloco
 * que não existe no projeto (e a chave `U` só existe desde a UNIFESP).
 *
 * O template SEM bloco de pré-textuais fica FORA do mapa — e não herda o do ITA
 * por padrão. Um `?? BLOCO_PRETEXTUAL['tg-ita']` silencioso já escreveu a chave
 * `"T":"I"` na skill de um perfil que não tem esse bloco; quem não está aqui não
 * recebe a seção (ver `blocoPretextualDoTemplate`).
 */
const BLOCO_PRETEXTUAL: Record<string, { nome: string; chave: string }> = {
  'fapesp-regular': { nome: 'pretextuais-fapesp', chave: '"T":"pretextuais-fapesp"' },
  'fapesp-bolsas': { nome: 'pretextuais-fapesp', chave: '"T":"pretextuais-fapesp"' },
  'tcc-unip': { nome: 'pretextuais-unip', chave: '"T":"pretextuais-unip"' },
  'tese-unifesp': { nome: 'pretextuais-unifesp', chave: '"T":"U"' },
  'tg-ita': { nome: 'pretextuais-ita', chave: '"T":"I"' },
  'tese-ita': { nome: 'pretextuais-ita', chave: '"T":"I"' },
  // A USP não tem chave curta (como a UNIP): o `T` é o nome inteiro.
  'usp-ifsc': { nome: 'pretextuais-usp-ifsc', chave: '"T":"pretextuais-usp-ifsc"' },
  'usp-ifsc-en': { nome: 'pretextuais-usp-ifsc', chave: '"T":"pretextuais-usp-ifsc"' },
};

/** O bloco de pré-textuais do template, ou `null` quando ele não tem um. */
export function blocoPretextualDoTemplate(perfil: string): { nome: string; chave: string } | null {
  return BLOCO_PRETEXTUAL[perfil] ?? null;
}

/**
 * A receita de apêndice/anexo dos perfis que identificam por LETRA e aceitam
 * elementos EXTRAS (marcador): UNIP, USP, TG ITA e Tese ITA. Uma receita só,
 * montada da FONTE ÚNICA do esquema (`perfis/pos-textuais.mts`) — o grupo que a
 * skill manda gravar no `_posTextual` é o MESMO que o `artbook.py` da pasta
 * confere e o MESMO que o paginador lê. Antes, o texto era fixo aqui e a
 * validação era fixa lá, e as duas divergiram (a skill da UNIFESP ensinava um
 * grupo que o script recusava); e a receita do ITA não existia, porque o
 * apêndice do ITA era uma folha única de texto livre.
 *
 * `abertura` é a frase que diz COMO o template identifica o elemento ("por
 * LETRA", "como o modelo do USPSC") — é o que muda entre os perfis.
 */
function regrasDeApendiceLetrado(perfil: string, abertura: string): string {
  const esquema = esquemaPosTextual(perfil);
  const bloco = blocoPretextualDoTemplate(perfil)?.nome ?? '';
  if (!esquema || !bloco) {
    return `APÊNDICES E ANEXOS
Este template não gera apêndice nem anexo com blocos dentro. Não invente
_posTextual: escreva o conteúdo no corpo do trabalho e avise a pessoa.`;
  }
  return `APÊNDICES E ANEXOS
${abertura} Qualquer bloco (tabela, parágrafo, figura…) pode ir para dentro de um apêndice ou anexo: é um bloco comum com d._posTextual dizendo onde ele aparece. A posição da linha no arquivo não muda o apêndice em que ele aparece; ela só define a ordem dentro dele. Siga estes passos, em ordem, e pare no primeiro que servir:

1. Já há blocos naquele apêndice (linhas com d._posTextual.tipoElemento
   "apendice", sem marcador)? Copie o d._posTextual de um deles, igual, e insira
   a linha nova logo depois do último bloco desse apêndice.
2. Senão, use o Apêndice A do bloco ${bloco}, SEM perguntar nada:
   - no bloco ${bloco}, deixe "temApendice":true (e preencha "tituloApendice" se
     estiver vazio e o pedido sugerir um título — só o título, sem "APÊNDICE A –":
     o template já escreve o rótulo);
   - no bloco novo, use
     "_posTextual":{"id":"<i do bloco ${bloco}>","campo":"conteudoApendice","grupo":"${esquema.apendice}","letra":"A","tipoElemento":"apendice"}
   - acrescente a linha nova no fim do arquivo.
3. Só pergunte se existirem dois ou mais apêndices e o pedido não disser em qual
   deles.

Para ANEXO é igual, trocando: temAnexo, tituloAnexo, "campo":"conteudoAnexo",
"grupo":"${esquema.anexo}" e "tipoElemento":"anexo".
Ao ligar um apêndice ou anexo, preencha também o título dele (tituloApendice ou
tituloAnexo): vazio, a página mostra "Título do apêndice".
Nunca copie "marcador":true para um bloco novo: ele só existe no bloco que abre
um apêndice extra.

Exemplo completo (tabela no Apêndice A; o bloco ${bloco} tem "i":"bnjxa2kd4"):
{"i":"bt4bela01","T":"t","d":{"legenda":"Composição de frutos por 100 g","credito":"Autoria Própria","etiqueta":"","listrada":false,"tabela":{"linhas":[["Fruto","Energia (kcal)"],["Coco","354"]]},"_posTextual":{"id":"bnjxa2kd4","campo":"conteudoApendice","grupo":"${esquema.apendice}","letra":"A","tipoElemento":"apendice"}}}`;
}

/** Texto único sobre o sistema de citação dos templates AUTORAIS (a escolha mora em m.citacao). */
export const REGRA_CITACAO_AUTORAL = `CITAÇÕES: AUTOR-DATA OU NUMÉRICO
Neste template o usuário escolhe como as citações saem, em Layout > Referências.
A escolha fica em \`m.citacao\` (linha 1 do projeto.ndjson): ausente, vale o
AUTOR-DATA da ABNT — chamada "(SOBRENOME, 2020)", lista em ordem alfabética —, e
"numerico" troca por chamada "[1]", com a lista numerada na ordem de citação
("[1] SOBRENOME, Nome. Título…"). Escreva SEMPRE \\cite{chave} e \\citeonline{chave}:
o editor monta a chamada e a lista no sistema escolhido, então não digite
"(Silva, 2020)" nem "[1]" à mão, não renumere nem reordene as referências, e não
altere \`m.citacao\` sem o usuário pedir. Só os templates autorais têm essa escolha: nos de
universidade o sistema é fixo, e \`m.citacao\` ali é ignorado.`;

/**
 * Regras da Folha de atividade e das lacunas — só nos três templates AUTORAIS
 * que têm o bloco `folha` (Artbook, Página limpa e Página limpa · 2 colunas).
 * É a mesma seção para o pacote colado e para a skill/AGENTS.md da pasta.
 */
const REGRAS_FOLHA_E_LACUNAS_BASE = `FOLHA DE ATIVIDADE E LACUNAS
Use a folha ("T":"F") e o espaço de resposta ("T":"R") para atividades impressas.
A folha ocupa UMA página: os blocos comuns que vêm DEPOIS dela (até o próximo
"T":"F" ou "T":"c") são o conteúdo dela, e o exercício é um \`exercicio-titulo\`
seguido dos blocos comuns com \`_grupo\` e \`_papel\`.
Modelos e áreas: "caixas" (a), "colunas" (a esquerda, b direita), "leitura"
(a texto, b atividades), "investigacao" (a hipótese, b procedimento, c registro,
d conclusão) e "mista" (a texto, b esquema/figura, c largura total). Papel:
branco, pautado, quadriculado, caligrafia, milimetrado ou pontilhado. Densidade:
normal ou compacta. Opcionais da folha: formato ("pagina", "duas" = duas cópias
por página com linha de corte, ou "a5"), versao ("", "A", "B" ou "C": B e C
embaralham as questões e as alternativas, e o gabarito acompanha), escola
(texto pequeno acima da identificação), camposCabecalho (campos separados por
vírgula, até 6; vazio = Nome, Turma, Data) e nota (booleano: imprime "Nota:
___ / total"). Escolha a área
com \`d._area\` no bloco de conteúdo; ausente ou fora do modelo, ele cai na
primeira área e nunca some.
Lacunas no texto: {{resposta}} sai em branco e numerada na versão do aluno, e
com a resposta na do professor; {{resposta|letras}} desenha uma caixinha por
letra; {{resposta|40}} ou {{resposta|letras|40}} fixa a largura em mm. A
numeração é automática e reinicia em cada exercicio-titulo — não digite números.
Espaço de resposta: campos rotulo, linhas (1 a 30), estilo (linhas, quadriculado
ou caixa) e os opcionais rotuloFlutuante (booleano), alturaMm (10 a 250, em mm),
papel (herdar, branco, pautado ou quadriculado), desenho (booleano), lado (texto
que ativa um segundo campo), rotuloLado e respostaLado. resposta e respostaLado
são o GABARITO do professor: saem na versão do professor e somem na do aluno sem
mudar a altura.
Questão pronta ("T":"Q"): campos forma ("multipla", "vf", "ligar", "banco" ou
"ordenar"), enunciado, itens (um por linha) e os opcionais resposta e pontos.
Múltipla escolha: itens são as alternativas e resposta é a letra (B ou B, D).
Verdadeiro ou falso: itens são as afirmações e resposta é V F V. Ligar colunas:
cada item é "esquerda = direita" (a coluna direita é embaralhada pela folha).
Banco de palavras: itens são as palavras (use {{palavra}} no texto). Ordenar:
itens na ordem CERTA (a folha os embaralha). A resposta só aparece na versão do
professor. exercicio-titulo e questao aceitam pontos (texto, ex.: "2" ou "0,5");
a folha soma e mostra "Total" no rodapé, e a numeração dos exercícios recomeça
em 01 a cada folha. Gabarito separado: gere uma folha a partir da barra da
folha; no arquivo ela é uma folha com "_papel":"resolucao" (some para o aluno).
Regras: a folha é UMA página — conteúdo demais gera o aviso visível "Conteúdo
maior que a página" e não é dividido; não digite a numeração dos exercícios nem
das lacunas; não use folha em template de universidade (só Artbook, Página limpa
e Página limpa · 2 colunas).`;

// A linha NDJSON de exemplo fica SÓ na skill/AGENTS.md: no pacote colado ela
// seria lida por `extrair` como se fosse um bloco da resposta (o pacote é
// NDJSON puro no TRECHO, e os exemplos de lá não podem virar blocos).
export const REGRAS_FOLHA_E_LACUNAS = `${REGRAS_FOLHA_E_LACUNAS_BASE}
Exemplo de linha da folha (todas as chaves do bloco):
{"i":"bfolha01","T":"F","d":{"titulo":"Ciclo da água","subtitulo":"Leia e responda.","modelo":"mista","papel":"branco","densidade":"normal","cabecalho":true}}
Depois dela, o conteúdo:
{"i":"bp1","T":"p","d":{"texto":"A água {{evapora}} ao receber calor.","_papel":"enunciado","_area":"a"}}
{"i":"bq1","T":"Q","d":{"forma":"multipla","enunciado":"Qual fase forma as nuvens?","itens":"Evaporação\nCondensação\nPrecipitação","resposta":"B","pontos":"1","_area":"b"}}
{"i":"br1","T":"R","d":{"rotulo":"Resposta","linhas":"4","estilo":"linhas","rotuloFlutuante":true,"alturaMm":45,"papel":"branco","lado":"sim","rotuloLado":"Cálculo","resposta":"Vapor de água.","respostaLado":"Q = m·L","desenho":false}}`;

// Versão do pacote: mesma lição, sem bloco JSON literal para o extrator não
// confundir o exemplo com o trecho que a IA deve devolver.
export const REGRAS_FOLHA_E_LACUNAS_DO_PACOTE = `${REGRAS_FOLHA_E_LACUNAS_BASE}
Para criar uma folha, grave uma linha NDJSON com "i", "T":"F" e "d" contendo
titulo, subtitulo, modelo, papel, densidade e cabecalho (por exemplo, T "F" com
modelo "mista"); as linhas seguintes são o conteúdo, com T "p" para o texto e
T "R" para o espaço de resposta.`;

export function montarRegrasDoTemplate(perfil: string): string {
  const regrasFapesp = perfil.startsWith('fapesp-') ? `FAPESP: modelo autoral baseado no roteiro oficial.
Edite o bloco pretextuais-fapesp existente (linha com "T":"pretextuais-fapesp"): titulo, tituloIngles, pesquisador, instituicao,
candidato, modalidade, resumo e abstract. Não invente pesquisadores, instituições ou resultados.
Resumos: até 20 linhas. Auxílio Regular: duas folhas de rosto PT/EN, espaço 1,5,
Arial 12, margens laterais 30/15 mm, até 25 páginas excluindo folhas de rosto e bibliografia.
Bolsas: espaço duplo, até 20 páginas; conferir também a modalidade específica.
Preserve as seções do roteiro, incluindo atividades da equipe no Regular.
ESTRUTURA FAPESP NO MENU E NO DOCUMENTO
Cada item principal do roteiro deve ser uma divisão de primeiro nível, com
bloco capítulo ("T":"c"), como irmão dos demais capítulos. Não coloque
"Resultados esperados", "Objetivos" nem outro item obrigatório como seção
("T":"s") ou subseção dentro de Introdução. Use os títulos oficiais como
títulos desses capítulos, na ordem do roteiro; não crie um capítulo genérico
"Introdução" envolvendo os itens. Se o projeto já tiver esses títulos como
seção, converta o próprio bloco para capítulo preservando ID, texto e conteúdo
associado, em vez de duplicar o título. O bloco de cronograma fica logo depois
do capítulo que trata do cronograma; parágrafos detalhados ficam junto à
atividade correspondente.
Use blocos referencia para bibliografia e figuras/tabelas com legenda explicativa.
Orçamento e demais anexos são enviados separadamente no SAGe.

ESCRITA DO PROJETO FAPESP
Bolsas: resumo na identificação; depois Introdução e justificativa (com síntese da
bibliografia fundamental), Objetivos, Plano de trabalho e cronograma de sua execução,
Material e métodos e Forma de análise dos resultados, nessa ordem.
Regular: Enunciado do problema, Resultados esperados, Desafios científicos e
tecnológicos e os meios e métodos para superá-los, Cronograma de execução,
Descrição das atividades desenvolvidas pela equipe, Disseminação e avaliação e Outros apoios.
Preencha os blocos existentes; não duplique os títulos. Acrescente parágrafos
nos lugares correspondentes. Fundamente afirmações com referências verificáveis,
usando as chaves BibTeX do projeto. Não invente publicações, dados preliminares,
recursos disponíveis, aprovações éticas ou resultados de pesquisa ainda não realizada.
Consulte também a norma da modalidade/chamada: este template não reúne os anexos.
Fontes: https://fapesp.br/253/projeto-de-pesquisa e
https://fapesp.br/10408/roteiro-para-formatacao-do-projeto-de-pesquisa-auxilio-a-pesquisa-regular

CRONOGRAMA E PARÁGRAFOS DAS ATIVIDADES
O bloco tem "T":"cronograma". Seus campos relevantes são:
- unidade: "Mês", "Bimestre", "Trimestre", "Semestre" ou "Ano";
- periodos: string com um inteiro de 1 a 36;
- atividades: uma linha por atividade, no formato "Título | 1-3, 6";
- descricoes: array JSON de strings. A posição 0 descreve a primeira atividade,
  a posição 1 a segunda, e assim por diante. Cada string aceita parágrafos e
  marcação inline, incluindo citações. Use texto de execução, entregas e método,
  mantendo o título curto para a grade;
- mostrarDetalhes e mostrarNomes: booleanos JSON, não strings;
- legenda e etiqueta: legenda textual e chave de referência cruzada.
Ao reordenar, inserir ou remover atividades, faça a mesma mudança no array
descricoes; preserve as descrições e os períodos das atividades não alteradas.
Marque relatórios em períodos separados quando necessário, por exemplo 4, 8, 12.
Não fixe o número da tabela: o editor calcula pela ordem no documento.

CLI PARA ESCREVER OS CAMPOS
Execute na pasta do projeto, onde estão artbook.py e projeto.ndjson:
  python3 artbook.py conferir
  python3 artbook.py listar
  python3 artbook.py tipos --tipo cronograma
Para escrever um parágrafo, grave texto.txt em UTF-8 e use o ID real:
  python3 artbook.py alterar --id ID_PARAGRAFO --campo texto --texto-arquivo texto.txt --simular
  python3 artbook.py alterar --id ID_PARAGRAFO --campo texto --texto-arquivo texto.txt
Para o cronograma, grave um objeto JSON em cronograma.json com os campos que vai
alterar, incluindo o array completo de descricoes se escrever descrições:
  python3 artbook.py alterar --id ID_CRONOGRAMA --dados-arquivo cronograma.json --simular
  python3 artbook.py alterar --id ID_CRONOGRAMA --dados-arquivo cronograma.json
Não use --campo descricoes.0 na CLI: passe descricoes como array em --dados-arquivo.
Finalize com conferir e examine os avisos. O limite de linhas e páginas precisa
ser conferido no PDF final; a CLI não mede a diagramação.` : null;
  const bloco = blocoPretextualDoTemplate(perfil);
  const pretextual = bloco?.nome ?? '';
  const chavePretextual = bloco?.chave ?? '';

  const preTextuais = bloco ? `PÁGINAS PRÉ-TEXTUAIS
Capa, folha de rosto, orientação, resumo e apêndices/anexos ligados ou
desligados moram num único bloco ${pretextual} (linha com ${chavePretextual}). Ele
já existe: edite os campos dele, nunca crie outro. Se o arquivo tiver também um
bloco de pré-textuais de OUTRO template (sobra de uma troca de modelo), ignore-o
e não o use como referência.` : '';

  const orientacao = bloco ? `COORIENTAÇÃO
Para adicionar uma coorientadora ou coorientador, edite o bloco ${pretextual}.
Defina temCoorientador como true, coorientador com o nome completo,
coorientadorGenero como "feminino" ou "masculino" e coorientadorTitulacao com a
titulação, se fornecida. O orientador usa os campos orientador,
orientadorGenero e orientadorTitulacao, do mesmo jeito.
Nos campos de nome vai só o nome, sem título nem papel ("Helena Duarte", não
"Profa. Dra. Helena Duarte"): o template monta "Orientadora", "Coorientador" e
o título a partir do gênero e da titulação. A titulação aceita SOMENTE estes
valores: "doutor" (Dr., Dra., PhD), "mestre" (Me., Ma., MSc), "especialista"
(Esp.), "professor" (só Prof./Profa.) ou "" (não informada).` : '';

  const orientacaoUnifesp = `ORIENTAÇÃO E BANCA
No bloco pretextuais-unifesp a orientação e a banca são campos simples, sem
gênero nem titulação (este template não tem esses campos — escreva o nome como
ele deve sair impresso): orientador e coorientador levam o nome completo,
temCoorientador liga a linha da coorientação e orientadorInstituicao é a
instituição de origem do orientador. A banca usa banca0 a banca4 (nomes) com
banca0Instituicao a banca4Instituicao, e dataAprovacao no formato DD/MM/AAAA.`;

  const tabelas = `TABELAS
Uma tabela é um bloco "T":"t". Em d.tabela.linhas vai uma matriz de textos: a
primeira linha são os cabeçalhos, e todas as linhas têm o mesmo número de
colunas. Preencha d.legenda (sem "Tabela 1 -": o número é automático) e
d.credito com a fonte dos dados (ou "Autoria Própria").`;

  const figuraComposta = `FIGURA COM SUBFIGURAS (a), (b)
Nos templates acadêmicos, uma figura com partes é UM bloco Prancha ("T":"P"). Ela sai como
"Figura 1 - Título", com as imagens lado a lado marcadas (a), (b)… e as
descrições "(a) …; (b) …" embaixo. Não escreva "(a)", "(b)" nem o número à
mão, e não faça duas figuras separadas: a letra e o número são automáticos.
- d.titulo: o título da figura inteira. Na interface, use Inserir → Figura com
  subfiguras; o título pode ser editado no mesmo inspetor da parte selecionada.
- d.linhas: uma linha por subfigura, na ordem (a), (b)…, com id distinto
  (l0, l1…) e "codigo":null. Em figura: imagem (arquivo que já existe em
  imagens/), figuraLargura (fração da largura da célula: "1" ocupa toda a célula,
  "0.75" ocupa 75%), legendaFigura (a descrição da parte), credito ("Autoria
  Própria" ou \\citeonline{chave}, como em CITAR A FONTE DE UMA FIGURA) e
  etiqueta ("fig:nome-a"), que \\ref{fig:nome-a} cita como "Figura 1(a)".
As partes ficam em duas colunas e centralizadas verticalmente em cada fileira.
figuraLargura não muda o número de colunas. Cada subfigura aceita figura.tipo
"imagem", "equacao", "tikz" ou "grafico". Para fórmulas estáticas, preencha
equacaoLatex. Para TikZ, grave o fonte em figura.tikz e deixe figura.imagem
vazio: ao abrir/recarregar, o site compila automaticamente e salva o PNG. A
pasta precisa estar autorizada; em colaboração, use a compilação manual.
Para editar ou recompilar, selecione "Desenho TikZ" e use "Compilar TikZ e
inserir na subfigura" no inspetor: Compilar, depois Inserir imagem. Também é
possível alterar o fonte pela CLI e limpar figura.imagem para gerar outra imagem.
A CLI Python não compila TikZ; não invente um PNG nem grave URLs blob: no arquivo.
Para um gráfico de equação, use figura.tipo "grafico", equacaoLatex e
figura.grafico (tipo, altura e opcoes). Exemplo de mapa de contorno:
{"tipo":"grafico","equacaoLatex":"z=x^2-y^2","grafico":{"tipo":"contour_map",
"altura":60,"opcoes":{"showGrid":true,"palette":"viridis","enforce1to1":false}}}. O editor
renderiza o gráfico dinamicamente na página e gera o PNG ao exportar o LaTeX;
figura.graficoPng é cache gerenciado pelo site, não crie nem edite esse campo.
Legendas, créditos e etiquetas pertencem à parte, e as letras/numeração são
automáticas.
enforce1to1: false permite que contour_map preencha o painel retangular;
true mantém escala igual dos eixos. Use booleanos; a altura é em mm, de 20 a
160 (padrão 60). O site usa a mesma largura e configuração na imagem exportada.
Grave em dados.json e rode \`python3 artbook.py inserir --tipo prancha --depois ID --dados-arquivo dados.json\`:
{"titulo":"Comparação entre os dois métodos de medição","linhas":[{"id":"l0","figura":{"imagem":"imagens/metodo-a.png","figuraLargura":"1","legendaFigura":"Método por contato","credito":"Autoria Própria","etiqueta":"fig:metodo-a"},"codigo":null},{"id":"l1","figura":{"imagem":"imagens/metodo-b.png","figuraLargura":"1","legendaFigura":"Método óptico","credito":"\\\\citeonline{nasa2024terra}","etiqueta":"fig:metodo-b"},"codigo":null}]}
EXEMPLO COMPLETO: IMAGEM, FÓRMULA, GRÁFICO E TIKZ
Antes, salve uma imagem própria em imagens/metodo-a.png. Grave o JSON abaixo
em figura-composta.json (sem cercas Markdown):
${EXEMPLO_FIGURA_MISTA}
\`python3 artbook.py inserir --tipo prancha --fim --dados-arquivo figura-composta.json --simular\`
\`python3 artbook.py inserir --tipo prancha --fim --dados-arquivo figura-composta.json\`
\`python3 artbook.py conferir\`
A simulação não grava o projeto. A inserção preserva os outros blocos e cria
um ID novo. Recarregue o projeto no site para desenhar o gráfico e compilar o
TikZ; o Python não gera esses PNGs. Para editar uma composição existente, use
\`python3 artbook.py alterar --id ID --dados-arquivo figura-composta.json --simular\`
e depois o mesmo comando sem --simular. Ajuste os ids das linhas e etiquetas
ao projeto e preserve as partes existentes que não fazem parte da alteração.
No texto: "A \\ref{fig:metodo-a} mostra o método por contato, e a \\ref{fig:metodo-b}, o óptico."`;

  if (regrasFapesp) return [regrasFapesp, tabelas, figuraComposta].join('\n\n');

  if (perfil === 'tg-ita') return [preTextuais, orientacao, tabelas, figuraComposta, regrasDeApendiceLetrado('tg-ita', 'No TG ITA o apêndice e o anexo são identificados por LETRA — "APÊNDICE A – Título" —, como a ABNT e o modelo do ITA (a própria classe do ITA imprime o rótulo e a letra).')].join('\n\n');

  if (perfil === 'tcc-unip') return [preTextuais, orientacao, tabelas, figuraComposta, regrasDeApendiceLetrado('tcc-unip', 'No TCC UNIP o apêndice e o anexo são identificados por LETRA — "APÊNDICE A – Título" —, como manda a ABNT.')].join('\n\n');

  if (perfil === 'artbook') return [tabelas, `MATERIAL DO ALUNO E EXERCÍCIOS
Um exercício NÃO é um tipo de bloco: é uma sequência de blocos comuns com o
mesmo \`_grupo\` no \`d\` (ex.: "exercicio-banquete"). O \`_papel\` marca a
categoria do bloco — "enunciado", "dica", "resolucao" ou "orientacao" — e a
versão do aluno omite dica, resolução e orientação conforme
\`m.material.ocultosNoAluno\`. Marque sempre o papel; não tente deduzi-lo do
texto. Os atributos do grupo ficam em \`m.material.grupos\`.
As atividades são resolvidas NO PAPEL: depois do enunciado, use um bloco
"espaco-resposta" (T "R") com \`rotulo\` e \`linhas\` (1 a 30) para reservar as
linhas pautadas da resposta escrita à mão. Não crie campo de resposta no site.
O campo \`resposta\` desse bloco é o GABARITO do professor: sai dentro do espaço e
some na versão do aluno, sem mudar a altura. Prefira-o a uma resolução em bloco
separado quando as duas versões precisarem do mesmo layout.`, REGRAS_FOLHA_E_LACUNAS, `LINHAS NO ARTBOOK
O limite é 37 caracteres por linha de CÓDIGO, incluindo espaços: a coluna de
leitura mede ~45 colunas na fonte monoespaçada, e 37 deixam espaço para dois
níveis de indentação sem quebra automática. A CLI valida: \`conferir\` avisa
(código \`codigo_longo\`, com bloco, linha e comprimento) e as operações de
gravação RECUSAM a linha longa sem truncar nada. Para outro formato, use
\`--limite-codigo N\` (0 desliga). Quando possível, encurte a redação ou organize
quebras naturais, sem cortar conteúdo necessário.
O limite vale para o código exibido na folha, não para as linhas do arquivo
NDJSON: preserve um objeto JSON por linha e não fragmente parágrafos
artificialmente para contar caracteres.`, `PRANCHAS, TIKZ E GRÁFICOS
Mantenha cada bloco Prancha ("T":"P") como página inteira. Uma linha com figura
pode ter tipo "imagem", "equacao", "tikz" ou "grafico". A equação estática usa
equacaoLatex. Para TikZ, grave o fonte em figura.tikz com figura.imagem vazio:
o site compila automaticamente ao abrir/recarregar, fora da sala colaborativa
e quando a pasta está autorizada. Para recompilar um PNG existente, escolha
"Desenho TikZ" e use "Compilar TikZ e inserir na subfigura" no inspetor,
ou altere o fonte e limpe figura.imagem. Não invente caminho de imagem.
Para gráfico dinâmico, use figura.tipo "grafico", equacaoLatex e a configuração
figura.grafico. Exemplo de mapa de contorno:
{"tipo":"grafico","equacaoLatex":"z=x^2-y^2","grafico":{"tipo":"contour_map",
"altura":60,"opcoes":{"showGrid":true,"palette":"viridis","enforce1to1":false}}}. O editor
renderiza a figura na página e cria figura.graficoPng ao exportar o LaTeX; esse
campo é cache e não deve ser fabricado nem editado manualmente. A legenda, o
crédito e a etiqueta ficam na própria parte.
enforce1to1: false libera a proporção dos eixos do contorno para preencher o
painel. figuraLargura é relativa à célula ("1" ou "0.75"); no modelo Livre,
ela não muda o número de colunas. Os outros modelos da Prancha definem os slots.
EXEMPLO COMPLETO: IMAGEM, FÓRMULA, GRÁFICO E TIKZ
Salve uma imagem própria em imagens/metodo-a.png e grave este JSON em
figura-composta.json, sem cercas Markdown:
${EXEMPLO_FIGURA_MISTA}
\`python3 artbook.py inserir --tipo prancha --fim --dados-arquivo figura-composta.json --simular\`
\`python3 artbook.py inserir --tipo prancha --fim --dados-arquivo figura-composta.json\`
\`python3 artbook.py conferir\`
Recarregue o projeto no site: o Python grava/valida os dados; o site desenha o
gráfico, compila o TikZ e gera os PNGs. Nunca preencha figura.graficoPng à mão.

APÊNDICES
O template Artbook não tem apêndice. Não invente um nem use _posTextual; se
pedirem um apêndice, pergunte em qual seção existente o conteúdo deve entrar.`, REGRA_CITACAO_AUTORAL].join('\n\n');

  // `tese-ita` compartilha o bloco `pretextuais-ita` com o TG, mas as folhas são
  // outras (a pós não tem capa; tem verso com a ficha catalográfica).
  if (perfil === 'tese-ita') {
    return [`PÁGINAS PRÉ-TEXTUAIS
A folha de rosto, o verso com a ficha catalográfica, o resumo, o abstract, as
listas e o sumário moram no bloco pretextuais-ita (linha com "T":"I"). Ele já
existe quando o autor o inseriu: edite os campos dele, nunca crie outro. Na pós
NÃO existe capa — a primeira folha é a de rosto, com a natureza do trabalho e a
banca na mesma página.`, orientacao, tabelas, figuraComposta, regrasDeApendiceLetrado('tese-ita',
    'Na Tese ITA o apêndice e o anexo são identificados por LETRA — "APÊNDICE A – Título" —, como a ABNT e o modelo do ITA (a própria classe do ITA imprime o rótulo e a letra).')].join('\n\n');
  }

  // `tese-unifesp` tem bloco PRÓPRIO: a lista de folhas e a ordem não são as
  // mesmas do TCC UNIP (a UNIFESP tem folha de identificação, declaração de uso
  // de IA e resumo ESTRUTURADO).
  if (perfil === 'tese-unifesp') {
    return [`PÁGINAS PRÉ-TEXTUAIS
Capa, folha de rosto, ficha catalográfica (no verso da folha de rosto), folha de
identificação, folha de aprovação, declaração de uso de IA, resumo e abstract
moram no bloco pretextuais-unifesp (linha com "T":"U"). Ele já existe quando o
autor o inseriu: edite os campos dele, nunca crie outro.
O resumo da UNIFESP é ESTRUTURADO, em quatro partes: Objetivo, Métodos,
Resultados e Conclusão (norma 4.1.12). Não escreva o resumo em parágrafo único.
A declaração de uso de IA generativa é obrigatória (norma 4.1.10); quando não
houve uso, fica a declaração negativa.`, orientacaoUnifesp, tabelas, figuraComposta, `APÊNDICES E ANEXOS
Na UNIFESP o apêndice e o anexo são identificados por NÚMEROS consecutivos —
"Apêndice 1 – Questionário inicial (maternidade)", não "APÊNDICE A" (norma
4.3.1/4.3.2). Os campos são os mesmos do TCC UNIP: temApendice, tituloApendice e
conteudoApendice no bloco pretextuais-unifesp (e temAnexo, tituloAnexo,
conteudoAnexo). Qualquer bloco pode ir para dentro de um apêndice: é um bloco
comum com d._posTextual, como no perfil TCC UNIP, trocando o grupo e a letra:
  "campo":"conteudoApendice", "grupo":"__apendice-unifesp",
  "letra":"<NÚMERO>", "tipoElemento":"apendice"
O PRIMEIRO apêndice é o próprio bloco pretextuais-unifesp (letra "1"); os
seguintes são blocos com _posTextual, numerados "2", "3"… em ordem. Para ANEXO é
igual, trocando temAnexo/tituloAnexo/conteudoAnexo, o grupo para
"__anexo-unifesp" e o tipoElemento para "anexo".`].join('\n\n');
  }

  // A USP tem DOIS templates (português e inglês) para UM bloco pré-textual: o
  // layout é o mesmo, e a língua decide a ORDEM do resumo/abstract, os rótulos
  // da folha de rosto e os textos padrão. A orientação também é por campos
  // simples (sem `orientadorTitulacao`), e por isso ela NÃO pode reusar o texto
  // do ITA: mandaria o agente escrever num campo que não existe.
  if (perfil === 'usp-ifsc' || perfil === 'usp-ifsc-en') {
    const ingles = perfil === 'usp-ifsc-en';
    return [`PÁGINAS PRÉ-TEXTUAIS
Capa, folha de rosto, ficha catalográfica, errata, folha de aprovação,
dedicatória, agradecimentos, epígrafe, resumo, abstract, listas e sumário moram
no bloco pretextuais-usp-ifsc (linha com "T":"pretextuais-usp-ifsc"). Ele já
existe: edite os campos dele, nunca crie outro.
A natureza do trabalho e o preâmbulo da folha de rosto saem dos campos
preambulo, area, opcao, tipoTrabalho e tituloObtido do bloco — não escreva essa
composição à mão em outro lugar.
${ingles
      ? 'Neste template (inglês) o ABSTRACT vem ANTES do resumo, e os rótulos da folha de rosto são "Advisor:" e "Concentration area:".'
      : 'Neste template (português) o resumo vem antes do abstract.'}
A ficha catalográfica é MONTADA com os campos autorFicha, cutter, fichaPaginas e
fichaAssuntos do bloco: a Biblioteca da USPSC fornece a ficha definitiva em PDF, e
o editor reproduz os mesmos dados.`, `ORIENTAÇÃO
No bloco pretextuais-usp-ifsc a orientação é por campos simples: orientador e
coorientador levam o nome COMO DEVE SAIR IMPRESSO, com o título (ex.: "Profa.
Dra. Elisa Gonçalves Rodrigues" — o modelo da USP imprime o nome inteiro, ao
contrário do ITA). orientadorGenero e coorientadorGenero decidem o rótulo
("Orientador:"/"Orientadora:"; "Advisor:" no inglês) e temCoorientador liga a
linha da coorientação.
Para a ficha catalográfica preencha também orientadorCorpoFicha ("orientadora
Elisa Gonçalves Rodrigues") e orientadorFicha ("Rodrigues, Elisa Gonçalves,
orient"), que é o formato que a Biblioteca usa.`, tabelas, figuraComposta, regrasDeApendiceLetrado('usp-ifsc', 'A USP IFSC identifica o apêndice e o anexo por LETRA — "APÊNDICE A – Título" —, como a ABNT e o modelo do USPSC.'), `CITAÇÕES
A USP IFSC usa o sistema NUMÉRICO (a classe carrega "abntex2-num-USPSC"): a
chamada no texto sai como número e a lista de Referências é numerada na ordem de
citação, com a entrada no formato ABNT — não é Vancouver. Continue citando com
\\cite{chave} e \\citeonline{chave}: o editor troca pela chamada numérica e
numera a lista.`].join('\n\n');
  }

  if (perfil === 'rose-editorial-a4' || perfil === 'rose-editorial-14x21') {
    return [tabelas, `LIVRO EDITORIAL
Livro ilustrado em ${perfil === 'rose-editorial-a4' ? 'A4 com duas colunas em sequência' : '14 × 21 cm com uma coluna'}.
Use capa, capítulos e figuras com largura relativa à coluna. Preserve os destinos do sumário e os IDs dos capítulos.
Não insira pré-textuais acadêmicos.
Composição (opcional, no próprio bloco): d.posicaoEditorial "faixa" (quadro ao pé) ou "lateral" e d.quadro
(blocos vizinhos com o mesmo valor formam um quadro), só no A4; d.figuraPosicao "esquerda", "direita" ou
"larga"; d.galeria (figuras vizinhas em fileira); d.focoFoto ("50% 20%": parte visível quando a foto é cortada); no capítulo, d.larguraLateral (mm), d.colunas "1", d.retratoAbertura "grande",
d.tituloCorrente, d.semCabecalho e d.semFolio.`].join('\n\n');
  }

  // Folhas de composição livre: nada é obrigatório e não há pré-textuais.
  if (perfil === 'pagina-limpa' || perfil === 'pagina-duas-colunas') {
    const duas = perfil === 'pagina-duas-colunas';
    return [tabelas, `PÁGINA LIMPA${duas ? ' · DUAS COLUNAS' : ' · UMA COLUNA'}
Este template é uma folha A4 em branco: não tem capa, folha de rosto, sumário nem
referências obrigatórias. Nada precisa existir — escreva só o que o usuário pediu,
em blocos comuns (parágrafo, lista, tabela, figura, código, citação).
Não crie bloco "pretextuais-*": nenhum pertence a este template.
${duas
      ? 'A folha tem DUAS colunas IGUAIS (83,5 mm cada): o campo "coluna" do bloco decide onde ele cai — "texto" é a coluna da ESQUERDA e "nota" a da DIREITA. Sem o campo, o bloco vai para a esquerda. O conteúdo de uma coluna não continua na outra.'
      : 'A folha tem UMA coluna de 175 mm: não use o campo "coluna" (ele é ignorado aqui).'}
A numeração de figuras, tabelas, equações e programas é automática; legenda,
crédito e etiqueta ficam no próprio bloco.`, REGRAS_FOLHA_E_LACUNAS, REGRA_CITACAO_AUTORAL].join('\n\n');
  }

  if (perfil === 'nuwell-report') {
    return [tabelas, figuraComposta, `NUWELL-REPORT
Este template autoral é um relatório técnico / white paper ilustrado em folha A4
(uma coluna de 162 mm, margens 24/25 mm, paleta mar #006C65, tinta #163447 e
fundo #ECF5F3). Não crie bloco "pretextuais-*": nenhum pertence a este template.
Organize o texto em capítulos, seções, parágrafos, figuras (simples ou compostas
com subfiguras no fluxo do texto), tabelas, equações, blocos de código e citações.
A numeração de figuras, tabelas, equações e programas é automática.`, REGRAS_FOLHA_E_LACUNAS, REGRA_CITACAO_AUTORAL].join('\n\n');
  }

  // Perfil acadêmico ainda sem gerador de pré-textuais.
  if (!['tg-ita', 'tcc-unip', 'artbook'].includes(perfil)) {
    return [tabelas, figuraComposta, `TEMPLATE ${perfil}
Este template ainda não tem bloco de páginas pré-textuais no projeto.ndjson:
capa, folha de rosto e resumo não são gerados pelo editor. Não crie um bloco
"pretextuais-ita", "pretextuais-unip", "pretextuais-unifesp" nem
"pretextuais-usp-ifsc" — eles pertencem a outro template e seriam ignorados.
Escreva só o corpo do trabalho.`].join('\n\n');
  }

  return [orientacao, tabelas, figuraComposta,
    `Template ${perfil}: use só os campos listados e não invente suporte a apêndices.`].join('\n\n');
}
