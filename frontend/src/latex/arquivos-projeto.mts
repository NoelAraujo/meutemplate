/**
 * Arquivos de um projeto LaTeX importado, guardados como blocos do próprio NDJSON.
 *
 * Cada arquivo do ZIP é um bloco `arquivo`: texto mora em `dados.texto`, binário em
 * `dados.asset` (`imagens/<hash>.<ext>`). Pasta vazia é um bloco `pasta`; as demais
 * saem dos caminhos. O código que a pessoa edita é esse texto, sem marcador nenhum;
 * os blocos da folha são lidos dele (`projeto-vivo.mts`).
 *
 * Módulo puro: roda igual no navegador e nos testes.
 */
import { zipSync } from 'fflate';
import { TIPO_BLOCO } from '../constants.ts';
import { extensaoDe } from './caminhos.mts';

export interface BlocoDeArquivo {
  id: string;
  tipo: string;
  dados: Record<string, unknown>;
}

export interface ArquivoDoProjeto {
  id: string;
  caminho: string;
  /** Ausente nos binários. */
  texto?: string;
  /** `imagens/<hash>.<ext>` nos binários. */
  asset?: string;
}

export type ClasseDeArquivo = 'tex' | 'bib' | 'estilo' | 'imagem' | 'pdf' | 'texto' | 'outro';

const TEXTO = new Set(['.tex', '.ltx', '.bib', '.sty', '.cls', '.bst', '.bbx', '.cbx', '.ldf', '.cfg', '.def', '.clo',
  '.tikz', '.pgf', '.md', '.txt', '.py', '.sh', '.r', '.jl', '.c', '.h', '.cpp', '.json', '.yaml', '.yml', '.xml',
  '.csv', '.tsv', '.dat', '.js', '.ts', '.java', '.m', '.ist', '.latexmkrc', '.gitignore', '.gitattributes']);
const TEXTO_SEM_EXTENSAO = /^(?:makefile|license|licence|readme|changelog|authors|latexmkrc)$/iu;
const ESTILO = new Set(['.sty', '.cls', '.bst', '.bbx', '.cbx', '.ldf', '.cfg', '.def', '.clo', '.ist']);
const IMAGEM = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.avif']);

export const nomeBase = (caminho: string): string => caminho.slice(caminho.lastIndexOf('/') + 1);

export function ehArquivoDeTexto(caminho: string): boolean {
  const extensao = extensaoDe(caminho);
  return extensao ? TEXTO.has(extensao) : TEXTO_SEM_EXTENSAO.test(nomeBase(caminho));
}

export function classeDeArquivo(caminho: string): ClasseDeArquivo {
  const extensao = extensaoDe(caminho);
  if (extensao === '.tex' || extensao === '.ltx') return 'tex';
  if (extensao === '.bib') return 'bib';
  if (extensao === '.pdf') return 'pdf';
  if (ESTILO.has(extensao)) return 'estilo';
  if (IMAGEM.has(extensao)) return 'imagem';
  return ehArquivoDeTexto(caminho) ? 'texto' : 'outro';
}

export const ehEstrutural = (bloco: { tipo?: string }): boolean =>
  bloco.tipo === TIPO_BLOCO.ARQUIVO || bloco.tipo === TIPO_BLOCO.PASTA;

/** O documento guarda os arquivos originais? Sem eles, o `.tex` é gerado dos blocos da folha. */
export const temArquivosOriginais = (blocos: readonly { tipo?: string }[]): boolean =>
  blocos.some((bloco) => bloco.tipo === TIPO_BLOCO.ARQUIVO);

export function arquivosDoProjeto(blocos: readonly { id: string; tipo: string; dados: Record<string, unknown> }[]): Map<string, ArquivoDoProjeto> {
  const mapa = new Map<string, ArquivoDoProjeto>();
  for (const { id, tipo, dados } of blocos) {
    if (tipo !== TIPO_BLOCO.ARQUIVO || typeof dados.caminho !== 'string' || !dados.caminho) continue;
    mapa.set(dados.caminho, {
      id, caminho: dados.caminho,
      ...(typeof dados.asset === 'string' && dados.asset ? { asset: dados.asset } : { texto: String(dados.texto ?? '') }),
    });
  }
  return mapa;
}

export const pastasDoProjeto = (blocos: readonly { tipo: string; dados: Record<string, unknown> }[]): string[] =>
  blocos.filter((bloco) => bloco.tipo === TIPO_BLOCO.PASTA).map((bloco) => String(bloco.dados.caminho ?? '')).filter(Boolean);

/** `null` quando o caminho sai do projeto ou tem caractere que o ZIP não devolve igual. */
export function caminhoValido(caminho: string): string | null {
  const limpo = caminho.trim().replace(/^\.\//u, '').replace(/\/+$/u, '');
  if (!limpo || limpo.length > 240 || limpo.startsWith('/') || /[\\:*?"<>|\p{Cc}]/u.test(limpo)) return null;
  return limpo.split('/').every((parte) => parte.trim() && parte !== '.' && parte !== '..') ? limpo : null;
}

// ---------------------------------------------------------------------------
// Edição: cada função devolve a lista nova de blocos
// ---------------------------------------------------------------------------

const dentroDe = (caminho: string, alvo: string): boolean => caminho === alvo || caminho.startsWith(`${alvo}/`);

export function escreverArquivo<T extends BlocoDeArquivo>(blocos: readonly T[], caminho: string, texto: string): T[] {
  return blocos.map((bloco) => (
    bloco.tipo === TIPO_BLOCO.ARQUIVO && bloco.dados.caminho === caminho && bloco.dados.texto !== texto
      ? { ...bloco, dados: { ...bloco.dados, texto } } : bloco
  ));
}

/** Renomeia ou move um arquivo, ou uma pasta com tudo o que há nela. */
export function moverCaminho<T extends BlocoDeArquivo>(blocos: readonly T[], de: string, para: string): T[] {
  return blocos.map((bloco) => {
    const caminho = String(bloco.dados.caminho ?? '');
    if (!ehEstrutural(bloco) || !dentroDe(caminho, de)) return bloco;
    return { ...bloco, dados: { ...bloco.dados, caminho: para + caminho.slice(de.length) } };
  });
}

export function excluirCaminho<T extends BlocoDeArquivo>(blocos: readonly T[], caminho: string): T[] {
  return blocos.filter((bloco) => !ehEstrutural(bloco) || !dentroDe(String(bloco.dados.caminho ?? ''), caminho));
}

// ---------------------------------------------------------------------------
// ZIP ↔ blocos
// ---------------------------------------------------------------------------

/** Arquivo em Latin-1 volta em Latin-1: o preâmbulo dele declara essa codificação. */
function lerTexto(bytes: Uint8Array): { texto: string; codificacao?: string } {
  try { return { texto: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) }; }
  catch { return { texto: new TextDecoder('iso-8859-1').decode(bytes), codificacao: 'latin1' }; }
}

// O rótulo `iso-8859-1` do navegador decodifica como windows-1252: esta é a volta da faixa 0x80–0x9F.
const WINDOWS_1252 = new Map([...new TextDecoder('windows-1252').decode(Uint8Array.from({ length: 32 }, (_, i) => 128 + i))]
  .map((letra, i) => [letra, 128 + i]));

export function bytesDoTexto(texto: string, codificacao?: unknown): Uint8Array {
  if (codificacao === 'latin1') {
    const bytes = [...texto].map((letra) => WINDOWS_1252.get(letra) ?? letra.codePointAt(0)!);
    // Um caractere novo que não cabe em Latin-1 leva o arquivo para UTF-8, em vez de sumir.
    if (bytes.every((byte) => byte < 256)) return Uint8Array.from(bytes);
  }
  return new TextEncoder().encode(texto);
}

export async function nomeDoAsset(caminho: string, dados: Uint8Array): Promise<string> {
  const resumo = new Uint8Array(await crypto.subtle.digest('SHA-256', dados as BufferSource));
  const extensao = /^\.[a-z0-9]{1,8}$/u.exec(extensaoDe(caminho))?.[0] ?? '.bin';
  return `imagens/${[...resumo].map((byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 24)}${extensao}`;
}

/** Um bloco por arquivo do ZIP, mais as pastas vazias. `assets` traz os bytes que vão para o armazenamento. */
export async function blocosDosArquivos(
  entradas: ReadonlyMap<string, Uint8Array>, pastas: readonly string[], gerarId: () => string,
): Promise<{ blocos: BlocoDeArquivo[]; assets: Map<string, Uint8Array> }> {
  const blocos: BlocoDeArquivo[] = [];
  const assets = new Map<string, Uint8Array>();
  const caminhos = [...entradas.keys()].sort((a, b) => a.localeCompare(b, 'pt'));
  for (const bruta of pastas) {
    const pasta = bruta.replace(/\/+$/u, '');
    if (pasta && !caminhos.some((caminho) => dentroDe(caminho, pasta))) {
      blocos.push({ id: gerarId(), tipo: TIPO_BLOCO.PASTA, dados: { caminho: pasta } });
    }
  }
  for (const caminho of caminhos) {
    const bytes = entradas.get(caminho)!;
    let dados: Record<string, unknown>;
    if (ehArquivoDeTexto(caminho)) dados = { caminho, ...lerTexto(bytes) };
    else {
      const asset = await nomeDoAsset(caminho, bytes);
      assets.set(asset, bytes);
      dados = { caminho, asset };
    }
    blocos.push({ id: gerarId(), tipo: TIPO_BLOCO.ARQUIVO, dados });
  }
  return { blocos, assets };
}

/** Recompõe o ZIP. `faltando` lista os binários que o armazenamento não devolveu. */
export async function zipDoProjeto(
  blocos: readonly BlocoDeArquivo[], lerAsset: (asset: string) => Promise<Uint8Array | null>,
): Promise<{ zip: Uint8Array; faltando: string[] }> {
  const entradas: Record<string, Uint8Array> = {};
  const faltando: string[] = [];
  for (const pasta of pastasDoProjeto(blocos)) entradas[`${pasta}/`] = new Uint8Array();
  for (const { tipo, dados } of blocos) {
    if (tipo !== TIPO_BLOCO.ARQUIVO) continue;
    const caminho = String(dados.caminho);
    if (!dados.asset) { entradas[caminho] = bytesDoTexto(String(dados.texto ?? ''), dados.codificacao); continue; }
    const bytes = await lerAsset(String(dados.asset));
    if (bytes) entradas[caminho] = bytes;
    else faltando.push(caminho);
  }
  return { zip: zipSync(entradas, { level: 6 }), faltando };
}
