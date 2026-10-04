// Estatísticas e atalhos do inspetor. As funções de texto não dependem do DOM.

export interface EstatisticasTexto {
  palavras: number;
  caracteres: number;
  tempoFormatado: string;
}

/** Remove os delimitadores da marcação inline para contar o texto de leitura. */
export function textoParaLeitura(valor: unknown): string {
  return String(valor ?? '')
    .replace(/\\(?:citeonline|cite|eqref|ref)\{([^}]*)\}/g, '$1')
    .replace(/\$\$([^$]*?)\$\$/g, '$1')
    .replace(/\$([^$\n]*?)\$/g, '$1')
    .replace(/\*\*(.*?)\*\*/gs, '$1')
    .replace(/==(.+?)==/gs, '$1')
    .replace(/__(.*?)__/gs, '$1')
    .replace(/~~(.*?)~~/gs, '$1')
    .replace(/`(.*?)`/gs, '$1')
    .replace(/\*(.*?)\*/gs, '$1')
    .replace(/~(.*?)~/gs, '$1')
    .trim();
}

export function calcularEstatisticasTexto(valor: unknown): EstatisticasTexto {
  const texto = textoParaLeitura(valor);
  const palavras = [...texto.matchAll(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)].length;
  const caracteres = [...texto].length;
  const segundos = Math.ceil(palavras * 60 / 200);
  const tempoFormatado = palavras === 0 ? '0 s'
    : segundos < 60 ? `~${segundos} s` : `~${Math.ceil(segundos / 60)} min`;
  return { palavras, caracteres, tempoFormatado };
}

export function htmlEstatisticas(stats: EstatisticasTexto): string {
  return `<div class="inspetor-stats" role="region" aria-label="Estatísticas de leitura">`
    + `<div><strong>${stats.palavras}</strong><span>palavras</span></div>`
    + `<div><strong>${stats.caracteres}</strong><span>caracteres</span></div>`
    + `<div><strong>${stats.tempoFormatado}</strong><span>leitura</span></div>`
    + '</div>';
}

export interface AcaoInline {
  readonly id: string;
  readonly rotulo: string;
  readonly nome: string;
  readonly prefixo: string;
  readonly sufixo: string;
  readonly exemplo: string;
}

// As marcas seguem o parser de src/inline.js. Nota de rodapé usa ~nota~.
export const ACOES_INLINE: readonly AcaoInline[] = Object.freeze([
  { id: 'negrito', rotulo: 'N', nome: 'Negrito', prefixo: '**', sufixo: '**', exemplo: 'texto' },
  { id: 'italico', rotulo: 'I', nome: 'Itálico', prefixo: '*', sufixo: '*', exemplo: 'texto' },
  { id: 'termo', rotulo: '==', nome: 'Termo-chave', prefixo: '==', sufixo: '==', exemplo: 'termo' },
  { id: 'nota', rotulo: 'Nota', nome: 'Nota de rodapé', prefixo: '~', sufixo: '~', exemplo: 'nota' },
  { id: 'equacao', rotulo: '$x$', nome: 'Equação inline', prefixo: '$', sufixo: '$', exemplo: 'x=1' },
  { id: 'cite', rotulo: 'Citar', nome: 'Citação', prefixo: '\\cite{', sufixo: '}', exemplo: 'chave' },
]);

export function htmlBarraSintaxe(): string {
  return '<div class="campo"><span class="inspetor-rotulo">Inserir no texto</span>'
    + '<div class="barra-sintaxe-inline" role="group" aria-label="Inserir marcação inline">'
    + ACOES_INLINE.map(({ id, rotulo, nome, prefixo, exemplo, sufixo }) =>
      `<button type="button" data-ins-acao="${id}" title="${nome}: ${prefixo}${exemplo}${sufixo}" aria-label="Inserir ${nome}">${rotulo}</button>`
    ).join('')
    + '</div><p class="ajuda">Posicione o cursor no texto da folha ou selecione um trecho.</p></div>';
}
