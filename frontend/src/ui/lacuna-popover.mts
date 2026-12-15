// Parte pura do popover de lacunas: ler e montar a marca `resposta|letras` /
// `resposta|40`. Fica fora do DOM para ser testada sem navegador.

export type ModoLacuna = 'traco' | 'letras';

export interface MarcaLacuna {
  resposta: string;
  modo: ModoLacuna;
  /** mm; só vale no traço. null = largura automática. */
  largura: number | null;
}

export const LARGURA_MIN_MM = 5;
export const LARGURA_MAX_MM = 170;

export function lerMarca(valor: string): MarcaLacuna {
  const [resposta = '', ...opcoes] = valor.split('|');
  let modo: ModoLacuna = 'traco';
  let largura: number | null = null;
  for (const o of opcoes.map((x) => x.trim().toLowerCase())) {
    if (o === 'letras') modo = 'letras';
    else if (/^\d+(\.\d+)?$/.test(o)) largura = Number(o);
  }
  return { resposta: resposta.trim(), modo, largura };
}

/** Largura só existe no traço: nas caixinhas o tamanho segue o nº de letras. */
export function montarMarca({ resposta, modo, largura }: MarcaLacuna): string {
  const texto = resposta.replace(/\s+/g, ' ').trim();
  if (modo === 'letras') return `${texto}|letras`;
  if (largura != null && Number.isFinite(largura)) {
    const mm = Math.max(LARGURA_MIN_MM, Math.min(LARGURA_MAX_MM, Math.round(largura)));
    return `${texto}|${mm}`;
  }
  return texto;
}

/** A resposta serve? A sintaxe não comporta `|`, `{`, `}` nem quebra de linha. */
export const respostaValida = (resposta: string): boolean =>
  !!resposta.trim() && !/[|{}\n\r]/.test(resposta);

const CHAVE = 'artbook-lacuna-ultima-v1';
export interface UltimaEscolha { modo: ModoLacuna; largura: number | null }

export function lerUltimaEscolha(armazem: Pick<Storage, 'getItem'> | null): UltimaEscolha {
  try {
    const bruto = armazem?.getItem(CHAVE);
    if (bruto) {
      const o = JSON.parse(bruto);
      return { modo: o.modo === 'letras' ? 'letras' : 'traco', largura: typeof o.largura === 'number' ? o.largura : null };
    }
  } catch { /* preferência ilegível: cai no padrão */ }
  return { modo: 'traco', largura: null };
}

export function guardarUltimaEscolha(armazem: Pick<Storage, 'setItem'> | null, e: UltimaEscolha): void {
  try { armazem?.setItem(CHAVE, JSON.stringify(e)); } catch { /* sem armazenamento: só não lembra */ }
}
