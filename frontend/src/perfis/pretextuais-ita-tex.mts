// ============================================================================
// PRÉ-TEXTUAIS DO ITA EM LaTeX — quem imprime as folhas é a `ita.cls`.
//
// DECISÃO DE DESENHO: onde a classe oferece a folha, quem a imprime é ELA.
// `\maketitle` monta a capa do TG, a folha de rosto da tese e o VERSO com o CIP
// a partir dos metadados (`\author`, `\advisor`, `\course`, `\area`, `\cdu`,
// `\date`, `\examiner`, `\kwcip`…) — é o que o modelo oficial faz
// (`testes/mockup-tcc/Tese_ITA_Pos/tese.tex`, l.60-152). Reescrever essas folhas
// em TeX nosso seria repetir pior o que a classe já mediu.
//
// Então este módulo emite: (1) os METADADOS e (2) as folhas que dependem do
// texto do autor, nas macros da própria classe:
//
//   \maketitle                                        capa/rosto + CIP
//   \begin{itadedication}…\end{itadedication}         dedicatória
//   \begin{itathanks}…\end{itathanks}                 agradecimentos
//   epígrafe (a classe não tem ambiente: o modelo escreve a página na mão)
//   \begin{abstract}…  + \keywords{}                  resumo
//   \begin{englishabstract}… + \englishkeywords{}     abstract
//   \listoffigures \listoftables \listofabbreviations \listofsymbols
//   \tableofcontents
//
// O `\frontmatter`/`\mainmatter` fica com o bloco: os pré-textuais abrem o
// frontmatter e fecham com `\mainmatter`, senão o primeiro capítulo continuaria
// com fólio romano.
//
// A folha de REGISTRO (`\itaFRD`) sai no fim do documento, por `texDaFolhaDeRegistro`.
// A ERRATA não existe no modelo do ITA e não é emitida.
// ============================================================================

import { listaDeSiglasViva, listaDeSimbolosViva } from '../analise/siglas-revisao.mts';
import type { BlocoAnalise } from '../analise/comum.mts';
import { paraLaTeX } from '../inline.ts';
import { folhaRegistroAtiva, normalizarAutores, temCoorientadorAtivo } from './pretextuais-ita.mts';
import { apresentacaoOrientador } from './orientacao-ita.mts';
import { linhas, texto } from './pretextuais-tex-comum.mts';

/** Os dados do bloco de pré-textuais, como o editor os guarda. */
export interface DadosPretextuaisIta {
  [campo: string]: unknown;
}

/**
 * Nome completo → (nome, sobrenome), como a `ita.cls` pede em `\author`.
 * O modelo oficial passa `\author{Maria das Graças}{Silva}`: o sobrenome é a
 * última palavra, o resto é o nome.
 */
export function nomeESobrenome(nome: unknown): [string, string] {
  const partes = texto(nome).split(/\s+/u).filter(Boolean);
  if (!partes.length) return ['', ''];
  if (partes.length === 1) return [partes[0], ''];
  return [partes.slice(0, -1).join(' '), partes[partes.length - 1]];
}

/**
 * `\author{nome}{sobrenome}` do PRIMEIRO autor (é o que a classe guarda) e,
 * com mais de um, `\mtoautores` — o adaptador troca por todos as formas em que
 * a classe imprime o autor (capa, CIP, referência, cessão, aprovação), como a
 * folha mostra. Vazio não vira comando (a classe imprimiria nada).
 */
function linhaAuthor(dados: DadosPretextuaisIta, tg: boolean): string {
  const todos = normalizarAutores(dados.autores ?? dados).map(texto);
  const autores = todos.filter(Boolean);
  let [nome, sobrenome] = nomeESobrenome(autores[0]);
  // O sobrenome composto que o autor escreveu na importação (`{Felipe}{Marques Sampaio}`).
  const composto = texto(dados.autorSobrenome).trim();
  if (composto && autores[0].endsWith(` ${composto}`)) [nome, sobrenome] = [autores[0].slice(0, -composto.length).trim(), composto];
  if (!nome) return '';
  const linha = `\\author{${paraLaTeX(nome)}}{${paraLaTeX(sobrenome)}}\n`;
  if (autores.length < 2) return linha;
  const tex = autores.map((autor) => paraLaTeX(autor));
  const referencia = autores.map((autor) => {
    const [n, s] = nomeESobrenome(autor);
    return s ? `\\MakeUppercase{${paraLaTeX(s)}}, ${paraLaTeX(n)}` : paraLaTeX(n);
  }).join('; ');
  const assinaturas = tex.map((autor) => `${autor}\\par Autor(a)`)
    .join('\\vspace*{\\stretch{1}}\\par\\hspace{3cm}\\hrulefill\\hspace{3cm}\\par ');
  // Cada autor do TG tem o próprio endereço, sob a própria assinatura.
  const enderecos = todos.flatMap((autor, i) => {
    if (!autor) return [];
    const [rua, cep, cidade] = enderecoDoAutor(dados, tg, i + 1);
    return [tg && (rua || cep) ? `\\mtoenderecoautor{${paraLaTeX(rua)}}{${paraLaTeX(cep)}}{${paraLaTeX(cidade)}}` : ''];
  });
  const cessao = tex.map((autor, i) => `\\rule{75mm}{0.2mm}\\\\{\\normalsize ${autor}${enderecos[i]}}\\par\\vspace{2\\baselineskip}`).join('');
  return linha + `\\mtoautores{${tex.join('; ')}}{${tex.join(' \\\\ ')}}{${referencia}}{${assinaturas}}{${cessao}}\n`;
}

/** "15 de dezembro de 2026" → ['15', 'dezembro', '2026']; o resto, só o ano. */
function partesDaData(data: string, ano: string): [string, string, string] {
  const m = /^\s*(\d{1,2})\s+de\s+([\p{L}]+)(?:\s+de\s+(\d{4}))?\s*$/u.exec(data);
  return m ? [m[1], m[2], m[3] || ano] : ['', '', ano];
}

/**
 * Endereço do autor → (rua, CEP, cidade), os três argumentos de `\itaauthoraddress`. A folha do TG
 * o guarda em dois campos e a da tese num só; sem CEP no texto, a cidade é o local do trabalho.
 */
function enderecoDoAutor(dados: DadosPretextuaisIta, tg: boolean, autor = 1): [string, string, string] {
  const doTg = tg ? [dados[`enderecoAutor${autor}`], dados[`localAutor${autor}`]].map(texto).filter(Boolean) : [];
  const completo = (doTg.length || autor > 1 ? doTg : linhas(dados.enderecoAutor)).join(', ');
  const local = texto(dados.local) || 'São José dos Campos';
  const partes = /^(.*?)[\s,]*(\d{2}\.?\d{3}-\d{3})[\s,–-]*(.*)$/u.exec(completo);
  return partes ? [partes[1], partes[2], partes[3] || local] : [completo, '', local];
}

/** Bloco de metadados que a `\maketitle` consome. */
function metadados(dados: DadosPretextuaisIta, perfil: string): string {
  // A classe já escreve "Curso de" antes do nome (`\courseof\ \itaworkcourse`
  // e as frases da ficha): o valor "Curso de Engenharia…" saía "Curso de Curso de".
  const curso = texto(dados.curso).replace(/^curso\s+de\s+/iu, '');
  const area = texto(dados.area);
  const titulo = texto(dados.titulo);
  const orientador = texto(dados.orientador);
  const coorientador = texto(dados.coorientador);
  // No TG a folha escreve "Orientadora / Profa. Dra. Marina Costa": papel com
  // gênero e titulação (`apresentacaoOrientador`). A tese mostra só o vínculo
  // e o nome. O vínculo escrito pelo autor, quando há, sempre vence.
  const tg = perfil === 'tg-ita';
  const apOrientador = apresentacaoOrientador({ ...dados, orientacaoPessoa: 'orientador' } as never);
  const apCoorientador = apresentacaoOrientador({ ...dados, orientacaoPessoa: 'coorientador' } as never);
  const orientadorVinculo = texto(dados.orientadorVinculo) || (tg ? apOrientador.papel : 'Orientador');
  const coorientadorVinculo = texto(dados.coorientadorVinculo) || (tg ? apCoorientador.papel : 'Coorientador');
  const orientadorTitulo = tg ? apOrientador.titulo : '';
  const coorientadorTitulo = tg ? apCoorientador.titulo : '';
  const [dia, mes, anoData] = partesDaData(texto(dados.dataAprovacao), texto(dados.ano));
  const reitor = texto(dados.reitor);
  const reitorVinculo = texto(dados.reitorVinculo);
  const ano = texto(dados.ano);
  const [rua, cep, local] = enderecoDoAutor(dados, tg);

  // Gênero: a classe flexiona "Orientador(a)"/"Coorientador(a)" e o nome do
  // autor na cessão pelo `\*gender`; sem ele saía tudo no feminino. O editor
  // guarda o do orientador e do coorientador; o do autor não é coletado, e a
  // folha usa a forma genérica — no masculino, como "NOME DO AUTOR" da tese.
  const genero = (valor: unknown) => (valor === 'feminino' ? 'fem' : 'masc');
  const variosAutores = normalizarAutores(dados.autores ?? dados).map(texto).filter(Boolean).length > 1;
  const generos = `\\authorgender{masc}\n\\advisorgender{${genero(dados.orientadorGenero)}}\n`
    + `\\coadvisorgender{${genero(dados.coorientadorGenero)}}\n`
    // Com mais de um autor, os textos da cessão no plural neutro da folha.
    + (variosAutores
      ? '\\gdef\\itacipauthorname{NOME DO(S) AUTOR(ES):}\n'
        + '\\gdef\\itacesdirtgtextbabel{É concedida ao Instituto Tecnológico de Aeronáutica permissão para reproduzir cópias deste trabalho de graduação e para emprestar ou vender cópias somente para propósitos acadêmicos e científicos. O(s) autor(es) reserva(m) outros direitos de publicação e nenhuma parte deste trabalho de graduação pode ser reproduzida sem a autorização do(s) autor(es).}\n'
      : '');

  return '% --- metadados: quem monta a capa/rosto/ficha é a ita.cls ---\n'
    + generos
    + (curso ? `\\course{${paraLaTeX(curso)}}\n` : '')
    + (area ? `\\area{${paraLaTeX(area)}}\n` : '')
    + linhaAuthor(dados, tg)
    + `\\itaauthoraddress{${paraLaTeX(rua)}}{${paraLaTeX(cep)}}{${paraLaTeX(local)}}\n`
    + (titulo ? `\\title{${paraLaTeX(titulo)}}\n` : '')
    // A PALAVRA vem do editor (o campo de vínculo): `\advisor[palavra]{}{nome}{}`
    // imprime a palavra do autor no lugar do default da classe, que é flexionado
    // por gênero e sai "Orientadora" para um orientador homem — o editor não
    // coleta gênero, e adivinhar seria pior que respeitar o que a pessoa escreveu.
    + (orientador ? `\\advisor[${paraLaTeX(orientadorVinculo)}]{${paraLaTeX(orientadorTitulo)}}{${paraLaTeX(orientador)}}{${paraLaTeX(texto(dados.orientadorInstituicao))}}\n` : '')
    + (temCoorientadorAtivo(dados as never) && coorientador
      ? `\\coadvisor[${paraLaTeX(coorientadorVinculo)}]{${paraLaTeX(coorientadorTitulo)}}{${paraLaTeX(coorientador)}}{${paraLaTeX(texto(dados.coorientadorInstituicao))}}\n` : '')
    // A `\thethesistitlepage` imprime `\@boss` SEMPRE (l.502) e ele só existe
    // depois de `\boss` chamado — sem esta linha o `\maketitle` morre em
    // "Undefined control sequence". Quem assina a aprovação na folha de rosto do
    // ITA é o Pró-Reitor, que é o campo `reitor` do editor; por isso ele NÃO
    // entra também como `\examiner` (apareceria duas vezes na mesma folha).
    // Sem o campo, a linha sai vazia — o editor não coleta esse dado ainda.
    + `\\boss[${paraLaTeX(reitorVinculo)}]{}{${paraLaTeX(reitor)}}\n`
    // A folha de rosto do TG imprime TAMBÉM `\@bosscourse` (o coordenador do
    // curso) e quebra se `\bosscourse` nunca foi chamado. O editor não coleta
    // esse nome: a linha sai vazia em vez de receber um nome errado (buraco
    // declarado — inventar aqui seria pior que a linha em branco).
    + (() => {
      // "Prof. Dr. Nome" → tratamento e nome, como o `\bosscourse{Prof.~Dr.}{Nome}` do modelo.
      const completo = texto(dados.coordenador);
      const partes = /^((?:Prof[a.]*\.?|Dra?\.|M[ea]\.|Esp\.)(?:\s+(?:Dra?\.|M[ea]\.|Esp\.))*)\s+(.+)$/u.exec(completo);
      return `\\bosscourse{${partes ? partes[1].split(/\s+/u).map((t) => paraLaTeX(t)).join('~') : ''}}{${paraLaTeX(partes ? partes[2] : completo)}}\n`;
    })()
    + (texto(dados.cdu) ? `\\cdu{${paraLaTeX(texto(dados.cdu))}}\n` : '')
    + linhas(dados.fichaAssuntos).map((assunto) => `\\kwcip{${paraLaTeX(assunto)}}\n`).join('')
    // A folha de rosto da TESE imprime só o ano; a do TG imprime mês e dia —
    // que o editor ainda não coleta (buraco declarado no cabeçalho).
    + (anoData || ano ? `\\date{${paraLaTeX(dia)}}{${paraLaTeX(mes)}}{${paraLaTeX(anoData || ano)}}\n` : '')
    + '\\frontmatter\n';
}

/** A epígrafe: a classe não tem ambiente, então sai como no modelo oficial. */
function epigrafe(dados: DadosPretextuaisIta): string {
  const citacao = texto(dados.epigrafe);
  const autor = texto(dados.autorEpigrafe);
  if (!citacao) return '';
  return '\\thispagestyle{empty}\n'
    + '\\begin{flushright}\n\\begin{spacing}{1}\n\\mbox{}\\vfill\n'
    // A quebra de linha da folha é do autor (verso, por exemplo) e vale também no PDF.
    + `{\\sffamily\\itshape\n${linhas(citacao).map((linha) => paraLaTeX(linha)).join('\\\\\n')}\\par}\n`
    + (autor ? `\\par\\textsc{${paraLaTeX(autor)}}\n` : '')
    + '\\end{spacing}\n\\end{flushright}\n\n';
}

/** Uma folha de resumo/abstract com as palavras-chave da classe. */
function resumo(dados: DadosPretextuaisIta): string {
  const partes: string[] = [];
  const resumoPt = texto(dados.resumo);
  if (resumoPt) {
    partes.push(`\\begin{abstract}\n\\noindent\n${paraLaTeX(resumoPt)}\n\\end{abstract}\n`);
    const chaves = linhas(dados.palavrasChave).join('; ');
    if (chaves) partes.push(`\\keywords{${paraLaTeX(chaves)}}\n`);
    partes.push('\n');
  }
  const resumoEn = texto(dados.abstract);
  if (resumoEn) {
    partes.push(`\\begin{englishabstract}\n\\noindent\n${paraLaTeX(resumoEn)}\n\\end{englishabstract}\n`);
    const chaves = linhas(dados.keywords).join('; ');
    if (chaves) partes.push(`\\englishkeywords{${paraLaTeX(chaves)}}\n`);
    partes.push('\n');
  }
  return partes.join('');
}

/** Listas de abreviaturas e símbolos — as macros da classe imprimem o título. */
function listas(dados: DadosPretextuaisIta, blocos: readonly BlocoAnalise[]): string {
  // Vivas: calculadas do texto + significados do inspetor (o texto legado `siglas`/`simbolos` é migrado).
  const siglas = listaDeSiglasViva(blocos, dados as never).map((s) => `${s.sigla} — ${s.significado}`);
  const simbolos = listaDeSimbolosViva(blocos, dados as never).map((s) => `$${s.simbolo}$ — ${s.descricao}`);
  const partes: string[] = [];
  if (siglas.length) {
    partes.push('\\listofabbreviations\n',
      ...siglas.map((linha) => `${paraLaTeX(linha)}\\par\n`), '\n');
  }
  if (simbolos.length) {
    partes.push('\\listofsymbols\n',
      ...simbolos.map((linha) => `${paraLaTeX(linha)}\\par\n`), '\n');
  }
  return partes.join('');
}

/**
 * Os pré-textuais do ITA em TeX, prontos para entrar no corpo do documento.
 *
 * `perfil` é `tg-ita` ou `tese-ita`: muda só o que a classe decide sozinha
 * (`\maketitle` escolhe a capa do TG ou a folha de rosto da tese pela opção da
 * classe) e as folhas opcionais que o editor liga por perfil.
 */
export function texDosPretextuaisIta(dados: DadosPretextuaisIta = {}, perfil = 'tese-ita', blocos: readonly BlocoAnalise[] = []): string {
  const temDedicatoria = texto(dados.dedicatoria) && dados.temDedicatoria !== false;
  const temAgradecimentos = texto(dados.agradecimentos) && dados.temAgradecimentos !== false;
  const temEpigrafe = texto(dados.epigrafe) && dados.temEpigrafe !== false;
  const temResumo = !!texto(dados.resumo) || !!texto(dados.abstract);

  return '% ===== pré-textuais (a ita.cls imprime as folhas) =====\n'
    + metadados(dados, perfil)
    + '\\maketitle\n\n'
    + (temDedicatoria ? `\\begin{itadedication}\n${paraLaTeX(texto(dados.dedicatoria))}\n\\end{itadedication}\n\n` : '')
    + (temAgradecimentos ? `\\begin{itathanks}\n${paraLaTeX(texto(dados.agradecimentos))}\n\\end{itathanks}\n\n` : '')
    + (temEpigrafe ? epigrafe(dados) : '')
    + (temResumo ? resumo(dados) : '')
    // Lista que o autor desligou na folha não sai no PDF; sem a escolha, a classe decide.
    + (dados.temListaFiguras === false ? '' : '\\listoffigures\n')
    + (dados.temListaTabelas === false ? '' : '\\listoftables\n') + '\n'
    + listas(dados, blocos)
    + '\\tableofcontents\n\n'
    // Fecha os pré-textuais: sem isto o primeiro capítulo seguiria com fólio
    // romano (o `\frontmatter` foi emitido antes do `\maketitle`).
    + '\\mainmatter\n';
}

/** A letra da opção marcada com `( X )` num campo como `( X ) OSTENSIVO  ( ) RESERVADO`. */
function opcaoMarcada(valor: unknown, opcoes: ReadonlyArray<[nome: RegExp, letra: string]>): string {
  const marcada = /\(\s*x\s*\)\s*(\p{L}+)/iu.exec(texto(valor))?.[1] ?? '';
  return (opcoes.find(([nome]) => nome.test(marcada)) ?? opcoes[0])[1];
}

/**
 * A Folha de Registro do Documento: os campos do formulário da `ita.cls` (`\itaFRD`), com os mesmos
 * textos que a folha do editor mostra. Data e número ficam para a Biblioteca.
 */
export function texDaFolhaDeRegistro(dados: DadosPretextuaisIta = {}, perfil = 'tese-ita'): string {
  if (!folhaRegistroAtiva(dados)) return '';
  const tg = perfil === 'tg-ita';
  const emBranco = '\\textit{deixe em branco}';
  const pessoa = (papel: 'orientador' | 'coorientador'): string =>
    [apresentacaoOrientador({ ...dados, orientacaoPessoa: papel } as never).titulo, texto(dados[papel])].filter(Boolean).join(' ');
  const coorientacao = temCoorientadorAtivo(dados as never) && texto(dados.coorientador)
    ? `; ${apresentacaoOrientador({ ...dados, orientacaoPessoa: 'coorientador' } as never).papel.toLocaleLowerCase('pt-BR')}: ${pessoa('coorientador')}` : '';
  const apresentacaoTg = `ITA, São José dos Campos. Curso de Graduação em ${texto(dados.curso).replace(/^curso\s+de\s+/iu, '')}. `
    + `${apresentacaoOrientador({ ...dados, orientacaoPessoa: 'orientador' } as never).papel}: ${pessoa('orientador')}${coorientacao}. Publicado em ${texto(dados.ano)}.`;
  const campo = (macro: string, valor: string): string => `\\${macro}{${valor}}\n`;
  return '\n% ===== folha de registro do documento =====\n'
    + campo('FRDitadata', emBranco)
    + campo('FRDitadocnro', emBranco)
    + campo('FRDitaorgaointerno', paraLaTeX(texto(dados.registroOrgaoInterno) || 'Instituto Tecnológico de Aeronáutica – ITA'))
    + campo('FRDitapalavrasautor', paraLaTeX(linhas(dados.palavrasChave).join('; ')))
    + campo('FRDitapalavrasresult', paraLaTeX(texto(dados.registroPalavrasResult)))
    + campo('FRDitapalavraapresentacao', paraLaTeX(texto(dados.registroApresentacao) || (tg ? apresentacaoTg : '')))
    + campo('FRDitaresumo', `\\mtoResumoFRD{${paraLaTeX(texto(dados.resumo))}}`)
    + `\\FRDitaOpcoes{${opcaoMarcada(dados.registroNacional, [[/^nac/iu, 'N'], [/^int/iu, 'I']])}}`
    + `{${opcaoMarcada(dados.registroSigilo, [[/^ost/iu, 'O'], [/^res/iu, 'R'], [/^sec/iu, 'S']])}}\n`
    + '\\itaFRD\n';
}
