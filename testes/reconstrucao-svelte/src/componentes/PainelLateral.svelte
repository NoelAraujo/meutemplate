<script>
  import { docStore } from '../stores/documentoStore.svelte.js';
  import { ABA_PAINEL, TIPO_BLOCO, FORMATO_PAGINA } from '../constants.js';
  import { criarSortable } from '../acoes/sortable.js';

  const sortableLista = criarSortable({
    handle: '.arrasto-handle',
    onReordenar: (oldIndex, newIndex) => docStore.reordenarBlocos(oldIndex, newIndex)
  });

  function descricaoBloco(b) {
    return b.titulo || b.texto || b.expressao || b.legenda || '(vazio)';
  }
</script>

<aside class="painel">
  <div class="tabs-cabecalho">
    <button
      type="button"
      class="tab-btn"
      class:ativo={docStore.abaPainel === ABA_PAINEL.ESTRUTURA}
      onclick={() => docStore.trocarAba(ABA_PAINEL.ESTRUTURA)}
    >
      Estrutura ({docStore.blocos.length})
    </button>
    <button
      type="button"
      class="tab-btn"
      class:ativo={docStore.abaPainel === ABA_PAINEL.INSERIR}
      onclick={() => docStore.trocarAba(ABA_PAINEL.INSERIR)}
    >
      + Inserir
    </button>
    <button
      type="button"
      class="tab-btn"
      class:ativo={docStore.abaPainel === ABA_PAINEL.INSPETOR}
      onclick={() => docStore.trocarAba(ABA_PAINEL.INSPETOR)}
    >
      Inspetor
    </button>
  </div>

  <div class="painel-corpo">
    {#if docStore.abaPainel === ABA_PAINEL.ESTRUTURA}
      <div class="secao-titulo">
        <span>Árvore do Documento</span>
        <small class="dica-arraste">Arraste para reordenar</small>
      </div>
      <div class="lista-estrutura" use:sortableLista>
        {#each docStore.blocos as b (b.id)}
          <div
            class="bloco-item-linha"
            class:selecionado={docStore.blocoSelecionadoId === b.id}
            onclick={() => docStore.selecionarBloco(b.id)}
            data-id={b.id}
          >
            <span class="arrasto-handle" title="Arrastar para reordenar">⠿</span>
            <span class="bloco-tag">{b.tipo}</span>
            <span class="bloco-desc">{descricaoBloco(b)}</span>
            <button
              type="button"
              class="btn-apagar"
              title="Excluir"
              onclick={(e) => { e.stopPropagation(); docStore.removerBloco(b.id); }}
            >×</button>
          </div>
        {/each}
      </div>

    {:else if docStore.abaPainel === ABA_PAINEL.INSERIR}
      <div class="secao-titulo">Adicionar bloco</div>
      <div class="paleta">
        {#if docStore.formatoPagina === FORMATO_PAGINA.TG_ITA}
          <div class="paleta-grupo">Trabalho de Graduação · ITA</div>
          <button
            type="button"
            class="paleta-pretextuais"
            onclick={() => docStore.inserirPretextuais()}
            title="Adiciona capa, folhas iniciais, resumos, listas necessárias e sumário em uma ação"
          >
            Inserir páginas pré-textuais
          </button>
        {/if}
        {#each docStore.paleta() as grupo}
          <div class="paleta-grupo">{grupo.nome}</div>
          {#each grupo.tipos as item}
            <button
              type="button"
              class="paleta-item"
              title={item.title}
              onclick={() => docStore.adicionarBloco(item.tipo)}
            >
              {item.label}
            </button>
          {/each}
        {/each}
      </div>

    {:else if docStore.abaPainel === ABA_PAINEL.INSPETOR}
      {#if docStore.blocoSelecionado}
        {@const b = docStore.blocoSelecionado}
        <div class="form-inspetor">
          <div class="inspetor-header">
            <span class="rotulo-bloco">Bloco</span>
            <strong>{b.tipo} #{b.id}</strong>
          </div>

          {#if b.tipo === TIPO_BLOCO.SECAO || b.tipo === TIPO_BLOCO.CAPITULO}
            <label class="campo">
              <span>Título</span>
              <input
                type="text"
                value={b.titulo}
                oninput={(e) => docStore.atualizarBloco(b.id, { titulo: e.target.value })}
              />
            </label>
          {/if}

          {#if b.texto !== undefined}
            <label class="campo">
              <span>Texto</span>
              <textarea
                rows="5"
                value={b.texto}
                oninput={(e) => docStore.atualizarBloco(b.id, { texto: e.target.value })}
              ></textarea>
            </label>
          {/if}

          {#if b.tipo === TIPO_BLOCO.FIGURA}
            <label class="campo">
              <span>Legenda da Figura</span>
              <input
                type="text"
                value={b.legenda}
                oninput={(e) => docStore.atualizarBloco(b.id, { legenda: e.target.value })}
              />
            </label>
            <label class="campo">
              <span>Crédito / Fonte</span>
              <input
                type="text"
                value={b.credito}
                oninput={(e) => docStore.atualizarBloco(b.id, { credito: e.target.value })}
              />
            </label>
          {/if}

          {#if b.tipo === TIPO_BLOCO.EQUACAO}
            <label class="campo">
              <span>Expressão LaTeX</span>
              <input
                type="text"
                value={b.expressao}
                oninput={(e) => docStore.atualizarBloco(b.id, { expressao: e.target.value })}
              />
            </label>
            <label class="campo">
              <span>Número</span>
              <input
                type="text"
                value={b.numero}
                oninput={(e) => docStore.atualizarBloco(b.id, { numero: e.target.value })}
              />
            </label>
          {/if}

          <div class="campo">
            <span>Coluna na Grade</span>
            <div class="toggle-colunas">
              <button
                type="button"
                class:ativo={b.coluna === 'texto'}
                onclick={() => docStore.atualizarBloco(b.id, { coluna: 'texto' })}
              >Texto (0.7)</button>
              <button
                type="button"
                class:ativo={b.coluna === 'nota'}
                onclick={() => docStore.atualizarBloco(b.id, { coluna: 'nota' })}
              >Nota (0.3)</button>
            </div>
          </div>
        </div>
      {:else}
        <p class="nenhum-bloco">Clique em qualquer bloco na folha para inspecionar.</p>
      {/if}
    {/if}
  </div>
</aside>

<style>
  .painel {
    width: 290px;
    background: var(--ui-painel);
    border-right: 1px solid var(--ui-linha);
    display: flex;
    flex-direction: column;
    height: 100%;
    flex-shrink: 0;
  }
  .tabs-cabecalho {
    display: flex;
    background: var(--ui-painel-2);
    border-bottom: 1px solid var(--ui-linha);
    padding: 4px 6px 0;
    gap: 4px;
  }
  .tab-btn {
    flex: 1;
    background: transparent;
    border: 1px solid transparent;
    border-bottom: none;
    padding: 7px 4px;
    font-size: 11px;
    font-weight: 600;
    color: var(--ui-suave);
    border-radius: 4px 4px 0 0;
    cursor: pointer;
    font-family: inherit;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .tab-btn:hover {
    color: var(--ui-texto);
  }
  .tab-btn.ativo {
    background: var(--ui-painel);
    border-color: var(--ui-linha);
    color: var(--ui-acento);
    position: relative;
    bottom: -1px;
  }
  .painel-corpo {
    flex: 1;
    overflow-y: auto;
    padding: 14px;
  }
  .secao-titulo {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--ui-suave);
    margin-bottom: 10px;
  }
  .dica-arraste {
    font-size: 9.5px;
    text-transform: none;
    font-weight: 400;
    color: var(--ui-suave);
  }
  .lista-estrutura {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .bloco-item-linha {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 10px;
    background: var(--ui-painel-2);
    border: 1px solid var(--ui-linha);
    border-radius: var(--ui-raio);
    cursor: pointer;
    font-size: 12px;
    user-select: none;
  }
  .bloco-item-linha:hover {
    border-color: var(--ui-linha-forte);
  }
  .bloco-item-linha.selecionado {
    background: var(--ui-acento-fraco);
    border-color: var(--ui-acento);
  }
  .arrasto-handle {
    color: var(--ui-suave);
    cursor: grab;
    font-size: 13px;
    line-height: 1;
    padding: 2px;
  }
  .arrasto-handle:hover {
    color: var(--ui-acento);
  }
  :global(.lista-estrutura .arrastando-fantasma) {
    opacity: 0.35 !important;
    background: var(--ui-acento-fraco) !important;
    border: 1px dashed var(--ui-acento) !important;
  }
  :global(.lista-estrutura .arrastando) {
    opacity: 0.9 !important;
    cursor: grabbing !important;
  }
  :global(.lista-estrutura .arrastando-ativo) {
    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15) !important;
  }
  .bloco-tag {
    font-size: 9.5px;
    font-weight: 700;
    text-transform: uppercase;
    color: var(--ui-acento);
    letter-spacing: 0.03em;
  }
  .bloco-desc {
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--ui-texto);
  }
  .btn-apagar {
    background: transparent;
    border: none;
    color: var(--ui-suave);
    font-size: 15px;
    cursor: pointer;
    line-height: 1;
  }
  .btn-apagar:hover {
    color: var(--ui-erro);
  }

  /* Paleta */
  /* Paleta em grupos de categoria, como o #paleta do ui.css. */
  .paleta {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .paleta-grupo {
    font-size: 10.5px;
    text-transform: uppercase;
    letter-spacing: .07em;
    font-weight: 700;
    color: var(--ui-suave);
    margin: 12px 0 1px;
  }
  .paleta-grupo:first-child {
    margin-top: 0;
  }
  .paleta-item {
    display: flex;
    align-items: center;
    width: 100%;
    text-align: left;
    margin: 0;
    padding: 6px 10px 6px 8px;
    font-size: 12.5px;
    font-family: inherit;
    color: var(--ui-texto);
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--ui-raio);
    cursor: pointer;
  }
  .paleta-item::before {
    content: '+';
    display: inline-block;
    width: 14px;
    color: var(--ui-acento);
    font-weight: 700;
  }
  .paleta-item:hover {
    background: var(--ui-painel-2);
    border-color: var(--ui-linha);
  }
  .paleta-pretextuais {
    width: 100%;
    margin: 0 0 8px;
    padding: 9px 10px;
    text-align: left;
    font-family: inherit;
    font-size: 12.5px;
    font-weight: 700;
    color: var(--ui-texto);
    cursor: pointer;
    border-radius: var(--ui-raio);
    border: 1px solid var(--ui-acento);
    background: var(--ui-acento-fraco);
  }

  /* Inspetor */
  .form-inspetor {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .inspetor-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--ui-linha);
    font-size: 13px;
  }
  .rotulo-bloco {
    font-size: 10.5px;
    text-transform: uppercase;
    color: var(--ui-suave);
    font-weight: 700;
  }
  .campo {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ui-suave);
  }
  input[type="text"], textarea {
    padding: 6px 8px;
    background: #ffffff;
    border: 1px solid var(--ui-linha-forte);
    border-radius: var(--ui-raio);
    font-size: 13px;
    color: var(--ui-texto);
    font-family: inherit;
  }
  input[type="text"]:focus, textarea:focus {
    border-color: var(--ui-acento);
    outline: none;
    box-shadow: 0 0 0 2px var(--ui-acento-fraco);
  }
  .toggle-colunas {
    display: flex;
    border: 1px solid var(--ui-linha-forte);
    border-radius: var(--ui-raio);
    overflow: hidden;
    margin-top: 4px;
  }
  .toggle-colunas button {
    flex: 1;
    background: var(--ui-painel-2);
    border: none;
    padding: 6px;
    font-size: 11px;
    cursor: pointer;
    font-family: inherit;
    color: var(--ui-suave);
  }
  .toggle-colunas button.ativo {
    background: var(--ui-acento);
    color: #ffffff;
    font-weight: 600;
  }
  .nenhum-bloco {
    font-size: 12px;
    color: var(--ui-suave);
    text-align: center;
    margin-top: 40px;
    line-height: 1.4;
  }
</style>
