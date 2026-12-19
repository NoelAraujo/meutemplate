<script lang="ts">
  import { tick } from 'svelte';
  import IconeArquivo from './IconeArquivo.svelte';
  import type { NoDoProjeto } from '../../../src/latex/arquivos.mts';

  interface Props {
    aoAbrir(caminho: string): void;
    /** Devolve a mensagem de erro, ou vazio quando deu certo. */
    aoCriar(tipo: 'arquivo' | 'pasta', caminho: string): string;
    aoMover(de: string, para: string): string;
    aoExcluir(no: NoDoProjeto): void;
    aoBaixar(caminho: string): void;
    aoBaixarTudo(): void;
    aoEnviar(pasta: string, arquivos: File[]): void;
    aoDefinirPrincipal(caminho: string): void;
  }
  let { aoAbrir, aoCriar, aoMover, aoExcluir, aoBaixar, aoBaixarTudo, aoEnviar, aoDefinirPrincipal }: Props = $props();

  let nos: NoDoProjeto[] = $state.raw([]);
  let aberto = $state('');
  let foco = $state('');
  let podeEnviar = $state(false);
  let abertas: Record<string, boolean> = $state({});
  let edicao: { modo: 'renomear' | 'arquivo' | 'pasta'; alvo: string; pasta: string; valor: string; erro: string } | null = $state(null);
  let menu: { no: NoDoProjeto | null; x: number; y: number } | null = $state(null);
  let pastaAlvo: string | null = $state(null);
  let raiz: HTMLElement;
  let seletor: HTMLInputElement;
  let arrastado = '';
  let pastaDoEnvio = '';

  const paiDe = (caminho: string): string => (caminho.includes('/') ? caminho.slice(0, caminho.lastIndexOf('/')) : '');
  const juntar = (pasta: string, nome: string): string => (pasta ? `${pasta}/${nome}` : nome);
  const visiveis = $derived.by(() => {
    const lista: NoDoProjeto[] = [];
    const andar = (itens: NoDoProjeto[]): void => {
      for (const no of itens) { lista.push(no); if (no.tipo === 'pasta' && abertas[no.caminho]) andar(no.filhos); }
    };
    andar(nos);
    return lista;
  });
  const noFoco = $derived(visiveis.find((no) => no.caminho === foco) ?? null);
  /** Onde entra um arquivo novo: na pasta marcada ou na pasta do arquivo marcado. */
  const pastaAtual = $derived(noFoco?.tipo === 'pasta' ? noFoco.caminho : paiDe(foco || aberto));

  function revelar(caminho: string): void {
    for (let pasta = paiDe(caminho); pasta; pasta = paiDe(pasta)) abertas[pasta] = true;
  }
  export function definir(novos: NoDoProjeto[], arquivo: string, envio: boolean): void {
    const total = (itens: NoDoProjeto[]): number => itens.reduce((soma, no) => soma + 1 + total(no.filhos), 0);
    // Projeto pequeno aparece inteiro, menos as imagens geradas; num grande, só o caminho até o arquivo aberto.
    if (!nos.length && total(novos) <= 16) for (const no of novos) if (no.tipo === 'pasta' && !no.fixo) abertas[no.caminho] = true;
    nos = novos;
    podeEnviar = envio;
    if (arquivo !== aberto) { aberto = arquivo; foco = arquivo; revelar(arquivo); }
  }
  export function fechar(): void { nos = []; abertas = {}; edicao = null; menu = null; }

  function ativar(no: NoDoProjeto): void {
    foco = no.caminho;
    if (no.tipo === 'pasta') abertas[no.caminho] = !abertas[no.caminho];
    else aoAbrir(no.caminho);
  }
  async function editar(modo: 'renomear' | 'arquivo' | 'pasta', pasta: string, no?: NoDoProjeto): Promise<void> {
    menu = null;
    if (pasta) { revelar(`${pasta}/x`); }
    edicao = { modo, alvo: no?.caminho ?? '', pasta, valor: no?.nome ?? '', erro: '' };
    await tick();
    const campo = raiz.querySelector<HTMLInputElement>('.arq-edicao input');
    campo?.focus();
    campo?.setSelectionRange(0, no?.tipo === 'arquivo' && no.nome.includes('.') ? no.nome.lastIndexOf('.') : campo.value.length);
  }
  function concluir(): void {
    if (!edicao) return;
    const nome = edicao.valor.trim();
    const caminho = juntar(edicao.pasta, nome);
    if (!nome || caminho === edicao.alvo) { edicao = null; return; }
    const erro = edicao.modo === 'renomear' ? aoMover(edicao.alvo, caminho) : aoCriar(edicao.modo, caminho);
    if (erro) { edicao.erro = erro; return; }
    if (abertas[edicao.alvo]) abertas[caminho] = true;
    foco = caminho;
    edicao = null;
  }
  function teclaDoNome(evento: KeyboardEvent): void {
    evento.stopPropagation();
    if (evento.key === 'Enter') { evento.preventDefault(); concluir(); }
    if (evento.key === 'Escape') { evento.preventDefault(); edicao = null; focarLinha(); }
  }
  async function focarLinha(): Promise<void> {
    await tick();
    raiz.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]')?.focus();
  }
  function tecla(evento: KeyboardEvent): void {
    const i = visiveis.findIndex((no) => no.caminho === foco);
    const no = visiveis[i];
    const ir = (alvo: NoDoProjeto | undefined): void => { if (alvo) { foco = alvo.caminho; void focarLinha(); } };
    const acoes: Record<string, () => void> = {
      ArrowDown: () => ir(visiveis[i + 1]),
      ArrowUp: () => ir(visiveis[Math.max(0, i - 1)]),
      ArrowRight: () => { if (no?.tipo === 'pasta') { if (abertas[no.caminho]) ir(no.filhos[0]); else abertas[no.caminho] = true; } },
      ArrowLeft: () => {
        if (no?.tipo === 'pasta' && abertas[no.caminho]) abertas[no.caminho] = false;
        else ir(visiveis.find((item) => item.caminho === paiDe(foco)));
      },
      Enter: () => { if (no) ativar(no); },
      ' ': () => { if (no) ativar(no); },
      F2: () => { if (no && !no.fixo) void editar('renomear', paiDe(no.caminho), no); },
      Delete: () => { if (no && !no.fixo) aoExcluir(no); },
    };
    const acao = acoes[evento.key];
    if (!acao || evento.ctrlKey || evento.metaKey || evento.altKey) return;
    evento.preventDefault();
    acao();
  }
  async function abrirMenu(evento: MouseEvent, no: NoDoProjeto | null): Promise<void> {
    evento.preventDefault();
    evento.stopPropagation();
    if (no) foco = no.caminho;
    menu = { no, x: evento.clientX, y: evento.clientY };
    await tick();
    const caixa = raiz.querySelector<HTMLElement>('.arq-menu');
    if (!caixa || !menu) return;
    const { width, height } = caixa.getBoundingClientRect();
    menu = { ...menu, x: Math.min(menu.x, innerWidth - width - 8), y: Math.min(menu.y, innerHeight - height - 8) };
    caixa.querySelector('button')?.focus();
  }
  function teclaDoMenu(evento: KeyboardEvent): void {
    const itens = [...(evento.currentTarget as HTMLElement).querySelectorAll('button')];
    const i = itens.indexOf(document.activeElement as HTMLButtonElement);
    if (evento.key === 'Escape') { menu = null; void focarLinha(); }
    else if (evento.key === 'ArrowDown') itens[(i + 1) % itens.length].focus();
    else if (evento.key === 'ArrowUp') itens[(i - 1 + itens.length) % itens.length].focus();
    else return;
    evento.preventDefault();
    evento.stopPropagation();
  }
  function escolher(pasta: string): void { menu = null; pastaDoEnvio = pasta; seletor.click(); }
  function soltar(evento: DragEvent, pasta: string): void {
    evento.preventDefault();
    evento.stopPropagation();
    pastaAlvo = null;
    const arquivos = [...(evento.dataTransfer?.files ?? [])];
    if (arquivos.length) { if (podeEnviar) aoEnviar(pasta, arquivos); return; }
    if (!arrastado || paiDe(arrastado) === pasta || pasta === arrastado || pasta.startsWith(`${arrastado}/`)) return;
    aoMover(arrastado, juntar(pasta, arrastado.slice(arrastado.lastIndexOf('/') + 1)));
    arrastado = '';
  }
  function sobrevoar(evento: DragEvent, pasta: string): void {
    evento.preventDefault();
    evento.stopPropagation();
    pastaAlvo = pasta;
  }
</script>

<svelte:window onpointerdown={(evento) => { if (menu && !(evento.target as Element).closest?.('.arq-menu')) menu = null; }} onblur={() => { menu = null; }} />

{#snippet campo(nivel: number, recuo: number)}
  {#if edicao}
    <div class="arq-edicao" style:padding-left="{nivel * 14 + 6 + recuo}px">
      <input type="text" bind:value={edicao.valor} onkeydown={teclaDoNome} onblur={() => { if (edicao && !edicao.erro) concluir(); else edicao = null; }}
        aria-label={edicao.modo === 'renomear' ? 'Novo nome' : edicao.modo === 'pasta' ? 'Nome da pasta' : 'Nome do arquivo'}
        placeholder={edicao.modo === 'arquivo' ? 'nome.tex' : edicao.modo === 'pasta' ? 'pasta' : ''} aria-invalid={!!edicao.erro} spellcheck="false" />
      {#if edicao.erro}<p role="alert">{edicao.erro}</p>{/if}
    </div>
  {/if}
{/snippet}

{#snippet ramo(itens: NoDoProjeto[], nivel: number, pasta: string)}
  <!-- Sem pastas na raiz não há seta para alinhar: o espaço dela sai. -->
  {@const seta = nivel > 0 || itens.some((no) => no.tipo === 'pasta')}
  {#if edicao && edicao.modo !== 'renomear' && edicao.pasta === pasta}{@render campo(nivel, seta ? 19 : 0)}{/if}
  {#each itens as no (no.caminho)}
    {#if edicao?.modo === 'renomear' && edicao.alvo === no.caminho}{@render campo(nivel, seta ? 19 : 0)}
    {:else}
      <div class="arq-linha" role="treeitem" tabindex={foco === no.caminho || (!noFoco && no === visiveis[0]) ? 0 : -1}
        aria-level={nivel + 1} aria-selected={no.caminho === aberto} aria-expanded={no.tipo === 'pasta' ? !!abertas[no.caminho] : undefined}
        data-caminho={no.caminho} data-alvo={pastaAlvo !== null && no.tipo === 'pasta' && pastaAlvo === no.caminho ? 'sim' : undefined}
        title={no.principal ? `${no.caminho} · documento principal` : no.caminho} style:padding-left="{nivel * 14 + 6}px"
        draggable={!no.fixo} onclick={() => ativar(no)} onkeydown={tecla} oncontextmenu={(e) => abrirMenu(e, no)}
        ondragstart={(e) => { arrastado = no.caminho; e.dataTransfer?.setData('text/plain', no.caminho); }}
        ondragover={(e) => sobrevoar(e, no.tipo === 'pasta' ? no.caminho : pasta)} ondrop={(e) => soltar(e, no.tipo === 'pasta' ? no.caminho : pasta)}>
        {#if seta}<span class="arq-seta" aria-hidden="true">{#if no.tipo === 'pasta'}<svg viewBox="0 0 16 16"><path d={abertas[no.caminho] ? 'm4 6 4 4 4-4' : 'm6 4 4 4-4 4'} /></svg>{/if}</span>{/if}
        <IconeArquivo classe={no.tipo === 'pasta' ? 'pasta' : no.classe} />
        <span class="arq-nome">{no.nome}</span>
        <button type="button" class="arq-mais" tabindex="-1" aria-label="Ações de {no.nome}" onclick={(e) => abrirMenu(e, no)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.500 8h.01M8 8h.01M12.500 8h.01" /></svg></button>
      </div>
    {/if}
    {#if no.tipo === 'pasta' && abertas[no.caminho]}{@render ramo(no.filhos, nivel + 1, no.caminho)}{/if}
  {/each}
{/snippet}

<div class="arq-arvore" bind:this={raiz}>
  <div class="arq-topo">
    <span title="Arquivos">Arquivos</span>
    <button type="button" title="Novo arquivo" aria-label="Novo arquivo" onclick={() => editar('arquivo', pastaAtual)}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.500 8V4.500l-3-3h-6v13H7M9.500 1.500v3h3M11.500 10v5M9 12.500h5" /></svg></button>
    <button type="button" title="Nova pasta" aria-label="Nova pasta" onclick={() => editar('pasta', pastaAtual)}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 12.500H1.500v-9h4.200l1.600 1.800h7.200V8M12.500 10v5M10 12.500h5" /></svg></button>
    {#if podeEnviar}
      <button type="button" title="Enviar arquivos" aria-label="Enviar arquivos" onclick={() => escolher(pastaAtual)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 11V2.500M4.500 6 8 2.500 11.500 6M2.500 10.500v3h11v-3" /></svg></button>
    {/if}
    <button type="button" title="Baixar o projeto (.zip)" aria-label="Baixar o projeto (.zip)" onclick={() => aoBaixarTudo()}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.500V11M4.500 7.500 8 11l3.500-3.500M2.500 10.500v3h11v-3" /></svg></button>
    <input type="file" multiple hidden bind:this={seletor} onchange={() => { const lista = [...(seletor.files ?? [])]; seletor.value = ''; if (lista.length) aoEnviar(pastaDoEnvio, lista); }} />
  </div>
  <div class="arq-lista" role="tree" aria-label="Arquivos do projeto" tabindex="-1" data-alvo={pastaAlvo === '' ? 'sim' : undefined}
    ondragover={(e) => sobrevoar(e, '')} ondragleave={() => { pastaAlvo = null; }} ondrop={(e) => soltar(e, '')}>
    {@render ramo(nos, 0, '')}
  </div>
  {#if menu}
    {@const no = menu.no}
    {@const pasta = no?.tipo === 'pasta' ? no.caminho : paiDe(no?.caminho ?? '')}
    <div class="arq-menu" role="menu" tabindex="-1" style:left="{menu.x}px" style:top="{menu.y}px" onkeydown={teclaDoMenu}>
      {#if no && !no.fixo}
        <button type="button" role="menuitem" onclick={() => editar('renomear', paiDe(no.caminho), no)}>Renomear</button>
        <button type="button" role="menuitem" onclick={() => { menu = null; aoExcluir(no); }}>Excluir</button>
      {/if}
      {#if no?.tipo === 'arquivo'}
        <button type="button" role="menuitem" onclick={() => { menu = null; aoBaixar(no.caminho); }}>Baixar</button>
        {#if podeEnviar && no.classe === 'tex' && !no.principal}
          <button type="button" role="menuitem" onclick={() => { menu = null; aoDefinirPrincipal(no.caminho); }}>Definir como principal</button>
        {/if}
      {:else}
        <button type="button" role="menuitem" onclick={() => editar('arquivo', pasta)}>Novo arquivo</button>
        <button type="button" role="menuitem" onclick={() => editar('pasta', pasta)}>Nova pasta</button>
        {#if podeEnviar}<button type="button" role="menuitem" onclick={() => escolher(pasta)}>Enviar arquivos</button>{/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  @layer componentes {
    .arq-arvore { display: flex; flex-direction: column; flex: 1 1 0; min-height: 0; font: 13px/1.4 "Hanken Grotesk", system-ui, sans-serif; }
    .arq-topo { display: flex; align-items: center; gap: 2px; padding: 6px 6px 6px 12px; }
    .arq-topo span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 650; }
    .arq-topo button { flex: none; display: grid; place-items: center; width: 26px; height: 26px; padding: 0; border: 0; border-radius: 5px; background: transparent; color: var(--editor-muted, #75685f); cursor: pointer; }
    .arq-topo button:hover, .arq-topo button:focus-visible { background: var(--editor-selected); color: var(--editor-text); }
    svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.3; stroke-linecap: round; stroke-linejoin: round; }
    .arq-lista { flex: 1; min-height: 0; overflow: auto; padding: 0 6px 12px; outline: none; }
    .arq-linha { display: flex; align-items: center; gap: 5px; height: 28px; padding-right: 2px; border-radius: 5px; cursor: pointer; user-select: none; }
    .arq-linha:hover { background: color-mix(in srgb, var(--editor-text, #241c19) 7%, transparent); }
    .arq-linha[aria-selected="true"] { background: var(--editor-selected); font-weight: 600; }
    .arq-linha:focus-visible { outline: 2px solid var(--editor-accent, #5267d8); outline-offset: -2px; }
    .arq-linha[data-alvo], .arq-lista[data-alvo] { box-shadow: inset 0 0 0 2px var(--editor-accent, #5267d8); }
    .arq-seta { display: grid; place-items: center; flex: 0 0 14px; color: var(--editor-muted, #75685f); }
    .arq-seta svg { width: 12px; height: 12px; stroke-width: 1.8; }
    .arq-nome { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .arq-mais { flex: none; display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 5px; background: transparent; color: var(--editor-muted, #75685f); cursor: pointer; opacity: 0; }
    .arq-mais svg { stroke-width: 2.4; }
    .arq-linha:hover .arq-mais, .arq-linha:focus-within .arq-mais, .arq-mais:focus-visible { opacity: 1; }
    .arq-mais:hover { background: color-mix(in srgb, var(--editor-text, #241c19) 10%, transparent); }
    .arq-edicao { padding: 2px 4px 2px 0; }
    .arq-edicao input { width: 100%; box-sizing: border-box; height: 25px; padding: 2px 6px; border: 1px solid var(--editor-accent, #5267d8); border-radius: 4px; background: var(--editor-panel, #fff); color: var(--editor-text); font: inherit; }
    .arq-edicao p { margin: 3px 0; font-size: 12px; color: var(--editor-danger, #b3261e); }
    .arq-menu { position: fixed; z-index: 400; min-width: 176px; padding: 4px; border: 1px solid var(--editor-border, #e4ddd6); border-radius: 7px; background: var(--editor-panel, #fff); box-shadow: 0 6px 24px rgb(22 32 52 / 14%); }
    .arq-menu button { display: block; width: 100%; padding: 6px 10px; border: 0; border-radius: 5px; background: transparent; color: var(--editor-text); font: inherit; text-align: left; cursor: pointer; }
    .arq-menu button:hover, .arq-menu button:focus-visible { background: var(--editor-selected); outline: none; }
    @media (hover: none) { .arq-mais { opacity: 1; } }
  }
</style>
