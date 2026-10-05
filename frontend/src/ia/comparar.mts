/** Compara trechos de blocos sem mutar as entradas. Núcleo puro do F2. */
export interface BlocoComparavel {
  id: string;
  tipo: string;
  dados: Record<string, unknown>;
  coluna?: string;
}

export interface CampoAlterado {
  campo: string;
  antes: string;
  depois: string;
}

export interface Comparacao {
  iguais: string[];
  alterados: Array<{ id: string; campos: CampoAlterado[] }>;
  adicionados: string[];
  removidos: string[];
  movidos: string[];
  remocaoEmMassa: boolean;
  apagamentoTotal: boolean;
  confirmacaoObrigatoria: boolean;
}

const LIMITE_RESUMO = 160;

/** Retorna diferenças por id; a comparação usa os valores completos. */
export function comparar(antes: readonly BlocoComparavel[], depois: readonly BlocoComparavel[]): Comparacao {
  const antesPorId = new Map(antes.map((bloco) => [bloco.id, bloco]));
  const depoisPorId = new Map(depois.map((bloco) => [bloco.id, bloco]));
  const idsAntes = new Set(antesPorId.keys());
  const idsDepois = new Set(depoisPorId.keys());

  const adicionados = depois.filter((bloco) => !idsAntes.has(bloco.id)).map((bloco) => bloco.id);
  const removidos = antes.filter((bloco) => !idsDepois.has(bloco.id)).map((bloco) => bloco.id);
  const comunsAntes = antes.map((bloco) => bloco.id).filter((id) => idsDepois.has(id));
  const comunsDepois = depois.map((bloco) => bloco.id).filter((id) => idsAntes.has(id));
  const movidosSet = idsComOrdemAlterada(comunsAntes, comunsDepois);
  const movidos = comunsDepois.filter((id) => movidosSet.has(id));

  const iguais: string[] = [];
  const alterados: Comparacao['alterados'] = [];
  for (const novo of depois) {
    const original = antesPorId.get(novo.id);
    if (!original) continue;
    const campos = diferencas(original, novo);
    if (campos.length) alterados.push({ id: novo.id, campos });
    else iguais.push(novo.id);
  }

  const remocaoEmMassa = antes.length >= 3 && removidos.length > antes.length / 2;
  const apagamentoTotal = antes.length > 0 && depois.length === 0;
  return {
    iguais, alterados, adicionados, removidos, movidos,
    remocaoEmMassa, apagamentoTotal,
    confirmacaoObrigatoria: remocaoEmMassa || apagamentoTotal,
  };
}

function diferencas(antes: BlocoComparavel, depois: BlocoComparavel): CampoAlterado[] {
  const saida: CampoAlterado[] = [];
  const compararCampo = (campo: string, valorAntes: unknown, valorDepois: unknown) => {
    if (!igual(valorAntes, valorDepois)) {
      saida.push({ campo, antes: resumir(valorAntes), depois: resumir(valorDepois) });
    }
  };
  compararCampo('tipo', antes.tipo, depois.tipo);
  compararCampo('coluna', antes.coluna, depois.coluna);
  const chaves = new Set([...Object.keys(antes.dados ?? {}), ...Object.keys(depois.dados ?? {})]);
  for (const chave of [...chaves].sort()) {
    compararCampo(`dados.${chave}`, antes.dados?.[chave], depois.dados?.[chave]);
  }
  return saida;
}

function igual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length
      && a.every((valor, indice) => igual(valor, b[indice]));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const chavesA = Object.keys(a);
    const chavesB = Object.keys(b);
    return chavesA.length === chavesB.length
      && chavesA.every((chave) => Object.hasOwn(b, chave)
        && igual((a as Record<string, unknown>)[chave], (b as Record<string, unknown>)[chave]));
  }
  return false;
}

function resumir(valor: unknown): string {
  const texto = valor === undefined ? '(ausente)' : typeof valor === 'string'
    ? valor : JSON.stringify(valor) ?? String(valor);
  if (texto.length <= LIMITE_RESUMO) return texto;
  const limite = LIMITE_RESUMO - 1;
  const corte = texto.slice(0, limite);
  const espaco = corte.lastIndexOf(' ');
  return `${corte.slice(0, espaco > limite * 0.65 ? espaco : limite).trimEnd()}…`;
}

/** Marca todos os ids envolvidos numa inversão relativa; adições/remoções já foram filtradas. */
function idsComOrdemAlterada(antes: readonly string[], depois: readonly string[]): Set<string> {
  const posicaoAntes = new Map(antes.map((id, indice) => [id, indice]));
  const movidos = new Set<string>();
  for (let i = 0; i < depois.length; i += 1) {
    for (let j = i + 1; j < depois.length; j += 1) {
      if (posicaoAntes.get(depois[i])! > posicaoAntes.get(depois[j])!) {
        movidos.add(depois[i]);
        movidos.add(depois[j]);
      }
    }
  }
  return movidos;
}
