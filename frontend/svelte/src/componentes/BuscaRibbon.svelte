<script lang="ts">
  import { tick } from 'svelte';
  import { desenhoUnicoDoSimbolo, type SimboloRibbon } from '../../../src/ui/ribbon-icones.mts';

  export type EscopoBusca = 'tudo' | 'comandos' | 'titulos' | 'texto';
  export type ItemComando = {
    tipo: 'comando';
    chave: string;
    nome: string;
    aba: string;
    grupo: string;
    botao: HTMLButtonElement;
  };
  export type ItemDocumento = {
    tipo: 'titulo' | 'texto';
    chave: string;
    blocoId: string;
    nome: string;
    textoBusca: string;
    grupo: string;
    simbolo: SimboloRibbon;
  };
  export type ItemBusca = ItemComando | ItemDocumento;

  let {
    listar,
    listarDocumento,
    executar,
    irParaBloco,
  }: {
    listar: () => Array<{ nome: string; aba: string; grupo: string; botao: HTMLButtonElement }>;
    listarDocumento?: () => ItemDocumento[];
    executar: (item: { nome: string; aba: string; grupo: string; botao: HTMLButtonElement }) => void;
    irParaBloco?: (blocoId: string) => void;
  } = $props();

  let janela: HTMLDialogElement;
  let campo: HTMLInputElement;
  let lupa: HTMLButtonElement;
  let lista: HTMLElement;
  let comandos = $state.raw<ItemComando[]>([]);
  let documentos = $state.raw<ItemDocumento[]>([]);
  let escopo = $state<EscopoBusca>('tudo');
  let busca = $state('');
  let ativo = $state(-1);

  const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

  function trechoEncontrado(texto: string, termo: string): string {
    const limpo = texto.replace(/\s+/gu, ' ').trim();
    if (!limpo) return '';
    if (!termo || limpo.length <= 92) return limpo.length > 92 ? limpo.slice(0, 90) + '…' : limpo;
    const norm = normalizar(limpo);
    const pos = norm.indexOf(termo.split(/\s+/)[0] ?? '');
    if (pos < 0) return limpo.slice(0, 90) + '…';
    const ini = Math.max(0, pos - 28);
    const fim = Math.min(limpo.length, ini + 92);
    return `${ini > 0 ? '…' : ''}${limpo.slice(ini, fim)}${fim < limpo.length ? '…' : ''}`;
  }

  const resultados = $derived.by<ItemBusca[]>(() => {
    const termo = normalizar(busca);
    const palavras = termo ? termo.split(/\s+/) : [];
    const base: ItemBusca[] =
      escopo === 'comandos' ? comandos
      : escopo === 'titulos' ? documentos.filter(d => d.tipo === 'titulo')
      : escopo === 'texto' ? documentos.filter(d => d.tipo === 'texto')
      : [...documentos.filter(d => d.tipo === 'titulo'), ...comandos, ...documentos.filter(d => d.tipo === 'texto')];

    if (!termo) {
      return escopo === 'tudo' ? [...documentos.filter(d => d.tipo === 'titulo').slice(0, 8), ...comandos] : base;
    }

    const peso = (item: ItemBusca) => {
      const nome = normalizar(item.nome);
      if (nome === termo) return 0;
      if (nome.startsWith(termo)) return 1;
      if (nome.includes(termo)) return 2;
      return item.tipo === 'titulo' ? 3 : item.tipo === 'comando' ? 4 : 5;
    };

    return base.filter(item => {
      const texto = item.tipo === 'comando'
        ? normalizar([item.nome, item.aba, item.grupo].join(' '))
        : normalizar([item.nome, item.textoBusca, item.grupo].join(' '));
      return palavras.every(p => texto.includes(p));
    }).sort((a, b) => peso(a) - peso(b)).slice(0, 80);
  });

  function icone(no: HTMLSpanElement, item: ItemBusca) {
    no.replaceChildren();
    if (item.tipo === 'comando') {
      const svg = item.botao.querySelector('svg')?.cloneNode(true) as SVGElement | undefined;
      if (!svg) return;
      svg.setAttribute('width', '19');
      svg.setAttribute('height', '19');
      svg.setAttribute('fill', 'currentColor');
      no.append(svg);
      return;
    }
    no.innerHTML = `<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">${desenhoUnicoDoSimbolo(item.simbolo, `res-${item.blocoId}`)}</svg>`;
  }

  function itemDesabilitado(item: ItemBusca): boolean {
    return item.tipo === 'comando' && (item.botao.disabled || item.botao.hidden || !item.botao.isConnected);
  }

  function abrir() {
    comandos = listar().map((c, i) => ({ ...c, tipo: 'comando' as const, chave: `cmd-${i}-${c.aba}-${c.nome}` }));
    documentos = listarDocumento?.() ?? [];
    busca = '';
    ativo = -1;
    janela.showModal();
    campo.focus();
    lista.scrollTop = 0;
  }

  function atalho(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return;
    if (document.querySelector('dialog[open]') || !lupa.getClientRects().length) return;
    e.preventDefault();
    abrir();
  }

  function escolher(item: ItemBusca) {
    if (itemDesabilitado(item)) return;
    janela.close();
    if (item.tipo === 'comando') executar(item);
    else irParaBloco?.(item.blocoId);
  }

  function trocarEscopo(novo: EscopoBusca) {
    escopo = novo;
    ativo = busca.trim() ? resultados.findIndex(item => !itemDesabilitado(item)) : -1;
    lista.scrollTop = 0;
    campo.focus();
  }

  async function navegar(e: KeyboardEvent) {
    if (e.isComposing || !resultados.length) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      const alvo = ativo >= 0 ? resultados[ativo] : resultados.find(item => !itemDesabilitado(item));
      if (alvo) escolher(alvo);
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const passo = e.key === 'ArrowDown' ? 1 : -1;
    let indice = ativo < 0 && passo < 0 ? 0 : ativo;
    for (let i = 0; i < resultados.length; i++) {
      indice = (indice + passo + resultados.length) % resultados.length;
      if (!itemDesabilitado(resultados[indice])) break;
    }
    if (itemDesabilitado(resultados[indice])) return;
    ativo = indice;
    await tick();
    lista.children[ativo]?.scrollIntoView({ block: 'nearest' });
  }
</script>

<svelte:window onkeydown={atalho} />
<button bind:this={lupa} class="buscar-comandos" type="button" title="Buscar comandos, títulos ou texto (Ctrl+K)" aria-label="Buscar" aria-keyshortcuts="Control+k Meta+k" aria-haspopup="dialog" onmousedown={e => e.preventDefault()} onclick={abrir}>
  <svg class="buscar-icone" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>
  <span class="buscar-rotulo">Buscar</span>
</button>
<dialog bind:this={janela} aria-label="Buscar no documento e comandos" onclick={e => { if (e.target === janela) janela.close(); }}>
  <div class="linha-busca">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
    <input bind:this={campo} value={busca} oninput={e => {
        busca = e.currentTarget.value;
        ativo = busca.trim() ? resultados.findIndex(item => !itemDesabilitado(item)) : -1;
        lista.scrollTop = 0;
      }} onkeydown={navegar}
      placeholder={escopo === 'comandos' ? 'Buscar comandos…' : escopo === 'titulos' ? 'Buscar capítulos, seções e títulos…' : escopo === 'texto' ? 'Buscar texto, figuras, tabelas, equações…' : 'Buscar comandos, títulos ou texto do documento…'}
      aria-label="Buscar comandos, títulos ou texto" role="combobox" aria-expanded="true" aria-autocomplete="list"
      aria-controls="comandos-ribbon" aria-activedescendant={ativo >= 0 ? 'comando-' + ativo : undefined} />
    <button type="button" aria-label="Fechar busca" onclick={() => janela.close()} title="Fechar busca (Esc)">
      <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
    </button>
  </div>
  <div class="filtros-busca" role="tablist" aria-label="Filtrar busca">
    {#each [
      ['tudo', 'Tudo'],
      ['titulos', 'Títulos e seções'],
      ['texto', 'Texto e blocos'],
      ['comandos', 'Comandos'],
    ] as const as [id, rotulo] (id)}
      <button type="button" role="tab" aria-selected={escopo === id} onclick={() => trocarEscopo(id)}>{rotulo}</button>
    {/each}
  </div>
  <div bind:this={lista} id="comandos-ribbon" role="listbox" aria-label="Resultados da busca">
    {#each resultados as item, i (item.chave)}
      {@const desab = itemDesabilitado(item)}
      <button type="button" role="option" id={'comando-' + i} aria-selected={ativo === i} tabindex="-1"
        disabled={desab} title={item.tipo === 'comando' ? item.botao.title : item.nome} onclick={() => escolher(item)}>
        <span use:icone={item} aria-hidden="true"></span>
        <strong>{item.tipo === 'texto' ? trechoEncontrado(item.textoBusca || item.nome, normalizar(busca)) : item.nome}</strong>
        <small>{item.tipo === 'comando' ? `${item.aba}${item.grupo !== item.aba ? ' › ' + item.grupo : ''}` : item.grupo}</small>
      </button>
    {/each}
  </div>
  {#if !resultados.length}<p role="status">Nenhum resultado encontrado. Tente outro termo ou filtro.</p>{/if}
  <footer>
    <span>
      <kbd aria-label="Seta para cima"><svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5v-7M3 5.5 6 2.5l3 3"/></svg></kbd>
      <kbd aria-label="Seta para baixo"><svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2.5v7M3 6.5 6 9.5l3-3"/></svg></kbd>
      Navegar
    </span>
    <span><kbd>Enter</kbd> Abrir</span>
    <span><kbd>Esc</kbd> Fechar</span>
  </footer>
</dialog>

<style>
  @layer componentes {
    button { font:inherit; background:transparent; border:0; color:inherit; cursor:pointer; border-radius:6px }
    .buscar-comandos { box-sizing:border-box; padding:3px 10px; display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:28px; color:var(--editor-title-text,#242424); border:1px solid transparent; background:transparent; font:500 12px/1 var(--ribbon-fonte) }
    .buscar-icone { width:16px; height:16px; flex:none; display:block }
    .buscar-rotulo { display:inline }
    button:enabled:hover, button[aria-selected=true] { background:var(--editor-selected,#e7ecf2); color:var(--editor-text) }
    dialog { margin:10vh auto auto; width:min(580px,94vw); padding:0; background:var(--editor-ribbon,#fff); color:var(--editor-text,#24364b); border:1px solid var(--editor-border); border-radius:12px; box-shadow:0 16px 56px #00183438; font:14px/1.4 var(--ribbon-fonte) }
    dialog::backdrop { background:rgb(10 27 46 / 24%) }
    .linha-busca { display:flex; align-items:center; gap:12px; padding:10px 12px 10px 18px; border-bottom:1px solid var(--editor-border); color:var(--editor-muted) }
    .linha-busca:focus-within > svg { color:var(--editor-accent) }
    .linha-busca input { flex:1; min-width:0; padding:0; font:400 16px/24px var(--ribbon-fonte); color:var(--editor-text); background:transparent; border:0; outline:none; box-shadow:none }
    input::placeholder { color:var(--editor-muted) }
    .linha-busca button { display:grid; place-items:center; width:32px; height:32px; min-height:32px; padding:0; flex:none }
    .linha-busca button svg { display:block }
    .filtros-busca { display:flex; flex-wrap:wrap; gap:4px; padding:8px 14px; border-bottom:1px solid var(--editor-border); background:var(--editor-panel,#f6f8fb) }
    .filtros-busca button { padding:4px 10px; font-size:12px; font-weight:500; color:var(--editor-muted); border-radius:999px }
    .filtros-busca button[aria-selected=true] { background:var(--editor-accent,#1d57b8); color:var(--editor-on-accent,#fff); font-weight:600 }
    [role=listbox] { max-height:min(360px,52dvh); overflow:auto; padding:6px }
    [role=option] { display:grid; grid-template-columns:20px 1fr auto; gap:12px; align-items:center; width:100%; text-align:start; padding:9px 12px }
    [role=option] span { display:grid; place-items:center; color:var(--editor-muted) }
    strong { font-weight:550; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
    small { text-align:end; color:var(--editor-muted); font-size:12px; white-space:nowrap }
    button:disabled { opacity:.62; cursor:default }
    p { margin:8px 18px 20px }
    footer { display:flex; justify-content:center; align-items:center; gap:20px; padding:10px 18px; border-top:1px solid var(--editor-border); font-size:12px; color:var(--editor-muted) }
    footer span { display:inline-flex; align-items:center; gap:5px }
    kbd { display:inline-flex; align-items:center; justify-content:center; min-width:22px; height:22px; padding:0 5px; font:inherit; line-height:1; border:1px solid var(--editor-border); border-radius:4px; background:var(--editor-panel) }
    kbd svg { display:block }
    @media(max-width:480px) {
      [role=option] { grid-template-columns:20px 1fr; gap:2px 12px }
      [role=option] span { grid-row:span 2 }
      small { grid-column:2; text-align:start }
      footer { display:none }
    }
  }
</style>
