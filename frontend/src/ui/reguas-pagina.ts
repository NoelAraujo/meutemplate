// ============================================================================
// RÉGUAS DE LEITURA NAS PÁGINAS (somente leitura)
//
// Desenha réguas em cm/mm acopladas a cada `.papel` dentro de uma camada irmã
// em `.area` — sem envolver nem tocar em `.papel` (mantém paginação, impressão
// e seletores `.paginas > .papel` intactos).
//
// - 1 página: régua superior + régua vertical à esquerda.
// - Lado a lado: régua superior em cada folha + réguas verticais nas bordas
//   externas (esquerda na página esquerda, direita na página direita).
// - Cotas das bordas: destaca as 4 margens reais (`.mancha`) + área útil.
// - Inspeção de objetos: passar o mouse sobre figuras, tabelas, equações etc.
//   projeta largura e altura exatas nas réguas daquela folha.
// - Medir trecho (paquímetro): arraste livre sobre qualquer página (Esc sai).
// ============================================================================

const PX_PER_CM_CSS = 96 / 2.54; // 37.79527559055118 px por cm no padrão CSS
const ESPESSURA_REGUA = 24;

const CHAVE_REGUAS = 'meutemplate-reguas-pagina';
const CHAVE_MARGENS = 'meutemplate-reguas-margens';
const CHAVE_UNIDADE = 'meutemplate-reguas-unidade';

const SELETOR_INSPECIONAVEL = [
  'figure',
  '.figura',
  '.figura-imagem-wrap',
  '.objeto-3d-wrap',
  '.diagrama-cuda',
  '.tabela',
  '.equacao',
  '.codigo',
  '.cronograma',
  '.linha-do-tempo',
  '.prancha',
  '.quadro',
].join(', ');

export type UnidadeRegua = 'cm' | 'mm';

interface DependenciasReguas {
  area: HTMLElement;
  paginas: HTMLElement;
  document: Document;
  window: Window;
  obterStorage: () => Pick<Storage, 'getItem' | 'setItem'>;
}

export interface ControleReguas {
  sincronizar(): void;
  destruir(): void;
}

interface MargensCm {
  topo: number;
  base: number;
  esq: number;
  dir: number;
  temMancha: boolean;
}

interface FolhaOverlay {
  papel: HTMLElement;
  raiz: HTMLDivElement;
  canto: HTMLButtonElement;
  reguaH: HTMLDivElement;
  reguaV: HTMLDivElement;
  svgH: SVGSVGElement;
  svgV: SVGSVGElement;
  faixaEsq: HTMLDivElement;
  faixaDir: HTMLDivElement;
  faixaTopo: HTMLDivElement;
  faixaBase: HTMLDivElement;
  spanH: HTMLDivElement;
  spanHTag: HTMLSpanElement;
  spanV: HTMLDivElement;
  spanVTag: HTMLSpanElement;
  cursorH: HTMLDivElement;
  cursorV: HTMLDivElement;
  margensOverlay: HTMLDivElement;
  mzTopo: HTMLDivElement;
  mzBase: HTMLDivElement;
  mzEsq: HTMLDivElement;
  mzDir: HTMLDivElement;
  pillTopo: HTMLSpanElement;
  pillBase: HTMLSpanElement;
  pillEsq: HTMLSpanElement;
  pillDir: HTMLSpanElement;
  manchaTag: HTMLSpanElement;
  projX1: HTMLDivElement;
  projX2: HTMLDivElement;
  projY1: HTMLDivElement;
  projY2: HTMLDivElement;
  elMoldura: HTMLDivElement;
  elBadge: HTMLDivElement;
  paquimetro: HTMLDivElement;
  paquimetroRotulo: HTMLSpanElement;
  larguraCm: number;
  alturaCm: number;
  pxPorCm: number;
  margens: MargensCm;
  lado: 'esq' | 'dir';
  chaveSvg: string;
}

function lerMargensDoPapel(papel: HTMLElement): MargensCm {
  const pw = papel.offsetWidth;
  const ph = papel.offsetHeight;
  const mancha = papel.querySelector<HTMLElement>(':scope > .mancha');
  if (!mancha || pw <= 0 || ph <= 0) {
    return { topo: 0, base: 0, esq: 0, dir: 0, temMancha: false };
  }
  const topo = Math.max(0, mancha.offsetTop / PX_PER_CM_CSS);
  const esq = Math.max(0, mancha.offsetLeft / PX_PER_CM_CSS);
  const dir = Math.max(0, (pw - (mancha.offsetLeft + mancha.offsetWidth)) / PX_PER_CM_CSS);
  const base = Math.max(0, (ph - (mancha.offsetTop + mancha.offsetHeight)) / PX_PER_CM_CSS);
  return { topo, base, esq, dir, temMancha: true };
}

function nomeDoElemento(el: HTMLElement): string {
  const nome = el.getAttribute('data-nome')?.trim();
  if (nome) return nome;
  if (el.matches('figure, .figura, .figura-imagem-wrap, .objeto-3d-wrap, .diagrama-cuda')) return 'Figura';
  if (el.matches('.tabela')) return 'Tabela';
  if (el.matches('.equacao')) return 'Equação';
  if (el.matches('.codigo')) return 'Código';
  if (el.matches('.cronograma')) return 'Cronograma';
  if (el.matches('.linha-do-tempo')) return 'Linha do tempo';
  if (el.matches('.prancha')) return 'Prancha';
  if (el.matches('.quadro')) return 'Quadro';
  return 'Objeto';
}

export function criarReguasDePagina({
  area,
  paginas,
  document,
  window,
  obterStorage,
}: DependenciasReguas): ControleReguas {
  const root = document.documentElement;
  const controller = new AbortController();
  const { signal } = controller;

  let reguasAtivas = false;
  let margensAtivas = false;
  let medirAtivo = false;
  let unidade: UnidadeRegua = 'cm';

  try {
    const st = obterStorage();
    reguasAtivas = st.getItem(CHAVE_REGUAS) === 'sim';
    margensAtivas = st.getItem(CHAVE_MARGENS) === 'sim';
    if (st.getItem(CHAVE_UNIDADE) === 'mm') unidade = 'mm';
  } catch {
    // Modo privado ou armazenamento bloqueado
  }

  const camada = document.createElement('div');
  camada.className = 'reguas-camada';
  camada.setAttribute('aria-hidden', 'true');
  area.append(camada);

  const tooltip = document.createElement('div');
  tooltip.className = 'regua-tooltip';
  tooltip.setAttribute('aria-hidden', 'true');
  document.body.append(tooltip);

  const folhas = new Map<HTMLElement, FolhaOverlay>();
  let folhaProjetada: FolhaOverlay | null = null;
  let folhaCursor: FolhaOverlay | null = null;
  let rafId = 0;

  // Estado do paquímetro (arraste livre)
  let arraste: {
    folha: FolhaOverlay;
    papelRect: DOMRect;
    x0: number;
    y0: number;
  } | null = null;

  function formatar(cm: number, comUnidade = true): string {
    if (unidade === 'mm') {
      const v = Math.round(cm * 10);
      return comUnidade ? `${v} mm` : String(v);
    }
    const v = cm.toFixed(1).replace('.', ',');
    return comUnidade ? `${v} cm` : v;
  }

  function formatarTick(cm: number): string {
    if (unidade === 'mm') return String(Math.round(cm * 10));
    return Number.isInteger(cm) ? String(cm) : cm.toFixed(1).replace('.', ',');
  }

  function salvarPreferencias(): void {
    try {
      const st = obterStorage();
      st.setItem(CHAVE_REGUAS, reguasAtivas ? 'sim' : 'nao');
      st.setItem(CHAVE_MARGENS, margensAtivas ? 'sim' : 'nao');
      st.setItem(CHAVE_UNIDADE, unidade);
    } catch {
      // Ignora erro de cota/modo privado
    }
  }

  function atualizarBotaoMenu(id: string, ativo: boolean, textoValor?: string): void {
    const btn = document.getElementById(id);
    if (!btn) return;
    if (btn.getAttribute('role') === 'menuitemcheckbox') {
      btn.setAttribute('aria-checked', String(ativo));
    }
    btn.setAttribute('aria-pressed', String(ativo));
    const elValor = document.getElementById(`valor-${id}`);
    if (elValor) {
      elValor.textContent = textoValor ?? (ativo ? 'Ligado' : 'Desligado');
    }
  }

  function sincronizarAtributosEMenu(): void {
    root.dataset.reguas = reguasAtivas ? 'sim' : 'nao';
    root.dataset.reguasMargens = margensAtivas ? 'sim' : 'nao';
    root.dataset.reguasMedir = medirAtivo ? 'sim' : 'nao';
    atualizarBotaoMenu('reguas-pagina', reguasAtivas);
    atualizarBotaoMenu('reguas-margens', margensAtivas);
    atualizarBotaoMenu('reguas-medir', medirAtivo);
    atualizarBotaoMenu('reguas-unidade', unidade === 'mm', unidade);
  }

  function algumaCamadaAtiva(): boolean {
    return reguasAtivas || margensAtivas || medirAtivo;
  }

  function moverTooltip(ev: MouseEvent): void {
    tooltip.style.left = `${ev.clientX + 12}px`;
    tooltip.style.top = `${ev.clientY + 14}px`;
  }

  function desenharSvgRegua(
    svg: SVGSVGElement,
    eixo: 'h' | 'v',
    totalCm: number,
    pxPorCm: number,
    ladoDireito: boolean,
  ): void {
    const compPx = totalCm * pxPorCm;
    const esp = ESPESSURA_REGUA;
    const mostrarMm = pxPorCm >= 24 && totalCm <= 40;
    const passoCm = totalCm > 45 ? 5 : (unidade === 'mm' && pxPorCm < 22 ? 2 : 1);

    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('viewBox', eixo === 'h' ? `0 0 ${compPx} ${esp}` : `0 0 ${esp} ${compPx}`);

    const partes: string[] = [];
    const maxDecimos = Math.round(totalCm * 10);

    for (let d = 0; d <= maxDecimos; d++) {
      const cm = d / 10;
      const posBruta = cm * pxPorCm;
      const ehInicio = d === 0;
      const ehFim = d === maxDecimos;
      const ehInteiro = d % 10 === 0;
      const ehMeio = !ehInteiro && d % 5 === 0;

      if (!ehInteiro && !ehMeio && !ehFim && !mostrarMm) continue;
      if (totalCm > 45 && !ehInteiro && !ehFim) continue;

      const pos = ehInicio ? 0.5 : (ehFim ? +(compPx - 0.5).toFixed(2) : +posBruta.toFixed(2));
      const tam = (ehInteiro || ehFim) ? 8 : (ehMeio ? 5 : 3);
      const cor = (ehInteiro || ehFim) ? 'var(--regua-tick-forte)' : 'var(--regua-tick)';
      const op = (ehInteiro || ehFim) ? 0.92 : (ehMeio ? 0.65 : 0.42);

      if (eixo === 'h') {
        partes.push(`<line x1="${pos}" y1="${esp}" x2="${pos}" y2="${esp - tam}" stroke="${cor}" stroke-opacity="${op}" stroke-width="1"/>`);
        if (ehInicio) {
          partes.push('<text x="3" y="10.5" text-anchor="start" fill="var(--regua-num)" font-size="9" font-weight="700">0</text>');
        } else if (ehInteiro && cm < totalCm - 0.35 && (Math.round(cm) % passoCm === 0)) {
          partes.push(`<text x="${pos}" y="10.5" text-anchor="middle" fill="var(--regua-num)" font-size="9" font-weight="600">${formatarTick(cm)}</text>`);
        } else if (ehFim) {
          partes.push(`<text x="${(compPx - 3).toFixed(2)}" y="10.5" text-anchor="end" fill="var(--regua-num)" font-size="9" font-weight="700">${formatarTick(totalCm)}</text>`);
        }
      } else if (ladoDireito) {
        partes.push(`<line x1="0" y1="${pos}" x2="${tam}" y2="${pos}" stroke="${cor}" stroke-opacity="${op}" stroke-width="1"/>`);
        if (ehInicio) {
          partes.push('<text x="15" y="3" text-anchor="start" dominant-baseline="central" transform="rotate(90 15 3)" fill="var(--regua-num)" font-size="9" font-weight="700">0</text>');
        } else if (ehInteiro && cm < totalCm - 0.5 && (Math.round(cm) % passoCm === 0)) {
          partes.push(`<text x="15" y="${pos}" text-anchor="middle" dominant-baseline="central" transform="rotate(90 15 ${pos})" fill="var(--regua-num)" font-size="9" font-weight="600">${formatarTick(cm)}</text>`);
        }
      } else {
        partes.push(`<line x1="${esp}" y1="${pos}" x2="${esp - tam}" y2="${pos}" stroke="${cor}" stroke-opacity="${op}" stroke-width="1"/>`);
        if (ehInicio) {
          partes.push('<text x="9" y="3" text-anchor="end" dominant-baseline="central" transform="rotate(-90 9 3)" fill="var(--regua-num)" font-size="9" font-weight="700">0</text>');
        } else if (ehInteiro && cm < totalCm - 0.5 && (Math.round(cm) % passoCm === 0)) {
          partes.push(`<text x="9" y="${pos}" text-anchor="middle" dominant-baseline="central" transform="rotate(-90 9 ${pos})" fill="var(--regua-num)" font-size="9" font-weight="600">${formatarTick(cm)}</text>`);
        }
      }
    }

    svg.innerHTML = partes.join('');
  }

  function criarFolhaOverlay(papel: HTMLElement): FolhaOverlay {
    const raiz = document.createElement('div');
    raiz.className = 'regua-folha';

    const canto = document.createElement('button');
    canto.type = 'button';
    canto.className = 'regua-canto';
    canto.title = 'Alternar unidade (cm / mm) — régua somente leitura';
    canto.addEventListener('click', (ev) => {
      ev.stopPropagation();
      alternarUnidade();
    }, { signal });

    const reguaH = document.createElement('div');
    reguaH.className = 'regua-h';
    const svgH = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgH.setAttribute('class', 'regua-svg');
    const faixaEsq = document.createElement('div');
    faixaEsq.className = 'regua-margem-faixa';
    const faixaDir = document.createElement('div');
    faixaDir.className = 'regua-margem-faixa';
    const spanH = document.createElement('div');
    spanH.className = 'regua-span';
    const spanHTag = document.createElement('span');
    spanHTag.className = 'regua-span-tag';
    spanH.append(spanHTag);
    const cursorH = document.createElement('div');
    cursorH.className = 'regua-cursor';
    reguaH.append(svgH, faixaEsq, faixaDir, spanH, cursorH);

    const reguaV = document.createElement('div');
    reguaV.className = 'regua-v';
    const svgV = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgV.setAttribute('class', 'regua-svg');
    const faixaTopo = document.createElement('div');
    faixaTopo.className = 'regua-margem-faixa';
    const faixaBase = document.createElement('div');
    faixaBase.className = 'regua-margem-faixa';
    const spanV = document.createElement('div');
    spanV.className = 'regua-span';
    const spanVTag = document.createElement('span');
    spanVTag.className = 'regua-span-tag';
    spanV.append(spanVTag);
    const cursorV = document.createElement('div');
    cursorV.className = 'regua-cursor';
    reguaV.append(svgV, faixaTopo, faixaBase, spanV, cursorV);

    // Overlay de cotas das bordas
    const margensOverlay = document.createElement('div');
    margensOverlay.className = 'regua-margens-overlay';
    const mzTopo = document.createElement('div'); mzTopo.className = 'regua-mz topo';
    const mzBase = document.createElement('div'); mzBase.className = 'regua-mz base';
    const mzEsq = document.createElement('div'); mzEsq.className = 'regua-mz esq';
    const mzDir = document.createElement('div'); mzDir.className = 'regua-mz dir';
    const pillTopo = document.createElement('span'); pillTopo.className = 'regua-mpill topo';
    const pillBase = document.createElement('span'); pillBase.className = 'regua-mpill base';
    const pillEsq = document.createElement('span'); pillEsq.className = 'regua-mpill esq';
    const pillDir = document.createElement('span'); pillDir.className = 'regua-mpill dir';
    const manchaTag = document.createElement('span'); manchaTag.className = 'regua-mancha-tag';
    margensOverlay.append(mzTopo, mzBase, mzEsq, mzDir, pillTopo, pillBase, pillEsq, pillDir, manchaTag);

    // Projeção de objeto
    const projX1 = document.createElement('div'); projX1.className = 'regua-proj-linha v';
    const projX2 = document.createElement('div'); projX2.className = 'regua-proj-linha v';
    const projY1 = document.createElement('div'); projY1.className = 'regua-proj-linha h';
    const projY2 = document.createElement('div'); projY2.className = 'regua-proj-linha h';
    const elMoldura = document.createElement('div'); elMoldura.className = 'regua-el-moldura';
    const elBadge = document.createElement('div'); elBadge.className = 'regua-el-badge';

    // Paquímetro
    const paquimetro = document.createElement('div');
    paquimetro.className = 'regua-paquimetro';
    const paquimetroRotulo = document.createElement('span');
    paquimetroRotulo.className = 'regua-paquimetro-rotulo';
    paquimetro.append(paquimetroRotulo);

    raiz.append(
      canto, reguaH, reguaV, margensOverlay,
      projX1, projX2, projY1, projY2, elMoldura, elBadge, paquimetro,
    );
    camada.append(raiz);

    const folha: FolhaOverlay = {
      papel, raiz, canto, reguaH, reguaV, svgH, svgV,
      faixaEsq, faixaDir, faixaTopo, faixaBase,
      spanH, spanHTag, spanV, spanVTag, cursorH, cursorV,
      margensOverlay, mzTopo, mzBase, mzEsq, mzDir,
      pillTopo, pillBase, pillEsq, pillDir, manchaTag,
      projX1, projX2, projY1, projY2, elMoldura, elBadge,
      paquimetro, paquimetroRotulo,
      larguraCm: 21, alturaCm: 29.7, pxPorCm: 37.8,
      margens: { topo: 0, base: 0, esq: 0, dir: 0, temMancha: false },
      lado: 'esq',
      chaveSvg: '',
    };

    const ligarFaixaMargem = (
      faixa: HTMLDivElement,
      zona: HTMLDivElement,
      chave: 'topo' | 'base' | 'esq' | 'dir',
      rotulo: string,
    ) => {
      faixa.addEventListener('mouseenter', (ev) => {
        const valor = folha.margens[chave];
        faixa.classList.add('ativa');
        zona.classList.add('ativa');
        margensOverlay.classList.add('espiar');
        tooltip.innerHTML = `<strong>${rotulo}: ${formatar(valor)}</strong><small>Definida pelo template (somente leitura)</small>`;
        tooltip.classList.add('visivel');
        moverTooltip(ev);
      }, { signal });
      faixa.addEventListener('mousemove', moverTooltip, { signal });
      faixa.addEventListener('mouseleave', () => {
        faixa.classList.remove('ativa');
        zona.classList.remove('ativa');
        margensOverlay.classList.remove('espiar');
        tooltip.classList.remove('visivel');
      }, { signal });
    };

    ligarFaixaMargem(faixaEsq, mzEsq, 'esq', 'Margem esquerda');
    ligarFaixaMargem(faixaDir, mzDir, 'dir', 'Margem direita');
    ligarFaixaMargem(faixaTopo, mzTopo, 'topo', 'Margem superior');
    ligarFaixaMargem(faixaBase, mzBase, 'base', 'Margem inferior');

    return folha;
  }

  function limparProjecao(folha: FolhaOverlay | null): void {
    if (!folha) return;
    folha.spanH.classList.remove('visivel');
    folha.spanV.classList.remove('visivel');
    folha.projX1.classList.remove('visivel');
    folha.projX2.classList.remove('visivel');
    folha.projY1.classList.remove('visivel');
    folha.projY2.classList.remove('visivel');
    folha.elMoldura.classList.remove('visivel');
    folha.elBadge.classList.remove('visivel');
  }

  function limparCursor(folha: FolhaOverlay | null): void {
    if (!folha) return;
    folha.cursorH.classList.remove('visivel');
    folha.cursorV.classList.remove('visivel');
  }

  function atualizarAgora(): void {
    rafId = 0;
    if (!algumaCamadaAtiva() || root.dataset.mobileMode !== undefined) {
      camada.hidden = true;
      return;
    }
    camada.hidden = false;

    const areaRect = area.getBoundingClientRect();
    const paginasRect = paginas.getBoundingClientRect();
    const centroPaginas = paginasRect.left + paginasRect.width / 2;
    const modoLadoALado = root.dataset.revista === 'sim' || root.dataset.paginasPares === 'sim';

    const papeisVisiveis = new Set<HTMLElement>();
    const listaPapeis = paginas.querySelectorAll<HTMLElement>(':scope > .papel');

    for (const papel of listaPapeis) {
      const rect = papel.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) continue;
      papeisVisiveis.add(papel);

      let folha = folhas.get(papel);
      if (!folha) {
        folha = criarFolhaOverlay(papel);
        folhas.set(papel, folha);
      }

      const left = rect.left - areaRect.left + area.scrollLeft;
      const top = rect.top - areaRect.top + area.scrollTop;
      const larguraCm = Math.max(1, papel.offsetWidth / PX_PER_CM_CSS);
      const alturaCm = Math.max(1, papel.offsetHeight / PX_PER_CM_CSS);
      const pxPorCm = rect.width / larguraCm;
      const margens = lerMargensDoPapel(papel);

      const centroPapel = rect.left + rect.width / 2;
      const lado: 'esq' | 'dir' = (modoLadoALado && paginasRect.width > rect.width * 1.35 && centroPapel > centroPaginas)
        ? 'dir'
        : 'esq';

      folha.larguraCm = larguraCm;
      folha.alturaCm = alturaCm;
      folha.pxPorCm = pxPorCm;
      folha.margens = margens;
      folha.lado = lado;

      folha.raiz.style.left = `${left}px`;
      folha.raiz.style.top = `${top}px`;
      folha.raiz.style.width = `${rect.width}px`;
      folha.raiz.style.height = `${rect.height}px`;
      folha.raiz.dataset.lado = lado;
      folha.canto.textContent = unidade;

      // Só redesenha o SVG quando escala, tamanho, lado ou unidade mudam
      const chaveSvg = `${larguraCm.toFixed(2)}|${alturaCm.toFixed(2)}|${pxPorCm.toFixed(2)}|${lado}|${unidade}`;
      if (reguasAtivas && folha.chaveSvg !== chaveSvg) {
        folha.chaveSvg = chaveSvg;
        desenharSvgRegua(folha.svgH, 'h', larguraCm, pxPorCm, false);
        desenharSvgRegua(folha.svgV, 'v', alturaCm, pxPorCm, lado === 'dir');
      }

      // Faixas de margem nas réguas e cotas na folha
      const mTopoPx = margens.topo * pxPorCm;
      const mBasePx = margens.base * pxPorCm;
      const mEsqPx = margens.esq * pxPorCm;
      const mDirPx = margens.dir * pxPorCm;

      folha.faixaEsq.style.left = '0px';
      folha.faixaEsq.style.width = `${mEsqPx}px`;
      folha.faixaEsq.hidden = !margens.temMancha || mEsqPx < 1;

      folha.faixaDir.style.right = '0px';
      folha.faixaDir.style.width = `${mDirPx}px`;
      folha.faixaDir.hidden = !margens.temMancha || mDirPx < 1;

      folha.faixaTopo.style.top = '0px';
      folha.faixaTopo.style.height = `${mTopoPx}px`;
      folha.faixaTopo.hidden = !margens.temMancha || mTopoPx < 1;

      folha.faixaBase.style.bottom = '0px';
      folha.faixaBase.style.height = `${mBasePx}px`;
      folha.faixaBase.hidden = !margens.temMancha || mBasePx < 1;

      folha.margensOverlay.hidden = !margens.temMancha;
      if (margens.temMancha) {
        folha.mzTopo.style.height = `${mTopoPx}px`;
        folha.mzBase.style.height = `${mBasePx}px`;
        folha.mzEsq.style.width = `${mEsqPx}px`;
        folha.mzDir.style.width = `${mDirPx}px`;

        folha.pillTopo.style.top = `${mTopoPx / 2}px`;
        folha.pillTopo.textContent = `Sup ${formatar(margens.topo)}`;
        folha.pillBase.style.bottom = `${mBasePx / 2}px`;
        folha.pillBase.textContent = `Inf ${formatar(margens.base)}`;
        folha.pillEsq.style.left = `${mEsqPx / 2}px`;
        folha.pillEsq.textContent = `Esq ${formatar(margens.esq)}`;
        folha.pillDir.style.right = `${mDirPx / 2}px`;
        folha.pillDir.textContent = `Dir ${formatar(margens.dir)}`;

        const utilW = Math.max(0, larguraCm - margens.esq - margens.dir);
        const utilH = Math.max(0, alturaCm - margens.topo - margens.base);
        folha.manchaTag.style.bottom = `${mBasePx + 6}px`;
        folha.manchaTag.style.right = `${mDirPx + 6}px`;
        folha.manchaTag.textContent = `Área útil: ${formatar(utilW)} × ${formatar(utilH)}`;
      }
    }

    // Remove overlays de folhas que saíram do DOM
    for (const [papel, folha] of folhas) {
      if (!papeisVisiveis.has(papel)) {
        if (folhaProjetada === folha) folhaProjetada = null;
        if (folhaCursor === folha) folhaCursor = null;
        folha.raiz.remove();
        folhas.delete(papel);
      }
    }
  }

  function agendarSincronizacao(): void {
    if (rafId) return;
    rafId = window.requestAnimationFrame(atualizarAgora);
  }

  /* ==================== INTERAÇÃO: CURSOR, OBJETOS E PAQUÍMETRO ==================== */
  area.addEventListener('pointermove', (ev) => {
    if (!algumaCamadaAtiva()) return;

    // Arraste do paquímetro
    if (arraste && medirAtivo) {
      const { folha, papelRect, x0, y0 } = arraste;
      const x = Math.max(0, Math.min(papelRect.width, ev.clientX - papelRect.left));
      const y = Math.max(0, Math.min(papelRect.height, ev.clientY - papelRect.top));
      const left = Math.min(x0, x);
      const top = Math.min(y0, y);
      const w = Math.abs(x - x0);
      const h = Math.abs(y - y0);

      folha.paquimetro.style.left = `${left}px`;
      folha.paquimetro.style.top = `${top}px`;
      folha.paquimetro.style.width = `${w}px`;
      folha.paquimetro.style.height = `${h}px`;
      folha.paquimetro.classList.add('visivel');
      const wCm = w / folha.pxPorCm;
      const hCm = h / folha.pxPorCm;
      folha.paquimetroRotulo.textContent = `${formatar(wCm)} × ${formatar(hCm)}`;

      if (reguasAtivas) {
        folha.spanH.style.left = `${left}px`;
        folha.spanH.style.width = `${w}px`;
        folha.spanHTag.textContent = `L: ${formatar(wCm)}`;
        folha.spanH.classList.add('visivel');

        folha.spanV.style.top = `${top}px`;
        folha.spanV.style.height = `${h}px`;
        folha.spanVTag.textContent = `A: ${formatar(hCm)}`;
        folha.spanV.classList.add('visivel');
      }
      return;
    }

    const alvo = ev.target instanceof Element ? ev.target : null;
    const papel = alvo?.closest<HTMLElement>('.papel') ?? null;
    const folha = papel ? folhas.get(papel) ?? null : null;

    if (folhaCursor && folhaCursor !== folha) {
      limparCursor(folhaCursor);
    }
    folhaCursor = folha;

    if (!folha || !papel) {
      limparProjecao(folhaProjetada);
      folhaProjetada = null;
      return;
    }

    const papelRect = papel.getBoundingClientRect();
    if (reguasAtivas) {
      const cx = Math.max(0, Math.min(papelRect.width, ev.clientX - papelRect.left));
      const cy = Math.max(0, Math.min(papelRect.height, ev.clientY - papelRect.top));
      folha.cursorH.style.left = `${cx}px`;
      folha.cursorV.style.top = `${cy}px`;
      folha.cursorH.classList.add('visivel');
      folha.cursorV.classList.add('visivel');
    }

    if (medirAtivo || !reguasAtivas) return;

    const inspecionavel = alvo?.closest<HTMLElement>(SELETOR_INSPECIONAVEL) ?? null;
    if (!inspecionavel || !papel.contains(inspecionavel)) {
      limparProjecao(folhaProjetada);
      folhaProjetada = null;
      return;
    }

    if (folhaProjetada && folhaProjetada !== folha) {
      limparProjecao(folhaProjetada);
    }
    folhaProjetada = folha;

    const eRect = inspecionavel.getBoundingClientRect();
    const x1 = Math.max(0, eRect.left - papelRect.left);
    const x2 = Math.min(papelRect.width, eRect.right - papelRect.left);
    const y1 = Math.max(0, eRect.top - papelRect.top);
    const y2 = Math.min(papelRect.height, eRect.bottom - papelRect.top);
    const w = Math.max(0, x2 - x1);
    const h = Math.max(0, y2 - y1);
    if (w < 4 || h < 4) {
      limparProjecao(folha);
      return;
    }

    const wCm = w / folha.pxPorCm;
    const hCm = h / folha.pxPorCm;
    const utilW = folha.margens.temMancha
      ? Math.max(0.1, folha.larguraCm - folha.margens.esq - folha.margens.dir)
      : folha.larguraCm;
    const pct = Math.min(100, Math.round((wCm / utilW) * 100));

    folha.spanH.style.left = `${x1}px`;
    folha.spanH.style.width = `${w}px`;
    folha.spanHTag.textContent = `L: ${formatar(wCm)}`;
    folha.spanH.classList.add('visivel');

    folha.spanV.style.top = `${y1}px`;
    folha.spanV.style.height = `${h}px`;
    folha.spanVTag.textContent = `A: ${formatar(hCm)}`;
    folha.spanV.classList.add('visivel');

    folha.projX1.style.left = `${x1}px`;
    folha.projX2.style.left = `${x2}px`;
    folha.projY1.style.top = `${y1}px`;
    folha.projY2.style.top = `${y2}px`;
    folha.projX1.classList.add('visivel');
    folha.projX2.classList.add('visivel');
    folha.projY1.classList.add('visivel');
    folha.projY2.classList.add('visivel');

    folha.elMoldura.style.left = `${x1}px`;
    folha.elMoldura.style.top = `${y1}px`;
    folha.elMoldura.style.width = `${w}px`;
    folha.elMoldura.style.height = `${h}px`;
    folha.elMoldura.classList.add('visivel');

    folha.elBadge.innerHTML = `<span>${nomeDoElemento(inspecionavel)}</span> <span class="dim">${formatar(wCm)} × ${formatar(hCm)}</span> <span class="sub">(${pct}% da mancha)</span>`;
    folha.elBadge.style.left = `${Math.max(6, Math.min(papelRect.width - 180, x1))}px`;
    folha.elBadge.style.top = `${Math.max(6, y1 - 26)}px`;
    folha.elBadge.classList.add('visivel');
  }, { signal });

  area.addEventListener('pointerleave', () => {
    limparCursor(folhaCursor);
    folhaCursor = null;
    if (!arraste) {
      limparProjecao(folhaProjetada);
      folhaProjetada = null;
    }
  }, { signal });

  area.addEventListener('pointerdown', (ev) => {
    if (!medirAtivo || ev.button !== 0) return;
    const alvo = ev.target instanceof Element ? ev.target : null;
    const papel = alvo?.closest<HTMLElement>('.papel') ?? null;
    if (!papel) return;
    const folha = folhas.get(papel);
    if (!folha) return;

    ev.preventDefault();
    ev.stopPropagation();

    // Limpa paquímetro de outras páginas
    for (const f of folhas.values()) {
      f.paquimetro.classList.remove('visivel');
      limparProjecao(f);
    }

    const papelRect = papel.getBoundingClientRect();
    const x0 = Math.max(0, Math.min(papelRect.width, ev.clientX - papelRect.left));
    const y0 = Math.max(0, Math.min(papelRect.height, ev.clientY - papelRect.top));
    arraste = { folha, papelRect, x0, y0 };
    folha.paquimetro.style.left = `${x0}px`;
    folha.paquimetro.style.top = `${y0}px`;
    folha.paquimetro.style.width = '0px';
    folha.paquimetro.style.height = '0px';
    folha.paquimetro.classList.add('visivel');
  }, { capture: true, signal });

  window.addEventListener('pointerup', () => {
    arraste = null;
  }, { signal });

  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && medirAtivo) {
      definirMedir(false);
    }
  }, { signal });

  /* ==================== AÇÕES DOS BOTÕES DO MENU EXIBIR ==================== */
  function definirReguas(ativo: boolean): void {
    reguasAtivas = ativo;
    if (!ativo) {
      limparProjecao(folhaProjetada);
      limparCursor(folhaCursor);
    }
    sincronizarAtributosEMenu();
    salvarPreferencias();
    agendarSincronizacao();
  }

  function definirMargens(ativo: boolean): void {
    margensAtivas = ativo;
    sincronizarAtributosEMenu();
    salvarPreferencias();
    agendarSincronizacao();
  }

  function definirMedir(ativo: boolean): void {
    medirAtivo = ativo;
    if (!ativo) {
      arraste = null;
      for (const f of folhas.values()) {
        f.paquimetro.classList.remove('visivel');
        limparProjecao(f);
      }
    }
    sincronizarAtributosEMenu();
    agendarSincronizacao();
  }

  function alternarUnidade(): void {
    unidade = unidade === 'cm' ? 'mm' : 'cm';
    for (const f of folhas.values()) f.chaveSvg = '';
    sincronizarAtributosEMenu();
    salvarPreferencias();
    agendarSincronizacao();
  }

  document.getElementById('reguas-pagina')?.addEventListener('click', () => definirReguas(!reguasAtivas), { signal });
  document.getElementById('reguas-margens')?.addEventListener('click', () => definirMargens(!margensAtivas), { signal });
  document.getElementById('reguas-medir')?.addEventListener('click', () => definirMedir(!medirAtivo), { signal });
  document.getElementById('reguas-unidade')?.addEventListener('click', () => alternarUnidade(), { signal });

  /* ==================== OBSERVADORES DE LAYOUT / ZOOM / MODO ==================== */
  window.addEventListener('artbook:zoom', agendarSincronizacao, { signal });
  window.addEventListener('resize', agendarSincronizacao, { signal });

  const obsPaginas = new MutationObserver(agendarSincronizacao);
  obsPaginas.observe(paginas, { childList: true, attributes: true, attributeFilter: ['style', 'class'] });

  const obsRoot = new MutationObserver(agendarSincronizacao);
  obsRoot.observe(root, {
    attributes: true,
    attributeFilter: [
      'data-revista',
      'data-paginas-pares',
      'data-perfil-documento',
      'data-tema',
      'data-mobile-mode',
      'data-pretextuais-empilhados',
      'data-capitulos-empilhados',
      'data-postextuais-empilhados',
    ],
  });

  const obsResize = typeof ResizeObserver === 'function'
    ? new ResizeObserver(agendarSincronizacao)
    : null;
  obsResize?.observe(paginas);
  obsResize?.observe(area);

  sincronizarAtributosEMenu();
  agendarSincronizacao();

  return {
    sincronizar: agendarSincronizacao,
    destruir() {
      controller.abort();
      obsPaginas.disconnect();
      obsRoot.disconnect();
      obsResize?.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      camada.remove();
      tooltip.remove();
      folhas.clear();
    },
  };
}
