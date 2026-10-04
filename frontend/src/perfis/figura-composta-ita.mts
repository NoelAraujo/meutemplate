import { linhasComFigura } from '../blocks/prancha.mjs';

interface DadosFigura {
  legendaFigura?: string | null;
}

interface LinhaFigura {
  figura: DadosFigura;
}

interface DadosFiguraComposta {
  titulo?: string | null;
  linhas?: Array<{ figura?: DadosFigura | null }> | null;
}

/** Letras estáveis na ordem das imagens, inclusive acima de 26 partes. */
export function letraDaSubfigura(indice: number): string {
  let letra = '';
  for (let n = indice + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letra = String.fromCharCode(97 + (n - 1) % 26) + letra;
  }
  return letra;
}

export function tituloDaFiguraComposta(dados: DadosFiguraComposta | null | undefined): string {
  const titulo = String(dados?.titulo || '').trim();
  if (titulo) return titulo;
  const figuras = linhasComFigura(dados) as LinhaFigura[];
  return figuras.map((linha, i) => `${figuras.length > 1 ? `(${letraDaSubfigura(i)}) ` : ''}${String(linha.figura.legendaFigura || '').trim()}`).join('; ');
}
