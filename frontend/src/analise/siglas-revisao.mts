// Revisão VIVA de siglas e símbolos: a lista impressa é calculada na hora a partir do texto
// + significados digitados pelo usuário (sem sobrescrever campo de texto). API pura, sem DOM.
import { capitalizarInicio, type BlocoAnalise } from './comum.mts';
import { analisarSiglas, blocoComProsa, camposDeProsa, SIGLAS_COMUNS } from './siglas.mts';
import {
  conflitosDeSimbolos, gerarListaSimbolos, mapaDeSimbolos, normalizarSimbolo, simbolosDaEquacao,
} from './simbolos.mts';

export type StatusSigla = 'definida' | 'definida-depois' | 'nao-definida' | 'sem-significado' | 'ignorada' | 'manual';
export interface LocalTexto { blocoId?: string; campo: string; inicio: number; fim: number; capitulo: number; trecho: string }
export interface SiglaRevisada {
  sigla: string;
  significado: string | null;
  fonte: 'usuario' | 'texto' | 'dicionario' | null;
  status: StatusSigla;
  ocorrencias: number;
  primeira: LocalTexto | null;
  definicaoEm: LocalTexto | null;
  naLista: boolean;
}
export interface DadosSiglas { siglasSignificados?: Record<string, string>; siglasIgnoradas?: string[]; siglas?: string }

const ptBR = (a: string, b: string) => a.localeCompare(b, 'pt-BR');
const SEPARADOR_LINHA = /\s*[—–]\s*|\s+-\s+/u;

/** Linhas "CÓDIGO — descrição" do texto legado (mesma regra do inspetor antigo). */
function descricoesLegado(texto: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of String(texto ?? '').split(/\r?\n/)) {
    const [codigo, ...resto] = l.split(SEPARADOR_LINHA);
    const desc = resto.join(' — ').trim();
    if (codigo?.trim() && desc) out[codigo.trim()] = desc;
  }
  return out;
}
function mapaLimpo(m: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (m && typeof m === 'object') for (const [k, v] of Object.entries(m as Record<string, unknown>)) {
    const t = String(v ?? '').trim();
    if (k.trim() && t) out[k.trim()] = t;
  }
  return out;
}

export function significadosDeDados(dados: DadosSiglas): Record<string, string> {
  if (dados?.siglasSignificados && typeof dados.siglasSignificados === 'object') return mapaLimpo(dados.siglasSignificados);
  return descricoesLegado(dados?.siglas);
}

// ---------------------------------------------------------------- localização no texto bruto

/** Troca matemática e referências por espaços (mesmo comprimento): os índices continuam os do campo. */
function mascarar(texto: string): string {
  return texto.replace(/\$\$[^$]*?\$\$|\$[^$\n]*?\$|\\(?:citeonline|cite|eqref|ref)\{[^}]*\}/g, (m) => ' '.repeat(m.length));
}
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface CampoBruto { blocoId?: string; campo: string; valor: string; mascara: string; capitulo: number }
function camposBrutos(blocos: readonly BlocoAnalise[]): CampoBruto[] {
  const out: CampoBruto[] = [];
  let capitulo = 0;
  for (const b of blocos) {
    if (b.tipo === 'capitulo') capitulo++;
    if (!blocoComProsa(b)) continue;
    for (const c of camposDeProsa(b)) out.push({ blocoId: b.id, campo: c.campo, valor: c.valor, mascara: mascarar(c.valor), capitulo });
  }
  return out;
}
function local(c: CampoBruto, inicio: number, fim: number): LocalTexto {
  const trecho = c.valor.slice(Math.max(0, inicio - 40), Math.min(c.valor.length, fim + 40)).replace(/\s+/g, ' ').trim();
  return { blocoId: c.blocoId, campo: c.campo, inicio, fim, capitulo: c.capitulo, trecho };
}
function primeiraDe(campos: CampoBruto[], sigla: string): LocalTexto | null {
  const re = new RegExp(`(?<![\\p{L}\\p{N}_\\\\])${escRe(sigla)}(?![\\p{L}\\p{N}_])`, 'u');
  for (const c of campos) {
    const m = re.exec(c.mascara);
    if (m) return local(c, m.index, m.index + sigla.length);
  }
  return null;
}
/** "Expansão (SIGLA)" ou "SIGLA (Expansão)" com a expansão detectada. */
function definicaoDe(campos: CampoBruto[], sigla: string, expansao: string): LocalTexto | null {
  const ex = expansao.trim().split(/\s+/).map(escRe).join('\\s+');
  const s = escRe(sigla);
  const re = new RegExp(`(?<![\\p{L}\\p{N}_\\\\])${ex}\\s*\\(\\s*${s}\\s*\\)|(?<![\\p{L}\\p{N}_\\\\])${s}\\s*\\(\\s*${ex}\\s*\\)`, 'iu');
  for (const c of campos) {
    const m = re.exec(c.mascara);
    if (m) return local(c, m.index, m.index + m[0].length);
  }
  return null;
}

export function revisarSiglas(blocos: readonly BlocoAnalise[], dados: DadosSiglas): SiglaRevisada[] {
  const usuario = significadosDeDados(dados);
  const ignoradas = new Set((dados?.siglasIgnoradas ?? []).map(String));
  const campos = camposBrutos(blocos);
  const out: SiglaRevisada[] = [];
  const vistas = new Set<string>();
  for (const s of analisarSiglas(blocos)) {
    vistas.add(s.sigla);
    const doUsuario = usuario[s.sigla] ?? null;
    const primeira = primeiraDe(campos, s.sigla);
    const defEm = s.definicao && s.definicao !== SIGLAS_COMUNS[s.sigla] || !s.semDefinicao
      ? definicaoDe(campos, s.sigla, s.definicao ?? '') : null;
    const temDefTexto = !s.semDefinicao || !!defEm || (!!s.definicao && s.definicao !== SIGLAS_COMUNS[s.sigla]);
    const significado = doUsuario ?? s.definicao ?? null;
    const fonte: SiglaRevisada['fonte'] = doUsuario ? 'usuario' : s.definicao ? (temDefTexto ? 'texto' : 'dicionario') : null;
    let status: StatusSigla;
    if (ignoradas.has(s.sigla)) status = 'ignorada';
    else if (!s.semDefinicao) status = 'definida';
    else if (temDefTexto) status = 'definida-depois';
    else status = significado ? 'nao-definida' : 'sem-significado';
    out.push({
      sigla: s.sigla, significado, fonte, status, ocorrencias: s.ocorrencias, primeira,
      definicaoEm: status === 'definida-depois' ? defEm : null,
      naLista: !!significado && status !== 'ignorada',
    });
  }
  for (const [sigla, significado] of Object.entries(usuario)) {
    if (vistas.has(sigla)) continue;
    const ign = ignoradas.has(sigla);
    out.push({ sigla, significado, fonte: 'usuario', status: ign ? 'ignorada' : 'manual', ocorrencias: 0, primeira: null, definicaoEm: null, naLista: !ign });
    vistas.add(sigla);
  }
  for (const sigla of ignoradas) {
    if (vistas.has(sigla)) continue;
    out.push({ sigla, significado: null, fonte: null, status: 'ignorada', ocorrencias: 0, primeira: null, definicaoEm: null, naLista: false });
  }
  return out.sort((a, b) => ptBR(a.sigla, b.sigla));
}

export function siglasARevisar(r: readonly SiglaRevisada[]): SiglaRevisada[] {
  return r.filter((s) => s.status === 'definida-depois' || s.status === 'nao-definida' || s.status === 'sem-significado');
}

export function listaDeSiglasViva(blocos: readonly BlocoAnalise[], dados: DadosSiglas): { sigla: string; significado: string }[] {
  return revisarSiglas(blocos, dados).filter((s) => s.naLista && s.significado)
    .map((s) => ({ sigla: s.sigla, significado: capitalizarInicio(s.significado!) }))
    .sort((a, b) => ptBR(a.sigla, b.sigla));
}

/** Troca a sigla em [inicio, inicio+sigla.length) por "Significado (SIGLA)" (ABNT). */
export function textoComDefinicao(texto: string, inicio: number, sigla: string, significado: string): string {
  return `${texto.slice(0, inicio)}${significado.trim()} (${sigla})${texto.slice(inicio + sigla.length)}`;
}
/** Troca o trecho "Expansão (SIGLA)" / "SIGLA (Expansão)" em [inicio, fim) por só "SIGLA". */
export function textoSemDefinicao(texto: string, inicio: number, fim: number, sigla: string): string {
  return `${texto.slice(0, inicio)}${sigla}${texto.slice(fim)}`;
}

// ---------------------------------------------------------------- símbolos

export interface DadosSimbolos { simbolosDescricoes?: Record<string, string>; simbolosConfirmados?: string[]; simbolos?: string }
export interface UsoNoCapitulo { capitulo: number; capituloTitulo: string; descricao: string | null; blocoIds: string[]; equacoes: number; mencoes: number; exemploLatex: string | null }
export interface ConflitoRevisado { simbolo: string; variantes: string[]; usos: UsoNoCapitulo[]; descricoesDiferentes: boolean }
export interface EdicaoCampo { blocoId: string; campo: string; valor: string }

const semCifrao = (k: string) => normalizarSimbolo(k.trim().replace(/^\$|\$$/g, ''));
const baseDe = (s: string) => s.replace(/[_^].*$/, '');

export function descricoesDeSimbolos(dados: DadosSimbolos): Record<string, string> {
  const fonte = dados?.simbolosDescricoes && typeof dados.simbolosDescricoes === 'object'
    ? mapaLimpo(dados.simbolosDescricoes) : descricoesLegado(dados?.simbolos);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fonte)) { const c = semCifrao(k); if (c) out[c] = v; }
  return out;
}

const RE_INLINE = /\$\$[\s\S]*?\$\$|\$[^$\n]+\$/g;
const CAMPOS_INLINE = ['texto', 'itens', 'legenda', 'citacao'];
const textoDe = (v: unknown) => (Array.isArray(v) ? v.join('\n') : String(v ?? ''));

interface InfoCapitulo { titulo: string; blocos: BlocoAnalise[] }
function porCapitulo(blocos: readonly BlocoAnalise[]): Map<number, InfoCapitulo> {
  const m = new Map<number, InfoCapitulo>();
  let cap = 0;
  const pega = (n: number) => { let i = m.get(n); if (!i) { i = { titulo: '', blocos: [] }; m.set(n, i); } return i; };
  for (const b of blocos) {
    if (b.tipo === 'capitulo') { cap++; pega(cap).titulo = String(b.dados?.titulo ?? ''); continue; }
    pega(cap).blocos.push(b);
  }
  return m;
}

export function conflitosPendentes(blocos: readonly BlocoAnalise[], dados: DadosSimbolos): ConflitoRevisado[] {
  const confirmados = new Set((dados?.simbolosConfirmados ?? []).map((s) => semCifrao(String(s))));
  const grupos = new Map<string, ReturnType<typeof conflitosDeSimbolos>>();
  for (const c of conflitosDeSimbolos(blocos)) {
    if (confirmados.has(c.simbolo) || confirmados.has(baseDe(c.simbolo))) continue;
    const g = grupos.get(baseDe(c.simbolo)) ?? [];
    g.push(c); grupos.set(baseDe(c.simbolo), g);
  }
  const caps = porCapitulo(blocos);
  const out: ConflitoRevisado[] = [];
  for (const [base, g] of grupos) {
    const variantes = g.map((c) => c.simbolo).sort((a, b) => a.length - b.length || a.localeCompare(b));
    const nums = [...new Set(g.flatMap((c) => c.capitulos))].sort((a, b) => a - b);
    const usos: UsoNoCapitulo[] = nums.map((n) => {
      const info = caps.get(n) ?? { titulo: '', blocos: [] };
      const ids = new Set<string>(); let equacoes = 0, mencoes = 0; let exemplo: string | null = null;
      for (const b of info.blocos) {
        if (b.tipo === 'equacao') {
          const latex = String(b.dados?.latex ?? '');
          if (simbolosDaEquacao(latex).some((s) => variantes.includes(s))) { equacoes++; if (b.id) ids.add(b.id); exemplo ??= latex; }
          continue;
        }
        for (const campo of CAMPOS_INLINE) for (const m of textoDe(b.dados?.[campo]).matchAll(RE_INLINE)) {
          const c = m[0].replace(/^\$\$?|\$\$?$/g, '');
          if (simbolosDaEquacao(c).some((s) => variantes.includes(s))) { mencoes++; if (b.id) ids.add(b.id); }
        }
      }
      const descricao = g.map((c) => c.descricoes[c.capitulos.indexOf(n)] ?? null).find(Boolean) ?? null;
      return { capitulo: n, capituloTitulo: info.titulo, descricao, blocoIds: [...ids], equacoes, mencoes, exemploLatex: exemplo };
    });
    const distintas = new Set(usos.map((u) => u.descricao?.toLowerCase()).filter(Boolean));
    out.push({ simbolo: base, variantes, usos, descricoesDiferentes: distintas.size > 1 });
  }
  return out;
}

function linhaDe(l: string): { simbolo: string; descricao: string } {
  const i = l.indexOf('$ — ');
  return { simbolo: l.slice(1, i), descricao: l.slice(i + 4) };
}
const chaveOrdem = (s: string) => (s.startsWith('\\') ? `\uffff${s}` : s);

export function listaDeSimbolosViva(blocos: readonly BlocoAnalise[], dados: DadosSimbolos): { simbolo: string; descricao: string }[] {
  const desc = descricoesDeSimbolos(dados);
  const itens = gerarListaSimbolos(mapaDeSimbolos(blocos), desc).split('\n').filter(Boolean).map(linhaDe);
  const presentes = new Set(itens.map((i) => i.simbolo));
  for (const [simbolo, descricao] of Object.entries(desc)) if (!presentes.has(simbolo)) itens.push({ simbolo, descricao });
  return itens.sort((a, b) => chaveOrdem(a.simbolo).localeCompare(chaveOrdem(b.simbolo), 'en', { sensitivity: 'variant' }));
}

export function simbolosRevisados(blocos: readonly BlocoAnalise[], dados: DadosSimbolos): { simbolo: string; descricao: string | null; fonte: 'usuario' | 'texto' | null; capitulos: number[]; ocorrencias: number; naLista: boolean }[] {
  const desc = descricoesDeSimbolos(dados);
  const naLista = new Set(listaDeSimbolosViva(blocos, dados).map((i) => i.simbolo));
  const mapa = mapaDeSimbolos(blocos);
  const out = mapa.map((s) => {
    const u = desc[s.simbolo];
    const d = u ?? s.descricao;
    return { simbolo: s.simbolo, descricao: d ?? null, fonte: (u ? 'usuario' : s.descricao ? 'texto' : null) as 'usuario' | 'texto' | null,
      capitulos: s.capitulos, ocorrencias: s.ocorrencias, naLista: naLista.has(s.simbolo) };
  });
  const vistos = new Set(mapa.map((s) => s.simbolo));
  for (const [simbolo, d] of Object.entries(desc)) if (!vistos.has(simbolo)) out.push({ simbolo, descricao: d, fonte: 'usuario', capitulos: [], ocorrencias: 0, naLista: true });
  return out;
}

// ---------------------------------------------------------------- renomear

/** Regex do símbolo como TOKEN: não pega `Z_S` quando é `Z`, nem `\Zeta`, nem o `n` de `\sin`. */
function reSimbolo(simbolo: string): RegExp {
  const m = /^(\\[A-Za-z]+|[A-Za-z])((?:[_^](?:\{[^{}]*\}|[A-Za-z0-9]|\\[A-Za-z]+))*)$/.exec(normalizarSimbolo(simbolo));
  if (!m) return new RegExp(`(?<![A-Za-z\\\\])${escRe(simbolo)}(?![A-Za-z])`, 'g');
  let corpo = escRe(m[1]);
  const subs = [...m[2].matchAll(/([_^])(\{[^{}]*\}|[A-Za-z0-9]|\\[A-Za-z]+)/g)];
  for (const [, op, v] of subs) {
    const interno = escRe(v.replace(/^\{|\}$/g, ''));
    corpo += `\\${op}(?:\\{\\s*${interno}\\s*\\}|${interno})`;
  }
  const fim = m[1].startsWith('\\') ? '(?![A-Za-z])' : '';
  // sem sub/sobrescrito próprio: `x_i` é outro símbolo; `x^2` (potência numérica) continua sendo `x`
  const cauda = subs.length ? (m[1].startsWith('\\') ? '' : '') : '(?![_]|\\^(?!\\{?\\d))';
  return new RegExp(`(?<![A-Za-z\\\\])${corpo}${fim}${cauda}`, 'g');
}
function trocarEmLatex(latex: string, re: RegExp, novo: string): string {
  // não mexe no conteúdo de \text{…}, \mathrm{…}, \label{…} etc.
  const partes = latex.split(/(\\(?:text|mathrm|operatorname|mbox|label|tag|mathbb)\s*\{[^{}]*\})/g);
  return partes.map((p, i) => (i % 2 ? p : p.replace(re, () => novo))).join('');
}

export function renomearSimboloNoCapitulo(blocos: readonly BlocoAnalise[], simbolo: string, novo: string, capitulo: number): EdicaoCampo[] {
  const info = porCapitulo(blocos).get(capitulo);
  if (!info) return [];
  const re = reSimbolo(simbolo);
  const out: EdicaoCampo[] = [];
  for (const b of info.blocos) {
    if (!b.id) continue;
    if (b.tipo === 'equacao') {
      const antes = String(b.dados?.latex ?? '');
      const depois = trocarEmLatex(antes, re, novo);
      if (depois !== antes) out.push({ blocoId: b.id, campo: 'latex', valor: depois });
      continue;
    }
    for (const campo of CAMPOS_INLINE) {
      const antes = textoDe(b.dados?.[campo]);
      if (!antes.includes('$')) continue;
      const depois = antes.replace(RE_INLINE, (m) => {
        const aberto = m.startsWith('$$') ? '$$' : '$';
        return aberto + trocarEmLatex(m.slice(aberto.length, m.length - aberto.length), re, novo) + aberto;
      });
      if (depois !== antes) out.push({ blocoId: b.id, campo, valor: depois });
    }
  }
  return out;
}

// ---------------------------------------------------------------- largura da coluna

/** Largura (mm) da coluna de símbolos: pelo símbolo mais largo + respiro, entre 8 e 50. */
export function larguraColunaSimbolosMm(simbolos: readonly string[]): number {
  const unidades = (s: string): number => {
    let t = normalizarSimbolo(s).replace(/\\(?:text|mathrm|operatorname)\s*\{([^{}]*)\}/g, '$1');
    let u = 0;
    t = t.replace(/[_^](?:\{([^{}]*)\}|(\\[A-Za-z]+|.))/g, (_m, a?: string, b?: string) => {
      u += 0.7 * ((a ?? b ?? '').replace(/\\[A-Za-z]+/g, 'x').length);
      return '';
    });
    t = t.replace(/\\[A-Za-z]+/g, 'x');
    return u + t.replace(/[{}\s]/g, '').length;
  };
  const maior = simbolos.reduce((m, s) => Math.max(m, unidades(s)), 1);
  const mm = Math.round((maior * 2.4 + 8) * 2) / 2;
  return Math.min(50, Math.max(8, mm));
}
