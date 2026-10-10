// filepath: web/src/math/figuras-opcoes.mjs
// ============================================================================
// AS CONFIGURAÇÕES DA FIGURA — quais existem, para que tipo, e o que é padrão.
//
// Isto é a versão de dados do que o nuwell declara em
// `src/components/overlays/shared/figureConfig/figureConfigSchemas.ts` (o
// mesmo arquivo que gera o modal "Configurações" dos overlays de lá) mais a
// política de escala de `src/lib/math/overlays/plot/candidateAspect.ts`.
//
// Não é cópia literal: o original é TypeScript com i18n, React e campos que só
// existem na apresentação (título, posição da equação, domínio por variável
// digitada). O que veio para cá é o CONJUNTO DE CHAVES que o motor de fato lê
// (`plot-engine-core.js` e os `plots/*.js`), o rótulo em português de cada uma e
// o recorte por tipo de figura. Os ids de tipo seguem o NOSSO registry, com duas
// traduções anotadas em `CAMPOS_POR_TIPO`.
//
// Módulo PURO: a tabela toda tem teste de Node (`figuras-opcoes.test.mjs`), e é
// ele que impede a divergência silenciosa com o motor.
// ============================================================================

// ---------------------------------------------------------------------------
// O formato dos campos de configuração
// ---------------------------------------------------------------------------
// `tipo` é o discriminante da união: `alternancia` (checkbox), `paleta`
// (seletor de cores), `faixa` (controle deslizante) e `numero` (campo de
// janela/domínio). Os demais membros seguem o que o motor lê.

export interface Paleta {
  valor: string;
  label: string;
}

interface CampoComum {
  chave: string;
  label: string;
  dica?: string;
}

export interface CampoAlternancia extends CampoComum {
  tipo: 'alternancia';
  padrao: boolean;
}

export interface CampoPaleta extends CampoComum {
  tipo: 'paleta';
  padrao: string;
  opcoes?: Paleta[];
}

export interface CampoFaixa extends CampoComum {
  tipo: 'faixa';
  padrao: number;
  min: number;
  max: number;
  passo: number;
  unidade?: string;
}

export interface CampoNumero extends CampoComum {
  tipo: 'numero';
  placeholder: string;
  semantics: string;
}

export type Campo = CampoAlternancia | CampoPaleta | CampoFaixa | CampoNumero;

/** O candidato a figura devolvido pelo motor (só o que este módulo lê). */
export interface CandidatoFigura {
  type?: string;
  equalScale?: boolean;
  vars?: string[];
  indepVar?: string;
}

/**
 * As chaves de configuração, com rótulo, padrão e tipo de controle.
 *
 * `showTitle` NÃO está aqui de propósito: no nuwell ele é campo exclusivo do
 * overlay (`PLOT_OVERLAY_ONLY_FIELDS`), porque lá a figura embutida no slide
 * não tem cabeçalho — e aqui menos ainda, que a equação virou a LEGENDA. O
 * motor também não lê `settings.showTitle`: o título vive no `layout`.
 */
type CampoBase = Omit<CampoAlternancia, 'chave'> | Omit<CampoPaleta, 'chave'>;

export const CAMPOS: Record<string, CampoBase> = {
  showGrid: { tipo: 'alternancia', label: 'Mostrar Grade de Fundo', padrao: true },
  showSurfaceGrid: { tipo: 'alternancia', label: 'Mostrar Grade sobre a Superfície', padrao: true },
  showAxisLabels: { tipo: 'alternancia', label: 'Mostrar Numeração dos Eixos', padrao: true },
  showLegend: { tipo: 'alternancia', label: 'Mostrar Legenda da Figura', padrao: true },
  showColorbar: { tipo: 'alternancia', label: 'Mostrar Escala de Cores (Colormap)', padrao: true },
  enforce1to1: { tipo: 'alternancia', label: 'Manter Proporção 1:1 dos Eixos', padrao: false },
  palette: { tipo: 'paleta', label: 'Esquema de Cores do Gráfico', padrao: 'bicolor' },
};

/** Em 3D, o mesmo `enforce1to1` quer dizer 1:1:1 — e o rótulo tem de dizer. */
const ROTULO_3D = {
  enforce1to1: {
    label: 'Manter proporção 1:1:1 dos eixos (esfera redonda)',
    dica: 'Desligado, a caixa assume o formato do quadro e a figura estica para preenchê-lo.',
  },
};

/**
 * Que campos cada tipo de figura oferece. É a `PLOT_FIELD_KEYS_BY_TYPE` do
 * nuwell, com os ids do nosso registry:
 *   ode_1st_order → ode_1st   ·   ode_2nd_order → ode_2nd
 *   line_2d é o CANDIDATO de `explicit_2d`, e por isso não aparece aqui.
 * Tipo fora do mapa recebe TODOS os campos (é o que o nuwell também faz).
 */
export const CAMPOS_POR_TIPO: Record<string, string[]> = {
  explicit_2d: ['showGrid', 'showAxisLabels', 'showLegend', 'enforce1to1'],
  polar: ['showGrid', 'showAxisLabels', 'showLegend', 'enforce1to1'],
  parametric_2d: ['showGrid', 'showAxisLabels', 'showLegend', 'enforce1to1'],
  'ode_1st': ['showGrid', 'showAxisLabels', 'showLegend', 'enforce1to1'],
  'ode_2nd': ['showGrid', 'showAxisLabels', 'showLegend', 'enforce1to1'],
  // `vector_field_2d` NÃO entra aqui: ele tem esquema especializado
  // (`ESQUEMAS_ESPECIALIZADOS`), quem manda em `camposDoTipo`. A entrada
  // genérica que existia neste lugar (`showGrid`, `showAxisLabels`,
  // `enforce1to1`) era dado morto e divergia do que o painel mostra.
  definite_integral: ['showGrid', 'showAxisLabels', 'showLegend', 'enforce1to1'],
  indefinite_integral: ['showGrid', 'showAxisLabels', 'showLegend', 'enforce1to1'],
  // 3D: grade da superfície, escala de cores e a caixa 1:1:1.
  surface_3d: ['showGrid', 'showSurfaceGrid', 'showAxisLabels', 'showColorbar', 'enforce1to1', 'palette'],
  surface_3d_pm: ['showGrid', 'showSurfaceGrid', 'showAxisLabels', 'showColorbar', 'enforce1to1', 'palette'],
  parametric_3d: ['showGrid', 'showSurfaceGrid', 'showAxisLabels', 'showColorbar', 'enforce1to1', 'palette'],
  parametric_surface_3d: ['showGrid', 'showSurfaceGrid', 'showAxisLabels', 'showColorbar', 'enforce1to1', 'palette'],
  vector_field_3d: ['showGrid', 'showSurfaceGrid', 'showAxisLabels', 'showColorbar', 'enforce1to1', 'palette'],
  // Mapa de contorno e EDP: escala de cores, mas sem grade de superfície.
  // `enforce1to1` pode ser desligado quando o painel é retangular; manter a
  // opção no conjunto aceito também faz a normalização preservá-la.
  contour_map: ['showGrid', 'showAxisLabels', 'showColorbar', 'enforce1to1', 'palette'],
  pde_heat: ['showGrid', 'showAxisLabels', 'showColorbar', 'palette'],
};

/** Tipos de exibição 3D, que trocam o rótulo do `enforce1to1`. */
const TIPOS_3D = new Set(['surface_3d', 'surface_3d_pm', 'parametric_3d',
  'parametric_surface_3d', 'vector_field_3d']);

/**
 * Tipos cujo PADRÃO é escala igual entre os eixos — a `EQUAL_SCALE_TYPES` do
 * `candidateAspect.ts` do nuwell, mais o `equalScale: true` que o candidato
 * pode declarar (é o que o solver de cônicas faz).
 *
 * Isto é o padrão, não uma imposição: para a integral definida e para as
 * funções explícitas o padrão é DESLIGADO, porque forçar 1:1 estoura o X para
 * caber a altura e esmaga a curva num risco no centro. Era exatamente o defeito
 * que aparecia na figura da integral antes de esta tabela existir.
 */
const TIPOS_ESCALA_IGUAL = new Set([
  'surface_3d', 'surface_3d_pm', 'parametric_3d', 'parametric_surface_3d',
  'vector_field_3d',
  'parametric_2d', 'contour_map', 'pde_heat',
]);

/** O candidato (ou o tipo dele) pede escala igual entre os eixos? */
export function candidatoPedeEscalaIgual(candidate: CandidatoFigura | null): boolean {
  if (!candidate || typeof candidate !== 'object') return false;
  if (candidate.equalScale === true) return true;
  return TIPOS_ESCALA_IGUAL.has(String(candidate.type || ''));
}

/** Escala igual? Aceita o tipo do registry ou o tipo do candidato. */
export function tipoPedeEscalaIgual(tipo: string, candidate: CandidatoFigura | null = null): boolean {
  if (candidatoPedeEscalaIgual(candidate)) return true;
  return TIPOS_ESCALA_IGUAL.has(String(tipo || ''));
}

// ---------------------------------------------------------------------------
// Janela (enquadrar) x domínio (recortar a amostra)
// ---------------------------------------------------------------------------
// A distinção é a que o próprio nuwell documenta como crítica: `window` mexe só
// no `range` do Plotly (não reamostra nada) e `domain` substitui o recorte da
// malha. Trocar as duas dá o "digitei e não mudou nada".
//
//   WINDOW_2D_TYPES     → `windowXMin/Max`, `windowYMin/Max`
//   SURFACE_DOMAIN_TYPES → `domainXMin/Max`, `domainYMin/Max` (+ Z, se 3D)
const JANELA_2D = new Set([
  'explicit_2d', 'polar', 'parametric_2d', 'linear_constraint',
  'ode_1st', 'ode_2nd', 'definite_integral', 'indefinite_integral',
]);

const DOMINIO_DA_MALHA = new Set([
  'surface_3d', 'surface_3d_pm', 'contour_map', 'parametric_surface_3d',
  'parametric_3d', 'pde_heat', 'vector_field_2d', 'vector_field_3d',
]);

const DOMINIO_3D = new Set(['vector_field_3d']);

/** O texto do campo vazio é "automático", como no nuwell. */
export const AUTO = 'auto';

function campoNumerico(chave: string, label: string, { dica, semantics }: { dica: string; semantics: string; }): CampoNumero {
  return { chave, tipo: 'numero', label, placeholder: AUTO, dica, semantics };
}

/** Os nomes das variáveis do candidato, para os rótulos dos campos numéricos. */
function variaveis(candidate: CandidatoFigura | null) {
  const v = Array.isArray(candidate?.vars) ? candidate.vars : [];
  return {
    v1: v[0] || candidate?.indepVar || 'x',
    v2: v[1] || 'y',
    v3: v[2] || 'z',
  };
}

function camposNumericos(tipo: string, candidate: CandidatoFigura | null): CampoNumero[] {
  const { v1, v2, v3 } = variaveis(candidate);
  if (JANELA_2D.has(tipo)) {
    const dica = 'Enquadra a janela do gráfico. Não recorta a amostra: vazio = automático.';
    return [
      campoNumerico('windowXMin', `${v1} mínimo`, { dica, semantics: 'window' }),
      campoNumerico('windowXMax', `${v1} máximo`, { dica, semantics: 'window' }),
      campoNumerico('windowYMin', `${v2} mínimo`, { dica, semantics: 'window' }),
      campoNumerico('windowYMax', `${v2} máximo`, { dica, semantics: 'window' }),
    ];
  }
  if (DOMINIO_DA_MALHA.has(tipo)) {
    const dica = 'Fixam o recorte da malha amostrada. Vazio = domínio da equação, ou ±5.';
    const campos = [
      campoNumerico('domainXMin', `${v1} mínimo`, { dica, semantics: 'domain' }),
      campoNumerico('domainXMax', `${v1} máximo`, { dica, semantics: 'domain' }),
      campoNumerico('domainYMin', `${v2} mínimo`, { dica, semantics: 'domain' }),
      campoNumerico('domainYMax', `${v2} máximo`, { dica, semantics: 'domain' }),
    ];
    if (DOMINIO_3D.has(tipo)) {
      campos.push(
        campoNumerico('domainZMin', `${v3} mínimo`, { dica, semantics: 'domain' }),
        campoNumerico('domainZMax', `${v3} máximo`, { dica, semantics: 'domain' }),
      );
    }
    return campos;
  }
  return [];
}

// ---------------------------------------------------------------------------
// Esquemas ESPECIALIZADOS — por VIEW, e não pelo tipo do candidato
// ---------------------------------------------------------------------------
// Nem toda figura do nuwell passa pelo `getPlotSchemaForType`. O CAMPO VETORIAL
// 2D tem esquema PRÓPRIO (`VECTOR_FIELD_SCHEMA` + `getVectorFieldSchema`) porque
// quem o desenha não é o motor Plotly, e sim o motor de CANVAS com partículas
// (`vendor/.../vector-field/vector-field-engine.js`). As chaves abaixo são as
// PROPRIEDADES que aquele motor lê — há um teste que varre o fonte vendorizado e
// reprova campo que o motor ignora, que é o defeito de "mexi e não mudou nada".
//
// O recorte é o do `getVectorFieldSchema('inline')`: fora o `showTitle` (só
// existe no overlay do nuwell — a figura da folha não tem cabeçalho, porque a
// equação é a legenda) e dentro os quatro `domain*`, que vêm do esquema por tipo
// (é o `getVectorFieldSchema` que os anexa, ver `figureConfigSchemas.ts`).

/** Um controle deslizante, com faixa e passo — o `type: 'range'` do nuwell. */
function campoFaixa(chave: string, label: string, { padrao, min, max, passo, unidade, dica }: {
  padrao: number;
  min: number;
  max: number;
  passo: number;
  unidade?: string;
  dica?: string;
}): CampoFaixa {
  return { chave, tipo: 'faixa', label, padrao, min, max, passo, unidade, dica };
}

/** As configurações do Campo Vetorial 2D, na ordem do nuwell. */
export const CAMPOS_DO_CAMPO_VETORIAL: (CampoAlternancia | CampoPaleta | CampoFaixa)[] = [
  { chave: 'showFieldLines', tipo: 'alternancia', label: 'Linhas de fundo (campo estático)',
    padrao: true,
    dica: 'A grade de setas que mostra a direção do campo em cada ponto, por baixo das partículas.' },
  campoFaixa('fieldDensity', 'Densidade das linhas de fundo',
    { padrao: 18, min: 8, max: 32, passo: 1 }),
  // Ligado por padrão (no nuwell nasce desligado): a figura vai para uma FOLHA,
  // que se lê parada e se imprime, e partículas rodando ao lado do texto
  // distraem e gastam quadro. A animação fica a um clique, para quem quiser.
  { chave: 'useStreamlines', tipo: 'alternancia', label: 'Linhas de corrente (sem animação)',
    padrao: true,
    dica: 'Mostra o campo com linhas de corrente estáticas de espaçamento constante '
      + '(Jobard–Lefer). Desligue para ver as partículas animadas.' },
  { chave: 'showGrid', tipo: 'alternancia', label: 'Mostrar grade cartesiana', padrao: true },
  { chave: 'palette', tipo: 'paleta', label: 'Paleta de Cores', padrao: 'bicolor' },
  campoFaixa('particleCount', 'Quantidade de Partículas',
    { padrao: 1400, min: 100, max: 4000, passo: 100 }),
  campoFaixa('particleSpeed', 'Velocidade do Fluxo',
    { padrao: 1, min: 0.1, max: 3, passo: 0.1, unidade: 'x' }),
  campoFaixa('trailLength', 'Comprimento do Rastro',
    { padrao: 0.92, min: 0.5, max: 0.99, passo: 0.01 }),
  campoFaixa('domain', 'Domínio (±)',
    { padrao: 4, min: 0.3, max: 30, passo: 0.1 }),
  { chave: 'showLegend', tipo: 'alternancia', label: 'Mostrar legenda', padrao: true },
  { chave: 'powerSaveMode', tipo: 'alternancia', label: 'Limitar taxa de quadros (30 FPS)',
    padrao: true },
];

/**
 * Todos os tipos de figura que o motor do nuwell sabe desenhar (os ids do
 * registry dele, que são os gravados em `dados.figura.tipo`). É o `enum` do
 * schema que a IA recebe: tipo fora daqui não desenha. Um teste confere esta
 * lista contra o bundle (`vendor/nuwell-plot/motor.mjs`), para atualizar o
 * motor e esquecer daqui falhar no Node, e não na mão de quem escreve.
 */
export const TIPOS_DE_FIGURA: readonly string[] = Object.freeze([
  'explicit_2d', 'polar', 'parametric_2d', 'linear_constraint',
  'ode_1st', 'ode_2nd', 'definite_integral', 'indefinite_integral',
  'surface_3d', 'surface_3d_pm', 'parametric_3d', 'parametric_surface_3d',
  'contour_map', 'pde_heat', 'vector_field_2d', 'vector_field_3d',
]);

/**
 * Tipo do registry -> esquema especializado. Quem não está aqui usa o recorte
 * genérico (`CAMPOS_POR_TIPO`), que é o caminho de sempre.
 */
export const ESQUEMAS_ESPECIALIZADOS: Record<string, { titulo: string; campos: Campo[] }> = {
  vector_field_2d: {
    titulo: 'Configurações do Campo Vetorial',
    campos: CAMPOS_DO_CAMPO_VETORIAL,
  },
};

/** O título do bloco de configurações deste tipo (o do nuwell), ou `null`. */
export function tituloDasConfiguracoes(tipo: unknown): string | null {
  return ESQUEMAS_ESPECIALIZADOS[String(tipo ?? '')]?.titulo ?? null;
}

// ---------------------------------------------------------------------------
// Paletas
// ---------------------------------------------------------------------------
// A lista do seletor é a `HEATMAP_PALETTES` do nuwell (rótulos em português) —
// as mesmas chaves que o motor aceita em `settings.palette`, mais o sufixo
// `_reversed` que ele entende sem estar na lista.
export const PALETAS: Paleta[] = [
  { valor: 'bicolor', label: 'Bicromático' },
  { valor: 'monochrome', label: 'Monocromático' },
  { valor: 'viridis', label: 'Viridis' },
  { valor: 'gnuplot', label: 'Gnuplot' },
  { valor: 'plasma', label: 'Plasma' },
  { valor: 'inferno', label: 'Inferno' },
  { valor: 'magma', label: 'Magma' },
  { valor: 'cividis', label: 'Cividis' },
  { valor: 'jet', label: 'Jet' },
  { valor: 'hot', label: 'Hot' },
  { valor: 'cool', label: 'Cool' },
  { valor: 'rainbow', label: 'Rainbow' },
  { valor: 'copper', label: 'Copper' },
  { valor: 'ylorrd', label: 'YlOrRd' },
  { valor: 'bluered', label: 'Blue-Red' },
  { valor: 'greens', label: 'Greens' },
  { valor: 'reds', label: 'Reds' },
  { valor: 'spectral', label: 'Spectral' },
  { valor: 'rdylbu', label: 'RdYlBu' },
  { valor: 'prgn', label: 'PRGn (Roxo-Verde)' },
  { valor: 'brbg', label: 'BrBG (Marrom-Teal)' },
  { valor: 'pastel', label: 'Pastel' },
  { valor: 'set1', label: 'Set 1' },
  { valor: 'paired', label: 'Paired' },
  { valor: 'dark2', label: 'Dark 2' },
];

/**
 * Os campos que a interface deve mostrar para este tipo, na ordem.
 * @param tipo id do registry (ex.: 'definite_integral')
 * @param candidate o candidato escolhido (pelos nomes das variáveis)
 */
export function camposDoTipo(tipo: string, candidate: CandidatoFigura | null = null): Campo[] {
  // Especializado (campo vetorial 2D): o esquema da VIEW manda, e os numéricos
// de domínio continuam vindo do tipo — é o mesmo `concat` do
// `getVectorFieldSchema` do nuwell. A lista de paletas entra aqui, e não na
// tabela, porque `PALETAS` é declarada mais abaixo (e a tabela é dado puro).
const especial = ESQUEMAS_ESPECIALIZADOS[tipo];
  if (especial) {
    const campos: Campo[] = especial.campos.map((campo) => (campo.tipo === 'paleta'
      ? { ...campo, opcoes: PALETAS } : campo));
    return [...campos, ...camposNumericos(tipo, candidate)];
  }
  const chaves = CAMPOS_POR_TIPO[tipo] || Object.keys(CAMPOS);
  const tresD = TIPOS_3D.has(tipo);
  const campos: Campo[] = chaves.map((chave) => {
    const base = CAMPOS[chave];
    const override = tresD ? ROTULO_3D[chave as keyof typeof ROTULO_3D] : null;
    return {
      chave,
      tipo: base.tipo,
      label: base.label,
      padrao: chave === 'enforce1to1' ? tipoPedeEscalaIgual(tipo, candidate) : base.padrao,
      ...(base.tipo === 'paleta' ? { opcoes: PALETAS } : {}),
      ...(override || {}),
    } as Campo;
  });
  return [...campos, ...camposNumericos(tipo, candidate)];
}

/**
 * O número de um campo de FAIXA (`range`): fora da faixa é aparado, e lixo cai
 * no padrão. Vazio também — no nuwell o `<input type="range">` nunca fica vazio,
 * e um documento editado à mão não pode virar um campo com `NaN`.
 */
export function numeroDaFaixa(campo: { padrao: number; max: number; min: number; }, bruto: unknown): number {
  const texto = String(bruto ?? '').replace(',', '.').trim();
  if (texto === '') return campo.padrao;
  const n = Number(texto);
  if (!Number.isFinite(n)) return campo.padrao;
  return Math.min(campo.max, Math.max(campo.min, n));
}

/**
 * As opções que vão para o motor: o padrão de cada campo que o tipo oferece, o
 * `enforce1to1` do tipo (que vale MESMO quando o tipo não mostra o campo —
 * `pde_heat` não o mostra e é 1:1 por padrão), e por cima
 * o que o usuário mexeu.
 *
 * Campo numérico vazio NÃO entra: vazio é "automático", e o motor decide.
 */
export interface OpcoesEntrada {
  tipo: string;
  candidate?: CandidatoFigura | null;
  opcoes?: Record<string, unknown>;
}

export function opcoesEfetivas({ tipo, candidate = null, opcoes = {} }: OpcoesEntrada): Record<string, unknown> {
  const efetivas: Record<string, unknown> = { enforce1to1: tipoPedeEscalaIgual(tipo, candidate) };
  for (const campo of camposDoTipo(tipo, candidate)) {
    if (campo.chave === 'enforce1to1') continue;
    const escolhido = opcoes?.[campo.chave];
    if (campo.tipo === 'faixa') {
      // A faixa vai para o motor como NÚMERO: o motor compara com `!==` e faz
// conta com ela (a string '18' passaria na comparação por acidente e
// quebraria a aritmética adiante).
efetivas[campo.chave] = numeroDaFaixa(campo, escolhido);
      continue;
    }
    if (campo.tipo === 'numero') {
      // Vazio é "automático": a chave nem entra, e o motor decide o recorte.
      const texto = String(escolhido ?? '').trim();
      if (texto !== '') efetivas[campo.chave] = texto;
      continue;
    }
    efetivas[campo.chave] = escolhido === undefined || escolhido === ''
      ? campo.padrao
      : escolhido;
  }
  if (opcoes?.enforce1to1 !== undefined) efetivas.enforce1to1 = !!opcoes.enforce1to1;
  return efetivas;
}

/**
 * Só o que o usuário MEXEU, para gravar no documento.
 *
 * Guardar a diferença (e não o retrato inteiro) é o que permite um padrão
 * melhor chegar depois a quem nunca mexeu naquele campo — e mantém o
 * `projeto.ndjson` legível.
 */
export function opcoesAlteradas({ tipo, candidate = null, opcoes = {} }: OpcoesEntrada): Record<string, unknown> {
  const padroes = opcoesEfetivas({ tipo, candidate, opcoes: {} });
  const delta: Record<string, unknown> = {};
  for (const campo of camposDoTipo(tipo, candidate)) {
    const valor = opcoes?.[campo.chave];
    if (valor === undefined) continue;
    if (campo.tipo === 'faixa') {
      // O delta guarda o NÚMERO aparado (é o que `opcoesEfetivas` devolve), e só
      // quando difere do padrão do tipo — voltar ao padrão tira a chave.
      const n = numeroDaFaixa(campo, valor);
      if (n !== padroes[campo.chave]) delta[campo.chave] = n;
      continue;
    }
    if (campo.tipo === 'numero') {
      if (String(valor).trim() !== '') delta[campo.chave] = String(valor).trim();
      continue;
    }
    if (valor !== padroes[campo.chave]) delta[campo.chave] = valor;
  }
  if (opcoes?.enforce1to1 !== undefined && !!opcoes.enforce1to1 !== padroes.enforce1to1) {
    delta.enforce1to1 = !!opcoes.enforce1to1;
  }
  return delta;
}

/** A paleta é uma das oferecidas (ou o `_reversed` de uma delas)? */
export function paletaValida(valor: unknown) {
  const chave = String(valor ?? '').replace(/_reversed$/, '');
  return PALETAS.some((p) => p.valor === chave);
}

/**
 * Saneia o `opcoes` que veio do documento: só chaves que o tipo conhece, com o
 * valor no formato certo. Um `projeto.ndjson` editado à mão (ou salvo por uma
 * versão futura) não pode virar figura torta nem derrubar o desenho.
 *
 * Campo numérico aceita texto e vira texto: quem converte é o motor
 * (`toDomainBound`), que trata vazio como "automático".
 */
export function normalizarOpcoes(tipo: string, opcoes: unknown): Record<string, unknown> {
  if (!opcoes || typeof opcoes !== 'object') return {};
  const validos = new Map(camposDoTipo(tipo).map((c) => [c.chave, c]));
  const limpo: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(opcoes)) {
    const campo = validos.get(chave);
    if (!campo) continue;
    if (campo.tipo === 'alternancia') {
      if (typeof valor === 'boolean') limpo[chave] = valor;
    } else if (campo.tipo === 'paleta') {
      if (paletaValida(valor)) limpo[chave] = String(valor);
    } else if (campo.tipo === 'faixa') {
      // A faixa é o único campo que vira NÚMERO no documento (o `numero` guarda
      // texto de propósito: vazio é "automático" e quem interpreta é o motor).
      const texto = String(valor ?? '').replace(',', '.').trim();
      const n = Number(texto);
      if (texto !== '' && Number.isFinite(n)) {
        limpo[chave] = Math.min(campo.max, Math.max(campo.min, n));
      }
    } else {
      const texto = String(valor ?? '').trim();
      if (texto !== '' && Number.isFinite(Number(texto))) limpo[chave] = texto;
    }
  }
  return limpo;
}
