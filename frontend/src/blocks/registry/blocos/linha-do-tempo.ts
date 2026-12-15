import { COLUNA } from '../../../constants.ts';
import { paraLaTeX } from '../../../inline.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { modeloLinhaDoTempo, type EventoDaLinha, type ModeloLinhaDoTempo } from '../../linha-do-tempo.mts';
import { attr, comMarcas, esc, editavel, CAMPO_ETIQUETA, type DefinicaoBloco } from '../comum.ts';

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
    partes.push(`<g class="lt-evento${evento.marco ? ' lt-evento-marco' : ''}">`
      + `<title>${esc(evento.rotulo)}${evento.data ? ` — ${esc(evento.data)}` : ''}</title>`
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

function desenhoVertical(modelo: ModeloLinhaDoTempo): string {
  const total = modelo.eventos.length;
  const altura = 14 + (total - 1) * 15 + 12;
  const topo = 8;
  // A reta termina ABAIXO do último evento, com a ponta de seta livre do círculo preenchido.
  const util = altura - topo - 18;
  const x = 12;
  const partes: string[] = [];
  partes.push(`<path class="lt-eixo" d="M${x} ${topo} V${altura - 8}"/>`);
  partes.push(`<path class="lt-seta" d="M${x - 2.6} ${altura - 12.5} L${x} ${altura - 8} L${x + 2.6} ${altura - 12.5}"/>`);
  modelo.eventos.forEach((evento) => {
    const y = topo + evento.posicao * util;
    partes.push(`<g class="lt-evento${evento.marco ? ' lt-evento-marco' : ''}">`
      + `<title>${esc(evento.rotulo)}${evento.data ? ` — ${esc(evento.data)}` : ''}</title>`
      + `<line class="lt-traco" x1="${x - 2.2}" y1="${y.toFixed(2)}" x2="${x + 2.2}" y2="${y.toFixed(2)}"/>`
      + marcaDoEvento(evento, x, Number(y.toFixed(2)))
      + `<text class="lt-rotulo" x="${x + 6}" y="${(y + 1).toFixed(2)}">${esc(evento.rotulo)}</text>`
      + (modelo.mostrarDatas && evento.data
        ? `<text class="lt-data" x="${x + 6}" y="${(y + 5.2).toFixed(2)}">${esc(evento.data)}</text>`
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

/**
 * A barra de edição e a lista de eventos — o "editor visual" da figura.
 *
 * NÃO entra na folha: ela vive num CARD FLUTUANTE (ver `ui/linha-tempo-painel.ts`),
 * porque a barra e a lista ocupavam o espaço do texto enquanto se editava. A
 * folha mostra só o desenho e a legenda — igual à impressão.
 */
export function htmlDasFerramentas(b: { id?: string; dados?: Record<string, unknown> }, modelo: ModeloLinhaDoTempo): string {
  const proporcional = modelo.escala === 'proporcional';
  const vertical = modelo.orientacao === 'vertical';
  const linhas = modelo.eventos.map((evento, indice) => {
    const ultimo = indice === modelo.eventos.length - 1;
    return `<li class="lt-linha" data-lt-indice="${indice}">`
      + `<span class="lt-rotulo-campo"${editavel(b, 'eventos')} data-evento-rotulo="${indice}" contenteditable="true" spellcheck="false"`
      + ` role="textbox" aria-label="Rótulo do evento ${indice + 1}" title="Clique para editar o rótulo">${esc(evento.rotulo)}</span>`
      + `<textarea class="lt-data-campo" rows="1" data-lt-data="${indice}" aria-label="Data do evento ${indice + 1}" placeholder="Data ou horário">${esc(evento.data)}</textarea>`
      + `<span class="lt-acoes" role="group" aria-label="Organizar evento ${indice + 1}">`
      + `<button type="button" data-lt-act="marco" data-lt-indice="${indice}" aria-pressed="${evento.marco}" title="Marcar como marco (círculo preenchido)" aria-label="Marcar evento como marco"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4" fill="currentColor"/></svg></button>`
      + `<button type="button" data-lt-act="subir" data-lt-indice="${indice}" aria-label="Mover evento para cima"${indice === 0 ? ' disabled' : ''}>↑</button>`
      + `<button type="button" data-lt-act="descer" data-lt-indice="${indice}" aria-label="Mover evento para baixo"${ultimo ? ' disabled' : ''}>↓</button>`
      + `<button type="button" data-lt-act="remover" data-lt-indice="${indice}" aria-label="Remover evento"${modelo.eventos.length <= 2 ? ' disabled' : ''}>×</button>`
      + '</span></li>';
  }).join('');
  // `data-id` na RAIZ: os botões do card ficam fora do papel, e é este atributo
  // que diz a que bloco eles pertencem (`el.closest('[data-id]')`).
  return `<div class="lt-ferramentas" contenteditable="false" data-id="${esc(b.id ?? '')}">`
    + '<div class="lt-barra" role="group" aria-label="Editar linha do tempo">'
    + `<button type="button" data-lt-act="escala" aria-pressed="${proporcional}" title="Posicionar pelas datas, reservando espaço para leitura, ou pela ordem da lista">${proporcional ? 'Pelas datas' : 'Sequência'}</button>`
    + `<button type="button" data-lt-act="orientacao" aria-pressed="${vertical}" title="Reta na horizontal ou na vertical">${vertical ? 'Vertical' : 'Horizontal'}</button>`
    + `<button type="button" data-lt-act="datas" aria-pressed="${modelo.mostrarDatas}" title="Mostrar as datas sob os rótulos">Datas</button>`
    + '<button type="button" class="lt-adicionar" data-lt-act="adicionar">+ Evento</button>'
    + '</div>'
    + `<ul class="lt-lista" aria-label="Eventos da linha do tempo">${linhas}</ul>`
    + '</div>';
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
      key: 'orientacao', label: 'Orientação', tipo: 'escolha',
      opcoes: [['horizontal', 'Horizontal'], ['vertical', 'Vertical']],
    },
    { key: 'mostrarDatas', label: 'Mostrar as datas', tipo: 'alternancia' },
    { key: 'titulo', label: 'Título', tipo: 'texto', inline: true },
    { key: 'legenda', label: 'Legenda', tipo: 'texto', inline: true },
    { key: 'credito', label: 'Crédito', tipo: 'texto', inline: true },
    CAMPO_ETIQUETA,
    { key: 'descricao', label: 'Descrição acessível', tipo: 'area', dica: 'Vazio usa a lista de eventos.' },
  ],
  dicaInline: 'Clique no rótulo para editar. Use a barra para acrescentar, mover, marcar como marco e trocar a escala.',
  fatias: (b, ctx) => {
    const modelo = modeloLinhaDoTempo(b.dados ?? {});
    const rotulo = ctx.numeros?.get(b.id) ?? 'Figura';
    const titulo = String(b.dados?.titulo || '').trim();
    const legenda = String(b.dados?.legenda || '').trim();
    const credito = String(b.dados?.credito || '').trim();
    const aviso = modelo.aviso ? `<p class="lt-aviso" role="status">${esc(modelo.aviso)}</p>` : '';
    const corpo = modelo.erro
      ? `<p class="lt-erro" role="alert">${esc(modelo.erro)}</p>`
      : (modelo.orientacao === 'vertical' ? desenhoVertical(modelo) : desenhoHorizontal(modelo));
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
    const corpo = modelo.orientacao === 'vertical'
      ? tikzVertical(modelo)
      : tikzHorizontal(modelo);
    const aviso = modelo.aviso ? `\\par{\\footnotesize\\color{notegray}${paraLaTeX(modelo.aviso)}}` : '';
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
  const linhas: string[] = ['\\begin{tikzpicture}[x=1mm,y=1mm]'];
  linhasHorizontais(modelo).forEach((linha, indiceLinha) => {
  const y = -indiceLinha * 23;
  const continua = indiceLinha < linhasHorizontais(modelo).length - 1;
  linhas.push(`  \\draw[${continua ? '' : '-{Latex[length=2mm]},'}line width=.35pt] (0,${y}) -- (${util},${y});`);
  linha.eventos.forEach((evento) => {
    const x = evento.posicao * util;
    const acima = evento.acima;
    const rotulo = `\\node[${acima ? 'above' : 'below'}=${modelo.mostrarDatas && evento.data ? '8mm' : '2.5mm'},`
      + 'align=center,text width=20mm,font=\\footnotesize,inner sep=1pt]';
    const data = modelo.mostrarDatas && evento.data
      ? `\\node[${acima ? 'above' : 'below'}=1.2mm,font=\\scriptsize,text=black!55] at (${x.toFixed(2)},${y}) {${paraLaTeX(evento.data)}};`
      : '';
    const marca = evento.marco
      ? `\\fill[black] (${x.toFixed(2)},${y}) circle (1.15);`
      : `\\draw[fill=white,line width=.5pt] (${x.toFixed(2)},${y}) circle (1.15);`;
    linhas.push(`  \\draw[line width=.5pt] (${x.toFixed(2)},${y - 1.1}) -- (${x.toFixed(2)},${y + 1.1});`);
    linhas.push(`  ${marca}`);
    linhas.push(`  ${rotulo} at (${x.toFixed(2)},${y}) {${paraLaTeX(evento.rotulo)}};`);
    if (data) linhas.push(`  ${data}`);
  });
  if (continua) {
    linhas.push('  % continuação alinhada à reta');
    for (const deslocamento of [3,5,7]) {
      linhas.push(`  \\fill (${util + deslocamento},${y}) circle (0.4);`);
    }
  }
  });
  linhas.push('\\end{tikzpicture}');
  return linhas.join('\n  ');
}

function tikzVertical(modelo: ModeloLinhaDoTempo): string {
  const util = 46;
  const x = 0;
  const linhas: string[] = ['\\begin{tikzpicture}[x=1mm,y=1mm]'];
  linhas.push(`  \\draw[-{Latex[length=2mm]},line width=.35pt] (${x},0) -- (${x},${-util});`);
  modelo.eventos.forEach((evento) => {
    const y = -evento.posicao * util;
    const marca = evento.marco
      ? `\\fill[black] (${x},${y.toFixed(2)}) circle (1.15);`
      : `\\draw[fill=white,line width=.5pt] (${x},${y.toFixed(2)}) circle (1.15);`;
    linhas.push(`  \\draw[line width=.5pt] (${x - 1.1},${y.toFixed(2)}) -- (${x + 1.1},${y.toFixed(2)});`);
    linhas.push(`  ${marca}`);
    linhas.push(`  \\node[anchor=west,font=\\footnotesize,align=left,text width=44mm,inner sep=1pt] at (${x + 3},${y.toFixed(2)}) {${paraLaTeX(evento.rotulo)}};`);
    if (modelo.mostrarDatas && evento.data) {
      linhas.push(`  \\node[anchor=north west,font=\\scriptsize,text=black!55,inner sep=1pt] at (${x + 3},${(y - 1.6).toFixed(2)}) {${paraLaTeX(evento.data)}};`);
    }
  });
  linhas.push('\\end{tikzpicture}'.replace('tikzpicture', 'tikzpicture'));
  return linhas.join('\n  ');
}
