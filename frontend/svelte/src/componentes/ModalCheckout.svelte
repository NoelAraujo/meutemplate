<script>
  import Modal from './Modal.svelte';
  import QrSimulado from './QrSimulado.svelte';
  import { authStore } from '../stores/authStore.svelte.ts';
  import { paymentService } from '../services/paymentService.ts';
  import { ETAPA_CHECKOUT, LATENCIA, METODO_PAGAMENTO, PLANO } from '../constants.ts';

  let { aberto = false, onFechar, onPrecisaLogin } = $props();

  const TITULOS = {
    [ETAPA_CHECKOUT.PLANOS]: 'Assinatura & Recursos Pro',
    [ETAPA_CHECKOUT.PAGAMENTO]: 'Pagamento',
    [ETAPA_CHECKOUT.SUCESSO]: 'Pagamento Confirmado',
    [ETAPA_CHECKOUT.ERRO]: 'Falha no Pagamento'
  };

  const PLANOS = {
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

  const PARCELAS = [1, 2, 3];
  const MIN_DIGITOS_CARTAO = 14;
  const MIN_DIGITOS_CPF = 11;
  const MIN_DIGITOS_CVV = 3;

  let planoSelecionado = $state(PLANO.TCC_PASS);
  let metodoPagamento = $state(METODO_PAGAMENTO.PIX);
  let etapa = $state(ETAPA_CHECKOUT.PLANOS);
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

  const planoAtual = $derived(PLANOS[planoSelecionado]);

  function irParaPagamento() {
    etapa = ETAPA_CHECKOUT.PAGAMENTO;
    erro = '';
    gerarCodigoPix();
  }

  function voltarParaPlanos() {
    etapa = ETAPA_CHECKOUT.PLANOS;
    erro = '';
    comprovante = null;
  }

  function cancelar() {
    onFechar();
    setTimeout(voltarParaPlanos, LATENCIA.ANIMACAO_MODAL);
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

  function cartaoPreenchido() {
    return titular.trim() !== ''
      && numeroCartao.replace(/\D/g, '').length >= MIN_DIGITOS_CARTAO
      && validade.length === 5
      && cvv.length >= MIN_DIGITOS_CVV
      && cpf.length >= MIN_DIGITOS_CPF;
  }

  function podePagar() {
    if (!aceitouTermos) return false;
    if (metodoPagamento === METODO_PAGAMENTO.CARTAO) return cartaoPreenchido();
    return true;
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
      comprovante = montarComprovante();
      etapa = ETAPA_CHECKOUT.SUCESSO;
    } catch (err) {
      erro = err.message || 'Não foi possível processar o pagamento. Tente novamente.';
      etapa = ETAPA_CHECKOUT.ERRO;
    } finally {
      processando = false;
    }
  }

  function montarComprovante() {
    return {
      plano: planoAtual,
      metodo: metodoPagamento,
      transacao: 'TXN-' + Math.random().toString(36).slice(2, 10).toUpperCase(),
      email: authStore.usuario.email,
      data: new Date().toLocaleString('pt-BR'),
      parcelas: metodoPagamento === METODO_PAGAMENTO.CARTAO ? parcelas : null
    };
  }
</script>

<Modal
  {aberto}
  {onFechar}
  classes="modal-card--checkout"
  etiqueta="CONVENIÊNCIA DE SERVIDOR"
  titulo={TITULOS[etapa]}
  tituloId="titulo-checkout"
>
  {#if etapa === ETAPA_CHECKOUT.PLANOS}
    <p class="modal-sub">
      Recursos Pro são conveniências de servidor: compilação remota, backup na nuvem e ficha catalográfica oficial.
      Edição, exportação local e voz P2P permanecem gratuitos.
    </p>

    {#if !authStore.isLogado}
      <div class="aviso-login">
        <span>ℹ️ Identificação necessária para emissão de licença e nota fiscal.</span>
        <button type="button" class="btn-aviso-login" onclick={onPrecisaLogin}>Entrar / Cadastrar</button>
      </div>
    {/if}

    <div class="planos-grid">
      {#each Object.entries(PLANOS) as [id, plano] (id)}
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
        Continuar com {planoAtual.nome}
      </button>
    </div>
  {/if}

  {#if etapa === ETAPA_CHECKOUT.PAGAMENTO}
    <div class="resumo-pedido">
      <h4>Resumo do pedido</h4>
      <div class="resumo-linha">
        <span>{planoAtual.nome}</span>
        <strong>R$ {planoAtual.preco.toFixed(2)}</strong>
      </div>
      <div class="resumo-linha">
        <span>Recorrência</span>
        <span>{planoAtual.periodo}</span>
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
        <QrSimulado />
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
            {#each PARCELAS as n (n)}
              <option value={String(n)}>{n}x de R$ {(planoAtual.preco / n).toFixed(2)} sem juros</option>
            {/each}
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

  {#if etapa === ETAPA_CHECKOUT.SUCESSO && comprovante}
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

  {#if etapa === ETAPA_CHECKOUT.ERRO}
    <div class="erro-box">
      <div class="icone-erro">⚠️</div>
      <h4>Pagamento não aprovado</h4>
      <p>{erro}</p>
      <div class="botoes-pagamento">
        <button type="button" class="btn-voltar" onclick={voltarParaPlanos}>Trocar plano</button>
        <button type="button" class="btn-checkout" onclick={() => { etapa = ETAPA_CHECKOUT.PAGAMENTO; erro = ''; }}>Tentar novamente</button>
      </div>
    </div>
  {/if}
</Modal>

<style>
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
  .formulario-cartao {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-bottom: 16px;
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
