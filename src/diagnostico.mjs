// Instrumentação local, descartável e limitada. Os registros podem ser
// apagados sem remover este código nem interferir no estado do documento.
const CHAVE = 'artbook-diagnosticos-v1';
const MAX_REGISTROS = 500;

function lerRegistros() {
    try {
        const valor = JSON.parse(globalThis.localStorage?.getItem(CHAVE) || '[]');
        return Array.isArray(valor) ? valor : [];
    } catch {
        return [];
    }
}

/** Registra metadados técnicos locais; callers não devem passar texto do projeto. */
export function registrarDiagnostico(area, evento, dados = {}) {
    const registro = {
        instante: new Date().toISOString(),
        area,
        evento,
        ...dados,
    };
    try {
        const registros = lerRegistros();
        registros.push(registro);
        if (registros.length > MAX_REGISTROS) registros.splice(0, registros.length - MAX_REGISTROS);
        globalThis.localStorage?.setItem(CHAVE, JSON.stringify(registros));
    } catch {
        // Quota, modo privado ou bloqueio de storage não pode quebrar o app.
    }
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
        window.dispatchEvent(new CustomEvent('artbook:diagnostico', { detail: registro }));
    }
    return registro;
}

export function limparDiagnosticos() {
    try { globalThis.localStorage?.removeItem(CHAVE); } catch { /* storage indisponível */ }
}

export function exportarDiagnosticos() {
    return JSON.stringify(lerRegistros(), null, 2);
}

if (typeof window !== 'undefined' && !window.artbookDiagnosticos) {
    window.artbookDiagnosticos = Object.freeze({
        listar: lerRegistros,
        limpar: limparDiagnosticos,
        exportar: exportarDiagnosticos,
    });
}
