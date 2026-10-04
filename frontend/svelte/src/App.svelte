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

  function abrirProjetos() {
    fecharTodos();
    modalProjetosAberto = true;
  }

  function abrirConta() {
    fecharTodos();
    modalContaAberto = true;
  }

  function abrirAuth() {
    fecharTodos();
    modalAuthAberto = true;
  }

  function abrirCheckout() {
    checkoutPendente = false;
    modalCheckoutAberto = true;
  }

  /** Do checkout sem sessão: guarda a intenção e pede login antes. */
  function precisaLogin() {
    checkoutPendente = true;
    modalCheckoutAberto = false;
    modalAuthAberto = true;
  }

  /** Troca Conta → Auth sem sair do fluxo de conta. */
  function trocarContaPorAuth() {
    modalContaAberto = false;
    modalAuthAberto = true;
  }

  function onLoginSucesso() {
    modalAuthAberto = false;
    if (!checkoutPendente) return;
    modalCheckoutAberto = true;
    checkoutPendente = false;
  }

  // Superfície de testes do protótipo (ver testes/reconstrucao-svelte).
  if (typeof window !== 'undefined') {
    window.__testeSvelte = {
      docStore,
      authStore,
      projetoService,
      exportService,
      obterMotor,
      abrirProjetos,
      abrirAuth,
      abrirCheckout,
      runtimeEditor: 'original-hibrido',
      storeDoPrototipo: true,
      editorCompleto: true
    };
  }
</script>

<EditorCompleto
  onAbrirConta={abrirConta}
  onAbrirAuth={abrirAuth}
  onAbrirCheckout={abrirCheckout}
  onAbrirProjetos={abrirProjetos}
/>

<ModalConta
  aberto={modalContaAberto}
  onFechar={() => modalContaAberto = false}
  onAbrirCheckout={abrirCheckout}
  onAbrirAuth={trocarContaPorAuth}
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
