/**
 * Páginas compiladas guardam cada linha numa posição fixa. Quando a pessoa edita uma delas, o
 * parágrafo inteiro volta a correr: as linhas são reunidas e o navegador as quebra na largura da
 * coluna. É uma prévia; a paginação de verdade vem ao recompilar.
 *
 * O compilador informa o parágrafo, a caixa de texto e a entrelinha (ver `backend/capture.lua`).
 * `paragrafosPelaPosicao` deduz isso das coordenadas, só para projetos compilados antes dessa informação.
 */
export interface Posicao { pagina: number; x: number; y: number; width: number; size: number; original?: string;
  par?: number; fila?: number; caixa?: [esquerda: number, direita: number, alinha: string, entrelinha: number]; hifen?: boolean }
export interface LinhaPosta { id: string; texto: string; pos: Posicao }
const editada = ({ texto, pos }: LinhaPosta): boolean => pos.original !== undefined && pos.original !== texto;
interface Segmento { y: number; x0: number; x1: number; size: number; partes: LinhaPosta[] }

export interface ParagrafoImpresso {
  pagina: number;
  /** Pedaços na ordem de leitura; `espaco` separa do anterior, `sobe` é a altura de um expoente. */
  partes: Array<{ id: string; espaco: boolean; sobe: number }>;
  /** O pedaço que dá a fonte e o corpo do parágrafo. */
  base: string;
  x: number; y: number; largura: number; recuo: number; entrelinha: number; linhas: number;
  alinhamento: 'left' | 'justify' | 'center' | 'right';
}

const fim = ({ pos }: LinhaPosta): number => pos.x + pos.width;
const MARCADOR_DE_ITEM = /^\s*(?:[•·∙▪◦–—∗*-]|\(?[\p{L}\d]{1,3}[.)])(?:\s|$)/u;

/** Junta os pedaços em linhas e as separa por coluna: texto, nota lateral, células. */
function segmentosDaPagina(linhas: readonly LinhaPosta[]): Segmento[] {
  const fileiras: Array<{ y: number; size: number; partes: LinhaPosta[] }> = [];
  for (const linha of [...linhas].sort((a, b) => b.pos.size - a.pos.size)) {
    const { x, y, size } = linha.pos;
    const vizinha = fileiras.find((f) => Math.abs(f.y - y) <= 1 && size > f.size * 0.6)
      // Expoente ou índice: menor, fora da linha de base e encostado em outro pedaço.
      ?? fileiras.find((f) => size < f.size * 0.85 && Math.abs(f.y - y) <= f.size * 0.5
        && f.partes.some((p) => Math.min(Math.abs(x - fim(p)), Math.abs(p.pos.x - fim(linha))) < f.size * 0.45));
    if (vizinha) vizinha.partes.push(linha);
    else fileiras.push({ y, size, partes: [linha] });
  }
  return fileiras.flatMap(({ y, partes }) => {
    const saida: Segmento[] = [];
    for (const parte of partes.sort((a, b) => a.pos.x - b.pos.x)) {
      const atual = saida.at(-1);
      if (atual && parte.pos.x - atual.x1 <= atual.size * 1.5) {
        atual.partes.push(parte);
        atual.x1 = Math.max(atual.x1, fim(parte));
        atual.size = Math.max(atual.size, parte.pos.size);
      } else {
        saida.push({ y, x0: parte.pos.x, x1: fim(parte), size: parte.pos.size, partes: [parte] });
      }
    }
    return saida;
  }).sort((a, b) => a.y - b.y || a.x0 - b.x0);
}

const mesmoCorpo = (a: Segmento, b: Segmento): boolean => Math.abs(a.size - b.size) < 0.6;
const maisComum = (valores: readonly number[]): number | undefined => {
  const vezes = new Map<number, number>();
  for (const v of valores) vezes.set(v, (vezes.get(v) ?? 0) + 1);
  return [...vezes].sort((a, b) => b[1] - a[1])[0]?.[0];
};

/** Borda direita típica: com texto desalinhado e páginas em largura total no mesmo livro, a linha mais larga engana. */
function bordaTipica(segmentos: readonly Segmento[], minimo: number): number {
  const bordas = segmentos.map((o) => o.x1).sort((a, b) => a - b);
  const faixa = (segmentos[0]?.size ?? 10) * 3;
  let melhor = 0;
  let borda = minimo;
  for (let i = 0, de = 0; i < bordas.length; i += 1) {
    while (bordas[i] - bordas[de] > faixa) de += 1;
    if (i - de + 1 >= melhor) { melhor = i - de + 1; borda = bordas[i]; }
  }
  return Math.max(borda, minimo);
}

const ALINHAMENTO = { l: 'left', c: 'center', r: 'right', j: 'justify' } as const;

export function paragrafosEditados(linhas: readonly LinhaPosta[]): ParagrafoImpresso[] {
  if (!linhas.some(editada)) return [];
  return linhas.some(({ pos }) => pos.par) ? paragrafosDoCompilador(linhas) : paragrafosPelaPosicao(linhas);
}

function paragrafosDoCompilador(linhas: readonly LinhaPosta[]): ParagrafoImpresso[] {
  const grupos = new Map<string, LinhaPosta[]>();
  for (const linha of linhas) {
    const { pagina, par } = linha.pos;
    const chave = `${pagina}|${par ?? linha.id}`;
    const grupo = grupos.get(chave);
    if (grupo) grupo.push(linha); else grupos.set(chave, [linha]);
  }
  return [...grupos.values()].filter((grupo) => grupo.some(editada)).flatMap((grupo) => {
    const filas = [...Map.groupBy(grupo, ({ pos }) => pos.fila ?? 0)].sort((a, b) => a[0] - b[0]).map(([, partes]) => {
      const maior = partes.reduce((a, b) => (b.pos.size > a.pos.size ? b : a));
      return { partes: partes.sort((a, b) => a.pos.x - b.pos.x), y: maior.pos.y, size: maior.pos.size, caixa: maior.pos.caixa };
    });
    // O parágrafo que continua no alto da outra coluna são dois pedaços na página.
    const pedacos: Array<typeof filas> = [];
    for (const fila of filas) {
      const atual = pedacos.at(-1);
      if (atual && fila.y > atual.at(-1)!.y) atual.push(fila); else pedacos.push([fila]);
    }
    return pedacos.filter((p) => p.some(({ partes }) => partes.some(editada))).map((pedaco): ParagrafoImpresso => {
      const [primeira] = pedaco;
      const { pagina } = primeira.partes[0].pos;
      // Texto numa caixa que não quebra (\\hbox, célula simples): no LaTeX ele também só cresce para a direita.
      const [x, direita, alinha, entrelinha] = (pedaco[1] ?? primeira).caixa ?? [primeira.partes[0].pos.x, Infinity, 'l', primeira.size * 1.2];
      const alinhamento = ALINHAMENTO[alinha as keyof typeof ALINHAMENTO] ?? 'left';
      const passos = pedaco.slice(1).map((fila, i) => fila.y - pedaco[i].y);
      return {
        pagina, partes: partesDasFilas(pedaco), base: pecaDeBase(primeira.partes), x, y: primeira.y,
        largura: Math.min(direita - x, 4000), recuo: alinha === 'l' || alinha === 'j' ? primeira.partes[0].pos.x - x : 0,
        entrelinha: maisComum(passos.map((p) => Math.round(p * 100) / 100)) ?? Math.max(entrelinha, primeira.size), linhas: pedaco.length, alinhamento,
      };
    });
  });
}

const pecaDeBase = (partes: readonly LinhaPosta[]): string =>
  [...partes].sort((a, b) => b.pos.size - a.pos.size || b.pos.width - a.pos.width)[0].id;

function partesDasFilas(filas: ReadonlyArray<{ partes: LinhaPosta[]; y: number; size: number }>): ParagrafoImpresso['partes'] {
  return filas.flatMap((fila, n) => fila.partes.map((parte, i) => {
    const anterior = i ? fila.partes[i - 1] : filas[n - 1]?.partes.at(-1);
    return {
      id: parte.id,
      espaco: !!anterior && (i ? parte.pos.x - fim(anterior) > fila.size * 0.15 : !anterior.pos.hifen && !/-\s*$/u.test(anterior.texto)),
      sobe: Math.abs(fila.y - parte.pos.y) > 1 ? fila.y - parte.pos.y : 0,
    };
  }));
}

function paragrafosPelaPosicao(linhas: readonly LinhaPosta[]): ParagrafoImpresso[] {
  const porPagina = new Map<number, LinhaPosta[]>();
  for (const linha of linhas) {
    const pagina = porPagina.get(linha.pos.pagina);
    if (pagina) pagina.push(linha); else porPagina.set(linha.pos.pagina, [linha]);
  }
  const paginas = new Map([...porPagina].map(([n, ls]) => [n, segmentosDaPagina(ls)]));
  const todos = [...paginas.values()].flat();
  const recuada = (s: Segmento, margem: number): boolean => s.x0 > margem + s.size * 0.5;
  const saida: ParagrafoImpresso[] = [];
  const feitas = new Set<string>();

  for (const [pagina, segmentos] of paginas) {
    for (const s of segmentos) {
      if (!s.partes.some((p) => editada(p) && !feitas.has(p.id))) continue;
      const iguais = todos.filter((o) => mesmoCorpo(o, s));
      // A margem da coluna é a posição de partida mais comum entre a da linha e um recuo à esquerda dela.
      const margem = maisComum(iguais.filter((o) => o.x0 <= s.x0 + 1 && s.x0 - o.x0 <= s.size * 2.5).map((o) => Math.round(o.x0))) ?? s.x0;
      const naMargem = iguais.filter((o) => Math.abs(o.x0 - margem) <= 1);
      const entrelinha = maisComum(iguais.flatMap((o, i) => {
        const gap = (iguais[i + 1]?.y ?? 0) - o.y;
        return gap > o.size * 0.9 && gap < o.size * 1.55 ? [Math.round(gap * 10) / 10] : [];
      })) ?? s.size * 1.25;

      const coluna = segmentos.filter((o) => mesmoCorpo(o, s) && o.x0 < Math.max(s.x1, margem + s.size * 8) && o.x1 > margem);
      const segue = (a: Segmento, b: Segmento): boolean => Math.abs(b.y - a.y - entrelinha) <= 1
        && (!recuada(b, margem) || (MARCADOR_DE_ITEM.test(a.partes[0].texto) && b.x0 > a.x0)) && !MARCADOR_DE_ITEM.test(b.partes[0].texto);
      let de = coluna.indexOf(s);
      let ate = de;
      while (de > 0 && segue(coluna[de - 1], coluna[de])) de -= 1;
      while (ate + 1 < coluna.length && segue(coluna[ate], coluna[ate + 1])) ate += 1;
      const fileiras = coluna.slice(de, ate + 1);

      const corpo = segmentos.filter((o) => Math.abs(o.x0 - (maisComum(segmentos.map((z) => Math.round(z.x0))) ?? o.x0)) <= 1);
      const bordaDaPagina = bordaTipica(todos.filter((o) => Math.abs(o.x0 - (corpo[0]?.x0 ?? 0)) <= 1), s.x1);
      const centro = (s.x0 + s.x1) / 2;
      // Centralizada: sozinha, fora da margem, com o mesmo centro de uma vizinha de outra largura.
      const centrada = fileiras.length === 1 && naMargem.length < 3
        && segmentos.some((o) => o !== s && Math.abs((o.x0 + o.x1) / 2 - centro) <= 1 && Math.abs(o.x0 - s.x0) > 2);
      const x0 = fileiras[1]?.x0 ?? Math.min(margem, s.x0);
      let x = x0;
      const maior = Math.max(...fileiras.map((f) => f.x1));
      // Nunca por cima do que está à direita na página: nota lateral, outra coluna, outra célula.
      const vizinho = Math.min(Infinity, ...segmentos.filter((o) => o.x0 > maior).map((o) => o.x0 - s.size * 0.5));
      let direita = Math.max(maior, Math.min(vizinho, naMargem.length >= 3 ? bordaTipica(naMargem, maior) : bordaDaPagina));
      if (centrada) {
        const esquerda = Math.min(corpo[0]?.x0 ?? s.x0, s.x0);
        const meia = Math.max((s.x1 - s.x0) / 2, Math.min(centro - esquerda, Math.max(bordaDaPagina, s.x1) - centro));
        x = centro - meia;
        direita = centro + meia;
      }
      const cheias = fileiras.slice(0, -1);
      const partes = partesDasFilas(fileiras);
      for (const { id } of partes) feitas.add(id);
      saida.push({
        pagina, partes, base: pecaDeBase(fileiras[0].partes),
        x, y: fileiras[0].y, largura: direita - x, recuo: centrada ? 0 : fileiras[0].x0 - x, entrelinha, linhas: fileiras.length,
        alinhamento: centrada ? 'center' : cheias.length > 1 && cheias.every((f) => Math.abs(f.x1 - direita) <= 1.5) ? 'justify' : 'left',
      });
    }
  }
  return saida;
}
