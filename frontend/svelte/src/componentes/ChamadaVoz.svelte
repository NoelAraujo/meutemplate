<script lang="ts">
  import { onMount } from 'svelte';
  import { SalaDeVoz, type EstadoVoz, type SalaVozContext } from '../../../src/cola/voz.ts';

  let contexto = $state<SalaVozContext | null>(null);
  let estado = $state<EstadoVoz>({ status: 'fora', silenciado: false, participantes: [], erro: '' });
  let chamada: SalaDeVoz;

  onMount(() => {
    chamada = new SalaDeVoz((novo) => { estado = novo; });
    const atualizarSala = (evento: Event) => {
      if (!(evento instanceof CustomEvent)) return;
      const detalhe: unknown = evento.detail;
      contexto = ehContextoDeVoz(detalhe) ? detalhe : null;
      chamada.definirSala(contexto);
    };
    window.addEventListener('artbook:sala-voz', atualizarSala);
    return () => {
      window.removeEventListener('artbook:sala-voz', atualizarSala);
      void chamada.sair();
    };
  });

  function ehContextoDeVoz(valor: unknown): valor is SalaVozContext {
    if (typeof valor !== 'object' || valor === null) return false;
    const detalhe = valor as Record<string, unknown>;
    return detalhe.ativa === true
      && typeof detalhe.topico === 'string'
      && typeof detalhe.peerId === 'string'
      && typeof detalhe.urlSinalizacao === 'string'
      && Array.isArray(detalhe.iceServers)
      && typeof detalhe.nome === 'string';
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
</style>
