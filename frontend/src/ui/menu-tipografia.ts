// Lista de fontes ou de tamanhos aberta por um botão do ribbon. O texto
// selecionado na folha continua selecionado enquanto ela está aberta.

export interface OpcaoTipografia { valor: string; nome: string; familia?: string; atual?: boolean }

let fecharAberto: (() => void) | null = null;

export function fecharMenuTipografia(): void { fecharAberto?.(); }

export function abrirMenuTipografia(ancora: HTMLButtonElement, rotulo: string, opcoes: OpcaoTipografia[], aoEscolher: (valor: string) => void): void {
  const jaAberto = ancora.getAttribute('aria-expanded') === 'true';
  fecharAberto?.();
  if (jaAberto) return;
  const menu = document.createElement('div');
  menu.className = 'menu-tipografia';
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', rotulo);
  for (const { valor, nome, familia, atual } of opcoes) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.dataset.valor = valor;
    botao.textContent = nome;
    botao.setAttribute('aria-pressed', String(!!atual));
    if (familia) botao.style.fontFamily = `'${familia}'`;
    menu.append(botao);
  }
  const fim = new AbortController();
  const fechar = (): void => {
    fim.abort();
    menu.remove();
    ancora.setAttribute('aria-expanded', 'false');
    fecharAberto = null;
  };
  const { signal } = fim;
  menu.addEventListener('mousedown', (e) => e.preventDefault(), { signal });
  menu.addEventListener('click', (e) => {
    const valor = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-valor]')?.dataset.valor : undefined;
    if (valor === undefined) return;
    fechar();
    aoEscolher(valor);
  }, { signal });
  document.addEventListener('pointerdown', (e) => {
    if (e.target instanceof Node && !menu.contains(e.target) && !ancora.contains(e.target)) fechar();
  }, { signal, capture: true });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); fechar(); }
  }, { signal, capture: true });
  window.addEventListener('resize', fechar, { signal });
  document.body.append(menu);
  ancora.setAttribute('aria-expanded', 'true');
  fecharAberto = fechar;
  const r = ancora.getBoundingClientRect();
  menu.style.left = `${Math.max(6, Math.min(r.left, innerWidth - menu.offsetWidth - 6))}px`;
  menu.style.top = `${r.bottom + 6}px`;
  menu.style.maxHeight = `${Math.max(120, innerHeight - r.bottom - 18)}px`;
  menu.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
}
