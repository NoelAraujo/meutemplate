// Instrumentação local, descartável e limitada. Os registros podem ser
// apagados sem remover este código nem interferir no estado do documento.
const CHAVE = 'artbook-diagnosticos-v1';
const MAX_REGISTROS = 500;

export interface RegistroDiagnostico {
    instante: string;
    area: string;
    evento: string;
    [campo: string]: unknown;
}

export interface APIDiagnosticos {
    listar(): RegistroDiagnostico[];
    ultimos(quantidade?: number): RegistroDiagnostico[];
    limpar(): void;
    exportar(): string;
}

declare global {
    interface Window {
        artbookDiagnosticos?: APIDiagnosticos;
    }
}

function ehRegistroDiagnostico(valor: unknown): valor is RegistroDiagnostico {
    if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return false;
    const registro = valor as Record<string, unknown>;
    return typeof registro.instante === 'string'
        && typeof registro.area === 'string'
        && typeof registro.evento === 'string';
}

function lerRegistros(): RegistroDiagnostico[] {
    try {
        const valor: unknown = JSON.parse(globalThis.localStorage?.getItem(CHAVE) || '[]');
        return Array.isArray(valor) ? valor.filter(ehRegistroDiagnostico) : [];
    } catch {
        return [];
    }
}

/** Registra metadados técnicos locais; callers não devem passar texto do projeto. */
export function registrarDiagnostico(
    area: string,
    evento: string,
    dados: Readonly<Record<string, unknown>> = {},
): RegistroDiagnostico {
    const registro: RegistroDiagnostico = {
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
        window.dispatchEvent(new CustomEvent<RegistroDiagnostico>('artbook:diagnostico', { detail: registro }));
    }
    if (typeof console !== 'undefined') {
        const ehFalha = evento.startsWith('falha') || evento.includes('erro')
            || String(dados.erro || dados.motivo || '').length > 0;
        const ehAviso = evento.includes('aviso') || evento.includes('desconhecido');
        const prefixo = `[artbook:${area}] ${evento}`;
        if (ehFalha) console.error(prefixo, dados);
        else if (ehAviso) console.warn(prefixo, dados);
        else if (['sala', 'cola', 'cola-dados', 'editor', 'sinalizacao'].includes(area)) console.info(prefixo, dados);
        else console.debug(prefixo, dados);
    }
    return registro;
}

export function limparDiagnosticos(): void {
    try { globalThis.localStorage?.removeItem(CHAVE); } catch { /* storage indisponível */ }
}

export function exportarDiagnosticos(): string {
    return JSON.stringify(lerRegistros(), null, 2);
}

export function ultimosDiagnosticos(quantidade = 20): RegistroDiagnostico[] {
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
