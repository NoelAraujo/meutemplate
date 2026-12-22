// Colar tabela de planilha (Excel/Sheets/CSV/HTML) → `dados` do bloco Tabela.
// Lógica PURA: sem DOM (o HTML é lido por regex). O handler de paste é da onda 2.
// "Tabela IBGE" é o mesmo bloco `tabela` com os sinais convencionais (§4.8) e a
// nota geral que os explica; `ibge: true` liga isso.
import { SINAIS_IBGE, sinaisUsados } from '../blocks/tabela-ibge.mts';

export type FormatoColagem = 'html' | 'tsv' | 'csv';
export type FormatoNumero = 'pt' | 'en' | null;

export interface CelulaMesclada { linha: number; coluna: number; linhas: number; colunas: number }

export interface ColagemTabela {
  linhas: string[][];
  cabecalho: boolean;
  formato: FormatoColagem;
  delimitador: string | null;
  /** Formato numérico detectado por coluna (null = coluna não numérica). */
  numeros: FormatoNumero[];
  mescladas: CelulaMesclada[];
  /** Células de dado vazias (candidatas a sinal IBGE). */
  vazias: Array<{ linha: number; coluna: number }>;
  avisos: string[];
}

export interface OpcoesColagem {
  /** Delimitador forçado; senão é detectado. */
  delimitador?: string;
  /** 'pt' (padrão) converte colunas em formato en (1,234.5) para 1.234,5; 'manter' não mexe. */
  numeros?: 'pt' | 'manter';
}

export interface EntradaColagem { texto?: string; html?: string }

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodificar(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? (n === 160 ? ' ' : String.fromCodePoint(n)) : m;
    }
    return ENTIDADES[e.toLowerCase()] ?? m;
  });
}

const limpar = (s: string): string => s.replace(/\u00a0/g, ' ').replace(/\s*[\r\n]+\s*/g, ' ').trim();

// ---------- HTML ----------
export function matrizDeHtml(html: string): { linhas: string[][]; mescladas: CelulaMesclada[] } {
  const tabela = /<table\b[\s\S]*?(<\/table>|$)/i.exec(html)?.[0] ?? html;
  const linhas: string[][] = [];
  const mescladas: CelulaMesclada[] = [];
  const ocupado = new Set<string>();
  const trs = tabela.match(/<tr\b[\s\S]*?(?=<tr\b|<\/table>|$)/gi) ?? [];
  trs.forEach((tr, i) => {
    const linha: string[] = linhas[i] ?? (linhas[i] = []);
    let j = 0;
    const re = /<t([dh])\b([^>]*)>([\s\S]*?)(?=<t[dh]\b|<\/tr>|$)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(tr))) {
      while (ocupado.has(`${i},${j}`)) j++;
      const attr = (n: string) => Number(new RegExp(`${n}\\s*=\\s*["']?(\\d+)`, 'i').exec(m![2])?.[1] ?? 1) || 1;
      const cs = Math.min(attr('colspan'), 200), rs = Math.min(attr('rowspan'), 2000);
      const texto = limpar(decodificar(m[3].replace(/<br\s*\/?>/gi, ' ').replace(/<\/?(p|div)\b[^>]*>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, '')));
      linha[j] = texto;
      if (cs > 1 || rs > 1) mescladas.push({ linha: i, coluna: j, linhas: rs, colunas: cs });
      for (let a = 0; a < rs; a++) for (let b = 0; b < cs; b++) {
        if (a === 0 && b === 0) continue;
        ocupado.add(`${i + a},${j + b}`);
        (linhas[i + a] ??= [])[j + b] ??= '';
      }
      j += cs;
    }
  });
  return { linhas: linhas.map((l) => Array.from(l ?? [], (c) => c ?? '')), mescladas };
}

// ---------- texto delimitado ----------
export function detectarDelimitador(texto: string): string {
  if (texto.includes('\t')) return '\t';
  const contagem: Record<string, number[]> = { ';': [], ',': [], '|': [] };
  let aspas = false, atual: Record<string, number> = { ';': 0, ',': 0, '|': 0 };
  for (const c of texto) {
    if (c === '"') aspas = !aspas;
    else if (!aspas && c in atual) atual[c]++;
    else if (!aspas && c === '\n') { for (const k in contagem) contagem[k].push(atual[k]); atual = { ';': 0, ',': 0, '|': 0 }; }
  }
  for (const k in contagem) contagem[k].push(atual[k]);
  let melhor = '\t', pontos = 0;
  // Vence o delimitador presente em todas as linhas não vazias; empate: ';' > ',' > '|'.
  for (const k of [';', ',', '|']) {
    const v = contagem[k].filter((n) => n > 0);
    const linhasTotais = contagem[k].length;
    const consistente = v.length >= Math.max(1, Math.ceil(linhasTotais * 0.6));
    const p = consistente ? v.reduce((a, b) => a + b, 0) / v.length * v.length : 0;
    if (p > pontos) { pontos = p; melhor = k; }
  }
  return melhor;
}

export function matrizDeTexto(texto: string, delimitador: string): string[][] {
  const linhas: string[][] = [];
  let linha: string[] = [], cel = '', aspas = false, cotada = false;
  const fechaCel = () => { linha.push(cotada ? cel.trim() : limpar(cel)); cel = ''; cotada = false; };
  const t = texto.replace(/\r\n?/g, '\n');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"') { if (t[i + 1] === '"') { cel += '"'; i++; } else aspas = false; }
      else cel += c === '\n' ? ' ' : c;
    } else if (c === '"' && cel.trim() === '') { aspas = true; cotada = true; cel = ''; }
    else if (c === delimitador) fechaCel();
    else if (c === '\n') { fechaCel(); linhas.push(linha); linha = []; }
    else cel += c;
  }
  if (cel !== '' || linha.length || cotada) { fechaCel(); linhas.push(linha); }
  return linhas;
}

// ---------- números ----------
const NUM = /^[-+−]?\s*(?:R\$|US\$|\$|€)?\s*\d[\d.,\s\u202f]*%?$/;
export const ehNumero = (s: string): boolean => NUM.test(s.trim()) && /\d/.test(s);
const AMBIGUO_VIRGULA = /^[-+−]?\d{1,3}(,\d{3})+%?$/;
const AMBIGUO_PONTO = /^[-+−]?\d{1,3}(\.\d{3})+%?$/;

/** 'pt' | 'en' | 'ambiguo' (milhar sem decimal, ex. 1.234 / 1,234) | null (não é número). */
export function formatoDoNumero(s: string): FormatoNumero | 'ambiguo' {
  const t = s.trim().replace(/[\s\u202f]/g, '').replace(/^([-+−]?)(?:R\$|US\$|\$|€)/, '$1');
  if (!ehNumero(s)) return null;
  const v = t.lastIndexOf(','), p = t.lastIndexOf('.');
  if (v >= 0 && p >= 0) return v > p ? 'pt' : 'en';
  if (v >= 0) return AMBIGUO_VIRGULA.test(t) ? 'ambiguo' : (t.split(',').length > 2 ? 'en' : 'pt');
  if (p >= 0) return AMBIGUO_PONTO.test(t) ? 'ambiguo' : (t.split('.').length > 2 ? 'pt' : 'en');
  return 'ambiguo';
}

/** Converte "1,234.56" → "1.234,56" (en → pt). Preserva prefixo/sufixo. */
export function numeroEnParaPt(s: string): string {
  return s.replace(/\d[\d.,]*/, (n) => n.replace(/[.,]/g, (c) => (c === '.' ? ',' : '.')));
}

function formatosDasColunas(corpo: string[][], colunas: number): FormatoNumero[] {
  return Array.from({ length: colunas }, (_, j) => {
    let pt = 0, en = 0, amb = 0, outros = 0;
    for (const l of corpo) {
      const v = (l[j] ?? '').trim();
      if (!v) continue;
      const f = formatoDoNumero(v);
      if (f === 'pt') pt++; else if (f === 'en') en++; else if (f === 'ambiguo') amb++; else outros++;
    }
    if (!(pt + en + amb) || outros > pt + en + amb) return null;
    if (en > pt) return 'en';
    // Só ambíguos (ex.: 1,234 / 5,678): numa planilha pt-BR a vírgula é decimal.
    return 'pt';
  });
}

// ---------- API ----------
export function parsearColagemTabela(entrada: EntradaColagem | string, opcoes: OpcoesColagem = {}): ColagemTabela {
  const { texto = '', html = '' } = typeof entrada === 'string' ? { texto: entrada } : entrada;
  const avisos: string[] = [];
  let formato: FormatoColagem, delimitador: string | null = null, bruta: string[][], mescladas: CelulaMesclada[] = [];
  if (/<table\b/i.test(html) || /^\s*<table\b/i.test(texto)) {
    formato = 'html';
    ({ linhas: bruta, mescladas } = matrizDeHtml(/<table\b/i.test(html) ? html : texto));
  } else {
    delimitador = opcoes.delimitador ?? detectarDelimitador(texto);
    formato = delimitador === '\t' ? 'tsv' : 'csv';
    bruta = matrizDeTexto(texto, delimitador);
  }
  // Retangular; sem linhas/colunas vazias nas bordas.
  const largura = bruta.reduce((m, l) => Math.max(m, l.length), 0);
  let linhas = bruta.map((l) => Array.from({ length: largura }, (_, j) => l[j] ?? ''));
  while (linhas.length && linhas[linhas.length - 1].every((c) => !c)) linhas.pop();
  while (linhas.length && linhas[0].every((c) => !c)) { linhas.shift(); mescladas = mescladas.map((m) => ({ ...m, linha: m.linha - 1 })); }
  const colunas = linhas.reduce((m, l) => { let n = l.length; while (n && !l[n - 1]) n--; return Math.max(m, n); }, 0);
  linhas = linhas.map((l) => l.slice(0, colunas));
  if (!linhas.length || !colunas) {
    return { linhas: [['']], cabecalho: true, formato, delimitador, numeros: [null], mescladas: [], vazias: [], avisos: ['Nada para colar.'] };
  }
  if (bruta.some((l) => l.length && l.length !== largura)) avisos.push('Linhas com número diferente de colunas foram completadas com células vazias.');

  const cabecalho = linhas.length === 1 || !linhas[0].some((c) => ehNumero(c));
  const corpo = cabecalho ? linhas.slice(1) : linhas;
  const numeros = formatosDasColunas(corpo, colunas);
  if (opcoes.numeros !== 'manter') {
    numeros.forEach((f, j) => {
      if (f !== 'en') return;
      for (const l of corpo) if (ehNumero(l[j])) l[j] = numeroEnParaPt(l[j].trim());
    });
    if (numeros.includes('en')) avisos.push('Números no formato 1,234.56 foram convertidos para 1.234,56.');
  }
  const cobertas = new Set<string>();
  for (const m of mescladas) for (let a = 0; a < m.linhas; a++) for (let b = 0; b < m.colunas; b++)
    if (a || b) cobertas.add(`${m.linha + a},${m.coluna + b}`);
  if (mescladas.length) avisos.push('Células mescladas foram desfeitas: o texto fica na primeira célula e as outras ficam vazias.');
  const vazias: ColagemTabela['vazias'] = [];
  linhas.forEach((l, i) => { if (!cabecalho || i > 0) l.forEach((c, j) => { if (!c && !cobertas.has(`${i},${j}`)) vazias.push({ linha: i, coluna: j }); }); });
  return { linhas, cabecalho, formato, delimitador, numeros, mescladas, vazias, avisos };
}

export interface OpcoesDados {
  /** Tabela IBGE: célula de dado vazia vira `..` (não disponível) e a nota explica os sinais usados. */
  ibge?: boolean;
  legenda?: string;
  credito?: string;
  etiqueta?: string;
  tipoTabela?: 'tabela' | 'quadro';
}

/** `dados` do bloco `tabela` (mesmo schema de `catalogo.mts`). */
export function dadosDeTabelaColada(col: ColagemTabela, opcoes: OpcoesDados = {}): Record<string, unknown> {
  const linhas = col.linhas.map((l) => l.slice());
  let nota = '';
  if (opcoes.ibge) {
    for (const { linha, coluna } of col.vazias) linhas[linha][coluna] = '..';
    const usados = sinaisUsados(linhas);
    nota = usados.map((s) => {
      const info = SINAIS_IBGE.find((x) => x.sinal === s || (s === '-' && x.sinal === '–'));
      return info ? `${s} ${info.significado}` : '';
    }).filter(Boolean).join('; ');
    if (nota) nota = `Sinais convencionais: ${nota}.`;
  }
  return {
    tipoTabela: opcoes.tipoTabela ?? 'tabela',
    cabecalho: col.cabecalho,
    legenda: opcoes.legenda ?? 'O que a tabela mostra.',
    credito: opcoes.credito ?? '',
    nota,
    etiqueta: opcoes.etiqueta ?? '',
    listrada: false,
    tabela: { linhas },
  };
}

/** Atalho: texto/HTML da área de transferência → `dados` prontos (+ avisos). */
export function tabelaDaAreaDeTransferencia(entrada: EntradaColagem | string, opcoes: OpcoesColagem & OpcoesDados = {}) {
  const colagem = parsearColagemTabela(entrada, opcoes);
  return { colagem, dados: dadosDeTabelaColada(colagem, opcoes), avisos: colagem.avisos };
}
