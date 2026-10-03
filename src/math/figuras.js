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

import { esc } from '../esc.js';
import { normalizarOpcoes } from './figuras-opcoes.mjs';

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
export function normalizarFigura(figura) {
  const tipo = String(figura?.tipo ?? '').trim();
  if (!tipo) return null;
  return {
    tipo,
    altura: alturaValida(figura?.altura),
    opcoes: normalizarOpcoes(tipo, figura?.opcoes),
  };
}

/** Altura em mm, dentro dos limites. Valor ausente/ inválido cai no padrão. */
export function alturaValida(valor) {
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
export function assinaturaDoQuadro({ id, tipo, tex, altura, tema, opcoes }) {
  const a = alturaValida(altura);
  return [id ?? '', tipo ?? '', a, tema ?? 'light', String(tex ?? '').trim(),
    assinaturaDasOpcoes(opcoes)].join('\u0001');
}

/** As opções em texto estável (chave ordenada): a mesma figura, a mesma
 *  assinatura, independentemente da ordem em que as chaves foram gravadas. */
function assinaturaDasOpcoes(opcoes) {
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
export function htmlDoQuadro({ id, tipo, tex, altura }) {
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

let promessaDoMotor = null;

/** Carrega o motor uma única vez. As chamadas seguintes reusam a promessa. */
export function carregarMotor() {
  if (!promessaDoMotor) {
    promessaDoMotor = import(CAMINHO_DO_MOTOR).catch((erro) => {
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
export async function opcoesDaEquacao(latex) {
  const motor = await carregarMotor();
  return motor.opcoesDaEquacao(latex);
}

/** Desenha a figura no quadro. O motor carrega o Plotly na primeira chamada. */
export async function desenharFigura(quadro, candidate, ajustes = {}) {
  const motor = await carregarMotor();
  return motor.desenharFigura(quadro, candidate, ajustes);
}

/** Apaga o gráfico e libera o que o Plotly pendurou no nó. */
export async function limparFigura(quadro) {
  if (!quadro || !promessaDoMotor) return;
  const motor = await promessaDoMotor;
  motor.limparFigura(quadro);
}

/**
 * A IMAGEM do quadro desenhado (PNG em `data:` URL) — é o que o `.tex` leva no
 * lugar da equação. Carrega o motor se ainda não estiver carregado.
 *
 * @param {HTMLElement} quadro
 * @param {{largura:number, altura:number, escala:number}} tamanho px de CSS + escala
 */
export async function imagemDoQuadro(quadro, tamanho) {
  const motor = await carregarMotor();
  return motor.pngDoQuadro(quadro, tamanho);
}

// ---------------------------------------------------------------------------
// Cache de candidatos
// ---------------------------------------------------------------------------
// Classificar é barato, mas não de graça (parser + mathjs), e o satélite pede o
// candidato a CADA redesenho. O teto evita crescer sem fim num documento longo.
const CANDIDATOS_MAX = 40;
const candidatos = new Map();

function chaveDoCandidato(tex, tipo) {
  return `${tipo}\u0001${String(tex ?? '').trim()}`;
}

/**
 * O objeto que o motor precisa para desenhar um tipo. Devolve `null` quando
 * aquele tipo não é mais oferecido pela equação (o LaTeX mudou por baixo).
 */
export async function candidatoPara(tex, tipo) {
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
export function criarCacheDeQuadros({ limite = 12, aoDescartar = () => {} } = {}) {
  const mapa = new Map();

  return {
    /** O nó da assinatura, ou `null`. Reinsere no fim (LRU). */
    pegar(assinatura) {
      if (!mapa.has(assinatura)) return null;
      const no = mapa.get(assinatura);
      mapa.delete(assinatura);
      mapa.set(assinatura, no);
      return no;
    },
    guardar(assinatura, no) {
      if (mapa.has(assinatura)) mapa.delete(assinatura);
      mapa.set(assinatura, no);
      while (mapa.size > limite) {
        const maisAntiga = mapa.keys().next().value;
        const velho = mapa.get(maisAntiga);
        mapa.delete(maisAntiga);
        aoDescartar(velho);
      }
    },
    descartar(assinatura) {
      if (!mapa.has(assinatura)) return null;
      const no = mapa.get(assinatura);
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
    tem: (assinatura) => mapa.has(assinatura),
    tamanho: () => mapa.size,
  };
}
