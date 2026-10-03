<script>
  import { authStore } from '../stores/authStore.svelte.js';
  let { onAbrirConta, onAbrirAuth, onAbrirCheckout } = $props();
</script>

<div class="conta-editor">
  {#if authStore.isLogado}
    <button type="button" onclick={onAbrirConta}>{authStore.usuario.nome || 'Minha conta'}</button>
    {#if authStore.isPro}<span>PRO</span>{/if}
  {:else}
    <button type="button" onclick={onAbrirAuth}>Entrar</button>
  {/if}
  <button type="button" onclick={onAbrirConta}>Conta</button>
  {#if !authStore.isPro}<button type="button" onclick={onAbrirCheckout}>Assinar Pro</button>{/if}
</div>

<style>
  .conta-editor { display: flex; align-items: center; gap: 6px; }
  button { font: inherit; white-space: nowrap; }
  span { color: var(--ui-acento); font-weight: bold; font-size: 11px; }
  @media print { .conta-editor { display: none; } }
</style>
