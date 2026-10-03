<script>
  let { bloco, onAlternar, onEditar } = $props();
</script>

<div class="bloco-item" class:ativo={bloco.ativo} data-id={bloco.id}>
  <div class="bloco-cabecalho">
    <span class="bloco-tipo">{bloco.tipo}</span>
    <span class="bloco-num">#{bloco.id}</span>
  </div>
  <div class="bloco-corpo">
    <p class="bloco-texto">{bloco.texto}</p>
    <div class="bloco-meta">
      <span class="badge">Ordem: {bloco.ordem}</span>
      <span class="badge">Revisão: {bloco.revisao}</span>
    </div>
  </div>
  <div class="bloco-acoes">
    <button type="button" class="btn-acao" onclick={() => onAlternar(bloco.id)}>
      {bloco.ativo ? 'Desativar' : 'Ativar'}
    </button>
    <button type="button" class="btn-acao editar" onclick={() => onEditar(bloco.id)}>
      Editar
    </button>
  </div>
</div>

<style>
  .bloco-item {
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 10px;
    margin-bottom: 8px;
    background: #ffffff;
    transition: background 0.15s;
  }
  .bloco-item.ativo {
    border-color: #3b82f6;
    background: #f0f7ff;
  }
  .bloco-cabecalho {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    font-weight: 600;
    color: #64748b;
    margin-bottom: 4px;
  }
  .bloco-texto {
    font-size: 13px;
    margin: 4px 0;
    color: #1e293b;
    line-height: 1.4;
  }
  .bloco-meta {
    display: flex;
    gap: 6px;
    font-size: 10px;
    margin-top: 6px;
  }
  .badge {
    background: #e2e8f0;
    padding: 2px 6px;
    border-radius: 4px;
    color: #475569;
  }
  .bloco-acoes {
    display: flex;
    gap: 8px;
    margin-top: 8px;
  }
  .btn-acao {
    padding: 3px 8px;
    font-size: 11px;
    border: 1px solid #cbd5e1;
    border-radius: 4px;
    background: #f8fafc;
    cursor: pointer;
  }
  .btn-acao.editar {
    background: #e0f2fe;
    border-color: #7dd3fc;
    color: #0369a1;
  }
</style>
