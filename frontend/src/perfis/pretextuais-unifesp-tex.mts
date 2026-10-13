// ============================================================================
// PRÉ-TEXTUAIS DA UNIFESP EM LaTeX — nossas folhas, medidas do CSS.
//
// ⚠️ APROXIMAÇÃO DECLARADA (decisão do dono). A Biblioteca da UNIFESP publica a
// norma e os modelos em WORD, não em LaTeX — não existe classe oficial. Então as
// folhas são nossas, escritas a partir da NORMA (6.ª ed., 2026) e das medidas do
// perfil em `frontend/css/tese-unifesp.css` (cada número cita a regra de onde
// saiu), e o README do pacote avisa que o caminho fiel continua sendo
// Imprimir / PDF.
//
// As folhas, na ordem da norma 4.1: capa (não conta fólio), folha de rosto,
// ficha catalográfica, errata (opcional), folha de identificação, folha de
// aprovação, dedicatória/agradecimentos/declaração de IA/epígrafe (opcionais),
// resumo ESTRUTURADO, abstract estruturado, listas e sumário.
//
// A fonte do modelo é Arial; no pdfLaTeX a equivalente métrica é a Helvetica do
// `helvet` (o adaptador carrega com `\IfFileExists`).
// ============================================================================

import { paraLaTeX } from '../inline.ts';
import { normalizarAutores, temCoorientadorAtivo } from './pretextuais-ita.mts';
import { naturezaDoTrabalho } from './pretextuais-tese-unifesp.mts';

export interface DadosPretextuaisUnifesp {
  [campo: string]: unknown;
}

function texto(valor: unknown): string {
  return valor == null ? '' : String(valor).trim();
}

function linhas(valor: unknown): string[] {
  const bruto = Array.isArray(valor) ? valor.map(texto) : texto(valor).split(/\r?\n/u);
  return bruto.map((linha) => linha.trim()).filter(Boolean);
}

const AUTORES = (dados: DadosPretextuaisUnifesp): string[] =>
  normalizarAutores(dados).map(texto).filter(Boolean);

const SEM_FOLIO = '\\thispagestyle{empty}\n';

/** O bloco de 82 mm encostado à direita (natureza e orientação), com o vão medido. */
function blocoDireita(conteudo: string, vao: string, justificado = true): string {
  return `\\vspace{${vao}}\n\\noindent\\hfill\n`
    + '\\begin{minipage}[t]{82mm}% CSS .unifesp-*-natureza: width 82mm, margin-left auto\n'
    + `${justificado ? '\\justifying' : '\\raggedright'}\n${conteudo}\n\\end{minipage}\\par\n`;
}

/** Capa e folha de rosto compartilham a composição (a rosto acrescenta a orientação). */
function capaOuRosto(dados: DadosPretextuaisUnifesp, rosto: boolean): string {
  const autores = AUTORES(dados);
  const titulo = texto(dados.titulo);
  const subtitulo = texto(dados.subtitulo);
  // O MESMO texto padrão da folha (`naturezaDoTrabalho`): o `.tex` tinha um
  // próprio ("Tese… Doutor(a)") e o PDF contradizia a tela ("Dissertação…").
  const natureza = texto(dados.natureza) || naturezaDoTrabalho(dados as never);
  const orientador = texto(dados.orientador);
  const coorientador = texto(dados.coorientador);
  const orientacao = rosto && orientador
    ? blocoDireita(`${paraLaTeX(orientador)}${temCoorientadorAtivo(dados as never) && coorientador ? `\\\\${paraLaTeX(coorientador)}` : ''}`, '1em', false)
    : '';
  return SEM_FOLIO
    + '\\begin{center}\n'
    // CSS .unifesp-capa-autor l.370: 700 14pt
    + (autores.length ? `  {\\bfseries\\fontsize{14}{20.7}\\selectfont ${autores.map((a) => paraLaTeX(a)).join('\\\\')}\\par}\n` : '')
    // CSS .unifesp-capa-titulo l.375-377: 700 14pt, margin-top 44,82mm
    + '  \\vspace{44.82mm}\n'
    // CSS l.379/413: título e subtítulo em caixa alta, na capa e na folha de rosto.
    + (titulo ? `  {\\bfseries\\fontsize{14}{20.7}\\selectfont \\MakeUppercase{${paraLaTeX(titulo)}}\\par}\n` : '')
    + (subtitulo ? `  {\\fontsize{14}{20.7}\\selectfont \\MakeUppercase{${paraLaTeX(subtitulo)}}\\par}\n` : '')
    + '\\end{center}\n'
    // CSS .unifesp-capa-natureza l.384-388: 82mm à direita, margin-top 53,15mm
    + blocoDireita(paraLaTeX(natureza), '53.15mm')
    + orientacao
    + '\\vfill\n\\begin{center}\n'
    + `  {${paraLaTeX(texto(dados.cidade) || 'São Paulo')}\\par}\n`
    + `  {${paraLaTeX(texto(dados.ano) || String(new Date().getFullYear()))}\\par}\n`
    + '\\end{center}\n'
    + (rosto ? '' : '% a capa é a parte externa: não conta fólio (norma 2.6)\n')
    + '\\clearpage\n';
}

function fichaCatalografica(dados: DadosPretextuaisUnifesp): string {
  const autores = AUTORES(dados);
  const primeiro = autores[0] || 'SOBRENOME, Nome';
  const cidade = texto(dados.cidade);
  const ano = texto(dados.ano);
  const assuntos = linhas(dados.fichaAssuntos);
  return SEM_FOLIO
    + '\\vspace*{30mm}\n\\noindent\\hfill\n'
    + '\\setlength{\\fboxsep}{5mm}%\n'
    + '\\fbox{%\n  \\begin{minipage}[t][70mm]{113mm}\\fontsize{9}{12}\\selectfont\n'
    + `    ${paraLaTeX(primeiro)}\\par\n`
    + `    \\vspace{1mm}${paraLaTeX(texto(dados.fichaTitulo) || texto(dados.titulo))} / ${paraLaTeX(primeiro)}. -- ${paraLaTeX(cidade)}, ${paraLaTeX(ano)}.\\par\n`
    + `    \\vspace{1mm}${paraLaTeX(texto(dados.fichaPaginas) || '00')} f.\\par\n`
    + `    \\vspace{2mm}${paraLaTeX(texto(dados.fichaNatureza) || 'Dissertação (mestrado) -- Universidade Federal de São Paulo.')}\\par\n`
    + (texto(dados.fichaTituloIngles) ? `    \\vspace{2mm}${paraLaTeX(texto(dados.fichaTituloIngles))}\\par\n` : '')
    + (assuntos.length ? `    \\vspace{2mm}${paraLaTeX(assuntos.join(' '))}\\par\n` : '')
    + '  \\end{minipage}}%\n\\par\n\\clearpage\n';
}

function folhaDeIdentificacao(dados: DadosPretextuaisUnifesp): string {
  const chefia = ['chefe', 'chefeSubstituto', 'coordenador']
    .map((campo) => (texto(dados[campo]) ? `${paraLaTeX(texto(dados[campo]))}${texto(dados[`${campo}Cargo`]) ? ` -- ${paraLaTeX(texto(dados[`${campo}Cargo`]))}` : ''}` : ''))
    .filter(Boolean);
  return SEM_FOLIO
    + '\\begin{center}\n'
    + '  {Universidade Federal de São Paulo\\par}\n'
    + `  {${paraLaTeX(texto(dados.unidade) || 'Escola Paulista de Medicina')}\\par}\n`
    // CSS .unifesp-identificacao-tabela l.258-262: negrito, com vão de 9,08mm
    + `  \\vspace{9.08mm}\n  {\\bfseries ${paraLaTeX(texto(dados.programa) || 'Programa de Pós-Graduação em...')}\\par}\n`
    + '\\end{center}\n'
    + (chefia.length ? `\\vspace{9.08mm}\n\\begin{center}\n${chefia.map((linha) => `  {${linha}\\par}\n`).join('')}\\end{center}\n` : '')
    + '\\clearpage\n';
}

function folhaDeAprovacao(dados: DadosPretextuaisUnifesp): string {
  const autores = AUTORES(dados);
  const membros = [0, 1, 2, 3, 4]
    .map((n) => ({ nome: texto(dados[`banca${n}`]), instituicao: texto(dados[`banca${n}Instituicao`]) }))
    .filter(({ nome }) => nome);
  const membro = (nome: string, instituicao: string): string =>
    (`  \\noindent\\rule{\\linewidth}{0.4pt}\\par\n  {${paraLaTeX(nome)}\\par}\n`
      + `  {\\small ${paraLaTeX(instituicao || 'Instituição de origem')}\\par}\n  \\vspace{6mm}\n`);
  return SEM_FOLIO
    + '\\begin{center}\n'
    + (autores.length ? `  {${autores.map((a) => paraLaTeX(a)).join('\\\\')}\\par}\n` : '')
    + `  \\vspace{20mm}{\\bfseries ${paraLaTeX(texto(dados.titulo))}\\par}\n`
    + '\\end{center}\n\\vspace{20mm}\n'
    + '\\noindent Presidente da Banca:\\par\n'
    + membro(texto(dados.orientador) || 'Prof(a). Dr(a).', texto(dados.orientadorInstituicao))
    + '\\vspace{4mm}\\noindent Banca Examinadora:\\par\n'
    + membros.map(({ nome, instituicao }) => membro(nome, instituicao)).join('')
    + `\\vspace{6mm}\\noindent Data de aprovação: ${paraLaTeX(texto(dados.dataAprovacao) || 'Dia/Mês/Ano')}\\par\n`
    + '\\clearpage\n';
}

/** Errata (opcional): logo depois da ficha, antes da identificação (norma 4.1). */
function errata(dados: DadosPretextuaisUnifesp): string {
  if (!dados.temErrata || !texto(dados.errata)) return '';
  return SEM_FOLIO + '\\begin{center}{\\bfseries ERRATA\\par}\\end{center}\n\\vspace{6mm}\n'
    + `${paraLaTeX(texto(dados.errata))}\\par\n\\clearpage\n`;
}

function textosOpcionais(dados: DadosPretextuaisUnifesp): string {
  const partes: string[] = [];
  if (dados.temDedicatoria === true && texto(dados.dedicatoria)) {
    partes.push(SEM_FOLIO + '\\vspace*{\\fill}\n\\begin{flushright}\n'
      + `\\begin{minipage}{82mm}\\itshape ${paraLaTeX(texto(dados.dedicatoria))}\\end{minipage}\\par\n`
      + '\\end{flushright}\n\\vspace*{\\fill}\n\\clearpage\n');
  }
  if (dados.temAgradecimentos === true && texto(dados.agradecimentos)) {
    partes.push(SEM_FOLIO + '\\begin{center}{\\bfseries AGRADECIMENTOS\\par}\\end{center}\n\\vspace{6mm}\n'
      + `\\justifying ${paraLaTeX(texto(dados.agradecimentos))}\\par\n\\clearpage\n`);
  }
  // A declaração de uso de IA é OBRIGATÓRIA na norma 4.1.10: sai sempre, com o
  // texto do autor ou o modelo da norma.
  const positiva = texto(dados.declaracaoIA)
    || 'Durante a elaboração deste trabalho, o(s) autor(es) utilizou(aram) ferramenta de inteligência artificial generativa. Após esse uso, o(s) autor(es) revisou(aram) e editou(aram) o conteúdo e assume(m) integral responsabilidade pelo trabalho.';
  const negativa = texto(dados.declaracaoIANegativa)
    || 'Os autores declaram que não utilizaram ferramentas de IAG na elaboração deste trabalho.';
  partes.push(SEM_FOLIO
    + '\\begin{center}{\\bfseries Declaração sobre o uso de Inteligência Artificial Generativa\\par}\\end{center}\n\\vspace{6mm}\n'
    + `${paraLaTeX(positiva)}\\par\n\\vspace{1em}\n${paraLaTeX(negativa)}\\par\n\\clearpage\n`);
  if (dados.temEpigrafe === true && texto(dados.epigrafe)) {
    partes.push(SEM_FOLIO + '\\vspace*{\\fill}\n\\begin{flushright}\n'
      + `\\begin{minipage}{82mm}\\itshape ${paraLaTeX(texto(dados.epigrafe))}`
      + (texto(dados.autorEpigrafe) ? `\\\\[2mm]\\upshape ${paraLaTeX(texto(dados.autorEpigrafe))}` : '')
      + '\\end{minipage}\\par\n\\end{flushright}\n\\vspace*{\\fill}\n\\clearpage\n');
  }
  return partes.join('');
}

/**
 * O resumo ESTRUTURADO da UNIFESP: Objetivo, Métodos, Resultados e Conclusões,
 * como a norma 4.1.12 pede (e o mesmo em inglês no abstract).
 */
function resumoEstruturado(dados: DadosPretextuaisUnifesp, ingles: boolean): string {
  const secoes = [
    { pt: 'resumoObjetivo', en: 'abstractObjective', rotuloPt: 'Objetivo', rotuloEn: 'Objective' },
    { pt: 'resumoMetodos', en: 'abstractMethods', rotuloPt: 'Métodos', rotuloEn: 'Methods' },
    { pt: 'resumoResultados', en: 'abstractResults', rotuloPt: 'Resultados', rotuloEn: 'Results' },
    { pt: 'resumoConclusao', en: 'abstractConclusion', rotuloPt: 'Conclusões', rotuloEn: 'Conclusions' },
  ].map(({ pt, en, rotuloPt, rotuloEn }) => ({
    rotulo: ingles ? rotuloEn : rotuloPt,
    corpo: texto(dados[ingles ? en : pt]),
  })).filter(({ corpo }) => corpo);
  const chaves = linhas(dados[ingles ? 'keywords' : 'palavrasChave']);
  // Sem as seções estruturadas (documento que veio de outro perfil), o resumo
  // corrido do bloco ainda é o resumo do trabalho — antes a folha sumia do PDF.
  const corrido = texto(dados[ingles ? 'abstract' : 'resumo']);
  if (!secoes.length && corrido) {
    return SEM_FOLIO
      + `\\begin{center}{\\bfseries ${ingles ? 'ABSTRACT' : 'RESUMO'}\\par}\\end{center}\n\\vspace{6mm}\n`
      + `${paraLaTeX(corrido)}\\par\\vspace{1em}\n`
      + (chaves.length ? `\\noindent\\textbf{${ingles ? 'Keywords' : 'Palavras-chave'}:} ${paraLaTeX(chaves.join(' '))}\\par\n` : '')
      + '\\clearpage\n';
  }
  if (!secoes.length) return '';
  return SEM_FOLIO
    + `\\begin{center}{\\bfseries ${ingles ? 'ABSTRACT' : 'RESUMO'}\\par}\\end{center}\n\\vspace{6mm}\n`
    + secoes.map(({ rotulo, corpo }) => `\\noindent\\textbf{${rotulo}:} ${paraLaTeX(corpo)}\\par\\vspace{1em}\n`).join('')
    + (chaves.length
      ? `\\noindent\\textbf{${ingles ? 'Keywords' : 'Palavras-chave'}:} ${paraLaTeX(chaves.join('; '))}.\\par\n`
      : '')
    + '\\clearpage\n';
}

/** Os pré-textuais da UNIFESP em TeX, na ordem da norma 4.1. */
export function texDosPretextuaisUnifesp(dados: DadosPretextuaisUnifesp = {}): string {
  return '% ===== pré-textuais da UNIFESP (folhas nossas, medidas do CSS) =====\n'
    + '% APROXIMACAO DECLARADA: nao existe classe oficial em LaTeX (norma 4.1).\n'
    + capaOuRosto(dados, false)
    + capaOuRosto(dados, true)
    + fichaCatalografica(dados)
    + errata(dados)
    // Norma 4.1 (e a folha): identificação e aprovação ANTES de dedicatória,
    // agradecimentos, declaração de IA e epígrafe.
    + folhaDeIdentificacao(dados)
    + folhaDeAprovacao(dados)
    + textosOpcionais(dados)
    + resumoEstruturado(dados, false)
    + resumoEstruturado(dados, true)
    // A ordem da folha: sumário e DEPOIS as listas, cada um em página própria.
    + '\\tableofcontents\n\\clearpage\n'
    + '\\listoffigures\n\\clearpage\n\\listoftables\n\\clearpage\n';
}
