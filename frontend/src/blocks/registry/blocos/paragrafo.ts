// filepath: web/src/blocks/registry/blocos/paragrafo.ts
import { analisar, escaparLaTeX, palavras, paragrafos, semTipografia, textoSimples, paraLaTeX } from '../../../inline.ts';
import { tamanhoInlineParaTeX } from '../../../tamanhos-inline.mts';
import { fatiaDePalavras } from '../../../paginar.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, editavel, meio } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { gabaritoImpresso, type Material } from '../../../material.mts';

// --- parágrafo do corpo: divisível entre páginas ------------------------
export const paragrafo: DefinicaoBloco = {
  categoria: 'texto',
  label: 'Parágrafo',
  fields: [{ key: 'texto', label: 'Texto', tipo: TIPO_CAMPO.AREA, inline: true }],
  defaults: defaultsDoTipo(TIPO_BLOCO.PARAGRAFO),
  colunaPadrao: COLUNA.TEXTO,
  // MEDIDO: 6,01mm de linha de base a linha de base entre parágrafos
  // (12,24pt de entrelinha + 5pt de \parskip).
  espacos: { antes: 0, depois: 5 },
  fatias: (b, ctx) => {
    // Bloco vazio continua tendo um parágrafo: sem isso ele sumiria da folha
    // e não haveria onde clicar para digitar.
    const papel = String(b.dados?.papelEditorial ?? '');
    const editorial = /^[a-z-]+$/u.test(papel) ? ` data-editorial="${papel}"` : '';
    const destino = String(b.dados?.destinoSumario ?? '');
    const sumario = /^[a-zA-Z0-9_-]+$/u.test(destino) ? ` data-destino-sumario="${destino}"` : '';
    const textos = paragrafos(b.dados?.texto, ctx.literal);
    if (!textos.length) textos.push('');
    // Um contador de equações para o BLOCO inteiro: os parágrafos são
    // parseados um a um, e o índice da equação tem de valer no campo todo.
    const contadorMat = { prox: 0 };
    return textos.map((texto) => {
      const { pedacos } = analisar(texto, ctx.contadorNotas, contadorMat, ctx.contadorLacunas);
      const itens = palavras(pedacos);
      return fatiaDePalavras({
        base: {
          tipo: TIPO_BLOCO.PARAGRAFO, id: b.id, nome: 'Parágrafo',
          atributos: `${attr(b, paragrafo)}${sumario}${editorial}${editavel(b, 'texto')}`,
          classe: ctx.literal ? 'par par-literal' : 'par',
          campoNota: 'texto', ctx: meio(ctx, b, 'texto'),
        },
        itens, de: 0, ate: itens.length, continua: false,
      });
    });
  },
  // `paraLaTeX`: a marcação inline vira comando (`**x**` -> `\textbf{x}`).
  // Sem isso o .tex levaria asteriscos literais.
  toTeX: (b, ctx = {}) => {
    const material = (ctx as { material?: Material } | undefined)?.material;
    const gabarito = typeof ctx.gabarito === 'boolean' ? ctx.gabarito
      : material ? gabaritoImpresso(material) : true;
    return paragrafos(b.dados?.texto)
      .map((p) => {
        // Parágrafo inteiro num tamanho só: o `\\par` dentro do grupo é o que dá a
        // entrelinha certa; fora dele, o TeX usaria a do corpo.
        const tamanhos = new Set(analisar(p).pedacos.map((pedaco) => pedaco.tamanho));
        const [unico] = tamanhos;
        if (tamanhos.size !== 1 || !unico) return paraLaTeX(p, escaparLaTeX, { gabarito });
        return tamanhoInlineParaTeX(unico, `${paraLaTeX(semTipografia(p, 'tamanho'), escaparLaTeX, { gabarito })}\\par`);
      }).join('\n\n');
  },
  resumo: (b) => String(textoSimples(paragrafos(b.dados?.texto)[0] || '')).slice(0, 60),
};
