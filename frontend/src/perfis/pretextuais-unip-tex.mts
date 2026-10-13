// ============================================================================
// PRÉ-TEXTUAIS DA UNIP EM LaTeX — nossas folhas, com as medidas do CSS.
//
// A UNIP é diferente do ITA e da USP: NÃO existe classe que imprima folha
// (o modelo oficial é `article` + preâmbulo — ver
// `referencia/classes/unip/LEIA-ME.md`). Então aqui as folhas são NOSSAS, em
// LaTeX, transcritas do modelo medido no CSS do perfil (`css/tcc-unip.css`) e da
// estrutura do gerador HTML (`perfis/pretextuais-unip.mts`), que foi conferida
// contra o modelo. Cada medida abaixo cita a regra CSS de onde saiu.
//
// O código do modelo oficial (`.tex` da UNIP) NÃO é copiado: o pacote não
// declara licença, e o que importa são os FATOS medidos (posição, corpo, recuo),
// que já estão no CSS com a fonte citada.
//
// BURACO DECLARADO: a capa/rosto do modelo usam Arial; no LaTeX com pdfLaTeX a
// fonte disponível é a Helvetica/Nimbus Sans do pacote `helvet`, que é o
// equivalente métrico (o mesmo que o adaptador da UNIFESP usa).
// ============================================================================

import { paraLaTeX } from '../inline.ts';
import { apresentacaoOrientador } from './orientacao-ita.mts';
import { normalizarAutores } from './pretextuais-ita.mts';

export interface DadosPretextuaisUnip {
  [campo: string]: unknown;
}

function texto(valor: unknown): string {
  return valor == null ? '' : String(valor).trim();
}

function linhas(valor: unknown): string[] {
  const bruto = Array.isArray(valor) ? valor.map(texto) : texto(valor).split(/\r?\n/u);
  return bruto.map((linha) => linha.trim()).filter(Boolean);
}

const AUTORES = (dados: DadosPretextuaisUnip): string[] =>
  normalizarAutores(dados).map(texto).filter(Boolean);

/** O bloco de 82 mm encostado à direita (natureza e orientação da folha de rosto). */
function blocoDireita(conteudo: string, { justificado = true, recuoAntes = '1em' } = {}): string {
  return `\\vspace{${recuoAntes}}\n`
    + '\\noindent\\hfill\n'
    + `\\begin{minipage}[t]{82mm}% CSS .unip-rosto-natureza l.347: width 82mm, margin-left auto\n`
    + `${justificado ? '\\justifying\n' : '\\raggedright\n'}`
    + `${conteudo}\n`
    + '\\end{minipage}\\par\n';
}

/** Folha sem fólio — todas as pré-textuais menos as listas e o sumário. */
const SEM_FOLIO = '\\thispagestyle{empty}\n';

function capa(dados: DadosPretextuaisUnip): string {
  const autores = AUTORES(dados);
  const titulo = texto(dados.titulo);
  const subtitulo = texto(dados.subtitulo);
  return SEM_FOLIO
    + '\\begin{center}\n'
    + '  {\\bfseries UNIVERSIDADE PAULISTA -- UNIP\\par}\n'
    // CSS .unip-capa-autores l.319: margin-top 30mm
    + '  \\vspace{30mm}\n'
    + (autores.length ? `  {${autores.map((autor) => paraLaTeX(autor)).join('\\\\')}\\par}\n` : '')
    + '  \\vfill\n'
    + (titulo ? `  {\\bfseries\\MakeUppercase{${paraLaTeX(titulo)}}\\par}\n` : '')
    + (subtitulo ? `  {${paraLaTeX(subtitulo)}\\par}\n` : '')
    + '  \\vfill\n'
    // CSS .unip-capa-local l.330 + l.331 (cidade em maiúsculas)
    + `  {\\bfseries\\MakeUppercase{${paraLaTeX(texto(dados.cidade) || 'Cidade')}}\\par}\n`
    + `  {${paraLaTeX(texto(dados.ano) || 'Ano')}\\par}\n`
    + '\\end{center}\n'
    + '\\clearpage\n';
}

function folhaDeRosto(dados: DadosPretextuaisUnip): string {
  const autores = AUTORES(dados);
  const titulo = texto(dados.titulo);
  const subtitulo = texto(dados.subtitulo);
  // A MESMA regra da folha (`gerarPaginasPretextuaisUnip`): o texto livre só
  // vale sem grau escolhido; com grau, a frase do modelo com o curso.
  const graus: Record<string, string> = { bacharelado: 'bacharel', licenciatura: 'licenciado', tecnologia: 'tecnólogo' };
  const grau = dados.grauGraduacao === 'outro' ? texto(dados.tituloGraduacao) : (graus[String(dados.grauGraduacao)] || 'graduação');
  const natureza = texto(dados.natureza) && !dados.grauGraduacao
    ? texto(dados.natureza)
    : `Trabalho de conclusão de curso para obtenção do título de ${grau} em ${texto(dados.curso) || '[curso]'} apresentado à Universidade Paulista -- UNIP.`;
  const orientador = texto(dados.orientador);
  const coorientador = texto(dados.coorientador);
  const temCoorientador = dados.temCoorientador !== false && !!coorientador;
  // "Orientadora: Profa. Dra. Nome" — papel com gênero e titulação, como a
  // folha (`apresentacaoOrientador`); o modelo oficial escreve
  // `\textbf{Orientador:} Prof. Dr. ...` (`02-folhaRosto.tex` l.19).
  const linhaOrientacao = (pessoa: 'orientador' | 'coorientador', nome: string): string => {
    const info = apresentacaoOrientador({ ...dados, orientacaoPessoa: pessoa } as never);
    // `orientadorTitulo` (texto livre) é o campo antigo: vale sem a titulação.
    const titulo = info.titulo || texto(dados[`${pessoa}Titulo`]);
    return `\\textbf{${info.papel}:} ${titulo ? `${paraLaTeX(titulo)} ` : ''}${paraLaTeX(nome)}`;
  };
  const orientacao = (orientador ? linhaOrientacao('orientador', orientador) : '')
    + (temCoorientador ? `\\\\[1pc]${linhaOrientacao('coorientador', coorientador)}` : '');
  return SEM_FOLIO
    + '\\begin{center}\n'
    + (autores.length ? `  {${autores.map((autor) => paraLaTeX(autor)).join('\\\\')}\\par}\n` : '')
    + '  \\vspace{24mm}% CSS .unip-folha-rosto h1 l.344: margin-bottom 24mm\n'
    + (titulo ? `  {\\bfseries\\MakeUppercase{${paraLaTeX(titulo)}}\\par}\n` : '')
    + (subtitulo ? `  {${paraLaTeX(subtitulo)}\\par}\n` : '')
    + '\\end{center}\n'
    + blocoDireita(paraLaTeX(natureza))
    + blocoDireita(orientacao, { justificado: false })
    // CSS .unip-rosto-local l.355: centralizado, a 20 mm do pé
    + '\\vfill\n'
    + '\\begin{center}\n'
    + `  {\\MakeUppercase{${paraLaTeX(texto(dados.cidade) || 'Cidade')}}\\par}\n`
    + `  {${paraLaTeX(texto(dados.ano) || 'Ano')}\\par}\n`
    + '\\end{center}\n'
    + '\\clearpage\n';
}

/**
 * A ficha catalográfica: quadro de 123 × 80,3 mm com o cabeçalho acima, como o
 * CSS mede (`.unip-ficha-cabecalho` l.379 e `.unip-ficha-quadro` l.390).
 */
function fichaCatalografica(dados: DadosPretextuaisUnip): string {
  const autores = AUTORES(dados);
  const primeiro = autores[0] || '';
  const tituloComSubtitulo = [texto(dados.titulo), texto(dados.subtitulo)].filter(Boolean).join(': ');
  // Os assuntos vêm "separados por ponto e vírgula" (é o que o campo pede no
  // editor), então a quebra é por `;` E por linha.
  const assuntos = (Array.isArray(dados.fichaAssuntos) ? dados.fichaAssuntos.map(texto) : texto(dados.fichaAssuntos || dados.palavrasChave).split(/[;\n]/u))
    .map((assunto) => assunto.trim()).filter(Boolean);
  const cidade = texto(dados.cidade);
  const ano = texto(dados.ano);
  const orientador = texto(dados.orientador);
  const curso = texto(dados.curso);
  const natureza = `Trabalho de Conclusão de Curso (Graduação) apresentado à Universidade Paulista${cidade ? `, ${cidade}` : ''}${ano ? `, ${ano}` : ''}.`;
  return SEM_FOLIO
    + '\\begingroup\n'
    + '\\fontsize{9}{11}\\selectfont% CSS .unip-ficha-cabecalho l.379: 9pt/11pt\n'
    + '\\vspace*{148mm}% 178 mm do topo da página menos os 30 mm da mancha\n'
    + `\\noindent\\hfill ${paraLaTeX('Dados Internacionais de Catalogação na Publicação (CIP)')}\\hfill\\par\n`
    + '\\vspace{5mm}\n'
    + '\\noindent\\hfill\n'
    + '\\setlength{\\fboxsep}{5.5mm}%\n'
    + '\\fontsize{8.5}{11.5}\\selectfont% CSS .unip-ficha-quadro l.390: 8,5pt/11,5pt\n'
    + '\\fbox{%\n'
    + '  \\begin{minipage}[t][69.3mm]{112mm}% 123 mm do quadro menos o padding (5 mm de cada lado)\n'
    + `    ${paraLaTeX(primeiro)}\\par\n`
    + `    \\vspace{1mm}${paraLaTeX(tituloComSubtitulo)} / ${paraLaTeX(primeiro)}. -- ${paraLaTeX(cidade)}, ${paraLaTeX(ano)}.\\par\n`
    + `    \\vspace{1mm}${paraLaTeX(texto(dados.fichaPaginas) || '00')} p.\\par\n`
    + `    \\vspace{3mm}${paraLaTeX(natureza)}${orientador ? ` Orientador: ${paraLaTeX(orientador)}.` : ''}\\par\n`
    + '    \\vspace{3mm}\n'
    + (assuntos.length
      ? `    ${paraLaTeX(assuntos.map((assunto, i) => `${i + 1}. ${assunto.replace(/\.$/u, '')}.`).join(' '))}\\par\n`
      : '    \\par\n')
    + '  \\end{minipage}}%\n'
    + '\\par\\endgroup\n'
    + '\\clearpage\n';
}

function folhaDeAprovacao(dados: DadosPretextuaisUnip): string {
  const autores = AUTORES(dados);
  const banca = [0, 1, 2].map((n) => texto(dados[`banca${n}`]) || 'Nome e titulação do(a) examinador(a)');
  return SEM_FOLIO
    + '\\begin{center}\n'
    + (autores.length ? `  {${autores.map((autor) => paraLaTeX(autor)).join('\\\\')}\\par}\n` : '')
    + '  \\vspace{12mm}% CSS .unip-aprovacao h1 l.346: margin-bottom 12mm\n'
    + `  {\\bfseries\\MakeUppercase{${paraLaTeX(texto(dados.titulo))}}\\par}\n`
    + (texto(dados.subtitulo) ? `  {${paraLaTeX(texto(dados.subtitulo))}\\par}\n` : '')
    + '\\end{center}\n'
    + blocoDireita(paraLaTeX(texto(dados.natureza) || 'Trabalho de Conclusão de Curso apresentado à Universidade Paulista -- UNIP.'))
    + '\\vspace{1em}\n'
    + `\\noindent Aprovado(a) em: ${paraLaTeX(texto(dados.dataAprovacao) || '____/____/________')}\\par\n`
    // CSS .unip-aprovacao-no centro: a banca com uma linha para cada assinatura.
    + '\\vspace{6mm}\n'
    + '\\begin{center}\n  {\\bfseries BANCA EXAMINADORA\\par}\n\\end{center}\n'
    + '\\vspace{6mm}\n'
    + banca.map((nome) => ('  \\noindent\\rule{\\linewidth}{0.4pt}\\par\n'
      + `  \\begin{center}{${paraLaTeX(nome)}\\par}{\\small Universidade Paulista -- UNIP\\par}\\end{center}\n`
      + '  \\vspace{8mm}\n')).join('')
    + '\\clearpage\n';
}

/** Errata (opcional): logo depois da ficha, antes da aprovação. */
function errata(dados: DadosPretextuaisUnip): string {
  if (!dados.temErrata || !texto(dados.errata)) return '';
  return SEM_FOLIO + '\\begin{center}{\\bfseries ERRATA\\par}\\end{center}\n\\vspace{6mm}\n'
    + `${paraLaTeX(texto(dados.errata))}\\par\n\\clearpage\n`;
}

function textosOpcionais(dados: DadosPretextuaisUnip): string {
  const partes: string[] = [];
  if (dados.temDedicatoria !== false && texto(dados.dedicatoria)) {
    partes.push(SEM_FOLIO + '\\vspace*{\\fill}\n\\begin{flushright}\n'
      + `\\begin{minipage}{82mm}\\itshape ${paraLaTeX(texto(dados.dedicatoria))}\\end{minipage}\\par\n`
      + '\\end{flushright}\n\\vspace*{\\fill}\n\\clearpage\n');
  }
  if (dados.temAgradecimentos !== false && texto(dados.agradecimentos)) {
    partes.push(SEM_FOLIO + '\\begin{center}{\\bfseries AGRADECIMENTOS\\par}\\end{center}\n\\vspace{6mm}\n'
      + `\\justifying ${paraLaTeX(texto(dados.agradecimentos))}\\par\n\\clearpage\n`);
  }
  if (dados.temEpigrafe !== false && texto(dados.epigrafe)) {
    partes.push(SEM_FOLIO + '\\vspace*{\\fill}\n\\begin{flushright}\n'
      + `\\begin{minipage}{82mm}\\itshape ${paraLaTeX(texto(dados.epigrafe))}`
      + (texto(dados.autorEpigrafe) ? `\\\\[2mm]\\upshape ${paraLaTeX(texto(dados.autorEpigrafe))}` : '')
      + '\\end{minipage}\\par\n\\end{flushright}\n\\vspace*{\\fill}\n\\clearpage\n');
  }
  return partes.join('');
}

function resumoEAbstract(dados: DadosPretextuaisUnip): string {
  const folha = (titulo: string, corpo: string, chaves: string[], rotulo: string): string => {
    if (!corpo) return '';
    return SEM_FOLIO + `\\begin{center}{\\bfseries ${titulo}\\par}\\end{center}\n\\vspace{6mm}\n`
      + `\\justifying ${paraLaTeX(corpo)}\\par\n`
      + (chaves.length
        ? `\\vspace{1em}\\noindent\\textbf{${rotulo}:} ${paraLaTeX(chaves.join('; '))}.\\par\n`
        : '')
      + '\\clearpage\n';
  };
  // O rótulo é da FOLHA, como no modelo oficial (`06-resumo.tex` l.11 e l.26):
  // "Palavras-chave" no resumo e "Keywords" no abstract. O HTML do editor usa
  // "Palavras-chave" nas duas — divergência anotada na fila, não mexida aqui.
  return folha('RESUMO', texto(dados.resumo), linhas(dados.palavrasChave), 'Palavras-chave')
    + folha('ABSTRACT', texto(dados.abstract), linhas(dados.keywords), 'Keywords');
}

/**
 * Os pré-textuais da UNIP em TeX, prontos para entrar no corpo do documento.
 *
 * A ordem é a do modelo: capa, folha de rosto, ficha, errata (opcional),
 * aprovação, dedicatória/agradecimentos/epígrafe (opcionais), resumo, abstract.
 * As listas e o sumário saem no fim, pelas macros do LaTeX (as mesmas do
 * `article`): o sumário é `\tableofcontents`, e as listas usam os arquivos
 * `.lof`/`.lot`, que o segundo passe preenche.
 */
export function texDosPretextuaisUnip(dados: DadosPretextuaisUnip = {}): string {
  // Frente e verso (o padrão do modelo e da folha): cada folha pré-textual abre
  // numa página ÍMPAR, com o verso em branco — só a ficha fica no verso do
  // rosto. `\mtoFrenteVerso` (meutemplate-unip.sty) troca o `\clearpage` por
  // `\cleardoublepage` e faz o mesmo nas referências e pós-textuais.
  const frenteVerso = dados.frenteVerso !== false;
  const virar = (folha: string): string => (frenteVerso ? folha.replace(/\\clearpage\n$/u, '\\cleardoublepage\n') : folha);
  const lista = (comando: string): string => `${comando}\n${frenteVerso ? '\\cleardoublepage' : '\\clearpage'}\n`;
  return '% ===== pré-textuais da UNIP (folhas nossas, medidas do CSS) =====\n'
    + (frenteVerso ? '\\mtoFrenteVerso\n' : '')
    + virar(capa(dados))
    + folhaDeRosto(dados)
    + virar(fichaCatalografica(dados))
    + virar(errata(dados))
    // A ordem da folha: aprovação logo depois da ficha, e só então as opcionais.
    + virar(folhaDeAprovacao(dados))
    + textosOpcionais(dados).split(/(?<=\\clearpage\n)/u).map(virar).join('')
    + resumoEAbstract(dados).split(/(?<=\\clearpage\n)/u).map(virar).join('')
    // Cada lista e o sumário em página própria, e as listas só com o flag que a
    // folha usa (`temListaFiguras`/`temListaTabelas`).
    + (dados.temListaFiguras ? lista('\\listoffigures') : '')
    + (dados.temListaTabelas ? lista('\\listoftables') : '')
    + lista('\\tableofcontents');
}
