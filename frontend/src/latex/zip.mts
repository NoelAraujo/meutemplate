/**
 * Leitor seguro de arquivos `.zip` 100% no navegador (sem dependências externas).
 *
 * Suporta entradas sem compressão (method 0) e Deflate (method 8) via
 * `DecompressionStream('deflate-raw')`, rejeitando path traversal, symlinks,
 * arquivos criptografados e ZIP bombs antes de alocar memória excessiva.
 */

export const LIMITES_ZIP = {
  maxZipBytes: 256 * 1024 * 1024,
  maxEntradas: 2000,
  maxDescompactadoBytes: 512 * 1024 * 1024,
  maxArquivoBytes: 100 * 1024 * 1024,
  maxProfundidade: 20,
  maxRazaoCompressao: 250,
} as const;

export class ErroImportacaoLatex extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroImportacaoLatex';
  }
}

export interface EntradaZip {
  caminho: string;
  diretorio: boolean;
  metodo: number;
  tamanhoCompactado: number;
  tamanhoOriginal: number;
  offsetCabecalhoLocal: number;
}

const ASSINATURA_EOCD = 0x06054b50;
const ASSINATURA_CD = 0x02014b50;
const ASSINATURA_LOCAL = 0x04034b50;
const MASCARA_TIPO_UNIX = 0o170000;
const TIPO_SYMLINK_UNIX = 0o120000;

const decodificadorUtf8 = new TextDecoder('utf-8', { fatal: false });
const decodificadorLatin1 = new TextDecoder('iso-8859-1');

export function verificarCancelado(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Importação cancelada.', 'AbortError');
  }
}

/** Valida e normaliza um caminho POSIX relativo dentro do ZIP. */
export function normalizarCaminhoSeguro(nomeBruto: string): string {
  const nome = nomeBruto.replace(/\/+$/u, '');
  if (!nome || nome.length > 512 || nome.includes('\0') || nome.includes('\\')) {
    throw new ErroImportacaoLatex('O ZIP contém um caminho inválido.');
  }
  if (nome.startsWith('/')) {
    throw new ErroImportacaoLatex('O ZIP contém um caminho que sai da pasta do projeto.');
  }
  const partes = nome.split('/');
  if (partes.some((parte) => parte === '' || parte === '.' || parte === '..')) {
    throw new ErroImportacaoLatex('O ZIP contém um caminho que sai da pasta do projeto.');
  }
  if (partes.length > LIMITES_ZIP.maxProfundidade) {
    throw new ErroImportacaoLatex(`O ZIP contém pastas aninhadas demais (limite: ${LIMITES_ZIP.maxProfundidade} níveis).`);
  }
  if (partes[0].includes(':')) {
    throw new ErroImportacaoLatex('O ZIP contém um caminho absoluto ou inválido.');
  }
  return partes.join('/');
}

function encontrarEocd(view: DataView): number {
  const tamanho = view.byteLength;
  const inicioMinimo = Math.max(0, tamanho - 65557);
  for (let pos = tamanho - 22; pos >= inicioMinimo; pos--) {
    if (view.getUint32(pos, true) !== ASSINATURA_EOCD) continue;
    const tamanhoComentario = view.getUint16(pos + 20, true);
    if (pos + 22 + tamanhoComentario === tamanho) return pos;
  }
  throw new ErroImportacaoLatex('O arquivo não é um ZIP válido.');
}

/** Lê e valida o diretório central do ZIP sem descompactar o conteúdo. */
export function listarEntradasZip(bytes: Uint8Array): EntradaZip[] {
  if (!bytes.byteLength || bytes.byteLength > LIMITES_ZIP.maxZipBytes) {
    throw new ErroImportacaoLatex('O ZIP deve ter até 256 MB.');
  }
  if (bytes.byteLength < 22) {
    throw new ErroImportacaoLatex('O arquivo não é um ZIP válido.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const posEocd = encontrarEocd(view);
  const totalEntradas = view.getUint16(posEocd + 10, true);
  const tamanhoCd = view.getUint32(posEocd + 12, true);
  const offsetCd = view.getUint32(posEocd + 16, true);

  if (totalEntradas === 0xffff || tamanhoCd === 0xffffffff || offsetCd === 0xffffffff) {
    throw new ErroImportacaoLatex('O ZIP excede os limites suportados (ZIP64).');
  }
  if (totalEntradas > LIMITES_ZIP.maxEntradas) {
    throw new ErroImportacaoLatex('O ZIP tem arquivos demais (limite: 2.000).');
  }
  if (offsetCd + tamanhoCd > bytes.byteLength) {
    throw new ErroImportacaoLatex('O arquivo não é um ZIP válido.');
  }

  const entradas: EntradaZip[] = [];
  const nomes = new Set<string>();
  let totalDescompactado = 0;
  let cursor = offsetCd;

  for (let i = 0; i < totalEntradas; i++) {
    if (cursor + 46 > bytes.byteLength || view.getUint32(cursor, true) !== ASSINATURA_CD) {
      throw new ErroImportacaoLatex('O arquivo não é um ZIP válido.');
    }
    const flags = view.getUint16(cursor + 8, true);
    const metodo = view.getUint16(cursor + 10, true);
    const tamanhoCompactado = view.getUint32(cursor + 20, true);
    const tamanhoOriginal = view.getUint32(cursor + 24, true);
    const lenNome = view.getUint16(cursor + 28, true);
    const lenExtra = view.getUint16(cursor + 30, true);
    const lenComentario = view.getUint16(cursor + 32, true);
    const atributosExternos = view.getUint32(cursor + 38, true);
    const offsetCabecalhoLocal = view.getUint32(cursor + 42, true);

    const inicioNome = cursor + 46;
    const fimRegistro = inicioNome + lenNome + lenExtra + lenComentario;
    if (fimRegistro > bytes.byteLength) {
      throw new ErroImportacaoLatex('O arquivo não é um ZIP válido.');
    }

    const nomeBytes = bytes.subarray(inicioNome, inicioNome + lenNome);
    const nomeBruto = (flags & 0x800 ? decodificadorUtf8 : decodificadorLatin1).decode(nomeBytes);
    cursor = fimRegistro;

    const diretorio = nomeBruto.endsWith('/');
    if (!nomeBruto.replace(/\/+$/u, '')) continue;

    const caminho = normalizarCaminhoSeguro(nomeBruto);
    if (nomes.has(caminho)) {
      throw new ErroImportacaoLatex(`O ZIP contém o caminho duplicado “${caminho}”.`);
    }
    nomes.add(caminho);

    const modoUnix = atributosExternos >>> 16;
    if ((modoUnix & MASCARA_TIPO_UNIX) === TIPO_SYMLINK_UNIX) {
      throw new ErroImportacaoLatex('O ZIP contém link simbólico, que não pode ser importado.');
    }
    if (flags & 0x1) {
      throw new ErroImportacaoLatex('O ZIP contém arquivo criptografado.');
    }
    if (!diretorio && metodo !== 0 && metodo !== 8) {
      throw new ErroImportacaoLatex(`O arquivo “${caminho}” usa compressão não suportada (método ${metodo}).`);
    }
    if (tamanhoOriginal === 0xffffffff || tamanhoCompactado === 0xffffffff) {
      throw new ErroImportacaoLatex(`O arquivo “${caminho}” excede o limite de 100 MB.`);
    }
    if (tamanhoOriginal > LIMITES_ZIP.maxArquivoBytes) {
      throw new ErroImportacaoLatex(`O arquivo “${caminho}” excede o limite de 100 MB.`);
    }
    totalDescompactado += tamanhoOriginal;
    if (tamanhoOriginal > 0 && tamanhoCompactado === 0) {
      throw new ErroImportacaoLatex('O ZIP contém uma entrada com tamanho compactado inválido.');
    }
    if (tamanhoCompactado > 0 && tamanhoOriginal / tamanhoCompactado > LIMITES_ZIP.maxRazaoCompressao) {
      throw new ErroImportacaoLatex(`O arquivo “${caminho}” tem razão de compressão excessiva.`);
    }
    if (totalDescompactado > LIMITES_ZIP.maxDescompactadoBytes) {
      throw new ErroImportacaoLatex('O conteúdo descompactado excede o limite de 512 MB.');
    }

    entradas.push({
      caminho,
      diretorio,
      metodo,
      tamanhoCompactado,
      tamanhoOriginal,
      offsetCabecalhoLocal,
    });
  }

  return entradas;
}

async function inflarDeflateRaw(
  compactado: Uint8Array,
  limiteBytes: number,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new ErroImportacaoLatex('Este navegador não suporta descompressão ZIP nativa.');
  }
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const copia = new Uint8Array(compactado.byteLength);
  copia.set(compactado);
  const escrita = writer.write(copia).then(() => writer.close());

  const reader = stream.readable.getReader();
  const blocos: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      verificarCancelado(signal);
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > limiteBytes) {
        await reader.cancel();
        throw new ErroImportacaoLatex('Um arquivo do ZIP excede o tamanho declarado ao descompactar.');
      }
      blocos.push(value);
    }
    await escrita;
  } catch (erro) {
    if (erro instanceof ErroImportacaoLatex || (erro instanceof DOMException && erro.name === 'AbortError')) {
      throw erro;
    }
    throw new ErroImportacaoLatex('Não foi possível descompactar uma entrada do ZIP.');
  }

  const saida = new Uint8Array(total);
  let pos = 0;
  for (const bloco of blocos) {
    saida.set(bloco, pos);
    pos += bloco.byteLength;
  }
  return saida;
}

/** Extrai todas as entradas de arquivo e também as pastas declaradas no ZIP. */
export async function extrairConteudoZip(
  bytes: Uint8Array,
  signal?: AbortSignal,
): Promise<{ arquivos: Map<string, Uint8Array>; pastas: string[] }> {
  const entradas = listarEntradasZip(bytes);
  const pastas = entradas.filter((entrada) => entrada.diretorio).map((entrada) => entrada.caminho);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const arquivos = new Map<string, Uint8Array>();
  let totalReal = 0;

  for (const entrada of entradas) {
    verificarCancelado(signal);
    if (entrada.diretorio) continue;

    const offset = entrada.offsetCabecalhoLocal;
    if (offset + 30 > bytes.byteLength || view.getUint32(offset, true) !== ASSINATURA_LOCAL) {
      throw new ErroImportacaoLatex(`Cabeçalho corrompido para “${entrada.caminho}”.`);
    }
    const lenNome = view.getUint16(offset + 26, true);
    const lenExtra = view.getUint16(offset + 28, true);
    const inicioDados = offset + 30 + lenNome + lenExtra;
    const fimDados = inicioDados + entrada.tamanhoCompactado;
    if (fimDados > bytes.byteLength) {
      throw new ErroImportacaoLatex(`Não foi possível ler “${entrada.caminho}” por completo.`);
    }

    const trecho = bytes.subarray(inicioDados, fimDados);
    let conteudo: Uint8Array;
    if (entrada.metodo === 0) {
      conteudo = trecho.slice();
    } else {
      const limite = Math.min(entrada.tamanhoOriginal, LIMITES_ZIP.maxArquivoBytes);
      conteudo = await inflarDeflateRaw(trecho, limite, signal);
    }

    if (conteudo.byteLength !== entrada.tamanhoOriginal) {
      throw new ErroImportacaoLatex(`Não foi possível ler “${entrada.caminho}” por completo.`);
    }
    totalReal += conteudo.byteLength;
    if (totalReal > LIMITES_ZIP.maxDescompactadoBytes) {
      throw new ErroImportacaoLatex('O conteúdo descompactado excede o limite de 512 MB.');
    }
    arquivos.set(entrada.caminho, conteudo);
  }

  return { arquivos, pastas };
}

/** Extrai todas as entradas de arquivo do ZIP para um mapa `caminho -> bytes`. */
export async function extrairArquivosZip(
  bytes: Uint8Array,
  signal?: AbortSignal,
): Promise<Map<string, Uint8Array>> {
  const { arquivos } = await extrairConteudoZip(bytes, signal);
  return arquivos;
}
