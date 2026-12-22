/** Revisões em coordenadas UTF-16 do texto fonte, sem modificar o documento. */
export type TipoRevisao = 'adicao' | 'remocao' | 'substituicao' | 'comentario';
export type StatusRevisao = 'pendente' | 'aceita' | 'recusada' | 'resolvida';
export interface AutorRevisao { id: string; nome: string }
export interface RespostaRevisao { id: string; revisaoId: string; autor: AutorRevisao; mensagem: string; criadaEm: string }
export type PrioridadeRevisao = 'obrigatorio' | 'sugestao';
export type AlvoRevisao = 'trecho' | 'bloco';
export interface AnexoAudio { url: string; mime: string; duracaoSeg: number }
export interface Revisao {
  id: string; blocoId: string; campo: string; inicio: number; fim: number;
  tipo: TipoRevisao; status: StatusRevisao; original: string; novo: string;
  autor: AutorRevisao; criadaEm: string; mensagem: string;
  contextoAntes: string; contextoDepois: string;
  conflito?: boolean; motivoConflito?: string; respostas?: RespostaRevisao[];
  ancorasRelativas?: { inicio: number[]; fim: number[] };
  atualizacaoAceite?: number[];
  /** Ausente = 'trecho' (documentos antigos). 'bloco' = comentário no bloco inteiro (inicio=fim=0, campo=''). */
  alvo?: AlvoRevisao;
  /** Ausente = 'sugestao' (ver prioridadeDe). */
  prioridade?: PrioridadeRevisao;
  /** Ex.: id do carimbo que originou o comentário. */
  carimbo?: string;
  audio?: AnexoAudio;
}
export interface EntradaRevisao {
  blocoId: string; campo: string; texto: string; inicio: number; fim: number;
  tipo: TipoRevisao; novo?: string; autor: AutorRevisao; mensagem?: string;
}
const CONTEXTO = 48;
function idNovo(): string {
  return globalThis.crypto?.randomUUID?.() ?? `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}
function limiteValido(texto: string, indice: number): boolean {
  if (!Number.isInteger(indice) || indice < 0 || indice > texto.length) return false;
  if (indice === 0 || indice === texto.length) return true;
  const a = texto.charCodeAt(indice - 1), b = texto.charCodeAt(indice);
  return !(a >= 0xd800 && a <= 0xdbff && b >= 0xdc00 && b <= 0xdfff);
}
function intervaloValido(texto: string, inicio: number, fim: number): boolean {
  return inicio <= fim && limiteValido(texto, inicio) && limiteValido(texto, fim);
}
function contexto(texto: string, inicio: number, fim: number) {
  let a = Math.max(0, inicio - CONTEXTO), b = Math.min(texto.length, fim + CONTEXTO);
  if (!limiteValido(texto, a)) a++;
  if (!limiteValido(texto, b)) b--;
  return { contextoAntes: texto.slice(a, inicio), contextoDepois: texto.slice(fim, b) };
}
export function criarRevisao(entrada: EntradaRevisao): Revisao {
  if (!intervaloValido(entrada.texto, entrada.inicio, entrada.fim)) throw new RangeError('O trecho deve respeitar os limites do texto e dos caracteres.');
  if (entrada.tipo === 'adicao' && entrada.inicio !== entrada.fim) throw new RangeError('Uma adição precisa de um ponto de inserção.');
  return { id: idNovo(), blocoId: entrada.blocoId, campo: entrada.campo,
    inicio: entrada.inicio, fim: entrada.fim, tipo: entrada.tipo, status: 'pendente',
    original: entrada.texto.slice(entrada.inicio, entrada.fim), novo: entrada.novo ?? '',
    autor: { ...entrada.autor }, criadaEm: new Date().toISOString(), mensagem: entrada.mensagem ?? '',
    ...contexto(entrada.texto, entrada.inicio, entrada.fim) };
}
export const DURACAO_MAX_AUDIO = 40;
export const TAMANHO_MAX_AUDIO_URL = 1_500_000;
export function prioridadeDe(r: Pick<Revisao, 'prioridade'>): PrioridadeRevisao { return r.prioridade === 'obrigatorio' ? 'obrigatorio' : 'sugestao'; }
export function alvoDe(r: Pick<Revisao, 'alvo'>): AlvoRevisao { return r.alvo === 'bloco' ? 'bloco' : 'trecho'; }
export interface EntradaRevisaoBloco { blocoId: string; autor: AutorRevisao; mensagem?: string; prioridade?: PrioridadeRevisao; carimbo?: string }
/** Comentário ancorado no bloco inteiro (figura, tabela, equação, referência). Nunca entra em conflito de texto. */
export function criarRevisaoBloco(e: EntradaRevisaoBloco): Revisao {
  return { id: idNovo(), blocoId: e.blocoId, campo: '', inicio: 0, fim: 0, tipo: 'comentario', status: 'pendente',
    original: '', novo: '', autor: { ...e.autor }, criadaEm: new Date().toISOString(), mensagem: e.mensagem ?? '',
    contextoAntes: '', contextoDepois: '', alvo: 'bloco', prioridade: e.prioridade ?? 'sugestao', ...(e.carimbo ? { carimbo: e.carimbo } : {}) };
}
export function definirPrioridade(r: Revisao, prioridade: PrioridadeRevisao): Revisao { return { ...r, prioridade }; }
export function validarAudio(a: unknown): a is AnexoAudio {
  if (!a || typeof a !== 'object') return false;
  const { url, mime, duracaoSeg } = a as AnexoAudio;
  return typeof url === 'string' && url.length > 0 && url.length <= TAMANHO_MAX_AUDIO_URL && /^(data:audio\/|blob:|https?:\/\/|\/)/.test(url)
    && typeof mime === 'string' && mime.startsWith('audio/') && Number.isFinite(duracaoSeg) && duracaoSeg > 0 && duracaoSeg <= DURACAO_MAX_AUDIO;
}
export function anexarAudio(r: Revisao, audio: AnexoAudio): Revisao {
  if (!validarAudio(audio)) throw new RangeError(`Áudio inválido (máximo ${DURACAO_MAX_AUDIO}s).`);
  return { ...r, audio: { ...audio } };
}
/* eslint-disable-next-line @typescript-eslint/no-unused-vars */
export function removerAudio(r: Revisao): Revisao { const { audio: _a, ...resto } = r; return resto; }
function conflitante(revisao: Revisao, motivo: string): Revisao {
  return { ...revisao, conflito: true, motivoConflito: motivo };
}
function posicionada(revisao: Revisao, texto: string, inicio: number): Revisao {
  const fim = inicio + revisao.original.length;
  if (!intervaloValido(texto, inicio, fim)) return conflitante(revisao, 'O trecho corta um caractere.');
  return { ...revisao, inicio, fim, ...contexto(texto, inicio, fim), conflito: false, motivoConflito: undefined };
}
export function reancorarRevisao(revisao: Revisao, anterior: string, atual: string): Revisao {
  if (revisao.alvo === 'bloco') return revisao;
  if (revisao.conflito) return revisao;
  if (!intervaloValido(anterior, revisao.inicio, revisao.fim) || anterior.slice(revisao.inicio, revisao.fim) !== revisao.original)
    return conflitante(revisao, 'O trecho original já foi alterado.');
  if (anterior === atual) return revisao;
  let prefixo = 0;
  while (prefixo < anterior.length && prefixo < atual.length && anterior[prefixo] === atual[prefixo]) prefixo++;
  let sufixo = 0;
  while (sufixo < anterior.length - prefixo && sufixo < atual.length - prefixo && anterior[anterior.length - 1 - sufixo] === atual[atual.length - 1 - sufixo]) sufixo++;
  // A diferença não toca o alvo: transportar a posição é seguro mesmo com palavras repetidas.
  if (revisao.fim <= prefixo && !(revisao.inicio === revisao.fim && revisao.inicio === prefixo))
    return posicionada(revisao, atual, revisao.inicio);
  if (revisao.inicio >= anterior.length - sufixo && !(revisao.inicio === revisao.fim && revisao.inicio === anterior.length - sufixo))
    return posicionada(revisao, atual, revisao.inicio + atual.length - anterior.length);
  // Mudanças em ambos os lados podem manter um trecho intacto. Exigimos o contexto completo.
  const candidatos: number[] = [];
  for (let i = 0; i <= atual.length - revisao.original.length; i++) {
    const fim = i + revisao.original.length;
    if (!intervaloValido(atual, i, fim) || atual.slice(i, fim) !== revisao.original) continue;
    if (atual.slice(Math.max(0, i - revisao.contextoAntes.length), i) !== revisao.contextoAntes) continue;
    if (atual.slice(fim, fim + revisao.contextoDepois.length) !== revisao.contextoDepois) continue;
    if (!revisao.contextoAntes && i !== 0) continue;
    if (!revisao.contextoDepois && fim !== atual.length) continue;
    candidatos.push(i);
    if (candidatos.length > 1) break;
  }
  return candidatos.length === 1 ? posicionada(revisao, atual, candidatos[0]!) :
    conflitante(revisao, candidatos.length > 1 ? 'O trecho possui mais de uma correspondência.' : 'O trecho ou seu contexto foi alterado.');
}
export function aplicarRevisao(revisao: Revisao, texto: string): { ok: boolean; texto?: string; motivo?: string } {
  if (revisao.alvo === 'bloco') return revisao.status === 'pendente' ? { ok: true, texto } : { ok: false, motivo: 'A revisão já foi encerrada.' };
  if (revisao.conflito) return { ok: false, motivo: revisao.motivoConflito ?? 'Revisão em conflito.' };
  if (revisao.status !== 'pendente') return { ok: false, motivo: 'A revisão já foi encerrada.' };
  if (!intervaloValido(texto, revisao.inicio, revisao.fim) || texto.slice(revisao.inicio, revisao.fim) !== revisao.original)
    return { ok: false, motivo: 'O trecho original foi alterado. Reancore a revisão antes de aceitar.' };
  // Impede que uma posição antiga aceite outra ocorrência igual ou uma adição deslocada.
  const c = contexto(texto, revisao.inicio, revisao.fim);
  if (c.contextoAntes !== revisao.contextoAntes || c.contextoDepois !== revisao.contextoDepois)
    return { ok: false, motivo: 'O contexto mudou. Reancore a revisão antes de aceitar.' };
  if (revisao.tipo === 'comentario') return { ok: true, texto };
  const novo = revisao.tipo === 'remocao' ? '' : revisao.novo;
  return { ok: true, texto: texto.slice(0, revisao.inicio) + novo + texto.slice(revisao.fim) };
}
export function listarRevisoes(blocos: readonly { id: string; dados: Record<string, unknown> }[]): Revisao[] {
  const revisoes: Revisao[] = [], respostas: RespostaRevisao[] = [];
  const votos = new Map<string, Set<StatusRevisao>>();
  for (const bloco of blocos) for (const [chave, valor] of Object.entries(bloco.dados)) {
    if (!valor || typeof valor !== 'object') continue;
    const prefixosVotos: [string, StatusRevisao][] = [['_revisaoAceita_', 'aceita'], ['_revisaoResolvida_', 'resolvida'], ['_revisaoRecusada_', 'recusada']];
    const voto = prefixosVotos.find(([prefixo]) => chave.startsWith(prefixo));
    if (voto) {
      const id = chave.slice(voto[0].length), estados = votos.get(`${bloco.id}:${id}`) ?? new Set<StatusRevisao>();
      estados.add(voto[1]); votos.set(`${bloco.id}:${id}`, estados);
    } else if (chave.startsWith('_revisaoResposta_')) {
      const r = valor as RespostaRevisao;
      if (typeof r.id === 'string' && typeof r.revisaoId === 'string' && typeof r.mensagem === 'string') respostas.push(r);
    } else if (chave.startsWith('_revisao_')) {
      const r = valor as Revisao;
      if (typeof r.id === 'string' && typeof r.campo === 'string' && typeof r.original === 'string' && typeof r.novo === 'string')
        revisoes.push({ ...r, blocoId: bloco.id });
    }
  }
  return revisoes.map(r => ({ ...r, status: votos.get(`${r.blocoId}:${r.id}`)?.has('aceita') ? 'aceita' : votos.get(`${r.blocoId}:${r.id}`)?.has('resolvida') ? 'resolvida' : votos.get(`${r.blocoId}:${r.id}`)?.has('recusada') ? 'recusada' : r.status, respostas: respostas.filter(s => s.revisaoId === r.id).sort((a, b) => a.criadaEm.localeCompare(b.criadaEm)) }))
    .sort((a, b) => a.criadaEm.localeCompare(b.criadaEm) || a.id.localeCompare(b.id));
}
