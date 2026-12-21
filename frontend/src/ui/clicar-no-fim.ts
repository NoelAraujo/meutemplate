/**
 * Clicar no vazio depois do texto de um campo em linha (legenda, crédito, nota)
 * leva o cursor ao fim dele. Num parágrafo isso já acontece sozinho, porque o
 * bloco ocupa a linha; num campo em linha, o espaço depois do último caractere
 * pertence à moldura da figura, que não é editável, e o clique não ia a lugar nenhum.
 */
const CAMPO = '[data-campo][contenteditable="true"]';
const FOLGA = 3; // px de tolerância vertical: o clique precisa cair na linha do texto

export function clicarNoFim(paginas: HTMLElement, permitido: () => boolean) {
  paginas.addEventListener('click', (e) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo || e.button !== 0 || e.detail > 1 || !permitido()) return;
    const selAtual = getSelection();
    if (selAtual && !selAtual.isCollapsed) return;
    if (alvo.closest(`${CAMPO}, button, input, textarea, select, a, [data-tex], .figura-imagem-wrap`)) return;
    const bloco = alvo.closest<HTMLElement>('[data-id][data-nome]');
    if (!bloco) return;
    const { clientX: x, clientY: y } = e;
    let melhor: { campo: HTMLElement; fim: boolean; distancia: number } | null = null;
    for (const campo of bloco.querySelectorAll<HTMLElement>(CAMPO)) {
      const faixa = document.createRange();
      faixa.selectNodeContents(campo);
      for (const r of faixa.getClientRects()) {
        if (r.width <= 0 || y < r.top - FOLGA || y > r.bottom + FOLGA) continue;
        if (x >= r.left && x <= r.right) return; // caiu em cima do texto: o navegador já posiciona
        const distancia = x > r.right ? x - r.right : r.left - x;
        if (!melhor || distancia < melhor.distancia) melhor = { campo, fim: x > r.right, distancia };
      }
    }
    if (!melhor) return;
    const { campo, fim } = melhor;
    const id = campo.dataset.id, nome = campo.dataset.campo;
    // Depois do clique o app seleciona o bloco e, em figura, tira o foco do texto: o cursor entra por último.
    setTimeout(() => {
      const el = campo.isConnected ? campo
        : paginas.querySelector<HTMLElement>(`[data-id="${CSS.escape(id ?? '')}"][data-campo="${CSS.escape(nome ?? '')}"]`);
      if (!el) return;
      el.focus({ preventScroll: true });
      const faixa = document.createRange();
      faixa.selectNodeContents(el);
      faixa.collapse(!fim);
      const sel = getSelection();
      sel?.removeAllRanges();
      sel?.addRange(faixa);
    }, 0);
  });
}
