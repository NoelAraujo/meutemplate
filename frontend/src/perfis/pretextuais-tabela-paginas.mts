// Divide as linhas de uma tabela pré-textual (siglas, símbolos…) em folhas, pela
// altura real das linhas: o que não cabe na folha segue para a próxima, sem título.
// Fora do navegador (testes) usa o limite conservador de LINHAS_SEM_MEDIDA por folha.

export const LINHAS_SEM_MEDIDA = 24;

export interface OpcoesDividirTabela {
  /** Linhas `<tr>…</tr>` já prontas. */
  linhas: string[];
  /** Classes da `<article class="pagina-pretextual …">` (as mesmas da folha real). */
  classesArtigo: string;
  /** Classes e estilo da `<table>` (as larguras de coluna dependem delas). */
  classeTabela: string;
  estiloTabela?: string;
  /** HTML do título da 1ª folha (ocupa altura; as seguintes não o repetem). */
  htmlTitulo: string;
  /** Classe do `<section class="papel …">` que empresta as margens do perfil. */
  classesPapel?: string;
  /** Margem inferior da mancha, em mm. */
  margemInferiorMm?: number;
}

export function dividirLinhasTabela(op: OpcoesDividirTabela): string[][] {
  const { linhas } = op;
  if (!linhas.length) return [[]];
  const fallback = (): string[][] => Array.from(
    { length: Math.ceil(linhas.length / LINHAS_SEM_MEDIDA) },
    (_, i) => linhas.slice(i * LINHAS_SEM_MEDIDA, (i + 1) * LINHAS_SEM_MEDIDA),
  );
  if (typeof globalThis.document?.body?.append !== 'function') return fallback();
  const papel = document.createElement('section');
  papel.className = `papel ${op.classesPapel ?? 'papel-pretextual'}`;
  papel.style.cssText = 'position:fixed;left:-10000px;top:0;';
  const artigo = document.createElement('article');
  artigo.className = `pagina-pretextual ${op.classesArtigo}`;
  artigo.insertAdjacentHTML('beforeend', op.htmlTitulo);
  const tabela = document.createElement('table');
  tabela.className = op.classeTabela;
  if (op.estiloTabela) tabela.setAttribute('style', op.estiloTabela);
  const corpo = document.createElement('tbody');
  tabela.append(corpo);
  artigo.append(tabela);
  papel.append(artigo);
  document.body.append(papel);
  try {
    const caixa = papel.getBoundingClientRect();
    if (caixa.height < 100) return fallback();
    // 10 mm de folga no fim: o botão "+ Adicionar" e o respiro da última linha.
    const fim = caixa.bottom - ((op.margemInferiorMm ?? 20) + 10) * 96 / 25.4;
    const grupos: string[][] = [[]];
    for (const linha of linhas) {
      corpo.insertAdjacentHTML('beforeend', linha);
      if (tabela.getBoundingClientRect().bottom > fim + .5 && grupos.at(-1)!.length) {
        corpo.replaceChildren();
        if (artigo.firstElementChild?.matches('h1')) artigo.firstElementChild.remove();
        grupos.push([]);
        corpo.insertAdjacentHTML('beforeend', linha);
      }
      grupos.at(-1)!.push(linha);
    }
    return grupos;
  } finally {
    papel.remove();
  }
}
