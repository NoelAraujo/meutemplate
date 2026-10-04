<script>
  import Modal from './Modal.svelte';
  import { authStore } from '../stores/authStore.svelte.ts';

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

    if (!ok) return;
    email = '';
    senha = '';
    nome = '';
    onSucesso?.();
    onFechar();
  }

  function alternarModo() {
    modoCadastro = !modoCadastro;
  }
</script>

<Modal
  {aberto}
  {onFechar}
  classes="modal-card--auth"
  etiqueta="CONTA & ASSINATURA"
  titulo={modoCadastro ? 'Criar Conta de Acesso' : 'Entrar na sua Conta'}
  tituloId="titulo-auth"
>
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
      <button type="button" class="btn-troca-modo" onclick={alternarModo}>
        {modoCadastro ? 'Já tenho uma conta' : 'Não tem conta? Cadastre-se'}
      </button>
      <button type="submit" class="btn-submeter" disabled={authStore.carregando}>
        {authStore.carregando ? 'Aguarde...' : (modoCadastro ? 'Criar Conta' : 'Entrar')}
      </button>
    </div>
  </form>
</Modal>

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: 14px;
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
