<script>
  import { onMount } from 'svelte';
  import { SalaDeVoz } from '../../../src/cola/voz.ts';

  let contexto = $state(null);
  let estado = $state({ status: 'fora', silenciado: false, participantes: [], erro: '' });
  let chamada;

  onMount(() => {
    chamada = new SalaDeVoz((novo) => { estado = novo; });
    const atualizarSala = (evento) => {
      if (!(evento instanceof CustomEvent)) return;
      const detalhe = evento.detail;
      contexto = ehContextoDeVoz(detalhe) ? detalhe : null;
      chamada.definirSala(contexto);
    };
    window.addEventListener('artbook:sala-voz', atualizarSala);
    return () => {
      window.removeEventListener('artbook:sala-voz', atualizarSala);
      void chamada.sair();
    };
  });

  function ehContextoDeVoz(valor) {
    if (typeof valor !== 'object' || valor === null) return false;
    return valor.ativa === true
      && typeof valor.topico === 'string'
      && typeof valor.peerId === 'string'
      && typeof valor.urlSinalizacao === 'string'
      && Array.isArray(valor.iceServers)
      && typeof valor.nome === 'string';
  }

  function entrar() { void chamada.entrar(); }
  function sair() { void chamada.sair(); }
</script>

{#if contexto}
  <section class="chamada" aria-label="Chamada de voz">
    {#if estado.status === 'fora' || estado.status === 'erro'}
      <button class="iniciar" type="button" onclick={entrar} title="Entrar na chamada de voz">
        Entrar na chamada
      </button>
    {:else}
      <span class="estado" aria-live="polite">
        {estado.status === 'microfone' ? 'Aguardando microfone…' : 'Chamada ativa'}
      </span>
      {#if estado.participantes.length}
        <span class="participantes">
          {estado.participantes.map((p) => p.nome).join(', ')}
        </span>
      {:else if estado.status === 'ativo'}
        <span class="participantes">Aguardando outras pessoas</span>
      {/if}
      <button type="button" class="controle" onclick={() => chamada.alternarSilencio()}>
        {estado.silenciado ? 'Ativar microfone' : 'Silenciar'}
      </button>
      <button type="button" class="controle sair" onclick={sair}>Sair da chamada</button>
    {/if}
    {#if estado.erro}<span class="erro" role="status">{estado.erro}</span>{/if}
  </section>
{/if}

<style>
  @layer componentes {

  .chamada {
    position: fixed;
    z-index: 30;
    top: 62px;
    right: 18px;
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: min(760px, calc(100vw - 36px));
    padding: 8px 10px;
    border: 1px solid #d7dde5;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 4px 18px #1823301a;
    color: #273444;
    font: 13px/1.3 system-ui, sans-serif;
  }
  button { cursor: pointer; font: inherit; }
  .iniciar, .controle {
    border: 1px solid #cbd5e1;
    border-radius: 7px;
    padding: 6px 9px;
    background: #fff;
    color: #273444;
  }
  .iniciar { background: #166534; border-color: #166534; color: white; }
  .sair { color: #9f2525; }
  .estado { font-weight: 600; }
  .participantes { color: #536273; }
  .erro { color: #9f2525; }
  @media (max-width: 700px) {
    .chamada { top: auto; bottom: 12px; right: 12px; flex-wrap: wrap; }
    .erro { flex-basis: 100%; }
  }
  }
</style>
