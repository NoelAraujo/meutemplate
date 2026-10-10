import { CATALOGO } from '../blocks/catalogo.mts';
import { abrir } from '../projeto.mts';
import { extrair, type ProblemaExtracao } from './extrair.mts';
import { normalizar, temBarrasLatexPerdidas, type ContextoNormalizacao, type ProblemaNormalizacao } from './normalizar.mts';

export type DecisaoRecarga =
  | { tipo: 'direto'; doc: NonNullable<ReturnType<typeof abrir>['doc']>; migracoes: string[]; avisos: ReturnType<typeof abrir>['avisos'] }
  | { tipo: 'reparo'; blocos: ReturnType<typeof normalizar>['blocos']; reparos: ProblemaNormalizacao[]; avisos: ReturnType<typeof normalizar>['avisos']; erros: ProblemaNormalizacao[] }
  | { tipo: 'falha'; problemas: Array<ProblemaExtracao | ProblemaNormalizacao>; errosEstritos: string[] };

/**
 * O template declarado no cabeçalho (primeira linha) de um projeto.ndjson, ou
 * null se a linha não for um cabeçalho legível. Quem ABRE outro projeto usa
 * este, e não o da tela: o template da tela só vale para recarregar o MESMO
 * projeto (aí uma troca feita fora do editor passa pela revisão).
 */
export function perfilDoArquivo(texto: string): string | null {
  const primeira = String(texto).split(/\r?\n/u).find((linha) => linha.trim());
  if (!primeira) return null;
  try {
    const id = (JSON.parse(primeira) as { p?: { id?: unknown } } | null)?.p?.id;
    return typeof id === 'string' && id ? id : null;
  } catch {
    return null;
  }
}

/** Abre NDJSON válido diretamente; se falhar, propõe uma reparação sem tocar no estado atual. */
export function decidirRecarga(textoDoDisco: string, contexto: ContextoNormalizacao): DecisaoRecarga {
  const registry = Object.fromEntries(CATALOGO.map(({ tipo, defaults }) => [tipo, { defaults }]));
  const estrito = abrir(textoDoDisco, registry);
  // Um arquivo pode abrir e ainda assim ter fórmulas estragadas: "\\frac" escrito
  // à mão no JSON vira um caractere de controle. Esse vai para a revisão, onde o
  // normalizar devolve a barra — abrir direto mostraria a fórmula quebrada.
  if (estrito.ok && estrito.doc && estrito.doc.estilo?.id === contexto.perfil
    && !temBarrasLatexPerdidas(estrito.doc.blocks)) {
    return { tipo: 'direto', doc: estrito.doc, migracoes: estrito.migracoes, avisos: estrito.avisos };
  }

  const extraido = extrair(textoDoDisco);
  // Não recuperar um prefixo válido descartando blocos corrompidos, nem gerar
  // novos IDs para ocultar duplicatas de um projeto canônico.
  if (!estrito.ok && estrito.erros.some((erro) => /JSON inválido|id duplicado|tipo desconhecido|dados.*inválido|campos obrigatórios ausentes/.test(erro))) {
    return { tipo: 'falha', problemas: extraido.problemas, errosEstritos: estrito.erros };
  }

  const normalizado = normalizar(extraido, contexto);
  const problemas = [...extraido.problemas, ...normalizado.erros];
  // Um prefixo válido de um arquivo truncado não é projeto recuperável: aplicar
  // essa resposta descartaria silenciosamente o restante do documento.
  if (extraido.problemas.some(({ codigo }) => codigo === 'cortada') || !normalizado.blocos.length) {
    return { tipo: 'falha', problemas, errosEstritos: estrito.erros };
  }
  return {
    tipo: 'reparo', blocos: normalizado.blocos, reparos: normalizado.reparos,
    avisos: normalizado.avisos, erros: normalizado.erros,
  };
}
