import type { AutorRevisao, Revisao, RespostaRevisao } from './modelo.mts';
import { listarRevisoes, prioridadeDe } from './modelo.mts';
import { coresDosAutores, corDoAutor } from './autores.mts';

/** Bloco como no estado/projeto: `dados` guarda `_revisao_<id>`, `_revisaoResposta_*` e votos `_revisaoAceita_*`. */
export interface BlocoDevolucao { id: string; tipo?: string; dados: Record<string, unknown>; [extra: string]: unknown }
/** Uma devolução = o documento revisado devolvido por um professor. */
export interface Devolucao { nome?: string; blocks: readonly BlocoDevolucao[] }
export interface DocumentoBase { blocks: readonly BlocoDevolucao[]; [extra: string]: unknown }
export type MotivoOrfao = 'bloco-ausente' | 'trecho-nao-encontrado' | 'ambiguo';
export interface ItemRelatorio { revisao: Revisao; devolucao: string; novoId?: string; aproximada?: boolean; motivo?: MotivoOrfao }
export interface RelatorioDevolucoes {
  importadas: ItemRelatorio[];
  duplicadas: ItemRelatorio[];
  orfas: ItemRelatorio[];
  /** Cor por autor (id ou nome), distinta enquanto couber na paleta. */
  cores: Record<string, string>;
  porAutor: { autor: AutorRevisao; cor: string; importadas: number; duplicadas: number; orfas: number }[];
}
const CONTEXTO = 48;
const PREFIXOS = ['_revisaoAceita_', '_revisaoResolvida_', '_revisaoRecusada_'] as const;

function lerCampo(dados: unknown, campo: string): string | null {
  let v: unknown = dados;
  for (const p of campo.split('.')) {
    if (Array.isArray(v) && !/^\d+$/.test(p)) v = v.find((i) => i?.id === p);
    else v = v && typeof v === 'object' ? (v as Record<string, unknown>)[p] : undefined;
  }
  return typeof v === 'string' ? v : v == null ? null : String(v);
}
function hash(t: string): string {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}
const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
/** Identidade de conteúdo: o mesmo professor dizendo o mesmo sobre o mesmo trecho. */
export function assinaturaRevisao(r: Revisao): string {
  const alvo = r.alvo === 'bloco' ? `bloco:${r.blocoId}` : norm(r.original);
  return hash([r.autor.id || r.autor.nome, r.tipo, alvo, norm(r.novo), norm(r.mensagem)].join('\u0001'));
}
const comumSufixo = (a: string, b: string) => { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; return n; };
const comumPrefixo = (a: string, b: string) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };
function ocorrencias(texto: string, trecho: string): number[] {
  const r: number[] = [];
  if (!trecho) return r;
  for (let i = texto.indexOf(trecho); i >= 0; i = texto.indexOf(trecho, i + 1)) r.push(i);
  return r;
}
interface Ancora { campo: string; blocoId: string; inicio: number; fim: number; aproximada: boolean }
function candidatosNoTexto(r: Revisao, texto: string): { inicio: number; fim: number; nota: number }[] {
  return ocorrencias(texto, r.original).map((i) => {
    const fim = i + r.original.length;
    const nota = comumSufixo(texto.slice(Math.max(0, i - CONTEXTO), i), r.contextoAntes) + comumPrefixo(texto.slice(fim, fim + CONTEXTO), r.contextoDepois);
    return { inicio: i, fim, nota };
  });
}
/** Trecho editado: acha pelo contexto, aceitando um miolo de tamanho parecido. */
function porContexto(r: Revisao, texto: string): { inicio: number; fim: number } | null {
  const antes = r.contextoAntes.slice(-20), depois = r.contextoDepois.slice(0, 20);
  if (antes.length < 8 || depois.length < 8) return null;
  const as = ocorrencias(texto, antes);
  const achados: { inicio: number; fim: number }[] = [];
  const folga = Math.max(12, Math.ceil(r.original.length * 0.5));
  for (const a of as) {
    const inicio = a + antes.length;
    const d = texto.indexOf(depois, Math.max(inicio, inicio + r.original.length - folga));
    if (d >= 0 && d <= inicio + r.original.length + folga) achados.push({ inicio, fim: d });
  }
  return achados.length === 1 ? achados[0]! : null;
}
function ancorar(r: Revisao, base: readonly BlocoDevolucao[]): Ancora | { motivo: MotivoOrfao } {
  const bloco = base.find((b) => b.id === r.blocoId);
  if (r.alvo === 'bloco') return bloco ? { campo: '', blocoId: bloco.id, inicio: 0, fim: 0, aproximada: false } : { motivo: 'bloco-ausente' };
  const ordem = bloco ? [bloco, ...base.filter((b) => b !== bloco)] : [...base];
  // 1) mesmo bloco/campo; 2) mesmo campo em outro bloco (trecho movido); 3) qualquer campo de texto.
  const alvos: { b: BlocoDevolucao; campo: string; texto: string; mesmo: boolean }[] = [];
  for (const b of ordem) {
    const campos = new Set<string>([r.campo]);
    for (const [k, v] of Object.entries(b.dados)) if (typeof v === 'string' && !k.startsWith('_')) campos.add(k);
    for (const c of campos) { const t = lerCampo(b.dados, c); if (t !== null) alvos.push({ b, campo: c, texto: t, mesmo: b === bloco && c === r.campo }); }
  }
  const todos = alvos.flatMap((a) => candidatosNoTexto(r, a.texto).map((c) => ({ ...c, a })));
  if (r.original) {
    const nota = (x: typeof todos[number]) => x.nota + (x.a.mesmo ? 1000 : x.a.b === bloco ? 500 : 0);
    todos.sort((x, y) => nota(y) - nota(x));
    const [m, s] = todos;
    if (m && (!s || nota(m) > nota(s))) return { campo: m.a.campo, blocoId: m.a.b.id, inicio: m.inicio, fim: m.fim, aproximada: m.nota < r.contextoAntes.length + r.contextoDepois.length && !m.a.mesmo };
    if (m && s) return { motivo: 'ambiguo' };
  }
  // Trecho alterado: só confia no contexto dentro do bloco original.
  const campoOrig = alvos.filter((a) => a.b === bloco);
  for (const a of campoOrig.sort((x, y) => +y.mesmo - +x.mesmo)) {
    const p = porContexto(r, a.texto);
    if (p) return { campo: a.campo, blocoId: a.b.id, ...p, aproximada: true };
  }
  if (!r.original && r.tipo === 'adicao') {
    const a = campoOrig.find((x) => x.mesmo);
    if (a) { const p = porContexto({ ...r, original: '' }, a.texto); if (p) return { campo: a.campo, blocoId: a.b.id, inicio: p.inicio, fim: p.inicio, aproximada: true }; }
  }
  return { motivo: bloco ? 'trecho-nao-encontrado' : 'bloco-ausente' };
}
function recontexto(texto: string, inicio: number, fim: number) {
  return { contextoAntes: texto.slice(Math.max(0, inicio - CONTEXTO), inicio), contextoDepois: texto.slice(fim, fim + CONTEXTO) };
}

/**
 * Mescla devoluções (documentos revisados por vários professores) no documento base.
 * Pura: não altera as entradas. Comentários sem âncora ficam em `relatorio.orfas` e não entram no documento.
 * Reimportar a mesma devolução não duplica (mesmo id ou mesma assinatura autor+trecho+mensagem).
 */
export function mesclarDevolucoes<D extends DocumentoBase>(docBase: D, devolucoes: readonly Devolucao[]): { docMesclado: D; relatorio: RelatorioDevolucoes } {
  const blocks: BlocoDevolucao[] = docBase.blocks.map((b) => ({ ...b, dados: { ...b.dados } }));
  const relatorio: RelatorioDevolucoes = { importadas: [], duplicadas: [], orfas: [], cores: {}, porAutor: [] };
  const existentes = listarRevisoes(blocks);
  const ids = new Set(existentes.map((r) => r.id));
  const assinaturas = new Set(existentes.map(assinaturaRevisao));
  const autores: AutorRevisao[] = [...existentes.map((r) => r.autor)];
  const vistos = new Map<string, AutorRevisao>();
  for (const dev of devolucoes) {
    const nome = dev.nome ?? '';
    for (const rev of listarRevisoes(dev.blocks)) {
      const item: ItemRelatorio = { revisao: rev, devolucao: nome };
      vistos.set(rev.autor.id || rev.autor.nome, rev.autor); autores.push(rev.autor);
      const sig = assinaturaRevisao(rev);
      if (ids.has(rev.id) || assinaturas.has(sig)) { relatorio.duplicadas.push(item); continue; }
      const a = ancorar(rev, blocks);
      if ('motivo' in a) { relatorio.orfas.push({ ...item, motivo: a.motivo }); continue; }
      const bloco = blocks.find((b) => b.id === a.blocoId)!;
      const texto = rev.alvo === 'bloco' ? '' : lerCampo(bloco.dados, a.campo) ?? '';
      /* eslint-disable-next-line @typescript-eslint/no-unused-vars */
      const { ancorasRelativas: _a, atualizacaoAceite: _u, conflito: _c, motivoConflito: _m, respostas, ...resto } = rev;
      const registro: Revisao = { ...resto, blocoId: bloco.id, campo: a.campo, inicio: a.inicio, fim: a.fim,
        autor: { ...rev.autor }, ...(rev.alvo === 'bloco' ? {} : recontexto(texto, a.inicio, a.fim)), prioridade: prioridadeDe(rev) };
      if (rev.alvo !== 'bloco' && rev.tipo !== 'adicao') registro.original = texto.slice(a.inicio, a.fim);
      registro.status = 'pendente';
      bloco.dados['_revisao_' + registro.id] = registro;
      for (const p of PREFIXOS) if (rev.status === ({ _revisaoAceita_: 'aceita', _revisaoResolvida_: 'resolvida', _revisaoRecusada_: 'recusada' } as const)[p]) bloco.dados[p + registro.id] = true;
      for (const r of (respostas ?? []) as RespostaRevisao[]) bloco.dados['_revisaoResposta_' + r.id] = { ...r };
      ids.add(registro.id); assinaturas.add(sig);
      relatorio.importadas.push({ ...item, aproximada: a.aproximada });
    }
  }
  const cores = coresDosAutores(autores);
  relatorio.cores = Object.fromEntries(cores);
  for (const [chave, autor] of vistos) {
    const cont = (l: ItemRelatorio[]) => l.filter((i) => (i.revisao.autor.id || i.revisao.autor.nome) === chave).length;
    relatorio.porAutor.push({ autor, cor: cores.get(chave) ?? corDoAutor(autor), importadas: cont(relatorio.importadas), duplicadas: cont(relatorio.duplicadas), orfas: cont(relatorio.orfas) });
  }
  return { docMesclado: { ...docBase, blocks }, relatorio };
}
