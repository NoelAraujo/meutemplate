<script>
  import Modal from './Modal.svelte';
  import { docStore } from '../stores/documentoStore.svelte.ts';
  import { projetoService } from '../services/projetoService.ts';
  import { obterMotor } from '../motor/motorReal.ts';
  import { CONFIG } from '../services/config.ts';

  let { aberto = false, onFechar } = $props();

  let termoBusca = $state('');
  let novoNome = $state('');
  let projetos = $state([]);
  let carregando = $state(false);

  let projetosFiltrados = $derived(
    termoBusca.trim() === ''
      ? projetos
      : projetos.filter((p) => p.nome.toLowerCase().includes(termoBusca.toLowerCase()))
  );

  $effect(() => {
    if (aberto && projetos.length === 0) carregarLista();
  });

  async function carregarLista() {
    carregando = true;
    try {
      projetos = await projetoService.listar();
    } finally {
      carregando = false;
    }
  }

  async function criarProjeto() {
    const nome = novoNome.trim();
    if (!nome) return;
    const projeto = await projetoService.criar(nome, await ndjsonDoDocumento());
    projetos = [projeto, ...projetos];
    docStore.nomeProjeto = projeto.nome;
    docStore.projetoAtivoId = projeto.id;
    docStore.projetoRevisao = projeto.revisao || null;
    novoNome = '';
  }

  /** NDJSON do documento real; no mock não há backend, então vai nulo. */
  async function ndjsonDoDocumento() {
    if (CONFIG.USE_MOCK_BACKEND !== false) return null;
    const motor = await obterMotor();
    // Se o motor ainda não foi montado, semeia o doc a partir da UI;
    // se já tem documento carregado, grava exatamente o que está nele.
    if (motor.documento().blocks.length === 0) {
      motor.inicializar(docStore.blocos);
    }
    return motor.serializarNDJSON();
  }

  async function abrirProjeto(projeto) {
    await docStore.carregarProjeto(projeto.id);
    onFechar();
  }

  async function excluirProjeto(id) {
    await projetoService.excluir(id);
    projetos = projetos.filter((p) => p.id !== id);
  }
</script>

<Modal
  {aberto}
  {onFechar}
  classes="modal-card--projetos"
  etiqueta="PERSISTÊNCIA EM DISCO"
  titulo="Projetos Salvos"
  tituloId="titulo-projetos"
>
  <div class="criar-bar">
    <input
      type="text"
      bind:value={novoNome}
      placeholder="Nome do novo projeto…"
      onkeydown={(e) => e.key === 'Enter' && criarProjeto()}
    />
    <button type="button" class="btn-criar" onclick={criarProjeto}>Criar Projeto</button>
  </div>

  <div class="busca-bar">
    <input type="text" bind:value={termoBusca} placeholder="🔍 Buscar projeto por nome…" />
  </div>

  {#if carregando}
    <p class="carregando">Carregando projetos…</p>
  {:else}
    <div class="lista-projetos" role="list">
      {#each projetosFiltrados as p (p.id)}
        <div class="projeto-item" role="listitem">
          <button type="button" class="projeto-conteudo" onclick={() => abrirProjeto(p)}>
            <span class="proj-nome">{p.nome}</span>
            <span class="proj-meta">{p.modificado} · {p.blocos} blocos salvos</span>
          </button>
          <button
            type="button"
            class="btn-excluir"
            title="Excluir projeto"
            onclick={() => excluirProjeto(p.id)}
          >×</button>
        </div>
      {:else}
        <p class="nenhum-proj">Nenhum projeto encontrado.</p>
      {/each}
    </div>
  {/if}
</Modal>

<style>
  @layer componentes {

  .criar-bar {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
  }
  .criar-bar input {
    flex: 1;
    padding: 7px 10px;
    background: #ffffff;
    border: 1px solid var(--ui-linha-forte);
    border-radius: var(--ui-raio);
    font-size: 13px;
    color: var(--ui-texto);
    font-family: inherit;
  }
  .criar-bar input:focus {
    border-color: var(--ui-acento);
    outline: none;
  }
  .btn-criar {
    background: var(--ui-acento);
    color: #ffffff;
    border: none;
    padding: 7px 14px;
    border-radius: var(--ui-raio);
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
  }
  .btn-criar:hover {
    filter: brightness(1.1);
  }
  .busca-bar input {
    width: 100%;
    box-sizing: border-box;
    padding: 7px 10px;
    border: 1px solid var(--ui-linha);
    background: var(--ui-painel-2);
    border-radius: var(--ui-raio);
    font-size: 12.5px;
    color: var(--ui-texto);
    margin-bottom: 12px;
    font-family: inherit;
  }
  .busca-bar input:focus {
    background: #ffffff;
    border-color: var(--ui-acento);
    outline: none;
  }
  .carregando {
    text-align: center;
    font-size: 12.5px;
    color: var(--ui-suave);
    margin: 24px 0;
  }
  .lista-projetos {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .projeto-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    border: 1px solid var(--ui-linha);
    border-radius: var(--ui-raio);
    background: var(--ui-painel-2);
    transition: all 0.15s;
    overflow: hidden;
  }
  .projeto-item:hover {
    border-color: var(--ui-acento);
    background: var(--ui-acento-fraco);
  }
  .projeto-conteudo {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 12px;
    background: transparent;
    border: none;
    cursor: pointer;
    text-align: left;
    font-family: inherit;
    font-size: 13px;
    color: var(--ui-texto);
  }
  .proj-nome {
    font-size: 13px;
    font-weight: 600;
    color: var(--ui-texto);
  }
  .proj-meta {
    font-size: 11px;
    color: var(--ui-suave);
  }
  .btn-excluir {
    background: transparent;
    border: none;
    cursor: pointer;
    color: var(--ui-suave);
    font-size: 16px;
    line-height: 1;
  }
  .btn-excluir:hover {
    color: var(--ui-erro);
  }
  .nenhum-proj {
    text-align: center;
    font-size: 12.5px;
    color: var(--ui-suave);
    margin: 24px 0;
  }
  }
</style>
