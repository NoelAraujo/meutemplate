<script>
  import { authStore } from '../stores/authStore.svelte.js';
  import { paymentService } from '../services/paymentService.js';
  import { PLANO, METODO_PAGAMENTO } from '../constants.js';

  let { aberto = false, onFechar, onPrecisaLogin } = $props();

  let planoSelecionado = $state(PLANO.TCC_PASS);
  let metodoPagamento = $state(METODO_PAGAMENTO.PIX);
  let etapa = $state('planos');
  let erro = $state('');

  // Campos do mockup de pagamento
  let titular = $state('');
  let numeroCartao = $state('');
  let validade = $state('');
  let cvv = $state('');
  let cpf = $state('');
  let parcelas = $state('1');
  let aceitouTermos = $state(false);
  let codigoPix = $state('');

  let processando = $state(false);
  let comprovante = $state(null);

  const planos = {
    [PLANO.TCC_PASS]: {
      nome: 'TCC Pass',
      descricao: '6 meses · ideal para o semestre letivo',
      preco: 69,
      periodo: 'parcela única',
      destaque: true
    },
    [PLANO.PRO_MENSAL]: {
      nome: 'Pro Mensal',
      descricao: 'Sem fidelidade · cancele quando quiser',
      preco: 29,
      periodo: 'mês',
      destaque: false
    }
  };

  function abrirLogin() {
    onPrecisaLogin();
  }

  function irParaPagamento() {
    etapa = 'pagamento';
    erro = '';
    gerarCodigoPix();
  }

  function voltarParaPlanos() {
    etapa = 'planos';
    erro = '';
    comprovante = null;
  }

  function gerarCodigoPix() {
    codigoPix = '00020126360014BR.GOV.BCB.PIX' + Math.random().toString(36).slice(2, 18).toUpperCase();
  }

  function formatarCartao(valor) {
    return valor.replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim().slice(0, 23);
  }

  function formatarValidade(valor) {
    return valor.replace(/\D/g, '').replace(/(\d{2})(\d{0,2})/, '$1/$2').slice(0, 5);
  }

  function podePagar() {
    if (!aceitouTermos) return false;
    if (metodoPagamento === METODO_PAGAMENTO.CARTAO) {
      return titular.trim() && numeroCartao.replace(/\D/g, '').length >= 14 && validade.length === 5 && cvv.length >= 3 && cpf.length >= 11;
    }
    return true;
  }

  function cancelar() {
    onFechar();
    setTimeout(() => { etapa = 'planos'; comprovante = null; erro = ''; }, 300);
  }

  async function concluirPagamento() {
    if (!authStore.isLogado) {
      onPrecisaLogin();
      return;
    }

    if (!podePagar()) {
      erro = 'Preencha todos os campos e aceite os termos para continuar.';
      return;
    }

    processando = true;
    erro = '';
    try {
      await paymentService.iniciarCheckout(planoSelecionado, metodoPagamento);
      await paymentService.confirmarPagamento(planoSelecionado);
      authStore.ativarPro();
      comprovante = {
        plano: planos[planoSelecionado],
        metodo: metodoPagamento,
        transacao: 'TXN-' + Math.random().toString(36).slice(2, 10).toUpperCase(),
        email: authStore.usuario.email,
        data: new Date().toLocaleString('pt-BR'),
        parcelas: metodoPagamento === METODO_PAGAMENTO.CARTAO ? parcelas : null
      };
      etapa = 'sucesso';
    } catch (err) {
      erro = err.message || 'Não foi possível processar o pagamento. Tente novamente.';
      etapa = 'erro';
    } finally {
      processando = false;
    }
  }
</script>

{#if aberto}
  <div class="modal-backdrop" onclick={cancelar} role="presentation">
    <div
      class="modal-card"
      onclick={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-checkout"
      tabindex="-1"
      onkeydown={(e) => e.key === 'Escape' && cancelar()}
    >
      <div class="modal-header">
        <div class="modal-titulo-box">
          <span class="badge-editorial">CONVENIÊNCIA DE SERVIDOR</span>
          <h3 id="titulo-checkout">
            {#if etapa === 'planos'}Assinatura & Recursos Pro{/if}
            {#if etapa === 'pagamento'}Pagamento{/if}
            {#if etapa === 'sucesso'}Pagamento Confirmado{/if}
            {#if etapa === 'erro'}Falha no Pagamento{/if}
          </h3>
        </div>
        <button type="button" class="btn-fechar" onclick={cancelar}>×</button>
      </div>

      {#if etapa === 'planos'}
        <p class="modal-sub">
          Recursos Pro são conveniências de servidor: compilação remota, backup na nuvem e ficha catalográfica oficial.
          Edição, exportação local e voz P2P permanecem gratuitos.
        </p>

        {#if !authStore.isLogado}
          <div class="aviso-login">
            <span>ℹ️ Identificação necessária para emissão de licença e nota fiscal.</span>
            <button type="button" class="btn-aviso-login" onclick={abrirLogin}>Entrar / Cadastrar</button>
          </div>
        {/if}

        <div class="planos-grid">
          {#each Object.entries(planos) as [id, plano] (id)}
            <button
              type="button"
              class="plano-card"
              class:selecionado={planoSelecionado === id}
              class:destaque={plano.destaque}
              onclick={() => planoSelecionado = id}
              aria-pressed={planoSelecionado === id}
            >
              {#if plano.destaque}<span class="plano-badge">Mais Escolhido</span>{/if}
              <h4>{plano.nome}</h4>
              <div class="preco">R$ {plano.preco} <span>/ {plano.periodo}</span></div>
              <p class="plano-descricao">{plano.descricao}</p>
              <ul>
                <li>✓ Compilação TeX Live remota</li>
                <li>✓ Backup na nuvem multi-device</li>
                <li>✓ Ficha catalográfica oficial ABNT</li>
              </ul>
            </button>
          {/each}
        </div>

        <div class="checkout-footer">
          <button type="button" class="btn-checkout" data-testid="continuar-planos" onclick={irParaPagamento}>
            Continuar com {planos[planoSelecionado].nome}
          </button>
        </div>
      {/if}

      {#if etapa === 'pagamento'}
        <div class="resumo-pedido">
          <h4>Resumo do pedido</h4>
          <div class="resumo-linha">
            <span>{planos[planoSelecionado].nome}</span>
            <strong>R$ {planos[planoSelecionado].preco.toFixed(2)}</strong>
          </div>
          <div class="resumo-linha">
            <span>Recorrência</span>
            <span>{planos[planoSelecionado].periodo}</span>
          </div>
        </div>

        <div class="metodos-pagamento">
          <span class="metodo-label">Forma de pagamento</span>
          <div class="opcoes-pagamento">
            <button
              type="button"
              class:ativo={metodoPagamento === METODO_PAGAMENTO.PIX}
              onclick={() => { metodoPagamento = METODO_PAGAMENTO.PIX; gerarCodigoPix(); }}
              aria-pressed={metodoPagamento === METODO_PAGAMENTO.PIX}
            >⚡ Pix</button>
            <button
              type="button"
              class:ativo={metodoPagamento === METODO_PAGAMENTO.CARTAO}
              onclick={() => metodoPagamento = METODO_PAGAMENTO.CARTAO}
              aria-pressed={metodoPagamento === METODO_PAGAMENTO.CARTAO}
            >💳 Cartão</button>
          </div>
        </div>

        {#if metodoPagamento === METODO_PAGAMENTO.PIX}
          <div class="pagamento-pix">
            <div class="qr-placeholder" aria-hidden="true">
              <svg viewBox="0 0 100 100" width="120" height="120">
                <rect width="100" height="100" fill="#fff"/>
                <rect x="10" y="10" width="25" height="25" fill="#2e2b26"/>
                <rect x="65" y="10" width="25" height="25" fill="#2e2b26"/>
                <rect x="10" y="65" width="25" height="25" fill="#2e2b26"/>
                <rect x="18" y="18" width="9" height="9" fill="#fff"/>
                <rect x="73" y="18" width="9" height="9" fill="#fff"/>
                <rect x="18" y="73" width="9" height="9" fill="#fff"/>
                <rect x="40" y="18" width="5" height="5" fill="#2e2b26"/>
                <rect x="50" y="28" width="5" height="5" fill="#2e2b26"/>
                <rect x="40" y="38" width="5" height="5" fill="#2e2b26"/>
                <rect x="55" y="48" width="5" height="5" fill="#2e2b26"/>
                <rect x="40" y="58" width="5" height="5" fill="#2e2b26"/>
                <rect x="65" y="65" width="20" height="5" fill="#2e2b26"/>
                <rect x="65" y="75" width="15" height="5" fill="#2e2b26"/>
                <rect x="80" y="75" width="5" height="10" fill="#2e2b26"/>
              </svg>
              <span class="qr-legenda">QR Code simulado para teste</span>
            </div>
            <label class="campo">
              <span>Código Pix copia-e-cola</span>
              <input type="text" readonly value={codigoPix} />
            </label>
          </div>
        {:else}
          <div class="formulario-cartao">
            <label class="campo">
              <span>Nome no cartão</span>
              <input type="text" bind:value={titular} placeholder="Como aparece no cartão" />
            </label>
            <label class="campo">
              <span>Número do cartão</span>
              <input type="text" value={numeroCartao} oninput={(e) => numeroCartao = formatarCartao(e.target.value)} placeholder="0000 0000 0000 0000" />
            </label>
            <div class="form-linha">
              <label class="campo metade">
                <span>Validade</span>
                <input type="text" value={validade} oninput={(e) => validade = formatarValidade(e.target.value)} placeholder="MM/AA" maxlength="5" />
              </label>
              <label class="campo metade">
                <span>CVV</span>
                <input type="text" bind:value={cvv} placeholder="123" maxlength="4" />
              </label>
            </div>
            <label class="campo">
              <span>CPF/CNPJ do titular</span>
              <input type="text" bind:value={cpf} placeholder="000.000.000-00" maxlength="18" />
            </label>
            <label class="campo">
              <span>Parcelas</span>
              <select bind:value={parcelas}>
                <option value="1">1x de R$ {planos[planoSelecionado].preco.toFixed(2)} sem juros</option>
                <option value="2">2x de R$ {(planos[planoSelecionado].preco / 2).toFixed(2)} sem juros</option>
                <option value="3">3x de R$ {(planos[planoSelecionado].preco / 3).toFixed(2)} sem juros</option>
              </select>
            </label>
          </div>
        {/if}

        {#if erro}
          <div class="alerta-erro" role="alert">{erro}</div>
        {/if}

        <label class="termos">
          <input type="checkbox" bind:checked={aceitouTermos} data-testid="termos" />
          <span>Li e aceito os <button type="button" class="link-termos" onclick={(e) => e.preventDefault()}>termos de uso</button> e a <button type="button" class="link-termos" onclick={(e) => e.preventDefault()}>política de privacidade</button>. Cobrança simulada neste protótipo.</span>
        </label>

        <div class="botoes-pagamento">
          <button type="button" class="btn-voltar" onclick={voltarParaPlanos}>Voltar aos planos</button>
          <button type="button" class="btn-checkout" data-testid="pagar-agora" disabled={processando || !podePagar()} onclick={concluirPagamento}>
            {#if processando}Processando…{:else}Pagar agora{/if}
          </button>
        </div>
      {/if}

      {#if etapa === 'sucesso' && comprovante}
        <div class="sucesso-box">
          <div class="icone-sucesso">🎉</div>
          <h4>Assinatura ativada!</h4>
          <p>O plano <strong>{comprovante.plano.nome}</strong> foi ativado para <strong>{comprovante.email}</strong>.</p>
          <div class="comprovante">
            <div class="comp-linha"><span>Transação</span><strong>{comprovante.transacao}</strong></div>
            <div class="comp-linha"><span>Forma</span><strong>{comprovante.metodo.toUpperCase()}</strong></div>
            {#if comprovante.parcelas}<div class="comp-linha"><span>Parcelas</span><strong>{comprovante.parcelas}x</strong></div>{/if}
            <div class="comp-linha"><span>Data</span><strong>{comprovante.data}</strong></div>
          </div>
          <button type="button" class="btn-checkout" onclick={cancelar}>Começar a usar o Pro</button>
        </div>
      {/if}

      {#if etapa === 'erro'}
        <div class="erro-box">
          <div class="icone-erro">⚠️</div>
          <h4>Pagamento não aprovado</h4>
          <p>{erro}</p>
          <div class="botoes-pagamento">
            <button type="button" class="btn-voltar" onclick={voltarParaPlanos}>Trocar plano</button>
            <button type="button" class="btn-checkout" onclick={() => { etapa = 'pagamento'; erro = ''; }}>Tentar novamente</button>
          </div>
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
    width: 560px;
    max-height: 90vh;
    overflow-y: auto;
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
  .modal-sub {
    font-size: 12px;
    color: var(--ui-suave);
    margin: 0 0 16px;
    line-height: 1.45;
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
  .plano-card.destaque {
    border-width: 2px;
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
    margin-bottom: 4px;
  }
  .preco span {
    font-size: 11px;
    font-weight: 400;
    color: var(--ui-suave);
  }
  .plano-descricao {
    font-size: 11px;
    color: var(--ui-suave);
    margin: 0 0 8px;
  }
  .plano-card ul {
    list-style: none;
    padding: 0;
    margin: 0;
    font-size: 11px;
    color: var(--notegray);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .resumo-pedido {
    background: var(--ui-painel-2);
    border: 1px solid var(--ui-linha);
    border-radius: 6px;
    padding: 14px;
    margin-bottom: 18px;
  }
  .resumo-pedido h4 {
    margin: 0 0 10px;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: var(--ui-suave);
  }
  .resumo-linha {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    color: var(--ui-texto);
    margin-bottom: 4px;
  }
  .metodos-pagamento {
    margin-bottom: 16px;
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
  .pagamento-pix {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;
  }
  .qr-placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .qr-legenda {
    font-size: 10px;
    color: var(--ui-suave);
  }
  .formulario-cartao {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-bottom: 16px;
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
  .campo input,
  .campo select {
    padding: 8px 10px;
    background: #ffffff;
    border: 1px solid var(--ui-linha-forte);
    border-radius: var(--ui-raio);
    font-size: 13px;
    color: var(--ui-texto);
    font-family: inherit;
  }
  .campo input:focus,
  .campo select:focus {
    border-color: var(--ui-acento);
    outline: none;
    box-shadow: 0 0 0 2px var(--ui-acento-fraco);
  }
  .form-linha {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .termos {
    display: flex;
    gap: 8px;
    font-size: 11px;
    color: var(--ui-suave);
    margin-bottom: 16px;
    align-items: flex-start;
  }
  .termos input {
    margin-top: 2px;
  }
  .termos .link-termos {
    background: transparent;
    border: none;
    padding: 0;
    margin: 0;
    color: var(--ui-acento);
    text-decoration: underline;
    font: inherit;
    cursor: pointer;
  }
  .alerta-erro {
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: var(--ui-erro);
    padding: 10px 12px;
    border-radius: 4px;
    font-size: 12px;
    margin-bottom: 12px;
  }
  .botoes-pagamento {
    display: flex;
    gap: 10px;
  }
  .btn-voltar,
  .btn-checkout {
    flex: 1;
    padding: 11px;
    border-radius: var(--ui-raio);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
  }
  .btn-voltar {
    background: transparent;
    border: 1px solid var(--ui-linha-forte);
    color: var(--ui-texto);
  }
  .btn-checkout {
    background: var(--ui-acento);
    color: #ffffff;
    border: none;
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
    padding: 10px 4px;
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
    margin: 0 0 14px;
    color: var(--ui-suave);
    font-size: 13px;
  }
  .comprovante {
    background: var(--ui-painel-2);
    border: 1px solid var(--ui-linha);
    border-radius: 6px;
    padding: 14px;
    margin: 0 auto 18px;
    max-width: 320px;
    text-align: left;
  }
  .comp-linha {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    margin-bottom: 6px;
  }
  .comp-linha span {
    color: var(--ui-suave);
  }
  .comp-linha strong {
    color: var(--ui-texto);
  }
  .erro-box {
    text-align: center;
    padding: 20px 10px;
  }
  .icone-erro {
    font-size: 34px;
    margin-bottom: 10px;
  }
  .erro-box h4 {
    margin: 0 0 6px;
    color: var(--ui-erro);
  }
  .erro-box p {
    margin: 0 0 18px;
    font-size: 13px;
    color: var(--ui-texto);
  }
</style>
