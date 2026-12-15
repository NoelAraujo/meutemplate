// "+ Adicionar aqui": o botão de cada área da folha abre um menu pequeno e
// insere o bloco no fim DAQUELA área (grava `_area`).
import * as st from '../state.ts';
import { itensPermitidos, posicaoNoFimDaArea } from './area-folha.mts';

export interface OpcoesAreaFolha {
  paginas: HTMLElement;
  /** Tipos de bloco que o perfil do documento aceita. */
  tiposPermitidos(): ReadonlySet<string>;
  /** Insere o bloco na posição pedida (mesmo caminho do "+" e da paleta). */
  inserir(tipo: string, indice: number): void;
  renderizar(opcoes?: { inspetor?: boolean }): unknown;
}

export function criarAreaDaFolha({ paginas, tiposPermitidos, inserir, renderizar }: OpcoesAreaFolha) {
  let menu: HTMLElement | null = null;
  let retanguloDoMousedown: DOMRect | null = null;
  const fechar = () => { menu?.remove(); menu = null; };

  function inserirNaArea(folhaId: string, areaId: string, tipo: string, dados?: Record<string, unknown>): void {
    const indiceFolha = st.doc.blocks.findIndex((b) => b.id === folhaId);
    if (indiceFolha < 0) return;
    const indice = posicaoNoFimDaArea(st.doc.blocks, indiceFolha, areaId);
    const antes = new Set(st.doc.blocks.map((b) => b.id));
    inserir(tipo, indice);
    const novo = st.doc.blocks.find((b) => !antes.has(b.id));
    if (!novo) return;
    st.updateDados(novo.id, '_area', areaId);
    for (const [campo, valor] of Object.entries(dados ?? {})) st.updateDados(novo.id, campo, valor);
    st.salvar();
    renderizar({ inspetor: true });
  }

  function abrir(clicado: HTMLElement): void {
    fechar();
    const folha = clicado.closest<HTMLElement>('.folha-atividade[data-id]');
    const areaId = clicado.dataset.adicionarArea;
    if (!folha || !areaId) return;
    // O clique pode redesenhar a folha (selecionar o bloco): ancora no botão VIVO.
    const botao = paginas.querySelector<HTMLElement>(
      `.folha-atividade[data-id="${CSS.escape(folha.dataset.id!)}"] [data-adicionar-area="${CSS.escape(areaId)}"]`,
    ) ?? clicado;
    const el = document.createElement('div');
    el.className = 'folha-area-menu';
    el.setAttribute('role', 'menu');
    el.setAttribute('aria-label', 'Adicionar bloco nesta área');
    const itens = itensPermitidos(tiposPermitidos());
    el.innerHTML = itens.map((i, n) => `<button type="button" role="menuitem" data-n="${n}">${i.rotulo}</button>`).join('');
    el.addEventListener('mousedown', (e) => e.preventDefault());
    el.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button[data-n]');
      if (!b) return;
      const item = itens[Number(b.dataset.n)];
      fechar();
      inserirNaArea(folha.dataset.id!, areaId, item.id, 'dados' in item ? item.dados : undefined);
    });
    el.addEventListener('keydown', (e) => {
      const bs = [...el.querySelectorAll<HTMLButtonElement>('button')];
      const i = bs.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'Escape') { e.preventDefault(); fechar(); botao.focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
    });
    document.body.append(el);
    menu = el;
    // Depois do redesenho o botão novo ainda não tem :hover (e não é medido): vale o retângulo do mousedown.
    const viva = botao.getBoundingClientRect();
    const r = viva.width ? viva : (retanguloDoMousedown ?? viva);
    el.style.left = `${Math.round(Math.max(8, Math.min(r.right - el.offsetWidth, window.innerWidth - el.offsetWidth - 8)))}px`;
    el.style.top = `${Math.round(r.bottom + 4 + el.offsetHeight > window.innerHeight ? Math.max(8, r.top - el.offsetHeight - 4) : r.bottom + 4)}px`;
    el.querySelector<HTMLButtonElement>('button')?.focus();
  }

  paginas.addEventListener('mousedown', (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-adicionar-area]') : null;
    retanguloDoMousedown = b ? b.getBoundingClientRect() : null;
  }, true);
  paginas.addEventListener('click', (e) => {
    const botao = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-adicionar-area]') : null;
    if (!botao) return;
    e.preventDefault(); e.stopPropagation();
    abrir(botao);
  });
  document.addEventListener('mousedown', (e) => { if (menu && e.target instanceof Node && !menu.contains(e.target)) fechar(); }, true);
  return { fechar };
}
