// Menus da barra. As ações continuam nos botões originais; este módulo cuida
// apenas de abrir, fechar e navegar pelo menu com o teclado.
const menus = [
  ['abrir-menu-exportar', 'menu-exportar'],
  ['abrir-menu-exibicao', 'menu-exibicao'],
  ['abrir-menu-zoom', 'menu-zoom'],
].map(([botaoId, menuId]) => ({
  botao: document.getElementById(botaoId),
  menu: document.getElementById(menuId),
}));

let aberto = null;

function itens(menu) {
  return [...menu.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"]')]
    .filter((item) => !item.disabled && !item.hidden);
}

function fechar({ restaurarFoco = false } = {}) {
  if (!aberto) return;
  const anterior = aberto;
  aberto = null;
  anterior.menu.hidden = true;
  anterior.botao.setAttribute('aria-expanded', 'false');
  if (restaurarFoco) anterior.botao.focus();
}

function abrir(entrada, ultimo = false) {
  fechar();
  entrada.menu.hidden = false;
  entrada.botao.setAttribute('aria-expanded', 'true');
  aberto = entrada;
  const opcoes = itens(entrada.menu);
  (ultimo ? opcoes.at(-1) : opcoes[0])?.focus();
}

for (const entrada of menus) {
  const { botao, menu } = entrada;
  botao.addEventListener('click', () => {
    if (aberto === entrada) fechar({ restaurarFoco: true });
    else abrir(entrada);
  });

  botao.addEventListener('keydown', (evento) => {
    if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp') return;
    evento.preventDefault();
    abrir(entrada, evento.key === 'ArrowUp');
  });

  menu.addEventListener('keydown', (evento) => {
    const opcoes = itens(menu);
    const atual = opcoes.indexOf(document.activeElement);
    let proximo;
    if (evento.key === 'ArrowDown') proximo = (atual + 1) % opcoes.length;
    else if (evento.key === 'ArrowUp') proximo = (atual - 1 + opcoes.length) % opcoes.length;
    else if (evento.key === 'Home') proximo = 0;
    else if (evento.key === 'End') proximo = opcoes.length - 1;
    else if (evento.key === 'Tab') { fechar(); return; }
    else return;
    evento.preventDefault();
    opcoes[proximo]?.focus();
  });

  menu.addEventListener('click', (evento) => {
    if (!evento.target.closest('button')) return;
    // A ação recebe o clique antes de o menu sumir. Se ela abriu um modal,
    // respeitamos o foco que o modal escolheu.
    fechar({ restaurarFoco: menu.contains(document.activeElement) });
  });
}

document.addEventListener('pointerdown', (evento) => {
  if (aberto && !aberto.menu.parentElement.contains(evento.target)) fechar();
});

document.addEventListener('focusin', (evento) => {
  if (aberto && !aberto.menu.parentElement.contains(evento.target)) fechar();
});

document.addEventListener('keydown', (evento) => {
  if (evento.key !== 'Escape' || !aberto) return;
  evento.preventDefault();
  evento.stopPropagation();
  fechar({ restaurarFoco: true });
});
