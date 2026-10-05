import { CATALOGO } from '../blocks/catalogo.mts';
import { validar as validarProjeto } from '../projeto.mts';

/** Substitui uma faixa contígua do documento sem tocar nos blocos externos. */
export interface BlocoAplicavel {
  id: string;
  tipo: string;
  dados: Record<string, unknown>;
  coluna?: string;
}

export interface ExportacaoPendente {
  ids: readonly string[];
  assinatura: string;
}

export interface ResultadoValidacao {
  ok: boolean;
  erros?: readonly string[];
}

export interface OpcoesAplicacao<T extends BlocoAplicavel> {
  /** Adaptador para `validar()` do projeto; recebe o documento já composto. */
  validar?: (blocos: readonly T[]) => ResultadoValidacao;
}

/**
 * Instala a resposta no lugar do trecho exportado. Lança erro se a seleção
 * mudou, deixou de existir ou se um id novo colidir com bloco externo.
 */
export function aplicar<T extends BlocoAplicavel>(
  blocosDoDocumento: readonly T[],
  idsDoTrecho: readonly string[],
  novos: readonly T[],
  opcoes: OpcoesAplicacao<T> = {},
): T[] {
  if (idsDoTrecho.length === 0) throw new Error('O trecho a substituir está vazio ou não foi informado.');
  if (new Set(idsDoTrecho).size !== idsDoTrecho.length) throw new Error('O trecho contém ids repetidos.');

  const indices = idsDoTrecho.map((id) => blocosDoDocumento.findIndex((bloco) => bloco.id === id));
  if (indices.some((indice) => indice < 0)) throw new Error('O trecho já não existe no documento.');
  const inicio = indices[0];
  if (indices.some((indice, offset) => indice !== inicio + offset)) {
    throw new Error('Os blocos do trecho já não são contíguos ou mudaram de ordem.');
  }

  const idsExternos = new Set(blocosDoDocumento
    .filter((_bloco, indice) => indice < inicio || indice >= inicio + idsDoTrecho.length)
    .map((bloco) => bloco.id));
  const idsNovos = new Set<string>();
  for (const bloco of novos) {
    if (!bloco.id || idsNovos.has(bloco.id)) throw new Error(`A resposta contém id vazio ou repetido: ${bloco.id || '(vazio)'}.`);
    if (idsExternos.has(bloco.id)) throw new Error(`O id ${bloco.id} já pertence a um bloco fora do trecho.`);
    idsNovos.add(bloco.id);
  }

  const resultado = [
    ...blocosDoDocumento.slice(0, inicio),
    ...novos,
    ...blocosDoDocumento.slice(inicio + idsDoTrecho.length),
  ];
  const registro = Object.fromEntries(CATALOGO.map(({ tipo, defaults }) => [tipo, { defaults }]));
  const validacao = opcoes.validar
    ? opcoes.validar(resultado)
    : validarProjeto({ blocks: resultado }, registro);
  if (!validacao.ok) {
    throw new Error(`O documento resultante não passou na validação: ${(validacao.erros ?? []).join('; ')}`);
  }
  return resultado;
}

/** SHA-256 do NDJSON canônico do trecho, estável quanto à ordem das chaves. */
export async function assinaturaDoTrecho(blocos: readonly BlocoAplicavel[]): Promise<string> {
  const ndjson = blocos.map((bloco) => JSON.stringify(ordenarChaves(bloco))).join('\n');
  const bytes = new TextEncoder().encode(ndjson);
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Informa se a seleção exportada foi editada, movida ou removida desde então. */
export async function trechoMudou(
  blocosDoDocumento: readonly BlocoAplicavel[],
  pendente: ExportacaoPendente,
): Promise<boolean> {
  if (!pendente.ids.length || new Set(pendente.ids).size !== pendente.ids.length) return true;
  const indices = pendente.ids.map((id) => blocosDoDocumento.findIndex((bloco) => bloco.id === id));
  if (indices.some((indice) => indice < 0)) return true;
  const inicio = indices[0];
  if (indices.some((indice, offset) => indice !== inicio + offset)) return true;
  const atuais = blocosDoDocumento.slice(inicio, inicio + pendente.ids.length);
  return (await assinaturaDoTrecho(atuais)) !== pendente.assinatura;
}

function ordenarChaves(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(ordenarChaves);
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.entries(valor)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([chave, item]) => [chave, ordenarChaves(item)]));
  }
  return valor;
}
