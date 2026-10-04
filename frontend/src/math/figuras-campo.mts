// filepath: web/src/math/figuras-campo.mts
// ============================================================================
// O CAMPO VETORIAL 2D — o que o SATÉLITE (que o anima na folha) e a EXPORTAÇÃO
// (que tira o PNG dele para o `.tex`) precisam saber em comum:
//
//   * quais TIPOS são de canvas, e não de Plotly;
//   * como a configuração do painel vira propriedade do motor;
//   * como se MONTA o nó do campo (superfície + duas camadas + legenda);
//   * como as duas camadas (mais a legenda) viram um PNG.
//
// Existe para não haver DUAS versões da mesma montagem: a figura da folha e a
// figura do PNG têm de sair iguais, senão o PDF mente sobre o que o autor vê —
// e era exatamente esse o defeito que a exportação de figuras veio consertar.
//
// Módulo de DOM: nada aqui roda no Node.
// ============================================================================

import { TIPOS_DE_CANVAS, campoVetorialDoCandidato, criarCampoVetorial } from './figuras.ts';
import type { CandidatoFigura } from './figuras-opcoes.mts';

// O conjunto dos tipos de canvas mora em `figuras.js` (é a FORMA do campo, sem
// DOM) e é reexportado aqui para quem consome o módulo do campo.
export { TIPOS_DE_CANVAS };

const SEL_CAMADAS = 'canvas.campo-camada';
const SEL_SUPERFICIE = '.campo-superficie';
const SEL_LEGENDA = '.campo-legenda';

/** O papel do livro é branco — é ele que o canvas pinta por baixo. */
const FUNDO_DO_PAPEL = '#ffffff';
/** 1pt em px de CSS (o editor desenha a 96 px/in). */
const PT = 96 / 72;

/** Um `<canvas>` das duas camadas do motor (fundo e partículas). */
function camadaCanvas(classe: string): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.className = `campo-camada ${classe}`;
    return canvas;
}

interface ModeloLegenda {
    colors?: string[];
    entries?: Array<{ label: string }>;
}

export interface NoComCampo extends HTMLElement {
    _campoVetorial?: {
        engine: MotorCampoVetorial;
        destruir?(): void;
    } | null;
}

export interface MotorCampoVetorial {
    palette: string;
    showFieldLines: boolean;
    showGrid: boolean;
    fieldDensity: number;
    setStreamlines(ativo: boolean): void;
    particleCount: number;
    resetParticles(): void;
    particleSpeed: number;
    trailLength: number;
    domain: number;
    powerSaveMode: boolean;
    targetFps: number;
    setViewBounds(bounds: {
        xMin: number | string;
        xMax: number | string;
        yMin: number | string;
        yMax: number | string;
    }): void;
    handleResize(): void;
    setFieldSpec(spec: unknown): void;
    /** O satélite começa/para a animação conforme a figura entra na vista. */
    start(): void;
    stop(): void;
    isPaused: boolean;
    stepFrame(): void;
    destroy(): void;
    legendModel?(): ModeloLegenda;
}

interface ConfiguracaoCampo {
    palette: string;
    showFieldLines: boolean;
    showGrid: boolean;
    fieldDensity: number;
    useStreamlines: boolean;
    particleCount: number;
    particleSpeed: number;
    trailLength: number;
    domain: number;
    powerSaveMode: boolean;
    showLegend: boolean;
    domainXMin?: number | string;
    domainXMax?: number | string;
    domainYMin?: number | string;
    domainYMax?: number | string;
}

interface ResultadoCandidato {
    error?: string;
    spec?: unknown;
}

/**
 * A legenda do campo, a partir do `legendModel()` do motor (a faixa de cores mais
 * o que a cor quer dizer). Quem decide MOSTRAR é o `showLegend` da configuração —
 * o motor sempre devolve o modelo.
 */
function pintarLegenda(el: HTMLDivElement, modelo: ModeloLegenda | null | undefined, mostrar: boolean) {
    if (!mostrar || !modelo) { el.replaceChildren(); el.hidden = true; return; }
    const ciclo = `linear-gradient(90deg, ${(modelo.colors || []).join(', ')})`;
    el.replaceChildren(...(modelo.entries || []).map((entrada) => {
        const cor = document.createElement('span');
        cor.className = 'campo-legenda-cor';
        cor.style.background = ciclo;
        const texto = document.createElement('span');
        texto.textContent = entrada.label;
        const item = document.createElement('span');
        item.className = 'campo-legenda-item';
        item.append(cor, texto);
        return item;
    }));
    el.hidden = false;
}

/**
 * Aplica as configurações EFETIVAS (padrão do tipo + o que o usuário mexeu) no
 * motor. É a mesma ordem de operações do `applyVectorFieldConfigToEngine` do
 * nuwell, pela mesma razão: trocar de camada (partículas ↔ linhas de corrente) e
 * mexer no domínio exige recompor o desenho, e não só escrever a propriedade.
 */
export function aplicarConfigDoCampo(engine: MotorCampoVetorial, ajustes: Record<string, unknown>) {
    const a = ajustes as unknown as ConfiguracaoCampo;
    engine.palette = a.palette;
    engine.showFieldLines = a.showFieldLines;
    engine.showGrid = a.showGrid;
    engine.fieldDensity = a.fieldDensity;
    engine.setStreamlines(Boolean(a.useStreamlines));
    engine.particleCount = a.particleCount;
    engine.resetParticles();
    engine.particleSpeed = a.particleSpeed;
    engine.trailLength = a.trailLength;
    engine.domain = a.domain;
    engine.powerSaveMode = a.powerSaveMode;
    engine.targetFps = a.powerSaveMode ? 30 : 60;
    // A janela digitada (`domain*`; vazio = automático) enquadra o desenho.
    engine.setViewBounds({
        xMin: a.domainXMin ?? '', xMax: a.domainXMax ?? '',
        yMin: a.domainYMin ?? '', yMax: a.domainYMax ?? '',
    });
    engine.handleResize();
}

/**
 * Monta o campo dentro de um nó JÁ no documento (o motor mede o host).
 *
 * Não decide visibilidade nem interação: quem chama é que começa/para o motor
 * (o satélite, pelo observador de visibilidade; a exportação, por alguns
 * quadros).
 *
 * @returns `engine`, `superficie` e `legenda`, ou `{error: string}`.
 */
export async function montarCampo(
    no: HTMLElement,
    { candidato, ajustes }: { candidato: CandidatoFigura; ajustes: Record<string, unknown> },
) {
    const resultado = await (campoVetorialDoCandidato(candidato) as Promise<ResultadoCandidato>);
    if (resultado?.error) return { error: resultado.error };

    const superficie = document.createElement('div');
    superficie.className = 'campo-superficie';
    const fundo = camadaCanvas('campo-fundo');
    const particulas = camadaCanvas('campo-particulas');
    superficie.append(fundo, particulas);
    const legenda = document.createElement('div');
    legenda.className = 'campo-legenda';
    legenda.hidden = true;
    no.append(superficie, legenda);

    const engine = await (criarCampoVetorial({
        host: superficie,
        backgroundCanvas: fundo,
        particleCanvas: particulas,
        // Mexer na legenda muda a ALTURA da superfície: o motor tem de remedir o
        // host, senão o canvas fica com o tamanho de antes de a legenda existir.
        onLegendChange: (modelo: ModeloLegenda | null) => {
            pintarLegenda(legenda, modelo, ajustes.showLegend !== false);
            engine.handleResize();
        },
    }) as Promise<MotorCampoVetorial>);

    engine.setFieldSpec(resultado.spec);
    aplicarConfigDoCampo(engine, ajustes);
    return { engine, superficie, legenda };
}

/** Onde o desenho vive (a superfície), dentro do nó do campo. */
export function superficieDoCampo(no: NoComCampo | null): HTMLDivElement | null {
    return no?.querySelector?.(SEL_SUPERFICIE) || null;
}

/**
 * A legenda desenhada no PNG: a faixa de cores e o texto, na mesma ordem da
 * tela. O `<canvas>` não conhece o DOM, então a legenda (que na folha é HTML) é
 * repintada aqui com a fonte e a cor que ela tem de verdade (`getComputedStyle`),
 * para o PNG não sair diferente da folha logo abaixo do desenho.
 */
function desenharLegenda(
    ctx: CanvasRenderingContext2D,
    no: NoComCampo,
    topoDaFaixa: number,
    escala: number,
) {
    const el = no.querySelector(SEL_LEGENDA);
    if (!(el instanceof HTMLElement) || el.hidden) return;
    const modelo = no._campoVetorial?.engine?.legendModel?.();
    const cores = Array.isArray(modelo?.colors) ? modelo.colors : [];
    const estilo = getComputedStyle(el);
    const tamanho = (parseFloat(estilo.fontSize) || 11) * escala;
    ctx.font = `${tamanho}px ${estilo.fontFamily || 'sans-serif'}`;
    const tinta = estilo.color || '#5A5A5A';
    ctx.textBaseline = 'middle';

    const larguraTotal = Math.max(1, no.clientWidth) * escala;
    const alturaTotal = Math.max(1, no.clientHeight) * escala;
    const meio = (topoDaFaixa + alturaTotal) / 2;

    let x = 0;
    for (const item of el.querySelectorAll('.campo-legenda-item')) {
        if (cores.length) {
            const barra = 20 * PT * escala;
            const gradiente = ctx.createLinearGradient(x, 0, x + barra, 0);
            cores.forEach((cor, i) => gradiente.addColorStop(
                cores.length === 1 ? 0 : i / (cores.length - 1), cor,
            ));
            ctx.fillStyle = gradiente;
            ctx.fillRect(x, meio - 1.5 * escala, barra, 3 * escala);
            ctx.fillStyle = tinta;
            x += barra + 4 * PT * escala;
        }
        const texto = item.textContent || '';
        ctx.fillText(texto, x, meio, Math.max(0, larguraTotal - x));
        x += ctx.measureText(texto).width + 10 * PT * escala;
    }
}

/**
 * O PNG do campo: as duas camadas compostas e a legenda repintada, no tamanho do
 * quadro × `escala` (300 dpi, como as figuras do Plotly).
 *
 * @returns data URL (`data:image/png;base64,…`)
 */
export function pngDoCampo(no: NoComCampo | null, { escala = 1 } = {}): string {
    const superficie = no && superficieDoCampo(no);
    if (!no || !superficie) throw new Error('pngDoCampo: o nó não é um campo vetorial');
    const largura = Math.max(1, Math.round(no.clientWidth * escala));
    const altura = Math.max(1, Math.round(no.clientHeight * escala));
    const saida = document.createElement('canvas');
    saida.width = largura;
    saida.height = altura;
    const ctx = saida.getContext('2d');
    if (!ctx) throw new Error('pngDoCampo: falha ao obter contexto 2d');
    ctx.fillStyle = FUNDO_DO_PAPEL;
    ctx.fillRect(0, 0, largura, altura);

    // A superfície ocupa só o topo do quadro (a legenda fica embaixo), então cada
    // camada é esticada para a faixa dela — e não para o quadro inteiro.
    const faixa = Math.round(superficie.clientHeight * escala);
    for (const camada of no.querySelectorAll(SEL_CAMADAS)) {
        if (!(camada instanceof HTMLCanvasElement)) continue;
        ctx.drawImage(camada, 0, 0, largura, faixa);
    }
    desenharLegenda(ctx, no, faixa, escala);
    return saida.toDataURL('image/png');
}
