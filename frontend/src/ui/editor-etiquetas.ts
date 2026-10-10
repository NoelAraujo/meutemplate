import * as st from '../state.ts';

const CHAVE_MODO = 'meutemplate-editor-etiquetas-modo-v1';
type Modo = 'clique' | 'passagem';

interface Opcoes {
  paginas: HTMLElement;
  aoAgendar: () => void;
}

/** Editor flutuante comum a todo elemento que exponha `data-label-editable`. */
export function criarEditorEtiquetas({ paginas, aoAgendar }: Opcoes) {
  let modo = lerModo();
  let alvo: HTMLElement | null = null;
  let campo = '';
  let alterou = false;
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  let quadro: number | undefined;
  let ultimaCaixa: DOMRect | null = null;

  const painel = document.createElement('div');
  painel.className = 'editor-etiqueta';
  painel.hidden = true;
  painel.setAttribute('role', 'dialog');
  painel.setAttribute('aria-label', 'Editar etiqueta LaTeX');
  painel.innerHTML = '<label for="editor-etiqueta-valor">Etiqueta LaTeX</label>'
    + '<input id="editor-etiqueta-valor" type="text" autocomplete="off" spellcheck="false" placeholder="fig:resultado">'
    + '<span class="editor-etiqueta-dica">Use esta chave em uma referência \\ref{…}.</span>';
  document.body.append(painel);
  const input = painel.querySelector<HTMLInputElement>('input')!;

  function fechar() {
    clearTimeout(temporizador);
    painel.hidden = true;
    alvo = null;
    ultimaCaixa = null;
    campo = '';
    if (alterou) aoAgendar();
    alterou = false;
  }

  function posicionar() {
    if (painel.hidden || !alvo) return;
    // A seleção e a digitação recompõem as folhas. Reencontre a mesma
    // etiqueta no DOM atual em vez de medir o elemento que foi removido.
    if (!alvo.isConnected) {
      const anterior = alvo;
      const candidatos = [...paginas.querySelectorAll<HTMLElement>('[data-label-editable][data-label-field]')]
        .filter((el) => el.dataset.id === anterior.dataset.id
          && el.dataset.labelField === campo && el.tagName === anterior.tagName);
      const distancia = (el: HTMLElement) => {
        const r = el.getBoundingClientRect();
        return ultimaCaixa ? Math.hypot(r.left - ultimaCaixa.left, r.top - ultimaCaixa.top) : 0;
      };
      candidatos.sort((a, b) => distancia(a) - distancia(b));
      alvo = candidatos[0] ?? null;
      if (!alvo) { fechar(); return; }
    }
    const caixa = alvo.getBoundingClientRect();
    ultimaCaixa = caixa;
    const largura = Math.min(288, window.innerWidth - 24);
    painel.style.width = `${largura}px`;
    const altura = painel.offsetHeight || 92;
    const direita = window.innerWidth - caixa.right;
    const esquerda = caixa.left;
    const x = direita >= largura + 12 ? caixa.right + 12
      : esquerda >= largura + 12 ? caixa.left - largura - 12
        : Math.max(12, Math.min(window.innerWidth - largura - 12, caixa.left + (caixa.width - largura) / 2));
    const y = caixa.top + altura <= window.innerHeight - 12
      ? Math.max(12, caixa.top) : Math.max(12, caixa.bottom - altura);
    painel.style.left = `${x}px`;
    painel.style.top = `${y}px`;
  }

  function agendarPosicao() {
    if (quadro !== undefined) return;
    quadro = requestAnimationFrame(() => {
      quadro = undefined;
      posicionar();
    });
  }

  function abrir(elemento: HTMLElement, foco = true) {
    const id = elemento.dataset.id;
    const destino = elemento.dataset.labelField;
    if (!id || !destino) return;
    const bloco = st.blocoPorId(id);
    if (!bloco) return;
    clearTimeout(temporizador);
    alvo = elemento;
    ultimaCaixa = elemento.getBoundingClientRect();
    campo = destino;
    alterou = false;
    input.value = String(st.lerDados(bloco, campo) ?? '');
    painel.hidden = false;
    posicionar();
    if (foco) {
      input.focus({ preventScroll: true });
      input.select();
    }
  }

  function target(evento: Event): HTMLElement | null {
    const origem = evento.target;
    return origem instanceof Element ? origem.closest<HTMLElement>('[data-label-editable][data-label-field]') : null;
  }

  function aoDigitar() {
    if (!alvo?.dataset.id || !campo) return;
    if (!alterou) {
      st.checkpoint();
      alterou = true;
    }
    st.updateDados(alvo.dataset.id, campo, input.value);
    aoAgendar();
  }

  function agendarFechamento() {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      if (modo === 'passagem' && (painel.matches(':hover') || painel.contains(document.activeElement))) return;
      fechar();
    }, 180);
  }

  function definirModo(proximo: Modo) {
    modo = proximo;
    try { localStorage.setItem(CHAVE_MODO, modo); } catch { /* preferência só desta sessão */ }
    document.getElementById('etiqueta-ao-clicar')?.setAttribute('aria-checked', String(modo === 'clique'));
    document.getElementById('etiqueta-ao-passar')?.setAttribute('aria-checked', String(modo === 'passagem'));
    fechar();
  }

  const botaoClique = document.getElementById('etiqueta-ao-clicar');
  const botaoPassagem = document.getElementById('etiqueta-ao-passar');
  botaoClique?.addEventListener('click', () => definirModo('clique'));
  botaoPassagem?.addEventListener('click', () => definirModo('passagem'));
  definirModo(modo);

  paginas.addEventListener('click', (evento) => {
    const elemento = target(evento);
    if (modo === 'clique' && elemento) abrir(elemento);
    else if (modo === 'passagem' && alvo && elemento !== alvo
      && !(evento.target instanceof Node && painel.contains(evento.target))) fechar();
  }, { capture: true });
  paginas.addEventListener('pointerover', (evento) => {
    if (modo !== 'passagem') return;
    const elemento = target(evento);
    if (elemento && elemento !== alvo) abrir(elemento, false);
  });
  paginas.addEventListener('pointerout', (evento) => {
    if (modo !== 'passagem') return;
    const saiu = target(evento);
    const entrou = evento.relatedTarget instanceof Element
      ? evento.relatedTarget.closest('[data-label-editable][data-label-field]') : null;
    if (saiu && saiu !== entrou && !painel.contains(evento.relatedTarget as Node)) agendarFechamento();
  });
  painel.addEventListener('pointerenter', () => clearTimeout(temporizador));
  painel.addEventListener('pointerleave', () => { if (modo === 'passagem') agendarFechamento(); });
  input.addEventListener('input', aoDigitar);
  input.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') { evento.preventDefault(); fechar(); }
    if (evento.key === 'Enter') { evento.preventDefault(); fechar(); }
  });
  document.addEventListener('pointerdown', (evento) => {
    if (!alvo || painel.contains(evento.target as Node) || alvo.contains(evento.target as Node)) return;
    if (modo === 'clique') fechar();
  });
  window.addEventListener('resize', posicionar);
  window.addEventListener('scroll', posicionar, true);
  const folhas = new MutationObserver(agendarPosicao);
  folhas.observe(paginas, { childList: true, subtree: true });
  const escala = new MutationObserver(agendarPosicao);
  escala.observe(document.documentElement, {
    attributes: true, attributeFilter: ['style', 'data-perfil-documento', 'data-revista'],
  });

  return {
    destruir() {
      fechar();
      folhas.disconnect();
      escala.disconnect();
      if (quadro !== undefined) cancelAnimationFrame(quadro);
      painel.remove();
      window.removeEventListener('resize', posicionar);
      window.removeEventListener('scroll', posicionar, true);
    },
  };
}

function lerModo(): Modo {
  try { return localStorage.getItem(CHAVE_MODO) === 'passagem' ? 'passagem' : 'clique'; }
  catch { return 'clique'; }
}
