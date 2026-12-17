/** Pinta um trecho LaTeX. O resultado é HTML escapado, pronto para o painel. */

const SUBSTITUIR: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };

function escapar(texto: string): string {
  return texto.replace(/[&<>]/g, (caractere) => SUBSTITUIR[caractere]);
}

function comandoEm(texto: string, indice: number): string {
  return /^\\(?:[a-zA-Z@]+|.)/u.exec(texto.slice(indice))?.[0] ?? '\\';
}

/** Devolve o código com spans `lt-com`, `lt-cmd`, `lt-amb`, `lt-mat`, `lt-chv` e `lt-col`. */
export function htmlDoLatex(texto: string): string {
  let indice = 0;
  let saida = '';
  while (indice < texto.length) {
    const caractere = texto[indice];
    if (caractere === '%') {
      const fim = texto.indexOf('\n', indice);
      const corte = fim < 0 ? texto.length : fim;
      saida += `<span class="lt-com">${escapar(texto.slice(indice, corte))}</span>`;
      indice = corte;
      continue;
    }
    if (caractere === '\\') {
      if (texto.startsWith('\\[', indice) || texto.startsWith('\\]', indice) || texto.startsWith('\\(', indice) || texto.startsWith('\\)', indice)) {
        saida += `<span class="lt-mat">${escapar(texto.slice(indice, indice + 2))}</span>`;
        indice += 2;
        continue;
      }
      const comando = comandoEm(texto, indice);
      const classe = comando === '\\begin' || comando === '\\end' ? 'lt-amb' : 'lt-cmd';
      saida += `<span class="${classe}">${escapar(comando)}</span>`;
      indice += comando.length;
      continue;
    }
    if (caractere === '$') {
      let fim = indice + 1;
      while (fim < texto.length && texto[fim] !== '$' && texto[fim] !== '\n') fim += 1;
      if (texto[fim] === '$') {
        saida += `<span class="lt-mat">${escapar(texto.slice(indice, fim + 1))}</span>`;
        indice = fim + 1;
        continue;
      }
    }
    if (caractere === '{' || caractere === '}') {
      saida += `<span class="lt-chv">${caractere}</span>`;
      indice += 1;
      continue;
    }
    if (caractere === '[' || caractere === ']') {
      saida += `<span class="lt-col">${caractere}</span>`;
      indice += 1;
      continue;
    }
    let fim = indice + 1;
    while (fim < texto.length && !'%\\${}[]'.includes(texto[fim])) fim += 1;
    saida += escapar(texto.slice(indice, fim));
    indice = fim;
  }
  return saida;
}
