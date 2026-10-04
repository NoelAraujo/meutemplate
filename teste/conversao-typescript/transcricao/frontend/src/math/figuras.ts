// filepath: web/src/math/figuras.js
// ============================================================================
// FIGURAS DAS EQUAÇÕES — a ponte entre o editor e o motor do nuwell.
//
// O que mora aqui é só o que é do EDITOR:
//
//   1. o CARREGAMENTO sob demanda do motor (`vendor/nuwell-plot/motor.mjs`,
//      ~6 MB): `import()` dinâmico na primeira figura, para o editor não pagar
//      isso no boot nem quando ninguém usa figura;
//   2. a FORMA do campo `dados.figura` do bloco Equação e o HTML do quadro que
//      a folha desenha (o gráfico em si quem desenha é o satélite
//      `ui/figura-plot.mjs`, depois da paginação);
//   3. o cache de CANDIDATOS (o objeto que o motor precisa para desenhar) e o
//      cache de QUADROS VIVOS (o nó já desenhado, que é movido de volta para o
//      quadro novo a cada redesenho em vez de ser redesenhado).
//
// Este módulo é PURO (sem DOM, sem MathLive) de propósito: os testes de Node
// cobrem a forma do campo, o quadro, a assinatura e o cache sem precisar de
// navegador. O que depende de navegador mora no satélite.
// ============================================================================

import { esc } from '../esc.ts';
import { normalizarOpcoes } from './figuras-opcoes.mts';

// ---------------------------------------------------------------------------
// O campo `dados.figura`
// ---------------------------------------------------------------------------
/** Altura padrão do quadro, em mm. Fixa de propósito: é o que faz a altura
 *  medida no `#medidor` bater com a altura desenhada na folha. */
export const ALTURA_PADRAO = 60;

/** Alturas oferecidas no painel, em mm. */
export const ALTURAS = [40, 50, 60, 70, 80];

const ALTURA_MIN = 20;
const ALTURA_MAX = 160;

/**
 * Normaliza o campo `figura` de um bloco. Devolve `null` quando não há figura —
 * é o caso do bloco de equação comum, e o único que pode vir de um documento
 * antigo (o campo não existia).
 *
 * Um `tipo` vazio é tratado como ausente: sem tipo não há o que desenhar, e
 * deixar passar faria o satélite pedir um candidato que não existe.
 *
 * `opcoes` guarda só o que o usuário MEXEU nas configurações (ver
 * `figuras-opcoes.mjs`); o que é padrão do tipo não vai para o documento. Aqui
 * ele é saneado contra o tipo: chave que o tipo não conhece, ou valor com o
 * tipo errado, cai fora em vez de virar figura torta.
 */
/** O motor de canvas do campo vetorial (vendor `nuwell-plot`), na superfície
 *  que a folha e a exportação usam. */
export interface EngineCampo {
  isPaused: boolean;
  stepFrame(): void;
  destroy(): void;
  legendModel?(): { colors?: unknown[]; entries?: unknown[] };
  [k: string]: any;
}

/** O controlador do campo vetorial pendurado num nó da figura. */
export interface MotorCampo {
  engine: EngineCampo;
  destruir(): void;
}

/** Um nó de figura, possivelmente com o motor do campo pendurado. */
export type NoFigura = HTMLElement & { _campoVetorial?: MotorCampo | null };

export function normalizarFigura(figura: { tipo?: unknown; altura?: unknown; opcoes?: unknown } | null | undefined) {
  const tipo = String(figura?.tipo ?? '').trim();
  if (!tipo) return null;
  return {
    tipo,
    altura: alturaValida(figura?.altura),
    opcoes: normalizarOpcoes(tipo, figura?.opcoes),
  };
}

/** Altura em mm, dentro dos limites. Valor ausente/ inválido cai no padrão. */
export function alturaValida(valor: unknown) {
  const n = Number(String(valor ?? '').replace(',', '.').trim());
  if (!Number.isFinite(n) || n <= 0) return ALTURA_PADRAO;
  return Math.min(ALTURA_MAX, Math.max(ALTURA_MIN, Math.round(n)));
}

/**
 * A ASSINATURA de um quadro: tudo o que, mudando, obriga a redesenhar o
 * gráfico. O satélite usa isto para decidir entre MOVER o nó já desenhado
 * (mesma assinatura) e desenhar de novo.
 *
 * O `id` entra porque dois blocos com a mesma equação e o mesmo tipo têm a
 * mesma figura, mas o nó vivo não pode ser compartilhado por dois quadros.
 * As `opcoes` entram porque mexer numa configuração (desligar a grade, trocar a
 * paleta) muda o desenho sem mexer em nada mais.
 */
export function assinaturaDoQuadro({ id, tipo, tex, altura, tema, opcoes }: {
  id?: string;
  tipo?: string;
  tex?: unknown;
  altura?: unknown;
  tema?: string;
  opcoes?: Record<string, unknown>;
}) {
  const a = alturaValida(altura);
  return [id ?? '', tipo ?? '', a, tema ?? 'light', String(tex ?? '').trim(),
    assinaturaDasOpcoes(opcoes)].join('\u0001');
}

/** As opções em texto estável (chave ordenada): a mesma figura, a mesma
 *  assinatura, independentemente da ordem em que as chaves foram gravadas. */
function assinaturaDasOpcoes(opcoes: Record<string, unknown> | undefined) {
  if (!opcoes || typeof opcoes !== 'object') return '';
  return Object.keys(opcoes).sort()
    .map((chave) => `${chave}=${String(opcoes[chave])}`)
    .join('&');
}

/**
 * O HTML do quadro que a folha (e o medidor do paginador) desenham.
 *
 * `--plot-altura` é a altura em mm: o quadro TEM de ter altura fixa em CSS. Um
 * gráfico de altura dependente do conteúdo mediria diferente no `#medidor` e na
 * folha, e a paginação sairia errada.
 */
export function htmlDoQuadro({ id, tipo, tex, altura }: { id: string; tipo: string; tex: string; altura: unknown }) {
  return `<div class="equacao-plot"`
    + ` data-plot-id="${esc(id)}"`
    + ` data-plot-tipo="${esc(tipo)}"`
    + ` data-plot-tex="${esc(tex)}"`
    + ` style="--plot-altura:${alturaValida(altura)}mm"></div>`;
}

// ---------------------------------------------------------------------------
// O motor (carregado sob demanda)
// ---------------------------------------------------------------------------
const CAMINHO_DO_MOTOR = '../../vendor/nuwell-plot/motor.mjs';

/** O módulo do motor Plotly (vendor), na superfície que o desenho usa. */
interface MotorPlotly {
  desenharFigura(quadro: HTMLElement, candidate: unknown, ajustes: Record<string, unknown>): unknown;
  [k: string]: any;
}

let promessaDoMotor: Promise<MotorPlotly> | null = null;

/** Carrega o motor uma única vez. As chamadas seguintes reusam a promessa. */
export function carregarMotor() {
  if (!promessaDoMotor) {
    promessaDoMotor = import(/* @vite-ignore */ CAMINHO_DO_MOTOR).catch((erro) => {
      // Sem reset, um erro de rede ficaria cacheado para sempre e a segunda
      // tentativa do usuário não tentaria de novo.
      promessaDoMotor = null;
      throw erro;
    });
  }
  return promessaDoMotor;
}

/**
 * As figuras que uma equação pode virar, segundo o motor do nuwell.
 * @returns {Promise<{plotavel: boolean, motivo: string, opcoes: Array}>}
 */
export async function opcoesDaEquacao(latex: string) {
  const motor = await carregarMotor();
  return motor.opcoesDaEquacao(latex);
}

/**
 * Os tipos desenhados pelo motor de CANVAS (o campo vetorial 2D), e não pelo
 * Plotly. Quem despacha por eles é o `desenharFigura` abaixo; o satélite separa
 * os dois caminhos antes, porque na folha o ciclo de vida do canvas é dele.
 */
export const TIPOS_DE_CANVAS = new Set(['vector_field_2d']);

/** Quantos quadros a captura avulsa integra antes de tirar o PNG. */
const QUADROS_DA_CAPTURA = 10;

/**
 * Desenha a figura no quadro.
 *
 * Despacha pelo TIPO: o campo vetorial não é Plotly, é o motor de canvas (ver
 * `figuras-campo.mjs`) — e quem chama isto sem saber o tipo (a exportação, que
 * monta um palco avulso para tirar o PNG) recebe o desenho certo de qualquer
 * forma.
 */
export async function desenharFigura(quadro: HTMLElement, candidate: { type?: string }, ajustes: Record<string, unknown> = {}) {
  if (TIPOS_DE_CANVAS.has(String(candidate?.type ?? ''))) {
    // Import dinâmico de propósito: `figuras-campo.mjs` importa daqui, e um
    // `import` estático fecharia um ciclo entre os dois módulos.
    const { montarCampo } = await import('./figuras-campo.mts');
    return desenharCampoAvulso(quadro as NoFigura, candidate, ajustes, montarCampo);
  }
  const motor = await carregarMotor();
  return motor.desenharFigura(quadro, candidate, ajustes);
}

/**
 * Monta o campo vetorial num quadro AVULSO (fora da folha) e o deixa pronto para
 * a captura.
 *
 * As regras de layout do campo estão presas a `.equacao-figura` — é o quadro da
 * folha que o CSS Dimensiona —, então num palco avulso a classe entra à mão;
 * sem ela a superfície mediria zero e o motor desistiria.
 *
 * A captura usa um quadro DETERMINÍSTICO: pausado e avançado à mão, o PNG sai
 * igual toda vez (não depende de quantos `requestAnimationFrame` couberam).
 */
type MontagemCampo =
  | { error: unknown; engine?: undefined; superficie?: undefined; legenda?: undefined }
  | { engine: EngineCampo; superficie: HTMLDivElement; legenda: HTMLDivElement; error?: undefined };

async function desenharCampoAvulso(
  quadro: NoFigura,
  candidate: unknown,
  ajustes: Record<string, unknown>,
  montarCampo: (no: HTMLDivElement, entrada: { candidato: unknown; ajustes: Record<string, unknown> }) => Promise<MontagemCampo>,
) {
  quadro.classList.add('equacao-figura');
  const no = document.createElement('div');
  no.className = 'plot-vivo campo-vivo';
  quadro.replaceChildren(no);

  const montado = await montarCampo(no, { candidato: candidate, ajustes });
  if (!montado.engine) throw new Error(String(montado.error));
  montado.engine.isPaused = true;
  for (let i = 0; i < QUADROS_DA_CAPTURA; i += 1) montado.engine.stepFrame();
  quadro._campoVetorial = {
    engine: montado.engine,
    destruir() {
      montado.engine.destroy();
      quadro._campoVetorial = null;
    },
  };
  return montado;
}

/** Apaga a figura e libera o que ficou pendurado no nó — do Plotly ou do canvas. */
export async function limparFigura(quadro: NoFigura | null | undefined) {
  const campo = quadro?._campoVetorial;
  if (campo) { campo.destruir(); return; }
  if (!quadro || !promessaDoMotor) return;
  const motor = await promessaDoMotor;
  motor.limparFigura(quadro);
}

/**
 * A IMAGEM do quadro desenhado (PNG em `data:` URL) — é o que o `.tex` leva no
 * lugar da equação. Carrega o motor se ainda não estiver carregado.
 *
 * O campo vetorial é canvas, e não Plotly: a captura dele é a composição das duas
 * camadas (mais a legenda), e não um `Plotly.toImage`.
 *
 * @param {HTMLElement} quadro
 * @param {{largura:number, altura:number, escala:number}} tamanho px de CSS + escala
 */
export async function imagemDoQuadro(quadro: NoFigura, tamanho: { largura: number; altura: number; escala: number }) {
  if (quadro._campoVetorial) {
    const { pngDoCampo } = await import('./figuras-campo.mts');
    return pngDoCampo(quadro, { escala: Number(tamanho?.escala) || 1 });
  }
  const motor = await carregarMotor();
  return motor.pngDoQuadro(quadro, tamanho);
}

// ---------------------------------------------------------------------------
// Campo vetorial 2D — o motor de CANVAS (o mesmo bundle, outro motor)
// ---------------------------------------------------------------------------
// O campo vetorial não é Plotly: é o `VectorFieldEngine`, que anima partículas
// num canvas. As duas funções abaixo são a única porta para ele; quem cuida da
// VIDA do motor (começar, parar, destruir) é o satélite `ui/figura-plot.mjs`.

/**
 * O candidato `vector_field_2d` -> `spec` do motor de canvas.
 * Devolve `{ spec }` ou `{ error }` (a mensagem do motor, quando o par (P, Q)
 * não compila). Não toca no DOM.
 */
export async function campoVetorialDoCandidato(candidate: unknown) {
  const motor = await carregarMotor();
  return motor.campoVetorialDoCandidato(candidate);
}

/**
 * Cria o motor de canvas sobre um host com dois canvas (fundo e partículas).
 * O motor já vem SEM a interação de roda/pan/Espaço — a folha é um texto que se
 * digita (ver a nota no adaptador).
 */
export async function criarCampoVetorial(opcoes: { host: HTMLDivElement; backgroundCanvas: HTMLCanvasElement; particleCanvas: HTMLCanvasElement; onLegendChange: (modelo: unknown) => void }) {
  const motor = await carregarMotor();
  return motor.criarCampoVetorial(opcoes);
}

// ---------------------------------------------------------------------------
// Cache de candidatos
// ---------------------------------------------------------------------------
// Classificar é barato, mas não de graça (parser + mathjs), e o satélite pede o
// candidato a CADA redesenho. O teto evita crescer sem fim num documento longo.
const CANDIDATOS_MAX = 40;
const candidatos = new Map<string, unknown>();

function chaveDoCandidato(tex: string, tipo: string) {
  return `${tipo}\u0001${String(tex ?? '').trim()}`;
}

/**
 * O objeto que o motor precisa para desenhar um tipo. Devolve `null` quando
 * aquele tipo não é mais oferecido pela equação (o LaTeX mudou por baixo).
 */
export async function candidatoPara(tex: string, tipo: string) {
  const chave = chaveDoCandidato(tex, tipo);
  if (candidatos.has(chave)) return candidatos.get(chave);
  const { opcoes } = await opcoesDaEquacao(tex);
  for (const opcao of opcoes) candidatos.set(chaveDoCandidato(tex, opcao.id), opcao.candidate);
  if (candidatos.size > CANDIDATOS_MAX) {
    for (const antiga of candidatos.keys()) {
      if (candidatos.size <= CANDIDATOS_MAX) break;
      candidatos.delete(antiga);
    }
  }
  return candidatos.get(chave) ?? null;
}

// ---------------------------------------------------------------------------
// Cache de quadros vivos
// ---------------------------------------------------------------------------
/**
 * Guarda o NÓ já desenhado por assinatura. A cada redesenho da folha o satélite
 * procura a assinatura aqui: se achar, MOVE o nó (o gráfico continua vivo, com
 * o zoom e o hover do usuário) em vez de chamar o Plotly de novo.
 *
 * `aoDescartar` é chamado com o nó que sai do cache (por teto ou por remoção),
 * para o chamador fazer `Plotly.purge`. O cache não conhece DOM: só guarda.
 */
export function criarCacheDeQuadros<T = HTMLDivElement>({ limite = 12, aoDescartar = (_no: T) => {} }: { limite?: number; aoDescartar?: (no: T) => void } = {}) {
  const mapa = new Map<string, T>();

  return {
    /** O nó da assinatura, ou `null`. Reinsere no fim (LRU). */
    pegar(assinatura: string) {
      if (!mapa.has(assinatura)) return null;
      const no = mapa.get(assinatura)!;
      mapa.delete(assinatura);
      mapa.set(assinatura, no);
      return no;
    },
    guardar(assinatura: string, no: T) {
      if (mapa.has(assinatura)) mapa.delete(assinatura);
      mapa.set(assinatura, no);
      while (mapa.size > limite) {
        const maisAntiga = mapa.keys().next().value!;
        const velho = mapa.get(maisAntiga)!;
        mapa.delete(maisAntiga);
        aoDescartar(velho);
      }
    },
    descartar(assinatura: string) {
      if (!mapa.has(assinatura)) return null;
      const no = mapa.get(assinatura)!;
      mapa.delete(assinatura);
      aoDescartar(no);
      return no;
    },
    /** Esvazia tudo, descartando cada nó. */
    limpar() {
      for (const no of mapa.values()) aoDescartar(no);
      mapa.clear();
    },
    /** As assinaturas guardadas, para o satélite descobrir o que ficou órfão. */
    assinaturas() {
      return [...mapa.keys()];
    },
    tem: (assinatura: string) => mapa.has(assinatura),
    tamanho: () => mapa.size,
  };
}
