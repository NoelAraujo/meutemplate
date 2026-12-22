// Transformações puras sobre \cite / \citeonline (sem DOM).

export type ComandoCitacao = 'cite' | 'citeonline';

/** `\cite[p.~3]{a,b}` — opcionais ficam em `opcionais` exatamente como digitados. */
export interface CitacaoLatex {
  comando: ComandoCitacao;
  opcionais: string;
  chaves: string[];
  inicio: number;
  fim: number;
}

export interface SugestaoMescla {
  inicio: number;
  fim: number;
  original: string;
  resultado: string;
  chaves: string[];
}

const RE = () => /\\(citeonline|cite)((?:\[[^\]]*\]){0,2})\{([^}]*)\}/g;
// Só espaço, ~ e no máximo uma quebra de linha (linha em branco separa parágrafos).
const SEPARADOR = /^[ \t~]*(?:\r?\n[ \t~]*)?$/;

const dividir = (s: string): string[] => s.split(',').map((c) => c.trim()).filter(Boolean);

export function lerCitacoes(texto: string): CitacaoLatex[] {
  const saida: CitacaoLatex[] = [];
  for (const m of texto.matchAll(RE())) {
    saida.push({
      comando: m[1] as ComandoCitacao,
      opcionais: m[2],
      chaves: dividir(m[3]),
      inicio: m.index!,
      fim: m.index! + m[0].length,
    });
  }
  return saida;
}

const montar = (c: ComandoCitacao, opcionais: string, chaves: string[]): string =>
  `\\${c}${opcionais}{${chaves.join(',')}}`;

/** Inverte o estilo de uma citação isolada (`\cite{x}` ↔ `\citeonline{x}`), preservando opcionais e chaves. */
export function alternarEstiloCitacao(citacao: string): string {
  const m = RE().exec(citacao);
  if (!m || m.index !== 0 || m[0].length !== citacao.length) return citacao;
  const novo: ComandoCitacao = m[1] === 'cite' ? 'citeonline' : 'cite';
  return `\\${novo}${m[2]}{${m[3]}}`;
}

/** Inverte a citação que começa em `inicio` dentro de um texto maior. */
export function alternarEstiloNoTexto(texto: string, inicio: number): string {
  const c = lerCitacoes(texto).find((x) => x.inicio === inicio);
  if (!c) return texto;
  return texto.slice(0, c.inicio) + alternarEstiloCitacao(texto.slice(c.inicio, c.fim)) + texto.slice(c.fim);
}

/** Grupos de citações vizinhas mesclaveis: mesmo comando, mesmos opcionais, separadas só por espaço/~/uma quebra. */
export function acharCitacoesAdjacentes(texto: string): SugestaoMescla[] {
  const cs = lerCitacoes(texto);
  const sugestoes: SugestaoMescla[] = [];
  let i = 0;
  while (i < cs.length) {
    let j = i;
    while (
      j + 1 < cs.length
      && cs[j + 1].comando === cs[i].comando
      && cs[j + 1].opcionais === cs[i].opcionais
      && SEPARADOR.test(texto.slice(cs[j].fim, cs[j + 1].inicio))
    ) j++;
    if (j > i) {
      const chaves: string[] = [];
      for (let k = i; k <= j; k++) for (const ch of cs[k].chaves) if (!chaves.includes(ch)) chaves.push(ch);
      const inicio = cs[i].inicio;
      const fim = cs[j].fim;
      sugestoes.push({
        inicio, fim, original: texto.slice(inicio, fim),
        resultado: montar(cs[i].comando, cs[i].opcionais, chaves), chaves,
      });
    }
    i = j + 1;
  }
  return sugestoes;
}

/** Aplica todas as mesclas (ou só as dadas) de trás para frente. */
export function mesclarCitacoesAdjacentes(texto: string, sugestoes: SugestaoMescla[] = acharCitacoesAdjacentes(texto)): string {
  let saida = texto;
  for (const s of [...sugestoes].sort((a, b) => b.inicio - a.inicio)) {
    saida = saida.slice(0, s.inicio) + s.resultado + saida.slice(s.fim);
  }
  return saida;
}
