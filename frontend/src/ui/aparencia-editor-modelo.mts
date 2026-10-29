/** Preferências locais da bancada: nunca entram no documento ou na exportação. */
export const CHAVE_APARENCIA = 'meutemplate-aparencia-editor-v1';
export const CHAVES_CORES = ['title', 'titleText', 'ribbon', 'panel', 'canvas', 'text', 'muted', 'border', 'accent', 'onAccent', 'selected'] as const;
export type ChaveCor = typeof CHAVES_CORES[number];
export type PaletaEditor = Record<ChaveCor, string>;
export interface AparenciaEditor { version: 1; colors: PaletaEditor; cardRadius: number; pageRadius: number }
export interface TemaEditor { id: string; nome: string; colors: PaletaEditor }
export const CORES_PADRAO: PaletaEditor = {
  title: '#2b2a29', titleText: '#f5f3f1', ribbon: '#ffffff', panel: '#f3f4fd',
  canvas: '#241026', text: '#24364b', muted: '#5c697a', border: '#dce3ed',
  accent: '#5267d8', onAccent: '#ffffff', selected: '#e8ebfc',
};
export const NOMES_CORES: Record<ChaveCor, string> = {
  title: 'Barra superior', titleText: 'Texto da barra superior', ribbon: 'Fundo do ribbon',
  panel: 'Cartão ativo', canvas: 'Fundo da bancada', text: 'Texto da interface',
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
  return { version: 1, colors: { ...CORES_PADRAO }, cardRadius: 8, pageRadius: 6 };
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
  return next;
}
export function lerAparenciaSalva(bruto: string | null): AparenciaEditor {
  try { return bruto ? importarAparencia(bruto) : aparenciaPadrao(); }
  catch { return aparenciaPadrao(); }
}
export function cssDaAparencia(estado: AparenciaEditor): string {
  return ':root {\n' + CHAVES_CORES.map(k => `  ${TOKENS_CORES[k]}: ${estado.colors[k]};`).join('\n')
    + `\n  --editor-raio-cards: ${estado.cardRadius}px;\n  --editor-raio-paginas: ${estado.pageRadius}px;\n}\n`;
}
/** ColorSpace: https://mycolor.space/?hex=%233D1739&sub=1 (e bases navy/floresta). */
export const TEMAS_EDITOR: readonly TemaEditor[] = [
  {
    "id": "cs-matching",
    "nome": "Ameixa · Matching Gradient",
    "colors": {
      "title": "#3d1739",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#413c6b",
      "text": "#413c6b",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#256497",
      "onAccent": "#ffffff",
      "selected": "#e8e7f2"
    }
  },
  {
    "id": "cs-small",
    "nome": "Ameixa · Small Switch",
    "colors": {
      "title": "#3d1739",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#3d1739",
      "text": "#3d1739",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#7a77a4",
      "onAccent": "#ffffff",
      "selected": "#e8e7f2"
    }
  },
  {
    "id": "cs-classy",
    "nome": "Ameixa · Classy",
    "colors": {
      "title": "#3d1739",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#3e1d00",
      "text": "#3e1d00",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#71492c",
      "onAccent": "#ffffff",
      "selected": "#f5efea"
    }
  },
  {
    "id": "cs-skip",
    "nome": "Ameixa · Skip Gradient",
    "colors": {
      "title": "#3d1739",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#007e82",
      "text": "#3d1739",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#007e82",
      "onAccent": "#ffffff",
      "selected": "#e9f7f6"
    }
  },
  {
    "id": "cs-spot",
    "nome": "Ameixa · Spot",
    "colors": {
      "title": "#3d1739",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#6e4468",
      "text": "#3d1739",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#6e4468",
      "onAccent": "#ffffff",
      "selected": "#ffe6ff"
    }
  },
  {
    "id": "cs-switch",
    "nome": "Ameixa · Switch",
    "colors": {
      "title": "#3d1739",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#3d1739",
      "text": "#3d1739",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#007e82",
      "onAccent": "#ffffff",
      "selected": "#efefdc"
    }
  },
  {
    "id": "navy-spot",
    "nome": "Navy · Spot",
    "colors": {
      "title": "#142d4e",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#142d4e",
      "text": "#142d4e",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#475a7f",
      "onAccent": "#ffffff",
      "selected": "#e1f1ff"
    }
  },
  {
    "id": "navy-matching",
    "nome": "Navy · Matching",
    "colors": {
      "title": "#40456e",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#40456e",
      "text": "#142d4e",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#6c5e8e",
      "onAccent": "#ffffff",
      "selected": "#f4eef8"
    }
  },
  {
    "id": "navy-switch",
    "nome": "Navy · Small Switch",
    "colors": {
      "title": "#142d4e",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#142d4e",
      "text": "#142d4e",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#328c86",
      "onAccent": "#ffffff",
      "selected": "#d9f0ed"
    }
  },
  {
    "id": "navy-classy",
    "nome": "Navy · Classy",
    "colors": {
      "title": "#142d4e",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#142d4e",
      "text": "#4b1d29",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#7f4b56",
      "onAccent": "#ffffff",
      "selected": "#f4ecee"
    }
  },
  {
    "id": "navy-shades",
    "nome": "Navy · Shades",
    "colors": {
      "title": "#3e5276",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#3e5276",
      "text": "#142d4e",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#3e5276",
      "onAccent": "#ffffff",
      "selected": "#e8effc"
    }
  },
  {
    "id": "forest-classy",
    "nome": "Floresta · Classy",
    "colors": {
      "title": "#123c35",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#123c35",
      "text": "#24374e",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#53657f",
      "onAccent": "#ffffff",
      "selected": "#edf1f6"
    }
  },
  {
    "id": "forest-collective",
    "nome": "Floresta · Collective",
    "colors": {
      "title": "#123c35",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#123c35",
      "text": "#2e537b",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#00696f",
      "onAccent": "#ffffff",
      "selected": "#e6f2f2"
    }
  },
  {
    "id": "forest-threedom",
    "nome": "Floresta · Threedom",
    "colors": {
      "title": "#123c35",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#123c35",
      "text": "#6a4327",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#665e8d",
      "onAccent": "#ffffff",
      "selected": "#f0edf6"
    }
  },
  {
    "id": "navy-ouro",
    "nome": "Navy + dourado · Spot",
    "colors": {
      "title": "#142d4e",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#142d4e",
      "text": "#142d4e",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#d9a21b",
      "onAccent": "#142d4e",
      "selected": "#e1f1ff"
    }
  },
  {
    "id": "navy-turquesa",
    "nome": "Navy + turquesa · Cube",
    "colors": {
      "title": "#142d4e",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#142d4e",
      "text": "#142d4e",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#00c6bc",
      "onAccent": "#142d4e",
      "selected": "#fff7d6"
    }
  },
  {
    "id": "navy-vinho",
    "nome": "Navy + vinho · Classy",
    "colors": {
      "title": "#4b1d29",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#142d4e",
      "text": "#4b1d29",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#7f4b56",
      "onAccent": "#ffffff",
      "selected": "#bea5a9"
    }
  },
  {
    "id": "ameixa-menta",
    "nome": "Ameixa + menta · Spot",
    "colors": {
      "title": "#3d1739",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#3d1739",
      "text": "#3d1739",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#00c894",
      "onAccent": "#163c32",
      "selected": "#ffe6ff"
    }
  },
  {
    "id": "menta-ameixa",
    "nome": "Menta + ameixa · Twisted Spot",
    "colors": {
      "title": "#3d1739",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#518071",
      "text": "#3d1739",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#3d1739",
      "onAccent": "#ffffff",
      "selected": "#c8fcea"
    }
  },
  {
    "id": "navy-creme",
    "nome": "Creme + navy + ouro · Switch",
    "colors": {
      "title": "#142d4e",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#f1f1e6",
      "text": "#142d4e",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#142d4e",
      "onAccent": "#ffffff",
      "selected": "#b3c5f0"
    }
  },
  {
    "id": "floresta-lilas",
    "nome": "Floresta + lilás · Spot",
    "colors": {
      "title": "#123c35",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#123c35",
      "text": "#123c35",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#e785fa",
      "onAccent": "#3d1746",
      "selected": "#c4fcf0"
    }
  },
  {
    "id": "lilas-floresta",
    "nome": "Lilás + floresta · Twisted Spot",
    "colors": {
      "title": "#123c35",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#886f8c",
      "text": "#123c35",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#123c35",
      "onAccent": "#ffffff",
      "selected": "#ffe7ff"
    }
  },
  {
    "id": "floresta-violeta",
    "nome": "Floresta + violeta · Threedom",
    "colors": {
      "title": "#6a4327",
      "titleText": "#ffffff",
      "ribbon": "#ffffff",
      "panel": "#fafafa",
      "canvas": "#123c35",
      "text": "#6a4327",
      "muted": "#625c65",
      "border": "#ddd9df",
      "accent": "#665e8d",
      "onAccent": "#ffffff",
      "selected": "#f0edf6"
    }
  }
];
export function temaDaPaleta(colors: PaletaEditor): string | null {
  return TEMAS_EDITOR.find(t => CHAVES_CORES.every(k => t.colors[k].toLowerCase() === colors[k].toLowerCase()))?.id ?? null;
}
