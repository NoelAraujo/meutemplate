// filepath: web/src/ui/figura-controles.mts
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

import { ALTURAS, ALTURA_PADRAO, normalizarFigura } from '../math/figuras.ts';
import {
  camposDoTipo, numeroDaFaixa, opcoesAlteradas, opcoesEfetivas, tituloDasConfiguracoes,
} from '../math/figuras-opcoes.mts';
import type { CandidatoFigura } from '../math/figuras-opcoes.mts';
import { esc } from '../esc.ts';

export interface OpcaoFigura {
  id: string;
  label: string;
  candidate?: CandidatoFigura | null;
}

export type CargaFigura =
  | { estado: 'carregando' }
  | { estado: 'erro'; mensagem: string }
  | { estado: 'pronto'; opcoes?: OpcaoFigura[]; motivo?: string };

export interface FiguraPersistida {
  tipo: string;
  altura: number;
  opcoes: Record<string, unknown>;
}

export interface AcaoFigura {
  acao: string;
  altura?: number;
  chave?: string;
  valor?: string | boolean;
}

export interface DecisaoFigura {
  mudou: boolean;
  figura: FiguraPersistida | undefined;
  repintar: boolean;
}

interface AlvoEventoFigura {
  closest?(seletor: string): AlvoEventoFigura | null;
  dataset?: Record<string, string | undefined>;
  value?: string;
  type?: string;
  checked?: boolean;
}

interface EventoFigura {
  type: string;
  target?: unknown;
}

interface RaizControleFigura {
  querySelector?(seletor: string): { value?: string } | null;
}

/** Teto do cache de opções. Um documento longo não pode crescer sem fim. */
const CACHE_MAX = 60;
const cache = new Map<string, Promise<ResultadoOpcoesFigura>>();

interface ResultadoOpcoesFigura {
  plotavel?: boolean;
  motivo?: string;
  opcoes?: OpcaoFigura[];
  erro?: string;
}

/**
 * As figuras que uma equação aceita, com cache por LaTeX.
 *
 * O erro do carregamento vira um estado (`{ erro }`) em vez de uma exceção:
 * quem chama é um painel que precisa DESENHAR alguma coisa, e "não deu" é uma
 * resposta legítima.
 *
 * @returns {Promise<{plotavel?: boolean, motivo?: string, opcoes?: Array, erro?: string}>}
 */
export async function opcoesPara(latex: string): Promise<ResultadoOpcoesFigura> {
  const chave = String(latex ?? '').trim();
  const existente = cache.get(chave);
  if (existente) return existente;
  const promessa = (async () => {
    try {
      return await (await import('../math/figuras.ts')).opcoesDaEquacao(chave) as ResultadoOpcoesFigura;
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : String(erro);
      return { erro: mensagem, opcoes: [], plotavel: false, motivo: '' };
    }
  })();
  cache.set(chave, promessa);
  if (cache.size > CACHE_MAX) {
    const primeiraChave = cache.keys().next().value;
    if (primeiraChave !== undefined) cache.delete(primeiraChave);
  }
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
const ouvintes = new Set<() => void>();

/** Registra um ouvinte. Devolve a função que o remove. */
export function aoMudarEquacao(ouvinte: () => void): () => boolean {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

/** A equação em foco, ou a figura dela, mudou por fora: quem a mostra deve se
 *  atualizar. */
export function avisarMudancaDeEquacao(): void {
  for (const ouvinte of ouvintes) {
    try { ouvinte(); } catch { /* um painel quebrado não derruba o outro */ }
  }
}

/** O rótulo do tipo escolhido, ou o próprio id quando ele sumiu da lista. */
export function rotuloDoTipo(opcoes: OpcaoFigura[], tipo: unknown): string {
  return opcoes.find((o) => o.id === tipo)?.label ?? String(tipo ?? '');
}

const AJUDA_FINAL = 'A figura vai para o .tex como imagem (PNG em 300 dpi, gerado na exportação): '
  + 'o PDF sai igual à folha, com a equação na legenda.';

/**
 * O HTML do controle.
 *
 * @param {object} estado
 * @param {object|null} estado.figura  `dados.figura` do bloco (cru)
 * @param {string} estado.latex        o LaTeX atual (só para a mensagem)
 * @param {object} estado.carga        `{estado:'carregando'|'pronto'|'erro', ...}`
 * @returns {string}
 */
export function htmlDoControle({
  figura = null,
  latex = '',
  carga = { estado: 'carregando' },
}: { figura?: unknown; latex?: string; carga?: CargaFigura } = {}): string {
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
    + (atual ? configuracoesHTML(atual, opcoes) : '')
    + `<div class="ajuda">${AJUDA_FINAL}</div>`,
  );
}

/**
 * O bloco "Configurações da figura": os campos que o nuwell oferece para este
 * tipo (ver `figuras-opcoes.mjs`), com o valor que está valendo agora.
 *
 * Quem decide a LISTA é o `camposDoTipo`: o recorte genérico por tipo, ou o
 * esquema especializado da view (o campo vetorial 2D tem o dele, com título
 * próprio). Aqui só se desenha — quatro formas: caixinha, paleta, faixa
 * (`range`, com o número ao lado) e o campo numérico de texto ("auto").
 *
 * Fechado por padrão: são até nove controles, e o painel precisa continuar
 * curto para quem só quer gerar a figura. Ele é montado a partir do candidato
 * porque o padrão de um dos campos (`enforce1to1`) depende dele, e os campos
 * numéricos ganham o nome da variável da equação.
 */
function configuracoesHTML(atual: FiguraPersistida, opcoesDaCarga: OpcaoFigura[]): string {
  const candidato = opcoesDaCarga.find((o) => o.id === atual.tipo)?.candidate ?? null;
  const campos = camposDoTipo(atual.tipo, candidato);
  if (!campos.length) return '';
  const efetivas = opcoesEfetivas({ tipo: atual.tipo, candidate: candidato, opcoes: atual.opcoes });
  const linhas = campos.map((campo) => {
    const chave = esc(campo.chave);
    if (campo.tipo === 'alternancia') {
      return `<label class="figura-opcao"${campo.dica ? ` title="${esc(campo.dica)}"` : ''}>`
        + `<input type="checkbox" data-figura-opcao="${chave}"`
        + `${efetivas[campo.chave] ? ' checked' : ''}> ${esc(campo.label)}</label>`;
    }
    if (campo.tipo === 'paleta') {
      const itens = (campo.opcoes ?? []).map((p) => `<option value="${esc(p.valor)}"`
        + `${p.valor === efetivas[campo.chave] ? ' selected' : ''}>${esc(p.label)}</option>`).join('');
      return '<label class="figura-opcao-linha">'
        + `<span class="campo-rotulo">${esc(campo.label)}</span>`
        + `<select data-figura-opcao="${chave}">${itens}</select></label>`;
    }
    if (campo.tipo === 'faixa') {
      // O `<output>` anda junto com o arrasto pelo `oninput`: o `change` só chega
      // no fim do gesto (e é ele que grava — um `input` a cada pixel gravaria e
      // repaginararia a cada quadro). Só o NÚMERO mostrado é atualizado aqui.
      const valor = numeroDaFaixa(campo, efetivas[campo.chave]);
      const sufixo = campo.unidade ? esc(campo.unidade) : '';
      return `<label class="figura-opcao-linha figura-opcao-faixa"`
        + `${campo.dica ? ` title="${esc(campo.dica)}"` : ''}>`
        + `<span class="campo-rotulo">${esc(campo.label)}</span>`
        + `<input type="range" data-figura-opcao="${chave}"`
        + ` min="${esc(campo.min)}" max="${esc(campo.max)}" step="${esc(campo.passo)}"`
        + ` value="${esc(valor)}"`
        + ` oninput="this.nextElementSibling.value=this.value+'${sufixo}'">`
        + `<output class="figura-opcao-valor">${esc(valor)}${sufixo}</output></label>`;
    }
    // Numérico: o valor MOSTRADO é o que o usuário digitou (o delta), e não o
    // efetivo — vazio é "automático", e é isso que o campo tem de dizer.
    const valor = atual.opcoes?.[campo.chave] ?? '';
    return `<label class="figura-opcao-linha"${campo.dica ? ` title="${esc(campo.dica)}"` : ''}>`
      + `<span class="campo-rotulo">${esc(campo.label)}</span>`
      + `<input type="text" inputmode="decimal" data-figura-opcao="${chave}"`
      + ` value="${esc(valor)}" placeholder="${esc(campo.placeholder || 'auto')}"></label>`;
  });
  // O título é o do nuwell quando o tipo tem esquema próprio (o campo vetorial
  // chama o bloco de "Configurações do Campo Vetorial"); no resto, o genérico.
  const titulo = tituloDasConfiguracoes(atual.tipo) || 'Configurações da figura';
  return `<details class="figura-config"><summary>${esc(titulo)}</summary>`
    + `<div class="figura-config-corpo">${linhas.join('')}</div></details>`;
}

function caixa(miolo: string): string {
  return `<div class="campo figura-campo" data-figura-caixa>${miolo}</div>`;
}

/**
 * Traduz o evento de clique/`change` numa ação. Devolve `null` quando o evento
 * não é do controle — quem chama simplesmente segue o fluxo normal.
 *
 * @returns {{acao: 'aplicar'|'remover'|'altura', altura?: number}|null}
 */
export function acaoDoEvento(evento: EventoFigura | null | undefined): AcaoFigura | null {
  // O alvo é o elemento DOM do controle (ou um dublê de teste): o contrato aqui
  // é só o que a ação precisa ler — `closest`, `dataset` e `value`.
  const alvo = (evento?.target ?? null) as AlvoEventoFigura | null;
  const botao = alvo?.closest?.('[data-figura-act]');
  if (botao && evento?.type === 'click') return { acao: botao.dataset?.figuraAct ?? '' };
  // A altura só vale no `change`: no clique do `<select>` nada mudou ainda, e
  // tratá-lo aqui gravaria o mesmo valor a cada clique (com checkpoint e
  // repaginação à toa).
  if (evento?.type === 'change') {
    const seletorAltura = alvo?.closest?.('[data-figura-altura]');
    if (seletorAltura) return { acao: 'altura', altura: Number(seletorAltura.value) };
    // Configuração da figura (grade, legenda, 1:1, paleta, janela/domínio).
    // Só no `change` de propósito: um campo numérico disparando a cada tecla
    // redesenha o gráfico a cada tecla.
    const opcao = alvo?.closest?.('[data-figura-opcao]');
    if (opcao) {
      return {
        acao: 'opcao',
        chave: opcao.dataset?.figuraOpcao,
        valor: opcao.type === 'checkbox' ? opcao.checked : opcao.value,
      };
    }
  }
  return null;
}

/** O tipo escolhido no `<select>` de um contêiner. */
export function tipoEscolhido(raiz: RaizControleFigura | null | undefined): string {
  return raiz?.querySelector?.('[data-figura-tipo]')?.value ?? '';
}

/**
 * Decide o efeito de uma ação sobre o bloco.
 *
 * Devolve `{ mudou, figura, repintar }`:
 *   `mudou: false`          nada a fazer (ex.: mudar a altura sem figura);
 *   `figura: undefined`     REMOVER a figura — `undefined` e não `null` de
 *                           propósito: `JSON.stringify` some com a chave, e o
 *                           documento salvo volta a ser o de um bloco comum;
 *   `figura: {tipo,…}`      gravar esta figura;
 *   `repintar`              se o PAINEL precisa ser remontado. Uma configuração
 *                           não precisa (os controles já mostram o que o usuário
 *                           acabou de mexer) — e remontar tiraria o foco de quem
 *                           está alternando várias caixinhas seguidas.
 *
 * Quem grava é o painel, com o `state` dele.
 *
 * @param {object} entrada
 * @param {string} entrada.acao
 * @param {object|null} [entrada.figura]  o `dados.figura` atual (cru)
 * @param {string} [entrada.tipo]         tipo escolhido no `<select>` (ação aplicar)
 * @param {number} [entrada.altura]
 * @param {string} [entrada.chave]        chave da configuração (ação opcao)
 * @param {*}      [entrada.valor]        valor dela
 * @param {object|null} [entrada.candidate]  para o padrão do `enforce1to1`
 */
export function figuraDaAcao({
  acao,
  altura,
  tipo,
  figura,
  chave,
  valor,
  candidate = null,
}: {
  acao: string;
  altura?: number;
  tipo?: string;
  figura?: unknown;
  chave?: string;
  valor?: unknown;
  candidate?: CandidatoFigura | null;
}): DecisaoFigura {
  const atual = normalizarFigura(figura);
  const semMudanca = { mudou: false, figura: undefined, repintar: false };
  if (acao === 'remover') return { mudou: !!atual, figura: undefined, repintar: !!atual };
  if (acao === 'altura') {
    if (!atual) return semMudanca;
    const nova = Number.isFinite(altura) ? altura! : atual.altura ?? ALTURA_PADRAO;
    return { mudou: true, figura: { ...atual, altura: nova }, repintar: true };
  }
  if (acao === 'opcao') {
    if (!atual || !chave) return semMudanca;
    const mexidas = { ...atual.opcoes, [chave]: valor };
    const delta = opcoesAlteradas({ tipo: atual.tipo, candidate, opcoes: mexidas });
    return { mudou: true, figura: { ...atual, opcoes: delta }, repintar: false };
  }
  if (acao === 'aplicar') {
    const escolhido = String(tipo ?? '').trim();
    if (!escolhido) return semMudanca;
    if (atual && atual.tipo === escolhido) return semMudanca;
    // Tipo novo, opções de volta ao padrão: as chaves de um tipo não valem para
    // o outro, e `normalizarFigura` descartaria o resto de qualquer forma.
    return {
      mudou: true,
      figura: { tipo: escolhido, altura: atual?.altura ?? ALTURA_PADRAO, opcoes: {} },
      repintar: true,
    };
  }
  return semMudanca;
}
