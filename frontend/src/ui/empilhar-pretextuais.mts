// Recolhe as páginas iniciais apenas na bancada. O documento e sua paginação
// continuam completos para edição, navegação e impressão.
const CHAVE = 'artbook-pretextuais-empilhados-v1';
const raiz = document.documentElement;
const paginas = document.getElementById('paginas');
const botao = document.getElementById('empilhar-pretextuais');
const valor = document.getElementById('valor-empilhar-pretextuais');
const botaoPos = document.getElementById('empilhar-pos-textuais');
const valorPos = document.getElementById('valor-empilhar-pos-textuais');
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
    && !folha.classList.contains('postextual-empilhada-oculta')).length;
  const estilo = getComputedStyle(raiz);
  const alturaFolha = parseFloat(estilo.getPropertyValue('--papel-h')) || 240;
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

/** Poucas folhas ficam alinhadas; o leque é reservado para pilhas maiores. */
export function desenhoDaPilha(quantidade: number): { estilo: 'compacta' | 'leque'; folhas: Array<{ angulo: number; deslocamento: number }> } {
  if (quantidade <= 2) return { estilo: 'compacta', folhas: Array.from({ length: Math.max(0, quantidade) }, (_, i) => ({ angulo: 0, deslocamento: (i + 1) * 4 })) };
  const angulos = quantidade === 3 ? [-5, 0, 5] : [-5, -2.5, 2.5, 5];
  return { estilo: 'leque', folhas: angulos.map(angulo => ({ angulo, deslocamento: 0 })) };
}

function desenharPilha(folhas: HTMLElement[], ancora: number, ocultas: HTMLElement[], prefixo: 'pretextuais' | 'postextuais'): void {
  if (!ocultas.length) return;
  const nomeOculto = prefixo === 'pretextuais' ? 'pretextual' : 'postextual';
  for (const folha of ocultas) {
    folha.classList.add(`${nomeOculto}-empilhada-oculta`);
    folha.setAttribute('aria-hidden', 'true');
    folha.inert = true;
  }
  const capa = folhas[ancora];
  capa.dataset.pilhaQuantidade = String(ocultas.length);
  capa.dataset.pilhaRotulo = `${ocultas.length} ${ocultas.length === 1 ? 'página empilhada' : 'páginas empilhadas'}`;
  const leque = document.createElement('div');
  leque.className = `${prefixo}-leque`;
  leque.setAttribute('aria-hidden', 'true');
  const desenho = desenhoDaPilha(ocultas.length);
  capa.dataset.pilhaEstilo = desenho.estilo;
  desenho.folhas.forEach(({ angulo, deslocamento }, indice) => {
    const folha = document.createElement('span');
    folha.style.setProperty('--leque-angulo', `${angulo}deg`);
    folha.style.setProperty('--pilha-deslocamento', `${deslocamento}px`);
    folha.style.setProperty('--leque-indice', String(indice));
    leque.appendChild(folha);
  });
  capa.prepend(leque);
}

function ancoraPosTextual(folhas: HTMLElement[]): number {
  // A primeira página de Referências funciona como capa. Em documentos sem
  // bibliografia, o primeiro apêndice/anexo disponível assume esse papel.
  const referencia = folhas.findIndex((folha) => folha.querySelector('.capitulo-referencias'));
  return referencia >= 0 ? referencia : folhas.findIndex((folha) => folha.querySelector('.capitulo-pos-textual'));
}

export function atualizarEmpilhamentoPretextuais(): void {
  if (!paginas || !botao) return;
  const folhas = [...paginas.querySelectorAll<HTMLElement>(':scope > .papel')];
  const classesPorFolha = folhas.map((folha) => [...folha.classList]);
  // A âncora é a PRIMEIRA pré-textual (capa quando há, folha de rosto quando
  // não há — o caso da Tese ITA). A disponibilidade não é uma lista de perfis:
  // é o que o autor vê.
  const capa = ancoraDaPilha(classesPorFolha);
  const disponivel = temPilha(classesPorFolha);

  botao.hidden = !disponivel;
  const recolher = ativo && disponivel;
  raiz.toggleAttribute('data-pretextuais-empilhados', recolher);
  const ancoraPos = ancoraPosTextual(folhas);
  const disponivelPos = ancoraPos >= 0 && ancoraPos < folhas.length - 1;
  const recolherPos = ativoPos && disponivelPos;
  if (botaoPos) botaoPos.hidden = !disponivelPos;
  raiz.toggleAttribute('data-postextuais-empilhados', recolherPos);
  for (const folha of folhas) {
    folha.classList.remove('pretextual-empilhada-oculta');
    folha.classList.remove('postextual-empilhada-oculta');
    folha.removeAttribute('data-pilha-quantidade');
    folha.removeAttribute('data-pilha-rotulo');
    folha.removeAttribute('data-pilha-estilo');
    folha.removeAttribute('aria-hidden');
    folha.inert = false;
    for (const antigo of folha.querySelectorAll('.pretextuais-leque, .postextuais-leque')) {
      const expandindo = antigo.classList.contains('pretextuais-leque') ? !recolher : !recolherPos;
      if (expandindo) {
        antigo.classList.add('pilha-desempilhando');
        window.setTimeout(() => antigo.remove(), 460);
      } else antigo.remove();
    }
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
  ajustarAltura(folhas);
}

botao?.addEventListener('click', () => {
  ativo = !ativo;
  try { localStorage.setItem(CHAVE, ativo ? 'sim' : 'nao'); } catch { /* a opção segue ativa nesta sessão */ }
  atualizarEmpilhamentoPretextuais();
});

botaoPos?.addEventListener('click', () => {
  ativoPos = !ativoPos;
  try { localStorage.setItem(CHAVE_POS, ativoPos ? 'sim' : 'nao'); } catch { /* a opção segue ativa nesta sessão */ }
  atualizarEmpilhamentoPretextuais();
});

// O perfil e as páginas são trocados pelo app sem recarregar a página.
if (paginas) {
  new MutationObserver(atualizarEmpilhamentoPretextuais).observe(paginas, { childList: true });
}
new MutationObserver(atualizarEmpilhamentoPretextuais).observe(raiz, {
  attributes: true,
  attributeFilter: ['data-perfil-documento', 'data-revista'],
});
atualizarEmpilhamentoPretextuais();
