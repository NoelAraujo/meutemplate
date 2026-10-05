import { chavesCitadas } from '../bibliografia.ts';

/** Parte do bloco que a checagem de referências precisa ler. */
export interface BlocoParaCitacoes {
  tipo?: string;
  dados?: Record<string, unknown>;
}

/** Chaves de referência que já existem antes de aplicar a resposta da IA. */
export interface ContextoCitacoes {
  chavesDeReferencia: Iterable<string>;
}

export interface AvisoCitacao {
  codigo: 'C1' | 'C2';
  posicao: number;
  chave: string;
  mensagem: string;
  paraIA: string;
}

const texto = (valor: unknown): string => String(valor ?? '').trim();

/**
 * Procura citações sem referência e referências novas na resposta da IA.
 * A leitura das citações usa `chavesCitadas`, a mesma regra compartilhada
 * pela bibliografia e pela exportação do documento.
 */
export function citacoes(
  blocos: readonly BlocoParaCitacoes[],
  contexto: ContextoCitacoes,
): AvisoCitacao[] {
  const chavesExistentes = new Set(
    [...contexto.chavesDeReferencia].map(texto).filter(Boolean),
  );
  const referenciasDaResposta = new Set<string>();
  const avisos: AvisoCitacao[] = [];

  for (const [indice, bloco] of blocos.entries()) {
    if (bloco.tipo !== 'referencia') continue;
    const dados = bloco.dados ?? {};
    const chave = texto(dados.chave);
    if (!chave) continue;
    referenciasDaResposta.add(chave);
    if (chavesExistentes.has(chave)) continue;

    const autor = texto(dados.autor) || 'autor desconhecido';
    const ano = texto(dados.ano) || 's.d.';
    const titulo = texto(dados.titulo) || 'título ausente';
    avisos.push({
      codigo: 'C2',
      posicao: indice + 1,
      chave,
      mensagem: `Confira se esta obra existe: ${autor}, ${ano}, ${titulo}.`,
      paraIA: `A referência nova "${chave}" precisa de conferência humana; não invente dados bibliográficos.`,
    });
  }

  const chavesAvisadas = new Set<string>();
  for (const [indice, bloco] of blocos.entries()) {
    if (bloco.tipo === 'referencia') continue;
    const valoresDeTexto = Object.values(bloco.dados ?? {}).filter(
      (valor): valor is string => typeof valor === 'string',
    );
    for (const chave of chavesCitadas(valoresDeTexto)) {
      if (chavesExistentes.has(chave) || referenciasDaResposta.has(chave) || chavesAvisadas.has(chave)) continue;
      chavesAvisadas.add(chave);
      avisos.push({
        codigo: 'C1',
        posicao: indice + 1,
        chave,
        mensagem: `A citação "${chave}" não tem uma obra correspondente nas referências.`,
        paraIA: `A chave de citação "${chave}" não existe nas referências do documento nem na resposta. Remova a citação ou inclua a referência correta.`,
      });
    }
  }

  return avisos;
}
