<script>
  // Desenha os menus da barra a partir da lista em `menus/menus-da-barra.ts`.
  // O COMPORTAMENTO não mora aqui: os módulos de sempre continuam escutando os
  // mesmos `id`s (ver o cabeçalho daquele arquivo).
  import { MENUS, ICONES, ehSecao, ehNota } from '../menus/menus-da-barra.ts';
</script>

<!-- O sprite vai no mesmo componente: os `<symbol>` existem só para o `<use>` de
     cada item, e a classe o tira do fluxo do menu (`.menu-icones`). -->
<svg class="menu-icones" aria-hidden="true" focusable="false">
  {#each Object.entries(ICONES) as [nome, tracado] (nome)}
    <symbol id={nome} viewBox="0 0 24 24">{@html tracado}</symbol>
  {/each}
</svg>

{#each MENUS as menu (menu.id)}
  <div class="barra-menu">
    <button
      id={'abrir-' + menu.id}
      class="barra-menu-trigger"
      type="button"
      aria-haspopup="menu"
      aria-expanded="false"
      aria-controls={menu.id}
    >{menu.rotulo}{#if menu.indicador}<span
        id={menu.indicador}
        class="barra-menu-presenca"
        aria-hidden="true"
        hidden
      ></span>{/if}<span aria-hidden="true">▾</span></button>
    <div id={menu.id} class="barra-popover" role="menu" aria-label={menu.aria ?? menu.rotulo} hidden>
      {#each menu.itens as entrada, i (typeof entrada === 'string' ? 'separador-' + i : ehSecao(entrada) ? 'secao-' + i : ehNota(entrada) ? entrada.nota.id : entrada.id)}
        {#if entrada === 'separador'}
          <div class="barra-menu-separador" role="separator"></div>
        {:else if ehSecao(entrada)}
          <p id={entrada.id} class="barra-menu-titulo" role="presentation">{entrada.secao}{#if entrada.extraId} <span
                id={entrada.extraId.id}>{entrada.extraId.texto}</span>{/if}</p>
        {:else if ehNota(entrada)}
          {#if entrada.nota.papel === 'status'}
            <span
              id={entrada.nota.id}
              class={entrada.nota.classe}
              role="status"
              aria-live="polite"
              hidden={entrada.nota.oculto}
            ></span>
          {:else}
            <p id={entrada.nota.id} class={entrada.nota.classe} hidden={entrada.nota.oculto}>{entrada.nota.texto}</p>
          {/if}
        {:else}
          <button
            id={entrada.id}
            type="button"
            role={entrada.papel ?? 'menuitem'}
            aria-checked={entrada.papel ? String(!!entrada.marcado) : undefined}
            aria-pressed={entrada.papel ? String(!!entrada.marcado) : undefined}
            class={entrada.perigo ? 'barra-menu-perigo' : undefined}
            title={entrada.titulo}
            hidden={entrada.oculto}
            disabled={entrada.desabilitado}
          >
            <svg class="menu-icone" aria-hidden="true"><use href={'#' + entrada.icone}></use></svg>
            <span class="barra-menu-rotulo">{entrada.rotulo}</span>
            {#if entrada.valor}<span class="barra-menu-valor" id={entrada.valor.id}>{entrada.valor.texto}</span>
            {:else if entrada.papel}<span class="barra-menu-marcador" aria-hidden="true"></span>{/if}
          </button>
        {/if}
      {/each}
    </div>
  </div>
{/each}
