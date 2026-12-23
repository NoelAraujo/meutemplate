import { COLUNA } from '../../../constants.ts';
import { paraLaTeX } from '../../../inline.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { modeloLinhaDoTempo, type EventoDaLinha, type ModeloLinhaDoTempo } from '../../linha-do-tempo.mts';
import { attr, comMarcas, esc, CAMPO_ETIQUETA, type DefinicaoBloco } from '../comum.ts';

// ============================================================================
// O desenho. As medidas são as do viewBox (1 unidade ≈ 1 mm na largura da
// coluna), e o MESMO modelo alimenta o TikZ — a folha e o PDF não divergem.
//
// Aparência: reta fina com ponta de seta, traço curto em cada evento, ponto com
// anel branco (lê em preto e branco) e LOSANGO para os marcos (entrega, defesa,
// publicação). Os rótulos alternam acima/abaixo para não se sobreporem.
// ============================================================================
const MARGEM = 16;
const ALTURA_HORIZONTAL = 46;
const PASSO_HORIZONTAL = 34;
const EIXO_Y = 23;

/** Quebra o rótulo em até duas linhas, pelo espaço que o slot oferece. */
export function quebrarRotulo(texto: string, larguraSlot: number): string[] {
  const limite = Math.max(6, Math.floor(larguraSlot / 1.9));
  const palavras = String(texto ?? '').split(/\s+/u).filter(Boolean);
  if (!palavras.length) return [''];
  const linhas: string[] = [];
  let atual = '';
  for (const palavra of palavras) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (tentativa.length <= limite || !atual) atual = tentativa;
    else { linhas.push(atual); atual = palavra; }
    if (linhas.length === 2) break;
  }
  if (linhas.length < 2 && atual) linhas.push(atual);
  // Se sobrou texto, a última linha recebe reticências (o texto completo fica no
  // `<title>` do grupo, que é o que o leitor de tela lê).
  const usado = linhas.join(' ');
  if (usado.length < String(texto).trim().length && linhas.length) {
    linhas[linhas.length - 1] = `${linhas[linhas.length - 1].slice(0, Math.max(1, limite - 1))}…`;
  }
  return linhas.slice(0, 2);
}

function marcaDoEvento(evento: EventoDaLinha, x: number, y: number): string {
  if (evento.marco) {
    return `<circle class="lt-marco" cx="${x}" cy="${y}" r="2.6"/>`;
  }
  return `<circle class="lt-ponto" cx="${x}" cy="${y}" r="2.6"/>`;
}

/**
 * A reta na horizontal.
 *
 * Geometria: os eventos ficam entre `MARGEM` e `largura - MARGEM`, para o
 * primeiro e o último rótulo caberem sem sair da figura. A DATA fica sempre do
 * lado do rótulo, mas mais perto da reta (é a "legenda do traço"); o RÓTULO vai
 * mais para fora. Assim rótulo e data nunca se sobrepõem — e os vizinhos
 * alternam de lado, o que abre espaço quando há muitos eventos na coluna.
 */
/** Até quatro eventos por linha; a próxima linha continua da esquerda. */
function linhasHorizontais(modelo: ModeloLinhaDoTempo): ModeloLinhaDoTempo[] {
  if (modelo.eventos.length <= 4) return [modelo];
  const quantidade = Math.ceil(modelo.eventos.length / 4);
  const porLinha = Math.ceil(modelo.eventos.length / quantidade);
  const eventos = modelo.escala === 'proporcional'
    ? [...modelo.eventos].sort((a,b) => a.posicao - b.posicao) : modelo.eventos;
  const linhas: ModeloLinhaDoTempo[] = [];
  for (let inicio = 0; inicio < eventos.length; inicio += porLinha) {
    const grupo = eventos.slice(inicio, inicio + porLinha);
    linhas.push({ ...modelo, eventos: grupo.map((evento, indice) => ({
      ...evento, posicao: grupo.length === 1 ? 0.5 : indice / (grupo.length - 1),
      acima: indice % 2 === 1,
    })) });
  }
  return linhas;
}

function desenhoHorizontal(modelo: ModeloLinhaDoTempo): string {
  const linhas = linhasHorizontais(modelo);
  const conteudo = linhas.map((linha, indice) => `<g data-lt-linha="${indice + 1}" transform="translate(0 ${indice * PASSO_HORIZONTAL})">`
    + desenhoHorizontalLinha(linha, indice < linhas.length - 1)
    + '</g>').join('');
  return `<svg class="lt-svg" viewBox="0 0 160 ${ALTURA_HORIZONTAL + PASSO_HORIZONTAL * (linhas.length - 1)}" role="img"`
    + ` aria-label="${esc(descricao(modelo))}" preserveAspectRatio="xMidYMid meet">`
    + `<desc>${esc(descricao(modelo))}</desc>${conteudo}</svg>`;
}

function desenhoHorizontalLinha(modelo: ModeloLinhaDoTempo, continua = false): string {
  const total = modelo.eventos.length;
  const largura = 160;
  const util = largura - MARGEM * 2;
  const larguraSlot = util / Math.max(1, total - 1);
  const partes: string[] = [];
  // A reta passa um pouco do ÚLTIMO evento e termina na ponta de seta: com o
  // círculo preenchido do marco em cima do evento, a seta não pode encostar nele.
  const fimDaReta = largura - 4;
  partes.push(`<path class="lt-eixo" d="M${MARGEM - 6} ${EIXO_Y} H${fimDaReta - 4}"/>`);
  partes.push(continua
    ? `<g data-lt-continuacao="true" role="img" aria-label="Continua na próxima linha">${[154,156,158].map(x => `<circle cx="${x}" cy="${EIXO_Y}" r="0.4" fill="currentColor"/>`).join('')}</g>`
    : `<path class="lt-seta" d="M${fimDaReta - 4.5} ${EIXO_Y - 2.6} L${fimDaReta} ${EIXO_Y} L${fimDaReta - 4.5} ${EIXO_Y + 2.6}"/>`);
  modelo.eventos.forEach((evento, indice) => {
    const x = MARGEM + evento.posicao * util;
    const acima = evento.acima;
    const linhas = quebrarRotulo(evento.rotulo, larguraSlot);
    // Rótulo mais longe da reta; a data entre ele e o traço.
    const yPrimeiraLinha = acima
      ? EIXO_Y - 6 - (linhas.length - 1) * 3.6
      : EIXO_Y + 9.4;
    const yData = acima ? EIXO_Y - 3.4 : EIXO_Y + 5.4;
    // O primeiro e o último rótulo ancoram na borda para não sair da figura.
    const ancora = indice === 0 ? 'start' : indice === total - 1 ? 'end' : 'middle';
    const ajuste = ancora === 'start' ? 1.5 : ancora === 'end' ? -1.5 : 0;
    const texto = linhas.map((linha, ordem) =>
      `<tspan x="${(x + ajuste).toFixed(2)}" y="${(yPrimeiraLinha + ordem * 3.6).toFixed(2)}">${esc(linha)}</tspan>`).join('');
    const larguraAlvo = Math.min(larguraSlot, 40);
    const xAlvo = ancora === 'start' ? x - 4 : ancora === 'end' ? x + 4 - larguraAlvo : x - larguraAlvo / 2;
    partes.push(abrirEvento(evento, xAlvo, acima ? EIXO_Y - 14 : EIXO_Y - 4, larguraAlvo, 18)
      + `<line class="lt-traco" x1="${x.toFixed(2)}" y1="${EIXO_Y - 2.4}" x2="${x.toFixed(2)}" y2="${EIXO_Y + 2.4}"/>`
      + marcaDoEvento(evento, Number(x.toFixed(2)), EIXO_Y)
      + `<text class="lt-rotulo" text-anchor="${ancora}">${texto}</text>`
      + (modelo.mostrarDatas && evento.data
        ? `<text class="lt-data" x="${(x + ajuste).toFixed(2)}" y="${yData.toFixed(2)}" text-anchor="${ancora}">${esc(evento.data)}</text>`
        : '')
      + '</g>');
  });
  return partes.join('');
}

/** Abre o grupo do evento. O retângulo invisível é a área de clique, que leva
 * ao evento no painel (`ui/linha-tempo-painel.ts`). */
function abrirEvento(evento: EventoDaLinha, x: number, y: number, largura: number, altura: number): string {
  return `<g class="lt-evento${evento.marco ? ' lt-evento-marco' : ''}" data-lt-evento="${evento.indice}">`
    + `<title>${esc(evento.rotulo)}${evento.data ? ` — ${esc(evento.data)}` : ''}</title>`
    + `<rect class="lt-alvo" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${largura.toFixed(2)}" height="${altura}" rx="1.5" fill="none" pointer-events="all"/>`;
}

/** A reta para baixo. Com as datas à esquerda, elas ganham uma coluna própria. */
function desenhoVertical(modelo: ModeloLinhaDoTempo): string {
  const total = modelo.eventos.length;
  const datasAEsquerda = modelo.orientacao === 'datas-a-esquerda' && modelo.mostrarDatas;
  const topo = 8;
  const util = (total - 1) * (modelo.orientacao === 'datas-a-esquerda' ? 13 : 15);
  // A reta termina ABAIXO do último evento, com a ponta de seta livre do círculo preenchido.
  const altura = topo + util + 18;
  const maiorData = Math.max(0, ...modelo.eventos.map((evento) => evento.data.length));
  const x = datasAEsquerda ? Math.min(50, Math.max(16, Math.ceil(maiorData * 1.65) + 7)) : 12;
  const partes: string[] = [];
  partes.push(`<path class="lt-eixo" d="M${x} ${topo} V${altura - 8}"/>`);
  partes.push(`<path class="lt-seta" d="M${x - 2.6} ${altura - 12.5} L${x} ${altura - 8} L${x + 2.6} ${altura - 12.5}"/>`);
  modelo.eventos.forEach((evento) => {
    const y = topo + evento.posicao * util;
    const temData = modelo.mostrarDatas && !!evento.data;
    const linhas = modelo.orientacao === 'datas-a-esquerda' ? quebrarRotulo(evento.rotulo, 114 - x) : [evento.rotulo];
    const yRotulo = datasAEsquerda || !temData ? y + 1.3 - (linhas.length - 1) * 1.9 : y + 1;
    const rotulo = linhas.length === 1
      ? `<text class="lt-rotulo" x="${x + 6}" y="${yRotulo.toFixed(2)}">${esc(linhas[0])}</text>`
      : `<text class="lt-rotulo">${linhas.map((linha, ordem) => `<tspan x="${x + 6}" y="${(yRotulo + ordem * 3.8).toFixed(2)}">${esc(linha)}</tspan>`).join('')}</text>`;
    partes.push(abrirEvento(evento, 0, y - 4, 120, temData && !datasAEsquerda ? 10.4 : 8)
      + `<line class="lt-traco" x1="${x - 2.2}" y1="${y.toFixed(2)}" x2="${x + 2.2}" y2="${y.toFixed(2)}"/>`
      + marcaDoEvento(evento, x, Number(y.toFixed(2)))
      + rotulo
      + (temData
        ? (datasAEsquerda
          ? `<text class="lt-data" x="${x - 5}" y="${(y + 1.1).toFixed(2)}" text-anchor="end">${esc(evento.data)}</text>`
          : `<text class="lt-data" x="${x + 6}" y="${(y + 5.2).toFixed(2)}">${esc(evento.data)}</text>`)
        : '')
      + '</g>');
  });
  return `<svg class="lt-svg lt-vertical" viewBox="0 0 120 ${altura}" role="img"`
    + ` aria-label="${esc(descricao(modelo))}" preserveAspectRatio="xMidYMid meet">`
    + `<desc>${esc(descricao(modelo))}</desc>${partes.join('')}</svg>`;
}

function descricao(modelo: ModeloLinhaDoTempo): string {
  const nomes = modelo.eventos.map((evento) => (evento.data ? `${evento.rotulo} (${evento.data})` : evento.rotulo));
  return `Linha do tempo com ${nomes.length} eventos: ${nomes.join('; ')}.`;
}

export const linhaDoTempo: DefinicaoBloco = {
  label: 'Linha do tempo', categoria: 'ilustracao', colunaPadrao: COLUNA.TEXTO, trocaColuna: true,
  defaults: defaultsDoTipo('linha-do-tempo'), espacos: { antes: 10, depois: 10 }, precisaDepois: 4,
  fields: [
    {
      key: 'eventos', label: 'Eventos', tipo: 'area',
      dica: 'Um evento por linha: Rótulo | data | marco. O "marco" é opcional e desenha o círculo preenchido. '
        + 'A posição segue a ordem; com a escala proporcional, o ano da data decide o lugar.',
    },
    {
      key: 'escala', label: 'Escala', tipo: 'escolha',
      opcoes: [['sequencia', 'Sequência (ordem)'], ['proporcional', 'Datas com espaçamento legível']],
    },
    {
      key: 'orientacao', label: 'Desenho', tipo: 'escolha',
      opcoes: [['horizontal', 'Horizontal'], ['vertical', 'Vertical'], ['datas-a-esquerda', 'Vertical, com as datas à esquerda']],
    },
    { key: 'mostrarDatas', label: 'Mostrar as datas', tipo: 'alternancia' },
    { key: 'ocultarAviso', label: 'Não imprimir o aviso de espaçamento', tipo: 'alternancia',
      dica: 'O aviso “Espaçamento ilustrativo” sai na figura quando as distâncias não seguem exatamente as datas.' },
    { key: 'titulo', label: 'Título', tipo: 'texto', inline: true },
    { key: 'legenda', label: 'Legenda', tipo: 'texto', inline: true },
    { key: 'credito', label: 'Crédito', tipo: 'texto', inline: true },
    CAMPO_ETIQUETA,
    { key: 'descricao', label: 'Descrição acessível', tipo: 'area', dica: 'Vazio usa a lista de eventos.' },
  ],
  dicaInline: 'Clique num evento da figura para editar no painel ao lado.',
  fatias: (b, ctx) => {
    const modelo = modeloLinhaDoTempo(b.dados ?? {});
    const rotulo = ctx.numeros?.get(b.id) ?? 'Figura';
    const titulo = String(b.dados?.titulo || '').trim();
    const legenda = String(b.dados?.legenda || '').trim();
    const credito = String(b.dados?.credito || '').trim();
    const aviso = modelo.avisoNaFigura ? `<p class="lt-aviso" role="status">${esc(modelo.avisoNaFigura)}</p>` : '';
    const corpo = modelo.erro
      ? `<p class="lt-erro" role="alert">${esc(modelo.erro)}</p>`
      : (modelo.orientacao === 'horizontal' ? desenhoHorizontal(modelo) : desenhoVertical(modelo));
    const html = `<figure class="linha-do-tempo"${attr(b, linhaDoTempo)}>`
      + (titulo ? `<strong class="lt-titulo">${esc(titulo)}</strong>` : '')
      + corpo
      + aviso
      // Legenda e crédito são texto marcado: `\citeonline{}` vira a citação.
      + `<figcaption>${esc(rotulo)}: ${comMarcas({ texto: legenda, ctx, bloco: b, campo: 'legenda' })}`
      + (credito ? ` <span class="lt-credito">— ${comMarcas({ texto: credito, ctx, bloco: b, campo: 'credito' })}</span>` : '')
      + '</figcaption></figure>';
    return [{ tipo: 'linha-do-tempo', id: b.id, nome: 'Linha do tempo', html, notas: [], fatiar: null }];
  },
  toTeX: (b, ctx = {}) => {
    const modelo = modeloLinhaDoTempo(b.dados ?? {});
    const etiqueta = String(b.dados?.etiqueta || '').trim();
    const legenda = paraLaTeX(String(b.dados?.legenda || ''));
    const titulo = paraLaTeX(String(b.dados?.titulo || ''));
    const credito = String(b.dados?.credito || '').trim();
    if (modelo.erro) return `\\par\\noindent\\textbf{Linha do tempo não gerada: ${paraLaTeX(modelo.erro)}}\\par\n`;
    const numero = '\\refstepcounter{figure}' + (etiqueta ? `\\label{${etiqueta}}` : '');
    const corpo = modelo.orientacao === 'horizontal'
      ? tikzHorizontal(modelo)
      : tikzVertical(modelo);
    const aviso = modelo.avisoNaFigura ? `\\par{\\footnotesize\\color{notegray}${paraLaTeX(modelo.avisoNaFigura)}}` : '';
    return '\\begin{sidefigure}\n'
      + `  ${numero}\n`
      + '  \\begin{center}\n'
      + `  ${corpo}\n`
      + '  \\end{center}\n'
      // Sem redefinir o crédito, o `.cls` imprimiria "Autoria Própria".
      + (credito ? `  \\renewcommand{\\sidecaptioncredit}{${paraLaTeX(credito)}}\n` : '')
      + `  \\sidecaption[Figura \\thefigure]{${legenda || titulo}}\n`
      + `${aviso}\n`
      + '\\end{sidefigure}';
  },
  resumo: (b) => `${modeloLinhaDoTempo(b.dados ?? {}).eventos.length} eventos`,
};

function tikzHorizontal(modelo: ModeloLinhaDoTempo): string {
  const util = 150;
  // `x` é fração da coluna: em milímetros fixos o último evento saía da página.
  // Os 26 mm são a metade dos rótulos das pontas; por isso os raios levam `mm`.
  const linhas: string[] = [`\\begin{tikzpicture}[x=\\dimexpr(\\linewidth-26mm)/${util}\\relax,y=1mm]`];
  linhasHorizontais(modelo).forEach((linha, indiceLinha) => {
  const y = -indiceLinha * PASSO_HORIZONTAL;
  const continua = indiceLinha < linhasHorizontais(modelo).length - 1;
  linhas.push(`  \\draw[${continua ? '' : '-latex,'}line width=.35pt] (0,${y}) -- (${continua ? util : util + 11},${y});`);
  linha.eventos.forEach((evento) => {
    const x = evento.posicao * util;
    const acima = evento.acima;
    const rotulo = `\\node[${acima ? 'above' : 'below'}=${modelo.mostrarDatas && evento.data ? '8mm' : '2.5mm'},`
      + 'align=center,text width=25mm,font=\\footnotesize,inner sep=1pt]';
    const data = modelo.mostrarDatas && evento.data
      ? `\\node[${acima ? 'above' : 'below'}=1.2mm,font=\\scriptsize,text=black!55] at (${x.toFixed(2)},${y}) {${paraLaTeX(evento.data)}};`
      : '';
    const marca = evento.marco
      ? `\\fill[black] (${x.toFixed(2)},${y}) circle (1.15mm);`
      : `\\draw[fill=white,line width=.5pt] (${x.toFixed(2)},${y}) circle (1.15mm);`;
    linhas.push(`  \\draw[line width=.5pt] (${x.toFixed(2)},${y - 1.1}) -- (${x.toFixed(2)},${y + 1.1});`);
    linhas.push(`  ${marca}`);
    linhas.push(`  ${rotulo} at (${x.toFixed(2)},${y}) {${paraLaTeX(evento.rotulo)}};`);
    if (data) linhas.push(`  ${data}`);
  });
  if (continua) {
    linhas.push('  % continuação alinhada à reta');
    for (const deslocamento of [3,5,7]) {
      linhas.push(`  \\fill (${util + deslocamento},${y}) circle (0.4mm);`);
    }
  }
  });
  linhas.push('\\end{tikzpicture}');
  return linhas.join('\n  ');
}

function tikzVertical(modelo: ModeloLinhaDoTempo): string {
  // O mesmo passo por evento que a folha usa (lá, 15 ou 13 unidades em 92 mm).
  const datasAEsquerda = modelo.orientacao === 'datas-a-esquerda' && modelo.mostrarDatas;
  const util = (modelo.eventos.length - 1) * (modelo.orientacao === 'datas-a-esquerda' ? 10 : 11.5);
  const linhas: string[] = ['\\begin{tikzpicture}[x=1mm,y=1mm]'];
  linhas.push(`  \\draw[-latex,line width=.35pt] (0,0) -- (0,${(-util - 7).toFixed(2)});`);
  modelo.eventos.forEach((evento) => {
    const y = -evento.posicao * util;
    const marca = evento.marco
      ? `\\fill[black] (0,${y.toFixed(2)}) circle (1.15);`
      : `\\draw[fill=white,line width=.5pt] (0,${y.toFixed(2)}) circle (1.15);`;
    linhas.push(`  \\draw[line width=.5pt] (-1.1,${y.toFixed(2)}) -- (1.1,${y.toFixed(2)});`);
    linhas.push(`  ${marca}`);
    // `-latex` é ponta do TikZ básico; `Latex` exigiria a biblioteca arrows.meta.
    const temData = modelo.mostrarDatas && !!evento.data;
    const rotulo = paraLaTeX(evento.rotulo);
    const estilo = 'font=\\footnotesize,align=left,text width=62mm,inner sep=1pt';
    if (temData && !datasAEsquerda) {
      // No mesmo nó, a data desce junto quando o rótulo ocupa mais de uma linha.
      linhas.push(`  \\node[anchor=north west,${estilo}] at (3,${(y + 1.9).toFixed(2)}) {${rotulo}\\\\{\\scriptsize\\color{black!55}${paraLaTeX(evento.data)}}};`);
      return;
    }
    linhas.push(`  \\node[anchor=west,${estilo}] at (3,${y.toFixed(2)}) {${rotulo}};`);
    if (temData) linhas.push(`  \\node[anchor=east,font=\\scriptsize,text=black!55,inner sep=1pt] at (-3,${y.toFixed(2)}) {${paraLaTeX(evento.data)}};`);
  });
  linhas.push('\\end{tikzpicture}');
  return linhas.join('\n  ');
}
