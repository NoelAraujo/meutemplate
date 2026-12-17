// Barra da folha: ao focar uma Folha de atividade, uma barra flutuante acima
// dela reúne modelo, papel, densidade, Aluno | Professor e o estado "1 página".
// É UM elemento só, fora do fluxo das páginas (não entra na medição, na
// impressão nem no .tex): o paginador redesenha as folhas, e a barra é
// refeita a partir do documento a cada redesenho.
import * as st from '../state.ts';
import { materialDoDocumento, VERSAO_MATERIAL } from '../material.mts';
import {
  ACOES, DENSIDADES, FORMATOS, PAPEIS, VERSOES, estadoDaBarra, valorParaGravar, type AcaoDaFolha, type ControleDaFolha,
} from './barra-folha.mts';
import { criarAcoesDaFolha } from './acoes-folha.ts';
import { escolherModeloDaFolha } from './galeria-modelos-folha.ts';

export interface OpcoesBarraFolha {
  paginas: HTMLElement;
  area: HTMLElement;
  renderizar(opcoes?: { inspetor?: boolean }): unknown;
}

/** Um menu suspenso com rótulo: ocupa uma fração do espaço de uma fileira de botões. */
const menu = (controle: string, itens: ReadonlyArray<{ id: string; rotulo: string }>, ativo: string, rotulo: string): string =>
  `<label class="folha-ajuste"><span>${rotulo}</span>`
  + `<select data-controle="${controle}" aria-label="${rotulo} da folha">`
  + itens.map((i) => `<option value="${i.id}"${i.id === ativo ? ' selected' : ''}>${i.rotulo}</option>`).join('')
  + '</select></label>';

export function criarBarraDaFolha({ paginas, area, renderizar }: OpcoesBarraFolha) {
  const barra = document.createElement('div');
  barra.id = 'folha-barra';
  barra.className = 'folha-barra';
  barra.hidden = true;
  barra.setAttribute('role', 'toolbar');
  barra.setAttribute('aria-label', 'Folha de atividade');
  document.body.append(barra);

  let folhaId: string | null = null;
  let abertaGaleria = false;
  let ajustesAbertos = false;
  const acoes = criarAcoesDaFolha({ renderizar });

  const folhaDoAlvo = (alvo: EventTarget | null): HTMLElement | null =>
    alvo instanceof Element ? alvo.closest<HTMLElement>('.folha-atividade[data-id]') : null;

  function desenhar(): void {
    const bloco = folhaId ? st.blocoPorId(folhaId) : null;
    const el = folhaId ? paginas.querySelector<HTMLElement>(`.folha-atividade[data-id="${CSS.escape(folhaId)}"]`) : null;
    if (!bloco || !el || bloco.tipo !== 'folha') { barra.hidden = true; return; }
    const e = estadoDaBarra(bloco.dados as Record<string, unknown>);
    const aluno = materialDoDocumento(st.doc.metadadosAcademicos).versao === VERSAO_MATERIAL.ALUNO;
    const estourou = el.hasAttribute('data-transbordou');
    const textoEstado = el.querySelector('.folha-atividade-estado')?.textContent?.trim() || '1 página';
    barra.innerHTML = `
      <button type="button" class="folha-barra-modelo" data-acao="modelo" aria-haspopup="dialog" title="Trocar o modelo da folha">${e.modelo.rotulo} <i aria-hidden="true">▾</i></button>
      <button type="button" class="folha-barra-ajustes" data-acao="ajustes" aria-expanded="${ajustesAbertos}" aria-controls="folha-ajustes">Ajustes <i aria-hidden="true">▾</i></button>
      <span class="folha-barra-versao" role="group" aria-label="Ver como">
        <button type="button" data-versao="aluno" aria-pressed="${aluno}">Aluno</button><button type="button" data-versao="professor" aria-pressed="${!aluno}">Professor</button></span>
      ${estourou ? `<span class="folha-barra-estado estourou" role="status">⚠ ${textoEstado}</span>` : ''}
      <div class="folha-ajustes" id="folha-ajustes"${ajustesAbertos ? '' : ' hidden'}>
        ${menu('papel', PAPEIS, e.papel, 'Papel')}
        ${menu('densidade', DENSIDADES, e.densidade, 'Densidade')}
        ${menu('formato', FORMATOS, e.formato, 'Formato')}
        ${menu('versao', VERSOES, e.versao, 'Versão da prova')}
        <label class="folha-ajuste"><span>Mais ações</span>
          <select data-acao-menu aria-label="Ações da folha"><option value="">Escolher…</option>${ACOES.map((a) => `<option value="${a.id}">${a.rotulo}</option>`).join('')}</select></label>
      </div>`;
    barra.hidden = false;
    posicionar(el);
  }

  function posicionar(el: HTMLElement): void {
    const r = el.getBoundingClientRect();
    const a = area.getBoundingClientRect();
    const topoMin = Math.max(a.top, 0) + 6;
    // Em cima da folha; se ela já saiu pelo topo, fica colada no alto da área visível.
    const y = Math.max(topoMin, r.top - barra.offsetHeight - 8);
    const largura = barra.offsetWidth;
    const x = Math.max(a.left + 6, Math.min(r.left + r.width / 2 - largura / 2, a.right - largura - 6));
    barra.style.top = `${Math.round(y)}px`;
    barra.style.left = `${Math.round(x)}px`;
    // Se a folha saiu inteira da área visível, some em vez de pairar sobre outra coisa.
    barra.classList.toggle('fora', r.bottom < a.top + 10 || r.top > a.bottom - 10);
  }

  function gravar(controle: ControleDaFolha, bruto: unknown): void {
    if (!folhaId) return;
    const valor = valorParaGravar(controle, bruto);
    const bloco = st.blocoPorId(folhaId);
    if (valor == null || !bloco || (bloco.dados as Record<string, unknown>)[controle] === valor) return;
    st.checkpoint();
    st.updateDados(folhaId, controle, valor);
    st.salvar();
    renderizar({ inspetor: true });
  }

  async function trocarModelo(): Promise<void> {
    if (!folhaId || abertaGaleria) return;
    abertaGaleria = true;
    const bloco = st.blocoPorId(folhaId);
    const escolhido = await escolherModeloDaFolha({
      atual: String((bloco?.dados as Record<string, unknown> | undefined)?.modelo ?? ''), titulo: 'Trocar o modelo da folha',
    });
    abertaGaleria = false;
    if (escolhido) gravar('modelo', escolhido);
  }

  // O mousedown na barra não tira o foco/seleção do texto da folha.
  barra.addEventListener('mousedown', (e) => { if (!(e.target instanceof HTMLSelectElement)) e.preventDefault(); });
  barra.addEventListener('change', (e) => {
    const alvo = e.target;
    if (!(alvo instanceof HTMLSelectElement)) return;
    if (alvo.dataset.controle) gravar(alvo.dataset.controle as ControleDaFolha, alvo.value);
    else if ('acaoMenu' in alvo.dataset) {
      const acao = alvo.value as AcaoDaFolha;
      alvo.value = '';
      if (acao && folhaId) void acoes.executar(acao, folhaId);
    }
  });
  barra.addEventListener('click', (e) => {
    const alvo = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!alvo) return;
    if (alvo.dataset.acao === 'modelo') { void trocarModelo(); return; }
    if (alvo.dataset.acao === 'ajustes') { ajustesAbertos = !ajustesAbertos; desenhar(); return; }
    if (alvo.dataset.versao) {
      // O mesmo interruptor do menu Layout → Material (funciona mesmo oculto).
      document.getElementById(alvo.dataset.versao === 'aluno' ? 'material-aluno' : 'material-professor')?.click();
      queueMicrotask(desenhar);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || barra.hidden) return;
    if (ajustesAbertos) { ajustesAbertos = false; desenhar(); barra.querySelector<HTMLElement>('[data-acao="ajustes"]')?.focus(); } else barra.hidden = true;
  });

  const ativar = (alvo: EventTarget | null) => {
    const folha = folhaDoAlvo(alvo);
    if (folha) { folhaId = folha.dataset.id ?? null; desenhar(); }
    else if (!(alvo instanceof Node && barra.contains(alvo))) { folhaId = null; ajustesAbertos = false; barra.hidden = true; }
  };
  paginas.addEventListener('click', (e) => ativar(e.target));
  paginas.addEventListener('focusin', (e) => ativar(e.target));
  document.addEventListener('mousedown', (e) => {
    if (!(e.target instanceof Node) || paginas.contains(e.target) || barra.contains(e.target)) return;
    if (e.target instanceof Element && e.target.closest('.galeria-folha-fundo')) return;
    folhaId = null; ajustesAbertos = false; barra.hidden = true;
  });

  // Redesenho do paginador, rolagem e zoom: a barra se refaz a partir do documento.
  let pendente = false;
  const refazer = () => {
    if (!folhaId || pendente) return;
    pendente = true;
    requestAnimationFrame(() => { pendente = false; if (folhaId) desenhar(); });
  };
  new MutationObserver(refazer).observe(paginas, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-transbordou', 'data-modelo'] });
  area.addEventListener('scroll', refazer, { capture: true, passive: true });
  window.addEventListener('resize', refazer);

  return { esconder() { folhaId = null; barra.hidden = true; } };
}
