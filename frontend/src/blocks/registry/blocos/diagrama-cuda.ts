import { COLUNA } from '../../../constants.ts';
import { paraLaTeX } from '../../../inline.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { MEDIDAS_CUDA, desenhoCuda } from '../../cuda.mts';
import { attr, esc, CAMPO_ETIQUETA, type DefinicaoBloco } from '../comum.ts';
import { fonteTeX, identificacaoAcima, identificacaoTeX, perfilAbnt } from '../legenda-tex.ts';

const safe = (v: unknown) => esc(v);
function svgCuda(d: Record<string, unknown>) {
  const m = desenhoCuda(d);
  if (m.erro) return `<div class="cuda-aviso" role="status">${safe(m.erro)}</div>`;
  // Métricas vêm do modelo (`MEDIDAS_CUDA`): o limite de proporção e o desenho
  // não podem divergir quando o layout muda.
  const { celulaLargura: cw, celulaAltura: ch, vaoX: gapX, vaoY: gapY, topo: top,
    alturaFatiaExtra } = MEDIDAS_CUDA;
  const blockW = m.bloco[0] * cw, blockH = m.bloco[1] * ch;
  const planeH = m.grid[1] * (blockH + gapY) + alturaFatiaExtra;
  const width = m.grid[0] * (blockW + gapX) + gapX;
  const height = top + m.grid[2] * m.bloco[2] * planeH + 4;
  const blocks = new Map<string, { x:number; y:number; z:number; cells:typeof m.cells }>();
  for (const c of m.cells) {
    const key = c.block.join(','); const item = blocks.get(key) ?? { x:c.block[0], y:c.block[1], z:c.block[2], cells:[] };
    item.cells.push(c); blocks.set(key, item);
  }
  const rendered = [...blocks.values()].flatMap((block) => Array.from({ length:m.bloco[2] }, (_, tz) => {
    const zGlobal = block.z * m.bloco[2] + tz;
    const planeTop = top + zGlobal * planeH;
    const x0 = gapX + block.x * (blockW + gapX);
    const y0 = planeTop + 14 + block.y * (blockH + gapY);
    const blockIndex = [block.x, block.y, block.z].slice(0, m.dim).join(',');
    const header = `<text class="cuda-grupo" x="${x0}" y="${y0 - 3}">blockIdx=(${blockIndex})</text><rect class="cuda-moldura-bloco" x="${x0 - 2}" y="${y0}" width="${blockW + 4}" height="${blockH}"/>`;
    return header + block.cells.filter(c => c.local[2] === tz).map(c => {
    const x = x0 + c.local[0] * cw, y = y0 + c.local[1] * ch;
    const label = c.label.split('\n');
    const cls = `${c.valida ? 'cuda-valida' : 'cuda-invalida'}${c.destaque ? ' cuda-destaque' : ''}`;
    return `<g class="${cls}"><rect x="${x}" y="${y}" width="${cw}" height="${ch}"/><text x="${x + cw / 2}" y="${y + 13}" text-anchor="middle">${safe(label[0])}</text><text x="${x + cw / 2}" y="${y + 26}" text-anchor="middle">${safe(label[1] || '')}</text>${!c.valida ? `<text class="cuda-selo" x="${x + cw / 2}" y="${y + ch - 2}" text-anchor="middle">fora</text>` : ''}</g>`;
    }).join('');
  })).join('');
  const formula = m.dim === 1 ? 'i = blockIdx.x × blockDim.x + threadIdx.x'
    : 'linearização row-major: x varia primeiro; i = x + y·W + z·W·H';
  const fatiaLabels = m.dim === 3 ? Array.from({ length:m.grid[2] * m.bloco[2] }, (_, z) => `<text class="cuda-fatia" x="${gapX}" y="${top + z * planeH - 3}">Fatia z = ${z}</text>`).join('') : '';
  const validity = m.n === null ? '' : ` Regra: i < ${m.n}; células tracejadas não têm elemento válido.`;
  return `<svg class="cuda-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${safe(d.descricao || d.titulo || 'Diagrama CUDA')}"><title>${safe(d.titulo || 'Diagrama CUDA')}</title><desc>${safe(d.descricao || '')}. ${formula}.${validity} ${m.dim === 3 ? 'Fatias z identificadas.' : ''}</desc><text class="cuda-formula" x="${gapX}" y="12">${safe(formula)}</text>${fatiaLabels}${rendered}</svg>`;
}

export const diagramaCuda: DefinicaoBloco = {
  label: 'Diagrama CUDA', categoria: 'ilustracao', colunaPadrao: COLUNA.TEXTO, trocaColuna: true,
  defaults: defaultsDoTipo('diagrama-cuda'), espacos: { antes: 10, depois: 10 }, precisaDepois: 4,
  fields: [
    { key: 'dimGrid', label: 'Dimensão do grid', tipo: 'escolha', opcoes: ['1D','2D','3D'].map(x => [x,x]), dica: 'Eixos acima da dimensão escolhida devem valer 1.' },
    { key: 'dimBloco', label: 'Dimensão do bloco', tipo: 'escolha', opcoes: ['1D','2D','3D'].map(x => [x,x]), dica: 'Independente do grid; eixos adicionais podem valer 1.' },
    ...(['gridX','gridY','gridZ','blocoX','blocoY','blocoZ'] as const).map((key) => ({ key, label: ({gridX:'Blocos no eixo x',gridY:'Blocos no eixo y',gridZ:'Blocos no eixo z',blocoX:'Threads por bloco · x',blocoY:'Threads por bloco · y',blocoZ:'Threads por bloco · z'} as Record<string,string>)[key], tipo: 'texto', dica: 'Inteiro positivo; até 64 threads, 16 blocos e 8 células por eixo.' })),
    { key: 'modo', label: 'Exibir', tipo: 'escolha', opcoes: [['estrutura','Estrutura'],['indices','Índices'],['trabalho','Trabalho']] },
    { key: 'n', label: 'Tamanho n (regra i < n)', tipo: 'texto', dica: 'Vazio remove a regra de validade.' },
    { key: 'destaques', label: 'Destacar índices globais', tipo: 'texto', dica: 'Separe índices por vírgula.' },
    { key: 'rotuloTrabalho', label: 'Nome do elemento/tarefa', tipo: 'texto' },
    { key: 'titulo', label: 'Título', tipo: 'texto' }, { key: 'legenda', label: 'Legenda', tipo: 'area' },
    { key: 'credito', label: 'Crédito', tipo: 'texto' }, CAMPO_ETIQUETA, { key: 'descricao', label: 'Descrição acessível', tipo: 'area' },
  ],
  fatias: (b, ctx) => [{ tipo: 'diagrama-cuda', id: b.id, nome: 'Diagrama CUDA', html: `<figure class="diagrama-cuda"${attr(b, diagramaCuda)}>${String(b.dados?.titulo || '').trim() ? `<strong class="cuda-titulo">${safe(b.dados?.titulo)}</strong>` : ''}${svgCuda(b.dados ?? {})}<figcaption>${safe(ctx.numeros?.get(b.id) || 'Figura')}: ${safe(b.dados?.legenda || '')}${String(b.dados?.credito || '').trim() ? ` <span class="cuda-credito">— ${safe(b.dados?.credito)}</span>` : ''}</figcaption></figure>`, notas: [], fatiar: null }],
  toTeX: (b, ctx = {}) => {
    const d = b.dados ?? {}; const m = desenhoCuda(d);
    const legend = paraLaTeX(String(d.legenda ?? '')); const title = paraLaTeX(String(d.titulo ?? ''));
    const label = String(d.etiqueta ?? '').trim();
    if (m.erro) return `\\par\\noindent\\textbf{Diagrama CUDA não gerado: ${paraLaTeX(m.erro)}}\\par\n`;
    const { celulaLargura: cw, celulaAltura: ch, vaoX: gapX, vaoY: gapY, topo: top,
      alturaFatiaExtra } = MEDIDAS_CUDA;
    const planeH = m.grid[1] * (m.bloco[1] * ch + gapY) + alturaFatiaExtra;
    const frames = new Set<string>(); const frameNodes: string[] = [];
    const nodes = m.cells.map((c) => {
      const gx = c.global[0], gy = c.global[1], gz = c.global[2];
      const x = gapX + gx * cw, y = top + gz * planeH + 14 + gy * ch;
      const bx = c.block[0], by = c.block[1], bz = c.block[2];
      const fx = gapX + bx * (m.bloco[0] * cw + gapX);
      const fy = top + gz * planeH + 14 + by * (m.bloco[1] * ch + gapY);
      const frameKey = `${bx},${by},${gz}`;
      let frame = '';
      if (!frames.has(frameKey)) {
        frames.add(frameKey);
        const idx = [bx, by, bz].slice(0, m.dim).join(',');
        frameNodes.push(`\\node[anchor=north west,font=\\tiny] at (${fx},-${fy - 3}) {blockIdx=(${idx})};\\draw[dashed] (${fx},-${fy}) rectangle +(${m.bloco[0] * cw},-${m.bloco[1] * ch});`);
      }
      const txt = c.label.replace(/\n/g, ' / ');
      const fill = c.valida ? (c.destaque ? 'gray!25' : 'white') : 'gray!12';
      const style = `draw,fill=${fill},minimum width=${cw * .03}cm,minimum height=${ch * .03}cm,inner sep=1pt,align=center,font=\\tiny`;
      return `\\node[${style}] at (${x + cw / 2},-${y + ch / 2}) {\\shortstack{${paraLaTeX(txt)}${c.valida ? '' : `\\\\\\textit{sem elemento}`}}};`;
    }).join('\n');
    const formula = m.dim === 1 ? '$i=blockIdx.x\\,blockDim.x+threadIdx.x$' : 'Linearização row-major: x varia primeiro; $i=x+yW+zWH$.';
    const figureNum = '\\refstepcounter{figure}' + (label ? `\\label{${label}}` : '');
    const sliceHeadings = m.dim === 3 ? Array.from({length:m.grid[2] * m.bloco[2]}, (_,z) => `\\node[anchor=north west,font=\\scriptsize] at (${gapX},-${top + z * planeH - 3}) {Fatia z=${z}};`).join('\n') : '';
    const desenho = `\\begin{center}\\resizebox{\\linewidth}{!}{\\begin{tikzpicture}[x=.03cm,y=.03cm]\n${sliceHeadings}\n${nodes}\n${frameNodes.join('\n')}\n\\end{tikzpicture}}\\end{center}\n`;
    const nota = `\\par\\smallskip\\footnotesize ${paraLaTeX(formula)}`;
    // O `\\sidecaption` só existe no artbook.cls. Nos perfis ABNT a
    // identificação sai pelo `\\mtoIdentificacao` do adaptador do perfil —
    // o MESMO caminho da Figura (ver `legenda-tex.ts`).
    if (perfilAbnt(ctx.perfil)) {
      const identificacao = identificacaoTeX({ perfil: ctx.perfil, bloco: b, tipo: 'figura',
        rotulo: 'Diagrama~\\thefigure', titulo: legend || title });
      const acima = identificacaoAcima(ctx.perfil, 'figura');
      const fonte = fonteTeX(ctx.perfil, b, 'figura');
      return '\\begin{sidefigure}\n'
        + `  ${figureNum}\n`
        + (acima ? `  ${identificacao}\n` : '')
        + `  ${desenho}`
        + (acima ? '' : `  ${identificacao}\n`)
        + (fonte ? `  ${fonte}\n` : '')
        + `  ${nota}\n`
        + '\\end{sidefigure}';
    }
    return `\\begin{sidefigure}\n${figureNum}\n${desenho}\\sidecaption[Diagrama \\thefigure]{${legend || title}}\n${nota}\\end{sidefigure}`;
  },
  resumo: (b) => `${String(b.dados?.dimGrid || '1D')} grid · ${desenhoCuda(b.dados ?? {}).total} threads`,
};
