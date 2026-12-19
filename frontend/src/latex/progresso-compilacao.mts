// Progresso estruturado da compilação LaTeX local (worker → interface).
// O worker continua enviando o campo legado `progresso` (texto) para quem ainda
// depende dele; a interface lê o objeto estruturado e transforma em marcos.

export type FaseProgressoCompilacao = 'preparacao' | 'compilacao' | 'pos-processamento';

export type EtapaProgressoCompilacao =
  | 'preparacao'
  | 'motor'
  | 'compilacao'
  | 'passagem'
  | 'biber'
  | 'bibtex'
  | 'indice'
  | 'captura'
  | 'pos-processamento'
  | 'finalizacao';

export interface ProgressoCompilacao {
  etapa: EtapaProgressoCompilacao;
  texto: string;
  fase: FaseProgressoCompilacao;
  passagem?: number;
  limitePassagens?: number;
  porcentagem?: number;
  tempo?: number;
}

const ETAPAS = new Set<EtapaProgressoCompilacao>([
  'preparacao', 'motor', 'compilacao', 'passagem', 'biber', 'bibtex',
  'indice', 'captura', 'pos-processamento', 'finalizacao',
]);

const FASES = new Set<FaseProgressoCompilacao>(['preparacao', 'compilacao', 'pos-processamento']);

function inteiroPositivo(valor: unknown): number | undefined {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= 1
    ? Math.floor(valor) : undefined;
}

function numeroNaoNegativo(valor: unknown): number | undefined {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 ? valor : undefined;
}

function porcentagemValida(valor: unknown): number | undefined {
  return typeof valor === 'number' && Number.isFinite(valor)
    ? Math.min(100, Math.max(0, valor)) : undefined;
}

function inferirFase(etapa: EtapaProgressoCompilacao): FaseProgressoCompilacao {
  if (etapa === 'preparacao' || etapa === 'motor') return 'preparacao';
  if (etapa === 'captura' || etapa === 'pos-processamento' || etapa === 'finalizacao') return 'pos-processamento';
  return 'compilacao';
}

/** Normaliza o objeto estruturado (vindo do worker ou de outra versão dele). */
export function normalizarProgressoEstruturado(bruto: unknown): ProgressoCompilacao | null {
  if (!bruto || typeof bruto !== 'object') return null;
  const dados = bruto as Record<string, unknown>;
  const texto = typeof dados.texto === 'string' ? dados.texto.trim() : '';
  if (!texto) return null;
  const etapa = typeof dados.etapa === 'string' && ETAPAS.has(dados.etapa as EtapaProgressoCompilacao)
    ? dados.etapa as EtapaProgressoCompilacao : 'compilacao';
  const fase = typeof dados.fase === 'string' && FASES.has(dados.fase as FaseProgressoCompilacao)
    ? dados.fase as FaseProgressoCompilacao : inferirFase(etapa);
  const passagem = inteiroPositivo(dados.passagem);
  const limitePassagens = inteiroPositivo(dados.limitePassagens);
  const porcentagem = porcentagemValida(dados.porcentagem);
  const tempo = numeroNaoNegativo(dados.tempo);
  return {
    etapa, texto, fase,
    ...(passagem !== undefined ? { passagem } : {}),
    ...(limitePassagens !== undefined ? { limitePassagens } : {}),
    ...(porcentagem !== undefined ? { porcentagem } : {}),
    ...(tempo !== undefined ? { tempo } : {}),
  };
}

function estruturaDeTextoLegado(texto: string): ProgressoCompilacao {
  if (/preparando o compilador/i.test(texto)) {
    return { etapa: 'preparacao', fase: 'preparacao', texto };
  }
  if (/recompilando com as referências/i.test(texto)) {
    return { etapa: 'passagem', fase: 'compilacao', texto, passagem: 1, limitePassagens: 1 };
  }
  const passagem = /passagem\s+(\d+)/i.exec(texto);
  if (passagem) {
    return { etapa: 'passagem', fase: 'compilacao', texto, passagem: Number(passagem[1]) };
  }
  return { etapa: 'compilacao', fase: 'compilacao', texto };
}

/** Lê o progresso de uma mensagem do worker, aceitando o formato legado de texto. */
export function progressoDaMensagem(mensagem: unknown): ProgressoCompilacao | null {
  if (!mensagem || typeof mensagem !== 'object') return null;
  const dados = mensagem as Record<string, unknown>;
  const estruturado = normalizarProgressoEstruturado(dados.progressoEstruturado);
  if (estruturado) return estruturado;
  if (dados.progresso && typeof dados.progresso === 'object') {
    const doCampo = normalizarProgressoEstruturado(dados.progresso);
    if (doCampo) return doCampo;
  }
  if (typeof dados.progresso === 'string') {
    const texto = dados.progresso.trim();
    if (texto) return estruturaDeTextoLegado(texto);
  }
  return null;
}

const MARCOS_FIXOS: Partial<Record<EtapaProgressoCompilacao, number>> = {
  preparacao: 5,
  motor: 10,
  compilacao: 12,
  biber: 25,
  bibtex: 25,
  indice: 31,
  captura: 86,
  'pos-processamento': 92,
  finalizacao: 97,
};

const LIMITE_PASSAGENS_PADRAO = 4;

/**
 * Converte o progresso estruturado num marco de 0 a 100 para a barra. As
 * passagens ocupam uma faixa própria (a última passagem nunca encosta em 100%,
 * que fica para captura e pós-processamento). O texto legado não tem limite de
 * passagens; nesse caso vale o máximo do pipeline atual (4).
 */
export function percentualDoProgresso(progresso: ProgressoCompilacao): number {
  if (typeof progresso.porcentagem === 'number' && Number.isFinite(progresso.porcentagem)) {
    return Math.min(100, Math.max(0, progresso.porcentagem));
  }
  if (progresso.etapa === 'passagem') {
    if (typeof progresso.passagem !== 'number' || progresso.passagem < 1) return 15;
    const total = Math.max(2, progresso.limitePassagens ?? LIMITE_PASSAGENS_PADRAO);
    const passagem = Math.min(progresso.passagem, total);
    if (passagem <= 1) return 15;
    return Math.round(31 + ((passagem - 1) / total) * 54);
  }
  return MARCOS_FIXOS[progresso.etapa] ?? 12;
}

/** Tempo decorrido no formato `m:ss` (ex.: `0:12`). */
export function formatarTempoDecorrido(ms: number): string {
  const segundosTotais = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
  const minutos = Math.floor(segundosTotais / 60);
  const segundos = segundosTotais % 60;
  return `${minutos}:${String(segundos).padStart(2, '0')}`;
}
