import { parseLatex } from '../latex/parser.mts';

export interface Diagnostico {
  de: number; ate: number; tipo: 'aviso' | 'erro' | 'revisar'; mensagem: string; remover?: boolean;
}

export function fimModelo(texto: string): number {
  const inicio = /^\\begin\{document\}$/mu.exec(texto);
  return inicio ? inicio.index + inicio[0].length : 0;
}

const usos = {
  multirow: /\\multirow\b/u,
  graphicx: /\\(?:includegraphics|resizebox|rotatebox|scalebox|graphicspath|DeclareGraphicsExtensions)\b/u,
  svg: /\\(?:includesvg|includeinkscape|svgsetup)\b/u,
  cancel: /\\(?:cancel|bcancel|xcancel|cancelto)\b/u,
  lettrine: /\\lettrine\b/u,
  multicol: /\{multicols\*?\}|\\columnbreak\b/u,
  minted: /\{minted\*?\}|\\(?:mint|mintinline|inputminted|newminted|setminted)\b/u,
};

function semComentarios(s: string): string {
  return s.replace(/\\[%\\]|%[^\n]*/gu, t => t.startsWith('%') ? ' '.repeat(t.length) : t);
}

export function diagnosticar(texto: string, gerado: boolean, fontes: Iterable<string>, original?: string): Diagnostico[] {
  if (gerado && texto === original) return [];
  const itens: Diagnostico[] = [];
  const limpo = semComentarios(texto);
  const inicio = /^\s*\\begin\s*\{document\}/mu.exec(limpo);
  const corpo = inicio ? inicio.index + inicio[0].length : 0;
  const vistos = new Set<string>();
  const projeto = gerado ? '' : semComentarios([...fontes].join('\n'));
  for (const m of limpo.matchAll(/^[ \t]*\\usepackage\b[^\n]*/gmu)) {
    const de = m.index, ate = de + m[0].trimEnd().length;
    if (gerado && de < corpo) continue;
    const pacote = /^\\usepackage\s*(?:\[[^\]]*\]\s*)?\{([^{}]+)\}$/u.exec(m[0].trim());
    if (!pacote) {
      if (/^\\usepackage\s*\{[^{}]+$/u.test(m[0].trim()) && !/^[^{}\\]*\}/u.test(limpo.slice(ate)))
        itens.push({ de, ate, tipo: 'erro', mensagem: 'Falta fechar a chave do pacote.' });
      continue;
    }
    const nome = pacote[1].trim();
    const chave = m[0].trim();
    if (gerado || (corpo && de >= corpo)) {
      itens.push({ de, ate, tipo: 'aviso', mensagem: gerado ? 'O modelo define os pacotes. Esta declaração não altera a folha.' : 'Declare o pacote antes de \\begin{document}.' });
    } else if (vistos.has(chave)) {
      itens.push({ de, ate, tipo: 'revisar', mensagem: 'Declaração repetida neste arquivo.', remover: true });
    } else if (Object.hasOwn(usos, nome) && !usos[nome as keyof typeof usos].test(projeto)) {
      itens.push({ de, ate, tipo: 'revisar', mensagem: 'Nenhum uso direto encontrado nos arquivos TeX. Confira dependências e macros antes de remover.', remover: true });
    }
    vistos.add(chave);
  }
  if (!gerado) return itens;
  const prefixo = '\\documentclass{article}\n\\begin{document}\n';
  const trecho = texto.slice(corpo).split(/^\\end\{document\}/mu)[0];
  let doc;
  try { doc = parseLatex(prefixo + trecho + '\n\\end{document}'); }
  catch { return itens; } // Trecho incompleto durante a digitação.
  // O próprio exportador emite macros internas que o conversor genérico não conhece.
  const linhasDoModelo = new Set(original?.split('\n'));
  const usados = new Set<number>();
  function marcar(origem: number, alvo: string, mensagem: string): void {
    if (!alvo.startsWith('\\')) return;
    let de = limpo.indexOf(alvo, corpo + Math.max(0, origem - prefixo.length));
    while (usados.has(de)) de = limpo.indexOf(alvo, de + alvo.length);
    if (de < 0 || /^\\usepackage\b/u.test(alvo)) return;
    usados.add(de);
    const fim = texto.indexOf('\n', de);
    if (linhasDoModelo.has(texto.slice(texto.lastIndexOf('\n', de) + 1, fim < 0 ? texto.length : fim))) return;
    itens.push({ de, ate: de + alvo.length, tipo: 'aviso', mensagem });
  }
  for (const a of doc.avisos) {
    if (a.codigo === 'latex_literal_inline' && a.trecho) marcar(a.origem ?? 0, a.trecho, a.mensagem);
  }
  for (const d of doc.descartes) {
    if (/^\\(?:[hv]space|[hv]fill|noindent|indent|smallskip|medskip|bigskip|parskip|parindent|kern|hskip|fontsize|linespread)\b/u.test(d.trecho))
      marcar(d.origem, d.trecho, 'O modelo controla a formatação. A folha ignora este ajuste.');
  }
  return itens.sort((a, b) => a.de - b.de);
}
