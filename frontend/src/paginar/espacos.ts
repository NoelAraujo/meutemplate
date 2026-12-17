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

const _espacosCache = new Map<string, any>();

export function espacosDe(registry: any, composicao = 'duas-colunas', perfil = ''): any {
  const chave = `${composicao}|${perfil === 'tg-ita' || perfil === 'tese-ita' ? 'ita' : ''}`;
  if (!_espacosCache.has(chave)) {
    const tabela: any = {};
    for (const [tipo, def] of Object.entries(registry)) {
      tabela[tipo] = { ...((def as any).espacos || { antes: 0, depois: 0 }), precisaDepois: (def as any).precisaDepois || 0 };
    }
    const ita = perfil === 'tg-ita' || perfil === 'tese-ita';
    const troca = composicao === 'uma-coluna' || composicao === 'poster' ? (ita ? ESPACOS_ITA : ESPACOS_ACADEMICO) : null;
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
