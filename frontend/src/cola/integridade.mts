// filepath: frontend/src/cola/integridade.mts
// ============================================================================
// Integridade de payload — o checksum que as versões e os pacotes usam.
//
// FNV-1a de 32 bits, em hex. Serve para DETECTAR CORRUPÇÃO de bytes (disco,
// cota de navegador, arquivo mal copiado), não é segurança: não há adversário
// aqui, e a decisão 7 do PLANO-CRDT-HISTORICO-VERSOES.md proíbe criptografia no
// escopo inicial. Uma verdade só para os dois formatos (versão e `.artbook`).
// ============================================================================

export function checksum(bytes: Uint8Array): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < bytes.length; i += 1) {
        h ^= bytes[i];
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
}
