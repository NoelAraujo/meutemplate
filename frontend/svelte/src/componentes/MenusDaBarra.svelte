<script>
  // Desenha os menus da barra a partir da lista em `menus/menus-da-barra.ts`.
  // O COMPORTAMENTO não mora aqui: os módulos de sempre continuam escutando os
  // mesmos `id`s (ver o cabeçalho daquele arquivo).
  import { MENUS, ehSecao, ehNota, ehSubmenu } from '../menus/menus-da-barra.ts';
  import { desenhoUnicoDoSimbolo, iconeColorido, simboloDoComando, SIMBOLO_PADRAO } from '../../../src/ui/ribbon-icones.mts';

  function iconeDoItem(id) {
    const simbolo = simboloDoComando({ seletor: `#${id}` });
    return {
      html: desenhoUnicoDoSimbolo(simbolo, `menu-${id}`),
      colorido: iconeColorido(simbolo),
    };
  }

  function iconeDoSubmenu(simboloNome, chave) {
    const simbolo = simboloNome || SIMBOLO_PADRAO;
    return {
      html: desenhoUnicoDoSimbolo(simbolo, `submenu-${chave}`),
      colorido: iconeColorido(simbolo),
    };
  }
</script>

{#snippet renderEntradas(entradas, prefixo)}
  {#each entradas as entrada, i (typeof entrada === 'string' ? prefixo + '-sep-' + i : ehSecao(entrada) ? prefixo + '-sec-' + i : ehNota(entrada) ? entrada.nota.id : ehSubmenu(entrada) ? prefixo + '-sub-' + entrada.submenu : entrada.id)}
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
    {:else if ehSubmenu(entrada)}
      {@const icone = iconeDoSubmenu(entrada.simbolo, `${prefixo}-${i}`)}
      <div class="barra-submenu" id={entrada.id}>
        <button
          type="button"
          class="barra-submenu-trigger"
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded="false"
          data-manter-menu
        >
          <svg
            class="menu-icone"
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
            data-icone-colorido={icone.colorido ? 'sim' : 'nao'}
          >{@html icone.html}</svg>
          <span class="barra-menu-rotulo">{entrada.submenu}</span>
          <span class="barra-submenu-seta" aria-hidden="true">▸</span>
        </button>
        <div class="barra-submenu-painel" role="menu" aria-label={entrada.submenu}>
          {@render renderEntradas(entrada.itens, `${prefixo}-sub-${i}`)}
        </div>
      </div>
    {:else}
      {@const icone = iconeDoItem(entrada.id)}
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
        <svg
          class="menu-icone"
          viewBox="0 0 24 24"
          aria-hidden="true"
          focusable="false"
          data-icone-colorido={icone.colorido ? 'sim' : 'nao'}
        >{@html icone.html}</svg>
        <span class="barra-menu-rotulo">{entrada.rotulo}</span>
        {#if entrada.valor}<span class="barra-menu-valor" id={entrada.valor.id}>{entrada.valor.texto}</span>
        {:else if entrada.papel}<span class="barra-menu-marcador" aria-hidden="true"></span>{/if}
      </button>
    {/if}
  {/each}
{/snippet}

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
      {@render renderEntradas(menu.itens, menu.id)}
    </div>
  </div>
{/each}
