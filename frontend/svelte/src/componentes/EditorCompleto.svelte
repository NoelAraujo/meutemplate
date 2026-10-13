<script>
  import { onMount, mount, unmount } from 'svelte';
  // Ponto de extensão da conta na barra. Em self-host é o stub vazio; o produto
  // hospedado troca pelo enterprise-ui sem tocar neste arquivo (vite.config.js).
  import { ContaNaBarra } from '@app/enterprise';
  import ChamadaVoz from './ChamadaVoz.svelte';
  import MenusDaBarra from './MenusDaBarra.svelte';
  import { markupEditor, iniciarEditorCompleto } from '../motor/editorCompleto.ts';
  import { montarAbasEditor } from '../motor/inspetorEsquerdo.ts';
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
    iniciarEditorCompleto().catch(e => { erro = e.message; });
    return () => {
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
  @media print {
    :global(body > #app) { display: block; }
  }
  :global(.app) { grid-template-columns: 62px var(--ui-painel-esq) minmax(0, 1fr) !important; }
  /* A faixa de ícones abre e recolhe os painéis. Os controles antigos ficam
     no DOM para o wiring da bancada, sem ocupar uma linha no painel. */
  :global(html[data-editor-svelte="sim"] .painel-esq-topo) { display: none; }
  :global(.inspetor-esquerdo) { border: 0; padding: 0; }
  :global(.inspetor-esquerdo[hidden]) { display: none !important; }
  :global(.inspetor-esquerdo #inspetor) { display: block !important; }
  :global(.inspetor-esquerdo .trilho),
  :global(.inspetor-esquerdo .painel-dir-titulo) { display: none !important; }
  :global(html[data-painel-esq="recolhido"] .app) { grid-template-columns: 62px 0 minmax(0, 1fr) !important; }
  :global(html[data-painel-esq="recolhido"] .app > .painel-esq) { visibility: hidden; border: 0; }
  :global(html[data-painel-esq="recolhido"] .painel-esq > [role="tabpanel"]) { display: none !important; }
  @media screen and (max-width: 680px) {
    :global(.app), :global(html[data-painel-esq="recolhido"] .app) { grid-template-columns: minmax(0, 1fr) !important; }
    :global(html[data-painel-esq="recolhido"] .app > .painel-esq) { visibility: hidden; }
    :global(html[data-painel-esq="recolhido"][data-mobile-mode="insert"] .app > .painel-esq),
    :global(html[data-painel-esq="recolhido"][data-mobile-mode="edit"] .app > .painel-esq) { visibility: visible; }
  }
  @media print { :global(.trilho-foco) { display: none !important; } }
</style>
