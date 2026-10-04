// Guia de inserção da bancada. Os controles ficam fora de #paginas para não
// alterar as medidas do papel nem aparecer no PDF.
import { blocks } from '../blocks/registry.ts';
import { paraMarcacao } from '../editar.ts';
import type { MapaNotas } from '../editar.ts';
import { registrarDiagnostico } from '../diagnostico.mts';

const TIPOS_RAPIDOS = ['paragrafo', 'secao', 'subsecao', 'subsubsecao', 'codigo', 'equacao', 'figura', 'nota-lateral'];

type BlocoRef = { id: string; tipo: string };
export type PosTextual = {
  id?: string; campo?: string; grupo?: string; letra?: string; tipoElemento?: string;
};
type Divisao = { id?: string; corte: number };

/** Uma borda de inserção detectada entre blocos na folha. */
interface Borda {
  y: number;
  indice: number;
  ancora?: string;
  pagina?: string;
  corte: number;
  partes: number;
  divisao: Divisao | null;
  posTextual: PosTextual | null;
}

/**
 * A borda escolhida — ou o ponto vazio de uma folha sem blocos (aí só a
 * geometria e o índice existem; os campos de contexto ficam ausentes).
 */
type Candidata = {
  y: number;
  indice: number;
  x: number;
  largura: number;
  distancia?: number;
  ancora?: string;
  pagina?: string;
  corte?: number;
  partes?: number;
  divisao?: Divisao | null;
  posTextual?: PosTextual | null;
};

/** A seleção só determina a inserção enquanto seu trecho continua visível. */
export function destinoDaPaleta({ paginas, area, blocos, selecao }: {
  paginas: ParentNode;
  area: { getBoundingClientRect(): { top: number; height: number; bottom: number } };
  blocos: BlocoRef[];
  selecao?: string | null;
}) {
  const vista = area.getBoundingClientRect();
  const centro = vista.top + vista.height / 2;
  const indices = new Map(blocos.map((bloco, indice) => [bloco.id, indice]));
  const elementos = [...paginas.querySelectorAll<HTMLElement>('[data-id][data-nome]')]
    .filter((el) => indices.has(el.dataset.posTextualBloco || el.dataset.id || '') && !el.parentElement?.closest('[data-id]'));
  const visiveis = elementos.filter((el) => {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.bottom > vista.top && r.top < vista.bottom;
  });
  const distancia = (el: Element) => {
    const r = el.getBoundingClientRect();
    return Math.abs((Math.max(r.top, vista.top) + Math.min(r.bottom, vista.bottom)) / 2 - centro);
  };
  visiveis.sort((a, b) => distancia(a) - distancia(b));
  const selecionado = visiveis.find((el) => el.dataset.id === selecao);
  // Sem seleção visível, insere antes do trecho que o autor está lendo.
  const alvo = selecionado || visiveis[0]
    || elementos.find((el) => el.getBoundingClientRect().top >= vista.top);
  if (!alvo) return { indice: blocos.length, divisao: null };
  const idBloco = alvo.dataset.posTextualBloco || alvo.dataset.id;
  const indice = indices.get(idBloco || '') ?? 0;
  const posTextual = alvo.dataset.posTextualCampo
    ? { id: idBloco, campo: alvo.dataset.posTextualCampo, grupo: alvo.dataset.posTextualGrupo,
      letra: alvo.dataset.posTextualLetra, tipoElemento: alvo.dataset.posTextualTipo } : null;
  const partes = elementos.filter((el) => el.dataset.id === alvo.dataset.id);
  const corte = partes.indexOf(alvo) + (selecionado ? 1 : 0);
  const interna = corte > 0 && corte < partes.length;
  return {
    indice: corte === 0 ? indice : indice + 1,
    divisao: !posTextual && interna && blocos[indice]?.tipo === 'paragrafo' ? { id: idBloco, corte } : null,
    ancora: idBloco,
    posTextual,
};
}

/** Encontra uma borda de bloco na coluna sob o ponteiro. */
type ParamsBorda = { paginas: HTMLElement; x: number; y: number; blocos: BlocoRef[] };

export function bordaDeInsercao(paginasOuParams: ParamsBorda | HTMLElement | null, xArg?: number, yArg?: number, blocosArg?: BlocoRef[]): Candidata | null {
  const params = paginasOuParams !== null && !('nodeType' in paginasOuParams)
    ? paginasOuParams
    : paginasOuParams ? { paginas: paginasOuParams, x: xArg ?? 0, y: yArg ?? 0, blocos: blocosArg ?? [] } : null;
  if (!params) return null;
  const { paginas, x, y, blocos } = params;
  const alvo = document.elementFromPoint(x, y);
  const papel = alvo?.closest?.('.papel');
  if (!papel || !paginas.contains(papel)) return null;

  let regiao = alvo?.closest('.coluna, .prancha-conteudo, .mancha') ?? null;
  if (regiao?.classList.contains('mancha')) {
    const cabecalho = regiao.querySelector(':scope > .capitulo');
    if (!cabecalho) regiao = null;
  }
  if (!regiao) {
    if (blocos.length) return null;
    regiao = papel.querySelector('.mancha');
    if (!regiao) return null;
  }

  const elementos = regiao.classList.contains('coluna')
    ? [...regiao.querySelectorAll<HTMLElement>(':scope > .fluxo > [data-id][data-nome]')]
    : regiao.classList.contains('prancha-conteudo')
      ? [...regiao.querySelectorAll<HTMLElement>(':scope > .prancha-editor[data-id]')]
      : [...regiao.querySelectorAll<HTMLElement>(':scope > .capitulo[data-id]')];
  const caixa = regiao.getBoundingClientRect();
  if (x < caixa.left - 16 || x > caixa.right + 16) return null;
  if (!elementos.length) {
    if (blocos.length) return null;
    return { indice: 0, x: caixa.left, largura: caixa.width, y };
  }

  const indices = new Map(blocos.map((bloco, indice) => [bloco.id, indice]));
  const fragmentos = [...paginas.querySelectorAll<HTMLElement>('.coluna > .fluxo > [data-id][data-nome], .prancha-conteudo > .prancha-editor[data-id], .mancha > .capitulo[data-id]')];
  let melhor: Candidata | null = null;
  for (let i = 0; i < elementos.length; i += 1) {
    const atual = elementos[i];
    const idBloco = atual.dataset.posTextualBloco || atual.dataset.id;
    const indice = indices.get(idBloco || '');
    if (indice === undefined) continue;
    const retangulo = atual.getBoundingClientRect();
    const anterior = elementos[i - 1];
    const proximo = elementos[i + 1];
    const partes = fragmentos.filter((el) => el.dataset.id === atual.dataset.id);
    const ocorrencia = partes.indexOf(atual);
    const bordas: Borda[] = [];
    const adicionarBorda = (altura: number, corte: number) => {
      const interna = corte > 0 && corte < partes.length;
      // Uma quebra de página não é o fim do bloco. Parágrafos podem ser
      // divididos ali; outros componentes só oferecem suas bordas reais.
      if (interna && blocos[indice]?.tipo !== 'paragrafo') return;
      bordas.push({ y: altura, indice: corte === 0 ? indice : indice + 1,
    ancora: idBloco, pagina: (papel as HTMLElement).dataset.pagina,
    corte, partes: partes.length,
    divisao: interna && !atual.dataset.posTextualCampo ? { id: idBloco, corte } : null,
    posTextual: atual.dataset.posTextualCampo
        ? { id: idBloco, campo: atual.dataset.posTextualCampo, grupo: atual.dataset.posTextualGrupo,
            letra: atual.dataset.posTextualLetra, tipoElemento: atual.dataset.posTextualTipo } : null });
    };
    if ((anterior as HTMLElement | undefined)?.dataset.id !== atual.dataset.id) adicionarBorda(retangulo.top, ocorrencia);
    if ((proximo as HTMLElement | undefined)?.dataset.id !== atual.dataset.id) adicionarBorda(retangulo.bottom, ocorrencia + 1);
    for (const borda of bordas) {
      const distancia = Math.abs(y - borda.y);
      if (distancia > 25 || (melhor && distancia >= (melhor.distancia ?? Infinity))) continue;
      melhor = { ...borda, distancia, x: caixa.left, largura: caixa.width };
    }
  }
  return melhor;
}

/** Preserva a marcação e o restante de um parágrafo ao inserir entre suas folhas. */
export function dividirParagrafoNaBorda<T extends BlocoRef>({ paginas, blocos, divisao, notas, literal = false }: {
  paginas: ParentNode;
  blocos: T[];
  divisao?: Divisao | null;
  notas: MapaNotas;
  literal?: boolean;
}) {
  if (!divisao) return null;
  const bloco = blocos.find((b) => b.id === divisao.id && b.tipo === 'paragrafo');
  if (!bloco) return null;
  const partes = [...paginas.querySelectorAll<HTMLElement>('.coluna > .fluxo > .par[data-id][data-campo="texto"]')]
    .filter((el) => el.dataset.id === bloco.id);
  if (divisao.corte <= 0 || divisao.corte >= partes.length) return null;
  const juntar = (trechos: HTMLElement[]) => trechos.map((el, i) => {
    const texto = paraMarcacao(el, notas, literal);
    if (!i) return texto;
    const separador = el.dataset.continuacaoDe != null
      ? decodeURIComponent(el.dataset.continuacaoDe) : (literal ? '\n' : '\n\n');
    return separador + texto;
  }).join('');
  return { bloco, antes: juntar(partes.slice(0, divisao.corte)), depois: juntar(partes.slice(divisao.corte)) };
}

/** @returns {{fechar: () => void}} */
export function criarInserterInline({ paginas, area, blocos, aoAdicionar }: {
  paginas: HTMLElement;
  area: HTMLElement;
  blocos: () => BlocoRef[];
  aoAdicionar: (tipo: string | undefined, indice: number, divisao: Divisao | null | undefined, posTextual: PosTextual | null | undefined) => void;
}) {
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
    const def = (blocks as Record<string, { label: string }>)[tipo];
    if (!def) continue;
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.dataset.tipo = tipo;
    botao.setAttribute('role', 'menuitem');
    botao.textContent = def.label;
    menu.appendChild(botao);
  }
  document.body.appendChild(menu);

  let borda: Candidata | null = null;
  const botaoGuia = guia.querySelector('button')!;

  function fechar() {
    menu.hidden = true;
    guia.hidden = true;
    botaoGuia.setAttribute('aria-expanded', 'false');
    borda = null;
  }

  function mostrar(novaBorda: Candidata) {
    borda = novaBorda;
    guia.style.left = `${Math.round(novaBorda.x)}px`;
    guia.style.top = `${Math.round(novaBorda.y)}px`;
    guia.style.width = `${Math.round(novaBorda.largura)}px`;
    guia.hidden = false;
  }

  document.addEventListener('pointermove', (evento) => {
    if (!menu.hidden) return;
    if (guia.contains(evento.target as Node | null)) return;
    if (!paginas.contains(evento.target as Node | null)) { fechar(); return; }
    const candidata = bordaDeInsercao({ paginas, x: evento.clientX, y: evento.clientY, blocos: blocos() });
    if (candidata) mostrar(candidata);
    else fechar();
  });

  botaoGuia.addEventListener('click', () => {
    if (!borda) return;
    const notaLateral = menu.querySelector('[data-tipo="nota-lateral"]');
    if (notaLateral) (notaLateral as HTMLElement).hidden = document.documentElement.dataset.perfilDocumento !== 'artbook';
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
    const centro = borda.x + borda.largura / 2;
    menu.style.left = `${Math.max(8, Math.min(window.innerWidth - largura - 8, centro - largura / 2))}px`;
    menu.style.top = `${borda.y + altura + 22 > window.innerHeight
      ? Math.max(8, borda.y - altura - 18) : borda.y + 18}px`;
    menu.querySelector('button')?.focus();
  });

  menu.addEventListener('click', (evento) => {
    const botao = (evento.target as HTMLElement | null)?.closest<HTMLButtonElement>('button[data-tipo]');
    if (!botao || !borda) return;
    const indice = borda.indice;
    const divisao = borda.divisao;
    const posTextual = borda.posTextual;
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
    aoAdicionar(tipo, indice, divisao, posTextual);
  });

  menu.addEventListener('keydown', (evento) => {
    const botoes = [...menu.querySelectorAll<HTMLButtonElement>('button:not([hidden])')];
    const atual = botoes.indexOf(document.activeElement as HTMLButtonElement);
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
    if (!menu.hidden && !menu.contains(evento.target as Node | null) && !guia.contains(evento.target as Node | null)) fechar();
  });
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && menu.hidden && !guia.hidden) fechar();
  });
  area.addEventListener('scroll', fechar, { passive: true });
  window.addEventListener('resize', fechar);

  return { fechar };
}
