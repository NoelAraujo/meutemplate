// Menus da barra. As ações continuam nos botões originais; este módulo cuida
// da apresentação, navegação por teclado e sincronização dos controles.
import { exportacaoLatexDisponivel } from '../perfis/documento.mts';
import { analiseAutomaticaAtiva, definirAnaliseAutomatica } from '../referencias/paragrafo-analise.mts';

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

const botaoAnaliseAutomatica = document.getElementById('rascunho-analise-automatica') as HTMLButtonElement | null;
const valorAnaliseAutomatica = document.getElementById('valor-rascunho-analise-automatica');
function sincronizarAnaliseAutomatica(): void {
  if (!botaoAnaliseAutomatica) return;
  const ativa = analiseAutomaticaAtiva();
  botaoAnaliseAutomatica.setAttribute('aria-checked', String(ativa));
  botaoAnaliseAutomatica.setAttribute('aria-pressed', String(ativa));
  if (valorAnaliseAutomatica) valorAnaliseAutomatica.textContent = ativa ? 'Ligado' : 'Desligado';
}
botaoAnaliseAutomatica?.addEventListener('click', () => {
  definirAnaliseAutomatica(!analiseAutomaticaAtiva());
  sincronizarAnaliseAutomatica();
});
sincronizarAnaliseAutomatica();

const CHAVE_BLOCOS_ABERTOS = 'artbook-blocos-sempre-abertos-v1';
const botaoBlocosAbertos = document.getElementById('blocos-sempre-abertos') as HTMLButtonElement | null;
const valorBlocosAbertos = document.getElementById('valor-blocos-sempre-abertos');
const iconeBlocosAbertos = document.getElementById('estrutura-sempre-aberta') as HTMLButtonElement | null;
let estadoBlocosNaSessao: boolean | null = null;
function blocosSempreAbertos(): boolean {
  if (estadoBlocosNaSessao !== null) return estadoBlocosNaSessao;
  try { return localStorage.getItem(CHAVE_BLOCOS_ABERTOS) === 'sim'; } catch { return false; }
}
function sincronizarBlocosAbertos(): void {
  const ativo = blocosSempreAbertos();
  document.documentElement.toggleAttribute('data-blocos-sempre-abertos', ativo);
  if (botaoBlocosAbertos) {
    botaoBlocosAbertos.setAttribute('aria-checked', String(ativo));
    botaoBlocosAbertos.setAttribute('aria-pressed', String(ativo));
  }
  iconeBlocosAbertos?.setAttribute('aria-pressed', String(ativo));
  if (valorBlocosAbertos) valorBlocosAbertos.textContent = ativo ? 'Ligado' : 'Desligado';
}
function alternarBlocosAbertos(): void {
  estadoBlocosNaSessao = !blocosSempreAbertos();
  try { localStorage.setItem(CHAVE_BLOCOS_ABERTOS, estadoBlocosNaSessao ? 'sim' : 'nao'); }
  catch { /* vale durante esta sessão */ }
  sincronizarBlocosAbertos();
}
botaoBlocosAbertos?.addEventListener('click', alternarBlocosAbertos);
iconeBlocosAbertos?.addEventListener('click', alternarBlocosAbertos);
sincronizarBlocosAbertos();

let aberto: EntradaMenu | null = null;

function itens(menu: HTMLElement): HTMLElement[] {
  return [...menu.querySelectorAll<HTMLElement>(
    '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]',
  )]
    .filter((item) => !item.matches(':disabled') && !item.hidden);
}

function fecharSubmenus(raiz: HTMLElement): void {
  for (const sub of raiz.querySelectorAll<HTMLElement>('.barra-submenu.aberto')) {
    sub.classList.remove('aberto', 'inverter');
    sub.querySelector<HTMLButtonElement>(':scope > .barra-submenu-trigger')?.setAttribute('aria-expanded', 'false');
  }
}

function abrirSubmenu(sub: HTMLElement): void {
  const menuPai = sub.closest<HTMLElement>('.barra-popover');
  if (menuPai) {
    for (const outro of menuPai.querySelectorAll<HTMLElement>('.barra-submenu.aberto')) {
      if (outro !== sub) {
        outro.classList.remove('aberto', 'inverter');
        outro.querySelector<HTMLButtonElement>(':scope > .barra-submenu-trigger')?.setAttribute('aria-expanded', 'false');
      }
    }
  }
  sub.classList.add('aberto');
  sub.querySelector<HTMLButtonElement>(':scope > .barra-submenu-trigger')?.setAttribute('aria-expanded', 'true');
  const painel = sub.querySelector<HTMLElement>(':scope > .barra-submenu-painel');
  if (painel) {
    sub.classList.remove('inverter');
    const rect = painel.getBoundingClientRect();
    if (rect.right > window.innerWidth - 12) sub.classList.add('inverter');
  }
}

function fechar({ restaurarFoco = false }: { restaurarFoco?: boolean } = {}): void {
  if (!aberto) return;
  const anterior = aberto;
  aberto = null;
  fecharSubmenus(anterior.menu);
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
  if (ultimo) {
    const opcoes = itens(entrada.menu);
    opcoes.at(-1)?.focus();
  }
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

  for (const sub of menu.querySelectorAll<HTMLElement>('.barra-submenu')) {
    const gatilhoSub = sub.querySelector<HTMLButtonElement>(':scope > .barra-submenu-trigger');
    sub.addEventListener('pointerenter', () => abrirSubmenu(sub));
    sub.addEventListener('pointerleave', () => {
      sub.classList.remove('aberto', 'inverter');
      gatilhoSub?.setAttribute('aria-expanded', 'false');
    });
    gatilhoSub?.addEventListener('click', (evento: MouseEvent) => {
      evento.stopPropagation();
      if (sub.classList.contains('aberto')) {
        sub.classList.remove('aberto', 'inverter');
        gatilhoSub.setAttribute('aria-expanded', 'false');
      } else {
        abrirSubmenu(sub);
      }
    });
  }
  for (const filho of menu.querySelectorAll<HTMLButtonElement>(':scope > button')) {
    filho.addEventListener('pointerenter', () => fecharSubmenus(menu));
  }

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

// O item fica desabilitado quando o PERFIL não tem pacote no contrato
// (`exportacaoLatexDisponivel`, em `perfis/documento.mts`): hoje os sete têm, e
// o desabilitado é a defesa para um perfil novo que entre no catálogo antes de
// ganhar pacote. Fica DESABILITADO, não escondido — a pessoa vê que a porta
// existe e o `title` diz por quê. O `.bib` sai em qualquer perfil.
const DICA_LATEX_INDISPONIVEL = 'Este template não tem pacote LaTeX no contrato de exportação.';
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
