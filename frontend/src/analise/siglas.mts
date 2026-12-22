// Siglas: detecção, definição na 1ª ocorrência e Lista de Abreviaturas e Siglas.
import { textoPlano, type BlocoAnalise } from './comum.mts';

export interface Sigla {
  sigla: string;
  /** Expansão encontrada ("Nome Completo (SIGLA)" ou "SIGLA (Nome)"), se houver. */
  definicao: string | null;
  primeiraOcorrencia: { blocoId?: string; indice: number; posicao: number };
  /** 1ª ocorrência sem definição. */
  semDefinicao: boolean;
  ocorrencias: number;
}
export interface OpcoesSiglas { ignorar?: readonly string[]; conhecidas?: Readonly<Record<string, string>> }

const IGNORAR = new Set(['II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII']);
/** Blocos cujo texto não é prosa: BibTeX, código, equações, arquivos. */
const BLOCOS_SEM_PROSA = /^(referencia|codigo|equacao|indice|arquivo|pasta|objeto-3d)$/;
/** Palavras comuns escritas em maiúsculas (títulos, avisos, campos BibTeX): nunca são siglas. */
const PALAVRAS_COMUNS = new Set([
  'ALTERAR', 'AINDA', 'ANY', 'AS', 'AUTOR', 'AUTHOR', 'ARTICLE', 'ARQUIVOS', 'BOOK', 'BUILD', 'CAPÍTULO', 'CHAVE',
  'CONFERIR', 'CRUZADAS', 'NOTA', 'TODO', 'OBS', 'FIXME', 'NOTE', 'AND', 'THE', 'FOR', 'NOT', 'COM', 'SEM', 'POR',
  'PARA', 'UMA', 'UNS', 'DOS', 'DAS', 'NAS', 'NOS', 'OU', 'EM', 'DE', 'DA', 'DO', 'NA', 'NO', 'UM', 'AO', 'SE', 'QUE',
  'TEXTO', 'TÍTULO', 'FIGURA', 'TABELA', 'QUADRO', 'SEÇÃO', 'RESUMO', 'ABSTRACT', 'ANEXO', 'APÊNDICE',
]);
/** Siglas muito comuns em trabalhos acadêmicos: dão o significado quando o texto não define. */
export const SIGLAS_COMUNS: Readonly<Record<string, string>> = {
  ABNT: 'Associação Brasileira de Normas Técnicas', ACM: 'Association for Computing Machinery',
  AAAI: 'Association for the Advancement of Artificial Intelligence', API: 'Application Programming Interface',
  AWS: 'Amazon Web Services', CPU: 'Central Processing Unit', GPU: 'Graphics Processing Unit',
  RAM: 'Random Access Memory', PDF: 'Portable Document Format', HTML: 'HyperText Markup Language',
  CSS: 'Cascading Style Sheets', JSON: 'JavaScript Object Notation', XML: 'Extensible Markup Language',
  SQL: 'Structured Query Language', HTTP: 'HyperText Transfer Protocol', HTTPS: 'HyperText Transfer Protocol Secure',
  URL: 'Uniform Resource Locator', USB: 'Universal Serial Bus', IA: 'Inteligência Artificial',
  TCC: 'Trabalho de Conclusão de Curso', IBGE: 'Instituto Brasileiro de Geografia e Estatística',
  ONU: 'Organização das Nações Unidas', USP: 'Universidade de São Paulo', UNIP: 'Universidade Paulista',
  UNIFESP: 'Universidade Federal de São Paulo', ITA: 'Instituto Tecnológico de Aeronáutica',
  UNICAMP: 'Universidade Estadual de Campinas', FAPESP: 'Fundação de Amparo à Pesquisa do Estado de São Paulo',
  CAPES: 'Coordenação de Aperfeiçoamento de Pessoal de Nível Superior',
  CNPQ: 'Conselho Nacional de Desenvolvimento Científico e Tecnológico', DOI: 'Digital Object Identifier',
  IEEE: 'Institute of Electrical and Electronics Engineers', ISO: 'International Organization for Standardization',
  LED: 'Light Emitting Diode', GPS: 'Global Positioning System', CSV: 'Comma-Separated Values',
  UML: 'Unified Modeling Language', IoT: 'Internet of Things', SO: 'Sistema Operacional',
};
const CAMPOS = ['texto', 'legenda', 'citacao', 'itens'];
// 2–8 maiúsculas (aceita dígitos/ & internos, ex.: "3D", "P&D" não: exige iniciar em letra)
const RE_SIGLA = /(?<![\p{L}\p{N}_\\])\p{Lu}[\p{Lu}\p{N}&]{1,7}(?![\p{L}\p{N}_])/gu;
const RE_DEF_PAREN = /((?:\p{L}[\p{L}'’-]*\s+){1,9}?\p{L}[\p{L}'’-]*)\s*\(\s*(\p{Lu}[\p{Lu}\p{N}&]{1,7})\s*\)/gu;

function textosDoBloco(b: BlocoAnalise): string[] {
  if (!b.dados) return [];
  if (b.tipo === 'capitulo' || /^(sub)*secao$/.test(b.tipo)) return [textoPlano(b.dados.titulo)];
  return CAMPOS.map((c) => {
    const v = b.dados![c];
    return textoPlano(Array.isArray(v) ? v.join('\n') : v);
  }).filter(Boolean);
}

/** Confere se a expansão "Nome Completo" bate com as letras da sigla (iniciais, tolerando conectivos). */
function expansaoCombina(expansao: string, sigla: string): boolean {
  const palavras = expansao.split(/\s+/).filter(Boolean);
  const letras = [...sigla.toLowerCase().replace(/[^\p{L}]/gu, '')];
  const iniciais = palavras.map((p) => p[0].toLowerCase());
  if (iniciais[0] !== letras[0]) return false;
  let i = 0;
  for (const l of iniciais) if (l === letras[i]) i++;
  return i >= Math.max(2, letras.length - 1);
}

export function analisarSiglas(blocos: readonly BlocoAnalise[], opcoes: OpcoesSiglas = {}): Sigla[] {
  const ignorar = new Set([...IGNORAR, ...(opcoes.ignorar ?? [])]);
  const mapa = new Map<string, Sigla>();
  blocos.forEach((bloco, indice) => {
    if (/^(pretextuais|capa)/.test(bloco.tipo) || BLOCOS_SEM_PROSA.test(bloco.tipo)) return;
    for (const texto of textosDoBloco(bloco)) {
      const defs = new Map<string, { expansao: string; fim: number }>();
      for (const m of texto.matchAll(RE_DEF_PAREN)) {
        // Descarta palavras iniciais que não pertencem à expansão ("usamos a rede neural ...").
        const palavras = m[1].trim().split(/\s+/);
        // Do fim para o começo: vale a expansão MAIS CURTA que combina com a sigla
        // (senão "ONU e a Organização Mundial da Saúde (OMS)" vira a definição de OMS).
        for (let k = palavras.length - 1; k >= 0; k--) {
          const cand = palavras.slice(k).join(' ');
          if (expansaoCombina(cand, m[2])) { defs.set(m[2], { expansao: cand, fim: m.index! + m[0].length }); break; }
        }
      }
      for (const m of texto.matchAll(RE_SIGLA)) {
        const s = m[0];
        if (ignorar.has(s) || PALAVRAS_COMUNS.has(s) || /^\d/.test(s)) continue;
        const existente = mapa.get(s);
        if (existente) { existente.ocorrencias++; continue; }
        const def = defs.get(s);
        const inline = new RegExp(`${s}\\s*\\(([^)]{3,80})\\)`, 'u').exec(texto);
        const conhecida = opcoes.conhecidas?.[s];
        const definicao = def?.expansao ?? (inline && m.index === inline.index ? inline[1].trim() : null) ?? conhecida ?? SIGLAS_COMUNS[s] ?? null;
        mapa.set(s, {
          sigla: s, definicao, ocorrencias: 1,
          primeiraOcorrencia: { blocoId: bloco.id, indice, posicao: m.index ?? 0 },
          // "Nome (SIGLA)": a sigla entre parênteses é a própria definição.
          semDefinicao: !(def || (inline && m.index === inline.index)),
        });
      }
    }
  });
  return [...mapa.values()];
}

/** Siglas cuja 1ª ocorrência não vem definida. */
export function siglasSemDefinicao(blocos: readonly BlocoAnalise[], opcoes?: OpcoesSiglas): Sigla[] {
  return analisarSiglas(blocos, opcoes).filter((s) => s.semDefinicao);
}

/**
 * Texto do campo `siglas` do bloco pré-textual: uma linha "SIGLA — Descrição", em ordem alfabética.
 * Siglas sem significado conhecido ficam de fora.
 */
export function gerarListaSiglas(siglas: readonly Sigla[], descricoes: Readonly<Record<string, string>> = {}): string {
  // Só entram as siglas com significado (do texto, do dicionário ou digitado à mão): uma linha
  // "SIGLA — " vazia não serve de lista. As demais aparecem no aviso de siglas sem definição.
  return [...siglas].filter((s) => (descricoes[s.sigla] ?? s.definicao ?? '').trim())
    .sort((a, b) => a.sigla.localeCompare(b.sigla, 'pt-BR'))
    .map((s) => `${s.sigla} — ${descricoes[s.sigla] ?? s.definicao ?? ''}`.trimEnd())
    .join('\n');
}
