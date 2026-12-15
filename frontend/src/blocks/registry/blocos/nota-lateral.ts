// filepath: web/src/blocks/registry/blocos/nota-lateral.ts
import { analisar, html, htmlDePalavras, palavras, paragrafos, textoSimples, paraLaTeX, type Palavra } from '../../../inline.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, editavel, esc, meio } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import type { Fatia } from '../../../paginar/tipos.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { medir } from '../../../paginar.ts';

// --- \begin{sideblock} (l.337-350) — aceita as duas colunas ------------
export const notaLateral: DefinicaoBloco = {
  label: 'Nota lateral',
  categoria: 'aparte',
  fields: [
    { key: 'titulo', label: 'Título (opcional)', tipo: TIPO_CAMPO.TEXTO, inline: true },
    { key: 'corpo', label: 'Conteúdo', tipo: TIPO_CAMPO.AREA, inline: true },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.NOTA_LATERAL),
  colunaPadrao: COLUNA.NOTA,
  trocaColuna: true,
  // MEDIDO: nota->nota = 23,7pt de linha de base (8,74 da entrelinha + 15);
  // parágrafo->nota = 15,6pt (10,44 + 5,2) -> "antes" 6pt.
  espacos: { antes: 6, depois: 15 },
  precisaDepois: 3,          // \needspace{3\baselineskip} (l.339)
  fatias: (b, ctx) => {
    const titulo = String(b.dados?.titulo || '').trim();
    const contadorMat = { prox: 0 };
    const contexto = meio(ctx, b, 'corpo');
    const classe = ctx.literal ? ' class="par-literal"' : '';
    const itens = paragrafos(b.dados?.corpo, ctx.literal).map((p, indice) => {
      const { pedacos } = analisar(p, ctx.contadorNotas, contadorMat, ctx.contadorLacunas);
      return { indice, palavras: palavras(pedacos) };
    });
    const todos: (Palavra & { paragrafo: number })[] = itens.flatMap(({ indice, palavras: palavrasDoParagrafo }) =>
      palavrasDoParagrafo.map((palavra) => ({ ...palavra, paragrafo: indice })));
    const construir = (de: number, ate: number) => {
      const porParagrafo = new Map<number, (Palavra & { paragrafo: number })[]>();
      for (const palavra of todos.slice(de, ate)) {
        if (!porParagrafo.has(palavra.paragrafo)) porParagrafo.set(palavra.paragrafo, []);
        porParagrafo.get(palavra.paragrafo)!.push(palavra);
      }
      const corpo = (itens.length ? itens : [{ indice: 0, palavras: [] }])
        .filter(({ indice }) => porParagrafo.has(indice) || (!todos.length && de === 0))
        .map(({ indice }) => {
          const palavrasDoParagrafo = porParagrafo.get(indice) || [];
          return `<p${classe}>${htmlDePalavras(palavrasDoParagrafo, 0, undefined, contexto)}</p>`;
        }).join('');
      const separadorContinuacao = de === 0 ? null : ctx.literal ? ''
        : (todos[de - 1]?.paragrafo === todos[de]?.paragrafo
          ? (todos[de]?.espaco || '')
          : '\n\n');
      const atributoContinuacao = separadorContinuacao == null ? ''
        : ` data-continuacao-de="${encodeURIComponent(separadorContinuacao)}"`;
      const esquerda = String(b.dados?.alinhamento) === 'esquerda';
      return `<aside class="nota-lateral${esquerda ? ' nota-esquerda' : ''}"${attr(b, notaLateral)}>`
        + (de === 0 && titulo ? `<div class="titulo"${editavel(b, 'titulo')}>${esc(titulo)}</div>` : '')
        + `<div class="conteudo"${editavel(b, 'corpo')}${atributoContinuacao}>${corpo}</div></aside>`;
    };
    const criarFatia = (de: number, ate: number): Fatia => ({
      tipo: TIPO_BLOCO.NOTA_LATERAL, id: b.id, nome: 'Nota lateral',
      blocoLateral: b.dados?.blocoLateral,
      atributos: attr(b, notaLateral), campoNota: 'corpo',
      html: construir(de, ate),
      notas: [],
      fatiar(espaco: number) {
        const largura = this.largura || 0;
        const total = ate - de;
        if (total < 2) return null;
        let lo = 1;
        let hi = total - 1;
        let melhor = 0;
        while (lo <= hi) {
          const meio = (lo + hi) >> 1;
          if (medir(construir(de, de + meio), largura).altura <= espaco) {
            melhor = meio;
            lo = meio + 1;
          } else hi = meio - 1;
        }
        while (melhor > 0 && medir(construir(de, de + melhor), largura).altura > espaco) melhor -= 1;
        if (!melhor) return null;
        return {
          parte: criarFatia(de, de + melhor),
          resto: criarFatia(de + melhor, ate),
        };
      },
    });
    return [criarFatia(0, todos.length)];
  },
  toTeX: (b) => {
    // `\\raggedright` quando o autor pediu texto à esquerda: a coluna estreita
    // justificada abre buracos, e o PDF tem de sair igual à folha.
    const esquerda = String(b.dados?.alinhamento) === 'esquerda';
    const corpo = paragrafos(b.dados?.corpo).map((p) => paraLaTeX(p)).join('\n\n');
    return `\\begin{sideblock}[${paraLaTeX(String(b.dados?.titulo || '').trim())}]\n`
      + (esquerda ? `{\\raggedright ${corpo}\\par}\n` : `${corpo}\n`)
      + '\\end{sideblock}';
  },
  resumo: (b) => `${String(b.dados?.titulo || '')} ${String(textoSimples(b.dados?.corpo || '')).slice(0, 40)}`.trim(),
};
