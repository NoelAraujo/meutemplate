<script lang="ts">
  let { classe }: { classe: string } = $props();
</script>

<svg class={classe} viewBox="0 0 16 16" aria-hidden="true">
  {#if classe === 'pasta'}<path d="M1.5 12.5v-9h4.2l1.6 1.8h7.2v7.2z" />
  {:else if classe === 'imagem'}<path d="M2 2.5h12v11H2zM2 11l3.5-3.5 3 3 2-2L14 12M10.5 5.5h.01" />
  {:else if classe === 'bib'}<path d="M2.5 3h4.2L8 4l1.3-1h4.2v9.500H9.300L8 13.500l-1.300-1H2.500zM8 4v9.500" />
  {:else}<path d="M3.500 1.500h6l3 3v10h-9zM9.500 1.500v3h3" />{#if classe === 'tex'}<path d="M5.500 8h5M5.500 11h3.500" />{/if}{/if}
</svg>

<style>
  @layer componentes {
    svg { flex: none; width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; color: var(--editor-muted, #75685f); }
    .tex { color: var(--editor-accent, #5267d8); }
  }
</style>
