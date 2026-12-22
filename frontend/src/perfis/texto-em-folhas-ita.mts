// ============================================================================
// TEXTO CORRIDO NAS FOLHAS PRÉ-TEXTUAIS DO ITA (resumo, abstract, agradecimentos)
// E O RESUMO DA FOLHA DE REGISTRO.
//
// Essas folhas são montadas inteiras, fora do paginador do corpo: um resumo longo
// passava do fim do papel e levava junto as palavras-chave. Aqui o texto é medido
// no próprio papel e o que sobra vai para outra folha, como no PDF. A folha de
// registro é um formulário de uma página só: nela, o texto diminui até caber.
//
// Sem navegador (testes, exportação) nada é medido: fica tudo numa folha.
// ============================================================================

/** Sobra mínima na folha seguinte: evita levar só uma ou duas palavras. */
const SOBRA_MINIMA = 80;

const LIMITE_MEMO = 60;
const memo = new Map<string, unknown>();

/** Mede uma vez cada conteúdo: as folhas são remontadas a cada redesenho. */
function lembrar<T>(chave: string, calcular: () => T): T {
  const completa = `${document.documentElement?.dataset?.perfilDocumento}|${document.fonts?.status}|${chave}`;
  if (memo.has(completa)) return memo.get(completa) as T;
  const valor = calcular();
  if (memo.size >= LIMITE_MEMO) memo.delete(memo.keys().next().value as string);
  memo.set(completa, valor);
  return valor;
}

type Cabe = (html: string, classes: string) => boolean;

/** Abre um papel invisível e entrega o teste "isto cabe?"; `null` sem navegador. */
function comPapel<T>(cabe: (article: HTMLElement, papel: HTMLElement) => boolean, usar: (cabe: Cabe) => T): T | null {
  if (typeof globalThis.document?.body?.append !== 'function') return null;
  const papel = document.createElement('section');
  papel.className = 'papel papel-medicao-pretextual';
  papel.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none';
  const article = document.createElement('article');
  papel.append(article);
  document.body.append(papel);
  try {
    if (!(papel.getBoundingClientRect().height >= 100)) return null;
    return usar((html, classes) => {
      article.className = `pagina-pretextual ${classes}`;
      article.innerHTML = html;
      return cabe(article, papel);
    });
  } finally {
    papel.remove();
  }
}

/** Um trecho do campo, com o espaço que o separava do trecho anterior. */
export interface ParteDoTexto { texto: string; separador: string }

/**
 * Divide um texto longo em folhas. `montar` devolve o HTML da folha com aquele
 * trecho; `ultima` diz se ela leva o fecho (as palavras-chave).
 */
export function dividirTextoIta({ texto, montar, margemInferiorMm = 20, seletor = 'p' }: {
  texto: string;
  montar: (parte: ParteDoTexto, indice: number, ultima: boolean) => { html: string; classes: string };
  /** Margem inferior do papel do perfil (o ITA e a ABNT usam 20 mm). */
  margemInferiorMm?: number;
  /** O que precisa caber acima da margem (parágrafos, por padrão). */
  seletor?: string;
}): ParteDoTexto[] {
  const margemInferior = margemInferiorMm * 96 / 25.4;
  const inteiro = [{ texto, separador: '' }];
  if (typeof globalThis.document?.body?.append !== 'function') return inteiro;
  const folha = montar(inteiro[0], 0, true);
  return lembrar(`${margemInferiorMm}|${seletor}|${folha.classes}|${folha.html}`, () => comPapel(
    (article, papel) => {
      const fim = papel.getBoundingClientRect().bottom - margemInferior + .5;
      return [...article.querySelectorAll(seletor)].every((el) => el.getBoundingClientRect().bottom <= fim);
    },
    (cabe) => {
      const serve = (parte: ParteDoTexto, indice: number, ultima: boolean): boolean => {
        const { html, classes } = montar(parte, indice, ultima);
        return cabe(html, classes);
      };
      const partes: ParteDoTexto[] = [];
      let resto = inteiro[0];
      while (!serve(resto, partes.length, true)) {
        // Não corta dentro de um `*itálico*`: a folha ficaria com um asterisco solto.
        const cortes = [...resto.texto.matchAll(/\s+/gu)]
          .filter((m) => m.index > 0 && resto.texto.length - m.index - m[0].length >= SOBRA_MINIMA
            && (resto.texto.slice(0, m.index).match(/(?<!\*)\*(?!\*)/gu)?.length ?? 0) % 2 === 0);
        let baixo = 0;
        let alto = cortes.length;
        while (baixo < alto) {
          const meio = (baixo + alto) >> 1;
          const trecho = { ...resto, texto: resto.texto.slice(0, cortes[meio].index) };
          if (serve(trecho, partes.length, false)) baixo = meio + 1; else alto = meio;
        }
        if (!baixo) break;
        const { index, 0: separador } = cortes[baixo - 1];
        partes.push({ ...resto, texto: resto.texto.slice(0, index) });
        resto = { texto: resto.texto.slice(index + separador.length), separador };
      }
      return [...partes, resto];
    },
  ) ?? inteiro);
}

/** Corpo/entrelinha (pt) tentados no resumo da folha de registro, do maior ao menor. */
const CORPOS_DO_REGISTRO = ['10/14', '10/11.5', '9/10.4', '8/9.2', '7/8.1', '6/7'];

/**
 * O estilo do resumo da folha de registro: o do formulário quando o texto cabe
 * (`''`), senão o maior corpo que respeita `alturaMm` no elemento `seletor`.
 */
export function estiloDoResumoNoRegistro({ montar, classes, seletor, alturaMm }: {
  montar: (estilo: string) => string; classes: string; seletor: string; alturaMm: number;
}): string {
  if (typeof globalThis.document?.body?.append !== 'function') return '';
  return lembrar(`${classes}|${montar('')}`, () => comPapel(
    (article) => (article.querySelector(seletor)?.getBoundingClientRect().height ?? 0) <= alturaMm * 96 / 25.4 + 1.5,
    (cabe) => {
      const estilos = ['', ...CORPOS_DO_REGISTRO.map((corpo) => {
        const [fonte, linha] = corpo.split('/');
        return `font-size:${fonte}pt;line-height:${linha}pt`;
      })];
      return estilos.find((estilo) => cabe(montar(estilo), classes)) ?? estilos.at(-1)!;
    },
  ) ?? '');
}

/** Atributos do campo partido: `editar.ts` junta as partes ao gravar. */
export function atributosDaParte(indice: number, total: number, separador: string): string {
  if (total < 2) return '';
  return ` data-parte-pretextual="${indice}"`
    + (indice ? ` data-continuacao-de="${encodeURIComponent(separador)}"` : '');
}

/** Classe do parágrafo cortado pela folha: a última linha dele é justificada. */
export const classeDaParte = (texto: string, ultima: boolean): string =>
  (ultima || texto.includes('\n') ? '' : 'par-continua');
