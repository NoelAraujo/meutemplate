<script>
  import { onMount, mount, unmount } from 'svelte';
  // Ponto de extensão da conta na barra. Em self-host é o stub vazio; o produto
  // hospedado troca pelo enterprise-ui sem tocar neste arquivo (vite.config.js).
  import { ContaNaBarra } from '@app/enterprise';
  import ChamadaVoz from './ChamadaVoz.svelte';
  import MenusDaBarra from './MenusDaBarra.svelte';
  import { markupEditor, iniciarEditorCompleto } from '../motor/editorCompleto.ts';
  import { montarAbasEditor } from '../motor/inspetorEsquerdo.ts';
  import { lerRetrato, mostrarRetrato, tirarRetrato } from '../../../src/ui/retrato.mts';
  const retrato = lerRetrato();
  let { onAbrirProjetos } = $props();
  let raiz;
  let erro = $state('');
  onMount(() => {
    document.documentElement.dataset.editorSvelte = 'sim';
    montarAbasEditor(raiz);
    // Os menus da barra vêm da lista em `menus/menus-da-barra.ts`. Precisam estar
    // no DOM ANTES de `iniciarEditorCompleto()`: `ui/menus-barra.mts` procura os
    // gatilhos quando o módulo carrega (import dinâmico lá dentro).
    const menus = mount(MenusDaBarra, {
      target: raiz.querySelector('#mobile-editor-menus'),
    });
    const conta = mount(ContaNaBarra, {
      target: raiz.querySelector('#conta-editor-svelte'),
    });
    const chamada = mount(ChamadaVoz, {
      target: raiz.querySelector('#voz-editor-svelte'),
    });
    const acoesBarra = new AbortController();
    for (const [acao, destino] of [
      ['foco-compartilhar', 'abrir-menu-colaboracao'],
      ['foco-exportar-pdf', 'imprimir'],
    ]) {
      raiz.querySelector('#' + acao).addEventListener('click', (event) => {
        event.stopPropagation();
        raiz.querySelector('#' + destino)?.click();
      }, { signal: acoesBarra.signal });
    }
    // O esqueleto sai quando a folha está estável: o app declarou o estado
    // ("carregando" some do #status: fontes e paginação prontas) E o ribbon real
    // já trocou o placeholder (é ele que dispara o último reajuste de zoom).
    // Antes disso a folha aparece sem fonte/zoom finais. O resto vai enchendo.
    const esqueleto = raiz.querySelector('#folha-carregando');
    const tirarEsqueleto = () => {
      esqueleto?.setAttribute('hidden', '');
      esqueleto?.parentElement?.removeAttribute('data-carregando');
      tirarRetrato(esqueleto);
    };
    const vigia = new MutationObserver(() => {
      const appPronto = !raiz.querySelector('#status')?.classList.contains('status-carregando');
      if (appPronto && !raiz.querySelector('#ribbon-carregando')) { tirarEsqueleto(); vigia.disconnect(); }
    });
    vigia.observe(raiz, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    // Resolver aqui só diz que os módulos baixaram: o boot do app.ts continua
    // (fontes, paginação) e quem avisa o fim dele é o #status, no vigia acima.
    iniciarEditorCompleto().catch(e => { erro = e.message; vigia.disconnect(); tirarEsqueleto(); });
    // Depois da linha acima, que cria os <link> do CSS dos perfis: o retrato
    // das primeiras folhas toma o lugar do esqueleto, se houver um que sirva.
    void mostrarRetrato(esqueleto, retrato);
    return () => {
      vigia.disconnect();
      acoesBarra.abort();
      unmount(chamada);
      unmount(conta);
      unmount(menus);
      delete document.documentElement.dataset.editorSvelte;
    };
  });
</script>
<div class="editor-original-svelte" bind:this={raiz}>{@html markupEditor}</div>
{#if erro}<p role="alert">{erro}</p>{/if}
<style>
  @layer componentes {

  /* O body original é flex; a raiz Svelte precisa transmitir sua altura
     limitada à bancada para que .area tenha scroll próprio. */
  :global(body > #app) {
    display: flex;
    flex-direction: column;
    flex: 1 1 0;
    min-height: 0;
    min-width: 0;
  }
  .editor-original-svelte { display: contents; }
  :global(html[data-editor-svelte="sim"] .nav-paginas) { right: 16px; }
  /* A faixa de ícones abre e recolhe os painéis. Os controles antigos ficam
     no DOM para o wiring da bancada, sem ocupar uma linha no painel. */
  :global(html[data-editor-svelte="sim"] .painel-esq-topo) { display: none; }
  :global(.inspetor-esquerdo) { border: 0; padding: 0; }
  /* Exceção de ponte: o markup do editor chega por `{@html}`, então estes `:global` (já existentes)
     são o único jeito de alcançá-lo; nenhum novo foi criado. Sem !important: (1,1,0) e (0,2,0)
     vencem `.painel h2` (0,1,1); o único concorrente de display no #inspetor é o `[hidden]` da
     camada base, que vence de qualquer forma. */
  :global(.inspetor-esquerdo #inspetor) { display: block; }
  :global(.inspetor-esquerdo .trilho),
  :global(.inspetor-esquerdo .painel-dir-titulo) { display: none; }
  :global(html[data-painel-esq="recolhido"] .app > .painel-esq) { visibility: hidden; border: 0; }
  /* Ocultar os tabpanels com o painel esquerdo recolhido é da bancada (`bancada.css`). */
  @media screen and (max-width: 680px) {
    :global(html[data-painel-esq="recolhido"] .app > .painel-esq) { visibility: hidden; }
    :global(html[data-painel-esq="recolhido"][data-mobile-mode="insert"] .app > .painel-esq),
    :global(html[data-painel-esq="recolhido"][data-mobile-mode="edit"] .app > .painel-esq) { visibility: visible; }
  }
  }
  /* Impressão: saiu da camada de origem para utilidades, na mesma ordem. */
  @layer utilidades {
  @media print {
    :global(body > #app) { display: block; }
  }
  @media print { :global(.trilho-foco) { display: none; } }
  }
</style>
