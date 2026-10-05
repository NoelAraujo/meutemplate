import { CATALOGO } from '../blocks/catalogo.mts';
import { abrir } from '../projeto.mts';
import { extrair, type ProblemaExtracao } from './extrair.mts';
import { normalizar, type ContextoNormalizacao, type ProblemaNormalizacao } from './normalizar.mts';

export type DecisaoRecarga =
  | { tipo: 'direto'; doc: NonNullable<ReturnType<typeof abrir>['doc']>; migracoes: string[] }
  | { tipo: 'reparo'; blocos: ReturnType<typeof normalizar>['blocos']; reparos: ProblemaNormalizacao[]; avisos: ReturnType<typeof normalizar>['avisos']; erros: ProblemaNormalizacao[] }
  | { tipo: 'falha'; problemas: Array<ProblemaExtracao | ProblemaNormalizacao>; errosEstritos: string[] };

/** Abre NDJSON válido diretamente; se falhar, propõe uma reparação sem tocar no estado atual. */
export function decidirRecarga(textoDoDisco: string, contexto: ContextoNormalizacao): DecisaoRecarga {
  const registry = Object.fromEntries(CATALOGO.map(({ tipo, defaults }) => [tipo, { defaults }]));
  const estrito = abrir(textoDoDisco, registry);
  if (estrito.ok && estrito.doc && estrito.doc.estilo?.id === contexto.perfil) {
    return { tipo: 'direto', doc: estrito.doc, migracoes: estrito.migracoes };
  }

  const extraido = extrair(textoDoDisco);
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
