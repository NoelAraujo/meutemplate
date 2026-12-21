// filepath: web/src/paginar/fatias.ts
// ============================================================================
// FATIAS — os pedaços colocáveis de um bloco.
//
// Um parágrafo, um cartão de código, uma lista e uma tabela não são
// indivisíveis: o TeX os parte entre páginas. Cada `fatiaDe*` devolve um objeto
// com `html`, `notas` e um `fatiar(espaco)` que corta o maior prefixo que CABE —
// respeitando viúvas/órfãs (parágrafo) e o mínimo de linhas/itens (código, lista
// e tabela). A medida sai do `medidor`; a decisão de onde cortar é a mesma busca
// binária para as quatro.
// ============================================================================

import { CLASSE_CSS } from '../constants.ts';
import { analisar, html, htmlDePalavras } from '../inline.ts';
import { medir } from './medidas.ts';
import type { Fatia } from './tipos.ts';

/** Quantas linhas de texto cabem numa altura (para respeitar viúvas/órfãs). */
function contarLinhas(altura: number, linhaAltura: number): number {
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
  minimo: number;
  maximo: number;
  espaco: number;
  medirAltura: (n: number) => number;
}): number {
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
  de: number;
  ate: number;
  n: number;
  continua?: boolean;
}): { parte: Fatia; resto: Fatia | null } {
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
  base: any;
  itens: any[];
  de: number;
  ate: number;
  continua?: boolean;
}): Fatia {
  const criar = (a: number, b: number, cont?: boolean): Fatia => fatiaDePalavras({ base, itens, de: a, ate: b, continua: cont });
  const alturaDe = (a: number, b: number, cont: boolean | undefined, larguraPx: number): number => medir(criar(a, b, cont).html, larguraPx).altura;
  // `base.ctx` ({ origem, literal, citacoes, rotulos }) é o que carimba cada
  // equação com o dono dela e resolve `\cite{}` e `\ref{}` no texto.
  const corpo = (): string => {
    const texto = htmlDePalavras(itens, de, ate, base.ctx || null);
    // Espaço de largura zero no fim do parágrafo: é onde o cursor pousa quando
    // o texto termina numa equação (a equação não é selecionável por dentro,
    // então sem esta âncora não haveria como digitar depois dela). A marcação
    // descarta o ZWSP ao gravar.
    //
    // `$$…$$` no fim é a EXCEÇÃO: ele sai como `.mat-exibicao`, que é display
    // block — qualquer conteúdo inline depois de um bloco abre uma LINHA VAZIA.
    // A âncora ali não dá em nada e ainda inflava o parágrafo em uma entrelinha
    // por baixo da equação (medida e desenho, os dois).
    const ultima = itens[ate - 1];
    if (ultima?.mat != null && ultima.exibicao) return texto;
    return texto + '\u200b';
  };
  const atributoContinuacao = de > 0
    ? ` data-continuacao-de="${encodeURIComponent(itens[de]?.espaco || '')}"`
    : '';
  const ehReferencia = /\breferencia\b/u.test(base.classe || '');
  const fatia: Fatia = {
    ...base,
    get html() {
      const just = continua && !ehReferencia ? ' style="text-align-last:justify"' : '';
      return `<p class="${base.classe || 'par'}"${base.atributos || ''}${atributoContinuacao}${just}>${corpo()}</p>`;
    },
    get notas() {
      return itens.slice(de, ate).filter((p) => p.fn != null).map((p) => ({ n: p.fn, texto: p.nota, html: html(analisar(p.nota).pedacos, base.ctx) }));
    },
    /** Corta o maior prefixo que cabe em `espaco` px. */
    fatiar(espaco: number) {
      // a largura só é conhecida depois de medirFatias(); usar this.largura
      // (e não a do fechamento) é o que faz a fatia sabida se medir certo
      const larguraPx = this.largura || 0;
      const total = ate - de;
      const minPalavras = 3;
      if (total < minPalavras * 2) return null;
      const medirCorte = (n: number): number => alturaDe(de, de + n, true, larguraPx);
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
  } as Fatia;
  return fatia;
}

/** Fatia de linhas de código (o cartão é `breakable`: parte entre páginas). */
export function fatiaDeLinhas({ base, linhas, de, ate }: {
  base: any;
  linhas: string[];
  de: number;
  ate: number;
}): Fatia {
  const criar = (a: number, b: number): Fatia => fatiaDeLinhas({ base, linhas, de: a, ate: b });
  const fatia: Fatia = {
    ...base,
    get html() {
      const corpo = linhas.slice(de, ate).map((l, k) => {
        const n = de + k + 1;
        return `<span class="ln">${String(n).padStart(2, ' ')}</span>  ${l}`;
      }).join('\n');
      const classes: string[] = [CLASSE_CSS.CODIGO];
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
        medirAltura: (n) => medir(criar(de, de + n).html, larguraPx).altura,
      });
      if (melhor < minLinhas) return null;
      return parDeCorte({ criar, de, ate, n: melhor });
    },
  } as Fatia;
  return fatia;
}

/**
 * Fatia de TABELA: o corte é por LINHAS DE DADOS e o cabeçalho se repete em cada
 * parte (é o `\endhead` do `longtable`, que no `.cls` virou o `\tablehead` do
 * `supertabular`). Sem isso a tabela era uma caixa indivisível: não cabendo na
 * coluna, estourava a mancha e deixava um buraco no fluxo do texto.
 *
 * `montar(de, ate)` desenha a parte com as linhas de dados `de .. ate` (o
 * cabeçalho e a legenda ficam por conta de quem chama — a legenda só existe na
 * ÚLTIMA parte). Medir a parte é medir o que ela vai DESENHAR, com o cabeçalho
 * repetido: é isso que faz a conta do encaixe bater com o desenho.
 */
export function fatiaDeLinhasDeTabela({ base, de, ate, montar }: {
  base: any;
  de: number;
  ate: number;
  montar: (de: number, ate: number) => string;
}): Fatia {
  const criar = (a: number, b: number): Fatia => fatiaDeLinhasDeTabela({ base, de: a, ate: b, montar });
  const fatia: Fatia = {
    ...base,
    get html() { return montar(de, ate); },
    get notas() { return []; },
    fatiar(espaco: number) {
      // a largura só é conhecida depois de medirFatias(); usar this.largura
      // (e não a do fechamento) é o que faz a fatia sabida se medir certo
      const larguraPx = this.largura || 0;
      const resta = ate - de;
      // Uma linha de cada lado é o mínimo: sem ela o corte não economiza página
      // nenhuma (só repetiria o cabeçalho duas vezes).
      const minLinhas = 1;
      if (resta < minLinhas * 2) return null;
      const melhor = maiorPrefixoQueCabe({
        minimo: minLinhas,
        maximo: resta - minLinhas,
        espaco,
        medirAltura: (n) => medir(criar(de, de + n).html, larguraPx).altura,
      });
      if (melhor < minLinhas) return null;
      return parDeCorte({ criar, de, ate, n: melhor });
    },
  } as Fatia;
  return fatia;
}

/** Fatia genérica de itens de lista. */
export function fatiaDeItens({ base, itens, de, ate }: {
  base: any;
  itens: any[];
  de: number;
  ate: number;
}): Fatia {
  const criar = (a: number, b: number): Fatia => fatiaDeItens({ base, itens, de: a, ate: b });
  const fatia: Fatia = {
    ...base,
    get html() {
      const dentro = itens.slice(de, ate).map((i) => `<li${i.atributos || ''}>${i.html}</li>`).join('');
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
        medirAltura: (n) => medir(criar(de, de + n).html, larguraPx).altura,
      });
      if (melhor < minItens) return null;
      return parDeCorte({ criar, de, ate, n: melhor });
    },
  } as Fatia;
  return fatia;
}
