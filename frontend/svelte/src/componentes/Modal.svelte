<script>
  /**
   * Casca compartilhada dos modais: backdrop, card, cabeçalho e fechamento.
   * O conteúdo entra como filho (slot padrão); as regras visuais comuns moram
   * em `src/estilos/modal.css` e o tamanho vem do modificador `classes`.
   */
  let {
    aberto = false,
    etiqueta = '',
    titulo = '',
    tituloId = 'titulo-modal',
    classes = '',
    onFechar = () => {},
    children
  } = $props();

  function aoTeclado(e) {
    if (e.key === 'Escape') onFechar();
  }
</script>

{#if aberto}
  <div class="modal-backdrop" onclick={onFechar} role="presentation">
    <div
      class="modal-card {classes}"
      onclick={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby={tituloId}
      tabindex="-1"
      onkeydown={aoTeclado}
    >
      <div class="modal-header">
        <div class="modal-titulo-box">
          <span class="badge-editorial">{etiqueta}</span>
          <h3 id={tituloId}>{titulo}</h3>
        </div>
        <button type="button" class="btn-fechar" onclick={onFechar}>×</button>
      </div>

      {@render children()}
    </div>
  </div>
{/if}
