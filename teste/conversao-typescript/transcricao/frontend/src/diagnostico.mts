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
export function registrarDiagnostico(area: string, evento: string, dados: Record<string, unknown> = {}) {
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
    if (typeof console !== 'undefined') {
        const ehFalha = evento.startsWith('falha') || evento.includes('erro') || String(dados?.erro || dados?.motivo || '').length > 0;
        const ehAviso = evento.includes('aviso') || evento.includes('desconhecido');
        const prefixo = `[artbook:${area}] ${evento}`;
        if (ehFalha) console.error(prefixo, dados);
        else if (ehAviso) console.warn(prefixo, dados);
        else if (['sala', 'cola', 'cola-dados', 'editor', 'sinalizacao'].includes(area)) console.info(prefixo, dados);
        else console.debug(prefixo, dados);
    }
    return registro;
}

export function limparDiagnosticos() {
    try { globalThis.localStorage?.removeItem(CHAVE); } catch { /* storage indisponível */ }
}

export function exportarDiagnosticos() {
    return JSON.stringify(lerRegistros(), null, 2);
}

export function ultimosDiagnosticos(quantidade = 20) {
    return lerRegistros().slice(-quantidade);
}

if (typeof window !== 'undefined' && !window.artbookDiagnosticos) {
    window.artbookDiagnosticos = Object.freeze({
        listar: lerRegistros,
        ultimos: ultimosDiagnosticos,
        limpar: limparDiagnosticos,
        exportar: exportarDiagnosticos,
    });
}

