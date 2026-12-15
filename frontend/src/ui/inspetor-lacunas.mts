// Lista de lacunas de um bloco no inspetor. Funções puras: o DOM e o estado
// ficam em `inspetor.ts`, que só liga os eventos.
import { esc } from '../esc.ts';

/** Uma lacuna de um campo de texto, com a posição exata dela na marcação. */
export interface LacunaDoCampo {
  /** Ordem dentro do campo (0, 1, 2…). */
  indice: number;
  resposta: string;
  letras: boolean;
  /** Largura fixa em mm, ou null para acompanhar a resposta. */
  largura: number | null;
  inicio: number;
  fim: number;
}

const RE_LACUNA = /\{\{([^{}\n|]+(?:\|[^{}\n|]*)*)\}\}/g;

/** Procura as lacunas na marcação, na mesma ordem em que o paginador as numera. */
export function lacunasDoTexto(texto: unknown): LacunaDoCampo[] {
  const bruto = String(texto ?? '');
  const achadas: LacunaDoCampo[] = [];
  for (const m of bruto.matchAll(RE_LACUNA)) {
    const [resposta, ...opcoes] = m[1].split('|');
    if (!resposta.trim()) continue;
    let letras = false;
    let largura: number | null = null;
    for (const o of opcoes.map((x) => x.trim().toLowerCase())) {
      if (o === 'letras') letras = true;
      else if (/^\d+(\.\d+)?$/.test(o)) largura = Number(o);
    }
    achadas.push({ indice: achadas.length, resposta: resposta.trim(), letras, largura,
      inicio: m.index ?? 0, fim: (m.index ?? 0) + m[0].length });
  }
  return achadas;
}

/** A marcação de uma lacuna: `{{resposta}}`, com `|letras` e `|mm` quando há. */
export function marcacaoDaLacuna(l: Pick<LacunaDoCampo, 'resposta' | 'letras' | 'largura'>): string {
  const limpa = l.resposta.replace(/[{}|\n\r]/g, ' ').replace(/\s+/g, ' ').trim();
  return `{{${limpa || '?'}${l.letras ? '|letras' : ''}${l.largura != null ? `|${l.largura}` : ''}}}`;
}

/** Troca a lacuna de índice `indice` por outra, sem tocar no resto do texto. */
export function trocarLacuna(
  texto: string, indice: number, nova: Partial<Pick<LacunaDoCampo, 'resposta' | 'letras' | 'largura'>>,
): string {
  const atual = lacunasDoTexto(texto)[indice];
  if (!atual) return texto;
  return texto.slice(0, atual.inicio) + marcacaoDaLacuna({ ...atual, ...nova }) + texto.slice(atual.fim);
}

/** Desfaz a lacuna: a resposta volta a ser texto comum. */
export function removerLacuna(texto: string, indice: number): string {
  const atual = lacunasDoTexto(texto)[indice];
  return atual ? texto.slice(0, atual.inicio) + atual.resposta + texto.slice(atual.fim) : texto;
}

/** O bloco do inspetor: uma linha por lacuna, com a resposta editável. */
export function htmlDasLacunas(campo: string, texto: unknown): string {
  const lista = lacunasDoTexto(texto);
  if (!lista.length) return '';
  const linhas = lista.map((l) => `<li class="lacuna-item" data-lacuna-campo="${esc(campo)}" data-lacuna-indice="${l.indice}">`
    + `<span class="lacuna-item-n">${l.indice + 1}</span>`
    + `<input type="text" data-lacuna-resposta value="${esc(l.resposta)}" aria-label="Resposta da lacuna ${l.indice + 1}">`
    + `<label class="lacuna-item-letras"><input type="checkbox" data-lacuna-letras${l.letras ? ' checked' : ''}> letras</label>`
    + `<input type="number" min="5" max="170" step="1" data-lacuna-largura value="${l.largura ?? ''}" placeholder="mm" aria-label="Largura em mm da lacuna ${l.indice + 1}">`
    + `<button type="button" data-lacuna-remover title="Voltar a ser texto comum" aria-label="Desfazer a lacuna ${l.indice + 1}">×</button>`
    + '</li>').join('');
  return '<div class="campo inspetor-lacunas"><label>Lacunas deste texto</label>'
    + `<ol class="lacuna-lista">${linhas}</ol>`
    + '<div class="ajuda">O aluno vê um traço; o professor vê a resposta. A numeração segue o exercício.</div></div>';
}
