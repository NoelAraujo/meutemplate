<script>
  import { onMount } from 'svelte';
  // Importa as folhas reais do editor Vanilla para que o motor renderize com
  // a formatação fiel (Artbook e TG ITA).
  import '../../../../frontend/css/artbook.css';
  import '../../../../frontend/css/academico.css';
  import '../../../../frontend/css/tg-ita.css';
  import { docStore } from '../stores/documentoStore.svelte.js';

  let { onChange = () => {} } = $props();
  let container = $state(null);
  let motor = $state(null);
  let info = $state(null);
  let carregando = $state(true);

  onMount(async () => {
    if (!container) return;
    const { obterMotor } = await import('../motor/motorReal.js');
    motor = await obterMotor();
    const desinscrever = motor.on('change', onChange);
    motor.montar(container, { modoRender: 'folha', aoSelecionar: (id) => docStore.selecionarBloco(id) });
    info = motor.info();
    carregando = false;
    return () => {
      desinscrever();
      motor.desmontar();
      motor = null;
    };
  });
</script>

<div class="paginas" bind:this={container}>
  {#if carregando}
    <div class="motor-carregando" role="status">Carregando motor Vanilla real…</div>
  {/if}
</div>

{#if info}
  <div class="motor-status">
    Blocos: {info.blocos} · Páginas: {info.paginas}
    {#if info.avisos?.length}
      <span class="motor-aviso-contagem"> · {info.avisos.length} aviso(s)</span>
    {/if}
  </div>
{/if}

<style>
  .paginas {
    flex: 1;
    overflow-y: auto;
    background: var(--ui-fundo, #f4f3f1);
    padding: 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
  }
  .motor-carregando {
    padding: 40px 16px;
    font-size: 13px;
    color: var(--ui-suave);
  }
  .motor-status {
    flex: 0 0 auto;
    font-size: 11px;
    color: var(--ui-suave);
    padding: 6px 16px;
    font-weight: 600;
    background: var(--ui-painel);
    border-top: 1px solid var(--ui-linha);
  }
  .motor-aviso-contagem {
    color: var(--ui-aviso);
  }
</style>
