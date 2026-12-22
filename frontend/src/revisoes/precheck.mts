// Pré-checagem do aluno antes de enviar para revisão: função pura (sem DOM) que agrega
// bibliografia, resumos, siglas, vícios de redação, citações longas, objetos não citados
// e comentários de revisão ainda abertos.
import { auditarBibliografia, type Achado } from '../citacoes/auditoria.mts';
import { analisarResumos } from '../analise/resumo.mts';
import { siglasSemDefinicao } from '../analise/siglas.mts';
import { analisarVicios, type OpcoesVicios } from '../redacao/vicios.mts';
import { detectarCitacoesLongas } from '../redacao/citacao-longa.mts';
import { listarRevisoes, prioridadeDe } from './modelo.mts';

export type Severidade = 'bloqueante' | 'aviso';
export type CategoriaPrecheck = 'bibliografia' | 'resumo' | 'siglas' | 'redacao' | 'citacao-longa' | 'objetos' | 'revisoes';

export const ROTULOS_CATEGORIA: Record<CategoriaPrecheck, string> = {
  bibliografia: 'Bibliografia e referências cruzadas', resumo: 'Resumo e abstract', siglas: 'Siglas',
  redacao: 'Redação', 'citacao-longa': 'Citações longas', objetos: 'Figuras, tabelas e equações', revisoes: 'Comentários da rodada anterior',
};

export interface ItemPrecheck {
  severidade: Severidade;
  categoria: CategoriaPrecheck;
  codigo: string;
  mensagem: string;
  blocoId?: string;
  /** Campo de `dados` e intervalo no texto, quando conhecidos (para saltar ao trecho). */
  campo?: string;
  inicio?: number;
  fim?: number;
}
export interface BlocoPrecheck { id: string; tipo: string; dados?: Record<string, unknown> }
export interface DocumentoPrecheck { blocks: BlocoPrecheck[]; nocite?: unknown }
export interface OpcoesPrecheck extends OpcoesVicios {
  /** Ignora categorias inteiras. */
  ignorar?: readonly CategoriaPrecheck[];
  siglasConhecidas?: Readonly<Record<string, string>>;
}
export interface ResultadoPrecheck {
  itens: ItemPrecheck[];
  grupos: { categoria: CategoriaPrecheck; rotulo: string; itens: ItemPrecheck[] }[];
  bloqueantes: number;
  avisos: number;
  prontoParaEnviar: boolean;
  resumo: string;
}

const TIPOS_OBJETO: Record<string, string> = { figura: 'Figura', tabela: 'Tabela', equacao: 'Equação' };
const RE_USO_REF = /\\(?:eqref|autoref|ref|pageref|cref)\s*\{([^}]*)\}/gu;
const ORDEM_CAT = Object.keys(ROTULOS_CATEGORIA) as CategoriaPrecheck[];

function objetosNaoCitados(blocos: readonly BlocoPrecheck[]): ItemPrecheck[] {
  const usos = new Map<string, number>(); // etiqueta -> índice do primeiro uso
  blocos.forEach((b, i) => {
    for (const [campo, v] of Object.entries(b.dados ?? {})) {
      if (campo.startsWith('_revisao')) continue;
      const s = typeof v === 'string' ? v : Array.isArray(v) || (v && typeof v === 'object') ? JSON.stringify(v) : '';
      for (const m of s.matchAll(RE_USO_REF)) for (const k of m[1].split(',')) if (!usos.has(k.trim())) usos.set(k.trim(), i);
    }
  });
  const out: ItemPrecheck[] = [];
  blocos.forEach((b, i) => {
    const nome = TIPOS_OBJETO[b.tipo];
    const et = String(b.dados?.etiqueta ?? '').trim();
    if (!nome || !et) return;
    const uso = usos.get(et);
    if (uso === undefined) out.push({ severidade: 'aviso', categoria: 'objetos', codigo: 'objeto-nao-citado', blocoId: b.id, mensagem: `${nome} "${et}" não é citada no texto.` });
    else if (uso > i) out.push({ severidade: 'aviso', categoria: 'objetos', codigo: 'objeto-citado-depois', blocoId: b.id, mensagem: `${nome} "${et}" aparece antes de ser citada no texto.` });
  });
  return out;
}

function deAchado(a: Achado): ItemPrecheck {
  return {
    severidade: a.tipo === 'citacao-quebrada' || a.tipo === 'referencia-cruzada-quebrada' ? 'bloqueante' : 'aviso',
    categoria: 'bibliografia', codigo: a.tipo, mensagem: a.mensagem, blocoId: a.blocoId, campo: a.campo || undefined,
    ...(a.inicio >= 0 ? { inicio: a.inicio, fim: a.fim } : {}),
  };
}

export function precheck(doc: DocumentoPrecheck, opcoes: OpcoesPrecheck = {}): ResultadoPrecheck {
  const blocos = doc.blocks ?? [];
  const itens: ItemPrecheck[] = [];

  itens.push(...auditarBibliografia({ blocks: blocos as never, nocite: doc.nocite }).map(deAchado));

  for (const r of analisarResumos(blocos)) {
    if (r.status === 'dentro') continue;
    itens.push({ severidade: r.status === 'vazio' ? 'bloqueante' : 'aviso', categoria: 'resumo', codigo: `resumo-${r.status}`, blocoId: r.blocoId, mensagem: r.mensagem });
  }

  for (const s of siglasSemDefinicao(blocos, { conhecidas: opcoes.siglasConhecidas })) {
    itens.push({ severidade: 'aviso', categoria: 'siglas', codigo: 'sigla-sem-definicao', blocoId: s.primeiraOcorrencia.blocoId, inicio: s.primeiraOcorrencia.posicao, mensagem: `A sigla ${s.sigla} é usada sem definição na primeira ocorrência.` });
  }

  for (const b of blocos) {
    if (typeof b.dados?.texto !== 'string') continue;
    {
      const campo = 'texto', texto = String(b.dados?.texto ?? ''); // texto cru: offsets válidos no campo
      if (!texto) continue;
      for (const v of analisarVicios(texto, opcoes)) itens.push({ severidade: 'aviso', categoria: 'redacao', codigo: v.tipo, blocoId: b.id, campo, inicio: v.inicio, fim: v.fim, mensagem: v.mensagem });
      for (const c of detectarCitacoesLongas(texto)) itens.push({ severidade: 'aviso', categoria: 'citacao-longa', codigo: 'citacao-longa', blocoId: b.id, campo, inicio: c.inicio, fim: c.fim, mensagem: `Citação direta com ${c.palavras} palavras: use bloco de citação recuado (mais de 3 linhas).` });
    }
  }

  itens.push(...objetosNaoCitados(blocos));

  const abertas = listarRevisoes(blocos.map((b) => ({ id: b.id, dados: b.dados ?? {} })).filter((b) => Object.keys(b.dados).length));
  for (const r of abertas) {
    if (r.status !== 'pendente') continue;
    const obrig = prioridadeDe(r) === 'obrigatorio';
    const trecho = r.alvo !== 'bloco' && r.campo;
    itens.push({
      severidade: obrig ? 'bloqueante' : 'aviso', categoria: 'revisoes', codigo: obrig ? 'comentario-obrigatorio-aberto' : 'comentario-aberto', blocoId: r.blocoId,
      ...(trecho ? { campo: r.campo, inicio: r.inicio, fim: r.fim } : {}),
      mensagem: `${obrig ? 'Comentário obrigatório' : 'Sugestão'} de ${r.autor.nome} ainda não resolvido${r.mensagem ? `: "${r.mensagem.slice(0, 80)}"` : '.'}`,
    });
  }

  const ign = new Set(opcoes.ignorar ?? []);
  const filtrados = itens.filter((i) => !ign.has(i.categoria));
  const ordem = new Map(blocos.map((b, i) => [b.id, i]));
  const pos = (i: ItemPrecheck) => (i.blocoId !== undefined ? ordem.get(i.blocoId) ?? 1e9 : 1e9);
  filtrados.sort((a, b) => (a.severidade === b.severidade ? 0 : a.severidade === 'bloqueante' ? -1 : 1) || pos(a) - pos(b) || (a.inicio ?? 0) - (b.inicio ?? 0));

  const grupos = ORDEM_CAT.map((categoria) => ({ categoria, rotulo: ROTULOS_CATEGORIA[categoria], itens: filtrados.filter((i) => i.categoria === categoria) }))
    .filter((g) => g.itens.length);
  const bloqueantes = filtrados.filter((i) => i.severidade === 'bloqueante').length;
  const avisos = filtrados.length - bloqueantes;
  const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;
  const resumo = bloqueantes
    ? `Ainda não está pronto: ${plural(bloqueantes, 'problema bloqueante', 'problemas bloqueantes')} e ${plural(avisos, 'aviso', 'avisos')}.`
    : avisos ? `Pronto para enviar, com ${plural(avisos, 'aviso', 'avisos')} para considerar.` : 'Tudo certo: pronto para enviar.';
  return { itens: filtrados, grupos, bloqueantes, avisos, prontoParaEnviar: bloqueantes === 0, resumo };
}
