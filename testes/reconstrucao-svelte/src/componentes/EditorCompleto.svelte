<script>
  import { onMount } from 'svelte';
  import BarraSuperior from './BarraSuperior.svelte';
  import PainelLateral from './PainelLateral.svelte';
  import EditorFolhaReal from './EditorFolhaReal.svelte';
  import { docStore } from '../stores/documentoStore.svelte.js';
  import { obterMotor } from '../motor/motorReal.js';

  let { onAbrirConta, onAbrirAuth, onAbrirCheckout, onAbrirProjetos } = $props();

  let motorPronto = $state(false);

  onMount(async () => {
    const motor = await obterMotor();
    await docStore.ligarMotor(motor);
    motorPronto = true;
  });
</script>

<div class="aplicacao-root">
  <BarraSuperior
    onAbrirProjetos={onAbrirProjetos}
    onAbrirAuth={onAbrirAuth}
    onAbrirCheckout={onAbrirCheckout}
    onAbrirConta={onAbrirConta}
  />

  <div class="corpo-layout">
    <PainelLateral />
    <div class="folha-areas">
      {#if motorPronto}
        <EditorFolhaReal />
      {:else}
        <div class="carregando-motor" role="status" aria-live="polite">
          <span>Carregando motor de paginação…</span>
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .aplicacao-root {
    display: flex;
    flex-direction: column;
    height: 100vh;
    width: 100vw;
    overflow: hidden;
  }
  .corpo-layout {
    display: flex;
    flex: 1;
    overflow: hidden;
  }
  .folha-areas {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    position: relative;
  }
  .carregando-motor {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--ui-suave);
    font-size: 13px;
  }
</style>
