// Tela enxuta do orientador: o orientador só lê, comenta, carimba e devolve.
// Parte pura (modoOrientador) + montagem de DOM (montarBarraOrientador).
// Não registra nada: a fiação é do integrador.
import { CARIMBOS_PADRAO, type Carimbo } from '../revisoes/carimbos.mts';
import { blocoEmFoco, type Rodada } from '../revisoes/rodada.mts';

export const ATRIBUTO_MODO_ORIENTADOR = 'data-modo-orientador';

/** Elementos da bancada que somem para o orientador. */
export const SELETORES_OCULTOS: readonly string[] = Object.freeze([
  '#paleta',                 // paleta de blocos (Inserir)
  '#inspetor',               // configurações do bloco / template
  '#painel-referencias',     // gerenciador de referências
  '#mat-painel',             // editor de equação (código LaTeX)
  '.painel-dir',             // painel direito: inspetor/aparência
  '.trilho:not(.trilho-esq)', // trilho do painel direito
  '.reguas-camada', '.regua-h', '.regua-v', // régua (ui/reguas-pagina.ts)
  '#ribbon-editor',          // faixa de ferramentas (Inserir/Formatar): o orientador só comenta
  '.codigo-latex', '[data-latex-codigo]', '[data-aba="latex"]', // código LaTeX
  '[data-config-template]', '.config-template',
]);
/** O que permanece (documentação/teste). */
export const SELETORES_VISIVEIS: readonly string[] = Object.freeze([
  '.folha', '.area', '.sugerir-barra', '.barra-orientador', '[data-revisao]',
]);

export interface EntradaOrientador { ativo?: boolean; rodada?: Rodada; carimbos?: readonly Carimbo[] }
export interface EstadoOrientador {
  ativo: boolean;
  /** Valor do atributo no body ("sim"/"nao"). */
  atributo: 'sim' | 'nao';
  ocultar: readonly string[];
  visivel: { texto: boolean; comentarios: boolean; carimbos: boolean; devolver: boolean; recado: boolean };
  recado: string;
  numeroRodada: number | null;
  carimbos: readonly Carimbo[];
  /** Regra CSS pronta (uma por seletor), vazia se inativo. */
  css: string;
}

export function modoOrientador(e: EntradaOrientador | null | undefined): EstadoOrientador {
  const ativo = !!e?.ativo, r = e?.rodada;
  const ocultar = ativo ? SELETORES_OCULTOS : [];
  return {
    ativo, atributo: ativo ? 'sim' : 'nao', ocultar,
    visivel: { texto: true, comentarios: true, carimbos: ativo, devolver: ativo, recado: ativo && !!r?.recado },
    recado: r?.recado ?? '', numeroRodada: r?.numero ?? null,
    carimbos: e?.carimbos ?? CARIMBOS_PADRAO,
    css: ocultar.length ? `${ocultar.map(s => `body[${ATRIBUTO_MODO_ORIENTADOR}="sim"] ${s}`).join(',\n')} { display: none; }` : '',
  };
}

/** Aplica/retira o atributo no body (ou outro elemento). */
export function aplicarModoOrientador(alvo: { setAttribute(n: string, v: string): void }, e: EntradaOrientador): EstadoOrientador {
  const est = modoOrientador(e);
  alvo.setAttribute(ATRIBUTO_MODO_ORIENTADOR, est.atributo);
  return est;
}

export interface OpcoesBarraOrientador {
  carimbos?: readonly Carimbo[];
  rodada?: Rodada;
  aoCarimbar: (carimboId: string) => void;
  aoDevolver: () => void;
  aoAprovarCapitulo?: () => void;
}
export interface BarraOrientador { raiz: HTMLElement; atualizar(o: { rodada?: Rodada }): void; emFoco(blocoId: string, capituloId?: string): boolean }

/** Monta a barra: recado da rodada, carimbos de 1 clique, Aprovar capítulo e Devolver. */
export function montarBarraOrientador(container: HTMLElement, o: OpcoesBarraOrientador): BarraOrientador {
  const doc = container.ownerDocument;
  const el = (tag: string, cls: string, txt?: string) => { const x = doc.createElement(tag); x.className = cls; if (txt !== undefined) x.textContent = txt; return x; };
  const raiz = el('div', 'barra-orientador');
  raiz.setAttribute('role', 'toolbar'); raiz.setAttribute('aria-label', 'Revisão do orientador');
  const recado = el('p', 'barra-orientador-recado'); recado.setAttribute('role', 'note');
  const carimbosEl = el('div', 'barra-orientador-carimbos');
  const acoes = el('div', 'barra-orientador-acoes');
  let rodada = o.rodada;
  const pintarRecado = () => {
    recado.textContent = rodada?.recado ? `Rodada ${rodada.numero}: ${rodada.recado}` : '';
    (recado as HTMLElement).hidden = !rodada?.recado;
  };
  for (const c of o.carimbos ?? CARIMBOS_PADRAO) {
    const b = el('button', `barra-orientador-carimbo prioridade-${c.prioridade}`, c.rotulo) as HTMLButtonElement;
    b.type = 'button'; b.title = c.mensagem; b.setAttribute('data-carimbo', c.id);
    b.addEventListener('click', () => o.aoCarimbar(c.id));
    carimbosEl.appendChild(b);
  }
  if (o.aoAprovarCapitulo) {
    const a = el('button', 'barra-orientador-aprovar', 'Aprovar capítulo') as HTMLButtonElement;
    a.type = 'button'; a.addEventListener('click', () => o.aoAprovarCapitulo!()); acoes.appendChild(a);
  }
  const d = el('button', 'barra-orientador-devolver', 'Devolver') as HTMLButtonElement;
  d.type = 'button'; d.addEventListener('click', () => o.aoDevolver()); acoes.appendChild(d);
  raiz.append(recado, carimbosEl, acoes); pintarRecado();
  container.appendChild(raiz);
  return {
    raiz,
    atualizar: n => { rodada = n.rodada; pintarRecado(); },
    emFoco: (b, c) => blocoEmFoco(rodada, b, c),
  };
}
