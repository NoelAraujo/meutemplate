<script>
  import { docStore } from '../stores/documentoStore.svelte.js';
  import { authStore } from '../stores/authStore.svelte.js';
  import { exportService } from '../services/exportService.js';
  import { CONFIG } from '../services/config.js';
  import { STATUS_SALVAMENTO, FORMATO_PAGINA } from '../constants.js';

  let { onAbrirProjetos, onAbrirAuth, onAbrirCheckout } = $props();

  let menuAberto = $state(null); // 'arquivo' | 'documento' | 'colaboracao' | null

  function alternarMenu(nome) {
    menuAberto = menuAberto === nome ? null : nome;
  }

  function fecharMenus() {
    menuAberto = null;
  }

  async function exportar(tipo) {
    if (CONFIG.USE_MOCK_BACKEND) {
      alert('Exportação real exige o backend (rode com VITE_USE_MOCK_BACKEND=false).');
      return;
    }
    try {
      const nome = docStore.projetoAtivoId || 'capitulo';
      if (tipo === 'zip') {
        const { blob, nome: arquivo, faltando } = await exportService.zip(nome, docStore.projetoAtivoId);
        exportService.baixar(blob, arquivo);
        if (faltando.length) {
          alert(`Pacote baixado, mas faltam imagens: ${faltando.join(', ')}`);
        }
      } else {
        const r = tipo === 'tex' ? await exportService.tex(nome) : await exportService.bib(nome);
        exportService.baixar(r.conteudo, r.nome, r.tipo);
      }
    } catch (e) {
      alert(`Não foi possível exportar: ${e.message}`);
    }
  }
</script>

<svelte:window onclick={(e) => {
  if (!e.target.closest('.barra-menu')) fecharMenus();
}} />

<header class="barra">
  <div class="barra-marca">
    <h1>artbook <small>· editor</small></h1>
    <span class="status status-{docStore.statusSalvamento}">
      {docStore.statusSalvamento}
    </span>
  </div>

  <nav class="barra-menus" aria-label="Ações do editor">
    <!-- Menu Arquivo -->
    <div class="barra-menu">
      <button
        type="button"
        class="barra-menu-trigger"
        class:ativo={menuAberto === 'arquivo'}
        onclick={() => alternarMenu('arquivo')}
      >
        Arquivo <span class="seta">▾</span>
      </button>
      {#if menuAberto === 'arquivo'}
        <div class="barra-popover" role="menu">
          <button type="button" role="menuitem" onclick={() => { fecharMenus(); onAbrirProjetos(); }}>
            Abrir projetos… <span>Ctrl+O</span>
          </button>
          <div class="barra-menu-separador"></div>
          <p class="barra-menu-titulo">Exportação</p>
          <button type="button" role="menuitem" class="menu-exportar-zip" onclick={() => { fecharMenus(); exportar('zip'); }}>
            Pacote LaTeX <span>.zip</span>
          </button>
          <button type="button" role="menuitem" class="menu-exportar-tex" onclick={() => { fecharMenus(); exportar('tex'); }}>
            Código LaTeX <span>.tex</span>
          </button>
          <button type="button" role="menuitem" class="menu-exportar-bib" onclick={() => { fecharMenus(); exportar('bib'); }}>
            Bibliografia <span>.bib</span>
          </button>
          <div class="barra-menu-separador"></div>
          <button type="button" role="menuitem" onclick={() => { fecharMenus(); window.print(); }}>
            Imprimir / PDF <span>Ctrl+P</span>
          </button>
        </div>
      {/if}
    </div>

    <!-- Menu Documento -->
    <div class="barra-menu">
      <button
        type="button"
        class="barra-menu-trigger"
        class:ativo={menuAberto === 'documento'}
        onclick={() => alternarMenu('documento')}
      >
        Documento <span class="seta">▾</span>
      </button>
      {#if menuAberto === 'documento'}
        <div class="barra-popover" role="menu">
          <p class="barra-menu-titulo">Formato da página</p>
          <button
            type="button"
            class="item-radio"
            class:selecionado={docStore.formatoPagina === FORMATO_PAGINA.ARTBOOK}
            onclick={() => { docStore.trocarFormato(FORMATO_PAGINA.ARTBOOK); fecharMenus(); }}
          >
            <span>Artbook</span><span class="sub">Livro editorial</span>
          </button>
          <button
            type="button"
            class="item-radio"
            class:selecionado={docStore.formatoPagina === FORMATO_PAGINA.TG_ITA}
            onclick={() => { docStore.trocarFormato(FORMATO_PAGINA.TG_ITA); fecharMenus(); }}
          >
            <span>TG ITA</span><span class="sub">Acadêmico · A4</span>
          </button>
        </div>
      {/if}
    </div>

    <!-- Menu Colaboração & VOIP -->
    <div class="barra-menu">
      <button
        type="button"
        class="barra-menu-trigger"
        class:ativo={menuAberto === 'colaboracao'}
        class:em-chamada={!!docStore.salaColaboracao}
        onclick={() => alternarMenu('colaboracao')}
      >
        {#if docStore.salaColaboracao}
          <span class="bolinha-verde"></span> 🎙️ Em Chamada ({docStore.salaColaboracao.participantes})
        {:else}
          Colaboração <span class="seta">▾</span>
        {/if}
      </button>
      {#if menuAberto === 'colaboracao'}
        <div class="barra-popover" role="menu">
          {#if docStore.salaColaboracao}
            <div class="card-voip-info">
              <div class="voip-head">
                <span class="bolinha-verde"></span>
                <strong>Sala: {docStore.salaColaboracao.id}</strong>
              </div>
              <p>Chamada VOIP P2P ativa. Áudio e texto sincronizados em tempo real sem cadastro.</p>
            </div>
            <div class="barra-menu-separador"></div>
            <button type="button" class="btn-perigo" onclick={() => { docStore.encerrarSalaColaborativa(); fecharMenus(); }}>
              Encerrar Chamada
            </button>
          {:else}
            <p class="barra-menu-titulo">Edição em equipe & Voz</p>
            <button type="button" onclick={() => { docStore.iniciarSalaColaborativa(); fecharMenus(); }}>
              🎙️ Iniciar Sala com VOIP (Grátis)
            </button>
            <p class="menu-nota">Sem cadastro. Qualquer pessoa com o link entra na chamada de voz.</p>
          {/if}
        </div>
      {/if}
    </div>
  </nav>

  <!-- Chip de Projeto & Botão Salvar -->
  <div class="barra-projeto">
    <button
      type="button"
      class="chip-projeto"
      onclick={onAbrirProjetos}
      title="Projeto aberto em disco. Clique para trocar."
    >
      <span class="chip-icone">📁</span>
      <span class="chip-nome">{docStore.nomeProjeto}</span>
      <span class="chip-status status-{docStore.statusSalvamento}" title="Estado do salvamento"></span>
    </button>

    <button
      type="button"
      class="btn-salvar"
      class:salvando={docStore.statusSalvamento === STATUS_SALVAMENTO.SALVANDO}
      onclick={() => docStore.salvar()}
      title="Salvar alterações no disco (Ctrl+S)"
    >
      {docStore.statusSalvamento === STATUS_SALVAMENTO.SALVANDO ? 'salvando…' : 'Salvar'}
    </button>
  </div>

  <!-- Gestão de Conta e Pagamento (Freemium Zero-Login) -->
  <div class="barra-conta">
    {#if authStore.isLogado}
      <div class="conta-usuario">
        <span class="avatar-editorial">{authStore.usuario.nome[0].toUpperCase()}</span>
        <span class="usuario-email">{authStore.usuario.email}</span>
        {#if authStore.isPro}
          <span class="chip-pro-badge">PRO ⭐</span>
        {:else}
          <button type="button" class="btn-upgrade-mini" onclick={onAbrirCheckout}>Assinar Pro</button>
        {/if}
        <button type="button" class="btn-sair" title="Sair da conta" onclick={() => authStore.logout()}>sair</button>
      </div>
    {:else}
      <div class="conta-anonima">
        <span class="chip-free">100% Gratuito</span>
        <button type="button" class="btn-login-outline" onclick={onAbrirAuth}>Entrar</button>
        <button type="button" class="btn-upgrade" onclick={onAbrirCheckout}>Seja Pro</button>
      </div>
    {/if}
  </div>
</header>

<style>
  .barra {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 52px;
    padding: 8px 16px;
    background: var(--ui-painel);
    border-bottom: 1px solid var(--ui-linha);
    flex: 0 0 auto;
    position: relative;
    z-index: 600;
  }
  .barra-marca {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 0 0 auto;
  }
  .barra h1 {
    font-size: 15px;
    margin: 0;
    font-weight: 700;
    letter-spacing: -0.025em;
    white-space: nowrap;
    color: var(--ui-texto);
  }
  .barra h1 small {
    font-size: 11px;
    font-weight: 400;
    color: var(--ui-suave);
  }
  .status {
    font-size: 10px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 10px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    background: var(--ui-painel-2);
    color: var(--ui-suave);
    border: 1px solid var(--ui-linha);
  }
  .status-editando {
    background: #fef9c3;
    color: #854d0e;
    border-color: #fef08a;
  }
  .status-salvando {
    background: #e0f2fe;
    color: #0369a1;
    border-color: #bae6fd;
  }
  .status-salvo {
    background: #f0fdf4;
    color: #166534;
    border-color: #bbf7d0;
  }
  .barra-menus {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .barra-menu {
    position: relative;
  }
  .barra-menu-trigger {
    background: transparent;
    border: 1px solid transparent;
    color: var(--ui-texto);
    font-size: 13px;
    padding: 5px 10px;
    border-radius: var(--ui-raio);
    cursor: pointer;
    font-family: inherit;
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .barra-menu-trigger:hover, .barra-menu-trigger.ativo {
    background: var(--ui-painel-2);
    border-color: var(--ui-linha);
  }
  .barra-menu-trigger.em-chamada {
    background: #f0fdf4;
    border-color: #86efac;
    color: #166534;
    font-weight: 600;
  }
  .seta {
    font-size: 9px;
    color: var(--ui-suave);
  }
  .barra-popover {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    background: var(--ui-painel);
    border: 1px solid var(--ui-linha-forte);
    border-radius: 6px;
    box-shadow: var(--ui-sombra-popover);
    min-width: 220px;
    padding: 6px;
    display: flex;
    flex-direction: column;
    z-index: 1000;
  }
  .barra-popover button {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: transparent;
    border: none;
    padding: 7px 10px;
    font-size: 13px;
    color: var(--ui-texto);
    border-radius: 4px;
    cursor: pointer;
    font-family: inherit;
    text-align: left;
  }
  .barra-popover button:hover {
    background: var(--ui-painel-2);
  }
  .barra-popover button span {
    font-size: 11px;
    color: var(--ui-suave);
  }
  .barra-menu-titulo {
    font-size: 10px;
    font-weight: 700;
    color: var(--ui-suave);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    padding: 6px 10px 2px;
    margin: 0;
  }
  .barra-menu-separador {
    height: 1px;
    background: var(--ui-linha);
    margin: 4px 0;
  }
  .item-radio.selecionado {
    background: var(--ui-acento-fraco);
    color: var(--ui-acento);
    font-weight: 600;
  }
  .btn-perigo {
    color: var(--ui-erro) !important;
  }
  .bolinha-verde {
    display: inline-block;
    width: 7px;
    height: 7px;
    background: #22c55e;
    border-radius: 50%;
  }
  .card-voip-info {
    padding: 6px 10px;
  }
  .voip-head {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
  }
  .card-voip-info p {
    font-size: 11px;
    color: var(--ui-suave);
    margin: 4px 0 0;
    line-height: 1.35;
  }
  .menu-nota {
    font-size: 11px;
    color: var(--ui-suave);
    padding: 4px 10px;
    margin: 0;
    line-height: 1.35;
  }

  /* Chip Projeto */
  .barra-projeto {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: 12px;
  }
  .chip-projeto {
    display: flex;
    align-items: center;
    gap: 8px;
    background: var(--ui-painel-2);
    border: 1px solid var(--ui-linha);
    padding: 4px 10px;
    border-radius: 16px;
    cursor: pointer;
    font-size: 12px;
    max-width: 240px;
  }
  .chip-projeto:hover {
    border-color: var(--ui-linha-forte);
  }
  .chip-nome {
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .chip-status {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .btn-salvar {
    background: var(--ui-acento);
    color: #ffffff;
    border: none;
    padding: 5px 12px;
    font-size: 12px;
    font-weight: 600;
    border-radius: 4px;
    cursor: pointer;
    font-family: inherit;
  }
  .btn-salvar:hover {
    filter: brightness(1.1);
  }
  .btn-salvar.salvando {
    opacity: 0.7;
    cursor: wait;
  }

  /* Conta de Usuário */
  .barra-conta {
    margin-left: auto;
    display: flex;
    align-items: center;
  }
  .conta-anonima {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .chip-free {
    font-size: 11px;
    color: var(--ui-suave);
    background: var(--ui-painel-2);
    border: 1px solid var(--ui-linha);
    padding: 3px 8px;
    border-radius: 12px;
  }
  .btn-login-outline {
    background: transparent;
    border: 1px solid var(--ui-linha-forte);
    color: var(--ui-texto);
    font-size: 12px;
    padding: 4px 10px;
    border-radius: 4px;
    cursor: pointer;
    font-family: inherit;
  }
  .btn-login-outline:hover {
    background: var(--ui-painel-2);
  }
  .btn-upgrade {
    background: var(--mustard);
    color: #ffffff;
    border: none;
    font-size: 12px;
    font-weight: 700;
    padding: 5px 12px;
    border-radius: 4px;
    cursor: pointer;
    font-family: inherit;
  }
  .btn-upgrade:hover {
    filter: brightness(1.08);
  }
  .conta-usuario {
    display: flex;
    align-items: center;
    gap: 8px;
    background: var(--ui-painel-2);
    border: 1px solid var(--ui-linha);
    padding: 3px 10px;
    border-radius: 20px;
    font-size: 12px;
  }
  .avatar-editorial {
    width: 20px;
    height: 20px;
    background: var(--mustard);
    color: white;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: bold;
  }
  .chip-pro-badge {
    background: var(--mustard);
    color: #ffffff;
    font-size: 10px;
    font-weight: 800;
    padding: 1px 6px;
    border-radius: 4px;
  }
  .btn-upgrade-mini {
    background: var(--mustard);
    color: white;
    border: none;
    font-size: 11px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 3px;
    cursor: pointer;
  }
  .btn-sair {
    background: transparent;
    border: none;
    color: var(--ui-suave);
    cursor: pointer;
    font-size: 11px;
    text-decoration: underline;
  }
</style>
