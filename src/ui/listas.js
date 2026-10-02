// filepath: web/src/ui/listas.js
// ============================================================================
// AS DUAS LISTAS DA BARRA — blocos do fluxo do livro e referências.
//
// As referências ficam SEPARADAS porque não caem no meio do texto: viram a
// página de Referências no fim. As duas listas respondem igual (selecionar,
// mover, duplicar, excluir, arrastar), então compartilham o mesmo código.
//
// A lista do fluxo sai AGRUPADA POR PÁGINA: um cabeçalho "Página 03" e, embaixo,
// os blocos que começam nela. As páginas são do paginador, não do usuário:
// arrastar um bloco para o grupo de outra página só muda a ordem dele no livro,
// e o próximo desenho refaz os grupos com as páginas novas.
//
// O que este módulo NÃO faz sozinho, e por isso recebe pronto:
//   * a numeração atual dos blocos e as páginas (vêm do paginador, mudam a
//     cada desenho);
//   * quais referências estão citadas (é conta de domínio, não de tela);
//   * redesenhar e destacar na folha (são do app, não da lista).
// O estado do documento ele acessa direto pelo `state.js` — é o dono dele.
// ============================================================================

import Sortable from '../../vendor/sortable/sortable.esm.js';
import * as st from '../state.js';
import { blocks } from '../blocks/registry.js';
import { esc } from '../esc.js';
import { TIPO_BLOCO } from '../constants.js';
import { agruparPorPagina, idParaPaginas } from './paginas-dos-blocos.mjs';

/**
 * @param {object} opts
 * @param {HTMLElement} opts.elLista      lista dos blocos do fluxo
 * @param {HTMLElement} opts.elListaRefs  lista das referências
 * @param {() => Map} opts.numeros        numeração atual (do paginador)
 * @param {() => Array|null} opts.paginas  páginas do último desenho (do paginador)
 * @param {(numero: number) => void} opts.irParaPagina  rola a folha até a página
 * @param {() => Array} opts.referenciasCitadas  referências que entram na lista
 * @param {(opts?: object) => void} opts.redesenhar
 * @param {(ids: string[]) => void} opts.previsualizarOrdem  atualiza as folhas durante o arrasto
 * @param {(id: string) => void} opts.destacar  realce na folha
 * @returns {{desenhar: Function, ligarArrasto: Function, estaArrastando: () => boolean}}
 */
export function criarListasDeBlocos({
  elLista, elListaRefs, numeros, paginas, referenciasCitadas, redesenhar, previsualizarOrdem,
  destacar, irParaPagina,
}) {
  // Um arrasto termina com um clique; sem esta trava o bloco seria selecionado
  // logo depois de solto, e o clique poderia cair num botão da linha.
  let arrastouRecentemente = false;
  /** Um arrasto está em andamento (o app consulta para não redesenhar no meio). */
  let arrastando = false;
  /** As listas de cada página são recriadas a cada desenho, e o Sortable junto. */
  let opcoesDoArrasto = null;
  let sortablesDasPaginas = [];

  /**
   * Desenha as DUAS listas: os blocos do fluxo do livro (na ordem do livro) e,
   * separadas, as referências.
   */
  function desenhar() {
    // Trocar as listas no meio de um arrasto tiraria do Sortable a linha que
    // está na mão dele. Ao soltar, o `onEnd` redesenha tudo.
    if (arrastando) return;
    const ctx = { numeros: numeros() };
    const citadas = new Set(referenciasCitadas().map((r) => r.chave));
    const doFluxo = st.doc.blocks.filter((b) => blocks[b.tipo] && !blocks[b.tipo].foraDoFluxo);
    const deFora = st.doc.blocks.filter((b) => blocks[b.tipo] && blocks[b.tipo].foraDoFluxo);

    const porId = new Map(doFluxo.map((b) => [b.id, b]));
    const grupos = agruparPorPagina(doFluxo.map((b) => b.id), idParaPaginas(paginas()));
    elLista.innerHTML = '';
    const frag = document.createDocumentFragment();
    let ordem = 0;
    for (const grupo of grupos) {
      const linhas = grupo.ids.map((id) => linhaDeBloco({ b: porId.get(id), ordem: ++ordem, ctx, citadas }));
      frag.appendChild(grupoDePagina(grupo.pagina, linhas));
    }
    elLista.appendChild(frag);
    ligarArrastoDasPaginas();

    elListaRefs.innerHTML = '';
    const fragRefs = document.createDocumentFragment();
    deFora.forEach((b, i) => fragRefs.appendChild(linhaDeBloco({ b, ordem: i + 1, ctx, citadas })));
    elListaRefs.appendChild(fragRefs);
  }

  /**
   * Um grupo da lista do fluxo: o cabeçalho da página e a lista dos blocos que
   * começam nela. Sem página conhecida (paginação falhou), sai sem cabeçalho.
   */
  function grupoDePagina(pagina, linhas) {
    const li = document.createElement('li');
    li.className = 'pagina-grupo';
    if (linhas.some((linha) => linha.dataset.id === st.selecao)) li.classList.add('pagina-atual');
    if (pagina !== null) {
      li.dataset.pagina = String(pagina);
      const nome = `Página ${String(pagina).padStart(2, '0')}`;
      li.innerHTML = '<button type="button" class="pagina-cabecalho" title="Ir para esta página">'
        + `<span class="pagina-titulo">${nome}</span><span class="pagina-seta" aria-hidden="true">›</span>`
        + '</button>';
    }
    const ol = document.createElement('ol');
    ol.className = 'pagina-blocos';
    if (pagina !== null) ol.setAttribute('aria-label', `Blocos da página ${pagina}`);
    for (const linha of linhas) ol.appendChild(linha);
    li.appendChild(ol);
    return li;
  }

  /** Uma linha da lista de blocos (serve para as duas listas). */
  function linhaDeBloco({ b, ordem, ctx, citadas }) {
    const def = blocks[b.tipo];
    let resumo = '';
    try { resumo = def.resumo ? def.resumo(b, ctx) : ''; } catch { resumo = ''; }
    // Na linha de uma referência, diga se ela está citada: sem citação, a entrada
    // NÃO aparece na página de Referências.
    let marca = '';
    if (b.tipo === TIPO_BLOCO.REFERENCIA) {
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
    const cabecalho = e.target.closest('.pagina-cabecalho');
    if (cabecalho) {
      irParaPagina(Number(cabecalho.closest('.pagina-grupo').dataset.pagina));
      return;
    }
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

  /** Destaca o grupo da página onde o bloco vai cair (ou nenhum, com `null`). */
  function marcarAlvo(lista) {
    const alvo = lista?.closest('.pagina-grupo') || null;
    for (const grupo of elLista.querySelectorAll('.pagina-grupo.pagina-alvo')) {
      if (grupo !== alvo) grupo.classList.remove('pagina-alvo');
    }
    alvo?.classList.add('pagina-alvo');
  }

  /**
   * Uma instância do Sortable por página, todas no MESMO grupo: o bloco passa
   * de uma página para a outra. As antigas morrem junto com as listas delas.
   */
  function ligarArrastoDasPaginas() {
    sortablesDasPaginas.forEach((s) => s.destroy());
    sortablesDasPaginas = [];
    if (!opcoesDoArrasto) return;
    for (const ol of elLista.querySelectorAll('.pagina-blocos')) {
      sortablesDasPaginas.push(Sortable.create(ol, {
        ...opcoesDoArrasto,
        group: 'fluxo',
        onStart: (e) => { opcoesDoArrasto.onStart(e); marcarAlvo(e.from); },
        onMove: (e) => { marcarAlvo(e.to); },
        onEnd: (e) => { marcarAlvo(null); opcoesDoArrasto.onEnd(e); },
      }));
    }
  }

  /** Arrastar para reordenar (SortableJS, vendorizado). */
  function ligarArrasto() {
    // A ordem do fluxo é a das linhas no DOM, atravessando os grupos de página.
    function ordemDasListas() {
      return [
        ...[...elLista.querySelectorAll('li[data-id]')].map((li) => li.dataset.id),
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
        // Em microtask: o redesenho destrói as listas das páginas e o Sortable
        // delas, e o Sortable ainda trabalha (save, limpeza) depois do `end`.
        queueMicrotask(() => {
          st.reordenar(ordemDasListas());
          redesenhar({ inspetor: true });
        });
      },
    };
    // Grupos diferentes: um parágrafo não pode ser solto dentro da lista de
    // referências, nem uma referência dentro do fluxo. As listas do fluxo
    // (uma por página) são ligadas a cada desenho.
    opcoesDoArrasto = comum;
    ligarArrastoDasPaginas();
    Sortable.create(elListaRefs, { ...comum, group: 'referencias' });
  }

  return { desenhar, ligarArrasto, estaArrastando: () => arrastando };
}
