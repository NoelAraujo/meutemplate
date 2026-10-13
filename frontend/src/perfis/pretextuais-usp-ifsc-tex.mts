// ============================================================================
// PRÉ-TEXTUAIS DA USP (IFSC) EM LaTeX — quem imprime as folhas é a `USPSC.cls`.
//
// Mesma decisão do ITA: onde a classe oferece a folha, quem a imprime é ELA.
// A `USPSC.cls` tem `\imprimircapa`, `\imprimirfolhaderosto*` e os ambientes
// `fichacatalografica`, `errata`, `dedicatoria`, `agradecimentos`, `epigrafe`,
// `resumo` (com título opcional), `siglas` e `simbolos`; os dados entram pelos
// metadados (`\autor`, `\titulo`, `\orientador`, `\preambulo`, `\cutter`…), como
// o pacote oficial faz (`USPSC-pre-textual-IFSC.tex` + `USPSC-TA-PreTextual/*`).
//
// Nós emitimos os metadados e as folhas que dependem do texto do autor. Duas
// coisas do modelo oficial NÃO são copiadas, de propósito:
//
//   1. a ficha catalográfica vem como PDF assinado no pacote da USP; aqui ela é
//      MONTADA com os campos do editor (a tabela é a do modelo, transcrita);
//   2. a folha de aprovação é um PDF assinado (`\includepdf`) — não há como
//      gerar assinatura, então ela fica de fora (buraco declarado).
//
// O modelo em INGLÊS inverte resumo/abstract (o próprio pacote avisa).
// ============================================================================

import { paraLaTeX } from '../inline.ts';
import { normalizarAutores } from './pretextuais-ita.mts';
import { ROTULOS, rotuloDeOrientacao, textosPadraoUsp } from './pretextuais-usp-ifsc.mts';

export interface DadosPretextuaisUsp {
  [campo: string]: unknown;
}

function texto(valor: unknown): string {
  return valor == null ? '' : String(valor).trim();
}

/** Uma entrada por linha (siglas, símbolos, assuntos da ficha). */
function linhas(valor: unknown): string[] {
  const bruto = Array.isArray(valor) ? valor.map(texto) : texto(valor).split(/\r?\n/u);
  return bruto.map((linha) => linha.trim()).filter(Boolean);
}

/** Palavras que ficam minúsculas no meio de um nome de unidade. */
const MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'para']);

/**
 * "INSTITUTO DE FÍSICA DE SÃO CARLOS" → "Instituto de Física de São Carlos".
 *
 * A classe tem DOIS campos para o nome da unidade (`\unidade`, que sai em
 * maiúsculas na capa, e `\unidademin`, que sai em caixa mista na ficha) e o
 * editor coleta UM. Derivar é melhor que pedir o mesmo nome duas vezes ao autor
 * — e a regra é a de sempre: a primeira palavra maiúscula, as preposições
 * minúsculas.
 */
export function caixaDeTitulo(nome: unknown): string {
  return texto(nome)
    .toLowerCase()
    .split(/\s+/u)
    .filter(Boolean)
    .map((palavra, indice) => (indice > 0 && MINUSCULAS.has(palavra)
      ? palavra
      : palavra.charAt(0).toUpperCase() + palavra.slice(1)))
    .join(' ');
}

const UNIVERSIDADE_PADRAO = 'UNIVERSIDADE DE SÃO PAULO';
const UNIDADE_PADRAO = 'INSTITUTO DE FÍSICA DE SÃO CARLOS';

/** Os metadados que a `USPSC.cls` consome (ver o pre-textual oficial). */
function metadados(dados: DadosPretextuaisUsp, ingles: boolean): string {
  const R = ingles ? ROTULOS.en : ROTULOS.pt;
  const universidade = texto(dados.universidade) || UNIVERSIDADE_PADRAO;
  const unidade = texto(dados.unidade) || UNIDADE_PADRAO;
  const universidademin = caixaDeTitulo(universidade);
  const unidademin = caixaDeTitulo(unidade);
  const autores = normalizarAutores(dados).map(texto).filter(Boolean);
  const autor = autores.join('; ');
  const titulo = texto(dados.titulo);
  const local = texto(dados.local) || 'São Carlos';
  const ano = texto(dados.ano);
  const orientador = texto(dados.orientador);
  const coorientador = texto(dados.coorientador);
  const temCoorientador = dados.temCoorientador !== false && !!coorientador;
  // Os campos vazios saem com o texto padrão que a FOLHA mostra.
  const padrao = textosPadraoUsp(dados, ingles);

  const linhasSaida: string[] = ['% --- metadados: quem monta capa/rosto/ficha é a USPSC.cls ---'];
  const opcional = (comando: string, valor: string): void => {
    if (valor) linhasSaida.push(`\\${comando}{${paraLaTeX(valor)}}`);
  };
  opcional('universidade', universidade);
  opcional('universidademin', universidademin);
  opcional('unidade', unidade);
  opcional('unidademin', unidademin);
  opcional('instituicao', `${unidademin}, ${universidademin}`);
  opcional('notafolharosto', padrao.notaFolhaRosto);
  opcional('titulo', titulo);
  opcional('titleabstract', texto(dados.tituloIngles));
  // O título que entra na referência do resumo é o MESMO da folha de rosto
  // (o `tituloObtido` do editor é o GRAU — "Doutor em Ciências" —, não o título).
  opcional('tituloresumo', titulo);
  opcional('autor', autor);
  opcional('autorficha', texto(dados.autorFicha));
  opcional('autorabr', texto(dados.autorAbreviado));
  opcional('cutter', texto(dados.cutter));
  opcional('local', local);
  opcional('data', ano);
  // O rótulo do trabalho na referência: a folha do resumo (português) usa
  // `\imprimirtipotrabalho` e a do abstract `\imprimirtipotrabalhoabs` — e o
  // editor coleta os dois (o `tipoTrabalhoIngles` existe por isso mesmo).
  opcional('tipotrabalho', padrao.tipoTrabalho);
  opcional('tipotrabalhoabs', padrao.tipoTrabalhoIngles);
  opcional('notaautorizacao', padrao.autorizacao);
  opcional('notabib', padrao.biblioteca);
  opcional('notaficha', texto(dados.notaFicha));
  opcional('preambulo', padrao.preambulo);
  opcional('area', padrao.area);
  opcional('opcao', texto(dados.opcao));
  if (orientador) {
    // O rótulo vem do gênero que o editor coleta — é o que evita "Orientador"
    // para uma orientadora (a classe imprime o que estiver em `\orientadorname`).
    linhasSaida.push(`\\renewcommand{\\orientadorname}{${paraLaTeX(rotuloDeOrientacao(R, dados.orientadorGenero))}:}`);
    linhasSaida.push(`\\orientador{${paraLaTeX(orientador)}}`);
    opcional('orientadorcorpoficha', texto(dados.orientadorCorpoFicha));
    opcional('orientadorficha', texto(dados.orientadorFicha));
  }
  if (temCoorientador) {
    linhasSaida.push(`\\renewcommand{\\coorientadorname}{${paraLaTeX(rotuloDeOrientacao(
      { orientador: R.coorientador, orientadora: R.coorientadora }, dados.coorientadorGenero))}:}`);
    linhasSaida.push(`\\coorientador{${paraLaTeX(coorientador)}}`);
  }
  return linhasSaida.join('\n') + '\n';
}

/** A ficha catalográfica: a tabela do modelo oficial, com os campos do editor. */
function fichaCatalografica(dados: DadosPretextuaisUsp, ingles: boolean): string {
  const local = texto(dados.local) || 'São Carlos';
  const ano = texto(dados.ano);
  // Assuntos e nota com o texto padrão que a FOLHA mostra; as páginas, se o
  // autor não as escreveu, são as do próprio PDF (`lastpage`) — antes "? p.".
  const assuntos = linhas(dados.fichaAssuntos).length ? linhas(dados.fichaAssuntos) : [textosPadraoUsp(dados, ingles).assuntos];
  const paginas = texto(dados.fichaPaginas);
  // Assuntos: um por linha, na coluna da direita, como o modelo imprime.
  const assuntosTex = assuntos.length
    ? assuntos.map((assunto) => `            & ${paraLaTeX(assunto)}${/[.!?]$/u.test(assunto) ? '' : '.'}\\\\`).join('\n')
    : '            & \\\\';
  return '\\begin{fichacatalografica}\n'
    + '  \\imprimirnotaautorizacao \\\\ \\\\\n'
    + '  \\vspace*{\\fill}\n'
    + '  \\begin{center}\n'
    + '    \\imprimirnotabib \\\\\n'
    + '    \\begin{table}[htb]\n      \\scriptsize\n      \\centering\n'
    + '      \\begin{tabular}{|p{0.9cm} p{8.7cm}|}\n        \\hline\n'
    + '             & \\\\\n'
    + `             & \\imprimirautorficha \\\\\n`
    + `        \\imprimircutter & \\hspace{0.4cm}\\imprimirtitulo~ / ~\\imprimirautor~; ~\\imprimirorientadorcorpoficha. -- ${paraLaTeX(local)}, ${paraLaTeX(ano)}. \\\\\n`
    + `             & \\hspace{0.4cm}${paginas ? paraLaTeX(paginas) : '\\pageref{LastPage}'} p. : il. (algumas color.) ; 30 cm. \\\\\n`
    + '             & \\\\\n'
    + `             & \\hspace{0.4cm}\\imprimirnotaficha ~--~ \\imprimirunidademin, \\imprimiruniversidademin, ${paraLaTeX(ano)}. \\\\\n`
    + '             & \\\\\n'
    + `${assuntosTex}\n`
    + '        \\hline\n      \\end{tabular}\n    \\end{table}\n  \\end{center}\n'
    + '\\end{fichacatalografica}\n'
    // A ficha é o VERSO da folha de rosto; a próxima folha abre em página
    // ímpar (sem isto a dedicatória caía na mesma página da ficha).
    + '\\cleardoublepage\n\n';
}

/**
 * Folha de aprovação, como a folha desenha (`usp-aprovacao`): autores, título,
 * preâmbulo, data e a banca preenchida. O ambiente é o da `USPSC.cls`.
 */
function folhaDeAprovacao(dados: DadosPretextuaisUsp, ingles: boolean): string {
  const R = ingles ? ROTULOS.en : ROTULOS.pt;
  const autores = normalizarAutores(dados).map(texto).filter(Boolean);
  const titulo = texto(ingles ? (dados.tituloIngles || dados.titulo) : (dados.titulo || dados.tituloIngles));
  const banca = [0, 1, 2, 3, 4]
    .map((i) => ({ nome: texto(dados[`banca${i}`]), casa: texto(dados[`banca${i}Instituicao`]) }))
    .filter(({ nome, casa }) => nome || casa);
  return '\\begin{folhadeaprovacao}\n\\begin{center}\n'
    + (autores.length ? `  {${autores.map((a) => paraLaTeX(a)).join('\\\\')}\\par}\n\\vspace{2em}\n` : '')
    + (titulo ? `  {\\bfseries ${paraLaTeX(titulo)}\\par}\n` : '')
    + '\\end{center}\n\\vspace{2em}\n'
    + `\\noindent\\hfill\\begin{minipage}{0.5\\linewidth}\\small ${paraLaTeX(textosPadraoUsp(dados, ingles).preambulo)}\\end{minipage}\\par\n`
    + (texto(dados.dataAprovacao) ? `\\vspace{2em}\\noindent ${paraLaTeX(texto(dados.dataAprovacao))}\\par\n` : '')
    + `\\vspace{2em}\\begin{center}{\\bfseries ${paraLaTeX(R.banca)}\\par}\\end{center}\n`
    + banca.map(({ nome, casa }) => `\\vspace{1.5em}\\noindent ${paraLaTeX(nome)}\\hfill ${paraLaTeX(casa)}\\par\n`).join('')
    + '\\end{folhadeaprovacao}\n\\cleardoublepage\n\n';
}

/** Uma folha de resumo/abstract, com o cabeçalho de referência do modelo. */
function folhaDeResumo(chave: 'resumo' | 'abstract', dados: DadosPretextuaisUsp, ingles: boolean): string {
  const R = ingles ? ROTULOS.en : ROTULOS.pt;
  const corpo = texto(dados[chave]);
  if (!corpo) return '';
  const chaves = linhas(dados[chave === 'resumo' ? 'palavrasChave' : 'keywords']);
  const autorAbr = texto(dados.autorAbreviado);
  const titulo = chave === 'resumo'
    ? texto(dados.titulo)
    : (texto(dados.tituloIngles) || texto(dados.titulo));
  // O tipo do trabalho muda por FOLHA, não só pelo idioma: o resumo usa
  // `\imprimirtipotrabalho` (português) e o abstract `\imprimirtipotrabalhoabs`
  // — é o que os dois arquivos do modelo oficial fazem.
  const tipoDoTrabalho = chave === 'resumo' ? '\\imprimirtipotrabalho' : '\\imprimirtipotrabalhoabs';
  // E o rótulo das palavras-chave é da FOLHA, não do perfil: o resumo é português
  // ("Palavras-chave") e o abstract é inglês ("Keywords") nos DOIS perfis — é o
  // que os dois arquivos do modelo oficial fazem (USPSC-Resumo.tex e
  // USPSC-Abstract.tex). O HTML do editor usa o rótulo do PERFIL nas duas folhas
  // (ver `perfis/pretextuais-usp-ifsc.mts`); aqui segue o modelo oficial.
  const rotuloChaves = chave === 'resumo' ? ROTULOS.pt.palavrasChave : ROTULOS.en.palavrasChave;
  // O abstract do modelo sai com o título "Abstract" e o corpo em inglês.
  const cabecalho = chave === 'abstract' ? '\\begin{resumo}[Abstract]\n \\begin{otherlanguage*}{english}\n' : '\\begin{resumo}\n';
  const rodape = chave === 'abstract' ? ' \\end{otherlanguage*}\n\\end{resumo}\n\n' : '\\end{resumo}\n\n';
  return cabecalho
    + ' \\begin{flushleft}\n'
    + '  \\SingleSpacing\n'
    + `  ${paraLaTeX(autorAbr)}~~\\textbf{${paraLaTeX(titulo)}}. ${paraLaTeX(texto(dados.ano))}. \\pageref{LastPage} p.\n`
    + `  ${tipoDoTrabalho}~-~\\imprimirinstituicao, \\imprimirlocal, ${paraLaTeX(texto(dados.ano))}.\n`
    + ' \\end{flushleft}\n'
    + ' \\OnehalfSpacing\n'
    + ` ${paraLaTeX(corpo)}\n`
    + (chaves.length ? ` \\textbf{${rotuloChaves}}: ${paraLaTeX(chaves.join('. '))}.\n` : '')
    + rodape;
}

/** Listas de siglas e símbolos — os ambientes da classe imprimem o título. */
function listas(dados: DadosPretextuaisUsp): string {
  // A mesma fonte da folha (`dados.abreviaturas ?? dados.siglas`): o bloco da
  // USP chama o campo de `abreviaturas`; somar os dois fazia o PDF listar
  // siglas que a folha não mostra.
  const siglas = linhas(dados.abreviaturas ?? dados.siglas);
  const simbolos = linhas(dados.simbolos);
  const item = (linha: string): string => {
    // O modelo escreve `\item[SIGLA] Descrição`; sem o `]`, a linha toda é o rótulo.
    const separador = linha.search(/[:\-–—]\s/u);
    if (separador < 0) return `    \\item[${paraLaTeX(linha)}] \\\\`;
    return `    \\item[${paraLaTeX(linha.slice(0, separador).trim())}] ${paraLaTeX(linha.slice(separador + 1).trim())}`;
  };
  const partes: string[] = [];
  if (dados.temAbreviaturas !== false && siglas.length) {
    partes.push('\\begin{siglas}\n', ...siglas.map(item), '\n\\end{siglas}\n\n');
  }
  if (dados.temSimbolos !== false && simbolos.length) {
    partes.push('\\begin{simbolos}\n', ...simbolos.map(item), '\n\\end{simbolos}\n\n');
  }
  return partes.join('');
}

/**
 * Os pré-textuais da USP em TeX.
 *
 * `ingles` é o perfil `usp-ifsc-en`: muda os rótulos e a ORDEM do resumo
 * (abstract antes do resumo, como o pacote oficial manda em maiúsculas).
 */
export function texDosPretextuaisUsp(dados: DadosPretextuaisUsp = {}, ingles = false): string {
  // `=== true`, como a folha (`gerarPaginasPretextuaisUsp`).
  const temDedicatoria = dados.temDedicatoria === true && !!texto(dados.dedicatoria);
  const temAgradecimentos = dados.temAgradecimentos === true && !!texto(dados.agradecimentos);
  const temEpigrafe = dados.temEpigrafe === true && !!texto(dados.epigrafe);
  const temErrata = dados.temErrata !== false && !!texto(dados.errata);

  const resumo = folhaDeResumo('resumo', dados, ingles);
  const abstract = folhaDeResumo('abstract', dados, ingles);

  return '% ===== pré-textuais (a USPSC.cls imprime as folhas) =====\n'
    + metadados(dados, ingles)
    + '\\imprimircapa\n\\imprimirfolhaderosto*\n\n'
    + fichaCatalografica(dados, ingles)
    + (temErrata ? `\\begin{errata}\n${paraLaTeX(texto(dados.errata))}\n\\end{errata}\n\n` : '')
    + folhaDeAprovacao(dados, ingles)
    + (temDedicatoria ? `\\begin{dedicatoria}\n\\vspace*{\\fill}\n\\centering\n\\noindent\n\\textit{${paraLaTeX(texto(dados.dedicatoria))}}\n\\vspace*{\\fill}\n\\end{dedicatoria}\n\n` : '')
    + (temAgradecimentos ? `\\begin{agradecimentos}\n${paraLaTeX(texto(dados.agradecimentos))}\n\\end{agradecimentos}\n\n` : '')
    + (temEpigrafe ? `\\begin{epigrafe}\n\\vspace*{\\fill}\n\\begin{flushright}\n\\textit{${paraLaTeX(texto(dados.epigrafe))}`
      + (texto(dados.autorEpigrafe) ? `\\\\\n${paraLaTeX(texto(dados.autorEpigrafe))}` : '') + '}\n\\end{flushright}\n\\end{epigrafe}\n\n' : '')
    // Em inglês o abstract vem ANTES do resumo (aviso do próprio pacote).
    + (ingles ? abstract + resumo : resumo + abstract)
    + (dados.temListaFiguras !== false ? '\\pdfbookmark[0]{\\listfigurename}{lof}\n\\listoffigures*\n\\cleardoublepage\n' : '')
    + (dados.temListaTabelas !== false ? '\\pdfbookmark[0]{\\listtablename}{lot}\n\\listoftables*\n\\cleardoublepage\n' : '')
    + listas(dados)
    + '\\pdfbookmark[0]{\\contentsname}{toc}\n\\tableofcontents*\n';
}
