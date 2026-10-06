// Menus da barra. As ações continuam nos botões originais; este módulo cuida
// da apresentação, navegação por teclado e sincronização dos controles.
import { exportacaoLatexDisponivel } from '../perfis/documento.mts';

interface EntradaMenu {
  botao: HTMLButtonElement;
  menu: HTMLElement;
}

const menus: EntradaMenu[] = [...document.querySelectorAll<HTMLButtonElement>(
  '.barra-menu-trigger[aria-controls]',
)].map((botao) => ({
  botao,
  menu: document.getElementById(botao.getAttribute('aria-controls')!)!,
}));

let aberto: EntradaMenu | null = null;

function itens(menu: HTMLElement): HTMLElement[] {
  return [...menu.querySelectorAll<HTMLElement>(
    '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]',
  )]
    .filter((item) => !item.matches(':disabled') && !item.hidden);
}

function fechar({ restaurarFoco = false }: { restaurarFoco?: boolean } = {}): void {
  if (!aberto) return;
  const anterior = aberto;
  aberto = null;
  anterior.menu.hidden = true;
  anterior.botao.setAttribute('aria-expanded', 'false');
  if (restaurarFoco) anterior.botao.focus();
}

function abrir(entrada: EntradaMenu, ultimo = false): void {
  fechar();
  entrada.menu.hidden = false;
  entrada.botao.setAttribute('aria-expanded', 'true');
  aberto = entrada;
  // O popover permanece dentro da janela, mesmo com a barra em duas linhas.
  entrada.menu.style.left = '0px';
  const rect = entrada.menu.getBoundingClientRect();
  const deslocamento = Math.min(0, window.innerWidth - 12 - rect.right);
  entrada.menu.style.left = `${Math.max(12 - rect.left, deslocamento)}px`;
  const opcoes = itens(entrada.menu);
  (ultimo ? opcoes.at(-1) : opcoes[0])?.focus();
}

for (const entrada of menus) {
  const { botao, menu } = entrada;
  for (const item of menu.querySelectorAll<HTMLButtonElement>('button')) item.tabIndex = -1;
  botao.addEventListener('click', () => {
    if (aberto === entrada) fechar({ restaurarFoco: true });
    else abrir(entrada);
  });

  botao.addEventListener('keydown', (evento: KeyboardEvent) => {
    if (evento.key === 'ArrowLeft' || evento.key === 'ArrowRight') {
      evento.preventDefault();
      const direcao = evento.key === 'ArrowRight' ? 1 : -1;
      menus[(menus.indexOf(entrada) + direcao + menus.length) % menus.length].botao.focus();
      return;
    }
    if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp') return;
    evento.preventDefault();
    abrir(entrada, evento.key === 'ArrowUp');
  });

  menu.addEventListener('keydown', (evento: KeyboardEvent) => {
    const opcoes = itens(menu);
    const atual = opcoes.indexOf(document.activeElement as HTMLElement);
    let proximo;
    if (evento.key === 'ArrowDown') proximo = (atual + 1) % opcoes.length;
    else if (evento.key === 'ArrowUp') proximo = (atual - 1 + opcoes.length) % opcoes.length;
    else if (evento.key === 'Home') proximo = 0;
    else if (evento.key === 'End') proximo = opcoes.length - 1;
    else if (evento.key === 'ArrowLeft' || evento.key === 'ArrowRight') {
      evento.preventDefault();
      const direcao = evento.key === 'ArrowRight' ? 1 : -1;
      abrir(menus[(menus.indexOf(entrada) + direcao + menus.length) % menus.length]);
      return;
    }
    else if (evento.key === 'Tab') { fechar({ restaurarFoco: true }); return; }
    else return;
    evento.preventDefault();
    opcoes[proximo]?.focus();
  });

  menu.addEventListener('click', (evento: MouseEvent) => {
    const acao = (evento.target as Element | null)?.closest<HTMLButtonElement>('button');
    if (!acao || acao.disabled || acao.hasAttribute('data-manter-menu')) return;
    // A ação recebe o clique antes de o menu sumir. Se ela abriu um modal,
    // respeitamos o foco que o modal escolheu.
    fechar({ restaurarFoco: menu.contains(document.activeElement) });
  });
}

document.addEventListener('pointerdown', (evento: PointerEvent) => {
  if (aberto && !aberto.menu.parentElement!.contains(evento.target as Node)) fechar();
});

// No celular a barra de endereço some/aparece ao rolar e dispara `resize` só
// na altura; fechar aí derrubaria o menu no meio do toque.
let larguraJanela = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === larguraJanela) return;
  larguraJanela = window.innerWidth;
  fechar();
});

// As opções visíveis reutilizam a ativação e a janela de projetos existentes.
// Sincronizar também o bloqueio mantém os menus fiéis ao modo colaborativo.
//
// A escolha do template não mora mais aqui: o menu Documento tem um item só
// ("Template…") que abre o modal, e o nome do template em uso aparece como
// valor ao lado dele. Quem troca é o `seletor-templates.mts`.
const seletor = document.getElementById('estilo-documento') as HTMLSelectElement;
const projeto = document.getElementById('projeto-chip') as HTMLButtonElement;
const templateGatilho = document.getElementById('abrir-templates') as HTMLButtonElement | null;
const templateValor = document.getElementById('valor-template');

/** O nome do template em uso, ao lado do item "Template…" do menu. */
export function atualizarRotuloTemplate(nome: string): void {
  if (templateValor) templateValor.textContent = nome;
  if (templateGatilho) templateGatilho.title = `Template atual: ${nome}. Clique para trocar.`;
}

function sincronizarAcoes(): void {
  if (templateGatilho) templateGatilho.disabled = seletor.disabled;
  (document.getElementById('abrir-projetos') as HTMLButtonElement).disabled = projeto.disabled;
}

// A exportação LaTeX (pacote .zip e .tex) só existe no grupo Autoral: o pacote
// embute a `artbook.cls`, e os modelos institucionais são releituras de classes
// de terceiros (ver `exportacaoLatexDisponivel` em `perfis/documento.mts`).
// O item fica DESABILITADO, não escondido: a pessoa vê que a porta existe e o
// `title` diz por quê. O `.bib` continua saindo em qualquer perfil.
const DICA_LATEX_INDISPONIVEL = 'Só nos templates autorais: o pacote embute a classe artbook.cls.';
const itensLatex = ['exportar-latex', 'tex']
  .map((id) => document.getElementById(id) as HTMLButtonElement | null)
  .filter((item): item is HTMLButtonElement => !!item);

function sincronizarExportacaoLatex(): void {
  const disponivel = exportacaoLatexDisponivel(document.documentElement.dataset.perfilDocumento);
  for (const item of itensLatex) {
    // A dica original é do HTML; guardá-la evita perdê-la ao voltar para o Autoral.
    item.dataset.dica ??= item.title;
    item.disabled = !disponivel;
    item.title = disponivel ? item.dataset.dica : DICA_LATEX_INDISPONIVEL;
  }
}

/** Tudo que depende do perfil na tela (o observer do fim deste bloco chama). */
function sincronizarMenus(): void {
  sincronizarAcoes();
  sincronizarExportacaoLatex();
}

document.getElementById('abrir-projetos')!.addEventListener('click', () => projeto.click());
seletor.addEventListener('change', sincronizarAcoes);
new MutationObserver(sincronizarAcoes).observe(seletor, { attributes: true, attributeFilter: ['disabled'] });
new MutationObserver(sincronizarAcoes).observe(projeto, { attributes: true, attributeFilter: ['disabled'] });
new MutationObserver(sincronizarMenus).observe(document.documentElement, {
  attributes: true, attributeFilter: ['data-perfil-documento'],
});
sincronizarMenus();

const estadoSala = document.getElementById('status-colaboracao') as HTMLSpanElement;
const indicadorSala = document.getElementById('colaboracao-indicador') as HTMLSpanElement;
function sincronizarSala(): void {
  indicadorSala.hidden = estadoSala.hidden;
  indicadorSala.dataset.estado = estadoSala.dataset.estado || '';
  (document.getElementById('abrir-menu-colaboracao') as HTMLButtonElement).title = estadoSala.hidden
    ? 'Opções de edição em equipe' : estadoSala.title || estadoSala.textContent;
}
new MutationObserver(sincronizarSala).observe(estadoSala, {
  attributes: true, attributeFilter: ['hidden', 'data-estado', 'title'], childList: true,
});
sincronizarSala();

document.addEventListener('focusin', (evento: FocusEvent) => {
  if (aberto && !aberto.menu.parentElement!.contains(evento.target as Node)) fechar();
});

document.addEventListener('keydown', (evento: KeyboardEvent) => {
  if (evento.key !== 'Escape' || !aberto) return;
  evento.preventDefault();
  evento.stopPropagation();
  fechar({ restaurarFoco: true });
});
