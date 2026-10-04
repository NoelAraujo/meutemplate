<script>
  import Modal from './Modal.svelte';
  import { authStore } from '../stores/authStore.svelte.js';
  import { MESES_ASSINATURA } from '../constants.js';

  let { aberto = false, onFechar, onAbrirCheckout, onAbrirAuth } = $props();

  let nomeEditado = $state('');

  /** Faixas dos números de demonstração do cartão de uso. */
  const USO = { projetos: [3, 12], armazenamento: [5, 45], exportacoes: [10, 50] };
  const sortear = ([min, max]) => Math.random() * (max - min) + min;
  const uso = {
    projetos: Math.floor(sortear(USO.projetos)),
    armazenamento: sortear(USO.armazenamento).toFixed(1),
    exportacoes: Math.floor(sortear(USO.exportacoes))
  };

  function abrirCheckout() {
    onFechar();
    onAbrirCheckout();
  }

  function abrirAuth() {
    onFechar();
    onAbrirAuth();
  }

  function salvarNome() {
    const nome = nomeEditado.trim();
    if (!nome) return;
    authStore.atualizarNome(nome);
  }

  function dataDeExpiracao() {
    const hoje = new Date();
    hoje.setMonth(hoje.getMonth() + MESES_ASSINATURA);
    return hoje.toLocaleDateString('pt-BR');
  }
</script>

<Modal
  {aberto}
  {onFechar}
  classes="modal-card--conta"
  etiqueta="MINHA CONTA"
  titulo={authStore.isLogado ? 'Perfil e Assinatura' : 'Entre na sua conta'}
  tituloId="titulo-conta"
>
  {#if authStore.isLogado}
    {@const u = authStore.usuario}
    <div class="perfil-header">
      <span class="avatar-editorial">{u.nome?.[0]?.toUpperCase() || '?'}</span>
      <div class="perfil-info">
        <span class="perfil-nome">{u.nome}</span>
        <span class="perfil-email">{u.email}</span>
      </div>
    </div>

    <div class="secao">
      <h4 class="secao-titulo">Nome de exibição</h4>
      <div class="editar-nome">
        <input
          type="text"
          bind:value={nomeEditado}
          placeholder={u.nome}
          onkeydown={(e) => e.key === 'Enter' && salvarNome()}
        />
        <button type="button" class="btn-secundario" onclick={salvarNome}>Atualizar</button>
      </div>
    </div>

    <div class="secao plano-secao" class:pro={authStore.isPro}>
      <div class="plano-cabecalho">
        <h4 class="secao-titulo">Plano atual</h4>
        <span class="plano-badge">{authStore.isPro ? 'PRO ⭐' : 'FREE'}</span>
      </div>
      <p class="plano-descricao">
        {#if authStore.isPro}
          Acesso total até <strong>{dataDeExpiracao()}</strong>. Compilação TeX remota, backup na nuvem e ficha catalográfica inclusos.
        {:else}
          Você está no plano gratuito: editor local, exportação e VOIP P2P sem custo.
        {/if}
      </p>
      <button type="button" class="btn-plano" onclick={abrirCheckout}>
        {authStore.isPro ? 'Gerenciar assinatura' : 'Fazer upgrade para Pro'}
      </button>
    </div>

    <div class="secao">
      <h4 class="secao-titulo">Uso da conta (simulação)</h4>
      <div class="uso-grid">
        <div class="uso-item">
          <span class="uso-valor">{uso.projetos}</span>
          <span class="uso-label">Projetos</span>
        </div>
        <div class="uso-item">
          <span class="uso-valor">{uso.armazenamento} MB</span>
          <span class="uso-label">Armazenamento</span>
        </div>
        <div class="uso-item">
          <span class="uso-valor">{uso.exportacoes}</span>
          <span class="uso-label">Exportações</span>
        </div>
      </div>
    </div>

    <div class="secao">
      <h4 class="secao-titulo">Segurança</h4>
      <button type="button" class="btn-perfil-sair" onclick={() => { authStore.logout(); onFechar(); }}>
        Sair da conta
      </button>
    </div>
  {:else}
    <div class="convite-anonimo">
      <p>
        O Artbook funciona <strong>sem cadastro</strong>: edição, salvamento local,
        exportação LaTeX e chamadas de voz P2P são gratuitos.
      </p>
      <p>
        Uma conta só é necessária para associação de notas fiscais, backup na nuvem
        e compilação TeX remota.
      </p>
    </div>

    <div class="acoes-anonimo">
      <button type="button" class="btn-primario" onclick={abrirCheckout}>Ver planos Pro</button>
      <button type="button" class="btn-secundario" onclick={abrirAuth}>Entrar na conta</button>
    </div>
  {/if}
</Modal>

<style>
  .perfil-header {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 20px;
  }
  .avatar-editorial {
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: var(--ui-acento);
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 22px;
    font-weight: 700;
    flex-shrink: 0;
  }
  .perfil-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .perfil-nome {
    font-size: 15px;
    font-weight: 700;
    color: var(--ui-texto);
  }
  .perfil-email {
    font-size: 12px;
    color: var(--ui-suave);
  }
  .secao {
    border-top: 1px solid var(--ui-linha);
    padding-top: 18px;
    margin-top: 18px;
  }
  .secao-titulo {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ui-suave);
    margin: 0 0 10px;
  }
  .editar-nome {
    display: flex;
    gap: 8px;
  }
  .editar-nome input {
    flex: 1;
    padding: 8px 10px;
    background: #ffffff;
    border: 1px solid var(--ui-linha-forte);
    border-radius: var(--ui-raio);
    font-size: 13px;
    color: var(--ui-texto);
    font-family: inherit;
  }
  .editar-nome input:focus {
    border-color: var(--ui-acento);
    outline: none;
  }
  .btn-secundario {
    background: var(--ui-acento-fraco);
    color: var(--ui-acento);
    border: none;
    padding: 8px 14px;
    border-radius: var(--ui-raio);
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
  }
  .plano-cabecalho {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
  }
  .plano-badge {
    background: var(--ui-linha);
    color: var(--ui-suave);
    font-size: 10px;
    font-weight: 700;
    padding: 3px 8px;
    border-radius: 4px;
  }
  .plano-secao.pro .plano-badge {
    background: var(--mustard);
    color: #fff;
  }
  .plano-descricao {
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--ui-texto);
    margin: 0 0 12px;
  }
  .btn-plano {
    width: 100%;
    background: var(--ui-acento);
    color: #ffffff;
    border: none;
    padding: 10px;
    border-radius: var(--ui-raio);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
  }
  .btn-plano:hover {
    filter: brightness(1.1);
  }
  .uso-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
  }
  .uso-item {
    background: var(--ui-painel-2);
    border: 1px solid var(--ui-linha);
    border-radius: var(--ui-raio);
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .uso-valor {
    font-size: 15px;
    font-weight: 800;
    color: var(--ui-texto);
  }
  .uso-label {
    font-size: 10px;
    color: var(--ui-suave);
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
  .btn-perfil-sair {
    width: 100%;
    background: transparent;
    border: 1px solid var(--ui-erro);
    color: var(--ui-erro);
    padding: 9px;
    border-radius: var(--ui-raio);
    font-size: 12.5px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
  }
  .btn-perfil-sair:hover {
    background: #fef2f2;
  }
  .convite-anonimo {
    font-size: 12.5px;
    line-height: 1.5;
    color: var(--ui-texto);
  }
  .convite-anonimo p {
    margin: 0 0 10px;
  }
  .acoes-anonimo {
    margin-top: 18px;
  }
  .btn-primario {
    width: 100%;
    background: var(--ui-acento);
    color: #fff;
    border: none;
    padding: 10px;
    border-radius: var(--ui-raio);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
  }
</style>
