// Contagem de palavras do Resumo/Abstract (ABNT NBR 6028: 150 a 500 palavras).
import { contarPalavras, type BlocoAnalise } from './comum.mts';

export const FAIXA_RESUMO = Object.freeze({ min: 150, max: 500 });
export type StatusResumo = 'vazio' | 'abaixo' | 'dentro' | 'acima';

export interface ResultadoResumo {
  blocoId?: string; tipo: string; idioma: 'resumo' | 'abstract';
  palavras: number; status: StatusResumo; min: number; max: number; mensagem: string;
}

export function statusResumo(palavras: number, faixa = FAIXA_RESUMO): StatusResumo {
  return palavras === 0 ? 'vazio' : palavras < faixa.min ? 'abaixo' : palavras > faixa.max ? 'acima' : 'dentro';
}

/** Conta um texto de resumo e classifica contra a faixa. */
export function contarPalavrasResumo(texto: unknown, faixa = FAIXA_RESUMO) {
  const palavras = contarPalavras(texto);
  return { palavras, status: statusResumo(palavras, faixa), min: faixa.min, max: faixa.max };
}

const CAMPOS: Record<'resumo' | 'abstract', string[][]> = {
  resumo: [['resumo'], ['resumoObjetivo', 'resumoMetodos', 'resumoResultados', 'resumoConclusao']],
  abstract: [['abstract'], ['abstractObjective', 'abstractMethods', 'abstractResults', 'abstractConclusion']],
};

/** Varre os blocos (pré-textuais) e devolve uma entrada por Resumo/Abstract encontrado e preenchido ou não. */
export function analisarResumos(blocos: readonly BlocoAnalise[], faixa = FAIXA_RESUMO): ResultadoResumo[] {
  const saida: ResultadoResumo[] = [];
  for (const bloco of blocos) {
    const dados = bloco.dados ?? {};
    for (const idioma of ['resumo', 'abstract'] as const) {
      const grupos = CAMPOS[idioma].filter((campos) => campos.some((c) => c in dados));
      if (!grupos.length) continue;
      const texto = grupos.flat().map((c) => String(dados[c] ?? '')).join(' ');
      const r = contarPalavrasResumo(texto, faixa);
      const nome = idioma === 'resumo' ? 'Resumo' : 'Abstract';
      const mensagem = r.status === 'dentro' ? `${nome}: ${r.palavras} palavras (dentro de ${faixa.min}–${faixa.max}).`
        : r.status === 'vazio' ? `${nome} vazio.`
          : r.status === 'abaixo' ? `${nome}: ${r.palavras} palavras; faltam ${faixa.min - r.palavras} para o mínimo de ${faixa.min} (NBR 6028).`
            : `${nome}: ${r.palavras} palavras; ${r.palavras - faixa.max} acima do máximo de ${faixa.max} (NBR 6028).`;
      saida.push({ blocoId: bloco.id, tipo: bloco.tipo, idioma, ...r, mensagem });
    }
  }
  return saida;
}
