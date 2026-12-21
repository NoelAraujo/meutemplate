<script lang="ts">
  import { tick } from 'svelte';
  import IconeArquivo from './IconeArquivo.svelte';

  interface Aba { caminho: string; nome: string; pasta: string; classe: string }
  interface Props {
    aoAbrir(caminho: string): void;
    aoFechar(caminho: string): void;
    aoReordenar(de: string, para: string): void;
  }
  let { aoAbrir, aoFechar, aoReordenar }: Props = $props();

  let abas: Aba[] = $state.raw([]);
  let atual = $state('');
  let arrastada = $state('');
  let alvo = $state('');
  let raiz: HTMLElement;

  const elemento = (caminho: string): HTMLElement | undefined =>
    [...raiz.querySelectorAll<HTMLElement>('[role="tab"]')].find((el) => el.dataset.caminho === caminho);

  export function definir(novas: Aba[], aberta: string): void {
    const mudou = aberta !== atual || novas.length !== abas.length;
    abas = novas;
    atual = aberta;
    if (mudou) void tick().then(() => elemento(aberta)?.parentElement?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }
  async function fechar(caminho: string, focar = false): Promise<void> {
    if (abas.length < 2) return;
    aoFechar(caminho);
    await tick();
    if (focar) elemento(atual)?.focus();
  }
  function tecla(evento: KeyboardEvent, caminho: string): void {
    const i = abas.findIndex((aba) => aba.caminho === caminho);
    const ir = (n: number): void => elemento(abas[(n + abas.length) % abas.length].caminho)?.focus();
    const acoes: Record<string, () => void> = {
      ArrowRight: () => ir(i + 1), ArrowLeft: () => ir(i - 1), Home: () => ir(0), End: () => ir(-1),
      Enter: () => aoAbrir(caminho), ' ': () => aoAbrir(caminho), Delete: () => { void fechar(caminho, true); },
    };
    const acao = acoes[evento.key];
    if (!acao || evento.ctrlKey || evento.metaKey || evento.altKey) return;
    evento.preventDefault();
    acao();
  }
  function rolar(evento: WheelEvent): void {
    if (evento.deltaX || raiz.scrollWidth <= raiz.clientWidth) return;
    evento.preventDefault();
    raiz.scrollLeft += evento.deltaY;
  }
</script>

<div class="abas" role="tablist" aria-label="Arquivos abertos" bind:this={raiz} onwheel={rolar}>
  {#each abas as aba (aba.caminho)}
    <div class="aba" role="presentation" data-atual={aba.caminho === atual ? 'sim' : undefined} data-arrastada={aba.caminho === arrastada ? 'sim' : undefined}
      data-alvo={alvo === aba.caminho && alvo !== arrastada ? 'sim' : undefined} title={aba.caminho} draggable="true"
      onmousedown={(e) => { if (e.button === 1) e.preventDefault(); }}
      onauxclick={(e) => { if (e.button === 1) { e.preventDefault(); void fechar(aba.caminho); } }}
      ondragstart={(e) => { arrastada = aba.caminho; if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', aba.caminho); } }}
      ondragend={() => { arrastada = alvo = ''; }}
      ondragover={(e) => { if (arrastada) { e.preventDefault(); alvo = aba.caminho; } }}
      ondrop={(e) => { if (!arrastada) return; e.preventDefault(); aoReordenar(arrastada, aba.caminho); arrastada = alvo = ''; }}>
      <div class="rotulo" role="tab" tabindex={aba.caminho === atual ? 0 : -1} aria-selected={aba.caminho === atual} data-caminho={aba.caminho}
        onclick={() => aoAbrir(aba.caminho)} onkeydown={(e) => tecla(e, aba.caminho)}>
        <IconeArquivo classe={aba.classe} />
        <span class="nome">{aba.nome}</span>
        {#if aba.pasta}<span class="pasta">{aba.pasta}</span>{/if}
      </div>
      {#if abas.length > 1}
        <button type="button" tabindex="-1" aria-label="Fechar {aba.nome}" title="Fechar" onclick={() => fechar(aba.caminho)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4.500 4.500 7 7M11.500 4.500l-7 7" /></svg></button>
      {/if}
    </div>
  {/each}
</div>

<style>
  @layer componentes {
    .abas { display: flex; align-items: flex-end; gap: 2px; height: 100%; overflow: auto hidden; scrollbar-width: none; }
    .aba { flex: none; display: flex; align-items: center; max-width: 220px; height: 33px; box-sizing: border-box; padding-right: 4px; border: 1px solid transparent; border-bottom: 0; border-radius: 8px 8px 0 0; color: var(--editor-muted, #75685f); cursor: pointer; user-select: none; }
    .aba:hover { color: var(--editor-text, #241c19); background: color-mix(in srgb, var(--editor-text, #241c19) 6%, transparent); }
    .aba[data-atual] { position: relative; z-index: 1; border-color: var(--editor-border, #e4ddd6); background: var(--editor-panel, #f7f5f2); color: var(--editor-text, #241c19); box-shadow: 0 1px 0 var(--editor-panel, #f7f5f2); }
    .aba[data-arrastada] { opacity: .55; }
    .aba[data-alvo] { box-shadow: inset 0 0 0 2px var(--editor-accent, #5267d8); }
    .rotulo { display: flex; align-items: center; gap: 6px; min-width: 0; height: 100%; padding: 0 6px 0 10px; border-radius: 6px 6px 0 0; }
    .rotulo:focus-visible { outline: 2px solid var(--editor-accent, #5267d8); outline-offset: -3px; }
    .nome { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pasta { flex: 0 2 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; color: var(--editor-muted, #75685f); }
    button { flex: none; display: grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 5px; background: transparent; color: inherit; cursor: pointer; opacity: 0; }
    button svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; }
    .aba[data-atual] button, .aba:hover button { opacity: 1; }
    button:hover { background: color-mix(in srgb, var(--editor-text, #241c19) 12%, transparent); }
    @media (hover: none) { button { opacity: 1; } }
  }
</style>
