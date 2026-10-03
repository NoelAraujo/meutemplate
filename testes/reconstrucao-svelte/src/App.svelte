<script>
  import EditorCompleto from './componentes/EditorCompleto.svelte';
  import ModalAuth from './componentes/ModalAuth.svelte';
  import ModalCheckout from './componentes/ModalCheckout.svelte';
  import ModalConta from './componentes/ModalConta.svelte';
  import ModalProjetos from './componentes/ModalProjetos.svelte';
  import { docStore } from './stores/documentoStore.svelte.js';
  import { authStore } from './stores/authStore.svelte.js';
  import { projetoService } from './services/projetoService.js';
  import { exportService } from './services/exportService.js';
  import { obterMotor } from './motor/motorReal.js';

  let modalProjetosAberto = $state(false);
  let modalAuthAberto = $state(false);
  let modalCheckoutAberto = $state(false);
  let modalContaAberto = $state(false);
  let checkoutPendente = $state(false);


  function fecharTodos() {
    modalProjetosAberto = false;
    modalAuthAberto = false;
    modalCheckoutAberto = false;
    modalContaAberto = false;
  }

  function abrirConta() {
    fecharTodos();
    modalContaAberto = true;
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

      projetoService,
      exportService,
      obterMotor,
      abrirProjetos: () => modalProjetosAberto = true,
      abrirAuth: () => modalAuthAberto = true,
      abrirCheckout: abrirCheckout,
      editorCompleto: true
    };
  }
</script>

<EditorCompleto
  onAbrirConta={abrirConta}
  onAbrirAuth={() => { fecharTodos(); modalAuthAberto = true; }}
  onAbrirCheckout={abrirCheckout}
  onAbrirProjetos={() => modalProjetosAberto = true}
/>

  <ModalConta
    aberto={modalContaAberto}
    onFechar={() => modalContaAberto = false}
    onAbrirCheckout={abrirCheckout}
    onAbrirAuth={() => { modalContaAberto = false; modalAuthAberto = true; }}
  />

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

