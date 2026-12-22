import { listarRevisoes, prioridadeDe, alvoDe, type PrioridadeRevisao, type Revisao } from './modelo.mts';

export type SituacaoCarta = 'aceito' | 'justificado' | 'pendente';
export type AgruparCarta = 'revisor' | 'prioridade' | 'ordem';
export interface LinhaCarta {
  revisaoId: string; blocoId: string; revisor: string; prioridade: PrioridadeRevisao;
  /** "Capítulo › bloco" legível. */
  local: string; capitulo: string; bloco: string; alvo: 'trecho' | 'bloco';
  pedido: string; resposta: string; situacao: SituacaoCarta;
}
export interface GrupoCarta { titulo: string; linhas: LinhaCarta[] }
export interface DocCarta { blocks: readonly { id: string; tipo?: string; dados: Record<string, unknown> }[] }

const ROTULO_TIPO: Record<string, string> = { paragrafo: 'Parágrafo', figura: 'Figura', tabela: 'Tabela', equacao: 'Equação', referencia: 'Referência', secao: 'Seção', subsecao: 'Subseção', capitulo: 'Capítulo', citacao: 'Citação' };
const str = (v: unknown) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
const curto = (s: string, n = 50) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;

function descreverBloco(b: { tipo?: string; dados: Record<string, unknown> }): string {
  const tipo = ROTULO_TIPO[b.tipo ?? ''] ?? (b.tipo ?? 'Bloco');
  const t = str(b.dados.titulo) || str(b.dados.legenda) || str(b.dados.texto) || str(b.dados.etiqueta);
  return t ? `${tipo} “${curto(t)}”` : tipo;
}
function rotuloCapitulo(b: { dados: Record<string, unknown> }): string {
  const n = str(b.dados.numero), t = str(b.dados.titulo);
  return [n, t].filter(Boolean).join(' ') || 'Capítulo sem título';
}
function pedidoDe(r: Revisao): string {
  const msg = str(r.mensagem);
  const trecho = r.original ? `“${curto(r.original, 80)}”` : '';
  if (r.tipo === 'comentario') return [trecho, msg].filter(Boolean).join(': ') || '(comentário sem texto)';
  const acao = r.tipo === 'remocao' ? `Remover ${trecho}` : r.tipo === 'adicao' ? `Inserir “${curto(r.novo, 80)}”` : `Trocar ${trecho} por “${curto(r.novo, 80)}”`;
  return msg ? `${acao} — ${msg}` : acao;
}
function respostaDe(r: Revisao): string {
  const rs = r.respostas ?? [];
  // Prefere respostas de quem não é o revisor (o aluno); cai para todas.
  const doAluno = rs.filter(x => x.autor.id !== r.autor.id);
  return (doAluno.length ? doAluno : rs).map(x => str(x.mensagem)).filter(Boolean).join(' ');
}
function situacaoDe(r: Revisao, resposta: string): SituacaoCarta {
  if (r.status === 'aceita' || r.status === 'resolvida') return 'aceito';
  if (r.status === 'recusada' && resposta) return 'justificado';
  return 'pendente';
}

export function gerarCartaResposta(doc: DocCarta, opcoes: { agruparPor?: AgruparCarta } = {}): { grupos: GrupoCarta[]; linhas: LinhaCarta[]; pendentes: number } {
  const agrupar = opcoes.agruparPor ?? 'ordem';
  const posicao = new Map<string, number>(), capDe = new Map<string, string>(), blocoPorId = new Map(doc.blocks.map(b => [b.id, b]));
  let cap = '';
  doc.blocks.forEach((b, i) => { posicao.set(b.id, i); if (b.tipo === 'capitulo') cap = rotuloCapitulo(b); capDe.set(b.id, cap); });
  const linhas: LinhaCarta[] = listarRevisoes(doc.blocks.map(b => ({ id: b.id, dados: b.dados }))).map(r => {
    const b = blocoPorId.get(r.blocoId), capitulo = capDe.get(r.blocoId) ?? '';
    const bloco = b ? (b.tipo === 'capitulo' ? 'Título do capítulo' : descreverBloco(b)) : 'Bloco removido';
    const resposta = respostaDe(r);
    return { revisaoId: r.id, blocoId: r.blocoId, revisor: r.autor.nome || r.autor.id || 'Revisor', prioridade: prioridadeDe(r), capitulo, bloco, alvo: alvoDe(r),
      local: capitulo ? `${capitulo} › ${bloco}` : bloco, pedido: pedidoDe(r), resposta, situacao: situacaoDe(r, resposta) };
  });
  const ordem = (a: LinhaCarta, b: LinhaCarta) => (posicao.get(a.blocoId) ?? 1e9) - (posicao.get(b.blocoId) ?? 1e9);
  const peso = (l: LinhaCarta) => l.prioridade === 'obrigatorio' ? 0 : 1;
  linhas.sort(agrupar === 'prioridade' ? (a, b) => peso(a) - peso(b) || ordem(a, b) : ordem);
  const mapa = new Map<string, LinhaCarta[]>();
  const chaveGrupo = (l: LinhaCarta) => agrupar === 'revisor' ? l.revisor : agrupar === 'prioridade' ? (l.prioridade === 'obrigatorio' ? 'Obrigatórios' : 'Sugestões') : 'Todos os comentários';
  for (const l of linhas) { const k = chaveGrupo(l); mapa.set(k, [...(mapa.get(k) ?? []), l]); }
  return { grupos: [...mapa].map(([titulo, ls]) => ({ titulo, linhas: ls })), linhas, pendentes: linhas.filter(l => l.situacao === 'pendente').length };
}

const ROTULO_SIT: Record<SituacaoCarta, string> = { aceito: 'Aceito', justificado: 'Justificado', pendente: 'PENDENTE' };
const mdEsc = (s: string) => s.replace(/([\\`*_{}\[\]|])/g, '\\$1').replace(/\n/g, ' ');

export function toMarkdown(carta: ReturnType<typeof gerarCartaResposta>): string {
  const out = ['# Carta de resposta aos revisores', ''];
  if (carta.pendentes) out.push(`> **Atenção:** ${carta.pendentes} comentário(s) ainda sem resposta.`, '');
  for (const g of carta.grupos) {
    out.push(`## ${mdEsc(g.titulo)}`, '', '| Local | Prioridade | O que foi pedido | O que foi feito | Situação |', '|---|---|---|---|---|');
    for (const l of g.linhas) {
      const sit = l.situacao === 'pendente' ? `**⚠ ${ROTULO_SIT.pendente}**` : ROTULO_SIT[l.situacao];
      out.push(`| ${mdEsc(l.local)} | ${l.prioridade === 'obrigatorio' ? 'Obrigatório' : 'Sugestão'} | ${mdEsc(l.pedido)} | ${l.resposta ? mdEsc(l.resposta) : '—'} | ${sit} |`);
    }
    out.push('');
  }
  return out.join('\n');
}

const MAPA_LATEX: Record<string, string> = { '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '$': '\\$', '&': '\\&', '#': '\\#', '%': '\\%', '_': '\\_', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}' };
export const escaparLatex = (s: string) => s.replace(/\s+/g, ' ').replace(/[\\{}$&#%_^~]/g, c => MAPA_LATEX[c]!);

/** Tabela longtable "O que foi pedido → O que foi feito"; pendentes em negrito. Requer \usepackage{longtable}. */
export function toLatexTabela(carta: ReturnType<typeof gerarCartaResposta>): string {
  const out: string[] = [];
  for (const g of carta.grupos) {
    out.push(`\\subsection*{${escaparLatex(g.titulo)}}`, '\\begin{longtable}{p{0.2\\textwidth}p{0.3\\textwidth}p{0.3\\textwidth}p{0.12\\textwidth}}',
      '\\hline\\textbf{Local} & \\textbf{O que foi pedido} & \\textbf{O que foi feito} & \\textbf{Situação}\\\\\\hline\\endhead');
    for (const l of g.linhas) {
      const pend = l.situacao === 'pendente', f = (s: string) => pend ? `\\textbf{${s}}` : s;
      out.push(`${f(escaparLatex(l.local))} & ${f(escaparLatex(l.pedido))} & ${l.resposta ? f(escaparLatex(l.resposta)) : '---'} & ${f(ROTULO_SIT[l.situacao] === 'PENDENTE' ? 'Pendente' : ROTULO_SIT[l.situacao])}\\\\\\hline`);
    }
    out.push('\\end{longtable}', '');
  }
  return out.join('\n');
}

/** Dados para um bloco `tabela` existente (dados.tabela.linhas = matriz de texto; primeira linha é cabeçalho). */
export function toDadosBlocoTabela(carta: ReturnType<typeof gerarCartaResposta>): { tipoTabela: 'quadro'; cabecalho: true; legenda: string; credito: string; nota: string; etiqueta: string; listrada: boolean; tabela: { linhas: string[][] } } {
  const linhas = [['Local', 'O que foi pedido', 'O que foi feito', 'Situação'], ...carta.linhas.map(l => [l.local, l.pedido, l.resposta || '—', l.situacao === 'pendente' ? 'PENDENTE' : ROTULO_SIT[l.situacao]])];
  return { tipoTabela: 'quadro', cabecalho: true, legenda: 'Respostas aos comentários da banca', credito: '', nota: carta.pendentes ? `${carta.pendentes} comentário(s) pendente(s).` : '', etiqueta: 'carta-resposta', listrada: true, tabela: { linhas } };
}
