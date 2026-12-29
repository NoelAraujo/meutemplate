/**
 * Modos de navegação compactos da barra de Estrutura:
 *   · Sumário (Capítulos / Seções / Subseções com filtro de profundidade)
 *   · Blocos (árvore completa com drag-and-drop + busca instantânea)
 *   · Figuras (índice de Figuras, Tabelas, Equações e Destaques)
 *   · Páginas (grade de miniaturas estruturais das folhas)
 */
import * as st from '../state.ts';
import type { BlocoEstado } from '../state.ts';
import { TIPO_BLOCO } from '../constants.ts';
import { textoSimples } from '../inline.ts';
import { htmlMatematica } from '../matematica.ts';
import { linhasComFigura } from '../blocks/prancha.mts';
import { entradasDoSumarioLatex, temFolhasPosicionaisLatex, type EntradaSumarioLatex } from '../latex/sumario.mts';
import { pecasDoBloco } from '../latex/paragrafo-impresso.mts';
import { numerarBlocos } from '../paginar/numeracao.ts';
import type { PaginaFinal } from '../paginar.ts';

export type ModoEstrutura = 'sumario' | 'blocos' | 'elementos' | 'paginas';
type FiltroElemento = 'todos' | 'figura' | 'tabela' | 'equacao' | 'destaque';

const CHAVE_MODO = 'artbook-estrutura-modo';

const NIVEIS_TITULO: Record<string, number> = {
  [TIPO_BLOCO.CAPA]: 1,
  [TIPO_BLOCO.CAPITULO]: 1,
  [TIPO_BLOCO.SECAO]: 2,
  [TIPO_BLOCO.SUBSECAO]: 3,
  [TIPO_BLOCO.SUBSUBSECAO]: 4,
  [TIPO_BLOCO.SUBSUBSUBSECAO]: 4,
};

export interface OpcoesModosEstrutura {
  elNav: HTMLElement | null;
  elVista: HTMLElement | null;
  elLista: HTMLElement;
  numeros: () => Map<string, string>;
  paginas: () => PaginaFinal[];
  selecionarBloco: (id: string) => void;
  irParaPagina: (numero: number) => void;
}

const normalizarBusca = (texto: string): string =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLowerCase();

function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe = '', texto = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (classe) node.className = classe;
  if (texto) node.textContent = texto;
  return node;
}

function lerModoSalvo(): ModoEstrutura {
  try {
    const salvo = localStorage.getItem(CHAVE_MODO);
    if (salvo === 'sumario' || salvo === 'blocos' || salvo === 'elementos' || salvo === 'paginas') return salvo;
  } catch { /* sem localStorage */ }
  return 'blocos';
}

function salvarModo(modo: ModoEstrutura): void {
  try { localStorage.setItem(CHAVE_MODO, modo); } catch { /* ignora */ }
}

function mapaPaginasDosBlocos(paginas: readonly PaginaFinal[]): Map<string, number> {
  const mapa = new Map<string, number>();
  for (let i = 0; i < paginas.length; i++) {
    const p = paginas[i];
    const num = p.numero ?? i + 1;
    if (p.capituloId && !mapa.has(p.capituloId)) mapa.set(p.capituloId, num);
    if (p.paginaEspecial?.blocoId && !mapa.has(p.paginaEspecial.blocoId)) mapa.set(p.paginaEspecial.blocoId, num);
    for (const item of [...(p.texto?.itens ?? []), ...(p.nota?.itens ?? [])]) {
      for (const id of (item?.f?.membros as string[] | undefined) ?? [item?.f?.id]) {
        if (id && !mapa.has(id)) mapa.set(id, num);
      }
    }
  }
  return mapa;
}

function numerosDasEntradas(entradas: readonly EntradaSumarioLatex[]): Map<string, string> {
  const blocos = entradas.map((e) => ({
    id: e.id,
    tipo: e.tipo,
    dados: {
      titulo: e.titulo,
      ...(e.semNumero ? { semNumero: true } : {}),
      ...(e.parte ? { parte: e.parte } : {}),
      ...(e.numero ? { numero: e.numero } : {}),
      ...(e.prefixo ? { prefixo: e.prefixo } : {}),
      ...(e._posTextual ? { _posTextual: e._posTextual } : {}),
    },
  }));
  return numerarBlocos({ blocks: blocos, estilo: st.doc.estilo }).numeros;
}

function resumoDoBloco(b: BlocoEstado): string {
  const d = b.dados ?? {};
  if (b.tipo === TIPO_BLOCO.CAPA) return textoSimples(d.titulo || d.etiqueta || 'Capa');
  if (b.tipo in NIVEIS_TITULO) return textoSimples(d.titulo || '(sem título)');
  if (b.tipo === TIPO_BLOCO.FIGURA) return textoSimples(d.legenda || d.imagem || '(figura)');
  if (b.tipo === TIPO_BLOCO.PRANCHA) {
    const qtd = linhasComFigura(d).length;
    const tit = textoSimples(d.titulo || '');
    return tit ? `${tit}${qtd > 1 ? ` (${qtd} subfig.)` : ''}` : `Figura composta (${qtd})`;
  }
  if (b.tipo === TIPO_BLOCO.TABELA) return textoSimples(d.legenda || '(tabela)');
  if (b.tipo === TIPO_BLOCO.EQUACAO) return String(d.latex || '(equação)').trim();
  if (b.tipo === TIPO_BLOCO.NOTA_LATERAL) return textoSimples(d.titulo || d.corpo || '(destaque)');
  if (b.tipo === TIPO_BLOCO.CODIGO) return textoSimples(d.titulo || d.codigo || '(código)');
  return textoSimples(d.texto || d.itens || d.titulo || b.tipo);
}

// Nas folhas posicionadas, vincule a entrada ao trecho que a pessoa pode selecionar.
function elementosDoDocumento(): BlocoEstado[] {
  if (!temFolhasPosicionaisLatex(st.doc.metadadosAcademicos, st.doc.blocks)) return st.doc.blocks;
  // Uma fórmula é um trecho do parágrafo; a legenda é o parágrafo inteiro.
  const inteiros = new Map(st.doc.blocks.map((b) => [b.id, String(b.dados.texto ?? '').trim()]));
  const legendados = new Set<string>();
  const blocos = st.doc.blocks.flatMap((b): BlocoEstado[] => {
    const pecas = pecasDoBloco(b);
    return pecas.length < 2 ? [b] : pecas.map(({ texto, pos: posLatex }) => ({ ...b, dados: { texto, posLatex } }));
  });
  const pos = (b: BlocoEstado) => b.dados.posLatex as { pagina: number; y: number; x: number; formula?: number; latex?: string };
  const temFonte = blocos.some(b => pos(b)?.latex);
  const ilustradas = new Set(blocos.filter(b => b.tipo === TIPO_BLOCO.FIGURA).map(b => pos(b)?.pagina));
  const elementos: BlocoEstado[] = [];
  for (const [i,b] of blocos.entries()) {
    const p = pos(b);
    if (!p || b.tipo !== TIPO_BLOCO.PARAGRAFO) { elementos.push(b); continue; }
    const texto = String(b.dados.texto ?? '').trim();
    const legenda = legendados.has(b.id) ? '' : inteiros.get(b.id)!;
    legendados.add(b.id);
    const tabela = /^(Table|Tabela|Quadro)\s+[\d.]+\s*[:–—-]/iu.test(legenda);
    if (tabela || (!ilustradas.has(p.pagina) && /^(Figure|Figura|Fig\.)\s+[\d.]+\s*[:–—-]/iu.test(legenda))) {
      elementos.push({ ...b, tipo: tabela ? TIPO_BLOCO.TABELA : TIPO_BLOCO.FIGURA, dados: { legenda } });
    }
    if (p.latex) {
      elementos.push({ ...b, tipo: TIPO_BLOCO.EQUACAO, dados: { latex: p.latex } });
      continue;
    }
    if (temFonte && texto.startsWith('=')) continue;
    if (!/^[=≈≤≥]/u.test(texto) || !i) continue;
    const anterior = blocos[i-1];
    if (pos(anterior)?.pagina !== p.pagina || pos(anterior).y !== p.y) continue;
    const partes = [String(anterior.dados.texto ?? ''), texto];
    for (let j=i+1; j<blocos.length; j++) {
      const proximo = pos(blocos[j]);
      const valor = String(blocos[j].dados.texto ?? '').trim();
      if (!proximo || proximo.pagina !== p.pagina || proximo.y !== p.y ||
          proximo.x - pos(blocos[j-1]).x > 55 || /^(?:[.,;]|and\b|from\b)/iu.test(valor)) break;
      if (p.formula && proximo.formula && p.formula !== proximo.formula) break;
      partes.push(valor);
    }
    elementos.push({ ...b, tipo: TIPO_BLOCO.EQUACAO, dados: { latex: partes.join(' ') } });
  }
  return elementos;
}

function categoriaElemento(b: BlocoEstado): Exclude<FiltroElemento, 'todos'> | null {
  if (b.tipo === TIPO_BLOCO.FIGURA || b.tipo === TIPO_BLOCO.PRANCHA) return 'figura';
  if (b.tipo === TIPO_BLOCO.TABELA) return 'tabela';
  if (b.tipo === TIPO_BLOCO.EQUACAO) return 'equacao';
  if (b.tipo === TIPO_BLOCO.NOTA_LATERAL) return 'destaque';
  return null;
}

export function criarModosEstrutura(opcoes: OpcoesModosEstrutura) {
  const { elNav, elVista, elLista, numeros, paginas, selecionarBloco, irParaPagina } = opcoes;
  if (!elNav || !elVista) {
    return { atualizar: () => {}, atualizarSelecao: () => {} };
  }

  let modo: ModoEstrutura = lerModoSalvo();
  let profundidade = 3; // 1=Cap, 2=Seç, 3=Subseções+
  let filtroElem: FiltroElemento = 'todos';
  let busca = '';

  const elBusca = elNav.querySelector<HTMLInputElement>('#estrutura-busca');
  const elSubbarra = elNav.querySelector<HTMLElement>('#estrutura-subbarra');
  const botoesModo = [...elNav.querySelectorAll<HTMLButtonElement>('[data-estrutura-modo]')];

  function renderSubbarra(): void {
    if (!elSubbarra) return;
    elSubbarra.textContent = '';

    if (modo === 'sumario') {
      elSubbarra.hidden = false;
      const itens: Array<[number, string]> = [[1, 'Capítulos'], [2, 'Seções'], [3, 'Tudo']];
      for (const [valor, rotulo] of itens) {
        const btn = el('button', `estrutura-chip${profundidade === valor ? ' ativo' : ''}`, rotulo);
        btn.type = 'button';
        btn.addEventListener('click', () => { profundidade = valor; atualizar(); });
        elSubbarra.append(btn);
      }
      return;
    }

    if (modo === 'elementos') {
      elSubbarra.hidden = false;
      const elems = elementosDoDocumento().filter((b) => categoriaElemento(b) !== null);
      const contar = (k: FiltroElemento) => (k === 'todos' ? elems.length : elems.filter((b) => categoriaElemento(b) === k).length);
      const chips: Array<[FiltroElemento, string]> = [
        ['todos', 'Todos'],
        ['figura', 'Figuras'],
        ['tabela', 'Tabelas'],
        ['equacao', 'Equações'],
        ['destaque', 'Destaques'],
      ];
      for (const [chave, rotulo] of chips) {
        const btn = el('button', `estrutura-chip${filtroElem === chave ? ' ativo' : ''}`, `${rotulo} (${contar(chave)})`);
        btn.type = 'button';
        btn.addEventListener('click', () => { filtroElem = chave; atualizar(); });
        elSubbarra.append(btn);
      }
      return;
    }

    elSubbarra.hidden = true;
  }

  function renderSumario(mapaPag: Map<string, number>, nums: Map<string, string>, q: string): void {
    const frag = document.createDocumentFragment();
    let total = 0;
    const profundidadeMax = profundidade === 3 ? 4 : profundidade;
    const posicional = temFolhasPosicionaisLatex(st.doc.metadadosAcademicos, st.doc.blocks);
    // Importação compilada: os títulos não são blocos do editor; a estrutura veio
    // do parser e mora no metadado, mapeada para a página/bloco posicional.
    const entradas = posicional ? entradasDoSumarioLatex(st.doc.metadadosAcademicos, st.doc.blocks) : [];
    const numsLatex = entradas.length ? numerosDasEntradas(entradas) : new Map<string, string>();

    const itemDoSumario = (opcoes: {
      id: string; nivel: number; numero: string; titulo: string; pagina?: number;
      capa: boolean; selecionado: boolean; aoClicar: () => void;
    }): void => {
      const item = el('button', `estrutura-toc-item nivel-${opcoes.nivel}`);
      item.type = 'button';
      item.dataset.id = opcoes.id;
      item.setAttribute('aria-selected', String(opcoes.selecionado));
      if (opcoes.capa) {
        item.append(el('span', 'estrutura-toc-badge', 'Capa'));
      } else if (opcoes.numero) {
        item.append(el('span', 'estrutura-toc-num', opcoes.numero));
      }
      item.append(el('span', 'estrutura-toc-tit', opcoes.titulo));
      if (opcoes.pagina) item.append(el('span', 'estrutura-toc-pag', `p. ${opcoes.pagina}`));
      item.addEventListener('click', opcoes.aoClicar);
      frag.append(item);
      total += 1;
    };

    for (const e of entradas) {
      if (!q && e.nivel > profundidadeMax) continue;
      const capa = e.tipo === TIPO_BLOCO.CAPA;
      // Se o PDF compilado mostra o título sem número, o Sumário também mostra.
      const num = capa || e.numerado === false ? '' : (numsLatex.get(e.id) || '');
      const titulo = textoSimples(e.titulo || (capa ? 'Capa' : '(sem título)'));
      if (q && !normalizarBusca(`${num} ${titulo}`).includes(q)) continue;
      const pag = e.pagina !== undefined ? e.pagina + 1 : (e.blocoId ? mapaPag.get(e.blocoId) : undefined);
      const alvo = e.blocoId;
      itemDoSumario({
        id: alvo ?? e.id,
        nivel: e.nivel,
        numero: num,
        titulo,
        pagina: pag,
        capa,
        selecionado: !!alvo && st.selecao === alvo,
        aoClicar: () => {
          if (pag && posicional) irParaPagina(pag);
          if (alvo) selecionarBloco(alvo);
        },
      });
    }

    for (const b of st.doc.blocks) {
      const nivel = NIVEIS_TITULO[b.tipo];
      if (!nivel) continue;
      if (!q && nivel > profundidadeMax) continue;
      const num = nums.get(b.id) || '';
      const titulo = resumoDoBloco(b);
      if (q && !normalizarBusca(`${num} ${titulo}`).includes(q)) continue;
      itemDoSumario({
        id: b.id,
        nivel,
        numero: num,
        titulo,
        pagina: mapaPag.get(b.id),
        capa: b.tipo === TIPO_BLOCO.CAPA,
        selecionado: st.selecao === b.id,
        aoClicar: () => selecionarBloco(b.id),
      });
    }

    elVista!.textContent = '';
    if (!total) {
      elVista!.append(el('p', 'estrutura-vazio', q ? 'Nenhum título encontrado.' : 'Sem títulos neste documento.'));
    } else {
      elVista!.append(frag);
    }
  }

  function renderElementos(mapaPag: Map<string, number>, nums: Map<string, string>, q: string): void {
    const frag = document.createDocumentFragment();
    let total = 0;
    for (const original of st.doc.blocks) {
      const pos = original.dados.posLatex as { pagina: number } | undefined;
      if (pos) mapaPag.set(original.id, pos.pagina + 1);
    }
    for (const b of elementosDoDocumento()) {
      const cat = categoriaElemento(b);
      if (!cat) continue;
      if (filtroElem !== 'todos' && cat !== filtroElem) continue;
      const numBruto = nums.get(b.id) || '';
      const rotulo = cat === 'equacao'
        ? (numBruto ? (/\bequa/iu.test(numBruto) ? numBruto : `Equação ${numBruto}`) : 'Equação')
        : (numBruto || (cat === 'destaque' ? 'Destaque' : cat === 'figura' ? 'Figura' : 'Tabela'));
      const texto = resumoDoBloco(b);
      if (q && !normalizarBusca(`${rotulo} ${texto}`).includes(q)) continue;

      const card = el('button', 'estrutura-elem-card');
      card.type = 'button';
      card.dataset.id = b.id;
      card.setAttribute('aria-selected', String(st.selecao === b.id));
      const topo = el('span', 'estrutura-elem-topo');
      topo.append(el('span', 'estrutura-elem-badge', rotulo));
      const pag = mapaPag.get(b.id);
      if (pag) topo.append(el('span', 'estrutura-toc-pag', `p. ${pag}`));
      if (cat === 'equacao' && texto) {
        const eq = el('span', 'estrutura-elem-eq');
        eq.innerHTML = htmlMatematica(texto, { exibicao: false, bloco: false, numero: '' });
        card.append(topo, eq);
      } else {
        card.append(topo, el('span', 'estrutura-elem-texto', texto));
      }
      card.addEventListener('click', () => {
        if (pag && temFolhasPosicionaisLatex(st.doc.metadadosAcademicos, st.doc.blocks)) irParaPagina(pag);
        selecionarBloco(b.id);
      });
      frag.append(card);
      total += 1;
    }
    elVista!.textContent = '';
    if (!total) {
      elVista!.append(el('p', 'estrutura-vazio', 'Nenhum elemento encontrado.'));
    } else {
      elVista!.append(frag);
    }
  }

  /** Folha (0-based) que o leitor está vendo, vinda do navegador de páginas. */
  let folhaVisivel = 0;
  /** Escolha explícita no preview: impede o scroll suave ou o par da esquerda de roubar o destaque. */
  let folhaEscolhida: { indice: number; ate: number } | null = null;
  const emPares = () => document.documentElement.dataset.paginasPares === 'sim'
    || document.documentElement.dataset.revista === 'sim';

  let timerAcompanhar: ReturnType<typeof setTimeout> | null = null;

  /** Destaca a miniatura da folha visível e a traz para a vista, sem roubar o foco. */
  function acompanharFolha(rolar: boolean): void {
    if (modo !== 'paginas' || elVista!.hidden) return;
    let alvo: HTMLElement | null = null;
    for (const card of elVista!.querySelectorAll<HTMLElement>('.estrutura-mini-pag')) {
      const atual = card.querySelector<HTMLElement>('.estrutura-mini-folha')?.dataset.indiceFolha === String(folhaVisivel);
      card.classList.toggle('atual', atual);
      if (atual) { card.setAttribute('aria-current', 'page'); alvo = card; } else card.removeAttribute('aria-current');
    }
    if (timerAcompanhar !== null) { clearTimeout(timerAcompanhar); timerAcompanhar = null; }
    if (rolar && alvo) {
      const destino = alvo;
      timerAcompanhar = setTimeout(() => {
        timerAcompanhar = null;
        if (destino.isConnected && modo === 'paginas' && !elVista!.hidden) {
          destino.scrollIntoView({ block: 'nearest', behavior: 'auto' });
        }
      }, 120);
    }
  }

  window.addEventListener('artbook:pagina-visivel', (e) => {
    const indice = (e as CustomEvent<{ indice: number }>).detail.indice;
    const mesmoPar = (a: number, b: number) => emPares() && Math.floor(a / 2) === Math.floor(b / 2);
    if (folhaEscolhida) {
      if (indice === folhaEscolhida.indice || mesmoPar(indice, folhaEscolhida.indice)) {
        folhaVisivel = folhaEscolhida.indice;
        folhaEscolhida = null;
        acompanharFolha(false);
        return;
      }
      if (Date.now() < folhaEscolhida.ate) return;
      folhaEscolhida = null;
    }
    if (mesmoPar(indice, folhaVisivel)) return;
    folhaVisivel = indice;
    acompanharFolha(true);
  });

  let obsMiniaturas: IntersectionObserver | null = null;
  let obsTamanhoGrade: ResizeObserver | null = null;
  let filaMiniaturas: HTMLElement[] = [];
  let agendadoMiniatura: number | null = null;
  let agendadoEscala: number | null = null;
  const usarIdle = typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function';

  function atualizarEscalasMiniaturas(): void {
    agendadoEscala = null;
    if (!elVista) return;
    for (const slot of elVista.querySelectorAll<HTMLElement>('.estrutura-mini-folha[data-renderizada="1"]')) {
      const clone = slot.firstElementChild as HTMLElement | null;
      if (!clone) continue;
      const larguraOrigem = Number(clone.dataset.larguraOrigem) || 794;
      const larguraSlot = slot.clientWidth;
      if (larguraSlot > 0) clone.style.transform = `scale(${(larguraSlot / larguraOrigem).toFixed(4)})`;
    }
  }

  function drenarFilaMiniaturas(): void {
    agendadoMiniatura = null;
    while (filaMiniaturas.length) {
      const slot = filaMiniaturas.shift()!;
      if (!slot.isConnected || slot.dataset.renderizada === '1') continue;
      montarMiniaturaReal(slot, Number(slot.dataset.indiceFolha));
      break; // uma folha por quadro/fatia ociosa para não travar a rolagem
    }
    if (filaMiniaturas.length) agendarFilaMiniaturas();
  }

  function agendarFilaMiniaturas(): void {
    if (agendadoMiniatura !== null) return;
    agendadoMiniatura = usarIdle
      ? window.requestIdleCallback(drenarFilaMiniaturas, { timeout: 250 })
      : window.requestAnimationFrame(drenarFilaMiniaturas);
  }

  function desconectarMiniaturas(): void {
    obsMiniaturas?.disconnect();
    obsMiniaturas = null;
    obsTamanhoGrade?.disconnect();
    obsTamanhoGrade = null;
    filaMiniaturas = [];
    if (agendadoEscala !== null) {
      window.cancelAnimationFrame(agendadoEscala);
      agendadoEscala = null;
    }
    if (timerAcompanhar !== null) {
      clearTimeout(timerAcompanhar);
      timerAcompanhar = null;
    }
    if (agendadoMiniatura !== null) {
      if (usarIdle && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(agendadoMiniatura);
      else window.cancelAnimationFrame(agendadoMiniatura);
      agendadoMiniatura = null;
    }
  }

  function montarMiniaturaReal(slot: HTMLElement, indiceFolha: number): void {
    if (slot.dataset.renderizada === '1') return;
    const folhasReais = document.querySelectorAll<HTMLElement>('#paginas > .papel');
    const origem = folhasReais[indiceFolha];
    if (!origem) return;
    // Folha recolhida não tem medida: vale a de uma que esteja à mostra.
    const medida = origem.offsetWidth ? origem : [...folhasReais].find((folha) => folha.offsetWidth) ?? origem;
    const larguraOrigem = medida.offsetWidth || 794;
    const alturaOrigem = medida.offsetHeight || 1123;
    const larguraSlot = slot.clientWidth || 108;
    const escala = larguraSlot / larguraOrigem;

    const clone = origem.cloneNode(true) as HTMLElement;
    clone.removeAttribute('id');
    clone.classList.add('estrutura-mini-clone');
    clone.style.width = `${larguraOrigem}px`;
    clone.style.height = `${alturaOrigem}px`;
    clone.dataset.larguraOrigem = String(larguraOrigem);
    clone.style.transform = `scale(${escala.toFixed(4)})`;
    clone.style.transformOrigin = 'top left';
    clone.style.margin = '0';
    clone.style.boxShadow = 'none';
    clone.style.display = 'block';
    clone.style.visibility = 'visible';
    clone.classList.remove('pretextual-empilhada-oculta', 'capitulo-empilhada-oculta', 'postextual-empilhada-oculta', 'folha-unica-oculta');
    clone.inert = true;
    clone.setAttribute('aria-hidden', 'true');
    for (const edit of clone.querySelectorAll('[contenteditable]')) edit.removeAttribute('contenteditable');
    for (const comId of clone.querySelectorAll('[id]')) comId.removeAttribute('id');
    for (const lixo of clone.querySelectorAll('.tabela-acoes, .prancha-adicionar, .folha-barra, .pretextuais-leque, .capitulos-leque, .postextuais-leque, .pilha-capitulo-controle')) {
      lixo.remove();
    }

    slot.textContent = '';
    slot.style.aspectRatio = `${larguraOrigem} / ${alturaOrigem}`;
    slot.append(clone);
    slot.dataset.renderizada = '1';
  }

  function renderPaginas(q: string): void {
    desconectarMiniaturas();
    const grade = el('div', 'estrutura-grade-paginas');
    const lista = paginas();
    const selPag = st.selecao ? mapaPaginasDosBlocos(lista).get(st.selecao) : null;
    const slotsParaObservar: HTMLElement[] = [];
    let total = 0;

    for (let idx = 0; idx < lista.length; idx++) {
      const p = lista[idx];
      const numPag = p.numero ?? idx + 1;
      const itens = [...(p.texto?.itens ?? []), ...(p.nota?.itens ?? [])];
      let tituloPag = p.paginaEspecial?.titulo || '';
      if (p.capituloId) {
        const cap = st.blocoPorId(p.capituloId);
        if (cap) tituloPag = resumoDoBloco(cap);
      }
      if (!tituloPag) {
        for (const it of itens) {
          if (it?.f?.id) {
            const blk = st.blocoPorId(it.f.id);
            if (blk && blk.tipo in NIVEIS_TITULO) { tituloPag = resumoDoBloco(blk); break; }
          }
        }
      }
      const rotuloPag = tituloPag || `Página ${numPag}`;
      if (q && !normalizarBusca(`${numPag} ${rotuloPag}`).includes(q)) continue;

      const card = el('button', 'estrutura-mini-pag');
      card.type = 'button';
      card.dataset.pagina = String(numPag);
      card.setAttribute('aria-selected', String(selPag === numPag));

      const folha = el('span', 'estrutura-mini-folha');
      folha.dataset.indiceFolha = String(idx);
      slotsParaObservar.push(folha);

      const rodape = el('span', 'estrutura-mini-rodape');
      rodape.append(el('strong', '', String(numPag).padStart(2, '0')), el('span', '', rotuloPag));

      card.append(folha, rodape);
      card.addEventListener('click', () => {
        folhaVisivel = idx;
        folhaEscolhida = { indice: idx, ate: Date.now() + 900 };
        acompanharFolha(false);
        irParaPagina(numPag);
      });
      grade.append(card);
      total += 1;
    }
    elVista!.textContent = '';
    if (!total) {
      elVista!.append(el('p', 'estrutura-vazio', 'Nenhuma página encontrada.'));
      return;
    }
    elVista!.append(grade);
    acompanharFolha(true);

    if (typeof ResizeObserver !== 'undefined') {
      obsTamanhoGrade = new ResizeObserver(() => {
        if (agendadoEscala !== null) return;
        agendadoEscala = window.requestAnimationFrame(atualizarEscalasMiniaturas);
      });
      obsTamanhoGrade.observe(grade);
    }

    const raizScroll = elVista!.closest('.painel') ?? null;
    if (typeof IntersectionObserver !== 'undefined') {
      obsMiniaturas = new IntersectionObserver((entradas) => {
        for (const entrada of entradas) {
          const slot = entrada.target as HTMLElement;
          if (!entrada.isIntersecting) {
            if (slot.dataset.renderizada === '1') {
              slot.textContent = '';
              delete slot.dataset.renderizada;
            }
            const pos = filaMiniaturas.indexOf(slot);
            if (pos >= 0) filaMiniaturas.splice(pos, 1);
            continue;
          }
          if (slot.dataset.renderizada === '1') continue;
          if (!filaMiniaturas.includes(slot)) filaMiniaturas.push(slot);
        }
        if (filaMiniaturas.length) agendarFilaMiniaturas();
      }, { root: raizScroll, rootMargin: '420px 0px' });
      for (const slot of slotsParaObservar) obsMiniaturas.observe(slot);
    } else {
      for (const slot of slotsParaObservar.slice(0, 12)) {
        montarMiniaturaReal(slot, Number(slot.dataset.indiceFolha));
      }
    }
  }

  function renderBuscaBlocos(mapaPag: Map<string, number>, nums: Map<string, string>, q: string): void {
    const frag = document.createDocumentFragment();
    let total = 0;
    for (let i = 0; i < st.doc.blocks.length; i++) {
      const b = st.doc.blocks[i];
      const num = nums.get(b.id) || '';
      if (b.tipo !== TIPO_BLOCO.CAPA && b.tipo in NIVEIS_TITULO) continue;
      const texto = resumoDoBloco(b);
      if (!normalizarBusca(`${b.tipo} ${num} ${texto}`).includes(q)) continue;
      const item = el('button', 'estrutura-toc-item');
      item.type = 'button';
      item.dataset.id = b.id;
      item.setAttribute('aria-selected', String(st.selecao === b.id));
      item.append(
        el('span', 'estrutura-toc-num', num || String(i + 1)),
        el('span', 'estrutura-toc-tit', texto),
      );
      const pag = mapaPag.get(b.id);
      if (pag) item.append(el('span', 'estrutura-toc-pag', `p. ${pag}`));
      item.addEventListener('click', () => selecionarBloco(b.id));
      frag.append(item);
      total += 1;
      if (total >= 120) break;
    }
    elVista!.textContent = '';
    if (!total) {
      elVista!.append(el('p', 'estrutura-vazio', 'Nenhum bloco encontrado.'));
    } else {
      elVista!.append(frag);
    }
  }

  function atualizar(): void {
    for (const btn of botoesModo) {
      const ativo = btn.dataset.estruturaModo === modo;
      btn.classList.toggle('ativo', ativo);
      btn.setAttribute('aria-selected', String(ativo));
    }
    renderSubbarra();

    const q = normalizarBusca(busca.trim());
    const mostrarArvorePadrao = modo === 'blocos' && !q;
    if (modo !== 'paginas') desconectarMiniaturas();
    elLista.hidden = !mostrarArvorePadrao;
    elVista!.hidden = mostrarArvorePadrao;
    if (mostrarArvorePadrao) return;

    const mapaPag = mapaPaginasDosBlocos(paginas());
    const nums = numeros();
    if (modo === 'sumario') renderSumario(mapaPag, nums, q);
    else if (modo === 'elementos') renderElementos(mapaPag, nums, q);
    else if (modo === 'paginas') renderPaginas(q);
    else renderBuscaBlocos(mapaPag, nums, q);
  }

  function atualizarSelecao(): void {
    if (elVista!.hidden) return;
    const sel = st.selecao;
    for (const item of elVista!.querySelectorAll<HTMLElement>('[aria-selected="true"]')) {
      item.setAttribute('aria-selected', 'false');
    }
    if (!sel) return;
    if (modo === 'paginas') {
      const pag = mapaPaginasDosBlocos(paginas()).get(sel);
      if (pag) {
        elVista!.querySelector<HTMLElement>(`[data-pagina="${pag}"]`)?.setAttribute('aria-selected', 'true');
      }
      return;
    }
    elVista!.querySelector<HTMLElement>(`[data-id="${sel}"]`)?.setAttribute('aria-selected', 'true');
  }

  for (const btn of botoesModo) {
    btn.addEventListener('click', () => {
      const proximo = btn.dataset.estruturaModo as ModoEstrutura | undefined;
      if (!proximo || proximo === modo) return;
      modo = proximo;
      salvarModo(modo);
      atualizar();
    });
  }

  elBusca?.addEventListener('input', () => {
    busca = elBusca.value;
    atualizar();
  });

  atualizar();
  return { atualizar, atualizarSelecao };
}
