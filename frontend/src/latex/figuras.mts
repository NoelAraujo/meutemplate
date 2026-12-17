/**
 * Ambientes de figura → blocos de figura.
 *
 * Desenho em código (TikZ, PGF…) nunca é compilado na importação: a figura entra sem imagem,
 * com legenda e etiqueta, e o código original vem logo abaixo, num bloco de código.
 */
import { avisar } from './tipos.mts';
import type { Contexto, DadosBloco, DadosFigura } from './tipos.mts';
import { extrairAmbientes, extrairComando, lerArgumentos } from './leitura.mts';
import { lerIdentificacao } from './flutuante.mts';
import type { Identificacao } from './flutuante.mts';
import { figuraDeImagem, fracaoDaPagina, percentualDaFracao } from './texto.mts';

const DESENHO = /\\begin\s*\{(?:tikzpicture|pgfpicture|axis|circuitikz|forest|tikzcd|picture|pspicture|asy)\*?\}|\\(?:tikz|pgfimage|chemfig)(?![A-Za-z])/u;
const PARTE_DA_FIGURA = /^(?:subfigure|subcaptionblock|minipage)\*?$/u;

interface Parte { figuras: DadosFigura[]; identificacao: Identificacao }

/** Retira as imagens de um trecho e lê o que sobrou como identificação. */
function lerParte(corpo: string, ctx: Contexto, extrairTextoSolto = false, base = 1): Parte {
  const figuras: DadosFigura[] = [];
  let resto = corpo;
  for (let achado = extrairComando(resto, 'includegraphics'); achado; achado = extrairComando(resto, 'includegraphics')) {
    figuras.push(figuraDeImagem(achado.argumentos[0], achado.opcionais.join(','), ctx, base));
    resto = achado.resto;
  }
  const identificacao = lerIdentificacao(resto, ctx);
  if (extrairTextoSolto && !identificacao.legenda && identificacao.nota && figuras.length) {
    const solto = identificacao.nota.replace(/\s+/gu, ' ').trim();
    if (solto && solto.length <= 160) {
      identificacao.legenda = solto;
      identificacao.nota = '';
    }
  }
  return { figuras, identificacao };
}

/** Subfiguras por comando: `\subfloat[legenda]{…}` e `\subcaptionbox{legenda}{…}`. */
function extrairSubfloats(corpo: string): { partes: string[]; resto: string } {
  const partes: string[] = [];
  let resto = corpo;
  for (const [comando, quantidade] of [['subfloat', 1], ['subfigure', 1], ['subcaptionbox', 2]] as const) {
    for (let achado = extrairComando(resto, comando, quantidade); achado; achado = extrairComando(resto, comando, quantidade)) {
      const legenda = quantidade === 2 ? achado.argumentos[0] : achado.opcionais[achado.opcionais.length - 1] ?? '';
      partes.push(`${achado.argumentos[quantidade - 1]}${legenda ? `\\caption{${legenda}}` : ''}`);
      resto = achado.resto;
    }
  }
  return { partes, resto };
}

/** As subfiguras de um flutuante, cada uma com a largura da caixa dela (fração do texto), e o que sobrou. */
function separarSubfiguras(corpo: string): { trechos: Array<{ corpo: string; base: number }>; resto: string } {
  const internos = extrairAmbientes(corpo, PARTE_DA_FIGURA);
  const subfloats = extrairSubfloats(internos.resto);
  return {
    trechos: [
      ...internos.ambientes.map(({ corpo: interno }) => {
        const { obrigatorios, fim } = lerArgumentos(interno, 0, 1);
        return { corpo: interno.slice(fim), base: fracaoDaPagina(obrigatorios[0] ?? '') ?? 1 };
      }),
      ...subfloats.partes.map((parte) => ({ corpo: parte, base: 1 })),
    ],
    resto: subfloats.resto,
  };
}

/** Largura de um desenho em código: só `\resizebox` a declara; sem ela vale o tamanho natural. */
function larguraDoDesenho(corpo: string, base = 1): string {
  const caixa = extrairComando(corpo, 'resizebox', 2);
  const fracao = caixa ? fracaoDaPagina(caixa.argumentos[0], base) : null;
  return fracao === null ? '' : percentualDaFracao(fracao) || '100';
}

/** Junta a identificação do conjunto à de uma das imagens (a última, onde a legenda fica). */
function identificar(figura: DadosFigura, conjunto: Identificacao, ctx: Contexto): void {
  if (conjunto.etiqueta && figura.etiqueta) ctx.etiquetasEquivalentes.set(figura.etiqueta, conjunto.etiqueta);
  figura.etiqueta = conjunto.etiqueta || figura.etiqueta;
  figura.credito = conjunto.credito || figura.credito;
  figura.legenda = conjunto.legenda && figura.legenda ? `${conjunto.legenda} (${figura.legenda})` : conjunto.legenda || figura.legenda;
}

const TIKZ_COMPILAVEL = /^(?:tikzpicture|circuitikz|tikzcd)$/u;

function preservarDesenho(corpo: string, fonte: string, ctx: Contexto): DadosBloco[] {
  const { ambientes: tikzs, resto } = extrairAmbientes(corpo, TIKZ_COMPILAVEL);
  if (tikzs.length) {
    const { legenda, etiqueta, credito } = lerIdentificacao(extrairAmbientes(resto, /^(?!minipage|center)/u).resto, ctx);
    const trechoTikz = tikzs
      .map((amb) => `\\begin{${amb.nome}}${amb.opcoes ? `[${amb.opcoes}]` : ''}${amb.corpo}\\end{${amb.nome}}`)
      .join('\n');
    return [{ tipo: 'figura', imagem: '', tikzFonte: trechoTikz, legenda, etiqueta, credito, largura: larguraDoDesenho(corpo) }];
  }
  avisar(ctx, 'figura_sem_arquivo',
    'A figura é desenhada por código (TikZ ou similar), que a importação não executa. A legenda entrou numa figura sem imagem e o código original foi mantido logo abaixo.');
  const { legenda, etiqueta, credito } = lerIdentificacao(extrairAmbientes(corpo, /^(?!minipage|center)/u).resto, ctx);
  const codigo: DadosBloco = { tipo: 'latex', latex: fonte, ambiente: 'figure' };
  return legenda || etiqueta
    ? [{ tipo: 'figura', imagem: '', legenda, etiqueta, credito, largura: '' }, codigo]
    : [codigo];
}

/**
 * Figura de várias subfiguras desenhadas em TikZ (`\subfloat[…]{\begin{tikzpicture}…}`): cada
 * desenho vira uma subfigura com a sua legenda, como no PDF. Juntá-los num só desenho perdia
 * todos menos o primeiro. `null` quando não são pelo menos dois desenhos compiláveis.
 */
function pranchaDeDesenhos(corpo: string, ctx: Contexto): DadosBloco[] | null {
  const { trechos, resto: foraDasPartes } = separarSubfiguras(corpo);
  const subfiguras: DadosFigura[] = [];
  for (const { corpo: trecho, base } of trechos) {
    const { ambientes, resto } = extrairAmbientes(trecho, TIKZ_COMPILAVEL);
    if (!ambientes.length) continue;
    const { legenda, etiqueta, credito } = lerIdentificacao(extrairAmbientes(resto, /^(?!minipage|center)/u).resto, ctx);
    const tikzFonte = ambientes
      .map((amb) => `\\begin{${amb.nome}}${amb.opcoes ? `[${amb.opcoes}]` : ''}${amb.corpo}\\end{${amb.nome}}`).join('\n');
    subfiguras.push({ tipo: 'figura', imagem: '', tikzFonte, legenda, etiqueta, credito, largura: larguraDoDesenho(trecho, base) });
  }
  if (subfiguras.length < 2) return null;
  const conjunto = lerIdentificacao(extrairAmbientes(foraDasPartes, /^(?!minipage|center|tikzpicture)/u).resto, ctx);
  return [{ tipo: 'prancha', titulo: conjunto.legenda, etiqueta: conjunto.etiqueta, credito: conjunto.credito, subfiguras }];
}

export function converterFigura(corpo: string, fonte: string, ctx: Contexto): DadosBloco[] {
  if (DESENHO.test(corpo)) {
    const prancha = pranchaDeDesenhos(corpo, ctx);
    if (prancha) return prancha;
  }
  if (DESENHO.test(corpo) || !/\\includegraphics/u.test(corpo)) return preservarDesenho(corpo, fonte, ctx);

  const { trechos, resto } = separarSubfiguras(corpo);
  const partes = trechos.map((trecho) => lerParte(trecho.corpo, ctx, true, trecho.base));
  for (const parte of partes) if (parte.figuras.length) identificar(parte.figuras[parte.figuras.length - 1], parte.identificacao, ctx);

  const conjunto = lerParte(resto, ctx);
  const figuras = [...partes, conjunto].flatMap((parte) => parte.figuras);
  const notas = [...partes, conjunto].map((parte) => parte.identificacao.nota).filter(Boolean);

  if (figuras.length > 1) {
    return [
      {
        tipo: 'prancha',
        titulo: conjunto.identificacao.legenda,
        etiqueta: conjunto.identificacao.etiqueta,
        credito: conjunto.identificacao.credito,
        subfiguras: figuras,
      },
      ...notas.map((texto): DadosBloco => ({ tipo: 'paragrafo', texto })),
    ];
  }

  identificar(figuras[figuras.length - 1], conjunto.identificacao, ctx);
  return [...figuras, ...notas.map((texto): DadosBloco => ({ tipo: 'paragrafo', texto }))];
}
