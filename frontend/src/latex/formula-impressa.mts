import { lerArgumentos } from './leitura.mts';
import { diferenca } from './linhas-impressas.mts';
import { resolverOrigemFormula } from './origem-formula.mts';
import { pecasDoBloco, type Peca } from './paragrafo-impresso.mts';

type Bloco = Parameters<typeof pecasDoBloco>[0];
interface Atualizacao { id: string; texto: string; posLatex: { pecas: Peca[] } }

const esquerda = (s: string) => /^\s*(\w+)\s*=/u.exec(s)?.[1];

/**
 * A legenda pode terminar várias linhas depois da equação. O SyncTeX informa
 * a linha de fechamento, e a captura guarda o LaTeX na peça do sinal de igual.
 * undefined indica prosa; null reserva uma edição matemática ainda sem alvo seguro.
 */
export function formulaImpressa(
  blocos: readonly Bloco[], arquivo: string, antes: string, depois: string,
): Atualizacao | null | undefined {
  const { de, ateAntes, ateDepois } = diferenca(antes, depois);
  const inicio = antes.lastIndexOf('\n', de - 1) + 1;
  const fim = antes.indexOf('\n', de);
  const linha = antes.slice(inicio, fim < 0 ? undefined : fim);
  const expressoes = [...linha.matchAll(/(?<![\\$])\$(?!\$)([^$\n]+)\$(?!\$)/gu)];
  const alvo = expressoes.find((m) => inicio + m.index < de && ateAntes < inicio + m.index + m[0].length);
  if (!alvo) return;
  const pos = inicio + alvo.index;
  const nova = depois.slice(pos, pos + alvo[0].length + ateDepois - ateAntes);
  if (!/^\$[^$\n]+\$$/u.test(nova)) return null;
  const duplicada = expressoes.filter((m) => m[0] === alvo[0]).length > 1;
  const mesmoArquivo = (a: unknown) => typeof a === 'string' && (a === arquivo || a.endsWith('/' + arquivo) || arquivo.endsWith('/' + a));
  const comOrigem = blocos.some((b) => pecasDoBloco(b).some((p) => p.pos.origem && mesmoArquivo(p.pos.origem.arquivo)));
  if (duplicada && !comOrigem) return null;
  const nome = esquerda(alvo[1]);
  const numero = antes.slice(0, inicio).split('\n').length;
  let origem = numero;
  const legenda = antes.lastIndexOf('\\caption', pos);
  if (legenda >= 0) {
    const { fim, obrigatorios: [corpo] } = lerArgumentos(antes, legenda + '\\caption'.length, 1);
    if (corpo && pos >= fim - 1 - corpo.length && pos < fim) origem = antes.slice(0, fim).split('\n').length;
  }
  const candidatas: Atualizacao[] = [];
  for (const bloco of blocos) {
    const posLatex = bloco.dados.posLatex as { pecas?: Peca[] } | undefined;
    if (!posLatex?.pecas?.some((p) => p.latex)) continue;
    const pecas = pecasDoBloco(bloco);
    for (const [i, peca] of pecas.entries()) {
      const { latex, formula, fonte } = peca.pos;
      if (!latex || !formula || !fonte || (fonte[0] !== arquivo && !fonte[0].endsWith('/' + arquivo))) continue;
      // Com origem exata (linha e ordem), o intervalo no fonte decide qual das fórmulas iguais é a editada.
      const exata = peca.pos.origem && mesmoArquivo(peca.pos.origem.arquivo)
        ? resolverOrigemFormula(antes, Number(peca.pos.origem.linha), peca.pos.origem.ordem) : null;
      if (exata && exata.de !== pos + 1) continue;
      if (!exata && duplicada) continue;
      if (!exata && ![numero, origem].some((n) => n >= fonte[1] && n <= fonte[2])) continue;
      let a = i;
      let b = i;
      while (a > 0 && pecas[a - 1].pos.formula === formula) a--;
      while (b + 1 < pecas.length && pecas[b + 1].pos.formula === formula) b++;
      const texto = String(bloco.dados.texto ?? '');
      const inicioPeca = pecas[a].pos.de;
      const fimPeca = pecas[b].pos.ate;
      const atual = texto.slice(inicioPeca, fimPeca);
      if (exata ? false : atual.startsWith('$') ? atual !== alvo[0] : latex !== alvo[1] && (!nome || nome !== esquerda(latex))) continue;
      // A fórmula inteira passa a ser uma única peça de matemática em linha.
      // Preserve as posições compiladas para desfazer e para as próximas teclas.
      const fimNovo = inicioPeca + nova.length;
      const saldo = fimNovo - fimPeca;
      const ajustadas = posLatex.pecas.map((p, j) => {
        if (j < a) return p;
        if (j > b) return { ...p, de: p.de + saldo, ate: p.ate + saldo };
        return { ...p, de: j === a ? inicioPeca : fimNovo, ate: fimNovo };
      });
      candidatas.push({
        id: bloco.id, texto: texto.slice(0, inicioPeca) + nova + texto.slice(fimPeca),
        posLatex: { ...posLatex, pecas: ajustadas },
      });
    }
  }
  return candidatas.length === 1 ? candidatas[0] : null;
}
