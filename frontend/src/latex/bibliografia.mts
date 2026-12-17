/** Importação de bibliografia: arquivos `.bib` viram blocos de referência editáveis. */
import { TIPO_BLOCO } from '../constants.ts';
import { analisarBibTeX, dadosDaEntradaBibTeX } from '../bibtex.mts';
import { lerBancoBib } from './banco-bib.mts';
import type { AvisoImportacaoLatex } from './projeto.mts';

export interface ReferenciaImportada {
  id: string;
  tipo: string;
  dados: Record<string, unknown>;
}

export interface ResultadoBibliografia {
  referencias: ReferenciaImportada[];
  avisos: AvisoImportacaoLatex[];
  /** Linha da entrada dentro de cada arquivo `.bib`, por id de bloco. */
  origens: Record<string, { arquivo: string; linha: number }>;
}

/** Converte bancos `.bib` para blocos de referência, preservando a entrada original. */
export function referenciasDeBibTeX(
  arquivos: ReadonlyArray<{ arquivo: string; texto: string }>,
  gerarId: () => string,
): ResultadoBibliografia {
  const resultado: ResultadoBibliografia = { referencias: [], avisos: [], origens: {} };
  const chaves = new Set<string>();
  for (const { arquivo, texto } of arquivos) {
    const banco = lerBancoBib(texto);
    for (const { bibtex, linha } of banco.incompletas) {
      resultado.avisos.push({ codigo: 'bibtex_incompleto', mensagem: 'Entrada BibTeX sem fechamento; não foi importada.', trecho: bibtex, arquivo, linha });
    }
    for (const { bibtex, linha } of banco.entradas) {
      const entrada = analisarBibTeX(bibtex);
      if (!entrada) {
        resultado.avisos.push({ codigo: 'referencia_nao_convertida', mensagem: 'Entrada BibTeX inválida; não foi importada.', trecho: bibtex, arquivo, linha });
        continue;
      }
      if (chaves.has(entrada.chave)) {
        resultado.avisos.push({
          codigo: 'chave_bibtex_duplicada',
          mensagem: `A chave BibTeX “${entrada.chave}” aparece mais de uma vez; foi mantida a primeira entrada.`,
          trecho: bibtex, arquivo, linha,
        });
        continue;
      }
      chaves.add(entrada.chave);
      const id = gerarId();
      resultado.referencias.push({
        id, tipo: TIPO_BLOCO.REFERENCIA,
        dados: { bibtex, ...(dadosDaEntradaBibTeX(entrada) ?? {}), modoReferencia: 'bibtex' },
      });
      resultado.origens[id] = { arquivo, linha };
    }
  }
  return resultado;
}

/** Aponta citações sem entrada no `.bib` e entradas que o texto nunca cita. */
export function avisosDeCitacoes(
  citadas: readonly string[], referencias: readonly ReferenciaImportada[], nociteTodos: boolean,
): AvisoImportacaoLatex[] {
  const existentes = new Set(referencias.map((ref) => String(ref.dados.chave ?? '')));
  const usadas = new Set(citadas);
  const avisos: AvisoImportacaoLatex[] = [];
  for (const chave of usadas) {
    if (!existentes.has(chave)) {
      avisos.push({ codigo: 'citacao_sem_referencia', mensagem: `A citação “${chave}” não tem entrada correspondente nos arquivos .bib do ZIP.` });
    }
  }
  if (!nociteTodos) {
    for (const chave of existentes) {
      if (!usadas.has(chave)) avisos.push({ codigo: 'referencia_nao_citada', mensagem: `A referência “${chave}” não foi citada no documento.` });
    }
  }
  return avisos;
}
