<!-- QR Code estático de demonstração (não codifica nenhum pagamento real). -->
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

<style>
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
</style>
