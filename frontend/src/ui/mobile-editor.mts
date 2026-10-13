type ModoCelular = 'page' | 'insert' | 'edit';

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
const acoesEditar = document.getElementById('mobile-acoes-editar');

// ---------------------------------------------------------------------------
// Uma folha por vez (cartão "‹ página anterior · N de M · próxima página ›").
// O paginador mede fora da tela (#medidor), então esconder as outras folhas
// não muda a paginação. A folha atual é guardada pelo índice: o redesenho
// troca os nós de #paginas a cada digitação. Só o arrasto de um bloco (mais
// abaixo) mostra todas as folhas de uma vez.
// ---------------------------------------------------------------------------

let indiceFolha = 0;
let ultimoSelecionado: string | null = null;
let idParaSeguir: string | null = null;

function folhas(): HTMLElement[] {
  // Folhas recolhidas atrás das capas pré ou pós-textuais não entram na
  // paginação mobile: o autor navega apenas pelo que está visível na bancada.
  return paginas ? [...paginas.querySelectorAll<HTMLElement>(
    ':scope > .papel:not(.pretextual-empilhada-oculta):not(.postextual-empilhada-oculta)',
  )] : [];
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

  // A gaveta da esquerda é a paleta (Inserir) ou, nos perfis que põem o
  // inspetor à esquerda, o Editar.
  const linha = linhaSelecionada();
  const nome = nomeDaLinha(linha);
  const editar = nome ? `Editar ${nome}` : 'Editar bloco';
  definirTexto(tituloEsquerdo, raiz.dataset.mobileMode === 'insert' ? 'Inserir bloco' : editar);
  definirTexto(tituloDireito, editar);
  acoesEditar?.querySelectorAll<HTMLButtonElement>('[data-mobile-acao="dup"], [data-mobile-acao="del"]').forEach((botao) => {
    botao.disabled = !linha?.querySelector(`:scope > .acoes button[data-act="${botao.dataset.mobileAcao}"]`);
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
  const seletor = `[data-tab="${id}"]`;
  (alvo?.querySelector<HTMLButtonElement>(seletor)
    ?? document.querySelector<HTMLButtonElement>(`.trilho-foco ${seletor}`))?.click();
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
  if (modo === 'insert') ativarAba(painelEsquerdo, 'inserir');
  if (modo === 'edit') ativarAba(painelEsquerdo, 'inspetor');
  atualizarFolhaEContexto();
}

function atualizarBreakpoint(): void {
  if (consultaCelular.matches) {
    navegacao?.removeAttribute('hidden');
    if (raiz.dataset.mobileMode !== 'page'
      && raiz.dataset.mobileMode !== 'insert'
      && raiz.dataset.mobileMode !== 'edit') {
      raiz.dataset.mobileMode = 'page';
    }
    const inserirDisponivel = raiz.dataset.perfilDocumento === 'artbook';
    if (botaoInserir) botaoInserir.hidden = !inserirDisponivel;
    atualizarBotoes(raiz.dataset.mobileMode as ModoCelular);
    agendarAtualizacao();
  } else {
    terminarArrasto(false);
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

// Ao inserir pela paleta, volta para a folha para mostrar onde o novo bloco
// entrou.
painelEsquerdo?.addEventListener('click', (evento) => {
  const alvo = evento.target;
  if (!(alvo instanceof Element) || !consultaCelular.matches) return;
  if (alvo.closest('#paleta button')) requestAnimationFrame(() => mudarModo('page'));
});

document.addEventListener('keydown', (evento) => {
  if (evento.key === 'Escape' && arrasto) terminarArrasto(false);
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

// Ações da gaveta Editar: Duplicar/Excluir reusam os botões da linha
// selecionada na lista lateral, que continua desenhada mesmo sem aparecer no
// celular (mesmo caminho do desktop, com histórico e redesenho do listas.ts).
acoesEditar?.addEventListener('click', (evento) => {
  const acao = (evento.target as Element | null)?.closest<HTMLElement>('[data-mobile-acao]')?.dataset.mobileAcao;
  if (acao === 'dup' || acao === 'del') {
    linhaSelecionada()?.querySelector<HTMLButtonElement>(`:scope > .acoes button[data-act="${acao}"]`)?.click();
  }
  if (acao) mudarModo('page');
});

// ---------------------------------------------------------------------------
// Segurar um bloco da folha e levá-lo a qualquer página.
//
// Segurar (sem mexer o dedo) pega o bloco: todas as folhas aparecem, menores,
// e o cartão de páginas e a barra de baixo somem. Arrastar mostra uma linha
// onde o bloco vai cair (antes ou depois do bloco sob o dedo); perto da borda
// de cima ou de baixo a área rola sozinha. Soltar grava a nova ordem (o app
// ouve `artbook:mover-bloco` em #paginas — app/lista.ts) e volta a uma folha
// por vez, na página em que o bloco caiu.
//
// O dedo vem por eventos de toque, e não de ponteiro: o `preventDefault` do
// `touchmove` é o que segura a rolagem DEPOIS que o gesto começou (o
// `touch-action` só vale se já estiver no lugar antes do dedo encostar). Eles
// ficam em #paginas porque o alvo de um toque não muda até o dedo sair, e nada
// redesenha as folhas no meio do arrasto (se algo redesenhar, o arrasto é
// cancelado). O mouse vem por eventos de ponteiro.
// ---------------------------------------------------------------------------

/** Os pedaços de bloco no fluxo da folha (os mesmos do inserter-inline.ts). */
const FRAGMENTOS = '.coluna > .fluxo > [data-id][data-nome], .prancha-conteudo > .prancha-editor[data-id], .mancha > .capitulo[data-id]';
const ESPERA_SEGURAR = 350;   // ms; abaixo do toque longo do sistema (seleção de texto)
const TOLERANCIA_DEDO = 8;    // px; mais que isso antes do tempo é rolagem
const BORDA_ROLAGEM = 72;     // px junto às bordas da área que rolam sozinhos
const VELOCIDADE_ROLAGEM = 16; // px por quadro, no limite da borda

interface Pegada { fragmento: HTMLElement; x: number; y: number; toque: boolean; temporizador: number }
interface Alvo { id: string; depois: boolean }
interface Arrasto {
  id: string;
  fragmento: HTMLElement;
  x: number;
  y: number;
  alvo: Alvo | null;
  fantasma: HTMLElement;
  marca: HTMLElement;
  quadro: number;
}

let pegada: Pegada | null = null;
let arrasto: Arrasto | null = null;

function idDoFragmento(el: HTMLElement): string {
  return el.dataset.posTextualBloco || el.dataset.id || '';
}

/** Os pedaços em que dá para soltar. As pré-textuais são páginas fixas. */
function fragmentos(): HTMLElement[] {
  if (!paginas) return [];
  return [...paginas.querySelectorAll<HTMLElement>(FRAGMENTOS)]
    .filter((el) => !el.closest('.papel-pretextual, .pretextual-empilhada-oculta, .postextual-empilhada-oculta'));
}

function distanciaVertical(r: DOMRect, y: number): number {
  return y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
}

function maisProximo<T>(itens: T[], distancia: (item: T) => number): T | undefined {
  let melhor: T | undefined;
  let menor = Infinity;
  for (const item of itens) {
    const d = distancia(item);
    if (d < menor) { menor = d; melhor = item; }
  }
  return melhor;
}

function cancelarPegada(): void {
  if (pegada) clearTimeout(pegada.temporizador);
  pegada = null;
}

function comecarArrasto(): void {
  if (!pegada || !area || !paginas) return;
  const { fragmento, x, y } = pegada;
  pegada = null;
  const id = idDoFragmento(fragmento);
  if (!id || !fragmento.isConnected) return;

  const antes = fragmento.getBoundingClientRect();
  const fracao = antes.height ? (y - antes.top) / antes.height : 0;
  navigator.vibrate?.(12);
  window.getSelection()?.removeAllRanges();

  raiz.dataset.mobileArrastando = '';
  for (const el of fragmentos()) if (idDoFragmento(el) === id) el.classList.add('mobile-bloco-na-mao');
  const fantasma = document.createElement('div');
  fantasma.className = 'mobile-arrasto-fantasma';
  fantasma.textContent = fragmento.dataset.nome || 'Bloco';
  const marca = document.createElement('div');
  marca.className = 'mobile-arrasto-marca';
  marca.hidden = true;
  document.body.append(fantasma, marca);

  // Com todas as folhas à vista (e menores) o bloco muda de lugar na tela:
  // rola a área para ele continuar debaixo do dedo.
  const depois = fragmento.getBoundingClientRect();
  area.scrollTop += depois.top + fracao * depois.height - y;

  arrasto = { id, fragmento, x, y, alvo: null, fantasma, marca, quadro: 0 };
  moverArrasto(x, y);
  arrasto.quadro = requestAnimationFrame(rolarNaBorda);
}

function moverArrasto(x: number, y: number): void {
  if (!arrasto) return;
  arrasto.x = x;
  arrasto.y = y;
  arrasto.fantasma.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  atualizarAlvo();
}

/**
 * O bloco sob o dedo (ou o mais perto dele, na folha sob o dedo) e de que lado
 * ele vai cair. Um bloco partido entre páginas cai antes do primeiro pedaço ou
 * depois do último — é ali que a linha aparece.
 */
function atualizarAlvo(): void {
  if (!arrasto) return;
  const { y, id, marca } = arrasto;
  const candidatos = fragmentos().filter((el) => idDoFragmento(el) !== id);
  const folha = maisProximo(folhas(), (f) => distanciaVertical(f.getBoundingClientRect(), y));
  const naFolha = folha ? candidatos.filter((el) => folha.contains(el)) : [];
  const perto = maisProximo(naFolha.length ? naFolha : candidatos, (el) => distanciaVertical(el.getBoundingClientRect(), y));
  if (!perto) {
    arrasto.alvo = null;
    marca.hidden = true;
    return;
  }
  const r = perto.getBoundingClientRect();
  const alvo = { id: idDoFragmento(perto), depois: y > r.top + r.height / 2 };
  const partes = candidatos.filter((el) => idDoFragmento(el) === alvo.id);
  const borda = (alvo.depois ? partes[partes.length - 1] : partes[0]).getBoundingClientRect();
  arrasto.alvo = alvo;
  marca.hidden = false;
  marca.style.left = `${borda.left}px`;
  marca.style.width = `${borda.width}px`;
  marca.style.top = `${(alvo.depois ? borda.bottom : borda.top) - 1.5}px`;
}

/** Rola a área enquanto o dedo está parado perto da borda de cima ou de baixo. */
function rolarNaBorda(): void {
  if (!arrasto || !area) return;
  if (!arrasto.fragmento.isConnected) { terminarArrasto(false); return; }
  const a = area.getBoundingClientRect();
  const { y } = arrasto;
  let passo = 0;
  if (y < a.top + BORDA_ROLAGEM) passo = -VELOCIDADE_ROLAGEM * Math.min(1, (a.top + BORDA_ROLAGEM - y) / BORDA_ROLAGEM);
  else if (y > a.bottom - BORDA_ROLAGEM) passo = VELOCIDADE_ROLAGEM * Math.min(1, (y - a.bottom + BORDA_ROLAGEM) / BORDA_ROLAGEM);
  if (passo) {
    const antes = area.scrollTop;
    area.scrollTop += passo;
    if (area.scrollTop !== antes) atualizarAlvo();
  }
  arrasto.quadro = requestAnimationFrame(rolarNaBorda);
}

/** Solta (ou desiste) e volta a uma folha por vez, na página do bloco. */
function terminarArrasto(soltar: boolean): void {
  cancelarPegada();
  if (!arrasto) return;
  const { id, alvo, fantasma, marca, quadro } = arrasto;
  arrasto = null;
  cancelAnimationFrame(quadro);
  fantasma.remove();
  marca.remove();
  paginas?.querySelectorAll('.mobile-bloco-na-mao').forEach((el) => el.classList.remove('mobile-bloco-na-mao'));
  delete raiz.dataset.mobileArrastando;

  if (soltar && alvo && paginas) {
    paginas.dispatchEvent(new CustomEvent('artbook:mover-bloco', { detail: { id, alvo: alvo.id, depois: alvo.depois } }));
  }
  idParaSeguir = id;
  atualizarFolhaEContexto();
  mostrarBlocoNaFolha(id);
}

/** Traz o bloco para a vista dentro da folha atual (um terço abaixo do topo). */
function mostrarBlocoNaFolha(id: string): void {
  if (!area) return;
  const el = fragmentos().find((f) => idDoFragmento(f) === id && f.closest('.mobile-folha-atual'));
  if (!el) { area.scrollTo({ top: 0 }); return; }
  const r = el.getBoundingClientRect();
  const a = area.getBoundingClientRect();
  area.scrollTo({ top: Math.max(0, area.scrollTop + r.top - a.top - a.height / 3) });
}

/** Começa a contar o "segurar" se o ponto caiu num bloco que pode ser pego. */
function iniciarPegada(alvo: EventTarget | null, x: number, y: number, toque: boolean): void {
  cancelarPegada();
  if (!consultaCelular.matches || raiz.dataset.mobileMode !== 'page') return;
  if (!(alvo instanceof Element)) return;
  if (alvo.closest('button, input, select, textarea, label, a, [data-prancha-act], [data-tabela-act], .prancha-opcoes')) return;
  const fragmento = alvo.closest<HTMLElement>(FRAGMENTOS);
  if (!fragmento || fragmento.closest('.papel-pretextual, .pretextual-empilhada-oculta, .postextual-empilhada-oculta')) return;
  pegada = { fragmento, x, y, toque, temporizador: window.setTimeout(comecarArrasto, ESPERA_SEGURAR) };
}

/** Dedo ou mouse andou: antes do tempo é rolagem/seleção; depois, arrasto. */
function moverPonto(x: number, y: number): boolean {
  if (pegada && Math.hypot(x - pegada.x, y - pegada.y) > TOLERANCIA_DEDO) cancelarPegada();
  if (!arrasto) return false;
  moverArrasto(x, y);
  return true;
}

paginas?.addEventListener('touchstart', (evento) => {
  if (evento.touches.length !== 1) { cancelarPegada(); return; }
  const toque = evento.touches[0];
  iniciarPegada(evento.target, toque.clientX, toque.clientY, true);
}, { passive: true });

paginas?.addEventListener('touchmove', (evento) => {
  const toque = evento.touches[0];
  if (toque && moverPonto(toque.clientX, toque.clientY)) evento.preventDefault();
}, { passive: false });

paginas?.addEventListener('touchend', (evento) => {
  if (!arrasto) { cancelarPegada(); return; }
  // Sem isto o toque viraria um clique no bloco e abriria o teclado.
  evento.preventDefault();
  terminarArrasto(true);
});
paginas?.addEventListener('touchcancel', () => terminarArrasto(false));

// Mouse (janela estreita no computador, DevTools sem toque): segurar o botão
// faz o mesmo que o dedo. Mexer antes do tempo continua selecionando texto.
let engolirClique = false;
paginas?.addEventListener('pointerdown', (evento) => {
  if (evento.pointerType !== 'mouse' || evento.button !== 0) return;
  iniciarPegada(evento.target, evento.clientX, evento.clientY, false);
});
window.addEventListener('pointermove', (evento) => {
  if (evento.pointerType === 'mouse' && moverPonto(evento.clientX, evento.clientY)) evento.preventDefault();
});
window.addEventListener('pointerup', (evento) => {
  if (evento.pointerType !== 'mouse') return;
  if (!arrasto) { cancelarPegada(); return; }
  // O clique que vem logo depois cairia no bloco sob o mouse e o selecionaria.
  engolirClique = true;
  setTimeout(() => { engolirClique = false; }, 0);
  terminarArrasto(true);
});
window.addEventListener('click', (evento) => {
  if (!engolirClique) return;
  engolirClique = false;
  evento.preventDefault();
  evento.stopPropagation();
}, true);

// O toque longo do sistema (menu de contexto, seleção de texto) não disputa o
// gesto. Com o mouse, só depois de pegar: antes disso o clique põe o cursor.
for (const tipo of ['contextmenu', 'selectstart']) {
  paginas?.addEventListener(tipo, (evento) => { if (arrasto || pegada?.toque) evento.preventDefault(); });
}
area?.addEventListener('scroll', () => { if (pegada) cancelarPegada(); }, { passive: true });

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
