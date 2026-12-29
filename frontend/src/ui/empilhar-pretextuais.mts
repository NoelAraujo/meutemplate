import { mmDe } from '../paginar/medidas.ts';
import { atualizarFolhaUnica, definirFolhaUnica, folhaUnicaLigada, CLASSE_OCULTA } from './folha-unica.mts';
// Recolhe as páginas iniciais apenas na bancada. O documento e sua paginação
// continuam completos para edição, navegação e impressão.
const CHAVE = 'artbook-pretextuais-empilhados-v1';
const raiz = document.documentElement;
const paginas = document.getElementById('paginas');
const botao = document.getElementById('empilhar-pretextuais');
const valor = document.getElementById('valor-empilhar-pretextuais');
const botaoPos = document.getElementById('empilhar-pos-textuais');
const valorPos = document.getElementById('valor-empilhar-pos-textuais');
const botaoCap = document.getElementById('empilhar-capitulos');
const valorCap = document.getElementById('valor-empilhar-capitulos');
const CHAVE_CAP = 'artbook-capitulos-empilhados-v1';
// Cada exceção inverte o padrão global para um capítulo.
const excecoesCap = new Set<string>();
let ativoCap = false;
try { ativoCap = localStorage.getItem(CHAVE_CAP) === 'sim'; } catch { /* preferência apenas nesta sessão */ }
const CHAVE_POS = 'artbook-postextuais-empilhados-v1';

/**
 * O padrão é EMPILHADO: o que se guarda é a EXCEÇÃO. Só um "nao" gravado
 * desliga — quem nunca mexeu na opção (ou está num navegador sem
 * `localStorage`) vê as pré-textuais recolhidas, que é o que o autor quer na
 * bancada: a capa e a abertura do primeiro capítulo em foco.
 */
export function empilhadoPorPadrao(valorGravado: string | null): boolean {
  return valorGravado !== 'nao';
}

function lerPreferencia(): boolean {
  try { return empilhadoPorPadrao(localStorage.getItem(CHAVE)); } catch { return true; }
}

let ativo = lerPreferencia();
let ativoPos = (() => { try { return localStorage.getItem(CHAVE_POS) === 'sim'; } catch { return false; } })();

function ajustarAltura(folhas: HTMLElement[]): void {
  const visiveis = folhas.filter((folha) => !folha.classList.contains('pretextual-empilhada-oculta')
    && !folha.classList.contains('capitulo-empilhada-oculta')
    && !folha.classList.contains('postextual-empilhada-oculta')
    && !folha.classList.contains(CLASSE_OCULTA)).length;
  const estilo = getComputedStyle(raiz);
  const alturaFolha = mmDe(estilo.getPropertyValue('--papel-h')) || 240;
  const vao = 8;
  const paginasVisiveis = Math.max(1, visiveis);
  const alturaLivro = paginasVisiveis * alturaFolha + (paginasVisiveis - 1) * vao;
  const aberturas = Math.ceil(paginasVisiveis / 2);
  const alturaRevista = aberturas * alturaFolha + (aberturas - 1) * vao;
  raiz.style.setProperty('--altura-livro', `${alturaLivro}mm`);
  raiz.style.setProperty('--altura-revista', `${alturaRevista}mm`);
}

/**
 * A ÂNCORA da pilha: a PRIMEIRA folha pré-textual do documento.
 *
 * Não é a capa e não pode ser: a Tese ITA não tem capa (as pré-textuais dela
 * começam na folha de rosto), e exigir uma capa deixava o recurso indisponível
 * justamente lá. A capa é a âncora quando existe; quando não existe, é a
 * primeira pré-textual que fica visível com as outras recolhidas atrás dela.
 */
export function ancoraDaPilha(classesPorFolha: readonly (readonly string[])[]): number {
  return classesPorFolha.findIndex((classes) => classes.includes('papel-pretextual'));
}

/**
 * Há o que empilhar? Precisa de uma âncora E de pelo menos uma folha
 * pré-textual (ou em branco de paridade) depois dela — é o que o autor vê.
 */
export function temPilha(classesPorFolha: readonly (readonly string[])[]): boolean {
  const ancora = ancoraDaPilha(classesPorFolha);
  if (ancora < 0) return false;
  return fimDaPilha(classesPorFolha) > ancora + 1;
}

/**
 * Onde a pilha TERMINA: depois da ÚLTIMA folha pré-textual.
 *
 * O CONTRATO do empilhamento, em uma frase: **só a âncora fica visível, e a
 * folha seguinte é a primeira folha ESCRITA do trabalho** (a introdução ou o
 * que o autor puser primeiro). A pilha recolhe, portanto, TODA a sequência
 * pré-textual que vem depois da âncora — e as folhas em branco de paridade que
 * estiverem no meio dela (UNIP e USP), que também pertencem à sequência.
 *
 * NÃO procure a "abertura do primeiro capítulo" por `.capitulo`: na UNIFESP o
 * RESUMO já é um `<header class="capitulo capitulo-pos-textual">`, então a
 * procura parava ali e agradecimentos, sumário e companhia ficavam à mostra. A
 * classe da FOLHA (`papel-pretextual`) é o único critério confiável — foi assim
 * que este desenho quebrou depois de "melhorado".
 *
 * Com o empilhamento DESLIGADO nada disto vale: nenhuma folha é escondida e o
 * CSS da pilha não se aplica (ele depende de `[data-pretextuais-empilhados]`).
 */
export function fimDaPilha(classesPorFolha: readonly (readonly string[])[]): number {
  const ancora = ancoraDaPilha(classesPorFolha);
  if (ancora < 0) return 0;
  let fim = ancora + 1;
  while (fim < classesPorFolha.length
    && (classesPorFolha[fim].includes('papel-pretextual')
      || classesPorFolha[fim].includes('papel-em-branco-unip'))) fim += 1;
  return fim;
}

/** Abertura máxima do leque, em graus. */
const ANGULO_DA_PILHA = 1.6;

/** Poucas folhas ficam alinhadas; o leque é reservado para pilhas maiores. */
export function desenhoDaPilha(quantidade: number): { estilo: 'compacta' | 'leque'; folhas: Array<{ angulo: number; deslocamento: number }> } {
  if (quantidade <= 2) return { estilo: 'compacta', folhas: Array.from({ length: Math.max(0, quantidade) }, (_, i) => ({ angulo: 0, deslocamento: (i + 1) * 4 })) };
  // Ângulos pequenos: as folhas de trás aparecem só como beiradas, perto da folha da frente
  // (a ±5° elas se abriam mais de 2 cm para fora da página).
  const angulos = quantidade === 3 ? [-ANGULO_DA_PILHA, 0, ANGULO_DA_PILHA] : [-ANGULO_DA_PILHA, -ANGULO_DA_PILHA / 2, ANGULO_DA_PILHA / 2, ANGULO_DA_PILHA];
  return { estilo: 'leque', folhas: angulos.map(angulo => ({ angulo, deslocamento: 0 })) };
}

function desenharPilha(folhas: HTMLElement[], ancora: number, ocultas: HTMLElement[], prefixo: 'pretextuais' | 'postextuais' | 'capitulos'): void {
  if (!ocultas.length) return;
  const nomeOculto = prefixo === 'capitulos' ? 'capitulo' : prefixo === 'pretextuais' ? 'pretextual' : 'postextual';
  for (const folha of ocultas) {
    folha.classList.add(`${nomeOculto}-empilhada-oculta`);
    folha.setAttribute('aria-hidden', 'true');
    folha.inert = true;
  }
  const capa = folhas[ancora];
  capa.dataset.pilhaQuantidade = String(ocultas.length);
  if (prefixo !== 'capitulos') capa.dataset.pilhaRotulo = `${ocultas.length} ${ocultas.length === 1 ? 'página empilhada' : 'páginas empilhadas'}`;
  const leque = document.createElement('div');
  leque.className = `${prefixo}-leque`;
  leque.setAttribute('aria-hidden', 'true');
  const desenho = desenhoDaPilha(ocultas.length);
  capa.dataset.pilhaEstilo = desenho.estilo;
  desenho.folhas.forEach(({ angulo, deslocamento }, indice) => {
    const folha = document.createElement('span');
    folha.style.setProperty('--leque-angulo', `${angulo}deg`);
    folha.style.setProperty('--pilha-deslocamento', `${deslocamento}px`);
    // A primeira folha fica por cima, na mesma ordem em que as folhas reais pousam.
    folha.style.zIndex = String(desenho.folhas.length - indice);
    leque.appendChild(folha);
  });
  capa.prepend(leque);
  if (prefixo !== 'capitulos') {
    // O mesmo botão dos capítulos: abre a pilha sem passar pelo ribbon (que faz o voo das folhas).
    const controle = document.createElement('button');
    controle.type = 'button';
    controle.className = 'pilha-capitulo-controle';
    controle.setAttribute('aria-expanded', 'false');
    controle.textContent = `Abrir +${ocultas.length} ${ocultas.length === 1 ? 'página' : 'páginas'}`;
    controle.title = prefixo === 'pretextuais' ? 'Mostrar as páginas pré-textuais' : 'Mostrar as páginas pós-textuais';
    controle.addEventListener('click', (e) => {
      e.stopPropagation();
      (prefixo === 'pretextuais' ? botao : botaoPos)?.click();
    });
    capa.append(controle);
  }
}

function ancoraPosTextual(folhas: HTMLElement[]): number {
  // A primeira página de Referências funciona como capa. Em documentos sem
  // bibliografia, o primeiro apêndice/anexo disponível assume esse papel.
  // Uma consulta na raiz acha o primeiro elemento em ordem de documento; subir
  // até a folha dá o índice. Consultar folha por folha varria cada uma delas.
  const primeiraFolhaCom = (seletor: string): number => {
    let el: Element | null = paginas?.querySelector(seletor) ?? null;
    while (el && el.parentElement !== paginas) el = el.parentElement;
    if (!el) return -1;
    const indice = folhas.indexOf(el as HTMLElement);
    // O achado fora de uma folha direta (não esperado): cai no caminho antigo.
    return indice >= 0 ? indice : folhas.findIndex((folha) => folha.querySelector(seletor));
  };
  const referencia = primeiraFolhaCom('.capitulo-referencias');
  return referencia >= 0 ? referencia : primeiraFolhaCom('.papel:not(.papel-pretextual) .capitulo-pos-textual');
}

/** Os limites são páginas reais. Um capítulo de uma folha não precisa de pilha. */
export function intervalosCapitulos(inicios: number[], fim: number) {
  return inicios.map((inicio, i) => ({ inicio, limite: inicios[i + 1] ?? fim }))
    .filter(({ inicio, limite }) => limite > inicio + 1);
}

function organizarCapitulos(folhas: HTMLElement[], inicioTexto: number, fimTexto: number): void {
  if (!botaoCap) return;
  const titulos = new Map<number, HTMLElement>();
  for (let i = inicioTexto; i < fimTexto; i++) {
    const titulo = folhas[i].querySelector<HTMLElement>('.capitulo[data-id]:not(.capitulo-pos-textual, .capitulo-referencias)');
    if (titulo) titulos.set(i, titulo);
  }
  const grupos = intervalosCapitulos([...titulos.keys()], fimTexto);
  // Com uma folha por vez não há pilha de capítulo: o monte é o documento inteiro.
  const unica = folhaUnicaLigada();
  const ligado = ativoCap && grupos.length > 0 && !unica;

  raiz.toggleAttribute('data-capitulos-empilhados', !unica && grupos.some(g => capituloEmpilhado(titulos.get(g.inicio)!.dataset.id!)));
  botaoCap.setAttribute('aria-checked', String(ligado));
  botaoCap.setAttribute('aria-pressed', String(ligado));
  if (valorCap) valorCap.textContent = ligado ? 'Ligado' : 'Desligado';
  if (unica) return;
  for (const { inicio, limite } of grupos) {
    const titulo = titulos.get(inicio)!;
    const id = titulo.dataset.id!;
    const aberto = !capituloEmpilhado(id);
    const outras = folhas.slice(inicio + 1, limite);
    if (!aberto) desenharPilha(folhas, inicio, outras, 'capitulos');
    const controle = document.createElement('button');
    controle.type = 'button';
    controle.className = 'pilha-capitulo-controle';
    controle.setAttribute('aria-expanded', String(aberto));
    controle.textContent = aberto ? 'Empilhar capítulo' : 'Abrir +' + outras.length + (outras.length === 1 ? ' página' : ' páginas');
    controle.title = (aberto ? 'Empilhar ' : 'Abrir ') + titulo.textContent?.trim();
    controle.addEventListener('click', e => {
      e.stopPropagation();
      alternarComVoo('capitulos', () => definirPilhaCapitulo(aberto, id));
      document.dispatchEvent(new Event('artbook:pilhas-capitulos'));
      folhas[inicio].querySelector<HTMLElement>('.pilha-capitulo-controle')?.focus({ preventScroll: true });
    });
    folhas[inicio].append(controle);
  }
}

export function capituloEmpilhado(id: string): boolean {
  return ativoCap !== excecoesCap.has(id);
}

export function definirPilhaCapitulo(fechar: boolean, id?: string): void {
  if (id) {
    if (capituloEmpilhado(id) === fechar) return;
    if (fechar === ativoCap) excecoesCap.delete(id);
    else excecoesCap.add(id);
    atualizarEmpilhamentoPretextuais();
    return;
  }
  ativoCap = fechar;
  excecoesCap.clear();
  try { localStorage.setItem(CHAVE_CAP, ativoCap ? 'sim' : 'nao'); } catch { /* preferência apenas nesta sessão */ }
  atualizarEmpilhamentoPretextuais();
}

/**
 * Pedir uma pilha com uma folha por vez ligada sai desse modo e entrega a pilha
 * pedida (a preferência dela pode já estar ligada, só suspensa).
 */
function sairDaFolhaUnica(ligarPilha: () => void): boolean {
  if (!folhaUnicaLigada()) return false;
  ligarPilha();
  definirFolhaUnica(false);
  return true;
}

botaoCap?.addEventListener('click', () => {
  if (sairDaFolhaUnica(() => definirPilhaCapitulo(true))) {
    document.dispatchEvent(new Event('artbook:pilhas-capitulos'));
    return;
  }
  alternarComVoo('capitulos', () => definirPilhaCapitulo(!ativoCap));
  document.dispatchEvent(new Event('artbook:pilhas-capitulos'));
});

export function atualizarEmpilhamentoPretextuais(): void {
  if (!paginas || !botao) return;
  moPaginas?.takeRecords();
  // Repaginar ou trocar de perfil no meio do voo: as folhas param onde a nova
  // tela as quer, sem resto de animação.
  pousarVoo();
  const folhas = [...paginas.querySelectorAll<HTMLElement>(':scope > .papel')];
  const classesPorFolha = folhas.map((folha) => [...folha.classList]);
  // A âncora é a PRIMEIRA pré-textual (capa quando há, folha de rosto quando
  // não há — o caso da Tese ITA). A disponibilidade não é uma lista de perfis:
  // é o que o autor vê.
  const capa = ancoraDaPilha(classesPorFolha);
  const disponivel = temPilha(classesPorFolha);

  botao.hidden = !disponivel;
  const unica = folhaUnicaLigada();
  const recolher = ativo && disponivel && !unica;
  raiz.toggleAttribute('data-pretextuais-empilhados', recolher);
  const ancoraPos = ancoraPosTextual(folhas);
  const disponivelPos = ancoraPos >= 0 && ancoraPos < folhas.length - 1;
  const recolherPos = ativoPos && disponivelPos && !unica;
  if (botaoPos) botaoPos.hidden = !disponivelPos;
  raiz.toggleAttribute('data-postextuais-empilhados', recolherPos);
  for (const antigo of paginas.querySelectorAll('.pretextuais-leque, .postextuais-leque, .capitulos-leque, .pilha-capitulo-controle')) antigo.remove();
  for (const folha of folhas) {
    folha.classList.remove('pretextual-empilhada-oculta');
    folha.classList.remove('capitulo-empilhada-oculta');
    folha.classList.remove('postextual-empilhada-oculta');
    folha.removeAttribute('data-pilha-quantidade');
    folha.removeAttribute('data-pilha-rotulo');
    folha.removeAttribute('data-pilha-estilo');
    folha.removeAttribute('aria-hidden');
    folha.inert = false;
  }

  if (recolher) {
    // A mesma regra para todos os perfis (ver `fimDaPilha`): some tudo o que é
    // pré-textual, e a próxima folha visível é a primeira escrita.
    const ocultas = folhas.slice(capa + 1, fimDaPilha(classesPorFolha));
    const quantidade = ocultas.length;
    if (quantidade) {
      desenharPilha(folhas, capa, ocultas, 'pretextuais');
    }
  }

  organizarCapitulos(folhas, fimDaPilha(classesPorFolha), ancoraPos < 0 ? folhas.length : ancoraPos);
  if (recolherPos) desenharPilha(folhas, ancoraPos, folhas.slice(ancoraPos + 1), 'postextuais');

  botao.setAttribute('aria-pressed', String(recolher));
  botao.setAttribute('aria-checked', String(recolher));
  if (valor) valor.textContent = recolher ? 'Ligado' : 'Desligado';
  if (botaoPos) {
    botaoPos.setAttribute('aria-pressed', String(recolherPos));
    botaoPos.setAttribute('aria-checked', String(recolherPos));
    botaoPos.title = recolherPos
      ? 'Mostrar novamente todas as páginas pós-textuais'
      : 'Recolhe os elementos pós-textuais a partir da primeira folha de Referências';
  }
  if (valorPos) valorPos.textContent = recolherPos ? 'Ligado' : 'Desligado';
  botao.title = recolher
    ? 'Mostrar novamente todas as páginas pré-textuais'
    : 'Recolhe as páginas pré-textuais e deixa a abertura do primeiro capítulo em foco';
  atualizarFolhaUnica();
  ajustarAltura(folhas);
  document.dispatchEvent(new Event('artbook:pilhas-textuais'));
}

/* --------------------------------------------------------------------------
   O VOO das folhas — só quando o autor alterna a opção. Repaginar desenha a
   pilha parada: animação a cada tecla seria ruído.

   Empilhar: as folhas REAIS deslizam para baixo da âncora e pousam no lugar
   das folhas do leque, que assumem uma a uma, cada uma quando a sua folha
   pousa; as folhas seguintes sobem para fechar o vão. Desempilhar é o inverso:
   as folhas saem de baixo da âncora, uma após a outra, e as seguintes descem.
   É FLIP (mede antes, muda, mede depois, anima a diferença): o layout final já
   está pronto desde o primeiro quadro, a animação é só `transform` e `opacity`.

   As camadas não mudam durante o voo: o que voa fica atrás da âncora e das
   vizinhas (z-index negativo), que é onde o leque mora depois. Trocar a ordem
   só no pouso faria as pontas do leque saltarem de cima para baixo da vizinha.

   Só voa o que está perto da tela — uma tese tem dezenas de pré-textuais, e
   folha fora de vista não precisa de coreografia.
   -------------------------------------------------------------------------- */
const DURACAO = 520;
const ESCALONAMENTO = 45;
const MAX_VOANDO = 8;
const CURVA = 'cubic-bezier(.22,.75,.25,1)';

let voo: { animacoes: Animation[]; limpar: Array<() => void> } | null = null;

function pousarVoo(): void {
  if (!voo) return;
  const atual = voo;
  voo = null;
  for (const animacao of atual.animacoes) animacao.cancel();
  for (const limpar of atual.limpar) limpar();
}

function movimentoReduzido(): boolean {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; }
}

function folhasNaTela(): HTMLElement[] {
  return paginas ? [...paginas.querySelectorAll<HTMLElement>(':scope > .papel')] : [];
}

/** O retângulo da folha e o da tela útil (a `.area` que rola), em px de tela. */
function janela(): { topo: number; base: number; altura: number } {
  const area = paginas?.closest('.area')?.getBoundingClientRect();
  const topo = area ? area.top : 0;
  const base = area ? area.bottom : innerHeight;
  return { topo, base, altura: base - topo };
}

function perto(r: DOMRect | undefined, j: ReturnType<typeof janela>): boolean {
  return !!r && r.height > 0 && r.bottom > j.topo - j.altura * 0.5 && r.top < j.base + j.altura * 0.5;
}

/** A pose de cada folha do leque (o mesmo `desenhoDaPilha` que o desenha). */
function poseNoLeque(indice: number, quantidade: number): { angulo: number; deslocamento: number } {
  const desenho = desenhoDaPilha(quantidade).folhas;
  return desenho[Math.min(indice, desenho.length - 1)] ?? { angulo: 0, deslocamento: 0 };
}

type PrefixoPilha = 'pretextuais' | 'postextuais' | 'capitulos';
const NOME_OCULTO: Record<PrefixoPilha, string> = { pretextuais: 'pretextual', postextuais: 'postextual', capitulos: 'capitulo' };

/** As pilhas da tela: cada âncora (a folha que carrega o leque) e as folhas escondidas logo depois dela. */
function pilhasDaTela(folhas: HTMLElement[], prefixo: PrefixoPilha): Map<HTMLElement, HTMLElement[]> {
  const classeOculta = `${NOME_OCULTO[prefixo]}-empilhada-oculta`;
  const pilhas = new Map<HTMLElement, HTMLElement[]>();
  folhas.forEach((folha, i) => {
    if (!folha.querySelector(`:scope > .${prefixo}-leque`)) return;
    const ocultas: HTMLElement[] = [];
    for (let k = i + 1; k < folhas.length && folhas[k].classList.contains(classeOculta); k++) ocultas.push(folhas[k]);
    pilhas.set(folha, ocultas);
  });
  return pilhas;
}

function alternarComVoo(prefixo: PrefixoPilha, mudar: () => void): void {
  pousarVoo();
  if (!paginas || movimentoReduzido() || typeof Element.prototype.animate !== 'function') {
    mudar();
    atualizarEmpilhamentoPretextuais();
    return;
  }
  const classeOculta = `${NOME_OCULTO[prefixo]}-empilhada-oculta`;

  const folhasAntes = folhasNaTela();
  const antes = new Map(folhasAntes.map((f) => [f, f.getBoundingClientRect()]));
  const pilhasAntes = pilhasDaTela(folhasAntes, prefixo);

  mudar();
  atualizarEmpilhamentoPretextuais();

  // O vão entre colunas muda com a pilha, e o encaixe na largura muda o zoom:
  // tem de ser antes de medir, ou a folha seguinte pula depois.
  window.dispatchEvent(new Event('artbook:vao-das-folhas'));
  const folhas = folhasNaTela();
  // Folhas trocadas pela repaginação: só a troca seca.
  if (folhas.length !== folhasAntes.length) return;
  const pilhasDepois = pilhasDaTela(folhas, prefixo);

  // Só voam as pilhas que mudaram: a que ganhou folhas está se fechando, a que perdeu está se abrindo.
  interface Mudanca { ancora: HTMLElement; ocultas: HTMLElement[]; recolhendo: boolean }
  const mudancas: Mudanca[] = [];
  for (const ancora of new Set([...pilhasAntes.keys(), ...pilhasDepois.keys()])) {
    const a = pilhasAntes.get(ancora) ?? [];
    const d = pilhasDepois.get(ancora) ?? [];
    if (a.length === d.length) continue;
    mudancas.push(d.length > a.length ? { ancora, ocultas: d, recolhendo: true } : { ancora, ocultas: a, recolhendo: false });
  }
  if (!mudancas.length) return;

  const depois = new Map(folhas.map((f) => [f, f.getBoundingClientRect()]));
  const caixa = paginas.getBoundingClientRect();
  // `.paginas` é escalada pela lupa: px de tela ÷ escala = px da folha.
  const escala = paginas.offsetWidth ? caixa.width / paginas.offsetWidth : 1;
  const j = janela();

  const animacoes: Animation[] = [];
  const limpar: Array<() => void> = [];
  const estilo = (el: HTMLElement, props: Record<string, string>) => {
    const anteriores = Object.keys(props).map((p) => [p, el.style.getPropertyValue(p)] as const);
    for (const [p, v] of Object.entries(props)) el.style.setProperty(p, v);
    limpar.push(() => { for (const [p, v] of anteriores) el.style.setProperty(p, v); });
  };

  const ancoras = new Set(mudancas.map((m) => m.ancora));
  const todasOcultas = new Set(mudancas.flatMap((m) => m.ocultas));
  let voandoTotal = 0;
  for (const { ancora, ocultas, recolhendo } of mudancas) {
    const quantidade = ocultas.length;
    const ancoraR = (recolhendo ? depois : antes).get(ancora)!;
    // As folhas da pilha, da mais próxima da âncora para a mais distante.
    const voando = ocultas
      .map((folha, indice) => ({ folha, indice }))
      .filter(({ folha }) => perto((recolhendo ? antes : depois).get(folha), j))
      .slice(0, Math.max(0, MAX_VOANDO - voandoTotal));
    voandoTotal += voando.length;
    let ultimoPouso = 0;
    /** Quando cada folha do leque recebe a sua folha real: a pose de índice i pousa em `pousos[i]`. */
    const pousos = new Map<number, number>();
    const totalDePoses = desenhoDaPilha(quantidade).folhas.length;
    voando.forEach(({ folha, indice }, ordem) => {
      const r = (recolhendo ? antes : depois).get(folha)!;
      const { angulo, deslocamento } = poseNoLeque(indice, quantidade);
      const dx = (ancoraR.left - r.left) / escala + deslocamento;
      const dy = (ancoraR.top - r.top) / escala + deslocamento;
      const naPilha = `translate(${dx}px, ${dy}px) rotate(${angulo}deg)`;
      const noLugar = 'translate(0px, 0px) rotate(0deg)';
      const atraso = ordem * ESCALONAMENTO;
      ultimoPouso = Math.max(ultimoPouso, atraso + DURACAO);
      const pose = Math.min(indice, totalDePoses - 1);
      pousos.set(pose, Math.max(pousos.get(pose) ?? 0, atraso + DURACAO));
      if (recolhendo) {
        // A folha já saiu do fluxo; ela volta à tela, fora do fluxo, no lugar de
        // onde parte. `position` e `margin` vão no style, e não só na classe: a
        // `.pilha-em-voo` está na camada `componentes`, e a camada `perfis` (folhas
        // pré-textuais) vence — sem isto a folha fica `relative`, ocupa a grade e
        // só devolve o espaço no fim, quando a página seguinte pula para o lugar.
        folha.classList.add('pilha-em-voo');
        limpar.push(() => folha.classList.remove('pilha-em-voo'));
        estilo(folha, {
          position: 'absolute',
          margin: '0',
          left: `${(r.left - caixa.left) / escala}px`,
          top: `${(r.top - caixa.top) / escala}px`,
        });
      }
      estilo(folha, { 'z-index': String(-1 - ordem), 'transform-origin': '50% 100%' });
      animacoes.push(folha.animate(
        recolhendo ? [{ transform: noLugar }, { transform: naPilha }] : [{ transform: naPilha }, { transform: noLugar }],
        { duration: DURACAO, delay: atraso, easing: CURVA, fill: 'both' },
      ));
    });

    if (recolhendo) {
      // Cada folha do leque assume quando a sua folha real pousa, e o rótulo aparece
      // por último. A folha real continua embaixo até o fim, então nada pisca.
      const SURGIR = 140;
      ancora.querySelectorAll<HTMLElement>(`:scope > .${prefixo}-leque > span`).forEach((folhaDoLeque, pose) => {
        const delay = Math.max(0, (pousos.get(pose) ?? ultimoPouso) - SURGIR);
        animacoes.push(folhaDoLeque.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SURGIR, delay, easing: 'ease-out', fill: 'backwards' }));
      });
      animacoes.push(ancora.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay: Math.max(0, ultimoPouso - 60), easing: 'linear', fill: 'backwards', pseudoElement: '::after' }));
    }
  }

  // As demais folhas acompanham (FLIP). Quem estava longe entra pela borda
  // da tela, em vez de atravessar metros de documento num quarto de segundo.
  for (const folha of folhas) {
    if (ancoras.has(folha) || todasOcultas.has(folha) || folha.classList.contains(classeOculta)) continue;
    const a = antes.get(folha);
    const d = depois.get(folha);
    if (!a || !d || (!perto(a, j) && !perto(d, j))) continue;
    const dx = a.left - d.left;
    let dy = a.top - d.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    if (!perto(a, j)) dy = Math.sign(dy) * Math.min(Math.abs(dy), j.altura);
    animacoes.push(folha.animate(
      [{ transform: `translate(${dx / escala}px, ${dy / escala}px)` }, { transform: 'translate(0px, 0px)' }],
      { duration: DURACAO, easing: CURVA, fill: 'backwards' },
    ));
  }

  if (!animacoes.length) { for (const f of limpar) f(); return; }
  const atual = { animacoes, limpar };
  voo = atual;
  Promise.all(animacoes.map((a) => a.finished)).then(() => {
    if (voo === atual) pousarVoo();
  }, () => { /* cancelada: quem cancelou já limpou */ });
}

/**
 * Selecionar na lista lateral (ou no código) um bloco que mora numa folha empilhada: abre a pilha
 * dela, sem voo — o autor quer chegar ao bloco, não assistir à pilha abrir.
 */
if (paginas) document.addEventListener('artbook:revelar-folha', (e) => {
  const folha = (e as CustomEvent<Element>).detail;
  if (!(folha instanceof HTMLElement) || !paginas?.contains(folha)) return;
  pousarVoo();
  if (folha.classList.contains('pretextual-empilhada-oculta')) {
    ativo = false;
    try { localStorage.setItem(CHAVE, 'nao'); } catch { /* só nesta sessão */ }
  } else if (folha.classList.contains('postextual-empilhada-oculta')) {
    ativoPos = false;
    try { localStorage.setItem(CHAVE_POS, 'nao'); } catch { /* só nesta sessão */ }
  } else if (folha.classList.contains('capitulo-empilhada-oculta')) {
    // A pilha do capítulo é a da folha-âncora anterior: a que carrega o leque de capítulos.
    let ancora: Element | null = folha.previousElementSibling;
    while (ancora && !ancora.querySelector(':scope > .capitulos-leque')) ancora = ancora.previousElementSibling;
    const id = ancora?.querySelector<HTMLElement>('.capitulo[data-id]')?.dataset.id;
    if (!id) return;
    definirPilhaCapitulo(false, id);
    document.dispatchEvent(new Event('artbook:pilhas-capitulos'));
    return;
  } else return;
  atualizarEmpilhamentoPretextuais();
});

const gravar = (chave: string, ligado: boolean): void => {
  try { localStorage.setItem(chave, ligado ? 'sim' : 'nao'); } catch { /* a opção segue ativa nesta sessão */ }
};

botao?.addEventListener('click', () => {
  if (sairDaFolhaUnica(() => { ativo = true; gravar(CHAVE, true); })) return;
  alternarComVoo('pretextuais', () => {
    ativo = !ativo;
    gravar(CHAVE, ativo);
  });
});

botaoPos?.addEventListener('click', () => {
  if (sairDaFolhaUnica(() => { ativoPos = true; gravar(CHAVE_POS, true); })) return;
  alternarComVoo('postextuais', () => {
    ativoPos = !ativoPos;
    gravar(CHAVE_POS, ativoPos);
  });
});

if (paginas) window.addEventListener('artbook:folha-unica-modo', atualizarEmpilhamentoPretextuais);

// O perfil e as páginas são trocados pelo app sem recarregar a página.
const moPaginas = paginas ? new MutationObserver(atualizarEmpilhamentoPretextuais) : null;
if (paginas && moPaginas) {
  moPaginas.observe(paginas, { childList: true });
}
new MutationObserver(atualizarEmpilhamentoPretextuais).observe(raiz, {
  attributes: true,
  attributeFilter: ['data-perfil-documento', 'data-revista'],
});
atualizarEmpilhamentoPretextuais();
