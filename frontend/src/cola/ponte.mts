// filepath: web/src/cola/ponte.mts
// Atualiza um Y.Text a partir da marcação editada no contenteditable.
// Calcula um único trecho comum e altera só o miolo que mudou.

import type { ColaDoc, ColaText } from '../../vendor/cola/cola.mjs';

interface TextoYjs extends ColaText {
    delete(index: number, length: number): void;
    readonly doc: ColaDoc;
}

interface TextoDelta {
    inicio: number;
    remover: number;
    inserir: string;
}

/** Retorna { inicio, remover, inserir } para transformar `anterior` em `novo`. */
export function deltaDeTexto(anterior: unknown, novo: unknown): TextoDelta {
    const sAnterior = String(anterior ?? '');
    const sNovo = String(novo ?? '');
    let inicio = 0;
    const limitePrefixo = Math.min(sAnterior.length, sNovo.length);
    while (inicio < limitePrefixo && sAnterior[inicio] === sNovo[inicio]) inicio += 1;
    // Não separar um par substituto (emoji) entre o prefixo e o trecho alterado.
    if (inicio > 0 && inicio < sAnterior.length
        && sAnterior.charCodeAt(inicio - 1) >= 0xD800 && sAnterior.charCodeAt(inicio - 1) <= 0xDBFF
        && sAnterior.charCodeAt(inicio) >= 0xDC00 && sAnterior.charCodeAt(inicio) <= 0xDFFF) {
        inicio -= 1;
    }

    let fimAnterior = sAnterior.length;
    let fimNovo = sNovo.length;
    while (fimAnterior > inicio && fimNovo > inicio
        && sAnterior[fimAnterior - 1] === sNovo[fimNovo - 1]) {
        fimAnterior -= 1;
        fimNovo -= 1;
    }
    // A mesma proteção na fronteira do sufixo.
    if (fimAnterior > inicio && fimAnterior < sAnterior.length
        && sAnterior.charCodeAt(fimAnterior - 1) >= 0xD800 && sAnterior.charCodeAt(fimAnterior - 1) <= 0xDBFF
        && sAnterior.charCodeAt(fimAnterior) >= 0xDC00 && sAnterior.charCodeAt(fimAnterior) <= 0xDFFF) {
        fimAnterior -= 1;
        fimNovo -= 1;
    }

    return {
        inicio,
        remover: fimAnterior - inicio,
        inserir: sNovo.slice(inicio, fimNovo),
    };
}

/** Aplica o menor delta possível no Y.Text. Devolve operações efetivas (0–2). */
export function aplicarDeltaYText(ytext: ColaText, novo: unknown, origem?: unknown): number {
    const t = ytext as unknown as TextoYjs;
    const delta = deltaDeTexto(t.toString(), novo);
    if (delta.remover === 0 && delta.inserir === '') return 0;
    t.doc.transact(() => {
        if (delta.remover) t.delete(delta.inicio, delta.remover);
        if (delta.inserir) t.insert(delta.inicio, delta.inserir);
    }, origem);
    return Number(delta.remover > 0) + Number(delta.inserir.length > 0);
}
