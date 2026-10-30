/** Acabamento da bancada. Os comandos continuam nos módulos originais. */
export function iniciarBancadaLayout(): () => void {
  const raiz = document.documentElement;
  // O modo revista antigo também espelha colunas. Aqui o controle é só de tela.
  if (raiz.dataset.revista === 'sim') {
    delete raiz.dataset.bancada;
    document.getElementById('revista')?.click();
  }
  raiz.dataset.bancada = 'sim';
  const painel = document.querySelector<HTMLElement>('.app > .painel-esq');
  const dock = document.querySelector<HTMLElement>('.trilho-foco');
  const fechar = document.createElement('div');
  fechar.className = 'fechar-painel-bancada';
  fechar.innerHTML = '<button type="button" aria-label="Recolher painel lateral" title="Recolher painel lateral"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button>';
  fechar.querySelector('button')!.addEventListener('click', () => {
    document.getElementById('recolher-painel-esq')?.click();
    dock?.querySelector<HTMLButtonElement>('[role="tab"][tabindex="0"]')?.focus();
  });
  painel?.prepend(fechar);
  const larga = matchMedia('(min-width: 851px)');
  const chavePares = 'meutemplate-paginas-pares-v1';
  const animacoesFolha = new WeakMap<HTMLElement, Animation>();
  const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)');
  const animarPares = (anterior: string | undefined, proximo: string): void => {
    // A preferência inicial não deve animar o primeiro desenho do documento.
    if ((anterior !== 'sim' && anterior !== 'nao') || anterior === proximo) return;
    const folhas = [...document.querySelectorAll<HTMLElement>('.app > .area .paginas > .papel')];
    if (folhas.length === 0) return;
    for (const folha of folhas) animacoesFolha.get(folha)?.cancel();
    const antes = new Map(folhas.map(folha => [folha, folha.getBoundingClientRect()]));
    raiz.dataset.paginasPares = proximo;
    // Ler as novas caixas força o layout depois da troca de fluxo.
    const depois = folhas.map(folha => [folha, folha.getBoundingClientRect()] as const);
    const reduzido = movimentoReduzido.matches;
    for (const [folha, destino] of depois) {
      const origem = antes.get(folha)!;
      const dx = origem.left - destino.left;
      const dy = origem.top - destino.top;
      const escala = folha.offsetWidth ? destino.width / folha.offsetWidth : 1;
      const animacao = folha.animate(
        reduzido
          ? [{ opacity: 0.82 }, { opacity: 1 }]
          : [{ translate: `${dx / escala}px ${dy / escala}px` }, { translate: '0 0' }],
        {
          duration: reduzido ? 140 : proximo === 'sim' ? 440 : 300,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        },
      );
      animacoesFolha.set(folha, animacao);
      void animacao.finished.finally(() => {
        if (animacoesFolha.get(folha) === animacao) animacoesFolha.delete(folha);
      }).catch(() => {});
    }
  };
  let preferirPares = true;
  try { const salvo = localStorage.getItem(chavePares); if (salvo === 'sim' || salvo === 'nao') preferirPares = salvo === 'sim'; } catch { /* Preferência opcional. */ }
  const atualizarPares = (): void => {
    const ativo = preferirPares && larga.matches;
    const anterior = raiz.dataset.paginasPares;
    const proximo = ativo ? 'sim' : 'nao';
    if ((anterior === 'sim' || anterior === 'nao') && anterior !== proximo) {
      // animarPares lê a posição antiga, aplica o novo layout e faz o FLIP.
      animarPares(anterior, proximo);
    } else {
      raiz.dataset.paginasPares = proximo;
    }
    const botao = document.getElementById('revista');
    botao?.setAttribute('aria-checked', String(ativo));
    botao?.setAttribute('aria-pressed', String(ativo));
    if (botao) botao.title = 'Mostra duas páginas lado a lado quando houver espaço, sem alterar o documento.';
    const valor = document.getElementById('valor-revista');
    if (valor) valor.textContent = ativo ? 'Ligado' : 'Desligado';
    window.dispatchEvent(new CustomEvent('artbook:paginas-pares'));
  };
  const alternarPares = (): void => {
    preferirPares = !preferirPares;
    try { localStorage.setItem(chavePares, preferirPares ? 'sim' : 'nao'); } catch { /* A opção continua funcionando. */ }
    atualizarPares();
  };
  window.addEventListener('artbook:alternar-pares', alternarPares);
  larga.addEventListener('change', atualizarPares);
  atualizarPares();
  return () => {
    larga.removeEventListener('change', atualizarPares);
    window.removeEventListener('artbook:alternar-pares', alternarPares);
    fechar.remove();
    delete raiz.dataset.paginasPares;
  };
}
