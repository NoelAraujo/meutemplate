// filepath: frontend/src/cola/historico.mts
// ============================================================================
// VERSÕES NOMEADAS — o histórico durável, separado do desfazer.
//
// Implementa os checkpoints CP1 e CP2 do
// `docs/arquitetura/PLANO-CRDT-HISTORICO-VERSOES.md`.
//
// Duas ideias governam este módulo:
//
// 1. **Versão não é undo.** O `Y.UndoManager` (Ctrl+Z) é uma pilha de operações
//    recentes; uma versão é um registro durável, com data e rótulo, que pode
//    ser lido e reconstruído muito depois (decisão 3 do plano).
//
// 2. **Restaurar não é repor bytes.** O Yjs é add-only: reaplicar um update
//    antigo num documento vivo é no-op. Então a versão guarda os BYTES
//    (`Y.encodeStateAsUpdate`) para RECONSTRUIR aquele estado num documento
//    novo; restaurar no documento vivo é uma operação NOVA (CP0.4/CP3.3) —
//    responsabilidade de quem chama, não deste módulo.
//
// Por que bytes completos, e não `Y.snapshot`: o `createDocFromSnapshot` exige
// `gc: false` no documento de origem (verificado em runtime: lança
// "Garbage-collection must be disabled in `originDoc`!"). O `criarDoc()` do
// projeto usa o GC padrão, e desligá-lo custa memória. O plano já prevê esta
// escolha em CP1.3 ("snapshot completo imutável"). Se um dia o documento passar
// a nascer com `gc: false`, dá para trocar por snapshots sem mudar a API.
//
// Módulo PURO: sem DOM e sem IndexedDB embutido. O armazenamento entra por
// parâmetro (`ArmazemDeVersoes`), o que permite testar o serviço inteiro no
// Node com o armazém em memória.
// ============================================================================

import { Y } from '../../vendor/cola/cola.mjs';
import type { ColaDoc } from '../../vendor/cola/cola.mjs';
import { VERSAO_FORMATO, criarDoc, lerBlocks, meta } from './doc.ts';
import type { BlocoLido } from './doc.ts';
import { PERFIL_PADRAO, VERSAO_PERFIL } from '../perfis/documento.mts';
import { paraNDJSON, serializar } from '../projeto.mts';
import type { DocumentoSerializavel } from '../projeto.mts';
import { checksum } from './integridade.mts';

// ---------------------------------------------------------------------------
// Identidade
// ---------------------------------------------------------------------------

/** Id de versão. Curto, ordenável por tempo e sem relação com o conteúdo. */
export const novoIdVersao = (): string =>
    `v${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// ---------------------------------------------------------------------------
// A versão
// ---------------------------------------------------------------------------

/** Metadados de uma versão: o que a listagem mostra, sem carregar o payload. */
export interface MetaVersao {
    id: string;
    /** Data local em ISO 8601. */
    criadaEm: string;
    rotulo: string;
    /** Nome opcional digitado pelo aluno; nunca conta ou e-mail (decisão 7). */
    autor: string | null;
    /** Versão do ESQUEMA do documento no momento da captura. */
    formato: number;
    /** Tamanho do payload em bytes. */
    tamanho: number;
    checksum: string;
}

/** Versão completa: metadados + o payload reconstruível + a prévia legível. */
export interface Versao extends MetaVersao {
    /** Bytes do Y.Doc — é o que reconstrói o documento (CP1.3). */
    update: Uint8Array;
    /** Render NDJSON canônico, para prévia e comparação legível (CP2.4). */
    ndjson: string;
}

export interface OpcoesVersao {
    rotulo?: string;
    autor?: string | null;
    agora?: Date;
    id?: string;
}

/**
 * O documento Yjs como o `projeto.mts` o serializa. Os dados de documento que
 * moram no `meta` (perfil, literal, nocite, metadados acadêmicos) entram aqui
 * para a prévia sair igual ao que o aluno vê; ausentes, valem os padrões.
 */
export function documentoDoYjs(doc: ColaDoc): DocumentoSerializavel {
    const m = meta(doc);
    const estilo = m.get('estilo') as { id?: unknown; versao?: unknown } | null | undefined;
    return {
        blocks: lerBlocks(doc).map(({ coluna, ...bloco }) => ({ ...bloco, coluna: coluna ?? undefined })),
        literal: !!m.get('literal'),
        nocite: !!m.get('nocite'),
        estilo: estilo && typeof estilo.id === 'string' && Number.isInteger(estilo.versao)
            ? { id: estilo.id, versao: estilo.versao as number }
            : { id: PERFIL_PADRAO, versao: VERSAO_PERFIL },
        metadadosAcademicos: (m.get('metadadosAcademicos') as Record<string, unknown> | null | undefined) ?? {},
    };
}

/** Captura o estado ATUAL do documento como uma versão. Não muta o documento. */
export function criarVersao(doc: ColaDoc, {
    rotulo = '', autor = null, agora = new Date(), id = novoIdVersao(),
}: OpcoesVersao = {}): Versao {
    const update = Y.encodeStateAsUpdate(doc);
    return {
        id,
        criadaEm: agora.toISOString(),
        rotulo,
        autor,
        formato: VERSAO_FORMATO,
        tamanho: update.byteLength,
        checksum: checksum(update),
        update,
        ndjson: paraNDJSON(serializar(documentoDoYjs(doc))),
    };
}

/** O payload ainda bate com o checksum gravado? */
export function conferirIntegridade(versao: Versao): boolean {
    return checksum(versao.update) === versao.checksum;
}

/**
 * Reconstrói o documento COMO ELE ERA na versão, num documento novo. É a
 * operação de "ver a versão" (CP2.5) e a base da restauração (CP3.3).
 */
export function abrirComoDocumento(versao: Versao): ColaDoc {
    const doc = criarDoc();
    Y.applyUpdate(doc, versao.update);
    return doc;
}

// ---------------------------------------------------------------------------
// Comparação legível (CP2.4)
// ---------------------------------------------------------------------------

export interface DiferencaBloco { id: string; tipo: string; campos: string[] }

export interface Comparacao {
    adicionados: Array<{ id: string; tipo: string }>;
    removidos: Array<{ id: string; tipo: string }>;
    alterados: DiferencaBloco[];
}

const camposDiferentes = (antes: BlocoLido, depois: BlocoLido): string[] => {
    const chaves = new Set([...Object.keys(antes.dados || {}), ...Object.keys(depois.dados || {})]);
    const diferentes = [...chaves]
        .filter((chave) => JSON.stringify(antes.dados?.[chave]) !== JSON.stringify(depois.dados?.[chave]));
    if (antes.tipo !== depois.tipo) diferentes.push('tipo');
    if ((antes.coluna ?? null) !== (depois.coluna ?? null)) diferentes.push('coluna');
    return diferentes.sort();
};

/**
 * Comparação POR BLOCO entre a versão e o documento atual. É o "diff legível"
 * de CP2.4: diz quais blocos entraram, saíram e quais campos mudaram — sem
 * alegar autoria, que o arquivo editado fora do site não tem.
 */
export function comparar(versao: Versao, doc: ColaDoc): Comparacao {
    const indexar = (d: ColaDoc) => new Map(lerBlocks(d).map((b) => [b.id, b]));
    const antes = indexar(abrirComoDocumento(versao));
    const depois = indexar(doc);
    const adicionados: Comparacao['adicionados'] = [];
    const removidos: Comparacao['removidos'] = [];
    const alterados: DiferencaBloco[] = [];
    for (const [id, bloco] of depois) {
        if (!antes.has(id)) adicionados.push({ id, tipo: bloco.tipo });
    }
    for (const [id, bloco] of antes) {
        if (!depois.has(id)) removidos.push({ id, tipo: bloco.tipo });
    }
    for (const [id, bloco] of depois) {
        const anterior = antes.get(id);
        if (!anterior) continue;
        const campos = camposDiferentes(anterior, bloco);
        if (campos.length) alterados.push({ id, tipo: bloco.tipo, campos });
    }
    return { adicionados, removidos, alterados };
}

// ---------------------------------------------------------------------------
// Armazenamento (CP1.1 / CP1.4)
// ---------------------------------------------------------------------------

/**
 * Contrato do armazenamento. A UI e o serviço só conhecem isto; o IndexedDB é
 * um detalhe atrás dele (e por isso o serviço inteiro roda no Node).
 */
export interface ArmazemDeVersoes {
    gravar(versao: Versao): Promise<void>;
    /** Metadados, mais recentes primeiro. Não carrega payload. */
    listar(): Promise<MetaVersao[]>;
    ler(id: string): Promise<Versao | null>;
    renomear(id: string, rotulo: string): Promise<boolean>;
    excluir(id: string): Promise<boolean>;
}

const metaDe = (versao: Versao): MetaVersao => {
    const { update, ndjson, ...resto } = versao;
    void update;
    void ndjson;
    return resto;
};

const copiar = (versao: Versao): Versao => ({ ...versao, update: versao.update.slice() });

const porDataDecrescente = (a: MetaVersao, b: MetaVersao): number =>
    b.criadaEm.localeCompare(a.criadaEm) || b.id.localeCompare(a.id);

/** Armazém em memória — o dos testes e o de quem não tem IndexedDB. */
export function criarArmazemEmMemoria(inicial: Versao[] = []): ArmazemDeVersoes {
    const porId = new Map(inicial.map((versao) => [versao.id, copiar(versao)]));
    return {
        async gravar(versao) { porId.set(versao.id, copiar(versao)); },
        async listar() { return [...porId.values()].map(metaDe).sort(porDataDecrescente); },
        async ler(id) { const versao = porId.get(id); return versao ? copiar(versao) : null; },
        async renomear(id, rotulo) {
            const versao = porId.get(id);
            if (!versao) return false;
            versao.rotulo = rotulo;
            return true;
        },
        async excluir(id) { return porId.delete(id); },
    };
}

/** Banco das versões de um projeto — separado do banco da sala (CP1.1). */
export const nomeDoBancoDeVersoes = (projetoId: string): string => `artbook-versoes-${projetoId}`;

const LOJA = 'versoes';

/**
 * Armazém durável em IndexedDB: um banco por projeto, com uma loja própria.
 *
 * Fica FORA das tabelas internas do `y-indexeddb` de propósito (CP1.1): a
 * biblioteca pode mudar o layout dela, e as versões não podem depender disso.
 * Metadados e payload vão no MESMO registro, gravados numa transação só, para
 * nunca existir versão listada cujo conteúdo não foi gravado (CP1.4).
 *
 * Nota: este adaptador depende do navegador e NÃO é coberto pelos testes
 * isolados (o Node não tem IndexedDB). Precisa de teste de navegador.
 */
export function criarArmazemIndexedDB(
    projetoId: string,
    { indexedDB: idb = globalThis.indexedDB }: { indexedDB?: IDBFactory } = {},
): ArmazemDeVersoes {
    const abrir = (): Promise<IDBDatabase> => new Promise((resolver, rejeitar) => {
        const pedido = idb.open(nomeDoBancoDeVersoes(projetoId), 1);
        pedido.onupgradeneeded = () => {
            const db = pedido.result;
            if (!db.objectStoreNames.contains(LOJA)) db.createObjectStore(LOJA, { keyPath: 'id' });
        };
        pedido.onsuccess = () => resolver(pedido.result);
        pedido.onerror = () => rejeitar(pedido.error ?? new Error('falha ao abrir o banco de versões'));
    });

    const executar = async <T,>(
        modo: IDBTransactionMode,
        operacao: (loja: IDBObjectStore) => IDBRequest,
    ): Promise<T> => {
        const db = await abrir();
        try {
            return await new Promise<T>((resolver, rejeitar) => {
                const transacao = db.transaction(LOJA, modo);
                const pedido = operacao(transacao.objectStore(LOJA));
                transacao.oncomplete = () => resolver(pedido.result as T);
                transacao.onerror = () => rejeitar(transacao.error ?? new Error('falha na transação de versões'));
                transacao.onabort = () => rejeitar(transacao.error ?? new Error('transação de versões abortada'));
            });
        } finally {
            db.close();
        }
    };

    return {
        async gravar(versao) { await executar('readwrite', (loja) => loja.put(copiar(versao))); },
        async listar() {
            const todas = await executar<Versao[]>('readonly', (loja) => loja.getAll());
            return todas.map(metaDe).sort(porDataDecrescente);
        },
        async ler(id) {
            const versao = await executar<Versao | undefined>('readonly', (loja) => loja.get(id));
            return versao ?? null;
        },
        async renomear(id, rotulo) {
            const versao = await executar<Versao | undefined>('readonly', (loja) => loja.get(id));
            if (!versao) return false;
            await executar('readwrite', (loja) => loja.put({ ...versao, rotulo }));
            return true;
        },
        async excluir(id) {
            const versao = await executar<Versao | undefined>('readonly', (loja) => loja.get(id));
            if (!versao) return false;
            await executar('readwrite', (loja) => loja.delete(id));
            return true;
        },
    };
}

// ---------------------------------------------------------------------------
// O serviço (CP2.1)
// ---------------------------------------------------------------------------

export interface OpcoesServico {
    armazem: ArmazemDeVersoes;
    agora?: () => Date;
    novoId?: () => string;
    aoDiagnosticar?: (area: string, evento: string, dados?: Record<string, unknown>) => void;
}

/**
 * As operações de histórico, sem acoplar IndexedDB ao componente visual
 * (CP2.1). Nada aqui toca o documento vivo além de LER: criar versão captura,
 * `preVisualizar`/`comparar` leem, e restaurar fica com quem chama.
 */
export function criarServicoDeVersoes({
    armazem,
    agora = () => new Date(),
    novoId = novoIdVersao,
    aoDiagnosticar = () => {},
}: OpcoesServico) {
    return {
        async criar(doc: ColaDoc, { rotulo = '', autor = null }: { rotulo?: string; autor?: string | null } = {}): Promise<Versao> {
            const versao = criarVersao(doc, { rotulo, autor, agora: agora(), id: novoId() });
            await armazem.gravar(versao);
            aoDiagnosticar('historico', 'versao-criada', { id: versao.id, tamanho: versao.tamanho });
            return versao;
        },
        listar: (): Promise<MetaVersao[]> => armazem.listar(),
        ler: (id: string): Promise<Versao | null> => armazem.ler(id),
        async renomear(id: string, rotulo: string): Promise<boolean> {
            const mudou = await armazem.renomear(id, rotulo);
            if (mudou) aoDiagnosticar('historico', 'versao-renomeada', { id });
            return mudou;
        },
        async excluir(id: string): Promise<boolean> {
            const apagou = await armazem.excluir(id);
            if (apagou) aoDiagnosticar('historico', 'versao-excluida', { id });
            return apagou;
        },
        /** O documento da versão, para prévia — não toca no documento vivo (CP2.5). */
        async preVisualizar(id: string): Promise<ColaDoc | null> {
            const versao = await armazem.ler(id);
            return versao ? abrirComoDocumento(versao) : null;
        },
        async comparar(id: string, doc: ColaDoc): Promise<Comparacao | null> {
            const versao = await armazem.ler(id);
            return versao ? comparar(versao, doc) : null;
        },
    };
}

export type ServicoDeVersoes = ReturnType<typeof criarServicoDeVersoes>;
