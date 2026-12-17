export const CENAS = {
  tema: 'Fundo do tema',
  noronha: 'Cacimba do Padre',
  vidraca: 'Café na chuva',
  koi: 'Lago de carpas',
  floresta: 'Floresta com neblina',
  lareira: 'Lareira à noite',
  nuvens: 'Pôr do sol',
  neve: 'Neve no lampião',
  incenso: 'Fumaça de incenso',
  nebulosa: 'Espaço profundo',
  aurora: 'Aurora no fiorde',
  oceano: 'Mar sob o luar',
  astrolabio: 'Astrolábio dourado',
  fluxo: 'Seda de tinta',
};

export const CHAVE_FUNDO = 'meutemplate-fundo-editor-v1';

export interface Fundo {
  cena: keyof typeof CENAS;
  velocidade: number;
  veu: number;
  mouse: boolean;
  digitar: boolean;
  pausado: boolean;
}

export function preferenciasFundo(texto: string | null, reduzir = false): Fundo {
  let dados: Partial<Fundo> = {};
  try { dados = JSON.parse(texto ?? '{}') ?? {}; } catch { /* Usa os padrões. */ }
  const { cena, velocidade, veu, mouse, digitar, pausado } = dados;
  return {
    cena: typeof cena === 'string' && Object.hasOwn(CENAS, cena) ? cena : 'tema',
    velocidade: typeof velocidade === 'number' && velocidade >= .2 && velocidade <= 1.8 ? velocidade : 1,
    veu: typeof veu === 'number' && veu >= 0 && veu <= .65 ? veu : 0,
    mouse: typeof mouse === 'boolean' ? mouse : true,
    digitar: typeof digitar === 'boolean' ? digitar : true,
    pausado: typeof pausado === 'boolean' ? pausado : reduzir,
  };
}
