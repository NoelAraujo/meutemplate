// O ÍNDICE (NBR 6034:2004) como bloco pós-textual do editor.
//
// O autor escreve os TERMOS (um por linha) e o editor acha as páginas: cada
// entrada recebe um gancho `data-indice-termo`, que o paginador preenche depois
// de numerar as folhas — o mesmo caminho do sumário, que também nasce sem os
// números. Quem faz a ordenação, as faixas ("12-15") e as remissivas é o módulo
// puro `blocks/indice.mts`.
//
// O índice é o ÚLTIMO elemento pós-textual (NBR 14724:2024, Esquema 1), e sai
// numa folha própria: o `capitulos.ts` o trata como capítulo, como faz com as
// Referências.
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { attr, editavel, esc } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { entradasDoIndice } from '../../indice.mts';

/**
 * Entradas por fatia. O índice pode ter centenas de cabeçalhos e o paginador
 * reparte o conteúdo por medição: cada fatia é um `<ul>` próprio, e o corte
 * entre dois deles é invisível (a lista não tem marcador).
 */
const ENTRADAS_POR_FATIA = 25;

export const indice: DefinicaoBloco = {
  categoria: 'pos-textual',
  label: 'Índice',
  fields: [
    { key: 'titulo', label: 'Título', tipo: TIPO_CAMPO.TEXTO },
    { key: 'termos', label: 'Termos', tipo: TIPO_CAMPO.AREA, inline: true },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.INDICE),
  colunaPadrao: COLUNA.TEXTO,
  espacos: { antes: 10, depois: 10 },
  fatias: (b, ctx) => {
    const entradas = entradasDoIndice(b.dados?.termos);
    const atributos = attr(b, indice);
    const item = (entrada: ReturnType<typeof entradasDoIndice>[number]): string => {
      // O subcabeçalho NÃO é editável na folha: o traço que o hierarquiza mora
      // no campo de termos, e o `editar.js` gravaria só o texto — a entrada
      // desceria de nível em silêncio. Ele se edita no inspetor, onde o traço
      // está à vista.
      const marcas = entrada.nivel ? '' : editavel(b, 'termos');
      const termo = `<span class="indice-termo"${marcas}>${esc(entrada.termo)}</span>`;
      const niveis = entrada.nivel ? ` indice-nivel-${entrada.nivel}` : '';
      if (entrada.remissiva) {
        // `ver` e `ver também` remetem a OUTRO cabeçalho, e não a páginas.
        return `<li class="indice-entrada indice-remissiva${niveis}">${termo} `
          + `<span class="indice-remissiva-ligacao">${esc(entrada.remissiva.tipo)}</span> `
          + `<span class="indice-alvo">${esc(entrada.remissiva.alvo)}</span></li>`;
      }
      return `<li class="indice-entrada${niveis}">${termo}`
        + `<i class="indice-pontilhado" aria-hidden="true"></i>`
        + `<b class="indice-paginas" data-indice-termo="${esc(entrada.gancho)}"></b></li>`;
    };
    const grupos: string[][] = [];
    for (let i = 0; i < entradas.length; i += ENTRADAS_POR_FATIA) {
      grupos.push(entradas.slice(i, i + ENTRADAS_POR_FATIA).map(item));
    }
    const vazio = '<p class="indice-vazio" data-placeholder="Um termo por linha. Comece a linha com - para o subcabeçalho."></p>';
    const conteudo = grupos.length ? grupos : [[vazio]];
    return conteudo.map((grupo, i) => ({
      tipo: TIPO_BLOCO.INDICE,
      id: i === 0 ? b.id : `${b.id}-${i + 1}`,
      nome: 'Índice',
      campoNota: 'termos',
      html: `<ul class="indice"${atributos}>${grupo.join('')}</ul>`,
      notas: [],
      fatiar: null,
    }));
  },
  toTeX: () => '',
  resumo: (b) => String(b.dados?.titulo ?? 'Índice'),
};
