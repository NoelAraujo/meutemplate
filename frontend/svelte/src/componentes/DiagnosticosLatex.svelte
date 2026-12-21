<script lang="ts">
  let { dobrar }: { dobrar(): void } = $props();
  let linhas = $state(0);
  export function definir(n: number) {
    linhas = n;
  }
</script>
{#if linhas}
  <div class="barra">
    <button type="button" onclick={dobrar} title="Expandir ou recolher as configurações gerenciadas pelo modelo">🔒 {linhas} linhas protegidas</button>
  </div>
{/if}
<style>
  @layer componentes {
    .barra { display:flex; justify-content:space-between; align-items:center; gap:6px; }
    button { background:transparent; color:inherit; border:0; cursor:pointer; text-align:left; padding:5px 9px; font:12px/1.4 system-ui; overflow-wrap:anywhere; }
    button:hover { background:color-mix(in srgb,currentColor 9%, transparent); }
  }
</style>
