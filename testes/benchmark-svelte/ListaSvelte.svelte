<script>
  import BlocoSvelte from './BlocoSvelte.svelte';

  let { blocos: blocosIniciais = [] } = $props();

  // Estado próprio, clonado da prop na montagem.
  let blocos = $state(blocosIniciais.map((b) => ({ ...b })));
  let termoBusca = $state('');

  export function setDados(novosBlocos) {
    blocos = novosBlocos.map((b) => ({ ...b }));
    termoBusca = '';
  }

  export function alternarBlocos(qtd = 500) {
    const limite = Math.min(qtd, blocos.length);
    for (let i = 0; i < limite; i++) {
      blocos[i] = { ...blocos[i], ativo: !blocos[i].ativo };
    }
  }

  export function editarBlocos(qtd = 500) {
    const limite = Math.min(qtd, blocos.length);
    for (let i = 0; i < limite; i++) {
      blocos[i] = {
        ...blocos[i],
        texto: blocos[i].texto + ' [modificado]',
        revisao: blocos[i].revisao + 1
      };
    }
  }

  export function setBusca(termo) {
    termoBusca = termo;
  }

  function alternarBloco(id) {
    const idx = blocos.findIndex((b) => b.id === id);
    if (idx !== -1) {
      blocos[idx] = { ...blocos[idx], ativo: !blocos[idx].ativo };
    }
  }

  function editarBloco(id) {
    const idx = blocos.findIndex((b) => b.id === id);
    if (idx !== -1) {
      blocos[idx] = {
        ...blocos[idx],
        texto: blocos[idx].texto + ' [modificado]',
        revisao: blocos[idx].revisao + 1
      };
    }
  }

  let blocosFiltrados = $derived(
    termoBusca.trim() === ''
      ? blocos
      : blocos.filter((b) =>
          b.texto.toLowerCase().includes(termoBusca.toLowerCase()) ||
          b.tipo.includes(termoBusca)
        )
  );

  let totalAtivos = $derived(blocos.filter((b) => b.ativo).length);
</script>

<div class="lista-container">
  <div class="stats-bar">
    <span>Total renderizado: {blocosFiltrados.length}</span>
    <span>Ativos: {totalAtivos}</span>
  </div>
  <div class="itens-scroll" data-testid="lista-scroll">
    {#each blocosFiltrados as b (b.id)}
      <BlocoSvelte bloco={b} onAlternar={alternarBloco} onEditar={editarBloco} />
    {/each}
  </div>
</div>

<style>
  .lista-container {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .stats-bar {
    font-size: 11px;
    font-weight: 600;
    color: #475569;
    padding: 6px 10px;
    background: #f1f5f9;
    border-radius: 4px;
    margin-bottom: 8px;
    display: flex;
    justify-content: space-between;
  }
  .itens-scroll {
    overflow-y: auto;
    max-height: 480px;
    padding-right: 4px;
  }
</style>
