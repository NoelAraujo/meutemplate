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

/** Só o Nuwell-Report põe o rótulo da subfigura ACIMA da imagem. */
export function rotuloAcimaDaSubfigura(perfil: unknown): boolean {
  return perfil === 'nuwell-report';
}

/**
 * TG e Tese do ITA: a descrição fica sob cada parte, "(a) Descrição", e a legenda ocupa a mancha
 * (centrada quando cabe numa linha), como a `ita.cls` compõe.
 */
export function perfilDoIta(perfil: unknown): boolean {
  return perfil === 'tg-ita' || perfil === 'tese-ita';
}

const FAIXAS: Record<string, string> = { simples: 'simples', ok: 'ok', 'atenção': 'atencao', vermelho: 'vermelho' };

export interface RotuloDaSubfigura {
  /** O rótulo já traz a letra dele ("A. Antes"): a automática seria repetição. */
  temLetra: boolean;
  /** `**rótulo** **37 · atenção**`: a pontuação vai à direita, na cor da faixa. */
  pontuacao: { rotulo: string; nota: string; faixa: string } | null;
}

/** Lê o rótulo no formato do `\tela` do white paper do Nuwell. */
export function lerRotuloDaSubfigura(legenda: unknown): RotuloDaSubfigura {
  const texto = String(legenda ?? '').trim();
  // Editado na folha, o negrito volta palavra a palavra: `**37** **·** **atenção**`.
  const partes = /^(.*\S)\s+(\*\*\d[\d.,]*[\s*]*·[\s*]*(simples|ok|atenção|vermelho)\*\*)$/isu.exec(texto);
  return {
    temLetra: /^(?:\*\*)?[A-Z]\.(?:\*\*)?\s/u.test(texto),
    pontuacao: partes ? { rotulo: partes[1], nota: partes[2], faixa: FAIXAS[partes[3].toLocaleLowerCase('pt-BR')] } : null,
  };
}

/** Título geral explícito ou, na ausência dele, as descrições das partes. */
export function tituloDaFiguraComposta(dados: DadosFiguraComposta | null | undefined): string {
  const titulo = String(dados?.titulo || '').trim();
  if (titulo) return titulo;
  const figuras = linhasComFigura(dados);
  return figuras.map((linha, i) => `${figuras.length > 1 ? `(${letraDaSubfigura(i)}) ` : ''}${String(linha.figura?.legendaFigura || '').trim()}`).join('; ');
}
