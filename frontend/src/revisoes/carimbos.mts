import { criarRevisao, criarRevisaoBloco, type AutorRevisao, type PrioridadeRevisao, type Revisao } from './modelo.mts';
export interface Carimbo { id: string; rotulo: string; mensagem: string; prioridade: PrioridadeRevisao }
export const CARIMBOS_PADRAO: readonly Carimbo[] = [
  { id: 'falta-citacao', rotulo: 'Falta citação', mensagem: 'Falta citação para esta afirmação.', prioridade: 'obrigatorio' },
  { id: 'fonte', rotulo: 'Fonte?', mensagem: 'Qual é a fonte?', prioridade: 'obrigatorio' },
  { id: 'reescrever', rotulo: 'Reescrever', mensagem: 'Reescrever este trecho com mais clareza.', prioridade: 'sugestao' },
  { id: 'sem-unidade', rotulo: 'Sem unidade', mensagem: 'Faltou informar a unidade de medida.', prioridade: 'obrigatorio' },
  { id: 'ilegivel', rotulo: 'Ilegível', mensagem: 'Está ilegível (resolução, fonte ou contraste).', prioridade: 'obrigatorio' },
  { id: 'detalhar', rotulo: 'Detalhar', mensagem: 'Detalhar melhor este ponto.', prioridade: 'sugestao' },
  { id: 'definir-sigla', rotulo: 'Definir sigla', mensagem: 'Definir a sigla na primeira ocorrência.', prioridade: 'obrigatorio' },
  { id: 'nao-citado', rotulo: 'Não citado no texto', mensagem: 'Este elemento não é citado/referenciado no texto.', prioridade: 'obrigatorio' },
];
export function buscarCarimbo(id: string, lista: readonly Carimbo[] = CARIMBOS_PADRAO): Carimbo | undefined { return lista.find(c => c.id === id); }
const ou = (id: string, lista: readonly Carimbo[]) => { const c = buscarCarimbo(id, lista); if (!c) throw new RangeError(`Carimbo desconhecido: ${id}`); return c; };
/** Carimbo em trecho selecionado de um campo de texto. */
export function aplicarCarimboTrecho(id: string, e: { blocoId: string; campo: string; texto: string; inicio: number; fim: number; autor: AutorRevisao }, lista: readonly Carimbo[] = CARIMBOS_PADRAO): Revisao {
  const c = ou(id, lista);
  return { ...criarRevisao({ ...e, tipo: 'comentario', mensagem: c.mensagem }), prioridade: c.prioridade, carimbo: c.id };
}
/** Carimbo no bloco inteiro (figura, tabela, equação, referência). */
export function aplicarCarimboBloco(id: string, e: { blocoId: string; autor: AutorRevisao }, lista: readonly Carimbo[] = CARIMBOS_PADRAO): Revisao {
  const c = ou(id, lista);
  return criarRevisaoBloco({ ...e, mensagem: c.mensagem, prioridade: c.prioridade, carimbo: c.id });
}
