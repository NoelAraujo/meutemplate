import { linhasComFigura, novaLinhaPrancha } from './prancha.mts';
import { defaultsDoTipo } from './catalogo.mts';

/** Uma composição nova começa com duas partes, sem texto ou código de exemplo. */
export function novaFiguraComposta(): Record<string, unknown> {
  return {
    ...structuredClone(defaultsDoTipo('prancha')),
    tema: 'claro',
    linhas: [novaLinhaPrancha('figura'), novaLinhaPrancha('figura')],
  };
}

interface DadosFigura {
  legendaFigura?: string | null;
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

/** Título geral explícito ou, na ausência dele, as descrições das partes. */
export function tituloDaFiguraComposta(dados: DadosFiguraComposta | null | undefined): string {
  const titulo = String(dados?.titulo || '').trim();
  if (titulo) return titulo;
  const figuras = linhasComFigura(dados);
  return figuras.map((linha, i) => `${figuras.length > 1 ? `(${letraDaSubfigura(i)}) ` : ''}${String(linha.figura?.legendaFigura || '').trim()}`).join('; ');
}
