// Recolhe as páginas iniciais apenas na bancada. O documento e sua paginação
// continuam completos para edição, navegação e impressão.
const CHAVE = 'artbook-pretextuais-empilhados-v1';
const raiz = document.documentElement;
const paginas = document.getElementById('paginas');
const botao = document.getElementById('empilhar-pretextuais');
const valor = document.getElementById('valor-empilhar-pretextuais');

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

function ajustarAltura(folhas: HTMLElement[]): void {
  const visiveis = folhas.filter((folha) => !folha.classList.contains('pretextual-empilhada-oculta')).length;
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
  return classesPorFolha.some((classes, indice) => indice > ancora
    && (classes.includes('papel-pretextual') || classes.includes('papel-em-branco-unip')));
}

/**
 * Onde a pilha TERMINA: na abertura do primeiro capítulo — ou no fim do
 * documento, quando ele só tem pré-textuais.
 *
 * Este é o desenho do TG ITA, e vale para TODOS os perfis: parar na última
 * folha pré-textual (o que os outros faziam) deixava a pilha quebrada quando
 * havia uma folha em branco ou qualquer outra folha no meio do caminho, com o
 * leque desenhado atrás de uma folha solta.
 */
export function fimDaPilha(
  classesPorFolha: readonly (readonly string[])[], primeiraAbertura: number,
): number {
  const ancora = ancoraDaPilha(classesPorFolha);
  if (ancora < 0) return 0;
  return primeiraAbertura > ancora ? primeiraAbertura : classesPorFolha.length;
}

export function atualizarEmpilhamentoPretextuais(): void {
  if (!paginas || !botao) return;
  const folhas = [...paginas.querySelectorAll<HTMLElement>(':scope > .papel')];
  const classesPorFolha = folhas.map((folha) => [...folha.classList]);
  // A âncora é a PRIMEIRA pré-textual (capa quando há, folha de rosto quando
  // não há — o caso da Tese ITA). A disponibilidade não é uma lista de perfis:
  // é o que o autor vê.
  const capa = ancoraDaPilha(classesPorFolha);
  const primeiraAbertura = folhas.findIndex((folha) => folha.querySelector('.capitulo'));
  const disponivel = temPilha(classesPorFolha);

  botao.hidden = !disponivel;
  const recolher = ativo && disponivel;
  raiz.toggleAttribute('data-pretextuais-empilhados', recolher);
  for (const folha of folhas) {
    folha.classList.remove('pretextual-empilhada-oculta');
    folha.removeAttribute('data-pilha-quantidade');
    folha.removeAttribute('data-pilha-rotulo');
    folha.removeAttribute('aria-hidden');
    folha.inert = false;
    folha.querySelector('.pretextuais-leque')?.remove();
  }

  if (recolher) {
    // Um desenho só para todos: o do TG ITA (ver `fimDaPilha`).
    const ocultas = folhas.slice(capa + 1, fimDaPilha(classesPorFolha, primeiraAbertura));
    for (const folha of ocultas) {
      folha.classList.add('pretextual-empilhada-oculta');
      folha.setAttribute('aria-hidden', 'true');
      folha.inert = true;
    }
    const quantidade = ocultas.length;
    if (quantidade) {
      folhas[capa].dataset.pilhaQuantidade = String(quantidade);
      folhas[capa].dataset.pilhaRotulo = `${quantidade} ${quantidade === 1 ? 'página empilhada' : 'páginas empilhadas'}`;
      const leque = document.createElement('div');
      leque.className = 'pretextuais-leque';
      leque.setAttribute('aria-hidden', 'true');
      const angulos = [[3], [-3, 3], [-5, 0, 5], [-5, -2.5, 2.5, 5]][Math.min(quantidade, 4) - 1] ?? [];
      for (const angulo of angulos) {
        const folha = document.createElement('span');
        folha.style.setProperty('--leque-angulo', `${angulo}deg`);
        leque.appendChild(folha);
      }
      folhas[capa].prepend(leque);
    }
  }

  botao.setAttribute('aria-pressed', String(recolher));
  botao.setAttribute('aria-checked', String(recolher));
  if (valor) valor.textContent = recolher ? 'Ligado' : 'Desligado';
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

// O perfil e as páginas são trocados pelo app sem recarregar a página.
if (paginas) {
  new MutationObserver(atualizarEmpilhamentoPretextuais).observe(paginas, { childList: true });
}
new MutationObserver(atualizarEmpilhamentoPretextuais).observe(raiz, {
  attributes: true,
  attributeFilter: ['data-perfil-documento', 'data-revista'],
});
atualizarEmpilhamentoPretextuais();
