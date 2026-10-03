<script>
  import { onMount } from 'svelte';

  let { blocos = [], onChange = () => {} } = $props();
  let container = $state(null);
  let motor = $state(null);
  let info = $state(null);
  let carregando = $state(true);

  onMount(async () => {
    if (!container) return;
    const { obterMotor } = await import('../motor/motorReal.js');
    motor = await obterMotor();
    // Só semeia o doc a partir da UI se o motor ainda não tiver um documento
    // carregado (ex.: um projeto aberto do disco não pode ser sobrescrito).
    if (motor.documento().blocks.length === 0) {
      motor.inicializar(blocos);
    }
    const desinscrever = motor.on('change', onChange);
    motor.montar(container, { modoRender: 'folha' });
    info = motor.info();
    carregando = false;
    return () => {
      desinscrever();
      motor.desmontar();
      motor = null;
    };
  });

  $effect(() => {
    if (motor) {
      motor.inicializar(blocos);
      motor.renderizar();
      info = motor.info();
    }
  });
</script>

{#if carregando}
  <div class="motor-carregando">Carregando motor Vanilla real…</div>
{/if}

<div class="motor-container" bind:this={container}></div>
{#if info}
  <div class="motor-status">
    Blocos: {info.blocos} · Páginas: {info.paginas}
    {#if info.avisos?.length}
      <span class="motor-aviso-contagem"> · {info.avisos.length} aviso(s)</span>
    {/if}
  </div>
{/if}

<style>
  .motor-carregando {
    padding: 16px;
    font-size: 13px;
    color: var(--ui-suave);
    text-align: center;
  }
  .motor-container {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 16px;
    background: var(--ui-painel-2);
    border-radius: var(--ui-raio);
    min-height: 400px;
    max-height: 70vh;
    overflow-y: auto;
    border: 1px dashed var(--ui-linha);
  }
  .motor-status {
    font-size: 11px;
    color: var(--ui-suave);
    padding: 8px 4px;
    font-weight: 600;
  }
  .motor-aviso-contagem {
    color: var(--ui-aviso);
  }
  /* Estilização mínima das páginas renderizadas pelo motor */
  :global(.motor-pagina) {
    background: #ffffff;
    border: 1px solid var(--ui-linha-forte);
    border-radius: 6px;
    padding: 12px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.05);
  }
  :global(.motor-pagina-titulo) {
    margin: 0 0 8px 0;
    font-size: 12px;
    color: var(--ui-suave);
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
  :global(.motor-grade) {
    display: grid;
    grid-template-columns: 1fr 2fr;
    gap: 12px;
  }
  :global(.motor-coluna) {
    min-height: 60px;
    padding: 8px;
    background: #f8fafc;
    border-radius: 4px;
  }
  :global(.motor-bloco) {
    padding: 6px 8px;
    margin-bottom: 6px;
    border-radius: 4px;
    font-size: 12px;
    background: #e2e8f0;
    color: #334155;
  }
</style>
