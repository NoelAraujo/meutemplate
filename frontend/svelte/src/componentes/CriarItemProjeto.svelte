<script lang="ts">
  import { onMount } from 'svelte';
  import type { NoDoProjeto } from '../../../src/latex/arquivos.mts';

  interface Props {
    tipo: 'arquivo' | 'pasta';
    destino: string;
    nos: NoDoProjeto[];
    aoCriar(caminho: string): string;
    aoFechar(): void;
  }

  let { tipo, destino, nos, aoCriar, aoFechar }: Props = $props();
  let dialogo: HTMLDialogElement;
  let campo: HTMLInputElement;
  let nome = $state('');
  let pasta = $state('');
  let erro = $state('');
  const arquivo = $derived(tipo === 'arquivo');

  function listarPastas(itens: NoDoProjeto[]): string[] {
    return itens.flatMap((no) => no.tipo === 'pasta' ? [no.caminho, ...listarPastas(no.filhos)] : []);
  }
  const pastas = $derived(listarPastas(nos));

  onMount(() => {
    pasta = pastas.includes(destino) ? destino : '';
    dialogo.showModal();
    campo.focus();
  });

  function criar(evento: SubmitEvent): void {
    evento.preventDefault();
    const valor = nome.trim();
    if (!valor || valor === '.' || valor === '..' || /[\\/]/u.test(valor)) {
      erro = 'Digite apenas o nome e escolha a pasta em Destino.';
    } else if (pasta && !pastas.includes(pasta)) {
      erro = 'A pasta de destino mudou. Selecione outra pasta.';
    } else {
      const item = arquivo && !valor.includes('.') ? valor + '.tex' : valor;
      erro = aoCriar(pasta ? pasta + '/' + item : item);
    }
    if (erro) campo.focus();
    else dialogo.close();
  }
</script>

<dialog bind:this={dialogo} aria-labelledby="titulo-criar-item" onclose={aoFechar}>
  <form onsubmit={criar}>
    <header>
      <h2 id="titulo-criar-item">{arquivo ? 'Novo arquivo' : 'Nova pasta'}</h2>
      <button type="button" class="fechar" aria-label="Fechar" onclick={() => dialogo.close()}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13" /></svg>
      </button>
    </header>
    <div class="campos">
      <label>
        {arquivo ? 'Nome do arquivo' : 'Nome da pasta'}
        <input bind:this={campo} bind:value={nome} oninput={() => erro = ''} autocomplete="off"
          spellcheck="false" required aria-invalid={!!erro} aria-describedby={erro ? 'erro-criar-item' : undefined} />
      </label>
      {#if erro}<p id="erro-criar-item" role="alert">{erro}</p>{/if}
      <label>
        Destino
        <select bind:value={pasta} onchange={() => erro = ''} title={pasta || 'Raiz do projeto'}>
          <option value="">Raiz do projeto</option>
          {#each pastas as caminho (caminho)}
            <option value={caminho}>/{caminho}</option>
          {/each}
        </select>
      </label>
    </div>
    <footer>
      <button type="button" onclick={() => dialogo.close()}>Cancelar</button>
      <button type="submit" class="criar">Criar</button>
    </footer>
  </form>
</dialog>

<style>
  @layer componentes {
    dialog {
      box-sizing: border-box; width: min(608px, calc(100vw - 32px)); max-height: calc(100dvh - 32px);
      padding: 0; margin: auto; border: 1px solid var(--editor-border); border-radius: 6px;
      background: var(--editor-panel); color: var(--editor-text); box-shadow: 0 12px 44px #0003;
      font: 15px/1.4 "Hanken Grotesk", system-ui, sans-serif;
    }
    dialog::backdrop { background: rgb(28 39 58 / 48%); }
    header, footer { display: flex; align-items: center; padding: 15px 18px; gap: 10px; }
    header { justify-content: space-between; border-bottom: 1px solid var(--editor-border); }
    h2 { margin: 0; font: 550 21px/1.25 "Hanken Grotesk", system-ui, sans-serif; color: inherit; }
    .campos { display: grid; gap: 16px; padding: 20px 18px 24px; }
    label { display: grid; gap: 5px; min-width: 0; font-size: 14px; font-weight: 600; }
    input, select {
      width: 100%; min-width: 0; box-sizing: border-box; padding: 7px 10px; min-height: 38px;
      border: 1px solid color-mix(in srgb, var(--editor-text) 30%, var(--editor-border));
      border-radius: 4px; background: var(--editor-panel); color: inherit; font: inherit; font-weight: 400;
    }
    input:focus, select:focus, button:focus-visible { outline: 2px solid color-mix(in srgb, var(--editor-accent) 75%, var(--editor-text)); outline-offset: 1px; }
    p { margin: -9px 0 0; color: var(--editor-text); font-size: 14px; }
    footer { justify-content: flex-end; border-top: 1px solid var(--editor-border); }
    button { border: 1px solid var(--editor-muted); border-radius: 30px; padding: 7px 16px; background: transparent; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
    button:hover { background: color-mix(in srgb, var(--editor-text) 9%, transparent); }
    .fechar { display: grid; place-items: center; padding: 8px; border: 0; }
    svg { width: 16px; height: 16px; stroke: currentColor; stroke-width: 1.5; }
    .criar { background: #087d43; border-color: transparent; color: white; }
    .criar:hover { background: #066835; }
  }
</style>
