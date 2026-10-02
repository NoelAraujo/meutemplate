// filepath: web/src/ui/listas.js
// ============================================================================
// AS DUAS LISTAS DA BARRA — blocos do fluxo do livro e referências.
//
// As referências ficam SEPARADAS porque não caem no meio do texto: viram a
// página de Referências no fim. As duas listas respondem igual (selecionar,
// mover, duplicar, excluir, arrastar), então compartilham o mesmo código.
//
// O que este módulo NÃO faz sozinho, e por isso recebe pronto:
//   * a numeração atual dos blocos (vem do paginador, muda a cada desenho);
//   * quais referências estão citadas (é conta de domínio, não de tela);
//   * redesenhar e destacar na folha (são do app, não da lista).
// O estado do documento ele acessa direto pelo `state.js` — é o dono dele.
// ============================================================================

import Sortable from '../../vendor/sortable/sortable.esm.js';
import * as st from '../state.js';
import { blocks } from '../blocks/registry.js';
import { esc } from '../esc.js';

/**
 * @param {object} opts
 * @param {HTMLElement} opts.elLista      lista dos blocos do fluxo
 * @param {HTMLElement} opts.elListaRefs  lista das referências
 * @param {() => Map} opts.numeros        numeração atual (do paginador)
 * @param {() => Array} opts.referenciasCitadas  referências que entram na lista
 * @param {(opts?: object) => void} opts.redesenhar
 * @param {(ids: string[]) => void} opts.previsualizarOrdem  atualiza as folhas durante o arrasto
 * @param {(id: string) => void} opts.destacar  realce na folha
 * @returns {{desenhar: Function, ligarArrasto: Function, estaArrastando: () => boolean}}
 */
export function criarListasDeBlocos({
  elLista, elListaRefs, numeros, referenciasCitadas, redesenhar, previsualizarOrdem, destacar,
}) {
  // Um arrasto termina com um clique; sem esta trava o bloco seria selecionado
  // logo depois de solto, e o clique poderia cair num botão da linha.
  let arrastouRecentemente = false;
  /** Um arrasto está em andamento (o app consulta para não redesenhar no meio). */
  let arrastando = false;

  /**
   * Desenha as DUAS listas: os blocos do fluxo do livro (na ordem do livro) e,
   * separadas, as referências.
   */
  function desenhar() {
    const ctx = { numeros: numeros() };
    const citadas = new Set(referenciasCitadas().map((r) => r.chave));
    const doFluxo = st.doc.blocks.filter((b) => blocks[b.tipo] && !blocks[b.tipo].foraDoFluxo);
    const deFora = st.doc.blocks.filter((b) => blocks[b.tipo] && blocks[b.tipo].foraDoFluxo);

    elLista.innerHTML = '';
    const frag = document.createDocumentFragment();
    doFluxo.forEach((b, i) => frag.appendChild(linhaDeBloco(b, i + 1, ctx, citadas)));
    elLista.appendChild(frag);

    elListaRefs.innerHTML = '';
    const fragRefs = document.createDocumentFragment();
    deFora.forEach((b, i) => fragRefs.appendChild(linhaDeBloco(b, i + 1, ctx, citadas)));
    elListaRefs.appendChild(fragRefs);
  }

  /** Uma linha da lista de blocos (serve para as duas listas). */
  function linhaDeBloco(b, ordem, ctx, citadas) {
    const def = blocks[b.tipo];
    let resumo = '';
    try { resumo = def.resumo ? def.resumo(b, ctx) : ''; } catch { resumo = ''; }
    // Na linha de uma referência, diga se ela está citada: sem citação, a entrada
    // NÃO aparece na página de Referências.
    let marca = '';
    if (b.tipo === 'referencia') {
      const citada = citadas.has(String(b.dados.chave || '').trim());
      marca = citada
        ? '<span class="marca marca-citada" title="Citada: entra na página de Referências">citada</span>'
        : '<span class="marca marca-nao" title="Ninguém citou esta chave: ela não entra na página de Referências">não citada</span>';
    }
    const li = document.createElement('li');
    li.dataset.id = b.id;
    li.setAttribute('aria-selected', String(b.id === st.selecao));
    li.innerHTML = `<span class="ord" title="Arraste para mover">${ordem}</span>`
      + `<span class="rot">${marca} <b>${esc(def.label)}</b> <span>${esc(resumo)}</span></span>`
      + '<span class="acoes">'
      + '<button class="icone" data-act="up"   title="Subir">↑</button>'
      + '<button class="icone" data-act="down" title="Descer">↓</button>'
      + '<button class="icone" data-act="dup"  title="Duplicar">⎘</button>'
      + '<button class="icone" data-act="del"  title="Excluir">✕</button>'
      + '</span>';
    return li;
  }

  function aoClicar(e) {
    if (arrastouRecentemente) return;
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    const id = li.dataset.id;
    const act = e.target.closest('button[data-act]')?.dataset.act;
    if (!act) {
      st.selecionar(id);
      redesenhar({ inspetor: true });
      destacar(id);
      return;
    }
    if (act === 'up')   st.moveBlock(id, -1);
    if (act === 'down') st.moveBlock(id, +1);
    if (act === 'dup')  st.duplicateBlock(id);
    if (act === 'del')  st.removeBlock(id);
    redesenhar({ inspetor: true });
    // mover/duplicar: mostra onde foi parar
    if (act !== 'del') destacar(st.selecao);
  }

  // As duas listas (fluxo e referências) respondem igual.
  elLista.addEventListener('click', aoClicar);
  elListaRefs.addEventListener('click', aoClicar);

  /** Arrastar para reordenar (SortableJS, vendorizado). */
  function ligarArrasto() {
    function ordemDasListas() {
      return [
        ...[...elLista.children].map((li) => li.dataset.id),
        ...[...elListaRefs.children].map((li) => li.dataset.id),
      ];
    }

    const comum = {
      animation: 140,
      // `forceFallback`: o arrasto nativo do HTML5 desenha um fantasma que é uma
      // captura da tela e ignora as nossas classes de estilo. O fallback usa
      // eventos de ponteiro e desenha o clone com a cara do app.
      forceFallback: true,
      fallbackOnBody: true,      // o clone não fica preso no painel que rola
      fallbackTolerance: 3,      // tremor de clique não vira arrasto
      filter: '.acoes',          // os botões da linha não iniciam arrasto
      preventOnFilter: true,
      ghostClass: 'arrastando-fantasma',
      chosenClass: 'arrastando',
      dragClass: 'arrastando-ativo',
      onStart: () => { arrastando = true; },
      // O Sortable já moveu a linha no DOM quando emite `change`. A folha pode
      // acompanhar essa ordem sem reconstruir a lista que está sob o ponteiro.
      onChange: () => previsualizarOrdem(ordemDasListas()),
      onEnd: () => {
        arrastando = false;
        arrastouRecentemente = true;
        setTimeout(() => { arrastouRecentemente = false; }, 250);
        // A ordem do livro são os DOIS grupos: o fluxo na ordem da lista, e as
        // referências depois (elas não caem no meio do texto).
        st.reordenar(ordemDasListas());
        redesenhar({ inspetor: true });
      },
    };
    // Grupos diferentes: um parágrafo não pode ser solto dentro da lista de
    // referências, nem uma referência dentro do fluxo.
    Sortable.create(elLista, { ...comum, group: 'fluxo' });
    Sortable.create(elListaRefs, { ...comum, group: 'referencias' });
  }

  return { desenhar, ligarArrasto, estaArrastando: () => arrastando };
}
