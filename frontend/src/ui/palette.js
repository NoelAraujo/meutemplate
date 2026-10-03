// filepath: web/src/ui/palette.js
// ============================================================================
// A PALETA — os botões que criam blocos.
//
// Sai agrupada por categoria: onze botões soltos não dizem onde cada bloco cai
// no livro (coluna de leitura, coluna de notas, fora do fluxo). A ordem dos
// grupos e dos tipos vem do registry, que é quem sabe disso.
//
// Módulo de DOM puro do lado de fora: não conhece o estado do documento nem o
// paginador. Quem cria o bloco é o `aoAdicionar` que o app injeta.
// ============================================================================

import { blocks, paletaPorCategoria } from '../blocks/registry.js';
import { COLUNA } from '../constants.js';

/**
 * @param {object} opts
 * @param {HTMLElement} opts.elPaleta  contêiner dos botões
 * @param {(tipo: string, defaults: object) => void} opts.aoAdicionar
 *   chamado no clique; recebe o tipo e uma cópia dos defaults do registry
 *   (cópia porque o bloco criado não pode compartilhar o objeto do registry).
 * @returns {{desenhar: () => void}}
 */
export function criarPaleta({ elPaleta, aoAdicionar, aoInserirPretextuais, pretextuaisAtivo = () => false }) {
  function montarBotao(tipo) {
    const def = blocks[tipo];
    if (!def) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.tipo = tipo;
    b.textContent = def.label;
    b.title = `${def.colunaPadrao === COLUNA.NOTA ? 'Coluna de notas' : 'Coluna de leitura'}`
      + (def.foraDoFluxo ? ' · fora do fluxo do livro' : '');
    b.addEventListener('click', () => aoAdicionar(tipo, structuredClone(def.defaults)));
    elPaleta.appendChild(b);
  }

  return {
    desenhar() {
      elPaleta.innerHTML = '';
      if (pretextuaisAtivo() && aoInserirPretextuais) {
        const grupo = document.createElement('div');
        grupo.className = 'paleta-grupo';
        grupo.textContent = 'Trabalho de Graduação · ITA';
        elPaleta.appendChild(grupo);
        const atalho = document.createElement('button');
        atalho.type = 'button';
        atalho.className = 'paleta-pretextuais';
        atalho.textContent = 'Inserir páginas pré-textuais';
        atalho.title = 'Adiciona capa, folhas iniciais, resumos, listas necessárias e sumário em uma ação';
        atalho.addEventListener('click', aoInserirPretextuais);
        elPaleta.appendChild(atalho);
      }
      paletaPorCategoria().forEach(({ nome, tipos }) => {
        const disponiveis = pretextuaisAtivo() ? tipos.filter((tipo) => tipo !== 'prancha') : tipos;
        if (!disponiveis.length) return;
        const grupo = document.createElement('div');
        grupo.className = 'paleta-grupo';
        grupo.textContent = nome;
        elPaleta.appendChild(grupo);
        disponiveis.forEach(montarBotao);
      });
    },
  };
}
