<script>
  import { authStore } from '../stores/authStore.svelte.js';
  import { PLANO } from '../constants.js';

  let { aberto = false, onFechar, onAbrirCheckout, onAbrirAuth } = $props();

  let nomeEditado = $state('');
  let salvandoNome = $state(false);

  function abrirCheckout() {
    onFechar();
    onAbrirCheckout();
  }

  async function salvarNome() {
    if (!nomeEditado.trim()) return;
    salvandoNome = true;
    authStore.atualizarNome(nomeEditado.trim());
    salvandoNome = false;
  }

  function formatarData() {
    const hoje = new Date();
    hoje.setMonth(hoje.getMonth() + 6);
    return hoje.toLocaleDateString('pt-BR');
  }
</script>

{#if aberto}
  <div class="modal-backdrop" onclick={onFechar} role="presentation">
    <div
      class="modal-card"
      onclick={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-conta"
      tabindex="-1"
      onkeydown={(e) => e.key === 'Escape' && onFechar()}
    >
      <div class="modal-header">
        <div class="modal-titulo-box">
          <span class="badge-editorial">MINHA CONTA</span>
          <h3 id="titulo-conta">{authStore.isLogado ? 'Perfil e Assinatura' : 'Entre na sua conta'}</h3>
        </div>
        <button type="button" class="btn-fechar" onclick={onFechar}>×</button>
      </div>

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
            <button type="button" class="btn-secundario" onclick={salvarNome} disabled={salvandoNome}>
              {salvandoNome ? 'Salvando…' : 'Atualizar'}
            </button>
          </div>
        </div>

        <div class="secao plano-secao" class:pro={authStore.isPro}>
          <div class="plano-cabecalho">
            <h4 class="secao-titulo">Plano atual</h4>
            <span class="plano-badge">
              {authStore.isPro ? 'PRO ⭐' : 'FREE'}
            </span>
          </div>
          <p class="plano-descricao">
            {#if authStore.isPro}
              Acesso total até <strong>{formatarData()}</strong>. Compilação TeX remota, backup na nuvem e ficha catalográfica inclusos.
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
              <span class="uso-valor">{Math.floor(Math.random() * 12) + 3}</span>
              <span class="uso-label">Projetos</span>
            </div>
            <div class="uso-item">
              <span class="uso-valor">{(Math.random() * 45 + 5).toFixed(1)} MB</span>
              <span class="uso-label">Armazenamento</span>
            </div>
            <div class="uso-item">
              <span class="uso-valor">{Math.floor(Math.random() * 50) + 10}</span>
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
          <button type="button" class="btn-primario" onclick={() => { onFechar(); onAbrirCheckout(); }}>
            Ver planos Pro
          </button>
          <button type="button" class="btn-secundario" onclick={() => { onFechar(); onAbrirAuth(); }}>
            Entrar na conta
          </button>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(46, 43, 38, 0.45);
    backdrop-filter: blur(2px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }
  .modal-card {
    background: var(--ui-painel);
    border: 1px solid var(--ui-linha-forte);
    border-radius: 8px;
    width: 480px;
    max-height: 84vh;
    overflow-y: auto;
    padding: 24px;
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.18);
  }
  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 18px;
  }
  .badge-editorial {
    font-size: 9.5px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--mustard);
    display: block;
    margin-bottom: 3px;
  }
  .modal-titulo-box h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
    color: var(--ui-texto);
  }
  .btn-fechar {
    background: transparent;
    border: none;
    font-size: 20px;
    cursor: pointer;
    color: var(--ui-suave);
    line-height: 1;
  }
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
