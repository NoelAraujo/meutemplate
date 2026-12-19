// filepath: frontend/src/cola/pacote.mts
// ============================================================================
// PACOTES `.artbook` — levar o projeto num arquivo e UNIR dois arquivos.
//
// Implementa a decisão 6 e o CP5.6 do
// `docs/arquitetura/PLANO-CRDT-HISTORICO-VERSOES.md`.
//
// O problema que isto resolve: dois alunos levaram o mesmo projeto embora,
// editaram sem rede e agora precisam juntar. Unir dois NDJSON **não** é seguro
// (decisão 5): o NDJSON tem o estado visível, mas não os identificadores, os
// vetores de estado e a história de operações que o CRDT precisa para saber o
// que veio antes do quê. Um pacote guarda os BYTES do Y.Doc (`update`), que
// carregam essa identidade causal.
//
// A união é o `Y.mergeUpdates`: comutativa, associativa e idempotente. É o
// MESMO mecanismo que a sala usa pela rede — o que os alunos fazem por arquivo
// é o que o `y-webrtc` faz a cada tecla. Por isso "unir pacotes" não é um
// caminho paralelo que pode divergir do caminho online.
//
// O container é JSON com o update em base64: legível, inspecionável e sem
// precisar de outro codec. O NDJSON continua sendo o formato de LEITURA humana;
// o `.artbook` é o de TRANSPORTE entre instalações.
// ============================================================================

import { Y } from '../../vendor/cola/cola.mjs';
import type { ColaDoc } from '../../vendor/cola/cola.mjs';
import { VERSAO_FORMATO, criarDoc, meta } from './doc.ts';
import { checksum } from './integridade.mts';

/** Marca do container, com versão — o NDJSON usa o mesmo padrão. */
export const FORMATO_PACOTE = 'artbook/pacote/1';

export interface ManifestoPacote {
    formato: string;
    /** Versão do ESQUEMA do documento que o update carrega. */
    versaoFormato: number;
    /** Projeto de origem. Unir pacotes de projetos diferentes é recusado. */
    projetoId: string | null;
    /**
     * O ENDEREÇO da sala, para quem abrir o arquivo num aparelho que nunca
     * esteve nela. Sem isto, o endereço só existe no `localStorage` de quem já
     * entrou — e um computador novo não teria como reencontrar os outros.
     */
    sala: string | null;
    /** O sinalizador daquela sala. Sem ele, o convite não se completa. */
    sinalizacao: string | null;
    criadoEm: string;
    autor: string | null;
    rotulo: string;
    /** Quantos pacotes foram unidos para formar este (1 = pacote original). */
    quantidade: number;
    /** Tamanho do payload em bytes. */
    tamanho: number;
    checksum: string;
}

export interface Pacote {
    manifesto: ManifestoPacote;
    update: Uint8Array;
}

export interface OpcoesEmpacotar {
    projetoId?: string | null;
    /** Endereço da sala, para o arquivo levar consigo. */
    sala?: string | null;
    sinalizacao?: string | null;
    autor?: string | null;
    rotulo?: string;
    agora?: Date;
}

export interface OpcoesUnir {
    rotulo?: string;
    autor?: string | null;
    agora?: Date;
}

/** Projeto de origem: o que veio por parâmetro, ou o que está no `meta`. */
const projetoDoDoc = (doc: ColaDoc, informado?: string | null): string | null => {
    if (informado !== undefined) return informado;
    const doMeta = meta(doc).get('projetoId');
    return typeof doMeta === 'string' ? doMeta : null;
};

/**
 * Empacota o estado ATUAL do documento para transporte. O update é o estado
 * completo (não um delta): quem recebe o arquivo pode estar começando do zero.
 */
export function empacotar(doc: ColaDoc, {
    projetoId, sala = null, sinalizacao = null, autor = null, rotulo = '', agora = new Date(),
}: OpcoesEmpacotar = {}): Pacote {
    const update = Y.encodeStateAsUpdate(doc);
    return {
        manifesto: {
            formato: FORMATO_PACOTE,
            versaoFormato: VERSAO_FORMATO,
            projetoId: projetoDoDoc(doc, projetoId),
            sala,
            sinalizacao,
            criadoEm: agora.toISOString(),
            autor,
            rotulo,
            quantidade: 1,
            tamanho: update.byteLength,
            checksum: checksum(update),
        },
        update,
    };
}

/** O payload ainda bate com o checksum gravado? */
export const conferirIntegridadePacote = (pacote: Pacote): boolean =>
    checksum(pacote.update) === pacote.manifesto.checksum;

function validarPacote(pacote: Pacote): void {
    const { formato, versaoFormato } = pacote.manifesto;
    if (formato !== FORMATO_PACOTE) {
        throw new Error(`formato de pacote desconhecido (${formato})`);
    }
    if (versaoFormato !== VERSAO_FORMATO) {
        throw new Error(`formatos de documento diferentes (${versaoFormato} e ${VERSAO_FORMATO})`);
    }
    if (!conferirIntegridadePacote(pacote)) {
        throw new Error('pacote corrompido: o checksum do payload não bate');
    }
}

const rotuloUnido = (pacotes: Pacote[]): string => {
    const rotulos = [...new Set(pacotes.map((p) => p.manifesto.rotulo).filter(Boolean))];
    return rotulos.join(' + ');
};

/**
 * UNE N pacotes num só — o "merge dos projetos". Recusa o que não pode ser
 * unido com segurança:
 *
 *   - projeto diferente (juntar dois TCCs distintos não é merge, é acidente);
 *   - versão de esquema diferente (o mesmo motivo do `conferirCompatibilidade`
 *     da sala: um documento de formato futuro não entra em silêncio).
 *
 * O resultado é comutativo (a ordem dos pacotes não muda o documento) e
 * idempotente (unir o mesmo pacote duas vezes não duplica nada).
 */
export function unirPacotes(pacotes: Pacote[], {
    rotulo, autor = null, agora = new Date(),
}: OpcoesUnir = {}): Pacote {
    if (!Array.isArray(pacotes) || pacotes.length === 0) {
        throw new Error('unirPacotes: preciso de pelo menos um pacote');
    }
    const primeiro = pacotes[0].manifesto;
    for (const pacote of pacotes) {
        validarPacote(pacote);
        const { manifesto } = pacote;
        if (manifesto.projetoId !== primeiro.projetoId) {
            throw new Error(`unirPacotes: pacotes de projetos diferentes (${primeiro.projetoId} e ${manifesto.projetoId})`);
        }
    }
    const update = Y.mergeUpdates(pacotes.map((pacote) => pacote.update));
    // O endereço da sala sobrevive à união: quem tem o arquivo unido continua
    // sabendo onde os outros estão, mesmo que nenhum deles tenha o mapa local.
    const primeiroComSala = pacotes.find((p) => p.manifesto.sala);
    return {
        manifesto: {
            formato: FORMATO_PACOTE,
            versaoFormato: primeiro.versaoFormato,
            projetoId: primeiro.projetoId,
            sala: primeiroComSala?.manifesto.sala ?? null,
            sinalizacao: primeiroComSala?.manifesto.sinalizacao ?? null,
            criadoEm: agora.toISOString(),
            autor,
            rotulo: rotulo ?? rotuloUnido(pacotes),
            quantidade: pacotes.reduce((soma, pacote) => soma + (pacote.manifesto.quantidade || 1), 0),
            tamanho: update.byteLength,
            checksum: checksum(update),
        },
        update,
    };
}

/** Abre o pacote num documento novo, pronto para virar sala ou cópia. */
export function abrirPacote(pacote: Pacote): ColaDoc {
    validarPacote(pacote);
    const doc = criarDoc();
    Y.applyUpdate(doc, pacote.update);
    return doc;
}

// ---------------------------------------------------------------------------
// Container (JSON + base64)
// ---------------------------------------------------------------------------

const paraBase64 = (bytes: Uint8Array): string => {
    let binario = '';
    const passo = 0x8000;                       // evita estourar a pilha no spread
    for (let i = 0; i < bytes.length; i += passo) {
        binario += String.fromCharCode(...bytes.subarray(i, i + passo));
    }
    return btoa(binario);
};

const deBase64 = (texto: string): Uint8Array => {
    const binario = atob(texto);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
    return bytes;
};

/** O pacote como texto de arquivo `.artbook`. */
export function serializarPacote(pacote: Pacote): string {
    return `${JSON.stringify({
        formato: FORMATO_PACOTE,
        manifesto: pacote.manifesto,
        update: paraBase64(pacote.update),
    }, null, 2)}\n`;
}

/**
 * Lê um `.artbook`. Valida antes de entregar: formato, versão do documento,
 * base64 e checksum. Arquivo inválido NÃO vira documento (CP4.3).
 */
export function lerPacote(texto: string): { ok: true; pacote: Pacote } | { ok: false; erro: string } {
    let bruto: unknown;
    try {
        bruto = JSON.parse(texto);
    } catch (e) {
        return { ok: false, erro: `pacote inválido: JSON malformado (${(e as Error).message})` };
    }
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) {
        return { ok: false, erro: 'pacote inválido: não é um objeto' };
    }
    const registro = bruto as Record<string, unknown>;
    const manifesto = registro.manifesto as Record<string, unknown> | null | undefined;
    if (!manifesto || typeof manifesto !== 'object' || Array.isArray(manifesto)) {
        return { ok: false, erro: 'pacote inválido: manifesto ausente' };
    }
    if (registro.formato !== FORMATO_PACOTE || manifesto.formato !== FORMATO_PACOTE) {
        return { ok: false, erro: `pacote inválido: esperado formato ${FORMATO_PACOTE}` };
    }
    if (manifesto.versaoFormato !== VERSAO_FORMATO) {
        return { ok: false, erro: `pacote de formato ${manifesto.versaoFormato} contra ${VERSAO_FORMATO} desta build` };
    }
    if (typeof registro.update !== 'string') {
        return { ok: false, erro: 'pacote inválido: payload ausente' };
    }
    let update: Uint8Array;
    try {
        update = deBase64(registro.update);
    } catch {
        return { ok: false, erro: 'pacote inválido: payload não é base64' };
    }
    const pacote: Pacote = {
        manifesto: {
            formato: FORMATO_PACOTE,
            versaoFormato: manifesto.versaoFormato as number,
            projetoId: (manifesto.projetoId as string | null | undefined) ?? null,
            sala: (manifesto.sala as string | null | undefined) ?? null,
            sinalizacao: (manifesto.sinalizacao as string | null | undefined) ?? null,
            criadoEm: String(manifesto.criadoEm ?? ''),
            autor: (manifesto.autor as string | null | undefined) ?? null,
            rotulo: String(manifesto.rotulo ?? ''),
            quantidade: Number(manifesto.quantidade) || 1,
            tamanho: Number(manifesto.tamanho) || update.byteLength,
            checksum: String(manifesto.checksum ?? ''),
        },
        update,
    };
    if (!conferirIntegridadePacote(pacote)) {
        return { ok: false, erro: 'pacote corrompido: o checksum do payload não bate' };
    }
    return { ok: true, pacote };
}
