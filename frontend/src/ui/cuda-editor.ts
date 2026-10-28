import * as st from '../state.ts';
import { modeloCuda } from '../blocks/cuda.mts';
import { esc } from '../esc.ts';
import { noModoColaborativo } from '../cola/modo.ts';
import { estado } from '../app/estado.ts';
import { agendarAutoSalvar } from './persistencia.mts';

/** Instalado pelo pacote opcional; o documento mantém apenas os dados CUDA. */
export function instalarEditorCuda(redesenhar: () => void) {
  const area = document.querySelector<HTMLElement>('.area');
  const paginas = document.getElementById('paginas');
  if (!area || !paginas) return;
  const painel = document.createElement('section');
  painel.className = 'cuda-editor'; painel.hidden = true;
  painel.setAttribute('aria-label', 'Editar diagrama CUDA');
  area.append(painel);
  let assinatura = '', selecionada: number | null = null, atualId = '';
  let escopo: 'thread' | 'bloco' = 'thread';
  const bloco = () => {
    const b = st.blocoPorId(st.selecao);
    return b?.tipo === 'diagrama-cuda' ? b : null;
  };
  const podeEditar = () => !noModoColaborativo() || !!estado.salaColaborativa?.editavel;
  const opcoes = (valor: unknown, lista: string[][]) => lista.map(([v,n]) => `<option value="${v}"${v === String(valor) ? ' selected' : ''}>${n}</option>`).join('');
  function geometria(d: Record<string, unknown>, prefixo: 'grid' | 'bloco') {
    const chaveDim = prefixo === 'grid' ? 'dimGrid' : 'dimBloco';
    const dim = String(d[chaveDim] || '1D');
    return `<fieldset><legend>${prefixo === 'grid' ? '1. Quantos blocos?' : '2. Threads em cada bloco'}</legend>
      <label>Organização<select data-cuda-key="${chaveDim}">${opcoes(dim,[['1D','Em linha (1D)'],['2D','Em grade (2D)'],['3D','Em camadas (3D)']])}</select></label>
      <div class="cuda-eixos">${['X','Y','Z'].slice(0,Number(dim[0])).map((eixo,i) => `<label>${['Colunas · x','Linhas · y','Camadas · z'][i]}<input type="number" min="1" max="8" step="1" data-cuda-key="${prefixo}${eixo}" value="${esc(String(d[prefixo+eixo] || '1'))}"></label>`).join('')}</div>
      ${prefixo === 'bloco' ? '<p>Todos os blocos usam esse mesmo tamanho.</p>' : ''}</fieldset>`;
  }
  function posicionar() {
    if (painel.hidden) return;
    const figura = paginas!.querySelector<HTMLElement>(`.diagrama-cuda[data-id="${atualId}"]`);
    if (!figura) { painel.hidden = true; return; }
    const a = area!.getBoundingClientRect(), f = figura.getBoundingClientRect();
    const x = f.left - a.left + area!.scrollLeft, y = f.top - a.top + area!.scrollTop;
    const w = painel.offsetWidth;
    const direita = f.right - a.left + area!.scrollLeft + 12;
    const cabeDireita = f.right - a.left + w + 12 < area!.clientWidth;
    painel.style.left = `${cabeDireita ? direita : x - w - 12 >= 0 ? x - w - 12 : x}px`;
    painel.style.top = `${y}px`;
    painel.style.maxHeight = `${Math.max(160,area!.clientHeight - 24)}px`;
  }
  function atualizar() {
    const b = bloco();
    if (!b) { painel.hidden = true; assinatura = ''; return; }
    if (b.id !== atualId) { atualId = b.id; selecionada = null; }
    const modelo = modeloCuda(b.dados);
    const thread = modelo.threads.find(t => t.indice === selecionada);
    const nova = JSON.stringify([b.id,b.dados,selecionada,escopo,podeEditar()]);
    if (nova !== assinatura) {
      assinatura = nova;
      const d = b.dados;
      const destacados = new Set(String(d.destaques || '').split(',').map(x => x.trim()).filter(Boolean));
      painel.innerHTML = `<header><strong>Editar diagrama CUDA</strong></header>
        <p class="cuda-intro">Monte os blocos e clique em uma thread no desenho para inspecionar ou destacar.</p>
        <fieldset><legend>Seleção no desenho</legend>${thread ? `<p>${escopo === 'bloco' ? `<strong>Bloco (${thread.block.join(', ')})</strong><br>${modelo.bloco.reduce((a,b)=>a*b,1)} threads. Ajuste o tamanho compartilhado na seção 2.` : `<strong>Thread i = ${thread.indice}</strong><br>Bloco (${thread.block.join(', ')})<br>Posição dentro do bloco (${thread.local.join(', ')})<br>${thread.valida ? 'Elemento válido' : 'Fora do vetor'}`}</p><div class="cuda-selecao-acoes">${escopo === 'thread' ? `<button type="button" data-cuda-acao="thread" aria-pressed="${destacados.has(String(thread.indice))}">Destacar thread</button>` : ''}<button type="button" data-cuda-acao="bloco">Destacar bloco inteiro</button></div>` : '<p>Clique em uma célula para selecionar sua thread. As coordenadas e o índice são calculados automaticamente.</p>'}<button type="button" data-cuda-acao="limpar">Limpar destaques</button></fieldset>
        <details><summary>Começar com um modelo</summary><div class="cuda-modelos"><button type="button" data-cuda-modelo="linha">Linha 1D</button><button type="button" data-cuda-modelo="grade">Grade 2D</button><button type="button" data-cuda-modelo="camadas">Camadas 3D</button></div></details>
        ${geometria(d,'grid')}${geometria(d,'bloco')}
        <p class="cuda-resumo" role="status">${modelo.erro ? esc(modelo.erro) : `${modelo.grid.reduce((a,b)=>a*b,1)} blocos × ${modelo.bloco.reduce((a,b)=>a*b,1)} threads = ${modelo.total} threads`}</p>
        <fieldset><legend>3. O que mostrar?</legend><label>Texto nas threads<select data-cuda-key="modo">${opcoes(d.modo,[['estrutura','Coordenadas da thread'],['indices','Índice global (i)'],['trabalho','Elemento processado']])}</select></label>
        ${d.modo === 'trabalho' ? `<label>Nome do elemento<input data-cuda-key="rotuloTrabalho" value="${esc(String(d.rotuloTrabalho || 'elemento'))}"></label>` : ''}
        <label>Quantidade de elementos do vetor<input type="number" min="0" step="1" data-cuda-key="n" placeholder="Sem limite" value="${esc(String(d.n ?? ''))}"></label><p>Opcional. Threads com índice fora do vetor ficam tracejadas.</p></fieldset>

        <p class="cuda-editor-erro" role="alert" hidden></p>`;
      painel.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('input,select,button').forEach(e => e.disabled = !podeEditar());
    }
    painel.hidden = false;
    paginas!.querySelectorAll<SVGGElement>('[data-cuda-thread]').forEach(e => {
      e.classList.toggle('cuda-selecionada', escopo === 'thread' && e.closest('[data-id]')?.getAttribute('data-id') === atualId && Number(e.dataset.cudaThread) === selecionada);
    });
    paginas!.querySelectorAll<SVGGElement>('[data-cuda-block]').forEach(e => {
      e.classList.toggle('cuda-bloco-selecionado', escopo === 'bloco' && e.closest('[data-id]')?.getAttribute('data-id') === atualId && e.dataset.cudaBlock === thread?.block.join(','));
    });
    posicionar();
  }
  function aplicar(patch: Record<string, unknown>) {
    const b = bloco(); if (!b || !podeEditar()) return;
    const erro = modeloCuda({...b.dados,...patch}).erro;
    const aviso = painel.querySelector<HTMLElement>('.cuda-editor-erro');
    if (erro) { if (aviso) { aviso.textContent = `${erro} A última configuração válida foi mantida.`; aviso.hidden = false; } return; }
    if (Object.entries(patch).every(([k,v]) => b.dados[k] === v)) return;
    st.checkpoint();
    for (const [k,v] of Object.entries(patch)) st.updateDados(b.id,k,v);
    st.salvar(); agendarAutoSalvar(); redesenhar(); atualizar();
  }
  painel.addEventListener('change', e => {
    const campo = e.target as HTMLInputElement | HTMLSelectElement;
    const key = campo.dataset.cudaKey; if (!key) return;
    const patch: Record<string,unknown> = {[key]:campo.value};
    if (key === 'dimGrid' || key === 'dimBloco') {
      const prefixo = key === 'dimGrid' ? 'grid' : 'bloco';
      for (const eixo of ['X','Y','Z'].slice(Number(campo.value[0]))) patch[prefixo+eixo] = '1';
    }
    aplicar(patch);
  });
  painel.addEventListener('click', e => {
    const botao = (e.target as Element).closest<HTMLButtonElement>('button');
    const b = bloco(); if (!botao || !b || !podeEditar()) return;
    if (botao.dataset.cudaModelo) {
      const modelos = {
        linha: {dimGrid:'1D',dimBloco:'1D',gridX:'2',gridY:'1',gridZ:'1',blocoX:'4',blocoY:'1',blocoZ:'1'},
        grade: {dimGrid:'2D',dimBloco:'2D',gridX:'2',gridY:'1',gridZ:'1',blocoX:'2',blocoY:'2',blocoZ:'1'},
        camadas: {dimGrid:'3D',dimBloco:'3D',gridX:'1',gridY:'1',gridZ:'1',blocoX:'2',blocoY:'2',blocoZ:'2'},
      };
      selecionada = null;
      aplicar({...modelos[botao.dataset.cudaModelo as keyof typeof modelos], destaques:''}); return;
    }
    const acao = botao.dataset.cudaAcao;
    const modelo = modeloCuda(b.dados), thread = modelo.threads.find(t => t.indice === selecionada);
    const destaques = new Set(String(b.dados.destaques || '').split(',').map(x=>x.trim()).filter(Boolean));
    if (acao === 'limpar') { aplicar({destaques:''}); return; }
    if (!thread) return;
    const indices = acao === 'bloco' ? modelo.threads.filter(t=> t.block.join(',') === thread.block.join(',')).map(t=>String(t.indice)) : [String(thread.indice)];
    const remover = indices.every(i=>destaques.has(i));
    indices.forEach(i=>remover ? destaques.delete(i) : destaques.add(i));
    aplicar({destaques:[...destaques].sort((a,b)=>Number(a)-Number(b)).join(',')});
  });
  function selecionar(alvo: Element) {
    const celula = alvo.closest<SVGGElement>('[data-cuda-thread],[data-cuda-block]');
    if (!celula) return;
    const id = celula.closest('[data-id]')?.getAttribute('data-id');
    if (!id) return;
    st.selecionar(id); atualId = id;
    if (celula.hasAttribute('data-cuda-block')) {
      escopo = 'bloco';
      const b = bloco();
      selecionada = b ? modeloCuda(b.dados).threads.find(t=>t.block.join(',') === celula.dataset.cudaBlock)?.indice ?? null : null;
    } else { escopo = 'thread'; selecionada = Number(celula.dataset.cudaThread); }
    atualizar();
  }
  paginas.addEventListener('click', e => selecionar(e.target as Element));
  paginas.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && (e.target as Element).matches('[data-cuda-thread],[data-cuda-block]')) {
      e.preventDefault(); selecionar(e.target as Element);
    }
  });
  let agendado = false;
  const agendar = () => { if (!agendado) { agendado = true; requestAnimationFrame(()=> { agendado = false; atualizar(); }); } };
  new MutationObserver(agendar).observe(paginas,{childList:true,subtree:true});
  document.addEventListener('click',e=> { if (!painel.contains(e.target as Node)) agendar(); });
  document.addEventListener('keyup',e=> { if (!painel.contains(e.target as Node)) agendar(); });
  window.addEventListener('resize',posicionar);
  atualizar();
}
