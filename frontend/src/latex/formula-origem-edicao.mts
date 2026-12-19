import { resolverOrigemFormula } from './origem-formula.mts';

export interface OrigemFormula { arquivo: unknown; linha: unknown; ordem: number }
export interface TrocaDeFormula { arquivo: string; de: number; ate: number; texto: string }

// Glifos de matemática que a folha mostra → comando LaTeX. Não existe conversor glifo→LaTeX no projeto
// (`simbolos.mts` e `textoUnicodeParaTex` são texto, não matemática); fora desta tabela, recusa.
const GLIFOS: Record<string, string> = {
  '·': '\\cdot ', '×': '\\times ', '÷': '\\div ', '±': '\\pm ', '−': '-', '≤': '\\leq ', '≥': '\\geq ', '≠': '\\neq ',
  '≈': '\\approx ', '∞': '\\infty ', '∑': '\\sum ', '∫': '\\int ', '√': '\\sqrt ', '→': '\\to ', '∂': '\\partial ',
  'α': '\\alpha ', 'β': '\\beta ', 'γ': '\\gamma ', 'δ': '\\delta ', 'θ': '\\theta ', 'λ': '\\lambda ', 'μ': '\\mu ',
  'π': '\\pi ', 'σ': '\\sigma ', 'φ': '\\varphi ', 'ω': '\\omega ', 'Δ': '\\Delta ', 'Ω': '\\Omega ',
};

/** Texto seguro para gravar no .tex: ASCII puro, ou 100% convertível pela tabela; senão null. */
export function interiorSeguro(texto: string): string | null {
  let saida = '';
  for (const c of texto) {
    if (c.charCodeAt(0) < 128) saida += c;
    else if (Object.hasOwn(GLIFOS, c)) saida += GLIFOS[c];
    else return null;
  }
  return saida.replace(/(\\[A-Za-z]+) {2,}/g, '$1 ').trimEnd();
}

/**
 * Edição da folha → código para uma fórmula em linha com `origem`: troca SÓ o intervalo [de, ate)
 * do conteúdo interno daquela fórmula, no arquivo certo. `linha` é a linha onde a fórmula ABRE
 * (uma só: fórmula que não fecha na mesma linha, `$$` ou ordem fora do alcance devolve null — o
 * chamador então não escreve e avisa). Nunca cai numa busca global do texto.
 */
export function trocaPorOrigem(
  fontes: ReadonlyMap<string, string | undefined>, origem: OrigemFormula, interno: string,
): TrocaDeFormula | null {
  if (typeof origem.arquivo !== 'string') return null;
  const alvo = origem.arquivo;
  const chaves = [...fontes.keys()].filter((c) => c === alvo || c.endsWith('/' + alvo) || alvo.endsWith('/' + c));
  if (chaves.length !== 1) return null;
  const texto = fontes.get(chaves[0]);
  if (texto === undefined) return null;
  const seguro = interiorSeguro(interno);
  if (seguro === null) return null;
  const r = resolverOrigemFormula(texto, Number(origem.linha), origem.ordem);
  return r ? { arquivo: chaves[0], de: r.de, ate: r.ate, texto: seguro } : null;
}

/** Aplica a troca ao texto do arquivo. O saldo desloca os intervalos que vêm depois (ver `resolverOrigemFormula`, recalculado). */
export const aplicarTroca = (fonte: string, t: TrocaDeFormula): string => fonte.slice(0, t.de) + t.texto + fonte.slice(t.ate);

/**
 * A edição só é segura se a fórmula for UMA peça só e sem nome de função: uma fórmula compilada vira
 * vários fragmentos com a mesma origem, e os glifos `cos`, `sin`… não distinguem de `\\cos` (não dá para
 * remontar o LaTeX). Recusa (false) com fragmentos irmãos ou sequências de 2+ letras.
 */
export function edicaoSegura(origem: OrigemFormula, todas: readonly OrigemFormula[], interno: string): boolean {
  const mesma = (o: OrigemFormula): boolean => o.arquivo === origem.arquivo && String(o.linha) === String(origem.linha) && o.ordem === origem.ordem;
  return todas.filter(mesma).length <= 1 && !/[A-Za-z]{2,}/.test(interno);
}
