// Divide listas pela altura real das entradas, incluindo títulos que quebram
// em mais de uma linha. Fora do navegador usa o limite conservador de 26 itens.
interface OpcoesDividirListaIta {
  /** Entradas HTML da lista. */
  entradas: string[];
  titulo: string;
  classes: string;
}

/** Retorna grupos de entradas, um por página pretextual. */
export function dividirListaIta({
  entradas,
  titulo,
  classes,
}: OpcoesDividirListaIta): string[][] {
  const fallback = (): string[][] => Array.from(
    { length: Math.ceil(entradas.length / 26) },
    (_, i) => entradas.slice(i * 26, (i + 1) * 26),
  );
  if (typeof globalThis.document?.body?.append !== 'function') return fallback();
  const papel = document.createElement('section');
  papel.className = 'papel papel-medicao-pretextual';
  const article = document.createElement('article');
  article.className = `pagina-pretextual ${classes}`;
  const heading = document.createElement('h1');
  heading.textContent = titulo;
  const lista = document.createElement('ul');
  article.append(heading, lista);
  papel.append(article);
  document.body.append(papel);
  try {
    const caixaPapel = papel.getBoundingClientRect();
    if (caixaPapel.height < 100) return fallback();
    const fim = caixaPapel.bottom - 20 * 96 / 25.4;
    const grupos: string[][] = [[]];
    for (const entrada of entradas) {
      lista.insertAdjacentHTML('beforeend', entrada);
      if (lista.getBoundingClientRect().bottom > fim + .5 && grupos.at(-1)!.length) {
        lista.replaceChildren();
        article.classList.add(classes === 'sumario' ? 'sumario-continuacao' : 'lista-continuacao');
        grupos.push([]);
        lista.insertAdjacentHTML('beforeend', entrada);
      }
      grupos.at(-1)!.push(entrada);
    }
    return grupos;
  } finally {
    papel.remove();
  }
}
