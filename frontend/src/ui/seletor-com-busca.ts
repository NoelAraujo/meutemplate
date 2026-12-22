// filepath: web/src/ui/seletor-com-busca.ts
// Troca a lista nativa dos <select> de `raiz` pelo menu do editor
// (SeletorComBusca.svelte), com busca quando há muitas opções. O <select> fica
// no formulário como gatilho e guardião do valor; em tela de toque, o seletor
// nativo do sistema continua (é melhor lá).
import { mount, unmount } from 'svelte';
import SeletorComBusca from '../../svelte/src/componentes/SeletorComBusca.svelte';

interface Menu { abrir(select: HTMLSelectElement): void; fechar(devolverFoco?: boolean): void }

export function criarSeletorComBusca(raiz: HTMLElement): { destruir(): void } {
  const componente = mount(SeletorComBusca, { target: document.body, props: {} });
  const menu = componente as unknown as Menu;
  let ultimoPonteiro = 'mouse';

  const selectDe = (e: Event): HTMLSelectElement | null => {
    const s = (e.target as Element | null)?.closest?.('select');
    return s instanceof HTMLSelectElement && raiz.contains(s) && !s.disabled && !s.multiple && s.size <= 1 ? s : null;
  };
  const aoPonteiro = (e: PointerEvent) => { ultimoPonteiro = e.pointerType; };
  // É no mousedown que a lista nativa abre: impedir ali vale para Chromium e Firefox.
  const aoMouse = (e: MouseEvent) => {
    if (e.button !== 0 || ultimoPonteiro === 'touch') return;
    const s = selectDe(e);
    if (!s) return;
    e.preventDefault();
    s.focus();
    menu.abrir(s);
  };
  // Teclas que abririam a lista nativa; ↑/↓ com ela fechada seguem trocando o valor direto.
  const aoTeclado = (e: KeyboardEvent) => {
    const s = selectDe(e);
    if (!s || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'F4' || (e.altKey && e.key === 'ArrowDown')) {
      e.preventDefault();
      menu.abrir(s);
    }
  };
  raiz.addEventListener('pointerdown', aoPonteiro, true);
  raiz.addEventListener('mousedown', aoMouse);
  raiz.addEventListener('keydown', aoTeclado);
  return {
    destruir() {
      raiz.removeEventListener('pointerdown', aoPonteiro, true);
      raiz.removeEventListener('mousedown', aoMouse);
      raiz.removeEventListener('keydown', aoTeclado);
      unmount(componente);
    },
  };
}
