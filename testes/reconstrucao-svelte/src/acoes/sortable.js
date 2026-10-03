import Sortable from '../vendor/sortable.esm.js';

/**
 * Action Svelte para habilitar reordenação com SortableJS.
 * @param {object} opcoes
 * @param {string} [opcoes.handle] - seletor CSS do handle de arrasto
 * @param {string} [opcoes.filtro] - seletor de elementos ignorados
 * @param {function(number,number):void} opcoes.onReordenar - callback com oldIndex/newIndex
 */
export function criarSortable(opcoes = {}) {
  return function sortableAction(node) {
    const sortable = Sortable.create(node, {
      animation: 140,
      forceFallback: true,
      fallbackTolerance: 3,
      handle: opcoes.handle || undefined,
      filter: opcoes.filtro || undefined,
      preventOnFilter: true,
      ghostClass: 'arrastando-fantasma',
      chosenClass: 'arrastando',
      dragClass: 'arrastando-ativo',
      onEnd: (evt) => {
        if (evt.oldIndex !== undefined && evt.newIndex !== undefined) {
          opcoes.onReordenar?.(evt.oldIndex, evt.newIndex);
        }
      }
    });

    return {
      destroy() {
        sortable.destroy();
      }
    };
  };
}
