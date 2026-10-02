// filepath: web/src/ui/figura-controles.mjs
// ============================================================================
// CONTROLES DE FIGURA — o pedaço de painel que gera/troca/remove a figura de um
// bloco Equação. Servido pelo painel DIREITO (`#inspetor`) e pelo painel
// FLUTUANTE da equação (`#mat-painel`): um só HTML e uma só leitura de evento
// para os dois, senão os dois divergem na primeira mudança.
//
// O módulo é quase todo PURO (monta HTML, lê o evento, decide a ação) e por
// isso roda no Node — o teste cobre os estados do painel sem navegador. O que
// depende do motor (a lista de figuras que a equação aceita) é assíncrono e
// fica no `math/figuras.js`.
// ============================================================================

import { ALTURAS, ALTURA_PADRAO, normalizarFigura } from '../math/figuras.js';
import { esc } from '../esc.js';

/** Teto do cache de opções. Um documento longo não pode crescer sem fim. */
const CACHE_MAX = 60;
const cache = new Map();

/**
 * As figuras que uma equação aceita, com cache por LaTeX.
 *
 * O erro do carregamento vira um estado (`{ erro }`) em vez de uma exceção:
 * quem chama é um painel que precisa DESENHAR alguma coisa, e "não deu" é uma
 * resposta legítima.
 *
 * @returns {Promise<{plotavel?: boolean, motivo?: string, opcoes?: Array, erro?: string}>}
 */
export async function opcoesPara(latex) {
  const chave = String(latex ?? '').trim();
  if (cache.has(chave)) return cache.get(chave);
  const promessa = (async () => {
    try {
      return await (await import('../math/figuras.js')).opcoesDaEquacao(chave);
    } catch (erro) {
      return { erro: String(erro?.message || erro), opcoes: [], plotavel: false, motivo: '' };
    }
  })();
  cache.set(chave, promessa);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  return promessa;
}

// ---------------------------------------------------------------------------
// Aviso de que a EQUAÇÃO ou a FIGURA dela mudou
// ---------------------------------------------------------------------------
// A equação é editada no painel flutuante (ou na folha), e o painel direito
// mostra as figuras dela. Sem este aviso, o painel direito ficaria com a lista
// — ou com o botão — velho até o usuário trocar de bloco. Um aviso, e não uma
// chamada direta, porque `matematica.js` não conhece (nem deve conhecer) o
// inspetor.
const ouvintes = new Set();

/** Registra um ouvinte. Devolve a função que o remove. */
export function aoMudarEquacao(ouvinte) {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

/** A equação em foco, ou a figura dela, mudou por fora: quem a mostra deve se
 *  atualizar. */
export function avisarMudancaDeEquacao() {
  for (const ouvinte of ouvintes) {
    try { ouvinte(); } catch { /* um painel quebrado não derruba o outro */ }
  }
}

/** O rótulo do tipo escolhido, ou o próprio id quando ele sumiu da lista. */
export function rotuloDoTipo(opcoes, tipo) {
  return opcoes.find((o) => o.id === tipo)?.label ?? String(tipo ?? '');
}

const AJUDA_FINAL = 'A figura é só do editor: o .tex e o .zip continuam saindo com a equação.';

/**
 * O HTML do controle.
 *
 * @param {object} estado
 * @param {object|null} estado.figura  `dados.figura` do bloco (cru)
 * @param {string} estado.latex        o LaTeX atual (só para a mensagem)
 * @param {object} estado.carga        `{estado:'carregando'|'pronto'|'erro', ...}`
 * @returns {string}
 */
export function htmlDoControle({ figura = null, latex = '', carga = { estado: 'carregando' } } = {}) {
  const atual = normalizarFigura(figura);
  const temLatex = !!String(latex ?? '').trim();

  if (carga.estado === 'carregando') {
    return caixa('<div class="ajuda">Procurando as figuras desta equação…</div>');
  }
  if (carga.estado === 'erro') {
    return caixa(`<div class="ajuda">Não foi possível carregar o motor de figuras: `
      + `${esc(carga.mensagem)}</div>`);
  }

  const opcoes = Array.isArray(carga.opcoes) ? carga.opcoes : [];
  if (!opcoes.length) {
    if (!temLatex) {
      return caixa('<div class="ajuda">Escreva a equação na folha para ver as figuras que '
        + 'ela pode virar.</div>');
    }
    const motivo = String(carga.motivo || '').trim();
    return caixa('<div class="ajuda"><b>Esta equação não gera figura.</b>'
      + (motivo ? `<br>${esc(motivo)}` : '') + '</div>');
  }

  const escolhido = atual?.tipo && opcoes.some((o) => o.id === atual.tipo)
    ? atual.tipo : opcoes[0].id;
  const selecao = opcoes.map((o) => `<option value="${esc(o.id)}"`
    + `${o.id === escolhido ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
  const altura = atual?.altura ?? ALTURA_PADRAO;
  const alturas = ALTURAS.map((mm) => `<option value="${mm}"`
    + `${mm === altura ? ' selected' : ''}>${mm}</option>`).join('');

  // O tipo guardado não existe mais para este LaTeX: o satélite desenha o
  // primeiro da lista, e o painel diz isso em voz alta.
  const sumiu = atual && !opcoes.some((o) => o.id === atual.tipo)
    ? `<div class="ajuda ajuda-aviso">A equação mudou: <b>${esc(rotuloDoTipo(opcoes, atual.tipo))}</b> `
      + 'não serve mais. Escolha outra e gere de novo.</div>' : '';

  return caixa(
    '<label class="campo-rotulo" for="figura-tipo">Tipo de figura</label>'
    + `<select id="figura-tipo" data-figura-tipo>${selecao}</select>`
    + (atual
      ? '<label class="campo-rotulo" for="figura-altura">Altura do quadro</label>'
        + `<select id="figura-altura" data-figura-altura>${alturas}</select>`
      : '')
    + '<div class="figura-acoes">'
    + `<button type="button" class="principal" data-figura-act="aplicar">`
    + `${atual ? 'Trocar figura' : 'Gerar figura'}</button>`
    + (atual ? '<button type="button" data-figura-act="remover">Remover figura</button>' : '')
    + '</div>'
    + sumiu
    + `<div class="ajuda">${AJUDA_FINAL}</div>`,
  );
}

function caixa(miolo) {
  return `<div class="campo figura-campo" data-figura-caixa>${miolo}</div>`;
}

/**
 * Traduz o evento de clique/`change` numa ação. Devolve `null` quando o evento
 * não é do controle — quem chama simplesmente segue o fluxo normal.
 *
 * @returns {{acao: 'aplicar'|'remover'|'altura', altura?: number}|null}
 */
export function acaoDoEvento(evento) {
  const alvo = evento?.target;
  const botao = alvo?.closest?.('[data-figura-act]');
  if (botao && evento.type === 'click') return { acao: botao.dataset.figuraAct };
  // A altura só vale no `change`: no clique do `<select>` nada mudou ainda, e
  // tratá-lo aqui gravaria o mesmo valor a cada clique (com checkpoint e
  // repaginação à toa).
  if (evento?.type === 'change') {
    const seletorAltura = alvo?.closest?.('[data-figura-altura]');
    if (seletorAltura) return { acao: 'altura', altura: Number(seletorAltura.value) };
  }
  return null;
}

/** O tipo escolhido no `<select>` de um contêiner. */
export function tipoEscolhido(raiz) {
  return raiz?.querySelector?.('[data-figura-tipo]')?.value ?? '';
}

/**
 * Decide o efeito de uma ação sobre o bloco.
 *
 * Devolve `{ mudou, figura }`:
 *   `mudou: false`          nada a fazer (ex.: mudar a altura sem figura);
 *   `figura: undefined`     REMOVER a figura — `undefined` e não `null` de
 *                           propósito: `JSON.stringify` some com a chave, e o
 *                           documento salvo volta a ser o de um bloco comum;
 *   `figura: {tipo,altura}` gravar esta figura.
 *
 * Quem grava é o painel, com o `state` dele.
 */
export function figuraDaAcao({ acao, altura, tipo, figura }) {
  const atual = normalizarFigura(figura);
  if (acao === 'remover') return { mudou: !!atual, figura: undefined };
  if (acao === 'altura') {
    if (!atual) return { mudou: false, figura: undefined };
    const nova = Number.isFinite(altura) ? altura : atual.altura;
    return { mudou: true, figura: { tipo: atual.tipo, altura: nova } };
  }
  if (acao === 'aplicar') {
    const escolhido = String(tipo ?? '').trim();
    if (!escolhido) return { mudou: false, figura: undefined };
    if (atual && atual.tipo === escolhido) return { mudou: false, figura: undefined };
    return { mudou: true, figura: { tipo: escolhido, altura: atual?.altura ?? ALTURA_PADRAO } };
  }
  return { mudou: false, figura: undefined };
}
