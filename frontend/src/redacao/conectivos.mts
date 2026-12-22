export type CategoriaConectivo =
  | 'adicao' | 'contraste' | 'causa' | 'consequencia' | 'conclusao'
  | 'exemplificacao' | 'explicacao' | 'tempo' | 'finalidade' | 'condicao' | 'enfase';

export const CATEGORIAS_CONECTIVOS: Record<CategoriaConectivo, { nome: string; conectivos: readonly string[] }> = {
  adicao: { nome: 'Adição', conectivos: ['além disso', 'ademais', 'outrossim', 'bem como', 'do mesmo modo', 'da mesma forma', 'somado a isso', 'igualmente'] },
  contraste: { nome: 'Contraste', conectivos: ['no entanto', 'entretanto', 'todavia', 'contudo', 'porém', 'por outro lado', 'em contrapartida', 'ao passo que', 'não obstante'] },
  causa: { nome: 'Causa', conectivos: ['uma vez que', 'visto que', 'dado que', 'já que', 'porque', 'em razão de', 'devido a', 'haja vista'] },
  consequencia: { nome: 'Consequência', conectivos: ['portanto', 'logo', 'por conseguinte', 'consequentemente', 'dessa forma', 'por isso', 'assim', 'de modo que'] },
  conclusao: { nome: 'Conclusão', conectivos: ['em suma', 'em síntese', 'em conclusão', 'por fim', 'diante do exposto', 'conclui-se que', 'enfim', 'finalmente'] },
  exemplificacao: { nome: 'Exemplificação', conectivos: ['por exemplo', 'a título de exemplo', 'como ilustração', 'a saber', 'tal como', 'isto é'] },
  explicacao: { nome: 'Explicação', conectivos: ['ou seja', 'isto é', 'em outras palavras', 'vale dizer', 'a saber', 'quer dizer'] },
  tempo: { nome: 'Tempo', conectivos: ['inicialmente', 'em seguida', 'posteriormente', 'subsequentemente', 'a seguir', 'anteriormente', 'simultaneamente'] },
  finalidade: { nome: 'Finalidade', conectivos: ['a fim de', 'com o objetivo de', 'para que', 'com a finalidade de', 'de modo a'] },
  condicao: { nome: 'Condição', conectivos: ['caso', 'desde que', 'a menos que', 'contanto que', 'se', 'na hipótese de'] },
  enfase: { nome: 'Ênfase', conectivos: ['sobretudo', 'principalmente', 'em especial', 'note-se que', 'cabe ressaltar que', 'vale destacar que'] },
};

export interface ConectivoEncontrado { conectivo: string; categoria: CategoriaConectivo; inicio: number; fim: number }

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');

/** Conectivos usados no texto (multi-palavra primeiro; `se`/`logo`/`assim` só no início de frase). */
export function detectarConectivos(texto: string): ConectivoEncontrado[] {
  const out: ConectivoEncontrado[] = [];
  for (const [cat, { conectivos }] of Object.entries(CATEGORIAS_CONECTIVOS) as Array<[CategoriaConectivo, { conectivos: readonly string[] }]>) {
    for (const c of conectivos) {
      const curto = !c.includes(' ');
      const pre = curto ? '(?:^|[.!?]\\s+|\\n\\s*)' : '(?<![\\p{L}])';
      const re = new RegExp(`(${pre})(${esc(c)})(?![\\p{L}])`, 'giu');
      for (const m of texto.matchAll(re)) {
        const ini = m.index! + m[1].length;
        out.push({ conectivo: c, categoria: cat, inicio: ini, fim: ini + m[2].length });
      }
    }
  }
  return out.sort((a, b) => a.inicio - b.inicio);
}

/** Sugestões de uma categoria, sem os já usados (comparação sem caixa). */
export function sugerirConectivos(categoria: CategoriaConectivo, opc: { usados?: readonly string[]; limite?: number } = {}): string[] {
  const usados = new Set((opc.usados ?? []).map((u) => u.toLowerCase()));
  return CATEGORIAS_CONECTIVOS[categoria].conectivos.filter((c) => !usados.has(c)).slice(0, opc.limite ?? 5);
}

/** Conectivos repetidos (2+ usos) no texto, cada um com alternativas da mesma categoria. */
export function sugerirTrocas(texto: string, limite = 4): Array<{ conectivo: string; categoria: CategoriaConectivo; vezes: number; posicoes: Array<{ inicio: number; fim: number }>; alternativas: string[] }> {
  const por = new Map<string, ConectivoEncontrado[]>();
  for (const e of detectarConectivos(texto)) (por.get(`${e.categoria}|${e.conectivo}`) ?? por.set(`${e.categoria}|${e.conectivo}`, []).get(`${e.categoria}|${e.conectivo}`)!).push(e);
  const usados = [...new Set(detectarConectivos(texto).map((e) => e.conectivo))];
  return [...por.values()].filter((l) => l.length >= 2).map((l) => ({
    conectivo: l[0].conectivo, categoria: l[0].categoria, vezes: l.length,
    posicoes: l.map((e) => ({ inicio: e.inicio, fim: e.fim })),
    alternativas: sugerirConectivos(l[0].categoria, { usados, limite }),
  }));
}
