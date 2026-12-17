// filepath: web/src/blocks/registry/prancha-tex.ts
import { paraLaTeX } from '../../inline.ts';
import { PADRAO_CREDITO, gradeDoModelo, larguraDaCelula, linhasComFigura, modeloPorId, recorteAtivo, repartirEmColunas, sangrarAtivo, vaoTeX } from '../prancha.mts';
import type { CelulaFigura, LinhaPrancha, Modelo } from '../prancha.mts';
import { creditoLinha, larguraDaFigura, mostrarTituloDaPrancha } from './desenho.ts';
import { normalizarEtiquetaLatex } from './comum.ts';
import type { BlocoComum } from './comum.ts';
import { lerRotuloDaSubfigura, letraDaSubfigura, perfilDoIta, rotuloAcimaDaSubfigura, tituloDaFiguraComposta } from '../figura-composta.mts';
import { equacaoEmModoMatematico } from './equacao-figura.ts';
import { identificacaoTeX, perfilAbnt } from './legenda-tex.ts';

function imagemExportada(f: CelulaFigura | null | undefined): string {
  return String(f?.tipo === 'grafico' ? f.graficoPng?.caminho || '' : f?.imagem || '').trim();
}

/** Exporta uma prancha como uma única figura composta nos templates acadêmicos. */
export function toTeXDaFiguraComposta(b: BlocoComum, perfil?: unknown): string {
  const d: DadosPrancha = b.dados ?? {};
  const figuras = linhasComFigura(d);
  const composta = figuras.length > 1;
  const grade = gradeDoModelo(modeloPorId(d.modelo), figuras.length);
  const linhas = grade.length ? grade : Array.from({ length: Math.ceil(figuras.length / 2) }, (_, i) =>
    figuras.slice(i * 2, i * 2 + 2).map(() => composta ? 6 : 12));
  const larguras = linhas.flatMap((spans) => spans.map((span) =>
    String(Number(larguraDaCelula(spans, span).toFixed(4)))));
  const titulo = paraLaTeX(tituloDaFiguraComposta(d));
  const rotuloAcima = rotuloAcimaDaSubfigura(perfil);
  // No ITA a letra da subfigura vem embaixo, junto da descrição — "(a) Descrição" —, como no modelo.
  // `[t]` com a imagem na primeira linha (`\leavevmode`) alinha as imagens pela base e as
  // descrições pelo topo, como o `\subfloat`.
  const letraEmbaixo = perfilDoIta(perfil);
  const partes = ['\\begin{sidefigure}'];
  // A etiqueta da figura inteira ("Figura 3.2"); as das partes vêm em cada uma.
  const etiquetaGeral = normalizarEtiquetaLatex(d.etiqueta);
  const repetida = figuras.some((linha) => String(linha.figura?.etiqueta || '').trim() === etiquetaGeral);
  partes.push('  \\refstepcounter{figure}' + (etiquetaGeral && !repetida ? `\\label{${etiquetaGeral}}` : ''));
  const subfiguras = figuras.map((linha, i) => {
    const f = linha.figura ?? {};
    const etiqueta = String(f.etiqueta || '').trim();
    const letra = composta ? `(${letraDaSubfigura(i)})` : '';
    const img = String(f.imagem || '').trim();
    const pngGrafico = String(f.graficoPng?.caminho || '').trim();
    const w = larguraDaFigura(f);
    // A minipage segue a grade escolhida; w é relativo a essa célula,
    // assim como o quadro e as imagens na folha.
    const largura = w;
    const texto = paraLaTeX(f.legendaFigura || '');
    const credito = creditoLinha(f).trim();
    const tipo = String(f.tipo || 'imagem');
    const equacao = String(f.equacaoLatex || '').trim();
    const ancora = composta
      ? `\\refstepcounter{mtoSubfigura}\\label{${etiqueta || `fig:${b.id}-${letra.replace(/[()]/g, '')}`}}`
      : (etiqueta ? `\\label{${etiqueta}}` : '');
    // O rótulo do Nuwell vem antes da imagem; nos demais, letra em cima e
    // descrição embaixo.
    const { temLetra, pontuacao } = lerRotuloDaSubfigura(f.legendaFigura);
    const rotulo = (letra && !temLetra ? `\\textbf{${letra}} ` : '') + (pontuacao
      ? `${paraLaTeX(pontuacao.rotulo)}\\hfill{\\color{faixa-${pontuacao.faixa}}${paraLaTeX(pontuacao.nota).replace('·', '\\textperiodcentered{}')}}` : texto);
    const abertura = rotuloAcima
      ? (rotulo ? `{\\raggedright\\sffamily\\footnotesize\\strut${ancora} ${rotulo}\\par}\\vspace{2pt}` : ancora) + '\n\\centering\n'
      : '\\centering\n' + (composta ? (letraEmbaixo ? `\\leavevmode${ancora}%\n` : `${ancora}\\textbf{${letra}}\\par\n`) : (ancora ? `${ancora}\n` : ''));
    return `\\begin{minipage}[${rotuloAcima || letraEmbaixo ? 't' : 'c'}]{` + (larguras[i] || (composta ? '0.48' : '1')) + '\\linewidth}\n'
      + abertura
      + (tipo === 'grafico' && pngGrafico
        ? `\\includegraphics[width=${largura}\\linewidth]{${pngGrafico}}\\par\n`
        : tipo === 'grafico' && equacao
          ? `$\\displaystyle ${equacaoEmModoMatematico(equacao)}$\\par\n`
          : tipo === 'equacao' && equacao
        ? `$\\displaystyle ${equacaoEmModoMatematico(equacao)}$\\par\n`
        : (img ? (rotuloAcima && pontuacao ? `\\mtoTela{${largura}}{${img}}\\par\n` : `\\includegraphics[width=${largura}\\linewidth]{${img}}\\par\n`) : ''))
      + (letraEmbaixo ? (letra || texto ? `\\vspace{4pt}\\mtoLegendaDaParte{${letra}${letra && texto ? ' ' : ''}${texto}}` : '')
        : texto && !rotuloAcima ? `\\footnotesize ${letra ? `\\textbf{${letra} }` : ''}${texto}` : '')
      + (credito && credito.toLocaleLowerCase('pt-BR') !== 'autoria própria' ? `\\par\\scriptsize ${paraLaTeX(credito)}` : '')
      + '\n\\end{minipage}';
  });
  let inicio = 0;
  for (const spans of linhas) {
    const linha = subfiguras.slice(inicio, inicio + spans.length);
    if (linha.length) partes.push('\\noindent ' + linha.join('\\hfill\n') + '\\par\\medskip');
    inicio += spans.length;
  }
  // Na folha a identificação da figura composta vem DEPOIS das partes, em
  // todos os perfis (`prancha-composta.ts`); nos ABNT, no formato do perfil.
  partes.push(perfilAbnt(perfil)
    ? identificacaoTeX({ perfil, bloco: b, tipo: 'figura', rotulo: 'Figura~\\thefigure', titulo })
    : `\\sidecaption[Figura \\thefigure]{${titulo}}`, '\\end{sidefigure}');
  for (const linha of (d.linhas as LinhaPrancha[] | undefined) || []) {
    if (!linha.codigo?.codigo) continue;
    const c = linha.codigo;
    // `[]` sempre, pelo mesmo motivo do bloco de código.
    const lang = `[${c.linguagem || ''}]`;
    partes.push(`\\begin{codigo}${lang}\n${String(c.codigo).replace(/\t/g, '    ')}\n\\end{codigo}`);
  }
  return partes.join('\n');
}

type DadosPrancha = Record<string, unknown>;

function vaoDaPrancha(d: DadosPrancha, modelo: Modelo): string {
  if (modelo.tipo === 'livre') return '\\pranchalinhasep';
  return vaoTeX(d, modelo) || '\\pranchalinhasep';
}

/** O vão como fator de um `\dimexpr`: um registro entra direto, um literal
 *  precisa do `\dimexpr` para virar dimensão. */
function vaoComoFator(vao: string): string {
  return vao.startsWith('\\') ? vao : '\\dimexpr' + vao + '\\relax';
}

/** As opções do `\begin{prancha}`: o tema, o vão e, quando a página é inteira, a
 *  sangria — que vem DEPOIS do tema, porque é ele quem define o estilo.
 *
 *  Com sangria E recorte, a altura ganha a entrelinha final: o `.cls` deixa um
 *  vão depois da última faixa, e sem essa folga as faixas fechariam a mancha
 *  (não o papel), deixando uma tira branca no pé.
 *
 *  `semEntrelinhaFinal` é da DOBRA: ela tem uma linha só e nenhuma depois, então
 *  o vão final (`\pranchalinhasep`, 18pt) não separa nada — e faz a imagem que
 *  ocupa a mancha inteira estourar a altura disponível (medido no `.tex`:
 *  570,8pt de conteúdo num quadro de 557,7pt). */
function opcoesTeXDaPrancha(d: DadosPrancha, escuro: boolean, { semEntrelinhaFinal = false }: { semEntrelinhaFinal?: boolean } = {}): string {
  const modelo = modeloPorId(d.modelo);
  const vao = vaoDaPrancha(d, modelo);
  const partes = ['tema=' + (escuro ? 'escuro' : 'claro')];
  if (vao !== '\\pranchalinhasep') partes.push('vao=' + vao, 'entrelinhas=' + vao);
  if (semEntrelinhaFinal) {
    const i = partes.findIndex((p) => p.startsWith('entrelinhas='));
    if (i >= 0) partes[i] = 'entrelinhas=0mm';
    else partes.push('entrelinhas=0mm');
  }
  if (sangrarAtivo(d)) {
    partes.push('sangrar', 'estilo=empty');
    if (recorteAtivo(d)) {
      partes.push('altura=\\dimexpr\\paperheight+' + vaoComoFator(vao) + '\\relax');
    }
  }
  return partes.join(',');
}

/** O título da prancha em TeX, sem o `center` em volta (o recorte o mede). */
function tituloTeXDaPrancha(d: DadosPrancha, escuro: boolean): string {
  return escuro
    ? '\\pranchacodTitulo{' + paraLaTeX(d.numero || '') + '}{' + paraLaTeX(d.titulo || '') + '}'
    : '{\\color{mustard}\\bfseries\\small ' + paraLaTeX(d.numero || '')
      + '}\\hspace{6pt}{\\color{ink}\\bfseries\\normalsize ' + paraLaTeX(d.titulo || '') + '}';
}

/** O cabeçalho em TeX (o título da prancha), comum a todos os modelos. */
function cabecalhoTeXDaPrancha(d: DadosPrancha, escuro: boolean): string {
  const temNumero = !!String(d.numero || '').trim();
  const temTitulo = !!String(d.titulo || '').trim();
  if (!mostrarTituloDaPrancha(d) || (!temNumero && !temTitulo)) return '';
  return '\\begin{center}' + tituloTeXDaPrancha(d, escuro) + '\\end{center}';
}

/** A prancha tem título para desenhar? */
function temTituloDaPrancha(d: DadosPrancha): boolean {
  return !!cabecalhoTeXDaPrancha(d, true);
}

/**
 * As medidas do recorte, comuns à grade e às colunas.
 *
 * `\pranchagradebase` é a mancha MENOS o título (medido no `\vbox`); a altura de
 * cada faixa é `(base − n·entrelinhas)/n` — o `.cls` deixa um `\pranchalinhasep`
 * depois de CADA linha, inclusive a última. `\pranchacolunaaltura` é o que sobra
 * para a coluna (base menos a entrelinha final). O `\lineskip` do TeX some entre
 * as linhas do vbox e faria a composição passar 1pt por linha (medido).
 */
function medidasTeXDaGrade(d: DadosPrancha, escuro: boolean, n: number | null = null): string[] {
  const partes = ['\\lineskip=0pt \\lineskiplimit=0pt'];
  const vao = vaoDaPrancha(d, modeloPorId(d.modelo));
  // Numa prancha sangrada a altura disponível é a do PAPEL, não a da mancha — e,
  // com recorte, mais o vão final (que cai fora do papel): é o que faz as faixas
  // fecharem exatamente na borda.
  const sangrar = sangrarAtivo(d);
  const disponivel = sangrar && recorteAtivo(d)
    ? '\\dimexpr\\paperheight+' + vaoComoFator(vao) + '\\relax'
    : (sangrar ? '\\paperheight' : '\\textheight');
  if (temTituloDaPrancha(d)) {
    partes.push('\\setbox\\pranchagradetitulo=\\vbox{\\begin{center}'
      + tituloTeXDaPrancha(d, escuro) + '\\end{center}}',
    '\\setlength{\\pranchagradebase}{\\dimexpr' + disponivel + '-\\ht\\pranchagradetitulo'
      + '-\\dp\\pranchagradetitulo-10pt\\relax}');
  } else {
    partes.push('\\setlength{\\pranchagradebase}{' + disponivel + '}');
  }
  partes.push('\\setlength{\\pranchacolunaaltura}{\\dimexpr\\pranchagradebase'
    + '-' + vaoComoFator(vao) + '\\relax}');
  if (n) {
    partes.push('\\setlength{\\pranchagradealtura}{\\dimexpr(\\pranchagradebase-'
      + n + vaoComoFator(vao) + ')/' + n + '\\relax}');
  }
  return partes;
}

/** O título já medido, na folha (com o mesmo vão de 10pt do `.cls`). */
function tituloMedidoTeX(d: DadosPrancha): string[] {
  return temTituloDaPrancha(d)
    ? ['\\usebox{\\pranchagradetitulo}\\par\\vspace{10pt}'] : [];
}

/** O contador e a etiqueta da figura: é o que faz o `\ref` do texto apontar
 *  para a figura da prancha, como no bloco Figura. */
function contadorTeXDaFigura(figura: CelulaFigura | null | undefined): string {
  const etiqueta = String(figura?.etiqueta || '').trim();
  return '\\refstepcounter{figure}' + (etiqueta ? '\\label{' + etiqueta + '}' : '');
}

/** O desenho de UMA figura nos modelos de mockup: a célula inteira, sem legenda
 *  (o autor pediu a disposição; legenda e crédito continuam guardados).
 *
 *  Com o recorte automático, a imagem COBRE a célula (`\pranchacobrir`) em vez de
 *  entrar pela largura: é o que deixa todas do mesmo tamanho. */
function celulaTeXDaFigura(linha: LinhaPrancha, recorte = false): string[] {
  const imagem = imagemExportada(linha.figura);
  const contador = contadorTeXDaFigura(linha.figura);
  if (!imagem) return [contador];
  // A largura da célula vale no `.tex` também (antes ela só existia na folha:
  // o PDF saía sempre com `\linewidth` e o autor não tinha como diminuir).
  const largura = larguraDaFigura(linha.figura ?? {});
  const medida = largura < 1 ? `${largura}\\linewidth` : '\\linewidth';
  // Com recorte o contador vem ANTES do desenho: depois dele, o `\par` do fim da
  // célula fecharia uma segunda linha vazia e a célula ficaria 12,24pt (uma
  // entrelinha) mais alta que a faixa — medido no PDF, era o que estourava a
  // altura da linha.
  if (recorte) {
    return [contador,
      '\\centering\\pranchacobrir{' + medida + '}{\\pranchagradealtura}{' + imagem + '}'];
  }
  return ['\\centering\\includegraphics[width=' + medida + ']{' + imagem + '}', contador];
}

/** O `.tex` do modelo Livre — as linhas de figura e código de sempre. */
function toTeXDaLivre(b: BlocoComum): string {
  const d: DadosPrancha = b.dados ?? {};
  const escuro = d.tema !== 'claro';
  const partes = ['\\begin{prancha}[' + opcoesTeXDaPrancha(d, escuro) + ']'];
  const cabecalho = cabecalhoTeXDaPrancha(d, escuro);
  if (cabecalho) partes.push(cabecalho);
  for (const linha of (d.linhas as LinhaPrancha[] | undefined) || []) {
    const par = !!linha.figura && !!linha.codigo;
    partes.push('\\begin{pranchalinha}[vao=' + (par ? '0.04\\linewidth' : '0pt') + ',depois=18pt]');
    if (linha.figura) {
      const f = linha.figura;
      const imagem = imagemExportada(f);
      partes.push('\\begin{pranchacelula}[largura=' + (par ? '0.46' : '1') + '\\linewidth]{'
        + (par ? 6 : 12) + '}');
      if (imagem) partes.push('\\begin{center}\\includegraphics[width=' + larguraDaFigura(f)
        + '\\linewidth]{' + imagem + '}\\end{center}');
      partes.push(contadorTeXDaFigura(f));
      const credito = creditoLinha(f).trim();
      const rotulo = 'Figura \\thefigure';
      const legenda = paraLaTeX(f.legendaFigura || '');
      if (credito === PADRAO_CREDITO) {
        partes.push(escuro
          ? '\\pranchacodLegenda{' + rotulo + '}{' + legenda + '}'
          : '\\sidecaption[' + rotulo + ']{' + legenda + '}');
      } else {
        partes.push('{\\justifying\\footnotesize\\color{' + (escuro ? 'pcmuted' : 'notegray')
          + '}\\noindent\\textbf{\\textit{\\uline{' + rotulo + '}}}'
          + (credito ? ' -- ' + paraLaTeX(credito) : '')
          + '\\par\\vspace{2pt}\\leftskip=\\captionlegendindent\\color{'
          + (escuro ? 'pctext' : 'notegray') + '}' + legenda + '\\par}');
      }
      partes.push('\\end{pranchacelula}');
    }
    if (linha.codigo) {
      const c = linha.codigo;
      partes.push('\\begin{pranchacelula}[largura=' + (par ? '0.50' : '1') + '\\linewidth]{'
        + (par ? 6 : 12) + '}');
      partes.push('\\begin{lstlisting}[style=' + (escuro ? 'pranchacode' : 'artbookcode')
        + (c.linguagem ? ',language=' + c.linguagem : '') + ']');
      partes.push(String(c.codigo || '').replace(/\t/g, '    ').replace(/\s+$/, ''));
      partes.push('\\end{lstlisting}', '\\vspace{\\pranchacodecaptionsep}', '\\refstepcounter{codigo}');
      const credito = String(c.creditoPrograma ?? PADRAO_CREDITO).trim();
      partes.push('{\\centering\\footnotesize\\color{' + (escuro ? 'pcmuted' : 'notegray')
        + '}\\textbf{\\textit{\\uline{Programa \\thecodigo}}}'
        + (credito ? ' -- ' + paraLaTeX(credito) : '') + '\\par}');
      partes.push('\\end{pranchacelula}');
    }
    partes.push('\\end{pranchalinha}');
  }
  partes.push('\\end{prancha}');
  return partes.join('\n');
}

/** O `.tex` de um modelo de grade: uma `pranchalinha` por linha do mockup.
 *  O `faixas` entra aqui com a grade que cresce (uma linha de 12 por figura). */
function toTeXDaGrade(b: BlocoComum, modelo: Modelo): string {
  const d: DadosPrancha = b.dados ?? {};
  const escuro = d.tema !== 'claro';
  const figuras = linhasComFigura(d);
  const recorte = recorteAtivo(d);
  // As linhas que REALMENTE saem (sem figura não há célula) — é o `n` do
  // cálculo da altura: as que sobram ficam de fora da conta.
  const linhas: Array<Array<{ span: number; linha: LinhaPrancha }>> = [];
  let k = 0;
  for (const spans of gradeDoModelo(modelo, figuras.length)) {
    const celulas: Array<{ span: number; linha: LinhaPrancha }> = [];
    for (const span of spans) {
      const linha = figuras[k];
      if (!linha) break;
      k += 1;
      celulas.push({ span, linha });
    }
    if (celulas.length) linhas.push(celulas);
  }
  const partes = ['\\begin{prancha}[' + opcoesTeXDaPrancha(d, escuro) + ']'];
  if (recorte) {
    partes.push(...medidasTeXDaGrade(d, escuro, linhas.length), ...tituloMedidoTeX(d));
  } else {
    const cabecalho = cabecalhoTeXDaPrancha(d, escuro);
    if (cabecalho) partes.push(cabecalho);
  }
  for (const celulas of linhas) {
    partes.push('\\begin{pranchalinha}' + (recorte ? '[altura=\\pranchagradealtura]' : ''));
    for (const { span, linha } of celulas) {
      partes.push('\\begin{pranchacelula}{' + span + '}',
        ...celulaTeXDaFigura(linha, recorte), '\\end{pranchacelula}');
    }
    partes.push('\\end{pranchalinha}');
  }
  partes.push('\\end{prancha}');
  return partes.join('\n');
}

/**
 * O `.tex` de um modelo de colunas — as figuras empilhadas dentro de cada
 * coluna, sem alinhar as linhas entre elas (é o que o mosaico precisa e a grade
 * de linhas do `.cls` não sabe fazer sozinha).
 *
 * Sem recorte, as colunas são `minipage` lado a lado (a altura vem do conteúdo).
 * Com recorte, cada coluna é uma CÉLULA da classe com um `\vbox to` da altura da
 * mancha: o `to` é o que fixa a altura da coluna — empilhar com `\par\vspace`
 * solto somava 1pt por figura e estourava a página (medido no PDF).
 */
function toTeXDaColunas(b: BlocoComum, modelo: Modelo): string {
  const d: DadosPrancha = b.dados ?? {};
  const escuro = d.tema !== 'claro';
  const colunas = repartirEmColunas(linhasComFigura(d), modelo) as LinhaPrancha[][];
  const recorte = recorteAtivo(d);
  const partes = ['\\begin{prancha}[' + opcoesTeXDaPrancha(d, escuro) + ']'];
  if (recorte) {
    partes.push(...medidasTeXDaGrade(d, escuro), ...tituloMedidoTeX(d));
    partes.push('\\begin{pranchalinha}');
    colunas.forEach((linhas, i) => {
      partes.push('\\begin{pranchacelula}{' + modelo.colunas?.[i] + '}');
      partes.push(...celulaTeXDaColunaRecortada(linhas, vaoDaPrancha(d, modelo)));
      partes.push('\\end{pranchacelula}');
    });
    partes.push('\\end{pranchalinha}', '\\end{prancha}');
    return partes.join('\n');
  }
  const cabecalho = cabecalhoTeXDaPrancha(d, escuro);
  if (cabecalho) partes.push(cabecalho);
  partes.push('\\begin{pranchalinha}', '\\begin{pranchacelula}{12}', '\\noindent');
  // 1,5% da mancha fica para o vão entre as colunas (o `\hfill`).
  const minipaginas = colunas.map((linhas, i) => {
    const fracao = ((modelo.colunas?.[i] ?? 0) / 12 - 0.015).toFixed(3);
    const dentro = linhas.map((linha, j) => (j ? '\\par\\vspace{' + vaoDaPrancha(d, modelo) + '}\n' : '')
      + celulaTeXDaFigura(linha).join('\n')).join('\n');
    return '\\begin{minipage}[t]{' + fracao + '\\linewidth}\n' + dentro + '\n\\end{minipage}';
  });
  partes.push(minipaginas.join('\\hfill\n'));
  partes.push('\\end{pranchacelula}', '\\end{pranchalinha}', '\\end{prancha}');
  return partes.join('\n');
}

/** Uma coluna do mockup com recorte: as figuras empilhadas num `\vbox to`. */
function celulaTeXDaColunaRecortada(linhas: LinhaPrancha[], vao: string): string[] {
  const partes: string[] = [];
  if (!linhas.length) return partes;
  const k = linhas.length;
  partes.push('\\setlength{\\pranchagradealtura}{\\dimexpr(\\pranchagradebase-'
    + k + vaoComoFator(vao) + ')/' + k + '\\relax}');
  partes.push('\\vbox to\\pranchacolunaaltura{%');
  linhas.forEach((linha, j) => {
    if (j) partes.push('\\vskip' + vao);
    partes.push('\\hbox{' + celulaTeXDaFigura(linha, true).join('') + '}%');
  });
  partes.push('\\vss}%');
  return partes;
}

/**
 * O `.tex` da figura na dobra: DUAS páginas, a ímpar com a metade esquerda da
 * imagem e a par com a direita.
 *
 * O recorte é `graphicx` puro: a imagem entra com `width=\linewidth` e o
 * `trim`+`clip` tira a metade que não é daquela página. O `trim` é medido em
 * unidades NATIVAS da imagem (bp), então a metade sai da largura natural, que o
 * `\settowidth` mede — compilado e conferido no PDF: as duas metades saem
 * exatas, sem sobra nem repetição na dobra.
 */
function toTeXDaDobra(b: BlocoComum): string {
  const d: DadosPrancha = b.dados ?? {};
  const escuro = d.tema !== 'claro';
  const figura = linhasComFigura(d)[0]?.figura;
  const imagem = imagemExportada(figura);
  const metade = '\\the\\pranchadobrameia\\space';
  const recorte = (trim: string): string => '\\begingroup\\edef\\pranchadobrafatiado{\\noexpand\\includegraphics'
    + '[width=\\linewidth, trim=' + trim + ', clip]{' + imagem + '}}\\pranchadobrafatiado\\endgroup';
  const partes: string[] = [];
  if (imagem) {
    // Uma medida só, compartilhada pelas duas páginas (a guarda evita
    // redefinir o comprimento quando há mais de uma prancha na dobra).
    partes.push('\\ifdefined\\pranchadobrameia\\else\\newlength{\\pranchadobrameia}\\fi',
      '\\settowidth{\\pranchadobrameia}{\\includegraphics{' + imagem + '}}',
      '\\setlength{\\pranchadobrameia}{0.5\\pranchadobrameia}');
  }
  for (const lado of ['esquerda', 'direita']) {
    const corpo = ['\\begin{prancha}[' + opcoesTeXDaPrancha(d, escuro, { semEntrelinhaFinal: true }) + ']'];
    if (lado === 'esquerda') {
      const cabecalho = cabecalhoTeXDaPrancha(d, escuro);
      if (cabecalho) corpo.push(cabecalho);
    }
    corpo.push('\\begin{pranchalinha}', '\\begin{pranchacelula}{12}');
    if (imagem) {
      corpo.push(lado === 'esquerda'
        ? recorte('0pt 0pt ' + metade + ' 0pt')     // tira a metade direita
        : recorte(metade + ' 0pt 0pt 0pt'));        // tira a metade esquerda
    }
    if (lado === 'esquerda') corpo.push(contadorTeXDaFigura(figura));
    corpo.push('\\end{pranchacelula}', '\\end{pranchalinha}', '\\end{prancha}');
    partes.push(corpo.join('\n'));
  }
  return partes.join('\n');
}

export function toTeXDaPrancha(b: BlocoComum): string {
  const modelo = modeloPorId(b.dados?.modelo);
  if (['grade', 'faixas'].includes(modelo.tipo)) return toTeXDaGrade(b, modelo);
  if (modelo.tipo === 'colunas') return toTeXDaColunas(b, modelo);
  if (modelo.tipo === 'dobra') return toTeXDaDobra(b);
  return toTeXDaLivre(b);
}
