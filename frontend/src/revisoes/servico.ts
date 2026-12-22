import * as estadoPadrao from '../state.ts';
import { Y } from '../../vendor/cola/cola.mjs';
import { textoDe, ORIGEM_LOCAL } from '../cola/doc.ts';
import type { BlocoEstado } from '../state.ts';
import type { ColaDoc } from '../../vendor/cola/cola.mjs';
import { criarRevisao, criarRevisaoBloco, reancorarRevisao, aplicarRevisao, anexarAudio, removerAudio, definirPrioridade } from './modelo.mts';
import type { Revisao, AutorRevisao, EntradaRevisao, RespostaRevisao, PrioridadeRevisao, AnexoAudio } from './modelo.mts';
import { aplicarCarimboBloco, aplicarCarimboTrecho, type Carimbo, CARIMBOS_PADRAO } from './carimbos.mts';
import { aprovarCapitulo as criarSelo, estadosPorCapitulo, type EstadoAprovacao } from './aprovacao.mts';
import { criarRodada, proximoNumeroRodada, type AlvoRodada, type Rodada } from './rodada.mts';
import { CHAVE_SELO, PREFIXO_RODADA, ehCapitulo, hashesPorCapitulo, lerRodadasDoDoc, lerSelos } from './capitulo.mts';

const PREFIXO = '_revisao_';
const PREFIXO_RESPOSTA = '_revisaoResposta_';
type RegistroRevisao = Revisao & { atualizacaoAceite?: number[]; textoBase?: string; ancorasRelativas?: { inicio: number[]; fim: number[] } };
export interface DepsServicoRevisoes {
  renderizar?: () => unknown;
  agendar?: () => unknown;
  podeEditar?: () => boolean;
  autor?: () => AutorRevisao;
  docCompartilhado?: () => ColaDoc | null;
  podePrepararCompartilhadas?: () => boolean;
  publicarCampo?: (bloco: BlocoEstado, campo: string) => unknown;
  estado?: Pick<typeof estadoPadrao, 'doc' | 'blocoPorId' | 'checkpoint' | 'updateDados' | 'observarDados'>;
}

/** O caminho usa a mesma representação dos controles editáveis do editor. */
export function lerCampoRevisao(bloco: BlocoEstado, campo: string): string {
  let valor: unknown = bloco.dados;
  for (const parte of campo.split('.')) {
    if (Array.isArray(valor) && !/^\d+$/.test(parte)) valor = valor.find((item) => item?.id === parte);
    else valor = valor && typeof valor === 'object' ? (valor as Record<string, unknown>)[parte] : undefined;
  }
  return String(valor ?? '');
}

export function criarServicoRevisoes(deps: DepsServicoRevisoes = {}) {
  const st = deps.estado ?? estadoPadrao;
  const callbacks = new Set<() => void>();
  const autor = () => deps.autor?.() ?? { id: 'local', nome: 'Você' };
  const permitido = () => deps.podeEditar?.() !== false;
  let ultimaAssinatura = '';
  let escrevendo = false;
  const registros = () => st.doc.blocks.flatMap((bloco) => Object.entries(bloco.dados)
    .filter(([chave, valor]) => chave.startsWith(PREFIXO) && valor && typeof valor === 'object'
      && typeof (valor as RegistroRevisao).id === 'string' && typeof (valor as RegistroRevisao).campo === 'string'
      && typeof (valor as RegistroRevisao).original === 'string' && typeof (valor as RegistroRevisao).novo === 'string')
    .map(([, valor]) => {
      const r = valor as RegistroRevisao;
      const status = bloco.dados['_revisaoAceita_' + r.id] ? 'aceita' : bloco.dados['_revisaoResolvida_' + r.id] ? 'resolvida' : bloco.dados['_revisaoRecusada_' + r.id] ? 'recusada' : r.status;
      return { ...r, status };
    }));
  const respostas = (id: string) => st.doc.blocks.flatMap((bloco) => Object.entries(bloco.dados)
    .filter(([chave, valor]) => chave.startsWith(PREFIXO_RESPOSTA) && valor && typeof valor === 'object'
      && (valor as RespostaRevisao).revisaoId === id)
    .map(([, valor]) => valor as RespostaRevisao)).sort((a, b) => a.criadaEm.localeCompare(b.criadaEm) || a.id.localeCompare(b.id));
  function localizar(revisao: RegistroRevisao) {
    if (revisao.alvo === 'bloco') return st.blocoPorId(revisao.blocoId) ? { inicio: 0, fim: 0 } : null;
    const bloco = st.blocoPorId(revisao.blocoId);
    if (!bloco) return null;
    const fonte = lerCampoRevisao(bloco, revisao.campo);
    const doc = deps.docCompartilhado?.();
    const texto = doc ? textoDe(doc, revisao.blocoId, revisao.campo) : null;
    if (doc && texto && revisao.ancorasRelativas) {
      try {
        const resolver = (bytes: number[]) => Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(Uint8Array.from(bytes)), doc);
        const inicio = resolver(revisao.ancorasRelativas.inicio);
        const fim = resolver(revisao.ancorasRelativas.fim);
        if (inicio?.type === texto && fim?.type === texto) return { inicio: inicio.index, fim: fim.index };
      } catch { /* Projeto importado em outra sala: a âncora textual continua válida. */ }
    }
    const transportada = reancorarRevisao(revisao, revisao.textoBase ?? fonte, fonte);
    return transportada.conflito ? null : { inicio: transportada.inicio, fim: transportada.fim };
  }
  const listar = () => registros().map((revisao) => {
    const intervalo = localizar(revisao);
    if (revisao.alvo === 'bloco') return { ...revisao, ...(intervalo ?? {}), conflito: !intervalo, intervalo, respostas: respostas(revisao.id) };
    const bloco = st.blocoPorId(revisao.blocoId);
    const texto = bloco ? lerCampoRevisao(bloco, revisao.campo) : '';
    const conflito = !intervalo || texto.slice(intervalo.inicio, intervalo.fim) !== revisao.original;
    return { ...revisao, ...(intervalo ?? {}), conflito, intervalo, respostas: respostas(revisao.id) };
  }).sort((a, b) => a.criadaEm.localeCompare(b.criadaEm) || a.id.localeCompare(b.id));
  function sincronizar() {
    prepararCompartilhadas();
    const assinatura = JSON.stringify(listar());
    if (assinatura === ultimaAssinatura) return;
    ultimaAssinatura = assinatura;
    for (const callback of callbacks) callback();
  }
  function gravar(blocoId: string, campo: string, valor: unknown) {
    st.updateDados(blocoId, campo, valor);
    const bloco = st.blocoPorId(blocoId);
    if (bloco) deps.publicarCampo?.(bloco, campo);
  }
  function transacao(operacao: () => void) {
    st.checkpoint();
    escrevendo = true;
    try {
      const doc = deps.docCompartilhado?.();
      if (doc) {
        // applyUpdate marca a transação como remota; a operação preparada é
        // uma decisão LOCAL, e também publica votos com o ID deste peer.
        // Preservar local evita que Yjs interprete isso como colisão de clientID.
        const transact = doc.transact.bind(doc) as (fn: (t: { local: boolean }) => void, origem: string) => void;
        transact(t => { try { operacao(); } finally { t.local = true; } }, ORIGEM_LOCAL);
      }
      else operacao();
    } finally { escrevendo = false; }
    deps.agendar?.();
    deps.renderizar?.();
    sincronizar();
  }
  function criar(entrada: Omit<EntradaRevisao, 'texto' | 'autor'>) {
    if (!permitido()) return null;
    const bloco = st.blocoPorId(entrada.blocoId);
    if (!bloco) return null;
    const revisao = criarRevisao({ ...entrada, texto: lerCampoRevisao(bloco, entrada.campo), autor: autor() }) as RegistroRevisao;
    revisao.textoBase = lerCampoRevisao(bloco, entrada.campo);
    const doc = deps.docCompartilhado?.();
    const texto = doc ? textoDe(doc, entrada.blocoId, entrada.campo) : null;
    if (texto) revisao.ancorasRelativas = {
      inicio: Array.from(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(texto, entrada.inicio, 0))),
      fim: Array.from(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(texto, entrada.fim, -1))),
    };
    if (doc && texto && entrada.tipo !== 'comentario') revisao.atualizacaoAceite = prepararAceite(doc, revisao, entrada.inicio, entrada.fim) ?? undefined;
    transacao(() => gravar(bloco.id, PREFIXO + revisao.id, revisao));
    return revisao;
  }
  /** Comentário no bloco inteiro (figura, tabela, equação, referência). */
  function criarBloco(entrada: { blocoId: string; mensagem?: string; prioridade?: PrioridadeRevisao; carimbo?: string; audio?: AnexoAudio }) {
    if (!permitido() || !st.blocoPorId(entrada.blocoId)) return null;
    let revisao: Revisao = criarRevisaoBloco({ blocoId: entrada.blocoId, autor: autor(), mensagem: entrada.mensagem, prioridade: entrada.prioridade, carimbo: entrada.carimbo });
    if (entrada.audio) revisao = anexarAudio(revisao, entrada.audio);
    transacao(() => gravar(entrada.blocoId, PREFIXO + revisao.id, revisao));
    return revisao;
  }
  /** Carimbo de 1 clique: no trecho (se informado) ou no bloco inteiro. */
  function carimbar(id: string, alvo: { blocoId: string; campo?: string; inicio?: number; fim?: number }, lista: readonly Carimbo[] = CARIMBOS_PADRAO) {
    if (!permitido()) return null;
    const bloco = st.blocoPorId(alvo.blocoId);
    if (!bloco) return null;
    if (alvo.campo && alvo.inicio !== undefined && alvo.fim !== undefined && alvo.fim > alvo.inicio) {
      const texto = lerCampoRevisao(bloco, alvo.campo);
      const r = { ...aplicarCarimboTrecho(id, { blocoId: bloco.id, campo: alvo.campo, texto, inicio: alvo.inicio, fim: alvo.fim, autor: autor() }, lista), textoBase: texto } as RegistroRevisao;
      transacao(() => gravar(bloco.id, PREFIXO + r.id, r));
      return r;
    }
    const r = aplicarCarimboBloco(id, { blocoId: bloco.id, autor: autor() }, lista);
    transacao(() => gravar(bloco.id, PREFIXO + r.id, r));
    return r;
  }
  function atualizarRegistro(id: string, fn: (r: Revisao) => Revisao) {
    if (!permitido()) return false;
    const r = registros().find(x => x.id === id);
    if (!r || !st.blocoPorId(r.blocoId)) return false;
    /* eslint-disable-next-line @typescript-eslint/no-unused-vars */
    const { status: _s, ...bruto } = r;
    transacao(() => gravar(r.blocoId, PREFIXO + id, { ...fn(r as Revisao), status: (bruto as RegistroRevisao).status }));
    return true;
  }
  const priorizar = (id: string, prioridade: PrioridadeRevisao) => atualizarRegistro(id, r => definirPrioridade(r, prioridade));
  const anexarAudioA = (id: string, audio: AnexoAudio) => { try { return atualizarRegistro(id, r => anexarAudio(r, audio)); } catch { return false; } };
  const removerAudioDe = (id: string) => atualizarRegistro(id, removerAudio);
  // --- Capítulos aprovados e rodadas: gravados nos blocos (`_revisaoSelo`, `_revisaoRodada_*`). ---
  const blocosDoc = () => st.doc.blocks as unknown as Parameters<typeof lerSelos>[0];
  function estadosCapitulos(): Record<string, EstadoAprovacao> { return estadosPorCapitulo(lerSelos(blocosDoc()), hashesPorCapitulo(blocosDoc())); }
  function aprovarCapitulo(capituloId: string) {
    if (!permitido()) return false;
    const bloco = st.blocoPorId(capituloId), hash = hashesPorCapitulo(blocosDoc())[capituloId];
    if (!bloco || !ehCapitulo(bloco) || !hash) return false;
    const selo = criarSelo(capituloId, hash, autor().nome);
    transacao(() => gravar(capituloId, CHAVE_SELO, { hash: selo.hash, aprovadoPor: selo.aprovadoPor, aprovadoEm: selo.aprovadoEm }));
    return true;
  }
  function removerAprovacao(capituloId: string) {
    const bloco = st.blocoPorId(capituloId);
    if (!permitido() || !bloco || !bloco.dados[CHAVE_SELO]) return false;
    transacao(() => gravar(capituloId, CHAVE_SELO, null));
    return true;
  }
  const rodadas = (): Rodada[] => lerRodadasDoDoc(blocosDoc());
  /** Registra a próxima rodada (recado do aluno + foco) no primeiro bloco do documento. */
  function registrarRodada(e: { recado?: string; alvos?: readonly AlvoRodada[] }) {
    const primeiro = st.doc.blocks[0];
    if (!permitido() || !primeiro) return null;
    const r = criarRodada({ numero: proximoNumeroRodada(rodadas()), autor: autor(), recado: e.recado, alvos: e.alvos });
    transacao(() => gravar(primeiro.id, PREFIXO_RODADA + r.id, r));
    return r;
  }
  /** Todos os pares recebem os MESMOS structs Yjs, não inserções equivalentes. */
  function prepararAceite(doc: ColaDoc, revisao: RegistroRevisao, inicio: number, fim: number): number[] | null {
    const clone = new Y.Doc();
    try {
      Y.applyUpdate(clone, Y.encodeStateAsUpdate(doc));
      const alvo = textoDe(clone, revisao.blocoId, revisao.campo);
      if (!alvo || alvo.toString().slice(inicio, fim) !== revisao.original) return null;
      const vetor = Y.encodeStateVector(clone);
      // UUID fornece 52 bits de identidade, além dos IDs aleatórios dos peers.
      const hex = revisao.id.replace(/-/g, '').slice(0, 13);
      if (!/^[0-9a-f]{13}$/i.test(hex)) return null;
      const clientID = Number.parseInt(hex, 16);
      if (clone.store.clients.has(clientID)) return null;
      clone.clientID = clientID;
      clone.transact(() => {
        if (fim > inicio) alvo.delete(inicio, fim - inicio);
        if (revisao.tipo !== 'remocao' && revisao.novo) alvo.insert(inicio, revisao.novo);
      });
      return Array.from(Y.encodeStateAsUpdate(clone, vetor));
    } finally { clone.destroy(); }
  }
  function prepararCompartilhadas() {
    if (escrevendo || deps.podePrepararCompartilhadas?.() !== true || !permitido()) return;
    const doc = deps.docCompartilhado?.();
    if (!doc) return;
    const faltantes = registros().filter(r => r.status === 'pendente' && r.tipo !== 'comentario' && !r.atualizacaoAceite);
    if (!faltantes.length) return;
    escrevendo = true;
    try {
      doc.transact(() => {
        for (const r of faltantes) {
          const intervalo = localizar(r);
          const update = intervalo && prepararAceite(doc, r, intervalo.inicio, intervalo.fim);
          if (update) gravar(r.blocoId, PREFIXO + r.id, { ...r, atualizacaoAceite: update });
        }
      }, 'artbook-revisoes-preparar');
    } finally { escrevendo = false; }
    deps.agendar?.();
  }
  function validarUpdate(doc: ColaDoc, revisao: RegistroRevisao, esperado: string): boolean {
    if (!revisao.atualizacaoAceite) return false;
    const clone = new Y.Doc();
    try {
      Y.applyUpdate(clone, Y.encodeStateAsUpdate(doc));
      Y.applyUpdate(clone, Uint8Array.from(revisao.atualizacaoAceite));
      return textoDe(clone, revisao.blocoId, revisao.campo)?.toString() === esperado;
    } catch { return false; } finally { clone.destroy(); }
  }
  function decidir(id: string, acao: 'aceitar' | 'recusar' | 'resolver') {
    if (!permitido()) return false;
    prepararCompartilhadas();
    const revisao = registros().find((item) => item.id === id);
    if (!revisao || revisao.status !== 'pendente') return false;
    const bloco = st.blocoPorId(revisao.blocoId);
    if (!bloco) return false;
    let textoNovo: string | null = null;
    if (acao === 'aceitar' && revisao.tipo !== 'comentario') {
      const intervalo = localizar(revisao);
      if (!intervalo) return false;
      const fonte = lerCampoRevisao(bloco, revisao.campo);
      const contextoAtual = criarRevisao({ ...revisao, texto: fonte, inicio: intervalo.inicio, fim: intervalo.fim });
      if (contextoAtual.original !== revisao.original) return false;
      const aplicada = aplicarRevisao({ ...revisao, ...intervalo, conflito: false, contextoAntes: contextoAtual.contextoAntes, contextoDepois: contextoAtual.contextoDepois }, fonte);
      if (!aplicada.ok || aplicada.texto === undefined) return false;
      textoNovo = aplicada.texto;
    }
    const doc = deps.docCompartilhado?.();
    if (doc && textoNovo !== null && !validarUpdate(doc, revisao, textoNovo)) return false;
    transacao(() => {
      if (doc && textoNovo !== null) Y.applyUpdate(doc, Uint8Array.from(revisao.atualizacaoAceite!), ORIGEM_LOCAL);
      if (textoNovo !== null) gravar(bloco.id, revisao.campo, textoNovo);
      const prefixoDecisao = acao === 'aceitar' ? '_revisaoAceita_' : acao === 'recusar' ? '_revisaoRecusada_' : '_revisaoResolvida_';
      gravar(bloco.id, prefixoDecisao + id, { id, autor: autor(), criadaEm: new Date().toISOString() });
      gravar(bloco.id, PREFIXO + id, { ...revisao, status: acao === 'aceitar' ? 'aceita' : acao === 'recusar' ? 'recusada' : 'resolvida', decididaEm: new Date().toISOString(), decididaPor: autor() });
    });
    return true;
  }
  function responder(id: string, texto: string) {
    if (!permitido() || !texto.trim()) return null;
    const revisao = registros().find((item) => item.id === id);
    if (!revisao || !st.blocoPorId(revisao.blocoId)) return null;
    const resposta: RespostaRevisao = { id: crypto.randomUUID(), revisaoId: id, mensagem: texto.trim(), autor: autor(), criadaEm: new Date().toISOString() };
    transacao(() => gravar(revisao.blocoId, PREFIXO_RESPOSTA + resposta.id, resposta));
    return resposta;
  }
  const parar = st.observarDados(() => { if (!escrevendo) sincronizar(); });
  return { criar, criarBloco, carimbar, definirPrioridade: priorizar, anexarAudio: anexarAudioA, removerAudio: removerAudioDe,
    aprovarCapitulo, removerAprovacao, estadosCapitulos, selos: () => lerSelos(blocosDoc()), rodadas, registrarRodada, decidir, responder, listar, localizar, sincronizar,
    observar(callback: () => void) { callbacks.add(callback); return () => callbacks.delete(callback); },
    destruir() { parar(); callbacks.clear(); },
  };
}
