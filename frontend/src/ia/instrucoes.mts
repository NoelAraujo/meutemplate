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
No perfil TCC UNIP, use dados._posTextual somente para posicionar blocos em
apêndices ou anexos, seguindo as regras específicas do template.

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
export function montarRegrasDoTemplate(perfil: string): string {
  const pretextual = perfil === 'tcc-unip' ? 'pretextuais-unip' : 'pretextuais-ita';
  const chavePretextual = perfil === 'tcc-unip' ? '"T":"pretextuais-unip"' : '"T":"I"';

  const preTextuais = `PÁGINAS PRÉ-TEXTUAIS
Capa, folha de rosto, orientação, resumo e apêndices/anexos ligados ou
desligados moram num único bloco ${pretextual} (linha com ${chavePretextual}). Ele
já existe: edite os campos dele, nunca crie outro. Se o arquivo tiver também um
bloco de pré-textuais de OUTRO template (sobra de uma troca de modelo), ignore-o
e não o use como referência.`;

  const orientacao = `COORIENTAÇÃO
Para adicionar uma coorientadora ou coorientador, edite o bloco ${pretextual}.
Defina temCoorientador como true, coorientador com o nome completo,
coorientadorGenero como "feminino" ou "masculino" e coorientadorTitulacao com a
titulação, se fornecida. O orientador usa os campos orientador,
orientadorGenero e orientadorTitulacao, do mesmo jeito.
Nos campos de nome vai só o nome, sem título nem papel ("Helena Duarte", não
"Profa. Dra. Helena Duarte"): o template monta "Orientadora", "Co-orientador" e
o título a partir do gênero e da titulação. A titulação aceita SOMENTE estes
valores: "doutor" (Dr., Dra., PhD), "mestre" (Me., Ma., MSc), "especialista"
(Esp.), "professor" (só Prof./Profa.) ou "" (não informada).`;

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

  return [orientacao, tabelas,
    `Template ${perfil}: use só os campos listados e não invente suporte a apêndices.`].join('\n\n');
}
