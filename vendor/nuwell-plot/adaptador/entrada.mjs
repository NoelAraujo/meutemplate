// filepath: web/vendor/nuwell-plot/adaptador/entrada.mjs
// ============================================================================
// ENTRADA DO MOTOR DE FIGURAS — o único arquivo desta pasta que é escrito à
// mão. Ele monta, sobre as fontes copiadas em `../origem/`, a API que o editor
// consome:
//
//   opcoesDaEquacao(latex)  -> { plotavel, motivo, opcoes: [{ id, label, candidate }] }
//   desenharFigura(quadro, candidate, ajustes) -> Promise
//
// Por que existe: as fontes do nuwell são um app React com registry próprio
// (álgebra, matriz, simplex, limite, somatório…) e um carregador de Plotly por
// chunk dinâmico. Aqui nada disso serve: o editor é ESM puro, sem bundler, e
// só quer as figuras. As três adaptações ficam AQUI, para as fontes copiadas
// continuarem conferíveis contra o original:
//
//   1. o Plotly é carregado SOB DEMANDA pelo próprio runtime do motor
//      (`ensurePlotly`), e não com um `import` estático no topo: o corpo do
//      plotly.js referencia `self` ao carregar, o que quebra o Node — e sem
//      carregar no Node não haveria teste de classificação fora do navegador.
//      Esbuild inlina o chunk dinâmico no mesmo arquivo, então continua sendo
//      um artefato só e sem ida à rede;
//   2. o registry registra SÓ os tipos de figura (`plot-types.js`); as famílias
//      de álgebra/matriz ficam de fora, e com elas some meia dúzia de módulos;
//   3. o tema vem do editor (`--ui-*`, `data-tema`), não do CSS do nuwell.
//
// `executePlot` sobrescreve `this.settings` com `candidate.settings`; por isso
// o tema é injetado numa CÓPIA do candidate, e não no motor.
// ============================================================================

import { ensurePlotly, requirePlotly } from '../origem/lib/math/math-engine/runtime.ts';
import { EquationTypeRegistry } from '../origem/lib/math/math-engine/equation-type-registry.js';
import { analyzeMathInput } from '../origem/lib/math/math-engine/analysis.js';
import { AdvancedPlotEngine } from '../origem/lib/math/math-engine/plot-engine.js';
import {
  Explicit2DType,
  PolarType,
  Surface3DType,
  Surface3DPMType,
  ContourMapType,
  Parametric2DType,
  Parametric3DType,
  ParametricSurface3DType,
  LinearConstraintType,
  VectorField2DType,
  VectorField3DType,
  ODE1stOrderType,
  ODE2ndOrderType,
  HeatPDEType,
  DefiniteIntegralType,
  IndefiniteIntegralType,
} from '../origem/lib/math/math-engine/types/plot-types.js';

// O Plotly entra pelo `ensurePlotly()` do runtime do motor (ver a nota 1 no
// topo): nada de `import` estático, para o módulo continuar carregável no Node.

/** Mesma ordem de prioridade do `default-registry.js` do nuwell, só com as
 *  famílias que desenham figura (as de álgebra/matriz ficaram de fora). */
const TIPOS = [
  new DefiniteIntegralType(),        // 88
  new IndefiniteIntegralType(),      // 86
  new HeatPDEType(),                 // 80
  new ODE2ndOrderType(),             // 77
  new ODE1stOrderType(),             // 75
  new VectorField3DType(),           // 57
  new VectorField2DType(),           // 55
  new ParametricSurface3DType(),     // 53
  new Parametric3DType(),            // 52
  new Parametric2DType(),            // 50
  new LinearConstraintType(),        // 45
  new Surface3DPMType(),             // 42
  new Surface3DType(),               // 40
  new ContourMapType(),              // 39
  new PolarType(),                   // 30
  new Explicit2DType(),              // 20
];

const registry = new EquationTypeRegistry(analyzeMathInput, null);
TIPOS.forEach((tipo) => registry.register(tipo));

/** O `rejection.reason` do motor é HTML (`<b>…</b>`): aqui ele vira texto puro,
 *  porque quem o exibe é o inspetor, que escapa tudo o que recebe. */
function soTexto(html) {
  return String(html ?? '').replace(/<[^>]*>/g, '').trim();
}

/**
 * As figuras que esta equação pode virar.
 *
 * `plotavel` NÃO é o critério de "tem figura": a EDP de calor, por exemplo, sai
 * do `analyzeMathInput` como não plotável e mesmo assim tem candidato
 * (`HeatPDEType` tem caminho estrutural próprio). Quem manda é a lista.
 *
 * @param {string} latex
 * @returns {{plotavel: boolean, motivo: string, opcoes: Array<{id:string,label:string,confianca:number,candidate:object}>}}
 */
export function opcoesDaEquacao(latex) {
  const analise = analyzeMathInput(String(latex ?? ''));
  return {
    plotavel: !!analise.plotable,
    motivo: soTexto(analise.rejection?.reason),
    opcoes: registry.classify(String(latex ?? '')).map((d) => ({
      id: d.type.id,
      label: d.type.buttonLabel(d.params),
      confianca: d.confidence,
      candidate: d.params.candidate,
    })),
  };
}

/** Tema padrão do quadro: a folha é papel branco e a tinta é a do livro. */
const TEMA_DO_EDITOR = {
  theme: 'light',
  accent: 'amber',
  palette: 'bicolor',
  zoom: 1,
};

/**
 * Devolve ao desenho as margens que o Plotly reserva para o que NÃO existe: a
 * legenda (embaixo) e o título (em cima).
 *
 * RODAPÉ — o motor deixa `margin.b = 80` (o padrão do Plotly) porque lá embaixo
 * vai a legenda horizontal (`y: -0.18`). Sem legenda — desligada na
 * configuração, ou simplesmente porque a figura não tem traço com nome —, esses
 * 80px ficam VAZIOS: medido no navegador, o desenho só crescia de 98 para 115px
 * dos 227 do quadro, e a legenda da figura no livro ficava longe do gráfico por
 * causa da faixa em branco.
 *
 * `automargin` deixa o PRÓPRIO Plotly calcular o que os rótulos e o título do
 * eixo precisam. O `MARGEM_MINIMA` não é medida de layout: é a folga para o
 * descender das fontes — com zero, o automargin do Plotly encosta o rótulo na
 * borda e o último pixel fica fora do quadro (medido: 0,8px).
 *
 * TOPO — o motor deixa `margin.t = 100` (o padrão do Plotly) porque no nuwell o
 * título do overlay mora ali ("Click to enter Plot title"). Aqui o título é a
 * própria EQUAÇÃO, que sai como legenda da figura, e o motor não desenha título
 * nenhum (medido: `.g-gtitle` existe, mas sem texto). Os 100px do topo ficam
 * VAZIOS: numa figura de 70mm (265px) o desenho só começava a 100px do topo —
 * o gráfico espremido embaixo e uma faixa branca enorme entre ele e o bloco
 * anterior, que é o que o autor via na folha.
 *
 * A pergunta é feita ao DESENHO (existe `.legend`? o `.g-gtitle` tem texto?), e
 * não à configuração: há figuras sem legenda nenhuma em que `showLegend` nem é
 * oferecido (mapa de contorno, EDP), e há tipos que passam `title` no layout
 * (campo vetorial, EDP) e mesmo assim saem sem título desenhado.
 */
const MARGEM_MINIMA = 4;
/** Folga do topo: a METADE do rótulo do tick mais alto, que o Plotly desenha
 *  centrado na linha de cima — com zero, o rótulo sai cortado. */
const MARGEM_DO_TOPO = 12;

/** O desenho tem título? O grupo `.g-gtitle` existe sempre (vazio sem título). */
function temTituloDesenhado(quadro) {
  return !!String(quadro?.querySelector('.g-gtitle')?.textContent || '').trim();
}

async function devolverMargensVazias(quadro) {
  if (!quadro) return;
  const ajustes = {};
  if (!quadro.querySelector('.legend')) {
    ajustes['margin.b'] = MARGEM_MINIMA;
    ajustes['xaxis.automargin'] = true;
  }
  if (!temTituloDesenhado(quadro)) ajustes['margin.t'] = MARGEM_DO_TOPO;
  if (!Object.keys(ajustes).length) return;
  const Plotly = requirePlotly();
  try {
    await Plotly.relayout(quadro, ajustes);
  } catch {
    // Plotly antigo sem `automargin`: fica a margem padrão, que é feia mas não
    // quebra nada.
  }
}

/**
 * Desenha a figura no quadro. É assíncrona porque a primeira chamada carrega o
 * Plotly (inlinado no bundle, mas inicializado sob demanda).
 *
 * @param {HTMLElement} quadro
 * @param {object} candidate  vindo de `opcoesDaEquacao().opcoes[].candidate`
 * @param {object} [ajustes]  sobrescreve o tema e as configurações da figura
 */
export async function desenharFigura(quadro, candidate, ajustes = {}) {
  await ensurePlotly();
  const motor = new AdvancedPlotEngine(quadro);
  const desenhado = await motor.executePlot({
    ...candidate,
    settings: { ...TEMA_DO_EDITOR, ...(candidate?.settings || {}), ...ajustes },
  });
  await devolverMargensVazias(quadro);
  return desenhado;
}

/** Apaga o gráfico e libera o que o Plotly pendurou no nó. */
export function limparFigura(quadro) {
  if (!quadro) return;
  try { requirePlotly().purge(quadro); } catch { /* Plotly nunca carregou */ }
  quadro.innerHTML = '';
}

/**
 * A IMAGEM do quadro desenhado, como PNG em `data:` URL — é o que o editor
 * exporta para o `.tex` levar a figura em vez da equação.
 *
 * `Plotly.toImage` redesenha o gráfico no tamanho pedido e reamostra, então o
 * `largura`/`altura` são os px de CSS (o tamanho que o quadro tem na folha) e o
 * `escala` multiplica só os PIXELS da imagem. Para 300 dpi num quadro de 96 px
 * por polegada (que é o que o CSS do editor assume), `escala = 300/96`.
 *
 * A captura é do estado ATUAL do quadro: se o autor deu zoom ou arrastou o
 * gráfico, é isso que sai — o `.tex` fica com a mesma cara da tela.
 *
 * @param {HTMLElement} quadro
 * @param {{largura:number, altura:number, escala?:number}} tamanho
 * @returns {Promise<string>} data URL (`data:image/png;base64,…`)
 */
export async function pngDoQuadro(quadro, { largura, altura, escala = 1 } = {}) {
  if (!quadro) throw new Error('pngDoQuadro: sem quadro');
  const Plotly = requirePlotly();
  return Plotly.toImage(quadro, {
    format: 'png',
    width: Math.max(1, Math.round(largura || quadro.offsetWidth || 1)),
    height: Math.max(1, Math.round(altura || quadro.offsetHeight || 1)),
    scale: escala > 0 ? escala : 1,
  });
}
