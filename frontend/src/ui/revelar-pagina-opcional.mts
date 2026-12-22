// Ao marcar uma página opcional (dedicatória, epígrafe…) no inspetor, a folha nasce
// dentro da pilha de pré-textuais, que costuma estar recolhida: o autor marcava e
// "nada acontecia". Aqui a folha nova é revelada (abre a pilha) e posta à vista.

/** Chave do inspetor → sufixo da classe `papel-pretextual-*` da folha. */
export const FOLHAS_OPCIONAIS: Readonly<Record<string, string>> = {
  temDedicatoria: 'dedicatoria',
  temAgradecimentos: 'agradecimentos',
  temEpigrafe: 'epigrafe',
  temErrata: 'errata',
  temListaFiguras: 'lista-figuras',
  temListaTabelas: 'lista-tabelas',
  temListaSiglas: 'lista-siglas',
  temSiglas: 'lista-siglas',
  temListaSimbolos: 'lista-simbolos',
  temSimbolos: 'lista-simbolos',
  temAbreviaturas: 'lista-abreviaturas',
};

export function folhaOpcionalDaChave(chave: string | undefined): string | null {
  return (chave && FOLHAS_OPCIONAIS[chave]) || null;
}

export function instalarRevelarPaginaOpcional(paginas: HTMLElement): void {
  document.addEventListener('input', (e) => {
    const alvo = e.target;
    if (!(alvo instanceof HTMLInputElement) || alvo.type !== 'checkbox' || !alvo.checked) return;
    if (alvo.closest('#paginas')) return;
    const sufixo = folhaOpcionalDaChave(alvo.dataset.key);
    if (!sufixo) return;
    // O inspetor redesenha a folha de forma assíncrona: tenta por ~1 s.
    let tentativas = 0;
    const procurar = (): void => {
      const folha = paginas.querySelector<HTMLElement>(`.papel-pretextual-${sufixo}`);
      if (!folha) { if (++tentativas < 20) setTimeout(procurar, 60); return; }
      document.dispatchEvent(new CustomEvent('artbook:revelar-folha', { detail: folha }));
      requestAnimationFrame(() => {
        folha.scrollIntoView({ block: 'center', behavior: 'smooth' });
        folha.querySelector<HTMLElement>('[contenteditable="true"], [data-campo]')?.focus({ preventScroll: true });
      });
    };
    setTimeout(procurar, 60);
  });
}
