<script lang="ts">
  import { tick } from 'svelte';

  type Item = { nome: string; aba: string; grupo: string; botao: HTMLButtonElement };
  let { listar, executar }: { listar: () => Item[]; executar: (item: Item) => void } = $props();
  let janela: HTMLDialogElement;
  let campo: HTMLInputElement;
  let lupa: HTMLButtonElement;
  let lista: HTMLElement;
  let itens = $state.raw<Item[]>([]);
  let busca = $state('');
  let ativo = $state(-1);
  const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const resultados = $derived.by(() => {
    const termo = normalizar(busca);
    if (!termo) return itens;
    const palavras = termo.split(/\s+/);
    const peso = (item: Item) => {
      const nome = normalizar(item.nome);
      return nome === termo ? 0 : nome.startsWith(termo) ? 1 : nome.includes(termo) ? 2 : 3;
    };
    return itens.filter(item => {
      const texto = normalizar([item.nome, item.aba, item.grupo].join(' '));
      return palavras.every(p => texto.includes(p));
    }).sort((a,b) => peso(a) - peso(b));
  });

  function icone(no: HTMLSpanElement, item: Item) {
    const svg = item.botao.querySelector('svg')?.cloneNode(true) as SVGElement | undefined;
    if (!svg) return;
    svg.setAttribute('width', '19');
    svg.setAttribute('height', '19');
    svg.setAttribute('fill', 'currentColor');
    no.append(svg);
  }

  function abrir() {
    itens = listar();
    busca = '';
    ativo = -1;
    janela.showModal();
    campo.focus();
    lista.scrollTop = 0;
  }
  function atalho(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return;
    if (document.querySelector('dialog[open]') || !lupa.closest('#ribbon-editor')?.getClientRects().length) return;
    e.preventDefault();
    abrir();
  }
  function escolher(item: Item) {
    if (item.botao.disabled || item.botao.hidden || !item.botao.isConnected) return;
    janela.close();
    executar(item);
  }
  async function navegar(e: KeyboardEvent) {
    if (e.isComposing || !resultados.length) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (ativo >= 0) escolher(resultados[ativo]);
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const passo = e.key === 'ArrowDown' ? 1 : -1;
    let indice = ativo < 0 && passo < 0 ? 0 : ativo;
    for (let i = 0; i < resultados.length; i++) {
      indice = (indice + passo + resultados.length) % resultados.length;
      if (!resultados[indice].botao.disabled) break;
    }
    if (resultados[indice].botao.disabled) return;
    ativo = indice;
    await tick();
    lista.children[ativo]?.scrollIntoView({block:'nearest'});
  }
</script>

<svelte:window onkeydown={atalho} />
<button bind:this={lupa} class="buscar-comandos" type="button" title="Buscar comandos (Ctrl+K)" aria-label="Buscar comandos" aria-keyshortcuts="Control+k Meta+k" aria-haspopup="dialog" onmousedown={e => e.preventDefault()} onclick={abrir}>
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
</button>
<dialog bind:this={janela} aria-label="Buscar comandos" onclick={e => { if (e.target === janela) janela.close(); }}>
  <div class="linha-busca">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
    <input bind:this={campo} value={busca} oninput={e => {
        busca = e.currentTarget.value;
        ativo = busca.trim() ? resultados.findIndex(item => !item.botao.disabled) : -1;
        lista.scrollTop = 0;
      }} onkeydown={navegar}
      placeholder="Buscar comandos…" aria-label="Buscar comandos" role="combobox" aria-expanded="true" aria-autocomplete="list"
      aria-controls="comandos-ribbon" aria-activedescendant={ativo >= 0 ? 'comando-' + ativo : undefined} />
    <button type="button" aria-label="Fechar busca" onclick={() => janela.close()} title="Fechar busca (Esc)">
      <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
    </button>
  </div>
  <div bind:this={lista} id="comandos-ribbon" role="listbox" aria-label="Comandos">
    {#each resultados as item, i (item.botao)}
      <button type="button" role="option" id={'comando-' + i} aria-selected={ativo === i} tabindex="-1"
        disabled={item.botao.disabled} title={item.botao.title} onclick={() => escolher(item)}>
        <span use:icone={item} aria-hidden="true"></span>
        <strong>{item.nome}</strong>
        <small>{item.aba}{item.grupo !== item.aba ? ' › ' + item.grupo : ''}</small>
      </button>
    {/each}
  </div>
  {#if !resultados.length}<p role="status">Nenhum comando encontrado. Tente outro termo.</p>{/if}
  <footer>
    <span><kbd>↑</kbd> <kbd>↓</kbd> Navegar</span>
    <span><kbd>Enter</kbd> Executar</span>
    <span><kbd>Esc</kbd> Fechar</span>
  </footer>
</dialog>

<style>
  @layer componentes {
    button { font:inherit; background:transparent; border:0; color:inherit; cursor:pointer; border-radius:6px }
    .buscar-comandos { box-sizing:border-box; padding:0; display:grid; place-items:center; width:var(--ribbon-controle); height:var(--ribbon-controle); color:var(--editor-muted) }
    button:enabled:hover, button[aria-selected=true] { background:var(--editor-selected,#e7ecf2); color:var(--editor-text) }
    dialog { margin:10vh auto auto; width:min(540px,94vw); padding:0; background:var(--editor-ribbon,#fff); color:var(--editor-text,#24364b); border:1px solid var(--editor-border); border-radius:12px; box-shadow:0 16px 56px #00183438; font:14px/1.4 var(--ribbon-fonte) }
    dialog::backdrop { background:rgb(10 27 46 / 24%) }
    .linha-busca { display:flex; align-items:center; gap:12px; padding:10px 12px 10px 18px; border-bottom:1px solid var(--editor-border); color:var(--editor-muted) }
    .linha-busca:focus-within > svg { color:var(--editor-accent) }
    .linha-busca input { flex:1; min-width:0; padding:0; font:400 16px/24px var(--ribbon-fonte); color:var(--editor-text); background:transparent; border:0; outline:none; box-shadow:none }
    input::placeholder { color:var(--editor-muted) }
    .linha-busca button { display:grid; place-items:center; width:32px; height:32px }
    [role=listbox] { max-height:min(360px,55dvh); overflow:auto; padding:6px }
    [role=option] { display:grid; grid-template-columns:20px 1fr auto; gap:12px; align-items:center; width:100%; text-align:start; padding:10px 12px }
    [role=option] span { display:grid; place-items:center; color:var(--editor-muted) }
    strong { font-weight:550 }
    small { text-align:end; color:var(--editor-muted); font-size:12px }
    button:disabled { opacity:.62; cursor:default }
    p { margin:8px 18px 20px }
    footer { display:flex; gap:18px; padding:10px 18px; border-top:1px solid var(--editor-border); font-size:12px; color:var(--editor-muted) }
    kbd { display:inline-block; padding:0 4px; font:inherit; border:1px solid var(--editor-border); border-radius:4px; background:var(--editor-panel) }
    @media(max-width:480px) {
      [role=option] { grid-template-columns:20px 1fr; gap:2px 12px }
      [role=option] span { grid-row:span 2 }
      small { grid-column:2; text-align:start }
      footer { display:none }
    }
  }
</style>
