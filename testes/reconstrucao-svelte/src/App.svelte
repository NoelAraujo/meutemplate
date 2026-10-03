<script>
  import BarraSuperior from './componentes/BarraSuperior.svelte';
  import PainelLateral from './componentes/PainelLateral.svelte';
  import EditorFolhaHibrido from './componentes/EditorFolhaHibrido.svelte';
  import EditorFolhaReal from './componentes/EditorFolhaReal.svelte';
  import ModalAuth from './componentes/ModalAuth.svelte';
  import ModalCheckout from './componentes/ModalCheckout.svelte';
  import ModalProjetos from './componentes/ModalProjetos.svelte';
  import { docStore } from './stores/documentoStore.svelte.js';
  import { authStore } from './stores/authStore.svelte.js';
  import { projetoService } from './services/projetoService.js';
  import { exportService } from './services/exportService.js';
  import { obterMotor } from './motor/motorReal.js';

  let modalProjetosAberto = $state(false);
  let modalAuthAberto = $state(false);
  let modalCheckoutAberto = $state(false);
  let checkoutPendente = $state(false);
  let motorRealVisivel = $state(false);
  let motorRealRef = $state(null);

  function fecharTodos() {
    modalProjetosAberto = false;
    modalAuthAberto = false;
    modalCheckoutAberto = false;
  }

  function abrirCheckout() {
    checkoutPendente = false;
    modalCheckoutAberto = true;
  }

  function precisaLogin() {
    checkoutPendente = true;
    modalCheckoutAberto = false;
    modalAuthAberto = true;
  }

  function onLoginSucesso() {
    modalAuthAberto = false;
    if (checkoutPendente) {
      modalCheckoutAberto = true;
      checkoutPendente = false;
    }
  }

  if (typeof window !== 'undefined') {
    window.__testeSvelte = {
      docStore,
      authStore,
      motorRealRef,
      projetoService,
      exportService,
      obterMotor,
      abrirProjetos: () => modalProjetosAberto = true,
      abrirAuth: () => modalAuthAberto = true,
      abrirCheckout: abrirCheckout,
      alternarMotorReal: () => motorRealVisivel = !motorRealVisivel
    };
  }
</script>

<div class="aplicacao-root">
  <BarraSuperior
    onAbrirProjetos={() => modalProjetosAberto = true}
    onAbrirAuth={() => modalAuthAberto = true}
    onAbrirCheckout={abrirCheckout}
  />

  <div class="corpo-layout">
    <PainelLateral />
    <div class="folha-areas">
      <EditorFolhaHibrido />
      {#if motorRealVisivel}
        <div class="area-motor-real">
          <div class="motor-real-cabecalho">
            <strong>Folha Real — Motor Vanilla</strong>
            <span class="motor-real-obs">(Etapa D: paginação real via state.js + paginar.js)</span>
          </div>
          <EditorFolhaReal blocos={docStore.blocos} bind:this={motorRealRef} />
        </div>
      {/if}
    </div>
  </div>

  <button type="button" class="btn-toggle-motor" onclick={() => motorRealVisivel = !motorRealVisivel}>
    {motorRealVisivel ? 'Ocultar motor real' : 'Mostrar motor real'}
  </button>

  <ModalProjetos
    aberto={modalProjetosAberto}
    onFechar={() => modalProjetosAberto = false}
  />

  <ModalAuth
    aberto={modalAuthAberto}
    onFechar={() => modalAuthAberto = false}
    onSucesso={onLoginSucesso}
  />

  <ModalCheckout
    aberto={modalCheckoutAberto}
    onFechar={() => modalCheckoutAberto = false}
    onPrecisaLogin={precisaLogin}
  />
</div>

<style>
  :global(body) {
    margin: 0;
    padding: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    overflow: hidden;
  }
  .aplicacao-root {
    display: flex;
    flex-direction: column;
    height: 100vh;
    width: 100vw;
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
  }
  .area-motor-real {
    flex: 1;
    overflow-y: auto;
    border-top: 2px solid var(--ui-acento);
    background: var(--ui-fundo);
  }
  .motor-real-cabecalho {
    padding: 8px 16px;
    display: flex;
    gap: 12px;
    align-items: center;
    background: var(--ui-painel);
    border-bottom: 1px solid var(--ui-linha);
  }
  .motor-real-obs {
    font-size: 11px;
    color: var(--ui-suave);
    font-weight: 400;
  }
  .btn-toggle-motor {
    position: fixed;
    bottom: 16px;
    right: 16px;
    background: var(--ui-acento);
    color: #fff;
    border: none;
    border-radius: var(--ui-raio);
    padding: 8px 14px;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    z-index: 900;
  }
  .btn-toggle-motor:hover {
    filter: brightness(1.1);
  }
</style>
