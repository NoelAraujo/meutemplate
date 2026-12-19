/**
 * Classificação das falhas da importação LaTeX (compilação e etapas vizinhas).
 *
 * Módulo puro: recebe o erro, separa o texto amigável do trecho técnico e diz
 * o que a interface pode oferecer (tentar de novo, importar sem compilação).
 * A UI nunca deve mostrar `String(erro)` cru: o worker devolve stack trace.
 */

export type FaseFalha = 'entrada' | 'compilacao' | 'pos-processamento' | 'armazenamento';

export type TipoFalhaCompilacao =
  | 'cancelada'
  | 'latex'
  | 'motor'
  | 'rede'
  | 'tempo'
  | 'limite-paginas'
  | 'sem-paginas'
  | 'saida-invalida'
  | 'pos-processamento'
  | 'armazenamento'
  | 'entrada'
  | 'desconhecida';

export type SubtipoLatex = 'pacote' | 'fonte' | 'comando' | 'estrutura' | 'sintaxe' | 'geral';

type TipoSemLatex = Exclude<TipoFalhaCompilacao, 'latex'>;
type TipoPorCodigo = Exclude<TipoSemLatex, 'cancelada'>;

export type CodigoErroCompilacao =
  | 'tempo'
  | 'motor'
  | 'rede'
  | 'saida-invalida'
  | 'sem-paginas'
  | 'limite-paginas'
  | 'entrada'
  | 'pos-processamento'
  | 'armazenamento';

export interface OpcoesErroCompilacao {
  codigo?: CodigoErroCompilacao;
  fase?: FaseFalha;
}

/**
 * Erro com origem conhecida da camada que fala com o worker. O classificador
 * usa `codigo`/`fase` quando presentes e só cai no texto para logs do LaTeX.
 */
export class ErroCompilacao extends Error {
  codigo?: CodigoErroCompilacao;
  fase?: FaseFalha;

  constructor(mensagem: string, opcoes: OpcoesErroCompilacao = {}) {
    super(mensagem);
    this.name = 'ErroCompilacao';
    this.codigo = opcoes.codigo;
    this.fase = opcoes.fase;
  }
}

export interface FalhaCompilacao {
  tipo: TipoFalhaCompilacao;
  subtipo?: SubtipoLatex;
  fase: FaseFalha;
  /** Título curto da janela de aviso. */
  titulo: string;
  /** Explicação para a pessoa, sem stack trace. */
  resumo: string;
  /** Trecho técnico limpo (log do LaTeX, mensagem do worker…), para diagnóstico. */
  detalhe: string;
  retentavel: boolean;
  simplificavel: boolean;
}

export function ehCancelamento(erro: unknown): boolean {
  if (!erro || typeof erro !== 'object') return false;
  const e = erro as { name?: unknown; code?: unknown };
  return e.name === 'AbortError' || e.code === 'ABORT_ERR';
}

function mensagemBruta(erro: unknown): string {
  if (typeof erro === 'string') return erro;
  if (erro && typeof erro === 'object') {
    const e = erro as { message?: unknown; stack?: unknown };
    if (typeof e.message === 'string' && e.message.trim()) return e.message;
    if (typeof e.stack === 'string') return e.stack;
    try { return String(erro); } catch { return ''; }
  }
  return erro === undefined || erro === null ? '' : String(erro);
}

/** Remove stack trace de JavaScript e prefixos de Error, preservando o log do LaTeX. */
function limparMensagem(erro: unknown): string {
  let texto = mensagemBruta(erro).replace(/\r\n?/g, '\n').replace(/\u0000/g, '');
  texto = texto.split(/\n\s+at\s/)[0];
  texto = texto.replace(/^Uncaught\s+(?:\w*Error:\s*)?/, '');
  texto = texto.replace(/^(?:\w*Error:\s*)+/, '');
  return texto
    .split('\n')
    .filter((linha) => !/^\s+at\s/.test(linha) && !/^https?:\/\/\S+:\d+:\d+\s*$/.test(linha))
    .join('\n')
    .trim();
}

const RE_PACOTE_AUSENTE = [
  /File\s+[`'"]?([^\s`'"]+)[`'"]?\s+not found/i,
  /(?:can't|cannot)\s+find\s+file\s+[`'"]?([^\s`'"]+)/i,
];
const RE_FONTE_AUSENTE = [
  /The font\s+["'`]?([^"'`\n]+?)["'`]?\s+(?:cannot be found|not found|is not available)/i,
  /Font\s+["'`]?([^\s"'`]+)["'`]?\s+(?:not found|cannot be found|is not loadable)/i,
  /(?:can't|cannot)\s+find\s+font\s+["'`]?([^\s"'`]+)/i,
];

const RE_MARCA_LATEX = /^\s*!(?:\s|$)|^l\.\d+|LaTeX Error|Package\s+\S+\s+Error|Class\s+\S+\s+Error|Undefined control sequence|Emergency stop|Fatal error occurred|Missing\s+\\begin\s*\{document\}|Não encontrei o início do documento|Font\s+\S+.*not loadable/i;
const RE_TEMPO = /Tempo esgotado na compilação local/i;
const RE_LIMITE = /suporta até 500 páginas|mais de 500 páginas|limite de 500 páginas/i;
const RE_SEM_PAGINAS = /Não foi possível extrair a paginação|não retornou nenhuma página|não produziu páginas/i;
const RE_SAIDA_INVALIDA = /Unexpected (?:token|end of JSON)|JSON at position|is not valid JSON|não retornou páginas|resultado incompleto|resultado inválido|Falha ao ler o resultado do compilador|Não foi possível interpretar o resultado/i;
const RE_REDE = /Failed to fetch|NetworkError|Load failed|net::ERR_|network error|Falha ao carregar\s+\S+|ServiceWorker|importScripts/i;
const RE_MOTOR = /Não foi possível carregar o compilador|compilador não carregou|worker.*(?:falhou|encerrad)/i;
const RE_ENTRADA = /ZIP|Arquivo principal/;

function limparNome(nome: string): string {
  return String(nome || '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function trechoLatex(texto: string): string {
  const linhas = texto.split('\n');
  const inicio = linhas.findIndex((linha) => /^\s*!|^(?:LaTeX|Package|Class|pdfTeX|LuaTeX)\b.*\bError\b/i.test(linha));
  const inicioFinal = inicio >= 0 ? inicio : Math.max(0, linhas.length - 12);
  return linhas.slice(inicioFinal, inicioFinal + 14).join('\n').trim().slice(0, 1100);
}

function descreverLatex(texto: string): { subtipo: SubtipoLatex; resumo: string } {
  const linha = /^l\.(\d+)/m.exec(texto)?.[1] ?? /on input line (\d+)/i.exec(texto)?.[1];
  const sufixoLinha = linha ? ` (linha ${linha})` : '';
  if (/Não encontrei o início do documento|Missing\s+\\begin\s*\{document\}/i.test(texto)) {
    return { subtipo: 'estrutura', resumo: 'O arquivo principal não tem um início de documento (\\begin{document}) reconhecível pelo LaTeX.' };
  }
  for (const re of RE_FONTE_AUSENTE) {
    const encontrada = re.exec(texto);
    if (encontrada) {
      return { subtipo: 'fonte', resumo: `O documento pede uma fonte que não está disponível no compilador: ${limparNome(encontrada[1])}.` };
    }
  }
  for (const re of RE_PACOTE_AUSENTE) {
    const encontrado = re.exec(texto);
    if (encontrado) {
      return {
        subtipo: 'pacote',
        resumo: `O documento usa um pacote ou arquivo LaTeX que não foi encontrado: ${limparNome(encontrado[1])}. Ele não veio no ZIP nem está disponível no compilador.`,
      };
    }
  }
  if (/Undefined control sequence/i.test(texto)) {
    const comando = /^l\.\d+\s+.*?(\\[^\s{}]+)/m.exec(texto)?.[1];
    return {
      subtipo: 'comando',
      resumo: comando
        ? `O LaTeX não reconheceu o comando ${limparNome(comando)}${sufixoLinha}.`
        : `O LaTeX não reconheceu um comando${sufixoLinha}.`,
    };
  }
  if (/Environment\s+\S+\s+undefined/i.test(texto)) {
    return { subtipo: 'comando', resumo: `O LaTeX não reconheceu um ambiente usado no documento${sufixoLinha}.` };
  }
  if (/LaTeX Error|Package\s+\S+\s+Error|Class\s+\S+\s+Error|^\s*!/m.test(texto)) {
    return { subtipo: 'sintaxe', resumo: `O LaTeX encontrou um erro no documento${sufixoLinha}.` };
  }
  return { subtipo: 'geral', resumo: `O LaTeX não conseguiu compilar o documento${sufixoLinha}.` };
}

interface Descricao {
  titulo: string;
  resumo: string;
  retentavel: boolean;
  simplificavel: boolean;
}

const TITULO_ERRO_LATEX = 'O LaTeX não conseguiu compilar o documento';

function descrever(tipo: TipoSemLatex): Descricao {
  switch (tipo) {
    case 'cancelada':
      return { titulo: 'Importação cancelada', resumo: 'A importação foi cancelada.', retentavel: false, simplificavel: false };
    case 'motor':
      return {
        titulo: 'O compilador LaTeX não carregou',
        resumo: 'O compilador local não carregou ou parou de responder. Pode ser falta de memória, bloqueio do navegador ou falha nos arquivos do compilador.',
        retentavel: true,
        simplificavel: true,
      };
    case 'rede':
      return {
        titulo: 'Falha ao baixar o compilador LaTeX',
        resumo: 'Não foi possível baixar um componente do compilador (rede ou cache do navegador). Verifique a conexão e tente novamente; os componentes já baixados ficam em cache.',
        retentavel: true,
        simplificavel: true,
      };
    case 'tempo':
      return {
        titulo: 'A compilação demorou demais',
        resumo: 'A compilação passou do limite de 15 minutos e foi interrompida para liberar o navegador. Projetos grandes podem precisar ser divididos antes de compilar.',
        retentavel: true,
        simplificavel: true,
      };
    case 'limite-paginas':
      return {
        titulo: 'Documento com páginas demais para compilar',
        resumo: 'A compilação gerou mais de 500 páginas, o limite da importação com paginação exata. Sem compilar, o projeto pode ser importado pela análise do código-fonte, mas sem a paginação fiel.',
        retentavel: true,
        simplificavel: true,
      };
    case 'sem-paginas':
      return {
        titulo: 'A compilação não gerou páginas',
        resumo: 'O LaTeX terminou sem produzir páginas para a captura. O documento pode estar vazio ou usar um recurso que a captura não reconhece.',
        retentavel: true,
        simplificavel: true,
      };
    case 'saida-invalida':
      return {
        titulo: 'O compilador devolveu um resultado inválido',
        resumo: 'O compilador terminou, mas o resultado não pôde ser lido (resposta incompleta ou JSON inválido). Tente novamente; se continuar, importe sem compilação.',
        retentavel: true,
        simplificavel: true,
      };
    case 'pos-processamento':
      return {
        titulo: 'Falha ao montar o projeto compilado',
        resumo: 'O LaTeX compilou, mas não foi possível aproveitar o resultado: a geração do CSS ou o posicionamento das figuras falhou. O documento atual não foi alterado.',
        retentavel: true,
        simplificavel: true,
      };
    case 'armazenamento':
      return {
        titulo: 'Não foi possível guardar a importação',
        resumo: 'O projeto foi processado, mas houve uma falha ao guardar imagens ou o documento no armazenamento. Nada foi substituído na tela; verifique espaço e permissão e tente de novo.',
        retentavel: true,
        simplificavel: false,
      };
    case 'entrada':
      return {
        titulo: 'Arquivo do projeto inválido para compilar',
        resumo: 'Não foi possível ler o ZIP ou o arquivo principal escolhido para a compilação. Reimporte o arquivo e escolha outro principal, se houver.',
        retentavel: true,
        simplificavel: true,
      };
    case 'desconhecida':
    default:
      return {
        titulo: 'Não foi possível compilar o projeto',
        resumo: 'A compilação não pôde ser concluída por um motivo inesperado. O documento aberto não foi alterado.',
        retentavel: true,
        simplificavel: true,
      };
  }
}

const TIPO_POR_CODIGO: Record<CodigoErroCompilacao, TipoPorCodigo> = {
  tempo: 'tempo',
  motor: 'motor',
  rede: 'rede',
  'saida-invalida': 'saida-invalida',
  'sem-paginas': 'sem-paginas',
  'limite-paginas': 'limite-paginas',
  entrada: 'entrada',
  'pos-processamento': 'pos-processamento',
  armazenamento: 'armazenamento',
};

/** Tipo pelo texto (log do LaTeX, mensagem do worker) quando não há código conhecido. */
function tipoPorTexto(texto: string, fase: FaseFalha): TipoFalhaCompilacao {
  if (RE_MARCA_LATEX.test(texto)) return 'latex';
  if (RE_LIMITE.test(texto)) return 'limite-paginas';
  if (RE_SEM_PAGINAS.test(texto)) return 'sem-paginas';
  if (RE_TEMPO.test(texto)) return 'tempo';
  if (RE_REDE.test(texto)) return 'rede';
  if (RE_SAIDA_INVALIDA.test(texto)) return 'saida-invalida';
  if (RE_MOTOR.test(texto)) return 'motor';
  if (fase === 'pos-processamento') return 'pos-processamento';
  if (fase === 'armazenamento') return 'armazenamento';
  if (fase === 'entrada' || RE_ENTRADA.test(texto)) return 'entrada';
  return 'desconhecida';
}

/**
 * Classifica um erro da compilação/importação. `opcoes.fase` manda quando o
 * mesmo texto pode vir de etapas diferentes (ex.: depois que o worker devolveu
 * as páginas, o que falhar é pós-processamento, não compilação).
 */
export function classificarFalhaCompilacao(
  erro: unknown,
  opcoes: { fase?: FaseFalha } = {},
): FalhaCompilacao {
  if (ehCancelamento(erro)) {
    const descricao = descrever('cancelada');
    return { tipo: 'cancelada', fase: opcoes.fase ?? 'compilacao', ...descricao, detalhe: '' };
  }

  const texto = limparMensagem(erro);
  const codigo = erro instanceof ErroCompilacao ? erro.codigo : undefined;
  const faseDoErro = erro instanceof ErroCompilacao ? erro.fase : undefined;
  const fase: FaseFalha = opcoes.fase ?? faseDoErro ?? 'compilacao';

  let tipo: TipoFalhaCompilacao;
  // Um código desconhecido (ex.: dado antigo) não pode deixar `tipo` indefinido.
  const tipoDoCodigo = codigo ? TIPO_POR_CODIGO[codigo] : undefined;
  if (tipoDoCodigo) {
    tipo = tipoDoCodigo;
    if (tipo === 'motor' && RE_REDE.test(texto)) tipo = 'rede';
  } else {
    tipo = tipoPorTexto(texto, fase);
  }

  if (tipo === 'latex') {
    const latex = descreverLatex(texto);
    return {
      tipo,
      subtipo: latex.subtipo,
      fase,
      titulo: TITULO_ERRO_LATEX,
      resumo: latex.resumo,
      detalhe: trechoLatex(texto),
      retentavel: true,
      simplificavel: true,
    };
  }

  const descricao = descrever(tipo);
  return {
    tipo,
    fase,
    titulo: descricao.titulo,
    resumo: descricao.resumo,
    detalhe: texto.slice(0, 600),
    retentavel: descricao.retentavel,
    simplificavel: descricao.simplificavel,
  };
}
