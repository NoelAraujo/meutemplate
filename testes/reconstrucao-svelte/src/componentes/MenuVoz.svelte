<script>
  import { docStore } from '../stores/documentoStore.svelte.js';

  let menuAberto = $state(false);

  function alternar() {
    menuAberto = !menuAberto;
  }

  function fechar() {
    menuAberto = false;
  }
</script>

<!-- Menu Colaboração & VOIP -->
<div class="barra-menu">
  <button
    type="button"
    class="barra-menu-trigger"
    class:ativo={menuAberto}
    class:em-chamada={!!docStore.salaColaboracao}
    onclick={alternar}
  >
    {#if docStore.salaColaboracao}
      <span class="bolinha-verde"></span> 🎙️ Em Chamada ({docStore.salaColaboracao.participantes})
    {:else}
      Colaboração <span class="seta">▾</span>
    {/if}
  </button>
  {#if menuAberto}
    <div class="barra-popover" role="menu">
      {#if docStore.salaColaboracao}
        <div class="card-voip-info">
          <div class="voip-head">
            <span class="bolinha-verde"></span>
            <strong>Sala: {docStore.salaColaboracao.id}</strong>
          </div>
          <p>Chamada VOIP P2P ativa. Áudio e texto sincronizados em tempo real sem cadastro.</p>
        </div>
        <div class="barra-menu-separador"></div>
        <button type="button" class="btn-perigo" onclick={() => { docStore.encerrarSalaColaborativa(); fechar(); }}>
          Encerrar Chamada
        </button>
      {:else}
        <p class="barra-menu-titulo">Edição em equipe & Voz</p>
        <button type="button" onclick={() => { docStore.iniciarSalaColaborativa(); fechar(); }}>
          🎙️ Iniciar Sala com VOIP (Grátis)
        </button>
        <p class="menu-nota">Sem cadastro. Qualquer pessoa com o link entra na chamada de voz.</p>
      {/if}
    </div>
  {/if}
</div>
