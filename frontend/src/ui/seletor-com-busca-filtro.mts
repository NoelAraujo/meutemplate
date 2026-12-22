// filepath: web/src/ui/seletor-com-busca-filtro.mts
// A parte pura do menu com busca (SeletorComBusca.svelte): ler as opções de um
// <select> e filtrá-las ignorando acentos e caixa, com o trecho achado marcado.

export interface OpcaoSeletor {
  valor: string;
  rotulo: string;
  /** Rótulo do <optgroup>, se houver. */
  grupo: string;
  desabilitada: boolean;
}

export interface OpcaoFiltrada extends OpcaoSeletor {
  /** O rótulo partido em volta do trecho buscado (meio vazio sem busca). */
  antes: string;
  meio: string;
  depois: string;
}

/** Acima disto o menu ganha o campo de busca. */
export const LIMIAR_BUSCA = 10;

/** Minúscula e sem acento, CARACTERE A CARACTERE: o índice achado vale no texto original. */
export function dobrar(texto: string): string {
  return [...texto].map((c) => (c.normalize('NFD')[0] ?? c).toLocaleLowerCase('pt-BR')).join('');
}

/** As opções de um <select> (ou de algo com a mesma forma, nos testes). */
export function opcoesDoSelect(select: { options: ArrayLike<{ value: string; text: string; disabled: boolean; parentElement: { tagName: string; label?: string } | null }> }): OpcaoSeletor[] {
  return Array.from(select.options, (o) => ({
    valor: o.value,
    rotulo: o.text,
    grupo: o.parentElement?.tagName === 'OPTGROUP' ? String(o.parentElement.label ?? '') : '',
    desabilitada: o.disabled,
  }));
}

export function filtrarOpcoes(opcoes: readonly OpcaoSeletor[], busca: string): OpcaoFiltrada[] {
  const alvo = dobrar(busca.trim());
  const saida: OpcaoFiltrada[] = [];
  for (const o of opcoes) {
    if (!alvo) { saida.push({ ...o, antes: o.rotulo, meio: '', depois: '' }); continue; }
    const i = dobrar(o.rotulo).indexOf(alvo);
    if (i < 0) continue;
    const chars = [...o.rotulo];
    const n = [...alvo].length;
    saida.push({ ...o, antes: chars.slice(0, i).join(''), meio: chars.slice(i, i + n).join(''), depois: chars.slice(i + n).join('') });
  }
  return saida;
}
