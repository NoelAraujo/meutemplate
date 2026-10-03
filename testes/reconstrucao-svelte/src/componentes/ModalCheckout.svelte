<script>
  import { authStore } from '../stores/authStore.svelte.js';
  import { paymentService } from '../services/paymentService.js';
  import { PLANO, METODO_PAGAMENTO } from '../constants.js';

  let { aberto = false, onFechar, onPrecisaLogin } = $props();

  let planoSelecionado = $state(PLANO.TCC_PASS);
  let metodoPagamento = $state(METODO_PAGAMENTO.PIX);
  let processando = $state(false);
  let erro = $state('');
  let sucesso = $state(false);

  async function concluirPagamento() {
    erro = '';

    if (!authStore.isLogado) {
      onPrecisaLogin();
      return;
    }

    processando = true;
    try {
      await paymentService.iniciarCheckout(planoSelecionado, metodoPagamento);
      await paymentService.confirmarPagamento(planoSelecionado);
      sucesso = true;
      setTimeout(() => {
        sucesso = false;
        onFechar();
      }, 1500);
    } catch (err) {
      erro = err.message || 'Erro ao processar pagamento';
    } finally {
      processando = false;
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
      aria-labelledby="titulo-checkout"
      tabindex="-1"
      onkeydown={(e) => e.key === 'Escape' && onFechar()}
    >
      <div class="modal-header">
        <div class="modal-titulo-box">
          <span class="badge-editorial">CONVENIÊNCIA DE SERVIDOR</span>
          <h3 id="titulo-checkout">Assinatura & Recursos Pro</h3>
        </div>
        <button type="button" class="btn-fechar" onclick={onFechar}>×</button>
      </div>

      {#if sucesso}
        <div class="sucesso-box">
          <div class="icone-sucesso">🎉</div>
          <h4>Pagamento Confirmado com Sucesso!</h4>
          <p>Sua conta agora tem acesso total aos recursos Pro, compilação TeX Live e backup na nuvem.</p>
        </div>
      {:else}
        {#if !authStore.isLogado}
          <div class="aviso-login">
            <span>ℹ️ Identificação necessária para a emissão da licença / nota fiscal.</span>
            <button type="button" class="btn-aviso-login" onclick={onPrecisaLogin}>Entrar / Cadastrar</button>
          </div>
        {/if}

        {#if erro}
          <div class="alerta-erro" role="alert">{erro}</div>
        {/if}

        <div class="planos-grid">
          <button
            type="button"
            class="plano-card"
            class:selecionado={planoSelecionado === PLANO.TCC_PASS}
            onclick={() => planoSelecionado = PLANO.TCC_PASS}
            aria-pressed={planoSelecionado === PLANO.TCC_PASS}
          >
            <span class="plano-badge">Mais Escolhido</span>
            <h4>TCC Pass (6 Meses)</h4>
            <div class="preco">R$ 69 <span>/ parcela única</span></div>
            <ul>
              <li>✓ Compilação TeX Live remota</li>
              <li>✓ Backup na nuvem multi-device</li>
              <li>✓ Ficha catalográfica oficial ABNT</li>
            </ul>
          </button>

          <button
            type="button"
            class="plano-card"
            class:selecionado={planoSelecionado === PLANO.PRO_MENSAL}
            onclick={() => planoSelecionado = PLANO.PRO_MENSAL}
            aria-pressed={planoSelecionado === PLANO.PRO_MENSAL}
          >
            <h4>Pro Mensal</h4>
            <div class="preco">R$ 29 <span>/ mês</span></div>
            <ul>
              <li>✓ Cobrança mensal sem fidelidade</li>
              <li>✓ Cancelamento com 1 clique</li>
              <li>✓ Suporte acadêmico prioritário</li>
            </ul>
          </button>
        </div>

        <div class="metodos-pagamento">
          <span class="metodo-label">Forma de Pagamento:</span>
          <div class="opcoes-pagamento">
            <button
              type="button"
              class:ativo={metodoPagamento === METODO_PAGAMENTO.PIX}
              onclick={() => metodoPagamento = METODO_PAGAMENTO.PIX}
              aria-pressed={metodoPagamento === METODO_PAGAMENTO.PIX}
            >⚡ Pix Instantâneo</button>
            <button
              type="button"
              class:ativo={metodoPagamento === METODO_PAGAMENTO.CARTAO}
              onclick={() => metodoPagamento = METODO_PAGAMENTO.CARTAO}
              aria-pressed={metodoPagamento === METODO_PAGAMENTO.CARTAO}
            >💳 Cartão de Crédito</button>
          </div>
        </div>

        <div class="checkout-footer">
          <button
            type="button"
            class="btn-checkout"
            disabled={processando}
            onclick={concluirPagamento}
          >
            {#if processando}
              Processando transação…
            {:else if authStore.isLogado}
              Pagar agora via {metodoPagamento.toUpperCase()}
            {:else}
              Fazer Login e Pagar
            {/if}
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
    width: 530px;
    padding: 24px;
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.18);
  }
  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 16px;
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
  .aviso-login {
    background: var(--ui-acento-fraco);
    border: 1px solid var(--mustard);
    padding: 10px 12px;
    border-radius: var(--ui-raio);
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
    color: var(--ui-texto);
    margin-bottom: 16px;
  }
  .btn-aviso-login {
    background: var(--mustard);
    color: #ffffff;
    border: none;
    padding: 4px 10px;
    border-radius: 4px;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
  }
  .planos-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin-bottom: 18px;
  }
  .plano-card {
    border: 1px solid var(--ui-linha-forte);
    background: var(--ui-painel-2);
    border-radius: 6px;
    padding: 16px;
    cursor: pointer;
    position: relative;
    transition: all 0.15s;
    text-align: left;
    font-family: inherit;
    color: var(--ui-texto);
  }
  .plano-card:hover {
    border-color: var(--ui-acento);
  }
  .plano-card.selecionado {
    border-color: var(--mustard);
    background: #ffffff;
    box-shadow: 0 0 0 1px var(--mustard);
  }
  .plano-badge {
    position: absolute;
    top: -9px;
    right: 12px;
    background: var(--mustard);
    color: #ffffff;
    font-size: 9.5px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 4px;
  }
  .plano-card h4 {
    margin: 0 0 6px;
    font-size: 14px;
    color: var(--ui-texto);
  }
  .preco {
    font-size: 21px;
    font-weight: 800;
    color: var(--ink);
    margin-bottom: 10px;
  }
  .preco span {
    font-size: 11px;
    font-weight: 400;
    color: var(--ui-suave);
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    font-size: 11px;
    color: var(--notegray);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .metodos-pagamento {
    margin-bottom: 18px;
  }
  .metodo-label {
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ui-suave);
    display: block;
    margin-bottom: 8px;
  }
  .opcoes-pagamento {
    display: flex;
    gap: 8px;
  }
  .opcoes-pagamento button {
    flex: 1;
    padding: 8px;
    border: 1px solid var(--ui-linha-forte);
    background: var(--ui-painel-2);
    border-radius: var(--ui-raio);
    font-size: 12px;
    cursor: pointer;
    font-family: inherit;
    color: var(--ui-texto);
  }
  .opcoes-pagamento button.ativo {
    background: var(--ui-acento-fraco);
    border-color: var(--ui-acento);
    color: var(--ui-acento);
    font-weight: 700;
  }
  .btn-checkout {
    width: 100%;
    background: var(--ui-acento);
    color: #ffffff;
    border: none;
    padding: 11px;
    border-radius: var(--ui-raio);
    font-size: 13.5px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
  }
  .btn-checkout:hover {
    filter: brightness(1.1);
  }
  .btn-checkout:disabled {
    opacity: 0.7;
    cursor: wait;
  }
  .sucesso-box {
    text-align: center;
    padding: 30px 10px;
  }
  .icone-sucesso {
    font-size: 40px;
    margin-bottom: 10px;
  }
  .sucesso-box h4 {
    margin: 0 0 6px;
    font-size: 17px;
    color: var(--ui-ok);
  }
  .sucesso-box p {
    margin: 0;
    color: var(--ui-suave);
    font-size: 13px;
  }
  .alerta-erro {
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: var(--ui-erro);
    padding: 10px 12px;
    border-radius: 4px;
    font-size: 12px;
    margin-bottom: 14px;
  }
</style>
