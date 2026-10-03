<script>
  import { authStore } from '../stores/authStore.svelte.js';

  let { aberto = false, onFechar, onSucesso } = $props();

  let email = $state('');
  let senha = $state('');
  let nome = $state('');
  let modoCadastro = $state(false);

  async function submeter(e) {
    e.preventDefault();
    const ok = modoCadastro
      ? await authStore.registrar(email, senha, nome)
      : await authStore.login(email, senha);

    if (ok) {
      email = '';
      senha = '';
      nome = '';
      if (onSucesso) onSucesso();
      onFechar();
    }
  }
</script>

{#if aberto}
  <div class="modal-backdrop" onclick={onFechar} role="presentation">
    <div
      class="modal-card"
      onclick={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-auth"
      tabindex="-1"
      onkeydown={(e) => e.key === 'Escape' && onFechar()}
    >
      <div class="modal-header">
        <div class="modal-titulo-box">
          <span class="badge-editorial">CONTA & ASSINATURA</span>
          <h3 id="titulo-auth">{modoCadastro ? 'Criar Conta de Acesso' : 'Entrar na sua Conta'}</h3>
        </div>
        <button type="button" class="btn-fechar" onclick={onFechar}>×</button>
      </div>

      <p class="modal-sub">
        O uso básico do editor e chamadas de voz P2P permanecem 100% gratuitos sem conta. O login é utilizado para associar compras, notas fiscais e backup na nuvem.
      </p>

      <form onsubmit={submeter}>
        {#if authStore.erro}
          <div class="alerta-erro" role="alert">{authStore.erro}</div>
        {/if}

        {#if modoCadastro}
          <label class="campo">
            <span>Nome</span>
            <input type="text" bind:value={nome} placeholder="Seu nome" />
          </label>
        {/if}

        <label class="campo">
          <span>E-mail institucional ou pessoal</span>
          <input type="email" bind:value={email} required placeholder="aluno@universidade.br" />
        </label>

        <label class="campo">
          <span>Senha de acesso</span>
          <input type="password" bind:value={senha} required placeholder="••••••••" />
        </label>

        <div class="modal-acoes">
          <button type="button" class="btn-troca-modo" onclick={() => modoCadastro = !modoCadastro}>
            {modoCadastro ? 'Já tenho uma conta' : 'Não tem conta? Cadastre-se'}
          </button>
          <button type="submit" class="btn-submeter" disabled={authStore.carregando}>
            {authStore.carregando ? 'Aguarde...' : (modoCadastro ? 'Criar Conta' : 'Entrar')}
          </button>
        </div>
      </form>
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
    width: 440px;
    padding: 24px;
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.18);
  }
  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 12px;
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
  .modal-sub {
    font-size: 12px;
    color: var(--ui-suave);
    margin: 0 0 18px;
    line-height: 1.45;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .campo {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ui-suave);
  }
  input {
    padding: 8px 10px;
    background: #ffffff;
    border: 1px solid var(--ui-linha-forte);
    border-radius: var(--ui-raio);
    font-size: 13px;
    color: var(--ui-texto);
    font-family: inherit;
  }
  input:focus {
    border-color: var(--ui-acento);
    outline: none;
    box-shadow: 0 0 0 2px var(--ui-acento-fraco);
  }
  .alerta-erro {
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: var(--ui-erro);
    padding: 8px 12px;
    border-radius: 4px;
    font-size: 12px;
  }
  .modal-acoes {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 6px;
  }
  .btn-troca-modo {
    background: transparent;
    border: none;
    color: var(--ui-acento);
    font-size: 12px;
    cursor: pointer;
    text-decoration: underline;
    font-family: inherit;
  }
  .btn-submeter {
    background: var(--ui-acento);
    color: #ffffff;
    border: none;
    padding: 8px 18px;
    border-radius: var(--ui-raio);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
  }
  .btn-submeter:hover {
    filter: brightness(1.1);
  }
</style>
