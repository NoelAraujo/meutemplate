// filepath: web/src/paginar.js
// ============================================================================
// O PAGINADOR — distribui os blocos em folhas de 176x240mm.
//
// Por que existe: o `artbook.cls` não é uma coluna de texto. É uma grade de
// duas colunas independentes (paracol) que quebram em páginas, com um fólio no
// topo de cada folha e notas de rodapé que empurram o texto. Fazer isso com CSS
// (multi-column/overflow) não dá: o navegador não pagina. Então a conta é feita
// aqui, em milímetros e pontos tirados do próprio CSS (ver `medidas()`), e o
// resultado é uma lista de páginas que o app.js desenha.
//
// Como a medida é feita: um `#medidor` invisível, com a largura exata da coluna,
// recebe o HTML do bloco e devolve offsetHeight/getBoundingClientRect. Como o
// medidor NUNCA é escalado (o zoom do editor é um `transform`, que não mexe no
// layout), a medida que o paginador usa é a mesma que o navegador desenha.
//
// Regras copiadas do .cls:
//   * \clearpage antes de cada \chapterhead -> capítulo abre página.
//   * \needspace -> um título de seção não fica órfão no pé (10 \baselineskip);
//     um sideblock precisa de 3, pullquote/sidefigure de 4, código de 6.
//   * widowpenalty/clubpenalty = 10000 -> nenhum parágrafo deixa 1 linha sozinha.
//   * \footnoteplacement{p} -> a nota vai no pé da PÁGINA, numeração contínua.
//   * \addvspace -> o vão entre dois blocos é o MAIOR dos dois (ver `espacos`).
// ============================================================================

import { palavras, htmlDePalavras, analisar } from './inline.ts';
import { chavesCitadas, desambiguar, entradaABNT, chaveDeOrdem } from './bibliografia.ts';
import { CLASSE_CSS, COLUNA, MEDICAO, TIPO_BLOCO } from './constants.ts';
import { normalizarFigura } from './math/figuras.ts';
import { atualizarPaginasReferenciadas, gerarPaginasPosTextuaisIta, paginaFolhaRegistroIta } from './perfis/pretextuais-ita.mts';
import { gerarPaginasPosTextuaisUnip } from './perfis/pretextuais-unip.mts';
import { ESPACOS_ACADEMICO } from './perfis/espacos-academico.mts';
import { linhasComFigura } from './blocks/prancha.mts';
import { letraDaSubfigura } from './perfis/figura-composta-ita.mts';
import { registrarDiagnostico } from './diagnostico.mts';
import type { BlocoDoc } from './state.ts';
import type { CtxPaginacao } from './blocks/registry/comum.ts';
import type { CtxInline, ItemPalavra } from './inline.ts';
import type { Referencia } from './bibliografia.ts';

const PX_POR_MM = MEDICAO.PX_POR_MM;

// ---------------------------------------------------------------------------
// Tipos de domínio do paginador
// ---------------------------------------------------------------------------

/** O documento na superfície que o paginador lê. */
export interface Doc {
  blocks: readonly BlocoDoc[];
  estilo?: { id?: string; [chave: string]: any };
  literal?: boolean;
  nocite?: boolean;
  [chave: string]: any;
}

/** Nota de rodapé que acompanha uma fatia (`n` = número, `texto` = HTML). */
export interface Nota { n: number; texto: string }

/** A folha especial gerada (pré-textuais, folha de registro…). */
interface PaginaEspecial {
  id?: string;
  html: string;
  classes?: string;
  semFolio?: boolean;
  titulo?: string;
  paridadeAlvo?: string;
  contaFolha?: boolean;
  blocoId?: string;
  [chave: string]: any;
}

/** A prancha vinda da fatia do registry (folha inteira, fora das colunas). */
interface PranchaInfo {
  escuro?: boolean;
  dobra?: string;
  origemId?: string;
  [chave: string]: any;
}

/** O par que `fatiar` devolve quando a fatia cabe cortada. */
interface Corte { parte: Fatia; resto: Fatia | null }

/**
 * Pedaço colocável de um bloco numa coluna: HTML pronto, altura medida e,
 * quando o bloco é divisível, um `fatiar` que devolve o corte.
 */
export interface Fatia {
  id?: string;
  tipo?: string;
  nome?: string;
  html: string;
  notas?: Nota[];
  fatiar?: ((espaco: number) => Corte | null) | null;
  largura?: number;
  altura?: number;
  linhaAltura?: number;
  prancha?: PranchaInfo;
  paginaEspecial?: PaginaEspecial;
  base?: { id?: string };
  [chave: string]: any;
}

/** A base comum das fatias construídas pelas fábricas `fatiaDe*`. */
interface BaseFatia {
  tipo?: string;
  id?: string;
  nome?: string;
  atributos?: string;
  classe?: string;
  ordenada?: boolean;
  quebra?: boolean;
  titulo?: string;
  credito?: string;
  editavel?: string;
  campoNota?: string;
  linhaAltura?: number;
  ctx?: CtxInline | null;
  [chave: string]: any;
}

/** Capítulo intermediário: cabeçalho + os dois maços de fatias. */
interface Capitulo {
  cabecalho: { id: string; html: string } | null;
  nota: Fatia[];
  texto: Fatia[];
  capituloId?: string;
}

/** Página de UMA coluna (o que `distribuirColuna` devolve). */
export interface ColunaPagina {
  itens: { f: Fatia; gap: number }[];
  rodape: Nota[];
  notas: Nota[];
  usado: number;
  prancha?: PranchaInfo;
  paginaEspecial?: PaginaEspecial;
  pranchaDepois?: PranchaInfo;
  [chave: string]: any;
}

/** A página final que `paginar()` devolve (a folha desenhada no app). */
export interface PaginaFinal {
  numero?: number;
  numeroImpresso?: number;
  paridade?: string;
  capitulo?: string | null;
  capituloId?: string;
  nota?: { itens: { f: Fatia; gap: number }[]; rodape?: Nota[]; notas?: Nota[] };
  texto?: { itens: { f: Fatia; gap: number }[]; rodape?: Nota[]; notas?: Nota[] };
  itens?: { f: Fatia; gap: number }[];
  rodape?: Nota[];
  notas?: Nota[];
  usado?: number;
  prancha?: PranchaInfo;
  semFolio?: boolean;
  paginaEspecial?: PaginaEspecial;
  paginaEmBrancoUnip?: boolean;
  folio?: string;
  folioSimples?: string;
  [chave: string]: any;
}

/** O registry na superfície que o paginador usa. */
interface DefPaginacao {
  fatias(b: BlocoDoc, ctx: CtxPaginacao): Fatia[];
  colunaPadrao?: string;
  espacos?: { antes?: number; depois?: number };
  precisaDepois?: number;
  [chave: string]: any;
}
type RegistryPaginacao = Record<string, DefPaginacao | undefined>;

/** Vãos por tipo de bloco (em pt, como o `.cls`). */
type EspacoTipo = { antes?: number; depois?: number; precisaDepois?: number };
type TabelaEspacos = Record<string, EspacoTipo>;

/** O que o `medir` devolve. */
interface Medida { altura: number; largura: number }

/** Referência de bloco na lista (dados do bloco + id). */
type RefEntry = Referencia & { id: string; [chave: string]: any };

/** Rótulo resolvível por `\ref{}`. */
export interface Rotulo { tipo: string; nome: string; numero: string; id: string }

/** "12.24pt" | "38.76mm" -> px (96 dpi). */
export function pxDe(valor: string) {
  const m = /^\s*(-?[\d.]+)\s*(mm|cm|in|pt|pc|px|em|rem)?/.exec(String(valor));
  if (!m) return 0;
  const n = parseFloat(m[1]);
  switch (m[2]) {
    case 'mm': return n * PX_POR_MM;
    case 'cm': return n * PX_POR_MM * 10;
    case 'in': return n * 96;
    case 'pt': return n * 96 / 72;
    case 'pc': return n * 16;
    case 'em':
    case 'rem': return n * 16;
    default: return n;
  }
}

/** Lê as medidas do :root do artbook.css — uma verdade só para JS e CSS. */
export function medidas() {
  const cs = getComputedStyle(document.documentElement);
  const v = (nome: string) => cs.getPropertyValue(nome).trim();
  return {
    papelW:   pxDe(v('--papel-w')),
    papelH:   pxDe(v('--papel-h')),
    manchaW:  pxDe(v('--mancha-w')),
    manchaH:  pxDe(v('--mancha-h')),
    colNota:  pxDe(v('--col-nota')),
    colTexto: pxDe(v('--col-texto')),
    linha:    pxDe(v('--entrelinha')),
    linhaNota: pxDe(v('--nota-ent')),
    linhaCodigo: pxDe('9.69pt'),
  };
}

// ---------------------------------------------------------------------------
// Medidor
// ---------------------------------------------------------------------------

/**
 * O `#medidor` invisível e o cache de alturas — uma coisa só.
 *
 * Medir é a operação mais cara do paginador (força layout no navegador), então
 * o cache por `largura|html` é o que torna viável paginar um documento grande.
 * Elemento e cache andam juntos: o cache descreve o que foi medido COM A FONTE
 * ATUAL, e é por isso que trocar de fonte exige esquecê-lo (`limpar`).
 *
 * Era um par de variáveis soltas no módulo (`_medidor`, `_cacheMedidas`); virou
 * instância para que o estado e as operações sobre ele fiquem no mesmo lugar.
 */
class Medidor {
  #el: HTMLElement | null = null;
  #cache = new Map<string, Medida>();

  #elemento() {
    if (this.#el) return this.#el;
    this.#el = document.getElementById('medidor');
    if (!this.#el) {
      this.#el = document.createElement('div');
      this.#el.id = 'medidor';
      document.body.appendChild(this.#el);
    }
    return this.#el;
  }

  /**
   * Altura (px) de um HTML na largura de uma coluna.
   * @returns {{altura:number, largura:number}}
   */
  medir(html: string, larguraPx: number) {
    const chave = `${larguraPx.toFixed(3)}|${html}`;
    const guardado = this.#cache.get(chave);
    if (guardado != null) return guardado;
    const m = this.#elemento();
    m.style.width = `${larguraPx}px`;
    m.innerHTML = html;
    const el = m.firstElementChild;
    const altura = el ? el.getBoundingClientRect().height : 0;
    m.innerHTML = '';
    const medida = { altura, largura: larguraPx };
    if (this.#cache.size > 4000) this.#cache.clear();
    this.#cache.set(chave, medida);
    return medida;
  }

  /** Esquece as alturas medidas (a fonte ou o CSS mudou). */
  limpar() { this.#cache.clear(); }
}

const medidor = new Medidor();

/**
 * Altura (px) de um HTML na largura de uma coluna.
 * @returns {{altura:number, largura:number}}
 */
export function medir(html: string, larguraPx: number) { return medidor.medir(html, larguraPx); }

/** Esquece as alturas medidas — obrigatório depois de trocar a fonte. */
export function limparCacheDeMedidas() { medidor.limpar(); }

// ---------------------------------------------------------------------------
// Fatias: pedaços colocáveis de um bloco
// ---------------------------------------------------------------------------

/** Quantas linhas de texto cabem numa altura (para respeitar viúvas/órfãs). */
function contarLinhas(altura: number, linhaAltura: number) {
  return Math.max(1, Math.round(altura / linhaAltura));
}

/**
 * Busca binária pelo maior prefixo `n` cuja altura medida caiba em `espaco`.
 * `medirAltura(n)` mede a fatia `de .. de+n`; todas as fatias medem o corte
 * como continuação (`continua: true`), que é como o TeX decide onde partir.
 *
 * `maximo` é o maior prefixo admissível, e é o único ponto em que as três
 * fatias divergem: `total - minimo` quando o `resto` tem de conservar o
 * mínimo de itens, ou `total - 1` quando quem julga o `resto` é uma regra à
 * parte (é o caso das viúvas/órfãs do parágrafo).
 *
 * Devolve -1 quando nem o menor prefixo (`minimo`) cabe.
 */
function maiorPrefixoQueCabe({ minimo, maximo, espaco, medirAltura }: {
  minimo: number; maximo: number; espaco: number; medirAltura: (n: number) => number;
}) {
  let melhor = -1;
  let lo = minimo;
  let hi = maximo;
  while (lo <= hi) {
    const meio = (lo + hi) >> 1;
    if (medirAltura(meio) <= espaco) { melhor = meio; lo = meio + 1; } else { hi = meio - 1; }
  }
  return melhor;
}

/**
 * Monta o par `{ parte, resto }` de um corte em `de + n`.
 * `criar(de, ate, continua)` reconstrói a fatia do trecho; o `resto` é `null`
 * quando o corte chega ao fim da fatia (não sobra nada para a página seguinte).
 * A `parte` é sempre `continua: true` — a última linha dela é justificada.
 */
function parDeCorte({ criar, de, ate, n, continua }: {
  criar: (de: number, ate: number, continua?: boolean) => Fatia;
  de: number; ate: number; n: number; continua?: boolean;
}) {
  return {
    parte: criar(de, de + n, true),
    resto: (de + n < ate) ? criar(de + n, ate, continua) : null,
  };
}

/**
 * Fatia de parágrafo: guarda as PALAVRAS e sabe cortar-se ao meio.
 * `continua` diz se a fatia termina no meio do parágrafo (a última linha
 * precisa ser justificada, como no TeX, e não frouxa).
 */
export function fatiaDePalavras({ base, itens, de, ate, continua }: {
  base: BaseFatia; itens: ItemPalavra[]; de: number; ate: number; continua?: boolean;
}): Fatia {
  const criar = (a: number, b: number, cont?: boolean) => fatiaDePalavras({ base, itens, de: a, ate: b, continua: cont });
  const alturaDe = (a: number, b: number, cont: boolean | undefined, larguraPx: number) => medir(criar(a, b, cont).html, larguraPx).altura;
  // `base.ctx` ({ origem, literal, citacoes, rotulos }) é o que carimba cada
  // equação com o dono dela e resolve `\cite{}` e `\ref{}` no texto.
  const corpo = () => {
    const texto = htmlDePalavras(itens, de, ate, base.ctx || null);
    // Espaço de largura zero no fim do parágrafo: é onde o cursor pousa quando
    // o texto termina numa equação (a equação não é selecionável por dentro,
    // então sem esta âncora não haveria como digitar depois dela). A marcação
    // descarta o ZWSP ao gravar.
    return texto + '\u200b';
  };
  const atributoContinuacao = de > 0
    ? ` data-continuacao-de="${encodeURIComponent(itens[de]?.espaco || '')}"`
    : '';
  const fatia: Fatia = {
    ...base,
    get html() {
      const just = continua ? ' style="text-align-last:justify"' : '';
      return `<p class="${base.classe || 'par'}"${base.atributos || ''}${atributoContinuacao}${just}>${corpo()}</p>`;
    },
    get notas() {
      return itens.slice(de, ate).filter((p) => p.fn != null).map((p) => ({ n: p.fn!, texto: p.nota! }));
    },
    /** Corta o maior prefixo que cabe em `espaco` px. */
    fatiar(espaco: number) {
      // a largura só é conhecida depois de medirFatias(); usar this.largura
      // (e não a do fechamento) é o que faz a fatia sabida se medir certo
      const larguraPx = this.largura || 0;
      const total = ate - de;
      const minPalavras = 3;
      if (total < minPalavras * 2) return null;
      const medirCorte = (n: number) => alturaDe(de, de + n, true, larguraPx);
      let melhor = maiorPrefixoQueCabe({
        minimo: minPalavras, maximo: total - 1, espaco, medirAltura: medirCorte,
      });
      // A busca binária aprova o maior prefixo que a medida deixou passar; se
      // a medida for ruidosa (sub-pixel), desce um a um até caber de fato.
      while (melhor >= minPalavras && medirCorte(melhor) > espaco) melhor -= 1;
      if (melhor < minPalavras) return null;
      // viúva/órfã: pelo menos 2 linhas de cada lado
      const linhas = base.linhaAltura || 16.32;
      const hCorte = medirCorte(melhor);
      const hResto = alturaDe(de + melhor, ate, continua, larguraPx);
      if (contarLinhas(hCorte, linhas) < 2 || contarLinhas(hResto, linhas) < 2) return null;
      return parDeCorte({ criar, de, ate, n: melhor, continua });
    },
  };
  return fatia;
}

/** Fatia de linhas de código (o cartão é `breakable`: parte entre páginas). */
export function fatiaDeLinhas({ base, linhas, de, ate }: {
  base: BaseFatia; linhas: string[]; de: number; ate: number;
}): Fatia {
  const criar = (a: number, b: number) => fatiaDeLinhas({ base, linhas, de: a, ate: b });
  const fatia: Fatia = {
    ...base,
    get html() {
      const corpo = linhas.slice(de, ate).map((l, k) => {
        const n = de + k + 1;
        return `<span class="ln">${String(n).padStart(2, ' ')}</span>  ${l}`;
      }).join('\n');
      const classes = [CLASSE_CSS.CODIGO];
      if (de === 0) classes.push(CLASSE_CSS.CODIGO_INICIO);
      if (ate === linhas.length) classes.push(CLASSE_CSS.CODIGO_FIM);
      // Sem quebra, a linha longa rola na horizontal dentro do cartão.
      if (base.quebra) classes.push('codigo-quebra');
      const titulo = (de === 0 && base.titulo) ? `<div class="rotulo">${base.titulo}</div>` : '';
      const cred = (ate === linhas.length && base.credito)
        ? `<div class="credito-programa">${base.credito}</div>` : '';
      return `<div class="bloco bloco-codigo"${base.atributos || ''}>`
        + `<div class="${classes.join(' ')}">${titulo}`
        + `<pre${base.editavel || ''}>${corpo}</pre></div>${cred}</div>`;
    },
    get notas() { return []; },
    fatiar(espaco: number) {
      const larguraPx = this.largura || 0;
      const resta = ate - de;
      const minLinhas = 2;
      if (resta < minLinhas * 2) return null;
      const melhor = maiorPrefixoQueCabe({
        minimo: minLinhas,
        maximo: resta - minLinhas,
        espaco,
        medirAltura: (n: number) => medir(criar(de, de + n).html, larguraPx).altura,
      });
      if (melhor < minLinhas) return null;
      return parDeCorte({ criar, de, ate, n: melhor });
    },
  };
  return fatia;
}

/** Fatia genérica de itens de lista. */
export function fatiaDeItens({ base, itens, de, ate }: {
  base: BaseFatia; itens: { html: string; notas?: Nota[] }[]; de: number; ate: number;
}): Fatia {
  const criar = (a: number, b: number) => fatiaDeItens({ base, itens, de: a, ate: b });
  const fatia: Fatia = {
    ...base,
    get html() {
      const dentro = itens.slice(de, ate).map((i) => `<li>${i.html}</li>`).join('');
      const comeco = base.ordenada && de > 0 ? ` start="${de + 1}"` : '';
      return `<${base.ordenada ? 'ol' : 'ul'} class="lista"${comeco}${base.atributos}>${dentro}</${base.ordenada ? 'ol' : 'ul'}>`;
    },
    get notas() {
      return itens.slice(de, ate).flatMap((i) => i.notas || []);
    },
    fatiar(espaco: number) {
      // a largura só é conhecida depois de medirFatias(); usar this.largura
      // (e não a do fechamento) é o que faz a fatia sabida se medir certo
      const larguraPx = this.largura || 0;
      const resta = ate - de;
      const minItens = 1;
      if (resta < minItens * 2) return null;
      const melhor = maiorPrefixoQueCabe({
        minimo: minItens,
        maximo: resta - minItens,
        espaco,
        medirAltura: (n: number) => medir(criar(de, de + n).html, larguraPx).altura,
      });
      if (melhor < minItens) return null;
      return parDeCorte({ criar, de, ate, n: melhor });
    },
  };
  return fatia;
}

// ---------------------------------------------------------------------------
// Paginação
// ---------------------------------------------------------------------------

/**
 * Todos os textos do documento, para descobrir quais referências foram citadas.
 * Percorre os dados de TODO bloco (menos os `referencia`, para que uma citação
 * escrita dentro de uma referência não conte).
 */
function textosDoDocumento(blocks: readonly BlocoDoc[]) {
  const textos: string[] = [];
  const visitar = (v: unknown): void => {
    if (typeof v === 'string') textos.push(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(visitar);
  };
  for (const b of blocks) if (b.tipo !== TIPO_BLOCO.REFERENCIA) visitar(b.dados);
  return textos;
}

const vao = (espacos: TabelaEspacos, de: string | undefined, para: string | undefined) => Math.max(espacos[de ?? '']?.depois ?? 0, espacos[para ?? '']?.antes ?? 0);

// ---------------------------------------------------------------------------
// Etapas do paginador
//
// `paginar()` era uma função de 327 linhas com sete responsabilidades. Cada
// etapa abaixo faz uma só coisa e tem nome próprio; `paginar()` no fim só as
// encadeia, na mesma ordem de antes.
// ---------------------------------------------------------------------------

/**
 * Numeração dinâmica, como o LaTeX: capítulos, seções, figuras, programas,
 * tabelas e equações ganham número na ordem em que aparecem, e cada `etiqueta`
 * do usuário vira um rótulo resolvível por `\ref{}`.
 * @returns {{numeros: Map, rotulos: Map}}
 */
function numerarBlocos(doc: Doc) {
  const numeros = new Map<string, string>();
  const prefixo = new Map<string, string>();
  // rótulo escrito pelo usuário -> { tipo, nome, numero }: é o que resolve
  // `\ref{fig:x}` no texto e o `\label{}` do .tex exportado.
  const rotulos = new Map<string, Rotulo>();
  // No Artbook, flutuantes e equações correm pelo documento inteiro. O perfil
  // TG ITA também mantém a contagem de programas global, mas reinicia figuras,
  // tabelas e equações em cada capítulo, como o exemplo 4.1 do modelo.
  const contagem = { capitulo: 0, secao: 0, subsecao: 0, subsubsecao: 0, figura: 0, programa: 0, equacao: 0, tabela: 0 };
  const tgIta = doc.estilo?.id === 'tg-ita';
  const tccUnip = doc.estilo?.id === 'tcc-unip';
  const contagemPorCapitulo = { figura: 0, equacao: 0, tabela: 0 };
  const contagensPosTextuais = new Map<string, { secao: number; subsecao: number; subsubsecao: number }>();

  /** Etiqueta escrita pelo usuário -> o que o `\ref{}` resolve. */
  const registrarRotulo = (etiqueta: unknown, tipo: string, nome: string, numero: string, id: string) => {
    const chave = String(etiqueta || '').trim();
    if (chave) rotulos.set(chave, { tipo, nome, numero, id });
  };
  const prefixoAtual = () => {
    for (let i = doc.blocks.length - 1; i >= 0; i -= 1) {
      const p = prefixo.get(doc.blocks[i].id);
      if (p) return p;
    }
    return '1';
  };
  /**
   * O prefixo das seções de um capítulo, em ordem de precedência:
   *   1. o campo "Prefixo das seções", quando o autor o preenche (é o que
   *      permite "Aula 01" → seções "01.1");
   *   2. o NÚMERO escrito no capítulo — se o autor troca "1" por "4" à mão, as
   *      seções acompanham ("4.1"), que é o que se espera do número visível;
   *   3. a contagem na ordem do livro, quando não há número nem prefixo.
   */
  const prefixoDoCapitulo = (b: BlocoDoc) => {
    const escrito = String(b.dados.prefixo || '').trim();
    if (escrito) return escrito;
    return String(b.dados.numero || '').trim() || String(contagem.capitulo);
  };
  const proximoNumero = (tipo: string) => {
    contagem[tipo as keyof typeof contagem] += 1;
    if (!tgIta) return String(contagem[tipo as keyof typeof contagem]);
    contagemPorCapitulo[tipo as keyof typeof contagemPorCapitulo] += 1;
    return `${prefixoAtual()}.${contagemPorCapitulo[tipo as keyof typeof contagemPorCapitulo]}`;
  };
  const numeroDeSecaoPosTextual = (b: BlocoDoc, nivel: string) => {
    const pos = b.dados?._posTextual;
    if (!pos) return null;
    const campo = pos.campo === 'conteudoAnexo' ? 'anexo' : 'apendice';
    const letra = String(pos.letra || 'A').toLocaleUpperCase('pt-BR');
    const chave = `${campo}:${letra}`;
    const contagemPos = contagensPosTextuais.get(chave)
      || { secao: 0, subsecao: 0, subsubsecao: 0 };
    if (nivel === 'secao') {
      contagemPos.secao += 1;
      contagemPos.subsecao = 0;
      contagemPos.subsubsecao = 0;
    } else if (nivel === 'subsecao') {
      contagemPos.subsecao += 1;
      contagemPos.subsubsecao = 0;
    } else {
      contagemPos.subsubsecao += 1;
    }
    contagensPosTextuais.set(chave, contagemPos);
    const prefixoPos = `${letra}.${contagemPos.secao}`;
    if (nivel === 'secao') return prefixoPos;
    if (nivel === 'subsecao') return `${prefixoPos}.${contagemPos.subsecao}`;
    return `${prefixoPos}.${contagemPos.subsecao}.${contagemPos.subsubsecao}`;
  };

  /**
   * Como cada tipo NUMERADO se conta. Tipo fora desta tabela não é numerado —
   * parágrafo, citação, nota lateral e referência não entram no índice.
   * Uma tabela (e não uma cadeia de `else if`) porque acrescentar um tipo
   * numerado passa a ser uma entrada aqui, sem tocar no laço.
   */
  const numeradores: Record<string, (b: BlocoDoc) => void> = {
    capitulo(b) {
      contagem.capitulo += 1;
      contagem.secao = 0;
      contagem.subsecao = 0;
      contagem.subsubsecao = 0;
      if (tgIta) {
        contagemPorCapitulo.figura = 0;
        contagemPorCapitulo.equacao = 0;
        contagemPorCapitulo.tabela = 0;
      }
      prefixo.set(b.id, prefixoDoCapitulo(b));
      numeros.set(b.id, b.dados.numero || String(contagem.capitulo));
    },
    secao(b) {
      const pos = numeroDeSecaoPosTextual(b, 'secao');
      if (pos) { numeros.set(b.id, pos); return; }
      contagem.secao += 1;
      contagem.subsecao = 0;
      contagem.subsubsecao = 0;
      numeros.set(b.id, `${prefixoAtual()}.${contagem.secao}`);
    },
    subsecao(b) {
      const pos = numeroDeSecaoPosTextual(b, 'subsecao');
      if (pos) { numeros.set(b.id, pos); return; }
      contagem.subsecao += 1;
      contagem.subsubsecao = 0;
      numeros.set(b.id, `${prefixoAtual()}.${contagem.secao}.${contagem.subsecao}`);
    },
    subsubsecao(b) {
      const pos = numeroDeSecaoPosTextual(b, 'subsubsecao');
      if (pos) { numeros.set(b.id, pos); return; }
      contagem.subsubsecao += 1;
      numeros.set(b.id, `${prefixoAtual()}.${contagem.secao}.${contagem.subsecao}.${contagem.subsubsecao}`);
    },
    figura(b) {
      const numero = proximoNumero('figura');
      numeros.set(b.id, `Figura ${numero}`);
      registrarRotulo(b.dados.etiqueta, 'figura', 'Figura', numero, b.id);
    },
    codigo(b) {
      contagem.programa += 1;
      numeros.set(b.id, `Programa ${contagem.programa}`);
    },
    prancha(b) {
      if (tgIta) {
        const figuras = linhasComFigura(b.dados);
        if (figuras.length) {
          const numero = proximoNumero('figura');
          numeros.set(b.id, `Figura ${numero}`);
          figuras.forEach((linha, i) => {
            const parte = figuras.length > 1 ? `${numero}(${letraDaSubfigura(i)})` : numero;
            numeros.set(`${b.id}:${linha.id}:figura`, `Figura ${parte}`);
            registrarRotulo(linha.figura!.etiqueta, 'figura', 'Figura', parte, b.id);
          });
        }
        for (const linha of b.dados.linhas || []) {
          if (linha.codigo) numeros.set(`${b.id}:${linha.id}:codigo`, `Programa ${++contagem.programa}`);
        }
        return;
      }
      // A prancha não recebe número próprio: ela numera as figuras e os
      // programas que estão DENTRO dela, com chave composta. A etiqueta da
      // célula vira rótulo do documento, como a do bloco Figura.
      for (const linha of b.dados.linhas || []) {
        if (linha.figura) {
          const numero = proximoNumero('figura');
          numeros.set(`${b.id}:${linha.id}:figura`, `Figura ${numero}`);
          registrarRotulo(linha.figura.etiqueta, 'figura', 'Figura',
            numero, b.id);
        }
        if (linha.codigo) {
          contagem.programa += 1;
          numeros.set(`${b.id}:${linha.id}:codigo`, `Programa ${contagem.programa}`);
        }
      }
    },
    tabela(b) {
      const numero = proximoNumero('tabela');
      numeros.set(b.id, `Tabela ${numero}`);
      registrarRotulo(b.dados.etiqueta, 'tabela', 'Tabela', numero, b.id);
    },
    equacao(b) {
      // Com figura, o bloco vira FIGURA na folha e entra na MESMA contagem das
      // outras (o bloco Figura e as células de prancha): é o que faz o "Figura
      // N" da legenda bater com o resto do livro. O número da equação deixa de
      // existir aqui — a equação agora é a legenda, não um display numerado.
      if (normalizarFigura(b.dados.figura)) {
        const numero = proximoNumero('figura');
        numeros.set(b.id, `Figura ${numero}`);
        registrarRotulo(b.dados.etiqueta, 'figura', 'Figura', numero, b.id);
        return;
      }
      // No Artbook, equação só ganha número se for para ser citada: rótulo
      // preenchido ou "numerada = sim". No TG ITA, todas são numeradas.
      const numerada = String(b.dados.numerada || 'nao') === 'sim'
        || String(b.dados.rotulo || '').trim() !== '';
      if (!tgIta && !numerada) { numeros.set(b.id, ''); return; }
      const numero = proximoNumero('equacao');
      numeros.set(b.id, numero);
      registrarRotulo(b.dados.etiqueta, 'equacao', 'Equação', numero, b.id);
    },
  };

  for (const b of doc.blocks) {
    if (tccUnip && b.dados?._posTextual?.marcador) continue;
    numeradores[b.tipo]?.(b);
  }
  return { numeros, rotulos };
}

/**
 * Quais referências entram na lista e com que ano. Só as CITADAS entram (é o
 * que o BibTeX faz), em ordem alfabética de sobrenome, com 2020a/2020b para
 * obras do mesmo autor no mesmo ano — o comportamento do abntex2-alf.
 * @returns {{refsCitadas: Array, citacoes: Map}}
 */
function montarCitacoes(doc: Doc) {
  const todasAsRefs: RefEntry[] = doc.blocks
    .filter((b) => b.tipo === TIPO_BLOCO.REFERENCIA)
    .map((b) => ({ ...b.dados, id: b.id }));
  const citadas = new Set(chavesCitadas(textosDoDocumento(doc.blocks)));
  // `\nocite{*}` (o botão "listar todas"): entra tudo, citado ou não.
  const refsCitadas = todasAsRefs
    .filter((r) => doc.nocite || citadas.has(String(r.chave || '').trim()))
    .sort((a, b) => chaveDeOrdem(a).localeCompare(chaveDeOrdem(b), 'pt-BR'));
  const anosDesambiguados = desambiguar(refsCitadas);
  const citacoes = new Map<string, RefEntry>();
  for (const r of refsCitadas) {
    const chave = String(r.chave || '').trim();
    if (chave) citacoes.set(chave, { ...r, ano: anosDesambiguados.get(chave) || r.ano });
  }
  return { refsCitadas, citacoes };
}

/**
 * Blocos -> capítulos, cada um com os dois maços de fatias (coluna de notas e
 * coluna de texto). A página de Referências entra como um capítulo a mais.
 */
function montarCapitulos({ doc, registry, ctx, contadorNotas, refsCitadas, citacoes, rotulos, composicao }: {
  doc: Doc; registry: RegistryPaginacao; ctx: CtxPaginacao; contadorNotas: { prox: number };
  refsCitadas: RefEntry[]; citacoes: Map<string, RefEntry>; rotulos: Map<string, Rotulo>; composicao: string;
}) {
  const capitulos: Capitulo[] = [];
  const tccUnip = doc.estilo?.id === 'tcc-unip';
  const fatiasPretextuaisUnip: Fatia[] = [];
  const blocosPosTextuais = new Map<string, BlocoDoc[]>();
  let atual: Capitulo = { cabecalho: null, nota: [], texto: [] };
  for (const b of doc.blocks) {
    if (tccUnip && b.dados?._posTextual) {
      const destino = b.dados._posTextual;
      if (!destino.marcador) {
        const grupo = destino.grupo || (destino.campo === 'conteudoApendice' ? '__apendice-unip' : '__anexo-unip');
        const lista = blocosPosTextuais.get(grupo) || [];
        lista.push(b);
        blocosPosTextuais.set(grupo, lista);
      }
      continue;
    }
    if (b.tipo === TIPO_BLOCO.CAPITULO) {
      if (atual.cabecalho || atual.nota.length || atual.texto.length) capitulos.push(atual);
      // O cabeçalho já vira HTML pronto: a página de Referências usa o mesmo
      // caminho, com um título que não é bloco.
      atual = {
        cabecalho: { html: registry.capitulo!.fatias(b, ctx)[0].html, id: b.id },
        nota: [],
        texto: [],
      };
      continue;
    }
    const def = registry[b.tipo];
    if (!def) continue;
    const col = composicao === 'uma-coluna' ? COLUNA.TEXTO : (b.coluna || def.colunaPadrao);
    const fatias = def.fatias(b, ctx);
    if (tccUnip && b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP) {
      fatiasPretextuaisUnip.push(...fatias);
      continue;
    }
    (col === COLUNA.NOTA ? atual.nota : atual.texto).push(...fatias);
  }
  if (atual.cabecalho || atual.nota.length || atual.texto.length) capitulos.push(atual);

  // As páginas pré-textuais pertencem ao perfil do documento, não à sequência
  // dos blocos de conteúdo. Sempre vêm antes do fluxo e não podem se intercalar
  // com Introdução ou qualquer bloco criado pelo usuário.
  if (fatiasPretextuaisUnip.length) capitulos.unshift({
    cabecalho: null, nota: [], texto: fatiasPretextuaisUnip,
  });

  // --- página de Referências (como o \referencias{referencias} do .cls) -----
  const tgIta = doc.estilo?.id === 'tg-ita';
  if (refsCitadas.length || tgIta || tccUnip) {
    const ctxRef = { origem: null, literal: false, citacoes, rotulos };
    const fatias = refsCitadas.map((r) => {
      const { pedacos } = analisar(entradaABNT(r), contadorNotas, { prox: 0 });
      const itens = palavras(pedacos);
      return fatiaDePalavras({
        base: {
          tipo: TIPO_BLOCO.PARAGRAFO, id: r.id, nome: 'Referência',
          atributos: ` data-id="${r.id}" data-nome="Referência" data-campo="detalhes"`,
          classe: 'par', campoNota: 'detalhes', ctx: ctxRef,
        },
        itens, de: 0, ate: itens.length, continua: false,
      });
    });
    capitulos.push({
      cabecalho: {
        id: '__referencias',
        html: '<header class="capitulo capitulo-referencias">'
          + '<span class="tit">Referências</span></header>',
      },
      nota: [],
      texto: fatias,
    });
  }
  if (tgIta) {
    const blocoPretextual = doc.blocks.find((bloco: { tipo: string; }) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA);
    for (const pagina of gerarPaginasPosTextuaisIta({
      id: blocoPretextual?.id || '',
      dados: blocoPretextual?.dados || {},
    })) {
      const escHtml = (valor: unknown) => String(valor ?? '').replace(/[&<>"]/gu, (caractere) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
      } as Record<string, string>)[caractere]);
      const tituloCampo = `<span data-id="${escHtml(pagina.blocoId)}" data-campo="${pagina.tituloCampo}" data-pretextual-direct="true" data-placeholder="${pagina.singular} A — título" contenteditable="true" spellcheck="false">${escHtml(pagina.textoTitulo)}</span>`;
      let texto: Fatia[] = [];
      if (pagina.texto.trim()) {
        const { pedacos } = analisar(pagina.texto, contadorNotas, { prox: 0 });
        const itens = palavras(pedacos);
        texto = [fatiaDePalavras({
          base: {
            tipo: TIPO_BLOCO.PARAGRAFO,
            id: pagina.id,
            nome: pagina.titulo,
            atributos: ` data-id="${escHtml(pagina.blocoId)}" data-nome="${escHtml(pagina.titulo)}" data-campo="${pagina.campo}" contenteditable="true" spellcheck="false"`,
            classe: 'par',
            campoNota: pagina.campo,
            ctx: { origem: null, literal: !!doc.literal, citacoes, rotulos },
          },
          itens,
          de: 0,
          ate: itens.length,
          continua: false,
        })];
      } else {
        const placeholder = `Escreva aqui o conteúdo de ${pagina.titulo.toLowerCase()}.`;
        texto = [{
          id: pagina.id,
          tipo: TIPO_BLOCO.PARAGRAFO,
          nome: pagina.titulo,
          html: `<p class="par" data-id="${escHtml(pagina.blocoId)}" data-nome="${escHtml(pagina.titulo)}" data-campo="${pagina.campo}" data-placeholder="${escHtml(placeholder)}" contenteditable="true" spellcheck="false"></p>`,
          notas: [],
          fatiar: null,
        }];
      }
      capitulos.push({
        cabecalho: {
          id: pagina.id,
          html: `<header class="capitulo capitulo-pos-textual"><span class="tit">${tituloCampo}</span></header>`,
        },
        texto,
        nota: [],
      });
    }

    // --- Folha de Registro do Documento: a ÚLTIMA folha do TG --------------
    // Não é capítulo (não entra no sumário) nem texto: é uma folha de
    // formulário, como as pré-textuais, e sem fólio. Ver
    // `perfis/pretextuais-ita-folhas.mjs` (o formulário) e o `tg-ita.css`.
    const registro = paginaFolhaRegistroIta({
      id: blocoPretextual?.id || '',
      dados: blocoPretextual?.dados || {},
    });
    if (registro) {
      const idBloco = blocoPretextual?.id || '';
      capitulos.push({
    cabecalho: null,
    nota: [],
    texto: [{
            id: registro.id,
            tipo: TIPO_BLOCO.PRETEXTUAIS_ITA,
            nome: registro.titulo,
            html: `<div data-id="${idBloco}" data-nome="${registro.titulo}"></div>`,
            notas: [],
            fatiar: null,
            paginaEspecial: { ...registro.paginaEspecial, blocoId: idBloco },
        }],
});
    }
  }
  if (tccUnip) {
    const blocoPretextual = doc.blocks.find((bloco: { tipo: string; }) => bloco.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP);
    const escHtml = (valor: unknown) => String(valor ?? '').replace(/[&<>"]/gu, (caractere) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
    } as Record<string, string>)[caractere]);
    for (const pagina of gerarPaginasPosTextuaisUnip({ id: blocoPretextual?.id || '', dados: blocoPretextual?.dados || {}, blocos: doc.blocks })) {
      const rotulo = pagina.titulo.split(' – ')[0];
      const tipoElemento = pagina.tipoElemento === 'apendice' ? 'apêndice' : 'anexo';
      const tituloAtributos = pagina.tituloDireto
        ? `data-id="${escHtml(pagina.blocoId)}" data-pretextual-direct="true"`
        : `data-id="${escHtml(pagina.blocoId)}"`;
      const titulo = `${escHtml(rotulo)} – <span ${tituloAtributos} data-campo="${pagina.tituloCampo}" data-placeholder="Título do ${tipoElemento}" contenteditable="true" spellcheck="false">${escHtml(pagina.textoTitulo)}</span>`;
      const posAttrs = `data-pos-textual-bloco="${escHtml(blocoPretextual?.id || '')}" data-pos-textual-campo="${pagina.campo}" data-pos-textual-grupo="${escHtml(pagina.grupo)}" data-pos-textual-letra="${escHtml(pagina.letra)}" data-pos-textual-tipo="${pagina.tipoElemento}"`;
      let texto: Fatia[] = [];
      if (pagina.texto.trim()) {
        const { pedacos } = analisar(pagina.texto, contadorNotas, { prox: 0 });
        texto = [fatiaDePalavras({
          base: {
            tipo: TIPO_BLOCO.PARAGRAFO, id: pagina.id, nome: pagina.titulo,
            atributos: ` data-id="${escHtml(pagina.blocoId)}" data-nome="${escHtml(pagina.titulo)}" data-campo="${pagina.campo}" ${posAttrs} contenteditable="true" spellcheck="false"`,
            classe: 'par', campoNota: pagina.campo,
            ctx: { origem: null, literal: !!doc.literal, citacoes, rotulos },
          },
          itens: palavras(pedacos), de: 0, ate: palavras(pedacos).length, continua: false,
        })];
      } else {
        texto = [{
          id: pagina.id, tipo: TIPO_BLOCO.PARAGRAFO, nome: pagina.titulo,
          html: `<p class="par" data-id="${escHtml(pagina.blocoId)}" data-nome="${escHtml(pagina.titulo)}" data-campo="${pagina.campo}" ${posAttrs} data-placeholder="Escreva o conteúdo deste elemento." contenteditable="true" spellcheck="false"></p>`,
          notas: [], fatiar: null,
        }];
      }
      for (const blocoPosTextual of blocosPosTextuais.get(pagina.grupo) || []) {
        const definicao = registry[blocoPosTextual.tipo];
        if (definicao) texto.push(...definicao.fatias(blocoPosTextual, ctx));
      }
      capitulos.push({
        capituloId: pagina.id,
        cabecalho: { id: pagina.id, html: `<header class="capitulo capitulo-pos-textual unip-titulo-sem-numero" data-id="${escHtml(pagina.id)}" data-nome="${escHtml(pagina.titulo)}" ${posAttrs}><span class="tit">${titulo}</span></header>` },
        texto, nota: [],
      });
    }
  }
  return capitulos;
}

/** Fixa largura, altura e entrelinha em cada fatia — é o que `fatiar` usa. */
function medirFatias(fatias: Fatia[], largura: number, linha: number) {
  for (const f of fatias) {
    f.largura = largura;
    f.altura = medir(f.html, largura).altura;
    f.linhaAltura = f.linhaAltura || linha;
  }
}

/** Altura do rodapé de notas: ele empurra o texto, então entra na conta. */
function alturaRodape(notas: Nota[], largura: number) {
  if (!notas.length) return 0;
  // O HTML tem de ser o MESMO que `preencherColuna` desenha (app.js): badge
  // colado no texto, sem espaço — quem separa os dois é o `margin-right` de
  // `.rodape .badge`. Com um espaço a mais aqui, a medida saía maior que o
  // desenho e a última palavra da nota podia quebrar em linha diferente.
  const html = `<div class="rodape"><div class="regua"></div>${
    notas.map((nt) => `<div class="${CLASSE_CSS.NOTA}"><span class="badge">${nt.n}</span><span class="texto">${nt.texto}</span></div>`).join('')
  }</div>`;
  return medir(html, largura).altura;
}

/**
 * O bloco não coube: tenta cortá-lo em `espaco`. Em caso de corte, empurra a
 * `parte` para a página e deixa o `resto` na fila de fatias.
 * @returns {number|null} o novo índice em `fatias` (ou `null` se não houve corte)
 */
function cortarParaCaber({ fatia, pag, gap, espaco, largura, linha, fatias, indice }: {
  fatia: Fatia; pag: ColunaPagina; gap: number; espaco: number; largura: number;
  linha: number; fatias: Fatia[]; indice: number;
}) {
  const corte = fatia.fatiar ? fatia.fatiar(espaco) : null;
  if (!corte) return null;
  corte.parte.largura = largura;
  corte.parte.altura = medir(corte.parte.html, largura).altura;
  corte.parte.linhaAltura = corte.parte.linhaAltura || linha;
  pag.itens.push({ f: corte.parte, gap });
  pag.usado += gap + corte.parte.altura;
  pag.notas.push(...(corte.parte.notas || []).filter((nt) => !pag.notas.some((j) => j.n === nt.n)));
  pag.rodape = pag.notas.slice();
  if (!corte.resto) return indice + 1;
  corte.resto.largura = largura;
  corte.resto.altura = medir(corte.resto.html, largura).altura;
  corte.resto.linhaAltura = corte.resto.linhaAltura || linha;
  fatias[indice] = corte.resto;
  return indice;
}

/**
 * Distribui UMA coluna em páginas de coluna (`{ itens, rodape, notas, usado }`),
 * intercalando a folha inteira da prancha quando ela aparece.
 */
function distribuirColuna({ fatias, largura, capPrimeira, M, espacos, avisos }: {
  fatias: Fatia[]; largura: number; capPrimeira: number; M: ReturnType<typeof medidas>;
  espacos: TabelaEspacos; avisos: string[];
}) {
  medirFatias(fatias, largura, M.linha);
  const saidas: ColunaPagina[] = [];
  let i = 0;
  let guarda = 0;

  while (i < fatias.length) {
    guarda += 1;
    if (guarda > 20000) { avisos.push('paginação interrompida (laço)'); break; }
    const primeiraPagina = saidas.length === 0;
    const capacidade = primeiraPagina ? capPrimeira : M.manchaH;
    const pag: ColunaPagina = { itens: [], rodape: [], notas: [], usado: 0 };
    let avancou = false;

    while (i < fatias.length) {
      const f = fatias[i];

      // As folhas pré-textuais são páginas inteiras do modelo institucional:
      // fecham o fluxo anterior e entram sem ocupar a mancha de texto.
      if (f.paginaEspecial) {
        if (pag.itens.length || pag.notas.length) break;
        pag.paginaEspecial = f.paginaEspecial;
        i += 1;
        break;
      }

      // Prancha: não ocupa coluna nenhuma. Ela fecha a página corrente e sai
      // como folha inteira logo depois — como a fila de pranchas do .cls.
      if (f.prancha) {
        if (!saidas.length && !pag.itens.length) {
          // Abre a página do cabeçalho de capítulo, para ele não se perder.
          saidas.push({ itens: [], rodape: [], notas: [], usado: 0 });
        }
        // O id do bloco vai junto: a lista de blocos agrupa por página por ele.
        pag.pranchaDepois = { ...f.prancha, origemId: f.base?.id ?? f.id };
        i += 1;
        break;
      }

      const anterior = pag.itens.length ? pag.itens[pag.itens.length - 1].f : null;
      // A tabela `espacos` está em pontos (como o .cls); a conta de encaixe
      // é em px. Sem esta conversão o vão entraria 0,75x menor.
      const gapPt = anterior
        ? vao(espacos, anterior.tipo, f.tipo)
        : (primeiraPagina ? (espacos[f.tipo ?? '']?.antes ?? 0) : 0);
      const gap = pxDe(`${gapPt}pt`);

      const novas = (f.notas || []).filter((nt) => !pag.notas.some((j) => j.n === nt.n));
      const hRodape = alturaRodape(pag.notas.concat(novas), largura);
      const disponivel = capacidade - pag.usado - hRodape;

      // \needspace{n\baselineskip}: o bloco só entra se, além dele, ainda
      // couberem n linhas do que vem depois (é o que impede um título de
      // seção de ficar sozinho no pé da página). Se não houver nada depois,
      // a exigência cai — em TeX o efeito seria só uma página a mais.
      const precisa = espacos[f.tipo ?? '']?.precisaDepois || 0;
      const exigido = (precisa && i < fatias.length - 1) ? precisa * M.linha : 0;

      if (f.altura! + gap + exigido <= disponivel) {
        pag.itens.push({ f, gap });
        pag.usado += gap + f.altura!;
        pag.notas.push(...novas);
        pag.rodape = pag.notas.slice();
        i += 1;
        avancou = true;
        continue;
      }

      // não coube: tenta cortar
      const novoIndice = cortarParaCaber({
        fatia: f, pag, gap, espaco: disponivel - gap,
        largura, linha: M.linha, fatias, indice: i,
      });
      if (novoIndice !== null) {
        i = novoIndice;
        avancou = true;
        break;              // a página encheu
      }

      if (!avancou && pag.itens.length === 0) {
        // não cabe nem numa página vazia: coloca assim mesmo (o .cls deixaria
        // estourar a caixa) e avisa — com o caminho da solução quando ele
        // existe: a figura tem campo de largura no painel.
        const dica = f.tipo === TIPO_BLOCO.FIGURA
          ? ': diminua a imagem (campo "Largura do desenho") ou divida-a'
          : ': diminua ou divida o conteúdo';
        avisos.push(`bloco "${f.nome || f.tipo}" é mais alto que a coluna (${Math.round(f.altura!)}px > ${Math.round(capacidade)}px)${dica}`);
        pag.itens.push({ f, gap: 0 });
        pag.usado += f.altura!;
        pag.notas.push(...novas);
        pag.rodape = pag.notas.slice();
        i += 1;
      }
      break;                // fecha a página e continua na próxima
    }

    if (!pag.itens.length && !pag.pranchaDepois && !pag.paginaEspecial && i < fatias.length) break;  // Página vazia entre DUAS pranchas seguidas não existe: no .cls as duas saem
// coladas. A figura na dobra depende disso — as duas metades têm de ficar
// vizinhas, e a coluna de notas atravessa as duas.
const entrePranchas = !pag.itens.length && !pag.notas.length
    && !!saidas[saidas.length - 1]?.prancha;
    if (!entrePranchas) saidas.push(pag);
    if (pag.pranchaDepois) {
      // A folha da prancha entra na fila desta coluna também, para as duas
// colunas casarem na hora de montar as páginas.
saidas.push({ itens: [], rodape: [], notas: [], usado: 0, prancha: pag.pranchaDepois });
    }
  }
  return saidas.length ? saidas : [{ itens: [], rodape: [], notas: [], usado: 0 }];
}

/**
 * Junta as duas colunas de cada capítulo em folhas. É aqui que a prancha vira
 * folha inteira e que a página vazia de abertura é descartada.
 */
function montarPaginas({ capitulos, M, registry, avisos, composicao = 'duas-colunas', perfil = '' }: {
  capitulos: Capitulo[]; M: ReturnType<typeof medidas>; registry: RegistryPaginacao;
  avisos: string[]; composicao?: string; perfil?: string;
}) {
  const paginas: PaginaFinal[] = [];

  for (const cap of capitulos) {
    if (perfil === 'tcc-unip' && cap.cabecalho && paginas.length % 2 === 1) {
      paginas.push({ itens: [], rodape: [], notas: [], usado: 0, semFolio: true, paginaEmBrancoUnip: true });
    }
    // altura do cabeçalho de capítulo (se houver)
    let alturaCabecalho = 0;
    let htmlCabecalho = null;
    if (cap.cabecalho) {
      htmlCabecalho = cap.cabecalho.html;
      const m = medir(htmlCabecalho, M.manchaW).altura;
      alturaCabecalho = m + pxDe(getComputedStyle(document.documentElement).getPropertyValue('--abaixo-capitulo') || '11.5pt');
    }
    const capPrimeira = M.manchaH - alturaCabecalho;
    // A tabela de vãos é a da COMPOSIÇÃO: a do livro (registry) ou a medida no
    // modelo do ITA (`espacos-academico.mjs`). Uma consulta por capítulo.
    const espacos = espacosDe(registry, composicao);

    const colunas = composicao === 'uma-coluna'
      ? {
        nota: [{ itens: [], rodape: [], notas: [], usado: 0 }],
        texto: distribuirColuna({ fatias: cap.texto, largura: M.manchaW, capPrimeira, M, espacos, avisos }),
      }
      : {
        nota: distribuirColuna({ fatias: cap.nota, largura: M.colNota, capPrimeira, M, espacos, avisos }),
        texto: distribuirColuna({ fatias: cap.texto, largura: M.colTexto, capPrimeira, M, espacos, avisos }),
      };
    // A prancha ocupa a folha inteira: a coluna de notas NÃO gasta uma página
    // nela — o conteúdo dela atravessa a prancha e continua depois.
    let iNota = 0;
    let primeira = true;
    for (const tp of colunas.texto) {
      if (tp.paginaEspecial) {
        if (perfil === 'tcc-unip') {
          const proximaParidade = (paginas.length + 1) % 2 === 0 ? 'par' : 'impar';
          const alvo = tp.paginaEspecial.paridadeAlvo || 'impar';
          if (proximaParidade !== alvo) paginas.push({
            itens: [], rodape: [], notas: [], usado: 0, semFolio: true, paginaEmBrancoUnip: true,
            nota: { itens: [], rodape: [] }, texto: { itens: [], rodape: [] },
          });
        }
        paginas.push({ paginaEspecial: tp.paginaEspecial, nota: { itens: [], rodape: [] }, texto: { itens: [], rodape: [] } });
        continue;
      }
      if (tp.prancha) {
        // A figura na dobra é UMA imagem partida entre as duas páginas do par:
        // a ímpar recebe a metade esquerda e a par a direita. Se a primeira
        // metade cair numa página par, no livro as duas saem trocadas — é o
        // que este aviso diz (o editor não inventa uma página para consertar).
        if (tp.prancha.dobra === 'esquerda' && (paginas.length + 1) % 2 === 0) {
          avisos.push('a figura na dobra começa numa página par: no livro as metades saem trocadas '
            + '(a página da esquerda mostra a metade direita). Encaixe a prancha numa página ímpar.');
        }
        // Página inteira: sem colunas. As duas entram vazias para a folha ter a
// MESMA forma das outras (o resto do app percorre `p.nota`/`p.texto`).
paginas.push({
    prancha: tp.prancha, semFolio: tp.prancha.escuro, numero: 0,
    nota: { itens: [], rodape: [] }, texto: { itens: [], rodape: [] },
});
        continue;
      }
      const nota: { itens: { f: Fatia; gap: number }[]; rodape: Nota[] } = colunas.nota[iNota] || { itens: [], rodape: [] };
      const cabecalho = primeira ? htmlCabecalho : null;
      // Página sem nada NÃO é página: ela nasce quando o capítulo abre com uma
      // prancha (o `distribuir` reserva a folha do cabeçalho antes dela) e o
      // cabeçalho não existe. O número do fólio também não pode andar por causa
      // dela — é o mesmo motivo pelo qual o `.cls` não cria página vazia.
      if (!tp.itens.length && !nota.itens.length && !nota.rodape?.length && !cabecalho) continue;
      iNota += 1;
      paginas.push({ capitulo: cabecalho, capituloId: cabecalho ? cap.cabecalho?.id : undefined, nota, texto: tp });
      primeira = false;
    }
    while (iNota < colunas.nota.length) {
      const nota = colunas.nota[iNota++];
      if (!nota.itens.length && !nota.rodape?.length) continue;
      paginas.push({ nota, texto: { itens: [], rodape: [] } });
    }
  }

  return paginas;
}

/**
 * Numeração dos fólios. O `.cls` numera TODA página com o próprio número
 * (l.195): é o desenho da página par, que o editor chama de modo página simples.
 *
 * Saem DOIS textos por página, porque quem escolhe qual mostrar é o modo de
 * exibição — e essa escolha é do CSS, para trocar de modo não precisar
 * repaginar (ver o bloco `.folio` no `artbook.css`):
 *
 *   folioSimples -> o PRÓPRIO número (n). É o que o `.cls` faz e o que o modo
 *                   página simples mostra.
 *   folio        -> o fólio de abertura ("n-1–n" na par), que só existe no modo
 *                   revista do editor: com as duas páginas lado a lado, o
 *                   intervalo diz o que a página sozinha não diria. NÃO tem
 *                   equivalente na classe — é convenção de tela.
 *
 * Página sem fólio (prancha escura, `\thispagestyle{empty}`) não leva nenhum dos
 * dois: nem régua, nem número.
 */
function numerarFolios(paginas: PaginaFinal[], perfil = '') {
  const total = paginas.length;
  const romano = (valor: number) => {
    const pares: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
    let n = valor;
    let resultado = '';
    for (const [valorSimbolo, simbolo] of pares) while (n >= valorSimbolo) { resultado += simbolo; n -= valorSimbolo; }
    return resultado;
  };
  paginas.forEach((p, idx) => {
    const n = idx + 1;
    p.numero = n;
    p.paridade = n % 2 === 0 ? 'par' : 'impar';
    if (perfil === 'tcc-unip') {
      if (p.paginaEspecial) {
        p.folio = ''; p.folioSimples = '';
        return;
      }
      const contadasAntes = paginas.slice(0, idx).reduce((soma, anterior) => {
        if (anterior.paginaEspecial) return soma + (anterior.paginaEspecial.contaFolha === false ? 0 : 1);
        return soma + 1;
      }, 0);
      const numeroImpressao = contadasAntes + 1;
      p.numeroImpresso = numeroImpressao;
      p.folioSimples = String(numeroImpressao);
      p.folio = String(numeroImpressao);
      if (p.semFolio) { p.folio = ''; p.folioSimples = ''; }
      return;
    }
    if (p.paginaEspecial) {
      if (p.paginaEspecial.semFolio) { p.folio = ''; p.folioSimples = ''; return; }
      p.folio = romano(n);
      p.folioSimples = p.folio;
      return;
    }
    // A página pode já ter sido marcada como sem fólio (prancha escura, que usa
    // \thispagestyle{empty}): aí ela não leva régua nem número.
    if (p.semFolio) { p.folio = ''; p.folioSimples = ''; return; }
    p.folioSimples = `${n}`;
    if (n % 2 === 0) p.folio = `${n - 1}–${n}`;
    else if (n === total) p.folio = `${n}`;
    // Ímpar com a página seguinte sem fólio: o par sai nela (modo revista).
    else if (paginas[idx + 1]?.semFolio) p.folio = `${n}–${n + 1}`;
    else p.folio = '';
  });
  registrarDiagnostico('paginador', 'numeracao-folios', {
    total: paginas.length,
    paginas: paginas.map((p) => ({
      numero: p.numero,
      id: p.paginaEspecial?.id || (p.prancha ? 'prancha' : (p.capituloId || 'texto')),
      folio: p.folioSimples,
      semFolio: Boolean(p.paginaEspecial?.semFolio || p.semFolio),
    })),
  });
}

/**
 * @param {object} doc       estado (blocks)
 * @param {object} registry  catálogo de blocos
 * @returns {{paginas:Array, avisos:string[]}}
 */
export function paginar(doc: Doc, registry: RegistryPaginacao, { composicao = 'duas-colunas' }: { composicao?: string } = {}) {
  const M = medidas();
  const avisos: string[] = [];
  const contadorNotas = { prox: 1 };

  const { numeros, rotulos } = numerarBlocos(doc);
  const { refsCitadas, citacoes } = montarCitacoes(doc);
  // `literal` vale para todo o documento: é o botão "texto literal" do editor.
const ctx: CtxPaginacao = { numeros, contadorNotas, literal: !!doc.literal, citacoes, rotulos, documento: doc, refsCitadas };
  const capitulos = montarCapitulos({
    doc, registry, ctx, contadorNotas, refsCitadas, citacoes, rotulos, composicao,
  });
  const perfil = doc.estilo?.id || '';
  const paginas = montarPaginas({ capitulos, M, registry, avisos, composicao, perfil });
  numerarFolios(paginas, perfil);
  atualizarPaginasReferenciadas(paginas, { numeroImpresso: perfil === 'tcc-unip' });

  return { paginas, avisos, numeros, rotulos, citacoes };
}


// A tabela de espaços vive no registry (uma verdade só); este acessador evita
// repetir a montagem dela em cada chamada de `distribuir`. São DUAS tabelas (o
// livro e o acadêmico — ver `perfis/espacos-academico.mjs`), uma por composição.
const _espacosCache = new Map<string, TabelaEspacos>();
function espacosDe(registry: RegistryPaginacao, composicao = 'duas-colunas') {
  if (!_espacosCache.has(composicao)) {
    const tabela: TabelaEspacos = {};
    for (const [tipo, def] of Object.entries(registry)) {
      tabela[tipo] = { ...(def?.espacos || { antes: 0, depois: 0 }), precisaDepois: def?.precisaDepois || 0 };
    }
    const troca: TabelaEspacos | null = composicao === 'uma-coluna' ? ESPACOS_ACADEMICO : null;
    for (const [tipo, vao] of Object.entries(troca || {})) {
      // Só troca o vão; `precisaDepois` (o `\needspace` do bloco) continua o do
      // registry — ele é do TIPO de bloco, não da composição.
      if (tabela[tipo]) tabela[tipo] = { ...tabela[tipo], ...vao };
    }
    _espacosCache.set(composicao, tabela);
  }
  return _espacosCache.get(composicao)!;
}
export function limparEspacos() { _espacosCache.clear(); }

export { analisar, palavras };
