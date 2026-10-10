import { blocks } from '../blocks/registry.ts';
import type { BlocoEstado } from '../state.ts';
import type { DefinicaoBloco } from '../blocks/registry/comum.ts';

/** A nota guarda o id do bloco, para acompanhar sua repaginação. */
export function dadosDaNotaLateral(tipo: string, dados: Record<string, unknown>, ancora: string | undefined, blocos: BlocoEstado[]): Record<string, unknown> {
  if (tipo !== 'nota-lateral') return dados;
  const alvo = blocos.find(b => b.id === ancora);
  if (!alvo) return dados;
  const coluna = alvo.coluna || (blocks as Record<string, DefinicaoBloco>)[alvo.tipo]?.colunaPadrao;
  const id = coluna === 'texto' ? alvo.id : alvo.dados.blocoLateral;
  return typeof id === 'string' ? { ...dados, blocoLateral: id } : dados;
}
