type ModoCelular = 'page' | 'structure' | 'insert' | 'edit';

const raiz = document.documentElement;
const consultaCelular = window.matchMedia('(max-width: 680px)');
const navegacao = document.getElementById('mobile-editor-nav');
const botaoInserir = document.getElementById('mobile-editor-insert') as HTMLButtonElement | null;
const painelEsquerdo = document.querySelector<HTMLElement>('.painel-esq');
const sombra = document.getElementById('mobile-editor-scrim');
const botaoMenu = document.getElementById('mobile-editor-menu');
const menus = document.querySelector<HTMLElement>('.barra-menus');
const paginas = document.getElementById('paginas');
const area = document.querySelector<HTMLElement>('.app > .area');
const cartaoPagina = document.querySelector<HTMLElement>('.mobile-page-card');
const botaoAnterior = document.getElementById('mobile-pagina-anterior') as HTMLButtonElement | null;
const botaoProxima = document.getElementById('mobile-pagina-proxima') as HTMLButtonElement | null;
const posicaoPagina = document.getElementById('mobile-pagina-posicao');
const rotuloContexto = document.getElementById('mobile-context-label');
const paginaContexto = document.getElementById('mobile-context-page');
const tituloEsquerdo = document.getElementById('mobile-titulo-esq');
const tituloDireito = document.getElementById('mobile-titulo-dir');
const acoesEstrutura = document.getElementById('mobile-acoes-estrutura');
const acoesEditar = document.getElementById('mobile-acoes-editar');

// ---------------------------------------------------------------------------
// Uma folha por vez (cartão "‹ página anterior · N de M · próxima página ›").
// O paginador mede fora da tela (#medidor), então esconder as outras folhas
// não muda a paginação. A folha atual é guardada pelo índice: o redesenho
// troca os nós de #paginas a cada digitação.
// ---------------------------------------------------------------------------

let indiceFolha = 0;
let ultimoSelecionado: string | null = null;
let idParaSeguir: string | null = null;

function folhas(): HTMLElement[] {
  // "Empilhar pré-textuais" esconde folhas atrás da capa: elas não contam.
  return paginas ? [...paginas.querySelectorAll<HTMLElement>(':scope > .papel:not(.pretextual-empilhada-oculta)')] : [];
}

function definirTexto(el: Element | null, texto: string): void {
  // Sem esta checagem o observador da lista dispararia de novo a cada passada.
  if (el && el.textContent !== texto) el.textContent = texto;
}

/** O último capítulo aberto até a folha `i` (inclusive). */
function capituloDaFolha(lista: HTMLElement[], i: number): string {
  for (let j = i; j >= 0; j -= 1) {
    const capitulos = lista[j].querySelectorAll('.capitulo');
    const capitulo = capitulos[capitulos.length - 1];
    if (!capitulo) continue;
    const numero = capitulo.querySelector('.num')?.textContent?.trim() || '';
    if (/^\d/.test(numero)) return `Capítulo ${numero}`;
    return numero || capitulo.querySelector('.tit')?.textContent?.trim() || '';
  }
  return '';
}

function linhaSelecionada(): HTMLElement | null {
  return painelEsquerdo?.querySelector<HTMLElement>('li[data-id][aria-selected="true"]') ?? null;
}

function nomeDaLinha(linha: HTMLElement | null): string {
  if (!linha) return '';
  if (linha.classList.contains('cap')) return 'capítulo';
  if (linha.classList.contains('sec')) return 'seção';
  return linha.querySelector(':scope > .rot b')?.textContent?.trim().toLocaleLowerCase('pt-BR') || '';
}

function irParaFolha(indice: number): void {
  indiceFolha = indice;
  idParaSeguir = null;
  atualizarFolhaEContexto();
  area?.scrollTo({ top: 0 });
}

function atualizarFolhaEContexto(): void {
  const lista = folhas();
  const total = lista.length;

  // Um bloco recém-selecionado (na lista ou na folha) leva à página dele.
  if (idParaSeguir && paginas) {
    const folha = paginas.querySelector(`[data-id="${CSS.escape(idParaSeguir)}"]`)?.closest<HTMLElement>('.papel');
    const i = folha ? lista.indexOf(folha) : -1;
    if (i >= 0) { indiceFolha = i; idParaSeguir = null; }
  }
  indiceFolha = Math.min(Math.max(indiceFolha, 0), Math.max(total - 1, 0));
  lista.forEach((folha, i) => folha.classList.toggle('mobile-folha-atual', i === indiceFolha));
  ajustarEscala(lista[indiceFolha]);

  const capitulo = total ? capituloDaFolha(lista, indiceFolha) : '';
  definirTexto(rotuloContexto, capitulo || 'Documento');
  definirTexto(paginaContexto, String(indiceFolha + 1));

  if (cartaoPagina) cartaoPagina.hidden = total === 0;
  definirTexto(posicaoPagina, `${indiceFolha + 1} de ${total}`);
  if (botaoAnterior) botaoAnterior.disabled = indiceFolha <= 0;
  if (botaoProxima) botaoProxima.disabled = indiceFolha >= total - 1;
  const ponto = indiceFolha <= 0 ? 0 : indiceFolha >= total - 1 ? 2 : 1;
  cartaoPagina?.querySelectorAll('.mobile-page-dots i').forEach((i, n) => i.classList.toggle('current', n === ponto));

  const modo = raiz.dataset.mobileMode;
  const estrutura = capitulo ? `Estrutura · ${capitulo.replace(/^Capítulo/, 'capítulo')}` : 'Estrutura';
  definirTexto(tituloEsquerdo, modo === 'insert' ? 'Inserir bloco' : estrutura);
  const linha = linhaSelecionada();
  const nome = nomeDaLinha(linha);
  definirTexto(tituloDireito, nome ? `Editar ${nome}` : 'Editar bloco');
  acoesEstrutura?.querySelectorAll<HTMLButtonElement>('[data-mobile-acao]').forEach((botao) => {
    const acao = botao.dataset.mobileAcao;
    botao.disabled = acao === 'inserir'
      ? raiz.dataset.perfilDocumento !== 'artbook'
      : !linha?.querySelector(`:scope > .acoes button[data-act="${acao}"]`);
  });
}

/**
 * Escala da folha atual para caber na largura da área. A largura natural é
 * medida com o zoom desligado por um instante (o paginador redesenha os nós,
 * então não há valor guardado em que confiar). Folhas de larguras diferentes
 * (prancha deitada) ganham a própria escala ao virarem a atual.
 */
function ajustarEscala(folha: HTMLElement | undefined): void {
  if (!folha || !area) return;
  const estilo = getComputedStyle(area);
  const disponivel = area.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
  folha.style.zoom = '1';
  const natural = folha.offsetWidth;
  folha.style.zoom = '';
  if (!natural || disponivel <= 0) return;
  const escala = Math.min(1, disponivel / natural);
  raiz.style.setProperty('--mobile-sheet-scale', escala.toFixed(4));
  raiz.style.setProperty('--mobile-sheet-width', `${Math.round(natural * escala)}px`);
}

/** Abre a gaveta com o bloco selecionado à vista (sem `scrollIntoView`: os
 *  grupos animados têm `overflow: hidden` e também rolariam por dentro). */
function mostrarSelecionado(): void {
  const linha = linhaSelecionada();
  if (!linha || !painelEsquerdo) return;
  const r = linha.getBoundingClientRect();
  const p = painelEsquerdo.getBoundingClientRect();
  painelEsquerdo.scrollTop += r.top - p.top - p.height / 3;
}

let quadroAgendado = 0;
function agendarAtualizacao(): void {
  if (!consultaCelular.matches || quadroAgendado) return;
  quadroAgendado = requestAnimationFrame(() => {
    quadroAgendado = 0;
    const id = linhaSelecionada()?.dataset.id ?? null;
    if (id && id !== ultimoSelecionado) idParaSeguir = id;
    ultimoSelecionado = id;
    atualizarFolhaEContexto();
  });
}

function ativarAba(alvo: ParentNode | null, id: string): void {
  alvo?.querySelector<HTMLButtonElement>(`[data-tab="${id}"]`)?.click();
}

function atualizarBotoes(modo: ModoCelular): void {
  navegacao?.querySelectorAll<HTMLButtonElement>('[data-mobile-mode]').forEach((botao) => {
    botao.setAttribute('aria-pressed', String(botao.dataset.mobileMode === modo));
  });
  botaoInserir?.setAttribute('aria-pressed', String(modo === 'insert'));
}

function mudarModo(modo: ModoCelular): void {
  if (!consultaCelular.matches) return;
  raiz.dataset.mobileMode = modo;
  atualizarBotoes(modo);
  if (modo === 'structure') {
    ativarAba(painelEsquerdo, 'estrutura');
    requestAnimationFrame(mostrarSelecionado);
  }
  if (modo === 'insert') ativarAba(painelEsquerdo, 'inserir');
  if (modo === 'edit') ativarAba(painelEsquerdo, 'inspetor');
  atualizarFolhaEContexto();
}

function atualizarBreakpoint(): void {
  if (consultaCelular.matches) {
    navegacao?.removeAttribute('hidden');
    if (raiz.dataset.mobileMode !== 'page'
      && raiz.dataset.mobileMode !== 'structure'
      && raiz.dataset.mobileMode !== 'insert'
      && raiz.dataset.mobileMode !== 'edit') {
      raiz.dataset.mobileMode = 'page';
    }
    const inserirDisponivel = raiz.dataset.perfilDocumento === 'artbook';
    if (botaoInserir) botaoInserir.hidden = !inserirDisponivel;
    atualizarBotoes(raiz.dataset.mobileMode as ModoCelular);
    agendarAtualizacao();
  } else {
    navegacao?.setAttribute('hidden', '');
    if (botaoInserir) botaoInserir.hidden = true;
    delete raiz.dataset.mobileMode;
  }
}

navegacao?.addEventListener('click', (evento) => {
  const alvo = evento.target;
  if (!(alvo instanceof Element)) return;
  const botao = alvo.closest<HTMLButtonElement>('[data-mobile-mode]');
  if (botao) mudarModo(botao.dataset.mobileMode as ModoCelular);
});

botaoInserir?.addEventListener('click', () => mudarModo('insert'));
sombra?.addEventListener('click', () => mudarModo('page'));
// O "···" mostra os menus da barra (Arquivo, Documento…) num cartão. Os
// gatilhos abrem cada submenu ali dentro (menus-barra.mts cuida deles); só uma
// ação escolhida, um toque fora ou o Esc fecham o cartão.
function definirMenuCelular(aberto: boolean): void {
  if (aberto && raiz.dataset.mobileMode !== 'page') mudarModo('page');
  // Fechar a gaveta também sai do submenu: a próxima abertura começa do topo.
  if (!aberto) menus?.querySelector<HTMLButtonElement>('.barra-menu-trigger[aria-expanded="true"]')?.click();
  raiz.dataset.mobileMenu = aberto ? 'aberto' : 'fechado';
  botaoMenu?.setAttribute('aria-expanded', String(aberto));
  botaoMenu?.setAttribute('aria-label', aberto ? 'Fechar opções' : 'Mais opções');
}
botaoMenu?.addEventListener('click', () => definirMenuCelular(raiz.dataset.mobileMenu !== 'aberto'));
menus?.addEventListener('click', (evento) => {
  const item = (evento.target as Element | null)?.closest<HTMLButtonElement>(
    '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]',
  );
  // O clique já chegou à ação (o ouvinte dela fica no próprio botão).
  if (item && !item.disabled && !item.hasAttribute('data-manter-menu')) definirMenuCelular(false);
});
consultaCelular.addEventListener('change', atualizarBreakpoint);
window.addEventListener('resize', agendarAtualizacao);

// Selecionar um bloco na estrutura abre suas propriedades. Ao inserir pela
// paleta, volta para a folha para mostrar onde o novo bloco entrou.
painelEsquerdo?.addEventListener('click', (evento) => {
  const alvo = evento.target;
  if (!(alvo instanceof Element) || !consultaCelular.matches) return;
  if (alvo.closest('#paleta button')) {
    requestAnimationFrame(() => mudarModo('page'));
    return;
  }
  if (alvo.closest('.pagina-cabecalho')) {
    const numero = alvo.closest<HTMLElement>('.pagina-grupo')?.dataset.pagina;
    const folha = numero ? paginas?.querySelector<HTMLElement>(`:scope > .papel[data-pagina="${CSS.escape(numero)}"]`) : null;
    const i = folha ? folhas().indexOf(folha) : -1;
    if (i >= 0) irParaFolha(i);
    mudarModo('page');
    return;
  }
  const linha = alvo.closest('li[data-id]');
  if (!linha || alvo.closest('button[data-act], .chev')) return;
  mudarModo('edit');
});

document.addEventListener('keydown', (evento) => {
  if (evento.key === 'Escape' && consultaCelular.matches && raiz.dataset.mobileMode !== 'page') {
    mudarModo('page');
  }
  if (evento.key === 'Escape' && consultaCelular.matches && raiz.dataset.mobileMenu === 'aberto') {
    definirMenuCelular(false);
  }
});

document.addEventListener('click', (evento) => {
  if (!consultaCelular.matches || raiz.dataset.mobileMenu !== 'aberto') return;
  const alvo = evento.target;
  if (alvo instanceof Element && (alvo.closest('.barra-menus') || alvo.closest('#mobile-editor-menu'))) return;
  // Toque no fundo escurecido: só fecha a gaveta, não aciona o que está atrás.
  evento.preventDefault();
  evento.stopPropagation();
  definirMenuCelular(false);
}, true);

botaoAnterior?.addEventListener('click', () => irParaFolha(indiceFolha - 1));
botaoProxima?.addEventListener('click', () => irParaFolha(indiceFolha + 1));
document.getElementById('mobile-editor-back')?.addEventListener('click', () => {
  document.getElementById('projeto-chip')?.click();
});

// Ações das gavetas: Duplicar/Excluir reusam os botões da linha selecionada
// (mesmo caminho do desktop, com histórico e redesenho do listas.ts).
acoesEstrutura?.addEventListener('click', (evento) => {
  const acao = (evento.target as Element | null)?.closest<HTMLElement>('[data-mobile-acao]')?.dataset.mobileAcao;
  if (acao === 'inserir') mudarModo('insert');
  else if (acao) linhaSelecionada()?.querySelector<HTMLButtonElement>(`:scope > .acoes button[data-act="${acao}"]`)?.click();
});
acoesEditar?.addEventListener('click', (evento) => {
  if ((evento.target as Element | null)?.closest('[data-mobile-acao="fechar"]')) mudarModo('page');
});

// A lista de blocos e as folhas são redesenhadas pelo app: a cada redesenho
// (ou troca de seleção) a folha atual, o contexto e os títulos se ajustam.
if (painelEsquerdo) {
  new MutationObserver(agendarAtualizacao).observe(painelEsquerdo, {
    subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected'],
  });
}
if (paginas) new MutationObserver(agendarAtualizacao).observe(paginas, { childList: true });

new MutationObserver(atualizarBreakpoint).observe(raiz, {
  attributes: true,
  attributeFilter: ['data-perfil-documento'],
});

atualizarBreakpoint();
