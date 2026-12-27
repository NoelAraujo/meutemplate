// filepath: web/src/paginar/espacos.ts
// ============================================================================
// ESPAÇOS — o vão entre dois blocos e o `\needspace` de cada tipo.
//
// A tabela de espaços vive no registry (uma verdade só); este acessador evita
// repetir a montagem dela em cada chamada de `distribuir`. São DUAS tabelas (o
// livro e o acadêmico — ver `perfis/espacos-academico.mts`), uma por composição.
// `vao` é a regra do `\addvspace`: o vão entre dois blocos é o MAIOR dos dois.
// ============================================================================

import { ESPACOS_ACADEMICO, ESPACOS_ITA } from '../perfis/espacos-academico.mts';

/** Vãos do Livro Editorial, em pt, medidos no modelo impresso. */
const espacosEditoriais = (paragrafo: number, antes: number, depois: number): Record<string, object> => ({
  paragrafo: { antes: 0, depois: paragrafo },
  secao: { antes, depois, precisaDepois: 3 },
  subsecao: { antes, depois, precisaDepois: 3 },
  citacao: { antes: 5, depois: 5 },
  figura: { antes: 6, depois: 8.5 },
  editorial: { antes: 7, depois: 7 },
});
const EDITORIAL: Record<string, Record<string, object>> = {
  'rose-editorial-a4': espacosEditoriais(3.5, 7, 3),
  'rose-editorial-14x21': espacosEditoriais(4, 8, 4),
};

const _espacosCache = new Map<string, any>();

export function espacosDe(registry: any, composicao = 'duas-colunas', perfil = ''): any {
  const chave = `${composicao}|${perfil === 'tg-ita' || perfil === 'tese-ita' ? 'ita' : EDITORIAL[perfil] ? perfil : ''}`;
  if (!_espacosCache.has(chave)) {
    const tabela: any = {};
    for (const [tipo, def] of Object.entries(registry)) {
      tabela[tipo] = { ...((def as any).espacos || { antes: 0, depois: 0 }), precisaDepois: (def as any).precisaDepois || 0 };
    }
    const ita = perfil === 'tg-ita' || perfil === 'tese-ita';
    const troca = EDITORIAL[perfil]
      ?? (composicao === 'uma-coluna' || composicao === 'poster' ? (ita ? ESPACOS_ITA : ESPACOS_ACADEMICO) : null);
    if (EDITORIAL[perfil]) tabela.editorial = { antes: 0, depois: 0, precisaDepois: 0 };
    for (const [tipo, vao] of Object.entries(troca || {})) {
      // Só troca o vão; `precisaDepois` (o `\needspace` do bloco) continua o do
      // registry — ele é do TIPO de bloco, não da composição.
      if (tabela[tipo]) tabela[tipo] = { ...tabela[tipo], ...vao };
    }
    if (composicao === 'poster' && tabela.paragrafo) {
      tabela.paragrafo = { ...tabela.paragrafo, depois: 7 * 72 / 25.4 };
    }
    _espacosCache.set(chave, tabela);
  }
  return _espacosCache.get(chave);
}

export function limparEspacos(): void { _espacosCache.clear(); }

export const vao = (espacos: any, de: string, para: string): number => Math.max(espacos[de]?.depois ?? 0, espacos[para]?.antes ?? 0);

/** As partes de um mesmo quadro (oração, destaque corrido) encostam uma na outra. */
export function vaoEntre(espacos: any, de: { tipo?: string; editorial?: any }, para: { tipo?: string; editorial?: any }): number {
  const a = de.editorial?.papel;
  const b = para.editorial?.papel;
  const mesmaCaixa = (b === 'oracao' && (a === 'oracao' || a === 'titulo-oracao'))
    || (a === 'destaque' && b === 'destaque' && de.editorial.quadro === para.editorial.quadro);
  return mesmaCaixa ? 0 : vao(espacos, de.tipo ?? '', para.tipo ?? '');
}
