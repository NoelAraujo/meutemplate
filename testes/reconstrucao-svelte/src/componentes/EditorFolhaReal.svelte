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
  let area = $state(null);
  let lupa = $state(null);
  let motor = $state(null);
  let info = $state(null);
  let carregando = $state(true);

  const MM_PX = 96 / 25.4;
  // Replica o encaixe "largura" do editor: --zoom = largura útil / papel-w.
  // Sem isso a folha TG ITA (210mm) fica "larga demais" na bancada.
  function ajustarZoom() {
    if (!area || !lupa) return;
    const papelWMm = parseFloat(getComputedStyle(document.documentElement)
      .getPropertyValue('--papel-w')) || 176;
    const larguraUtil = area.clientWidth - 52; // padding 26px de cada lado (como .area do ui.css)
    const zoom = Math.min(1, Math.max(0.3,
      Math.floor((Math.max(1, larguraUtil) / (papelWMm * MM_PX)) * 1000) / 1000));
    lupa.style.setProperty('--zoom', String(zoom));
  }

  onMount(async () => {
    if (!container) return;
    const { obterMotor } = await import('../motor/motorReal.js');
    motor = await obterMotor();
    const desinscrever = motor.on('change', () => {
      onChange();
      // papel-w/--altura-livro podem ter mudado (perfil ou páginas novas)
      requestAnimationFrame(() => { ajustarZoom(); info = motor.info(); });
    });
    motor.montar(container, { modoRender: 'folha', aoSelecionar: (id) => docStore.selecionarBloco(id) });
    info = motor.info();
    carregando = false;
    ajustarZoom();

    const observador = new ResizeObserver(ajustarZoom);
    observador.observe(area);
    return () => {
      observador.disconnect();
      desinscrever();
      motor.desmontar();
      motor = null;
    };
  });
</script>

<div class="area" bind:this={area}>
  <div class="lupa" bind:this={lupa}>
    <div class="paginas" bind:this={container}>
      {#if carregando}
        <div class="motor-carregando" role="status">Carregando motor Vanilla real…</div>
      {/if}
    </div>
  </div>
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
  /* Estrutura idêntica ao app real: .area > .lupa > .paginas (ui.css). */
  .area {
    flex: 1;
    overflow: auto;
    scrollbar-gutter: stable;
    padding: 26px 26px 34px;
    display: flex;
    justify-content: safe center;
    align-items: flex-start;
    background: var(--ui-fundo);
    scrollbar-width: thin;
    scrollbar-color: var(--ui-linha-forte) transparent;
  }
  .lupa {
    --zoom: 1;
    flex: 0 0 auto;
    width: calc(var(--papel-w) * var(--zoom));
    height: calc(var(--altura-livro, var(--papel-h)) * var(--zoom));
  }
  .paginas {
    display: block;
    transform: scale(var(--zoom));
    transform-origin: 0 0;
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
