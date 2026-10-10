/** Seções obrigatórias do corpo; o resumo pertence às folhas de identificação. */
export const SECOES_FAPESP_BOLSAS = Object.freeze([
  'Introdução e justificativa',
  'Objetivos',
  'Plano de trabalho e cronograma de sua execução',
  'Material e métodos',
  'Forma de análise dos resultados',
]);
const SECOES_REGULAR = Object.freeze([
  'Enunciado do problema', 'Resultados esperados',
  'Desafios científicos e tecnológicos e os meios e métodos para superá-los',
  'Cronograma de execução', 'Descrição das atividades desenvolvidas pela equipe',
  'Disseminação e avaliação', 'Outros apoios',
]);
export function primeiraSecaoFapesp(perfil: string): string | null {
  return perfil === 'fapesp-bolsas' ? SECOES_FAPESP_BOLSAS[0]
    : perfil === 'fapesp-regular' ? SECOES_REGULAR[0] : null;
}
interface BlocoRoteiro { tipo: string; dados?: Record<string, unknown> }
const normalizar = (texto: unknown) => String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export function secoesFapespAusentes(perfil: string, blocos: readonly BlocoRoteiro[]): string[] {
  const roteiro = perfil === 'fapesp-bolsas' ? SECOES_FAPESP_BOLSAS : perfil === 'fapesp-regular' ? SECOES_REGULAR : [];
  const titulos = blocos.filter(b => b.tipo === 'secao' || b.tipo === 'capitulo').map(b => normalizar(b.dados?.titulo));
  return roteiro.filter(titulo => !titulos.some(existente => existente === normalizar(titulo)
    || (titulo === 'Introdução e justificativa' && existente.startsWith('introducao e justificativa,'))));
}

/** Insere antes da próxima seção do roteiro, preservando o texto já escrito. */
export function indiceDaSecaoFapesp(perfil: string, titulo: string, blocos: readonly BlocoRoteiro[]): number {
  const roteiro = perfil === 'fapesp-bolsas' ? SECOES_FAPESP_BOLSAS : SECOES_REGULAR;
  const seguintes = roteiro.slice(roteiro.indexOf(titulo) + 1).map(normalizar);
  const indice = blocos.findIndex(b => (b.tipo === 'secao' || b.tipo === 'capitulo') && seguintes.includes(normalizar(b.dados?.titulo)));
  if (indice >= 0) return indice;
  const referencias = blocos.findIndex(b => b.tipo === 'referencia');
  return referencias >= 0 ? referencias : blocos.length;
}
