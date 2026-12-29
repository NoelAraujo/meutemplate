import { definirFolhaUnica, folhaUnicaLigada } from './folha-unica.mts';

/** Acabamento da bancada. Os comandos continuam nos módulos originais. */
export function iniciarBancadaLayout(): () => void {
  const raiz = document.documentElement;
  // O modo revista antigo também espelha colunas. Aqui o controle é só de tela.
  if (raiz.dataset.revista === 'sim') {
    delete raiz.dataset.bancada;
    document.getElementById('revista')?.click();
  }
  raiz.dataset.bancada = 'sim';
  const larga = matchMedia('(min-width: 851px)');
  const chavePares = 'meutemplate-paginas-pares-v1';
  const animacoesFolha = new WeakMap<HTMLElement, Animation>();
  const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)');
  const folhasNaTela = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('#paginas > .papel')];
  // Há template cuja margem depende do modo (Página limpa): o app repagina aqui,
  // antes de a animação medir o destino, porque as folhas podem ser recriadas.
  const aplicarPares = (valor: string): void => {
    raiz.dataset.paginasPares = valor;
    window.dispatchEvent(new CustomEvent('artbook:geometria-da-folha'));
  };
  const animarPares = (anterior: string | undefined, proximo: string): void => {
    // A preferência inicial não deve animar o primeiro desenho do documento.
    if ((anterior !== 'sim' && anterior !== 'nao') || anterior === proximo) return;
    const folhas = folhasNaTela();
    if (folhas.length === 0) { aplicarPares(proximo); return; }
    for (const folha of folhas) animacoesFolha.get(folha)?.cancel();
    const antes = folhas.map(folha => folha.getBoundingClientRect());
    aplicarPares(proximo);
    // Ler as novas caixas força o layout depois da troca de fluxo.
    const depois = folhasNaTela().map(folha => [folha, folha.getBoundingClientRect()] as const);
    const reduzido = movimentoReduzido.matches;
    for (const [indice, [folha, destino]] of depois.entries()) {
      const origem = antes[indice];
      if (!origem) continue; // folha que só existe na nova paginação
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
  const atualizarPares = (animar = true): void => {
    const ativo = preferirPares && larga.matches && !folhaUnicaLigada();
    const anterior = raiz.dataset.paginasPares;
    const proximo = ativo ? 'sim' : 'nao';
    if (animar && (anterior === 'sim' || anterior === 'nao') && anterior !== proximo) {
      // animarPares lê a posição antiga, aplica o novo layout e faz o FLIP.
      animarPares(anterior, proximo);
    } else {
      aplicarPares(proximo);
    }
    const botao = document.getElementById('revista');
    botao?.setAttribute('aria-checked', String(ativo));
    botao?.setAttribute('aria-pressed', String(ativo));
    if (botao) botao.title = 'Mostra duas páginas lado a lado quando houver espaço, sem alterar o documento.';
    const valor = document.getElementById('valor-revista');
    if (valor) valor.textContent = ativo ? 'Ligado' : 'Desligado';
    window.dispatchEvent(new CustomEvent('artbook:paginas-pares'));
  };
  // Uma folha por vez suspende o lado a lado sem apagar a preferência. Sem
  // animação: quase todas as folhas entram ou saem da tela de uma vez.
  const aoTrocarFolhaUnica = (): void => atualizarPares(false);
  const aoTrocarLargura = (): void => atualizarPares();
  const alternarPares = (): void => {
    const saindo = folhaUnicaLigada();
    preferirPares = saindo || !preferirPares;
    try { localStorage.setItem(chavePares, preferirPares ? 'sim' : 'nao'); } catch { /* A opção continua funcionando. */ }
    if (saindo) definirFolhaUnica(false);
    else atualizarPares();
  };
  window.addEventListener('artbook:alternar-pares', alternarPares);
  window.addEventListener('artbook:folha-unica-modo', aoTrocarFolhaUnica);
  larga.addEventListener('change', aoTrocarLargura);
  atualizarPares();
  return () => {
    larga.removeEventListener('change', aoTrocarLargura);
    window.removeEventListener('artbook:folha-unica-modo', aoTrocarFolhaUnica);
    window.removeEventListener('artbook:alternar-pares', alternarPares);
    delete raiz.dataset.paginasPares;
  };
}
