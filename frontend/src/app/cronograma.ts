import * as st from '../state.ts';
import { estado } from './estado.ts';
import { noModoColaborativo } from '../cola/modo.ts';
import { agendarAutoSalvar } from '../ui/persistencia.mts';
import { alternarPeriodo, editarAtividades, modeloCronograma, serializarAtividades } from '../blocks/cronograma.mts';
import { escaparSeletor } from '../ui/seletores.mts';
import { trazerFolhaDe } from '../ui/folha-unica.mts';

/** Edição na folha; todas as mudanças passam pelo estado e seu histórico. */
export function criarEdicaoCronograma(paginas: HTMLElement, renderizar: () => unknown): void {
  const podeEditar = () => !noModoColaborativo() || !!estado.salaColaborativa?.editavel;
  const blocoDe = (el: HTMLElement) => st.blocoPorId(el.closest<HTMLElement>('[data-id]')?.dataset.id);
  const salvar = (id: string, campo: string, valor: unknown, outros: Record<string, unknown> = {}) => {
    st.checkpoint();
    st.updateDados(id, campo, valor);
    for (const [chave, conteudo] of Object.entries(outros)) st.updateDados(id, chave, conteudo);
    st.selecionar(id);
    st.salvar();
    agendarAutoSalvar();
    renderizar();
  };
  const focarPeriodo = (id: string, linha: string, periodo: string) => {
    paginas.querySelector<HTMLButtonElement>(`.cronograma[data-id="${escaparSeletor(id)}"] [data-cronograma-linha="${escaparSeletor(linha)}"][data-cronograma-periodo="${escaparSeletor(periodo)}"]`)?.focus({preventScroll:true});
  };
  paginas.addEventListener('change', (e) => {
    const el = e.target as HTMLSelectElement | HTMLInputElement;
    if (!el.matches('[data-cronograma-config]') || !podeEditar()) return;
    const bloco = blocoDe(el);
    if (bloco?.tipo !== 'cronograma') return;
    const campo = el.dataset.cronogramaConfig!;
    if (campo === 'periodos') {
      const quantidade = Number(el.value);
      if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 36) {
        el.value = String(modeloCronograma(bloco.dados).quantidade);
        return;
      }
    }
    salvar(bloco.id, campo, el.value);
    paginas.querySelector<HTMLElement>(`.cronograma[data-id="${escaparSeletor(bloco.id)}"] [data-cronograma-config="${escaparSeletor(campo)}"]`)?.focus({preventScroll:true});
  });
  paginas.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLButtonElement>('[data-cronograma-act], [data-cronograma-periodo]');
    if (!el || el.disabled || !podeEditar()) return;
    const bloco = blocoDe(el);
    if (bloco?.tipo !== 'cronograma') return;
    if (el.hasAttribute('data-cronograma-periodo')) {
      if (e.detail !== 0) return; // mouse/toque passam pelo gesto de pintura
      const novo = alternarPeriodo(bloco.dados, Number(el.dataset.cronogramaLinha), Number(el.dataset.cronogramaPeriodo));
      if (novo !== null) {
        salvar(bloco.id, 'atividades', novo);
        focarPeriodo(bloco.id, el.dataset.cronogramaLinha!, el.dataset.cronogramaPeriodo!);
      }
      return;
    }
    const acao = el.dataset.cronogramaAct!;
    if (acao === 'detalhes') salvar(bloco.id, 'mostrarDetalhes', bloco.dados.mostrarDetalhes === false);
    else if (acao === 'descricao') {
      if (bloco.dados.mostrarDetalhes === false) salvar(bloco.id, 'mostrarDetalhes', true);
      const paragrafo = paginas.querySelector<HTMLElement>(`[data-id="${escaparSeletor(bloco.id)}"][data-campo="${escaparSeletor('descricoes.' + el.dataset.cronogramaLinha)}"]`);
      trazerFolhaDe(paragrafo);
      paragrafo?.focus({preventScroll:true});
      paragrafo?.scrollIntoView({block:'nearest'});
    }
    else if (acao === 'nomes') salvar(bloco.id, 'mostrarNomes', !bloco.dados.mostrarNomes);
    else if (acao === 'mais-periodo' || acao === 'menos-periodo') {
      const { quantidade } = modeloCronograma(bloco.dados);
      salvar(bloco.id, 'periodos', String(Math.max(1, Math.min(36, quantidade + (acao === 'mais-periodo' ? 1 : -1)))));
      paginas.querySelector<HTMLButtonElement>(`.cronograma[data-id="${escaparSeletor(bloco.id)}"] [data-cronograma-act="${escaparSeletor(acao)}"]`)?.focus({preventScroll:true});
    } else {
      const novo = editarAtividades(bloco.dados, acao, Number(el.dataset.cronogramaLinha));
      if (!novo) return;
      salvar(bloco.id, 'atividades', novo.atividades, {descricoes: novo.descricoes});
      const nome = paginas.querySelector<HTMLElement>(`[data-id="${escaparSeletor(bloco.id)}"][data-cronograma-atividade="${escaparSeletor(novo.foco)}"]`);
      trazerFolhaDe(nome);
      nome?.focus({preventScroll:true});
      if (nome && acao === 'adicionar') {
        nome.scrollIntoView({block:'nearest'});
        const range = document.createRange(); range.selectNodeContents(nome);
        const selecao = window.getSelection(); selecao?.removeAllRanges(); selecao?.addRange(range);
      }
    }
  });
  let gesto: { id: string; pointer: number; ativo: boolean; celulas: Map<string, [number, number]> } | null = null;
  const pintar = (el: HTMLElement) => {
    if (!gesto || blocoDe(el)?.id !== gesto.id) return;
    const linha = Number(el.dataset.cronogramaLinha), periodo = Number(el.dataset.cronogramaPeriodo);
    gesto.celulas.set(`${linha}:${periodo}`, [linha, periodo]);
    el.setAttribute('aria-pressed', String(gesto.ativo));
    el.closest('td')?.classList.toggle('cronograma-ativo', gesto.ativo);
  };
  paginas.addEventListener('pointerdown', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-cronograma-periodo]');
    if (!el || !podeEditar() || e.button !== 0) return;
    const bloco = blocoDe(el);
    if (bloco?.tipo !== 'cronograma') return;
    e.preventDefault(); el.focus({preventScroll:true});
    gesto = { id: bloco.id, pointer: e.pointerId, ativo: el.getAttribute('aria-pressed') !== 'true', celulas: new Map() };
    pintar(el);
  });
  document.addEventListener('pointermove', (e) => {
    if (!gesto || e.pointerId !== gesto.pointer) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cronograma-periodo]');
    if (el && paginas.contains(el)) pintar(el);
  });
  document.addEventListener('pointerup', (e) => {
    if (!gesto || e.pointerId !== gesto.pointer) return;
    const concluido = gesto; gesto = null;
    const bloco = st.blocoPorId(concluido.id);
    if (!bloco || !podeEditar()) { renderizar(); return; }
    const modelo = modeloCronograma(bloco.dados);
    for (const [linha, periodo] of concluido.celulas.values()) {
      const atividade = modelo.atividades[linha];
      if (!atividade) continue;
      const marcados = new Set(atividade.periodos);
      if (concluido.ativo) marcados.add(periodo); else marcados.delete(periodo);
      atividade.periodos = [...marcados].sort((a,b) => a-b);
    }
    salvar(bloco.id, 'atividades', serializarAtividades(modelo.atividades));
  });
  document.addEventListener('pointercancel', () => { if (gesto) { gesto = null; renderizar(); } });
}
