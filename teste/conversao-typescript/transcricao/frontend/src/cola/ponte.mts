// filepath: web/src/cola/ponte.mjs
// Atualiza um Y.Text a partir da marcação editada no contenteditable.
// Calcula um único trecho comum e altera só o miolo que mudou.

/** Retorna { inicio, remover, inserir } para transformar `anterior` em `novo`. */
export function deltaDeTexto(anterior: string | unknown[], novo: string | unknown[]) {
    anterior = String(anterior ?? '');
    novo = String(novo ?? '');
    let inicio = 0;
    const limitePrefixo = Math.min(anterior.length, novo.length);
    while (inicio < limitePrefixo && anterior[inicio] === novo[inicio]) inicio += 1;
    // Não separar um par substituto (emoji) entre o prefixo e o trecho alterado.
    if (inicio > 0 && inicio < anterior.length
        && anterior.charCodeAt(inicio - 1) >= 0xD800 && anterior.charCodeAt(inicio - 1) <= 0xDBFF
        && anterior.charCodeAt(inicio) >= 0xDC00 && anterior.charCodeAt(inicio) <= 0xDFFF) {
        inicio -= 1;
    }

    let fimAnterior = anterior.length;
    let fimNovo = novo.length;
    while (fimAnterior > inicio && fimNovo > inicio
        && anterior[fimAnterior - 1] === novo[fimNovo - 1]) {
        fimAnterior -= 1;
        fimNovo -= 1;
    }
    // A mesma proteção na fronteira do sufixo.
    if (fimAnterior > inicio && fimAnterior < anterior.length
        && anterior.charCodeAt(fimAnterior - 1) >= 0xD800 && anterior.charCodeAt(fimAnterior - 1) <= 0xDBFF
        && anterior.charCodeAt(fimAnterior) >= 0xDC00 && anterior.charCodeAt(fimAnterior) <= 0xDFFF) {
        fimAnterior -= 1;
        fimNovo -= 1;
    }

    return {
        inicio,
        remover: fimAnterior - inicio,
        inserir: novo.slice(inicio, fimNovo),
    };
}

/** Aplica o menor delta possível no Y.Text. Devolve operações efetivas (0–2). */
export function aplicarDeltaYText(ytext: {
    toString: () => string;
    doc: { transact: (fn: () => void, origem?: unknown) => void } | null;
    delete: (pos: number, len: number) => void;
    insert: (pos: number, texto: string) => void;
}, novo: string, origem: unknown) {
    const delta = deltaDeTexto(ytext.toString(), novo);
    if (delta.remover === 0 && delta.inserir === '') return 0;
    ytext.doc?.transact(() => {
        if (delta.remover) ytext.delete(delta.inicio, delta.remover);
        if (delta.inserir) ytext.insert(delta.inicio, delta.inserir);
    }, origem);
    return Number(delta.remover > 0) + Number(delta.inserir.length > 0);
}
