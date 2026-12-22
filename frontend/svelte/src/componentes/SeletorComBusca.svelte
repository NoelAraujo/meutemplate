<script lang="ts">
  // Menu dos <select> do inspetor: o visual do editor no lugar da lista nativa e,
  // com muitas opções, um campo de busca. O <select> continua sendo o controle:
  // ao escolher, ele recebe o valor e dispara input/change, e os handlers de
  // sempre (data-key, cascata de catálogos) gravam. Montado por src/ui/seletor-com-busca.ts.
  import { tick } from 'svelte';
  import { filtrarOpcoes, LIMIAR_BUSCA, opcoesDoSelect, type OpcaoFiltrada, type OpcaoSeletor } from '../../../src/ui/seletor-com-busca-filtro.mts';

  let aberto = $state(false);
  let opcoes = $state<OpcaoSeletor[]>([]);
  let valorAtual = $state('');
  let busca = $state('');
  let ativo = $state(-1);
  let pos = $state({ esquerda: 0, topo: 0, largura: 240, alturaMax: 320 });
  let alvo: HTMLSelectElement | null = null;
  let menu: HTMLDivElement | undefined = $state();
  let campoBusca: HTMLInputElement | undefined = $state();
  let lista: HTMLUListElement | undefined = $state();

  const comBusca = $derived(opcoes.length > LIMIAR_BUSCA);
  const visiveis = $derived<OpcaoFiltrada[]>(filtrarOpcoes(opcoes, busca));

  const MARGEM = 8;
  const ALTURA_MAX = 360;

  function posicionar(select: HTMLSelectElement) {
    const r = select.getBoundingClientRect();
    const largura = Math.max(r.width, 220);
    const esquerda = Math.min(r.left, window.innerWidth - largura - MARGEM);
    const abaixo = window.innerHeight - r.bottom - MARGEM;
    const acima = r.top - MARGEM;
    // Abre para baixo; só sobe se embaixo não couber e em cima houver mais espaço.
    if (abaixo >= Math.min(ALTURA_MAX, 200) || abaixo >= acima) {
      pos = { esquerda, topo: r.bottom + 4, largura, alturaMax: Math.min(ALTURA_MAX, abaixo - 4) };
    } else {
      const alturaMax = Math.min(ALTURA_MAX, acima - 4);
      pos = { esquerda, topo: r.top - 4 - alturaMax, largura, alturaMax };
    }
  }

  const primeiraHabilitada = (de = 0, passo = 1): number => {
    for (let i = de; i >= 0 && i < visiveis.length; i += passo) if (!visiveis[i].desabilitada) return i;
    return -1;
  };

  async function rolarAteAtivo() {
    await tick();
    lista?.querySelector<HTMLElement>(`[data-i="${ativo}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  export async function abrir(select: HTMLSelectElement) {
    if (aberto && alvo === select) { fechar(); return; }
    alvo = select;
    opcoes = opcoesDoSelect(select as never);
    valorAtual = select.value;
    busca = '';
    posicionar(select);
    aberto = true;
    ativo = Math.max(visiveis.findIndex((o) => o.valor === valorAtual), primeiraHabilitada());
    await tick();
    if (campoBusca) campoBusca.focus(); else lista?.focus();
    await rolarAteAtivo();
    lista?.querySelector<HTMLElement>(`[data-i="${ativo}"]`)?.scrollIntoView({ block: 'center' });
  }

  export function fechar(devolverFoco = true) {
    if (!aberto) return;
    aberto = false;
    if (devolverFoco) alvo?.focus();
    alvo = null;
  }

  function escolher(o: OpcaoFiltrada | undefined) {
    if (!o || o.desabilitada || !alvo) return;
    const select = alvo;
    fechar();
    if (select.value === o.valor) return;
    select.value = o.valor;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function aoBuscar() {
    ativo = primeiraHabilitada();
    lista?.scrollTo({ top: 0 });
  }

  function teclado(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); return; }
    if (e.key === 'Tab') { fechar(false); return; }
    if (e.key === 'Enter') { e.preventDefault(); escolher(visiveis[ativo]); return; }
    const passo = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (passo) {
      e.preventDefault();
      const proximo = primeiraHabilitada(ativo + passo, passo);
      if (proximo >= 0) { ativo = proximo; rolarAteAtivo(); }
      return;
    }
    if (e.key === 'Home' || e.key === 'End') {
      if (comBusca) return; // no campo de busca, Home/End movem o cursor
      e.preventDefault();
      ativo = e.key === 'Home' ? primeiraHabilitada() : primeiraHabilitada(visiveis.length - 1, -1);
      rolarAteAtivo();
    }
  }

  // Fecha ao clicar fora, ao rolar o painel por baixo e ao redimensionar.
  function foraDoMenu(e: Event) {
    if (aberto && menu && !menu.contains(e.target as Node) && e.target !== alvo) fechar(false);
  }
  function aoRolar(e: Event) {
    if (aberto && menu && !menu.contains(e.target as Node)) fechar(false);
  }
</script>

<svelte:window onpointerdown={foraDoMenu} onscrollcapture={aoRolar} onresize={() => fechar(false)} />

{#if aberto}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div class="sb-menu" bind:this={menu} role="dialog" aria-label="Escolher opção" onkeydown={teclado}
    style={`left:${pos.esquerda}px;top:${pos.topo}px;width:${pos.largura}px;max-height:${pos.alturaMax}px`}>
    {#if comBusca}
      <div class="sb-busca">
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M7 2a5 5 0 0 1 3.9 8.1l3 3-1 1-3-3A5 5 0 1 1 7 2Zm0 1.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/></svg>
        <input bind:this={campoBusca} bind:value={busca} oninput={aoBuscar} type="text" placeholder="Buscar…"
          autocomplete="off" spellcheck="false" aria-label="Buscar opção" aria-controls="sb-lista" />
        <span class="sb-conta">{visiveis.length}</span>
      </div>
    {/if}
    <ul class="sb-lista" id="sb-lista" role="listbox" bind:this={lista} tabindex="-1">
      {#each visiveis as o, i (o.grupo + '\u0000' + o.valor + '\u0000' + i)}
        {#if o.grupo && o.grupo !== visiveis[i - 1]?.grupo}
          <li class="sb-grupo" role="presentation">{o.grupo}</li>
        {/if}
        <li role="option" data-i={i} aria-selected={o.valor === valorAtual} aria-disabled={o.desabilitada}
          class="sb-opcao" class:sb-ativo={i === ativo} class:sb-atual={o.valor === valorAtual} class:sb-off={o.desabilitada}
          class:sb-recuo={!!o.grupo}
          onpointermove={() => { if (!o.desabilitada) ativo = i; }}
          onpointerdown={(e) => e.preventDefault()}
          onclick={() => escolher(o)}>
          <span class="sb-texto">{o.antes}{#if o.meio}<mark>{o.meio}</mark>{/if}{o.depois}</span>
          {#if o.valor === valorAtual}<span class="sb-check" aria-hidden="true">✓</span>{/if}
        </li>
      {:else}
        <li class="sb-vazio" role="presentation">Nada encontrado para "{busca}"</li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  @layer componentes {
    .sb-menu {
      position: fixed; z-index: 1200; display: flex; flex-direction: column; min-height: 0;
      background: var(--editor-ribbon, #fff); color: var(--editor-text, #262c35);
      border: 1px solid var(--editor-border, #dedede); border-radius: var(--editor-raio-controle, 8px);
      box-shadow: 0 10px 28px rgb(15 23 42 / 16%), 0 1px 3px rgb(15 23 42 / 8%);
      font: 13px/1.35 "Hanken Grotesk", "Segoe UI", system-ui, sans-serif; overflow: hidden;
    }
    .sb-busca {
      display: flex; align-items: center; gap: 6px; flex: none; padding: 6px 8px;
      border-bottom: 1px solid var(--editor-border, #dedede); color: var(--editor-muted, #6b7280);
    }
    .sb-busca input {
      flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; padding: 3px 0;
      font: inherit; color: var(--editor-text, #262c35);
    }
    .sb-conta { font-size: 11px; font-variant-numeric: tabular-nums; }
    .sb-lista {
      list-style: none; margin: 0; padding: 4px; overflow: auto; min-height: 0; outline: 0;
      scrollbar-width: thin; scrollbar-color: var(--editor-border, #dedede) transparent;
    }
    .sb-grupo { padding: 8px 8px 3px; font-size: 11.5px; font-weight: 700; color: var(--editor-muted, #6b7280); }
    .sb-opcao {
      display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 6px; cursor: pointer;
      user-select: none;
    }
    .sb-recuo { padding-left: 16px; }
    .sb-texto { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sb-ativo { background: var(--editor-selected, #e5efff); }
    .sb-atual { font-weight: 600; }
    .sb-check { color: var(--editor-accent, #1456cc); font-size: 12px; }
    .sb-off { opacity: .45; cursor: default; }
    .sb-vazio { padding: 10px 8px; color: var(--editor-muted, #6b7280); }
    mark { background: color-mix(in srgb, var(--editor-accent, #1456cc) 18%, transparent); color: inherit; border-radius: 2px; }
  }
</style>
