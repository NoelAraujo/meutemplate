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

/** Instruções-base versionadas para orientar a edição de um trecho com IA. */
export const VERSAO_INSTRUCOES = 'instrucoes v3';
/** A sintaxe dos campos de texto: vale para a resposta colada e para o arquivo. */
export const SINTAXE_INLINE = `SINTAXE INLINE
Nos campos de texto, preserve a sintaxe inline do editor: **negrito**,
*itálico*, \`código\`, ==termo-chave==, __sublinhado__, ~~riscado~~ e ~nota~.
Equações no texto usam $x=3$; equações em linha própria usam $$x=3$$.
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
Não invente tipos, campos, ids nem imagens. Preserve a estrutura dos dados e
não altere informações fora do pedido. Para citar uma obra, use somente uma
chave de referência fornecida, com a sintaxe \\cite{chave}; se a obra ainda não
estiver na lista, acrescente um bloco de referência ao trecho.
No perfil TCC UNIP e no perfil Tese UNIFESP, use dados._posTextual somente para
posicionar blocos em apêndices ou anexos, seguindo as regras específicas do
template; nos demais perfis não invente _posTextual.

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
 * As regras de apêndice/anexo do template da USP, montadas a partir da FONTE
 * ÚNICA do esquema (`perfis/pos-textuais.mts`): o grupo que a skill manda gravar
 * no `_posTextual` é o MESMO que o `artbook.py` da pasta confere e o MESMO que o
 * paginador lê. Antes desta função o texto era fixo aqui e a validação era fixa
 * lá — e as duas divergiram (a skill da UNIFESP ensinava um grupo que o script
 * recusava).
 */
function regrasDeApendiceUsp(): string {
  const esquema = esquemaPosTextual('usp-ifsc');
  const bloco = 'pretextuais-usp-ifsc';
  if (!esquema) {
    return `APÊNDICES E ANEXOS
Este template não gera apêndice nem anexo com blocos dentro. Não invente
_posTextual: escreva o conteúdo no corpo do trabalho e avise a pessoa.`;
  }
  return `APÊNDICES E ANEXOS
A USP IFSC identifica o apêndice e o anexo por ${esquema.identificacao.toUpperCase()} — "APÊNDICE A – Título" —, como a ABNT e o modelo do USPSC. Qualquer bloco (tabela, parágrafo, figura…) pode ir para dentro de um apêndice ou anexo: é um bloco comum com d._posTextual dizendo onde ele aparece. A posição da linha no arquivo não muda o apêndice em que ele aparece; ela só define a ordem dentro dele. Siga estes passos, em ordem, e pare no primeiro que servir:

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
um apêndice extra.`;
}

export function montarRegrasDoTemplate(perfil: string): string {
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
"Profa. Dra. Helena Duarte"): o template monta "Orientadora", "Co-orientador" e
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

  if (perfil === 'tg-ita') return [preTextuais, orientacao, tabelas, `APÊNDICES
No TG ITA o apêndice não aceita blocos: ele é o texto corrido do campo
apendices do bloco pretextuais-ita (ligado por temApendices, com título em
tituloApendices). Não coloque tabela nem _posTextual ali. Se pedirem uma tabela
no apêndice, não edite: explique essa limitação e pergunte se a pessoa prefere
a tabela no corpo do trabalho ou o conteúdo em texto no apêndice.`].join('\n\n');

  if (perfil === 'tcc-unip') return [preTextuais, orientacao, tabelas, `APÊNDICES E ANEXOS
No TCC UNIP qualquer bloco (tabela, parágrafo, figura…) pode ir para um
apêndice ou anexo: é um bloco comum com d._posTextual dizendo onde ele aparece.
A posição da linha no arquivo não muda o apêndice em que ele aparece; ela só
define a ordem dentro dele. Siga estes passos, em ordem, e pare no primeiro que
servir:

1. Já há blocos naquele apêndice (linhas com d._posTextual.tipoElemento
   "apendice", sem marcador)? Copie o d._posTextual de um deles, igual, e
   insira a linha nova logo depois do último bloco desse apêndice.
2. Senão, use o Apêndice A do bloco pretextuais-unip, SEM perguntar nada:
   - no bloco pretextuais-unip, deixe "temApendice":true (e preencha
     "tituloApendice" se estiver vazio e o pedido sugerir um título — só o
     título, sem "Apêndice A": o template já escreve "APÊNDICE A –");
   - no bloco novo, use
     "_posTextual":{"id":"<i do bloco pretextuais-unip>","campo":"conteudoApendice","grupo":"__apendice-unip","letra":"A","tipoElemento":"apendice"}
   - acrescente a linha nova no fim do arquivo.
3. Só pergunte se existirem dois ou mais apêndices e o pedido não disser em
   qual deles.

Para ANEXO é igual, trocando: temAnexo, tituloAnexo, "campo":"conteudoAnexo",
"grupo":"__anexo-unip" e "tipoElemento":"anexo".
Ao ligar um apêndice ou anexo, preencha também o título dele (tituloApendice ou
tituloAnexo): vazio, a página mostra o texto provisório "Título do anexo".
Nunca copie "marcador":true para um bloco novo: ele só existe no bloco que abre
um apêndice extra.

Exemplo completo (tabela no Apêndice A; o bloco pretextuais-unip tem "i":"bnjxa2kd4"):
{"i":"bt4bela01","T":"t","d":{"legenda":"Composição de frutos por 100 g","credito":"Autoria Própria","etiqueta":"","listrada":false,"tabela":{"linhas":[["Fruto","Energia (kcal)"],["Coco","354"]]},"_posTextual":{"id":"bnjxa2kd4","campo":"conteudoApendice","grupo":"__apendice-unip","letra":"A","tipoElemento":"apendice"}}}`].join('\n\n');

  if (perfil === 'artbook') return [tabelas, `APÊNDICES
O template Artbook não tem apêndice. Não invente um nem use _posTextual; se
pedirem um apêndice, pergunte em qual seção existente o conteúdo deve entrar.`].join('\n\n');

  // `tese-ita` compartilha o bloco `pretextuais-ita` com o TG, mas as folhas são
  // outras (a pós não tem capa; tem verso com a ficha catalográfica).
  if (perfil === 'tese-ita') {
    return [`PÁGINAS PRÉ-TEXTUAIS
A folha de rosto, o verso com a ficha catalográfica, o resumo, o abstract, as
listas e o sumário moram no bloco pretextuais-ita (linha com "T":"I"). Ele já
existe quando o autor o inseriu: edite os campos dele, nunca crie outro. Na pós
NÃO existe capa — a primeira folha é a de rosto, com a natureza do trabalho e a
banca na mesma página.`, orientacao, tabelas].join('\n\n');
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
houve uso, fica a declaração negativa.`, orientacaoUnifesp, tabelas, `APÊNDICES E ANEXOS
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
orient"), que é o formato que a Biblioteca usa.`, tabelas, regrasDeApendiceUsp(), `CITAÇÕES
A USP IFSC usa o sistema NUMÉRICO (a classe carrega "abntex2-num-USPSC"): a
chamada no texto sai como número e a lista de Referências é numerada na ordem de
citação, com a entrada no formato ABNT — não é Vancouver. Continue citando com
\\cite{chave} e \\citeonline{chave}: o editor troca pela chamada numérica e
numera a lista.`].join('\n\n');
  }

  // Perfil acadêmico ainda sem gerador de pré-textuais.
  if (!['tg-ita', 'tcc-unip', 'artbook'].includes(perfil)) {
    return [tabelas, `TEMPLATE ${perfil}
Este template ainda não tem bloco de páginas pré-textuais no projeto.ndjson:
capa, folha de rosto e resumo não são gerados pelo editor. Não crie um bloco
"pretextuais-ita", "pretextuais-unip", "pretextuais-unifesp" nem
"pretextuais-usp-ifsc" — eles pertencem a outro template e seriam ignorados.
Escreva só o corpo do trabalho.`].join('\n\n');
  }

  return [orientacao, tabelas,
    `Template ${perfil}: use só os campos listados e não invente suporte a apêndices.`].join('\n\n');
}
