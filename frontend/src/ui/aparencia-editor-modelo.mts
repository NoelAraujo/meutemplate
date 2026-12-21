import { catalogoPadrao } from '../perfis/documento.mts';

/** Preferências locais da bancada: nunca entram no documento ou na exportação. */
export const CHAVE_APARENCIA = 'meutemplate-aparencia-editor-v1';
export const CHAVES_CORES = ['title', 'titleText', 'ribbon', 'panel', 'canvas', 'text', 'muted', 'border', 'accent', 'onAccent', 'selected'] as const;
export type ChaveCor = typeof CHAVES_CORES[number];
export type PaletaEditor = Record<ChaveCor, string>;
export interface AparenciaEditor { version: 1; colors: PaletaEditor; cardRadius: number; pageRadius: number; temaTemplate?: string; perfilTemplate?: string }
export interface TemaEditor { id: string; nome: string; colors: PaletaEditor; grupo?: string }
const CORES_ANTERIORES: PaletaEditor = {
  title: '#2b2a29', titleText: '#f5f3f1', ribbon: '#ffffff', panel: '#f1f3f6',
  canvas: '#292e36', text: '#24364b', muted: '#5c697a', border: '#dce3ed',
  accent: '#475569', onAccent: '#ffffff', selected: '#e7ecf2',
};
export const CORES_PADRAO: PaletaEditor = {
  title: '#ffffff', titleText: '#242424', ribbon: '#ffffff', panel: '#ffffff',
  canvas: '#e6e6e6', text: '#262c35', muted: '#596574', border: '#dedede',
  accent: '#1456cc', onAccent: '#ffffff', selected: '#e5efff',
};
export const NOMES_CORES: Record<ChaveCor, string> = {
  title: 'Barra superior', titleText: 'Texto da barra superior', ribbon: 'Cartão ativo',
  panel: 'Fundo do ribbon', canvas: 'Fundo da bancada', text: 'Texto da interface',
  muted: 'Texto secundário', border: 'Bordas', accent: 'Cor de destaque',
  onAccent: 'Texto sobre o destaque', selected: 'Seleção suave',
};
export const TOKENS_CORES: Record<ChaveCor, string> = {
  title: '--editor-title', titleText: '--editor-title-text', ribbon: '--editor-ribbon',
  panel: '--editor-panel', canvas: '--editor-canvas', text: '--editor-text',
  muted: '--editor-muted', border: '--editor-border', accent: '--editor-accent',
  onAccent: '--editor-on-accent', selected: '--editor-selected',
};
export function aparenciaPadrao(): AparenciaEditor {
  return { version: 1, colors: { ...CORES_PADRAO }, cardRadius: 16, pageRadius: 0 };
}
export function corValida(cor: unknown): cor is string { return typeof cor === 'string' && /^#[0-9a-f]{6}$/i.test(cor); }
function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}
function raioValido(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= 0 && valor <= 16;
}
/** Importação é atômica; nenhuma cor inválida entra na paleta. Aceita o JSON do protótipo. */
export function importarAparencia(bruto: unknown, anterior: AparenciaEditor = aparenciaPadrao()): AparenciaEditor {
  const valor: unknown = typeof bruto === 'string' ? JSON.parse(bruto) : bruto;
  if (!registro(valor)) throw new Error('Escolha um arquivo de paleta JSON.');
  if ('version' in valor && valor.version !== 1) throw new Error('Versão de paleta não reconhecida.');
  const cores = 'colors' in valor ? valor.colors : valor;
  if (!registro(cores)) throw new Error('A paleta precisa conter cores em formato hexadecimal.');
  const next = { ...anterior, colors: { ...anterior.colors } };
  let quantidade = 0;
  for (const key of CHAVES_CORES) {
    if (!(key in cores)) continue;
    if (!corValida(cores[key])) throw new Error(`Cor inválida em “${NOMES_CORES[key]}”. Use # seguido de seis caracteres.`);
    next.colors[key] = cores[key].toLowerCase();
    quantidade++;
  }
  if (!quantidade) throw new Error('Nenhuma cor da interface foi encontrada neste arquivo.');
  for (const key of ['cardRadius', 'pageRadius'] as const) {
    if (!(key in valor)) continue;
    if (!raioValido(valor[key])) throw new Error('O arredondamento deve ser um número inteiro de 0 a 16.');
    next[key] = valor[key];
  }
  if (typeof valor.temaTemplate === 'string' && TEMAS_EDITOR.some(t => t.id === valor.temaTemplate)) next.temaTemplate = valor.temaTemplate;
  if (typeof valor.perfilTemplate === 'string' && catalogoPadrao.some(p => p.id === valor.perfilTemplate)) next.perfilTemplate = valor.perfilTemplate;
  return next;
}
/** A revisão é local e não altera o formato das paletas exportadas. */
export function serializarAparenciaLocal(estado: AparenciaEditor): string {
  return JSON.stringify({ ...estado, revisaoInterface: 2 });
}
export function lerAparenciaSalva(bruto: string | null): AparenciaEditor {
  try {
    if (!bruto) return aparenciaPadrao();
    const salvo: unknown = JSON.parse(bruto);
    const estado = importarAparencia(salvo);
    // Antes da interface curva, salvar as cores também gravava o padrão de 5 px.
    if (registro(salvo) && !('revisaoInterface' in salvo) && salvo.cardRadius === 5) {
      estado.cardRadius = aparenciaPadrao().cardRadius;
    }
    if (CHAVES_CORES.every(k => estado.colors[k] === CORES_ANTERIORES[k])) {
      return { ...estado, colors: { ...CORES_PADRAO } };
    }
    // Atualiza apenas a antiga paleta pronta da USP; ajustes manuais ficam intactos.
    const antigaUSP: PaletaEditor = {
      title: '#1b3a6b', titleText: '#ffffff', ribbon: '#ffffff', panel: '#eef6f7',
      canvas: '#163c47', text: '#183c48', muted: '#496773', border: '#c9dde1',
      accent: '#007884', onAccent: '#ffffff', selected: '#d8eef0',
    };
    return CHAVES_CORES.every(k => estado.colors[k].toLowerCase() === antigaUSP[k])
      ? { ...estado, colors: { ...temaDoPerfil('usp-ifsc').colors } } : estado;
  }
  catch { return aparenciaPadrao(); }
}
export function cssDaAparencia(estado: AparenciaEditor): string {
  return ':root {\n' + CHAVES_CORES.map(k => `  ${TOKENS_CORES[k]}: ${estado.colors[k]};`).join('\n')
    + `\n  --editor-raio-cards: ${estado.cardRadius}px;\n  --editor-raio-paginas: ${estado.pageRadius}px;\n}\n`;
}
/** Paletas da interface inspiradas nas identidades já presentes no catálogo. */
export const TEMAS_EDITOR: readonly TemaEditor[] = [
  { id: 'meutemplate', nome: 'meutemplate', colors: { ...CORES_PADRAO } },
  { id: 'ita', nome: 'ITA', grupo: 'ITA', colors: {
    title: '#153951', titleText: '#ffffff', ribbon: '#ffffff', panel: '#edf3f8',
    canvas: '#142a3c', text: '#203748', muted: '#526677', border: '#cddce7',
    accent: '#1f4e79', onAccent: '#ffffff', selected: '#dceaf5',
  } },
  // Portal IFSC (2026-10-29): azul do cabeçalho e dourado dos botões.
  // https://www2.ifsc.usp.br/portal-ifsc/
  { id: 'usp', nome: 'USP · IFSC', grupo: 'USP', colors: {
    title: '#010337', titleText: '#ffffff', ribbon: '#ffffff', panel: '#f6f6fa',
    canvas: '#ededed', text: '#010337', muted: '#5c5c72', border: '#d8d8e2',
    accent: '#ebaf42', onAccent: '#010337', selected: '#fff0cd',
  } },
  { id: 'unip', nome: 'UNIP', grupo: 'UNIP', colors: {
    title: '#0b4c8c', titleText: '#ffed00', ribbon: '#ffffff', panel: '#f0f4fa',
    canvas: '#122e50', text: '#193953', muted: '#52667b', border: '#ccd9e7',
    accent: '#0b4c8c', onAccent: '#ffffff', selected: '#fff9cf',
  } },
  { id: 'unifesp', nome: 'UNIFESP', grupo: 'UNIFESP', colors: {
    title: '#075735', titleText: '#ffffff', ribbon: '#ffffff', panel: '#edf5f0',
    canvas: '#153b2d', text: '#213e32', muted: '#526b5e', border: '#cbded1',
    accent: '#0b7a4b', onAccent: '#ffffff', selected: '#dcefe3',
  } },
  { id: 'fapesp', nome: 'FAPESP', grupo: 'FAPESP', colors: {
    title: '#014282', titleText: '#ffffff', ribbon: '#ffffff', panel: '#eef2f8',
    canvas: '#18283e', text: '#243a55', muted: '#54657c', border: '#ced9e7',
    accent: '#014282', onAccent: '#ffffff', selected: '#dfeafa',
  } },
];

export function temaDoPerfil(perfil: unknown): TemaEditor {
  const grupo = catalogoPadrao.find(p => p.id === perfil)?.grupo;
  return TEMAS_EDITOR.find(t => t.grupo && t.grupo === grupo) ?? TEMAS_EDITOR[0];
}

/** A bancada começa neutra em cada perfil. Preserva os ajustes locais do perfil atual. */
export function aparenciaDoPerfil(estado: AparenciaEditor, perfil: unknown): AparenciaEditor {
  const tema = TEMAS_EDITOR[0];
  if (estado.perfilTemplate === perfil && estado.temaTemplate !== tema.id &&
      temaDaPaleta(estado.colors) !== estado.temaTemplate) {
    return { ...estado, temaTemplate: tema.id };
  }
  return estado.temaTemplate === tema.id && estado.perfilTemplate === perfil ? estado
    : { ...estado, temaTemplate: tema.id, perfilTemplate: typeof perfil === 'string' ? perfil : undefined, colors: { ...tema.colors } };
}

export function coresEscurasDoTema(tema: TemaEditor): PaletaEditor {
  if (tema.id === 'meutemplate') return {
    title: '#191b1f', titleText: '#ffffff', ribbon: '#24272c', panel: '#292d33',
    canvas: '#15171a', text: '#f1f4fa', muted: '#bdc7d4', border: '#464b53',
    accent: '#94bdff', onAccent: '#102345', selected: '#263f64',
  };
  return {
    ...tema.colors, ribbon: '#202833', panel: '#2b3542', canvas: '#151c25',
    text: '#edf0f8', muted: '#bdc7d4', border: '#536172',
    accent: tema.colors.selected, onAccent: tema.colors.title, selected: tema.colors.title,
  };
}

export function temaDaPaleta(colors: PaletaEditor): string | null {
  return TEMAS_EDITOR.find(t => CHAVES_CORES.every(k => t.colors[k].toLowerCase() === colors[k].toLowerCase()))?.id ?? null;
}
