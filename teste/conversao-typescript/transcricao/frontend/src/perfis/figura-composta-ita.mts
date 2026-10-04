import { linhasComFigura } from '../blocks/prancha.mts';

/** Letras estáveis na ordem das imagens, inclusive acima de 26 partes. */
export function letraDaSubfigura(indice: number) {
  let letra = '';
  for (let n = indice + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letra = String.fromCharCode(97 + (n - 1) % 26) + letra;
  }
  return letra;
}

export function tituloDaFiguraComposta(dados?: { titulo?: unknown; linhas?: { figura?: unknown }[]; modelo?: unknown }) {
  const titulo = String(dados?.titulo || '').trim();
  if (titulo) return titulo;
  const figuras = linhasComFigura(dados || {});
  return figuras.map((linha, i) => `${figuras.length > 1 ? `(${letraDaSubfigura(i)}) ` : ''}${String(linha.figura?.legendaFigura || '').trim()}`).join('; ');
}
