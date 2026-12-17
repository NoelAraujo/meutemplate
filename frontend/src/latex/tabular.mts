/** Divisão do conteúdo de `tabular`/`longtable` em linhas e células, sem converter o texto. */
import { lerArgumentos, lerGrupo, pularEspacos } from './leitura.mts';
import type { Ambiente } from './leitura.mts';

/** Argumentos antes do conteúdo: largura (quando há) e especificação das colunas. */
const ARGUMENTOS_INICIAIS: Record<string, number> = {
  tabular: 1, 'tabular*': 2, tabularx: 2, tabulary: 2, longtable: 1, supertabular: 1,
};

export const TABELA_INTERNA = /^(?:tabular\*?|tabularx|tabulary|longtable|supertabular)$/u;

const GRUPO = String.raw`\{(?:[^{}]|\{[^{}]*\})*\}`;
const REGUAS = new RegExp(
  String.raw`\\(?:(?:toprule|midrule|bottomrule)(?:\[[^\]]*\])?|(?:hline|hhline${GRUPO}|noalign\s*${GRUPO}|arrayrulecolor${GRUPO})`
  + String.raw`|(?:cline|cmidrule)(?:\[[^\]]*\])?(?:\([^)]*\))?\s*${GRUPO}|addlinespace(?:\[[^\]]*\])?`
  + String.raw`|specialrule(?:${GRUPO}){3}|rowcolor(?:\[[^\]]*\])?${GRUPO}|rowcolors(?:${GRUPO}){3})(?![A-Za-z])`, 'gu');

/** Linhas e células, respeitando chaves, matemática e ambientes aninhados. */
export function dividirTabela(texto: string): string[][] {
  const linhas: string[][] = [];
  let celulas: string[] = [];
  let inicio = 0;
  let nivel = 0;
  let matematica = false;
  const marcador = /\\(?:(begin|end)\s*\{[^{}]*\}|(\\\*?|tabularnewline(?![A-Za-z]))\s*(?:\[[^\]]*\])?|[\s\S])/uy;

  const fecharCelula = (fim: number, proximo: number): void => {
    celulas.push(texto.slice(inicio, fim).trim());
    inicio = proximo;
  };
  const fecharLinha = (fim: number, proximo: number): void => {
    fecharCelula(fim, proximo);
    if (celulas.some(Boolean)) linhas.push(celulas);
    celulas = [];
  };

  for (let i = 0; i < texto.length;) {
    const caractere = texto[i];
    if (caractere === '\\') {
      marcador.lastIndex = i;
      const achado = marcador.exec(texto);
      const fim = achado ? marcador.lastIndex : i + 1;
      if (achado?.[1]) nivel += achado[1] === 'begin' ? 1 : -1;
      else if (achado?.[2] && nivel === 0) fecharLinha(i, fim);
      i = fim;
      continue;
    }
    if (caractere === '{') nivel++;
    else if (caractere === '}') nivel--;
    else if (caractere === '$') matematica = !matematica;
    else if (caractere === '&' && nivel === 0 && !matematica) fecharCelula(i, i + 1);
    i++;
  }
  fecharLinha(texto.length, texto.length);
  return linhas;
}

/** Só o conteúdo que aparece: sem cabeçalho de continuação nem rodapé do `longtable`. */
function corpoDaLongtable(corpo: string): string {
  const fimDoCabecalho = /\\(?:endfirsthead|endhead)(?![A-Za-z])/u.exec(corpo);
  if (!fimDoCabecalho) return corpo;
  const marcas = [...corpo.matchAll(/\\(?:endfirsthead|endhead|endfoot|endlastfoot)(?![A-Za-z])/gu)];
  const ultima = marcas[marcas.length - 1];
  return corpo.slice(0, fimDoCabecalho.index) + corpo.slice(ultima.index + ultima[0].length);
}

export interface TabelaLida { linhas: string[][]; cabecalho: boolean }

/** Régua logo depois da primeira linha: é o que separa o cabeçalho. */
function temCabecalho(conteudo: string): boolean {
  return /^(?:(?!\\\\)[\s\S])*\\\\(?:\[[^\]]*\])?\s*\\(?:midrule|hline|cmidrule|cline|specialrule|end(?:first)?head)/u
    .test(conteudo.replace(/^(?:\s*\\(?:toprule|hline|rowcolor(?:\[[^\]]*\])?\{[^}]*\}))+/u, ''));
}

/** Linhas de um ambiente de tabela; `null` sem especificação de colunas. */
export function lerTabela(ambiente: Ambiente): TabelaLida | null {
  const quantidade = ARGUMENTOS_INICIAIS[ambiente.nome];
  let inicio = 0;
  if (quantidade > 1) inicio = lerArgumentos(ambiente.corpo, 0, 1).fim;
  const colunas = lerGrupo(ambiente.corpo, pularEspacos(ambiente.corpo, inicio));
  if (!colunas) return null;
  const conteudo = ambiente.corpo.slice(colunas.fim);
  const visivel = ambiente.nome === 'longtable' ? corpoDaLongtable(conteudo) : conteudo;
  return { linhas: dividirTabela(visivel.replace(REGUAS, ' ')), cabecalho: temCabecalho(conteudo) };
}
