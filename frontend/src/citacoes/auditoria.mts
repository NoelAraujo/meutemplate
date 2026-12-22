// Auditoria de bibliografia: função pura sobre o modelo de blocos (sem DOM).
//
//   1. referência nunca citada            (ABNT: só entra na lista o que foi citado)
//   2. \cite/\ref com chave inexistente   (com sugestão por distância de edição)
//   3. campos obrigatórios faltando       (ano, editora/local, data de acesso)
//
// Cada achado carrega blocoId/campo/inicio/fim para a UI saltar ao trecho.

import { analisarBibTeX } from '../bibtex.mts';

export type TipoAchado = 'referencia-nao-citada' | 'citacao-quebrada' | 'referencia-cruzada-quebrada' | 'campo-faltando';

export interface Achado {
    tipo: TipoAchado;
    gravidade: 'erro' | 'aviso';
    blocoId: string;
    /** Campo raiz em `bloco.dados` onde está o trecho. */
    campo: string;
    /** Caminho dentro de campo aninhado (array/objeto), ex. `celulas.2`; '' se o campo é string. */
    caminho: string;
    /** Intervalo da chave dentro do texto do campo (-1 quando não se aplica). */
    inicio: number;
    fim: number;
    /** Chave citada / chave da referência. */
    chave: string;
    /** Chave mais parecida que existe, quando houver. */
    sugestao?: string;
    /** Para `campo-faltando`: ex. 'ano', 'editora', 'local', 'data de acesso'. */
    faltando?: string;
    mensagem: string;
}

export interface BlocoAuditavel { id: string; tipo: string; dados?: Record<string, unknown> }
export interface DocumentoAuditavel { blocks: BlocoAuditavel[]; nocite?: unknown }

const RE_CITE = /\\(?:citeonline|cite|citep|citet)\s*(?:\[[^\]]*\]\s*){0,2}\{([^}]*)\}/gu;
const RE_REF = /\\(?:eqref|autoref|ref|pageref|cref)\s*\{([^}]*)\}/gu;
const RE_LABEL = /\\label\s*\{([^}]*)\}/gu;

const ignorado = (campo: string) => campo.startsWith('_revisao_') || campo.startsWith('_revisaoResposta_');

interface Trecho { campo: string; caminho: string; texto: string }

function* trechosDe(valor: unknown, campo: string, caminho: string): Generator<Trecho> {
    if (typeof valor === 'string') yield { campo, caminho, texto: valor };
    else if (Array.isArray(valor)) for (let i = 0; i < valor.length; i++) yield* trechosDe(valor[i], campo, caminho ? `${caminho}.${i}` : String(i));
    else if (valor && typeof valor === 'object') {
        for (const [k, v] of Object.entries(valor)) yield* trechosDe(v, campo, caminho ? `${caminho}.${k}` : k);
    }
}

function* trechosDoBloco(bloco: BlocoAuditavel): Generator<Trecho> {
    for (const [campo, valor] of Object.entries(bloco.dados ?? {})) {
        if (ignorado(campo)) continue;
        yield* trechosDe(valor, campo, '');
    }
}

/** Distância de Levenshtein (insensível a caixa). */
export function distanciaEdicao(a: string, b: string): number {
    const x = a.toLowerCase(), y = b.toLowerCase();
    let ant = Array.from({ length: y.length + 1 }, (_, j) => j);
    for (let i = 1; i <= x.length; i++) {
        const atual = [i];
        for (let j = 1; j <= y.length; j++) {
            atual[j] = Math.min(ant[j] + 1, atual[j - 1] + 1, ant[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
        }
        ant = atual;
    }
    return ant[y.length];
}

/** Chave existente mais parecida com `chave`, ou undefined se nenhuma estiver perto. */
export function sugerirChave(chave: string, existentes: Iterable<string>): string | undefined {
    const limite = Math.max(2, Math.floor(chave.length / 3));
    let melhor: string | undefined;
    let menor = Infinity;
    for (const c of existentes) {
        const d = distanciaEdicao(chave, c);
        if (d < menor) { menor = d; melhor = c; }
    }
    return melhor !== undefined && menor <= limite ? melhor : undefined;
}

interface Uso { blocoId: string; campo: string; caminho: string; inicio: number; fim: number; chave: string }

/** Chaves dentro de `{a, b}`, com o deslocamento de cada uma no texto. */
function usosEm(texto: string, re: RegExp, bloco: BlocoAuditavel, t: Trecho): Uso[] {
    const usos: Uso[] = [];
    for (const m of texto.matchAll(re)) {
        const abre = m.index + m[0].lastIndexOf('{') + 1;
        let desloc = 0;
        for (const parte of m[1].split(',')) {
            const chave = parte.trim();
            if (chave) {
                const inicio = abre + desloc + parte.indexOf(chave);
                usos.push({ blocoId: bloco.id, campo: t.campo, caminho: t.caminho, inicio, fim: inicio + chave.length, chave });
            }
            desloc += parte.length + 1;
        }
    }
    return usos;
}

const tem = (v: unknown) => String(v ?? '').trim() !== '';
const ehURL = (s: string) => /https?:\/\/|\\url\{|www\./iu.test(s);
const temAcesso = (s: string) => /acesso\s+em|accessed|urldate/iu.test(s);

/** Rótulos dos campos exigidos que faltam em uma referência (lista vazia = completa). */
export function camposFaltando(dados: Record<string, unknown>): string[] {
    const faltam: string[] = [];
    const entrada = analisarBibTeX(String(dados.bibtex ?? ''));
    if (entrada) {
        const c = entrada.campos;
        const t = (n: string) => tem(c[n]);
        const tipo = entrada.tipo.toLowerCase();
        if (!t('author') && !t('editor') && !t('organization') && !t('institution')) faltam.push('autor');
        if (!t('title')) faltam.push('título');
        if (!t('year') && !(t('date') && /\d{4}/u.test(c.date))) faltam.push('ano');
        if (['book', 'inbook', 'incollection', 'inproceedings', 'proceedings'].includes(tipo)) {
            if (!t('publisher')) faltam.push('editora');
            if (!t('address') && !t('location')) faltam.push('local');
        }
        if (['article'].includes(tipo) && !t('journal') && !t('journaltitle')) faltam.push('periódico');
        if (['phdthesis', 'mastersthesis', 'thesis'].includes(tipo) && !t('school') && !t('institution')) faltam.push('instituição');
        const texto = Object.values(c).join(' ');
        const online = t('url') || ehURL(String(c.howpublished ?? '')) || ehURL(String(c.note ?? ''));
        if (online && !t('urldate') && !temAcesso(texto)) faltam.push('data de acesso');
        return faltam;
    }
    if (!tem(dados.autor) && !tem(dados.titulo)) faltam.push('autor');
    if (!tem(dados.titulo)) faltam.push('título');
    if (!tem(dados.ano) && !/\b\d{4}\b/u.test(String(dados.detalhes ?? ''))) faltam.push('ano');
    const det = String(dados.detalhes ?? '');
    if (ehURL(det) && !temAcesso(det)) faltam.push('data de acesso');
    return faltam;
}

/** Roda as três verificações e devolve os achados, na ordem do documento. */
export function auditarBibliografia(doc: DocumentoAuditavel): Achado[] {
    const achados: Achado[] = [];
    const refs = doc.blocks.filter((b) => b.tipo === 'referencia');
    const chavesRef = new Set(refs.map((b) => String(b.dados?.chave ?? '').trim()).filter(Boolean));
    const etiquetas = new Set<string>();
    const citacoes: Uso[] = [];
    const cruzadas: Uso[] = [];

    for (const bloco of doc.blocks) {
        const et = String(bloco.dados?.etiqueta ?? '').trim();
        if (et) etiquetas.add(et);
        if (bloco.tipo === 'referencia') continue;
        for (const t of trechosDoBloco(bloco)) {
            for (const m of t.texto.matchAll(RE_LABEL)) if (m[1].trim()) etiquetas.add(m[1].trim());
            citacoes.push(...usosEm(t.texto, RE_CITE, bloco, t));
            cruzadas.push(...usosEm(t.texto, RE_REF, bloco, t));
        }
    }

    for (const u of citacoes) {
        if (chavesRef.has(u.chave)) continue;
        const sugestao = sugerirChave(u.chave, chavesRef);
        achados.push({
            tipo: 'citacao-quebrada', gravidade: 'erro', ...u, sugestao,
            mensagem: `Citação \\cite{${u.chave}} não tem referência${sugestao ? `; você quis dizer "${sugestao}"?` : '.'}`,
        });
    }
    for (const u of cruzadas) {
        if (etiquetas.has(u.chave)) continue;
        const sugestao = sugerirChave(u.chave, etiquetas);
        achados.push({
            tipo: 'referencia-cruzada-quebrada', gravidade: 'erro', ...u, sugestao,
            mensagem: `\\ref{${u.chave}} aponta para uma etiqueta inexistente${sugestao ? `; você quis dizer "${sugestao}"?` : '.'}`,
        });
    }

    if (!doc.nocite) {
        const citadas = new Set(citacoes.map((u) => u.chave));
        for (const b of refs) {
            const chave = String(b.dados?.chave ?? '').trim();
            if (!chave || citadas.has(chave)) continue;
            achados.push({
                tipo: 'referencia-nao-citada', gravidade: 'aviso', blocoId: b.id, campo: 'chave', caminho: '',
                inicio: -1, fim: -1, chave,
                mensagem: `A referência "${chave}" nunca é citada; pela ABNT ela não pode constar na lista.`,
            });
        }
    }

    for (const b of refs) {
        const chave = String(b.dados?.chave ?? '').trim();
        for (const faltando of camposFaltando(b.dados ?? {})) {
            achados.push({
                tipo: 'campo-faltando', gravidade: 'aviso', blocoId: b.id, campo: b.dados?.bibtex ? 'bibtex' : 'detalhes',
                caminho: '', inicio: -1, fim: -1, chave, faltando,
                mensagem: `A referência "${chave}" está sem ${faltando}.`,
            });
        }
    }

    const ordem = new Map(doc.blocks.map((b, i) => [b.id, i]));
    return achados.sort((a, b) => (ordem.get(a.blocoId) ?? 0) - (ordem.get(b.blocoId) ?? 0) || a.inicio - b.inicio);
}

/** Texto do campo com a chave do achado trocada por `nova`; null se o trecho mudou ou o campo é aninhado. */
export function aplicarChaveSugerida(doc: DocumentoAuditavel, achado: Achado, nova: string): string | null {
    if (achado.caminho !== '' || achado.inicio < 0) return null;
    const valor = doc.blocks.find((b) => b.id === achado.blocoId)?.dados?.[achado.campo];
    if (typeof valor !== 'string' || valor.slice(achado.inicio, achado.fim) !== achado.chave) return null;
    return valor.slice(0, achado.inicio) + nova + valor.slice(achado.fim);
}
