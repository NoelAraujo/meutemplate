// Guia de inserção da bancada. Os controles ficam fora de #paginas para não
// alterar as medidas do papel nem aparecer no PDF.
import { blocks } from '../blocks/registry.ts';
import { paraMarcacao } from '../editar.ts';
import type { MapaNotas } from '../editar.ts';
import { registrarDiagnostico } from '../diagnostico.mts';

const TIPOS_RAPIDOS = ['paragrafo', 'secao', 'subsecao', 'subsubsecao', 'codigo', 'equacao', 'figura', 'nota-lateral'];

/** O bloco como a bancada o vê: id e tipo bastam. */
export interface BlocoDaBancada {
  id: string;
  tipo: string;
}

/** O ponto de corte de um parágrafo para inserir outro bloco. */
export interface DivisaDeParagrafo {
  id: string;
  corte?: number;
  parte?: number;
  offsetTexto?: number;
}

/** Coordenadas no papel, sem o zoom da bancada. */
export interface PosicaoDePoster {
  pagina: number;
  coluna: number;
  topo: number;
}

/** Onde um elemento pré-textual aceita inserção (campo/grupo do formulário). */
export interface DestinoPosTextual {
  id: string;
  campo: string;
  grupo?: string;
  letra?: string;
  tipoElemento?: string;
}

/**
 * Uma borda de inserção achada na coluna sob o ponteiro.
 *
 * Os campos do alvo (`ancora`, `corte`, `partes`, `divisao`, `posTextual`,
 * `pagina`) só existem quando a borda veio de um bloco; o destino de uma
 * região vazia devolve apenas posição e tamanho.
 */
export interface BordaDeInsercao {
  y: number;
  indice: number;
  x?: number;
  largura?: number;
  ancora?: string;
  pagina?: string;
  corte?: number;
  partes?: number;
  divisao?: DivisaDeParagrafo | null;
  posTextual?: DestinoPosTextual | null;
  distancia?: number;
  apenasNota?: boolean;
  posicaoPoster?: PosicaoDePoster;
}

/** O destino devolvido pela paleta: onde inserir e o que cortar. */
export interface DestinoDaPaleta {
  indice: number;
  divisao: DivisaDeParagrafo | null;
  ancora?: string;
  posTextual?: DestinoPosTextual | null;
}

interface CaixaDeColuna {
  indice: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  origem: number;
  passo: number;
  quantidade: number;
}

/** A coluna visual criada por CSS multicolunas, como as do pôster. */
function colunaMulticolunasSobPonteiro(fluxo: HTMLElement, x: number, y: number): CaixaDeColuna | null {
  const retangulo = fluxo.getBoundingClientRect();
  const estilo = getComputedStyle(fluxo);
  const quantidade = Number.parseInt(estilo.columnCount, 10);
  if (quantidade < 2 || retangulo.width <= 0 || x < retangulo.left || x > retangulo.right
      || y < retangulo.top || y > retangulo.bottom) return null;

  // O papel usa zoom por transform: as medidas CSS precisam da mesma escala
  // das coordenadas do ponteiro e dos retângulos dos blocos.
  const escala = fluxo.offsetWidth ? retangulo.width / fluxo.offsetWidth : 1;
  const espacamento = Math.max(0, (Number.parseFloat(estilo.columnGap) || 0) * escala);
  const larguraConfigurada = Number.parseFloat(estilo.columnWidth);
  const largura = estilo.columnWidth === 'auto' || !Number.isFinite(larguraConfigurada)
    ? (retangulo.width - espacamento * (quantidade - 1)) / quantidade
    : larguraConfigurada * escala;
  if (largura <= 0) return null;

  const larguraTotal = quantidade * largura + (quantidade - 1) * espacamento;
  const esquerdaInicial = retangulo.left + Math.max(0, (retangulo.width - larguraTotal) / 2);
  const passo = largura + espacamento;
  const indice = Math.max(0, Math.min(quantidade - 1,
    Math.round((x - esquerdaInicial - largura / 2) / passo)));
  const left = esquerdaInicial + indice * passo;
  return {
    indice: indice + 1,
    left,
    right: left + largura,
    top: retangulo.top,
    bottom: retangulo.bottom,
    width: largura,
    origem: esquerdaInicial,
    passo,
    quantidade,
  };
}

function retangulosNaColuna(elemento: HTMLElement, coluna: CaixaDeColuna): DOMRect[] {
  return [...elemento.getClientRects()].filter((retangulo) => retangulo.width > 0 && retangulo.height > 0
    && retangulo.right > coluna.left && retangulo.left < coluna.right);
}

function colunasDoElemento(elemento: HTMLElement, coluna: CaixaDeColuna): number[] {
  const retangulos = [...elemento.getClientRects()].filter((retangulo) => retangulo.width > 0 && retangulo.height > 0);
  return [...new Set(retangulos.map((retangulo) => Math.max(1, Math.min(coluna.quantidade,
    Math.round((retangulo.left - coluna.origem - coluna.width / 2) / coluna.passo) + 1))))];
}

function posicaoDeTextoSobPonteiro(elemento: HTMLElement, x: number, y: number): { offset: number; total: number } | null {
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  let range = doc.caretRangeFromPoint?.(x, y) ?? null;
  if (!range && doc.caretPositionFromPoint) {
    const posicao = doc.caretPositionFromPoint(x, y);
    if (posicao) {
      range = document.createRange();
      range.setStart(posicao.offsetNode, posicao.offset);
      range.collapse(true);
    }
  }
  if (!range || (range.startContainer !== elemento && !elemento.contains(range.startContainer))) return null;
  const noElemento = range.startContainer.nodeType === Node.ELEMENT_NODE
    ? range.startContainer as Element : range.startContainer.parentElement;
  if (noElemento?.closest('[data-tex], [data-cite], [data-ref], .fnmark, [contenteditable="false"]')) return null;
  const antes = document.createRange();
  antes.selectNodeContents(elemento);
  try { antes.setEnd(range.startContainer, range.startOffset); }
  catch { return null; }
  return {
    offset: antes.cloneContents().textContent?.length ?? 0,
    total: elemento.textContent?.length ?? 0,
  };
}

function limiteDeTexto(elemento: HTMLElement, offset: number): { node: Node; offset: number } | null {
  const walker = document.createTreeWalker(elemento, NodeFilter.SHOW_TEXT);
  let restante = Math.max(0, offset);
  let no: Node | null;
  while ((no = walker.nextNode())) {
    const tamanho = no.textContent?.length ?? 0;
    if (restante <= tamanho) return { node: no, offset: restante };
    restante -= tamanho;
  }
  return offset === 0 ? { node: elemento, offset: 0 } : null;
}

/** A seleção só determina a inserção enquanto seu trecho continua visível. */
export function destinoDaPaleta({ paginas, area, blocos, selecao }: {
  paginas: HTMLElement;
  area: HTMLElement;
  blocos: BlocoDaBancada[];
  selecao?: string | null;
}): DestinoDaPaleta {
  const vista = area.getBoundingClientRect();
  const centro = vista.top + vista.height / 2;
  const indices = new Map(blocos.map((bloco, indice) => [bloco.id, indice]));
  const elementos = [...paginas.querySelectorAll<HTMLElement>('[data-id][data-nome]')]
    .filter((el) => indices.has(el.dataset.posTextualBloco || el.dataset.id || '') && !el.parentElement?.closest('[data-id]'));
  const visiveis = elementos.filter((el) => {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.bottom > vista.top && r.top < vista.bottom;
  });
  const distancia = (el: Element): number => {
    const r = el.getBoundingClientRect();
    return Math.abs((Math.max(r.top, vista.top) + Math.min(r.bottom, vista.bottom)) / 2 - centro);
  };
  visiveis.sort((a, b) => distancia(a) - distancia(b));
  const selecionado = visiveis.find((el) => el.dataset.id === selecao);
  // Sem seleção visível, insere antes do trecho que o autor está lendo.
  const alvo = selecionado || visiveis[0]
    || elementos.find((el) => el.getBoundingClientRect().top >= vista.top);
  if (!alvo) return { indice: blocos.length, divisao: null };
  const idBloco = alvo.dataset.posTextualBloco || alvo.dataset.id || '';
  // O alvo veio de uma lista filtrada por `indices.has(...)`: o índice existe.
  const indice = indices.get(idBloco)!;
  const posTextual = alvo.dataset.posTextualCampo
    ? { id: idBloco, campo: alvo.dataset.posTextualCampo, grupo: alvo.dataset.posTextualGrupo,
      letra: alvo.dataset.posTextualLetra, tipoElemento: alvo.dataset.posTextualTipo } : null;
  const partes = elementos.filter((el) => el.dataset.id === alvo.dataset.id);
  const corte = partes.indexOf(alvo) + (selecionado ? 1 : 0);
  const interna = corte > 0 && corte < partes.length;
  return {
    indice: corte === 0 ? indice : indice + 1,
    divisao: !posTextual && interna && blocos[indice].tipo === 'paragrafo' ? { id: idBloco, corte } : null,
    ancora: idBloco,
    posTextual,
  };
}

/** Encontra uma borda de bloco na coluna sob o ponteiro. */
export function bordaDeInsercao(params: {
  paginas: HTMLElement; x: number; y: number; blocos: BlocoDaBancada[];
}): BordaDeInsercao | null;
export function bordaDeInsercao(
  paginas: HTMLElement, x: number, y: number, blocos: BlocoDaBancada[],
): BordaDeInsercao | null;
export function bordaDeInsercao(
  paginasOuParams: HTMLElement | { paginas: HTMLElement; x: number; y: number; blocos: BlocoDaBancada[] },
  xArg?: number,
  yArg?: number,
  blocosArg?: BlocoDaBancada[],
): BordaDeInsercao | null {
  const { paginas, x, y, blocos } = (typeof paginasOuParams === 'object' && paginasOuParams !== null && !('nodeType' in paginasOuParams))
    ? paginasOuParams as { paginas: HTMLElement; x: number; y: number; blocos: BlocoDaBancada[] }
    : { paginas: paginasOuParams as HTMLElement, x: xArg as number, y: yArg as number, blocos: blocosArg as BlocoDaBancada[] };
  const alvo = document.elementFromPoint(x, y);
  const papel = alvo?.closest?.<HTMLElement>('.papel');
  if (!papel || !paginas.contains(papel)) return null;

  const ehPoster = document.documentElement.dataset.familiaTemplate === 'poster';
  const colunaExplicita = ehPoster ? [...papel.querySelectorAll<HTMLElement>('.poster-coluna')].find((el) => {
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }) : null;
  const fluxoPoster = colunaExplicita?.querySelector<HTMLElement>(':scope > .fluxo') || (ehPoster
    ? [...papel.querySelectorAll<HTMLElement>('.fluxo')].find((fluxo) => {
      const caixa = fluxo.getBoundingClientRect();
      return x >= caixa.left && x <= caixa.right && y >= caixa.top && y <= caixa.bottom
        && Number.parseInt(getComputedStyle(fluxo).columnCount, 10) > 1;
    }) ?? null
    : null);
  let colunaPoster = fluxoPoster ? colunaMulticolunasSobPonteiro(fluxoPoster, x, y) : null;
  if (colunaExplicita && fluxoPoster) {
    const r = colunaExplicita.getBoundingClientRect();
    const indice = Number(colunaExplicita.dataset.posterColuna);
    const escala = r.width / colunaExplicita.offsetWidth;
    const gap = parseFloat(getComputedStyle(colunaExplicita.parentElement!).columnGap) * escala || 0;
    const passo = r.width + gap;
    colunaPoster = { indice, left: r.left, right: r.right, top: r.top, bottom: r.bottom,
      width: r.width, origem: r.left - (indice - 1) * passo, passo, quantidade: 3 };
  }
  const posicaoNoPoster = (altura: number): PosicaoDePoster | undefined => {
    if (!colunaPoster || !fluxoPoster) return undefined;
    const escala = fluxoPoster.getBoundingClientRect().width / fluxoPoster.offsetWidth;
    return { pagina: Math.max(1, Number(papel.dataset.pagina) || 1), coluna: colunaPoster.indice,
      topo: Math.max(0, (altura - colunaPoster.top) / escala) };
  };

  // O alvo pode ser um filho interno, a própria folha ou um espaço vazio entre
  // blocos. Resolver a coluna pela posição do ponteiro evita depender do tipo
  // de nó que `elementFromPoint` devolveu (varia conforme o markup de cada bloco).
  const regioes = [...papel.querySelectorAll<HTMLElement>('.coluna, .prancha-conteudo')]
    .map((el) => ({ el, caixa: el.getBoundingClientRect() }))
    .filter(({ caixa }) => x >= caixa.left - 16 && x <= caixa.right + 16)
    .sort((a, b) => Math.abs(x - (a.caixa.left + a.caixa.right) / 2)
      - Math.abs(x - (b.caixa.left + b.caixa.right) / 2));
  let regiao: HTMLElement | null = fluxoPoster && colunaPoster ? fluxoPoster : regioes[0]?.el
    ?? alvo?.closest<HTMLElement>('.coluna, .prancha-conteudo, .mancha') ?? null;
  if (regiao?.classList.contains('mancha')) {
    const cabecalho = regiao.querySelector(':scope > .capitulo');
    if (!cabecalho) regiao = null;
  }
  if (!regiao) {
    if (blocos.length) return null;
    regiao = papel.querySelector<HTMLElement>('.mancha');
    if (!regiao) return null;
  }

  const elementos = fluxoPoster && colunaPoster
    ? [...fluxoPoster.querySelectorAll<HTMLElement>(':scope > [data-id][data-nome]')]
      .filter((el) => retangulosNaColuna(el, colunaPoster).length > 0)
    : regiao.classList.contains('coluna')
    ? [...regiao.querySelectorAll<HTMLElement>(':scope > .fluxo > [data-id][data-nome]')]
    : regiao.classList.contains('prancha-conteudo')
      ? [...regiao.querySelectorAll<HTMLElement>(':scope > .prancha-editor[data-id]')]
      : [...regiao.querySelectorAll<HTMLElement>(':scope > .capitulo[data-id]')];
  const caixa = colunaPoster || regiao.getBoundingClientRect();
  if (x < (colunaPoster?.left ?? caixa.left) - 16 || x > (colunaPoster?.right ?? caixa.right) + 16) return null;
  // A margem vazia também aceita notas, alinhadas ao bloco vizinho.
  if (regiao.classList.contains('coluna-nota') && !alvo?.closest('.coluna-nota [data-id]')
      && document.documentElement.dataset.perfilDocumento === 'artbook') {
    const vizinhos = [...papel.querySelectorAll<HTMLElement>('.coluna-texto > .fluxo > [data-id][data-nome]')];
    const vizinho = vizinhos.find(el => {
      const r = el.getBoundingClientRect();
      return y >= r.top - 12 && y <= r.bottom + 12;
    });
    const indice = blocos.findIndex(b => b.id === vizinho?.dataset.id);
    if (vizinho && indice >= 0) return {
      indice: indice + 1, ancora: vizinho.dataset.id, pagina: papel.dataset.pagina,
      x: caixa.left, largura: caixa.width, y: vizinho.getBoundingClientRect().top,
      apenasNota: true,
    };
  }
  const indices = new Map(blocos.map((bloco, indice) => [bloco.id, indice]));
  const parSobPonteiro = colunaPoster && fluxoPoster
    ? alvo?.closest<HTMLElement>('.par[data-id][data-campo="texto"]') ?? null
    : null;
  if (colunaPoster && fluxoPoster && parSobPonteiro && fluxoPoster.contains(parSobPonteiro)) {
    const id = parSobPonteiro.dataset.id || '';
    const indice = indices.get(id);
    const retangulo = retangulosNaColuna(parSobPonteiro, colunaPoster)
      .find((r) => y >= r.top && y <= r.bottom && x >= r.left && x <= r.right);
    const ponto = retangulo ? posicaoDeTextoSobPonteiro(parSobPonteiro, x, y) : null;
    const partes = [...paginas.querySelectorAll<HTMLElement>('.fluxo > .par[data-id][data-campo="texto"]')]
      .filter((el) => el.dataset.id === id);
    const parte = partes.indexOf(parSobPonteiro);
    if (indice !== undefined && blocos[indice].tipo === 'paragrafo' && ponto && parte >= 0) {
      const estaNoInicio = parte === 0 && ponto.offset === 0;
      const estaNoFim = parte === partes.length - 1 && ponto.offset >= ponto.total;
      if (!estaNoInicio && !estaNoFim) {
        return {
          indice: indice + 1,
          ancora: id,
          pagina: papel.dataset.pagina,
          x: colunaPoster.left,
          largura: colunaPoster.width,
          y,
          divisao: { id, parte, offsetTexto: ponto.offset },
          posicaoPoster: posicaoNoPoster(y),
        };
      }
    }
  }
  if (!elementos.length) {
    if (colunaPoster && fluxoPoster) {
      const todos = colunaExplicita
        ? [...papel.querySelectorAll<HTMLElement>('.poster-coluna > .fluxo > [data-id][data-nome]')]
        : [...fluxoPoster.querySelectorAll<HTMLElement>(':scope > [data-id][data-nome]')];
      const posicionados = todos.map((el) => ({ el, colunas: colunasDoElemento(el, colunaPoster) }))
        .filter((item) => item.colunas.length > 0);
      const proximo = posicionados.find((item) => Math.min(...item.colunas) > colunaPoster.indice);
      const anterior = [...posicionados].reverse().find((item) => Math.max(...item.colunas) < colunaPoster.indice);
      const vizinho = proximo?.el ?? anterior?.el;
      const id = vizinho?.dataset.posTextualBloco || vizinho?.dataset.id || '';
      const indiceVizinho = indices.get(id);
      return {
        indice: proximo && indiceVizinho !== undefined ? indiceVizinho
          : anterior && indiceVizinho !== undefined ? indiceVizinho + 1 : blocos.length,
        ancora: id || undefined,
        pagina: papel.dataset.pagina,
        x: colunaPoster.left,
        largura: colunaPoster.width,
        y,
        posicaoPoster: posicaoNoPoster(y),
      };
    }
    if (blocos.length) return null;
    return { indice: 0, x: caixa.left, largura: caixa.width, y };
  }

  const fragmentos = [...paginas.querySelectorAll<HTMLElement>(
    '.coluna > .fluxo > [data-id][data-nome], .fluxo > [data-id][data-nome], '
    + '.prancha-conteudo > .prancha-editor[data-id], .mancha > .capitulo[data-id]',
  )];
  let melhor: BordaDeInsercao | null = null;
  for (let i = 0; i < elementos.length; i += 1) {
    const atual = elementos[i];
    const idBloco = atual.dataset.posTextualBloco || atual.dataset.id || '';
    const indice = indices.get(idBloco);
    if (indice === undefined) continue;
    const retangulos = colunaPoster ? retangulosNaColuna(atual, colunaPoster) : [atual.getBoundingClientRect()];
    if (!retangulos.length) continue;
    const retangulo = retangulos.reduce((menor, atual) => atual.top < menor.top ? atual : menor);
    const anterior = elementos[i - 1];
    const proximo = elementos[i + 1];
    const partes = fragmentos.filter((el) => el.dataset.id === atual.dataset.id);
    const ocorrencia = partes.indexOf(atual);
    const colunasDoBloco = colunaPoster
      ? colunasDoElemento(atual, colunaPoster)
      : [];
    const comecaNestaColuna = !colunaPoster || !colunasDoBloco.length || Math.min(...colunasDoBloco) === colunaPoster.indice;
    const terminaNestaColuna = !colunaPoster || !colunasDoBloco.length || Math.max(...colunasDoBloco) === colunaPoster.indice;
    const bordas: BordaDeInsercao[] = [];
    const adicionarBorda = (altura: number, corte: number): void => {
      const interna = corte > 0 && corte < partes.length;
      // Uma quebra de página não é o fim do bloco. Parágrafos podem ser
      // divididos ali; outros componentes só oferecem suas bordas reais.
      if (interna && blocos[indice].tipo !== 'paragrafo') return;
      bordas.push({ y: altura, indice: corte === 0 ? indice : indice + 1,
        ancora: idBloco, pagina: papel.dataset.pagina,
        corte, partes: partes.length,
        divisao: interna && !atual.dataset.posTextualCampo ? { id: idBloco, corte } : null,
        posTextual: atual.dataset.posTextualCampo
          ? { id: idBloco, campo: atual.dataset.posTextualCampo, grupo: atual.dataset.posTextualGrupo,
            letra: atual.dataset.posTextualLetra, tipoElemento: atual.dataset.posTextualTipo } : null });
    };
    if (anterior?.dataset.id !== atual.dataset.id && comecaNestaColuna) adicionarBorda(retangulo.top, ocorrencia);
    if (proximo?.dataset.id !== atual.dataset.id && terminaNestaColuna) {
      const fim = retangulos.reduce((maior, atual) => atual.bottom > maior.bottom ? atual : maior);
      adicionarBorda(fim.bottom, ocorrencia + 1);
    }
    for (const borda of bordas) {
      const distancia = Math.abs(y - borda.y);
      if ((distancia > 48 && !colunaPoster) || (melhor && distancia >= melhor.distancia!)) continue;
      melhor = { ...borda, distancia, x: caixa.left, largura: caixa.width };
    }
  }
  if (melhor && colunaPoster) {
    const sobreBloco = elementos.some((el) => retangulosNaColuna(el, colunaPoster!)
      .some((r) => y >= r.top && y <= r.bottom));
    const altura = sobreBloco ? melhor.y : y;
    return { ...melhor, y: altura, posicaoPoster: posicaoNoPoster(altura) };
  }
  return melhor;
}

/** Preserva a marcação e o restante de um parágrafo ao inserir entre suas folhas.
 *  Genérico no bloco para devolver o MESMO tipo que o chamador passou (o app
 *  precisa dos `dados`/`coluna` do bloco, não só de `id`/`tipo`). */
export function dividirParagrafoNaBorda<T extends BlocoDaBancada>({ paginas, blocos, divisao, notas, literal = false, suave = false }: {
  paginas: HTMLElement;
  blocos: T[];
  divisao?: DivisaDeParagrafo | null;
  notas?: MapaNotas;
  literal?: boolean;
  suave?: boolean;
}): { bloco: T; antes: string; depois: string } | null {
  if (!divisao) return null;
  const bloco = blocos.find((b) => b.id === divisao.id && b.tipo === 'paragrafo');
  if (!bloco) return null;
  const partes = [...paginas.querySelectorAll<HTMLElement>('.fluxo > .par[data-id][data-campo="texto"]')]
    .filter((el) => el.dataset.id === bloco.id);
  const juntar = (trechos: HTMLElement[]): string => trechos.map((el, i) => {
    const texto = paraMarcacao(el, notas ?? new Map(), literal, suave);
    if (!i) return texto;
    const separador = el.dataset.continuacaoDe != null
      ? decodeURIComponent(el.dataset.continuacaoDe) : (literal ? '\n' : '\n\n');
    return separador + texto;
  }).join('');
  if (divisao.parte !== undefined && divisao.offsetTexto !== undefined) {
    const alvo = partes[divisao.parte];
    const limite = alvo && limiteDeTexto(alvo, divisao.offsetTexto);
    if (!alvo || !limite) return null;
    const antes = document.createRange();
    antes.selectNodeContents(alvo);
    antes.setEnd(limite.node, limite.offset);
    const depois = document.createRange();
    depois.selectNodeContents(alvo);
    depois.setStart(limite.node, limite.offset);
    const fragmentoAntes = alvo.cloneNode(false) as HTMLElement;
    fragmentoAntes.append(antes.cloneContents());
    const fragmentoDepois = alvo.cloneNode(false) as HTMLElement;
    fragmentoDepois.append(depois.cloneContents());
    const antesPartes = [...partes.slice(0, divisao.parte),
      ...(fragmentoAntes.childNodes.length ? [fragmentoAntes] : [])];
    const depoisPartes = [...(fragmentoDepois.childNodes.length ? [fragmentoDepois] : []),
      ...partes.slice(divisao.parte + 1)];
    if (!antesPartes.length || !depoisPartes.length) return null;
    return { bloco, antes: juntar(antesPartes), depois: juntar(depoisPartes) };
  }
  if (divisao.corte === undefined || divisao.corte <= 0 || divisao.corte >= partes.length) return null;
  return { bloco, antes: juntar(partes.slice(0, divisao.corte)), depois: juntar(partes.slice(divisao.corte)) };
}

export function criarInserterInline({ paginas, area, blocos, ocultar, aoAdicionar }: {
  paginas: HTMLElement;
  area: HTMLElement;
  blocos: () => BlocoDaBancada[];
  /** Bordas em que o guia não deve aparecer (edição fluida). */
  ocultar?: (borda: BordaDeInsercao) => boolean;
  aoAdicionar: (
    tipo: string, indice: number,
    divisao: DivisaDeParagrafo | null | undefined,
    posTextual: DestinoPosTextual | null | undefined,
    ancora: string | undefined,
    posicaoPoster?: PosicaoDePoster,
  ) => void;
}): { fechar: () => void } {
  const guia = document.createElement('div');
  guia.className = 'inserter-guia';
  guia.hidden = true;
  guia.innerHTML = '<button type="button" aria-label="Inserir bloco aqui" aria-haspopup="menu" aria-expanded="false">+</button>';
  document.body.appendChild(guia);

  const menu = document.createElement('div');
  menu.className = 'inserter-menu';
  menu.hidden = true;
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Inserir bloco');
  for (const tipo of TIPOS_RAPIDOS) {
    // O registry é JS por bloco: o acesso indexado passa por este contrato estreito.
    const def: { label: string } | undefined = (blocks as Record<string, { label: string } | undefined>)[tipo];
    if (!def) continue;
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.dataset.tipo = tipo;
    botao.setAttribute('role', 'menuitem');
    botao.textContent = def.label;
    menu.appendChild(botao);
  }
  document.body.appendChild(menu);

  let borda: BordaDeInsercao | null = null;
  /** O botão do guia, criado no `innerHTML` acima. */
  const botaoGuia = guia.querySelector('button') as HTMLButtonElement;

  function fechar(): void {
    menu.hidden = true;
    guia.hidden = true;
    botaoGuia.setAttribute('aria-expanded', 'false');
    borda = null;
  }

  function mostrar(novaBorda: BordaDeInsercao): void {
    borda = novaBorda;
    guia.style.left = `${Math.round(novaBorda.x ?? 0)}px`;
    guia.style.top = `${Math.round(novaBorda.y)}px`;
    guia.style.width = `${Math.round(novaBorda.largura ?? 0)}px`;
    guia.hidden = false;
  }

  document.addEventListener('pointermove', (evento) => {
    if (!menu.hidden) return;
    // A equação curta fica no centro da coluna, bem sob o "+": sobre ela, o clique é dela.
    if (document.elementsFromPoint(evento.clientX, evento.clientY).some((el) => el.matches('#paginas .mat-bloco, #paginas .mat-bloco *'))) { fechar(); return; }
    const alvo = evento.target as Node | null;
    if (guia.contains(alvo)) return;
    if (!paginas.contains(alvo)) { fechar(); return; }
    const candidata = bordaDeInsercao({ paginas, x: evento.clientX, y: evento.clientY, blocos: blocos() });
    if (candidata && !ocultar?.(candidata)) mostrar(candidata);
    else fechar();
  });

  botaoGuia.addEventListener('click', () => {
    if (!borda) return;
    const notaLateral = menu.querySelector<HTMLElement>('[data-tipo="nota-lateral"]');
    for (const botao of menu.querySelectorAll<HTMLElement>('[data-tipo]')) {
      botao.hidden = !!borda.apenasNota && botao.dataset.tipo !== 'nota-lateral';
    }
    if (notaLateral) notaLateral.hidden = document.documentElement.dataset.perfilDocumento !== 'artbook';
    const documento = blocos();
    registrarDiagnostico('insercao', 'menu-inline-aberto', {
      origem: 'inline', indice: borda.indice, divisao: borda.divisao,
      ancora: borda.ancora, pagina: borda.pagina, corte: borda.corte, partes: borda.partes,
      anterior: documento[borda.indice - 1]?.id ?? null,
      posterior: documento[borda.indice]?.id ?? null,
      scrollAntes: area.scrollTop,
    });
    menu.hidden = false;
    botaoGuia.setAttribute('aria-expanded', 'true');
    const largura = menu.offsetWidth;
    const altura = menu.offsetHeight;
    const centro = (borda.x ?? 0) + (borda.largura ?? 0) / 2;
    menu.style.left = `${Math.max(8, Math.min(window.innerWidth - largura - 8, centro - largura / 2))}px`;
    menu.style.top = `${borda.y + altura + 22 > window.innerHeight
      ? Math.max(8, borda.y - altura - 18) : borda.y + 18}px`;
    menu.querySelector<HTMLButtonElement>('button:not([hidden])')?.focus();
  });

  menu.addEventListener('click', (evento) => {
    const botao = (evento.target as Element | null)?.closest<HTMLButtonElement>('button[data-tipo]');
    if (!botao || !borda) return;
    const indice = borda.indice;
    const divisao = borda.divisao;
    const posTextual = borda.posTextual;
    const ancora = borda.ancora;
    const posicaoPoster = borda.posicaoPoster;
    const tipo = botao.dataset.tipo;
    const documento = blocos();
    registrarDiagnostico('insercao', 'clique-inline', {
      origem: 'inline', tipo, indice, divisao,
      ancora: borda.ancora, pagina: borda.pagina, corte: borda.corte, partes: borda.partes,
      anterior: documento[indice - 1]?.id ?? null,
      posterior: documento[indice]?.id ?? null,
      scrollAntes: area.scrollTop,
    });
    fechar();
    if (tipo) aoAdicionar(tipo, indice, tipo === 'nota-lateral' ? null : divisao, posTextual, ancora, posicaoPoster);
  });

  menu.addEventListener('keydown', (evento) => {
    const botoes = [...menu.querySelectorAll<HTMLElement>('button:not([hidden])')];
    const ativo = document.activeElement;
    const atual = ativo ? botoes.findIndex((botao) => botao === ativo) : -1;
    if (evento.key === 'Escape') {
      evento.preventDefault();
      fechar();
      botaoGuia.focus();
    } else if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      const passo = evento.key === 'ArrowDown' ? 1 : -1;
      botoes[(atual + passo + botoes.length) % botoes.length]?.focus();
    }
  });

  document.addEventListener('pointerdown', (evento) => {
    const alvo = evento.target as Node | null;
    if (!menu.hidden && !menu.contains(alvo) && !guia.contains(alvo)) fechar();
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && menu.hidden && !guia.hidden) fechar();
  });
  area.addEventListener('scroll', fechar, { passive: true });
  window.addEventListener('resize', fechar);

  return { fechar };
}
