// filepath: web/src/cola/doc.js
// ============================================================================
// O esquema do documento compartilhado.
//
// Estrutura (a do esboço em docs/YJS-PROTOTIPO-CHECKLIST.md):
//
//   meta   → Y.Map    { projetoId, versaoFormato, versaoYjs }
//   blocos → Y.Map    idBloco → Y.Map { tipo, posicao, dados: Y.Map }
//
// O texto de um bloco mora em `blocos.get(id).get('dados').get(campo)`, como
// `Y.Text` — é o que permite aplicar delta em vez de reescrever a string
// inteira. Os outros campos vão como valor simples dentro do `Y.Map` de dados.
//
// Este módulo é PURO: não toca no DOM nem no `src/state.js`. É a camada que os
// testes Node exercitam e sobre a qual o binder do editor vai trabalhar.
//
// Importa o Y do bundle vendorizado, e não do pacote: duas instâncias de yjs no
// mesmo processo quebram as checagens de construtor do Yjs. Ver
// vendor/cola/README.md.
// ============================================================================

import { Y } from '../../vendor/cola/cola.mjs';
import type { BlocoDoc } from '../state.ts';

/** O mapa `blocos` do Y.Doc: id → Y.Map com os campos do bloco. */
type MapaBlocos = Y.Map<Y.Map<unknown>>;
type DocCola = Pick<Y.Doc, 'transact' | 'getMap'> & Partial<Pick<Y.Doc, 'getArray'>>;

/** Versão do ESQUEMA (não do yjs). Muda quando o formato do Y.Doc mudar. */
export const VERSAO_FORMATO = 4;

/** Campos de `dados` que viram `Y.Text`. O resto vai como valor simples. */
export const CAMPOS_TEXTO_PADRAO = Object.freeze([
    'texto', 'codigo', 'titulo', 'numero', 'prefixo', 'itens', 'corpo',
    'autor', 'credito', 'legenda', 'etiqueta', 'latex', 'bibtex', 'chave',
    'ano', 'detalhes', 'curso', 'orientador', 'coorientador', 'dataAprovacao',
    'dedicatoria', 'agradecimentos', 'epigrafe', 'autorEpigrafe', 'resumo',
    'palavrasChave', 'abstract', 'keywords', 'siglas', 'simbolos',
    'figuraLargura', 'vao', 'folhas', 'assuntosCip',
    ...Array.from({ length: 5 }, (_, i) => [`enderecoAutor${i + 1}`, `localAutor${i + 1}`]).flat(),
]);
export const VERSAO_FORMATO_ANTERIOR = 3;

/**
 * A tag de origem das edições deste módulo. O binder do editor usará a sua, e é
 * comparando a origem que o observer evita reenviar em ciclo o que acabou de
 * aplicar. O nome segue o esboço (`artbook-cola`); conferido: o projeto não usa
 * nenhuma tag de origem hoje, então não há colisão a evitar.
 */
export const ORIGEM_LOCAL = 'artbook-cola';

/** Versão do yjs embutida no bundle, para o `meta`. */
export const VERSAO_YJS = '13.6.33';

export const criarDoc = () => new Y.Doc();

export const meta = (doc: Pick<Y.Doc, 'getMap'>) => doc.getMap('meta');
export const blocos = (doc: Pick<Y.Doc, 'getMap'>): MapaBlocos => doc.getMap<Y.Map<unknown>>('blocos');

/**
 * Escreve o `meta` uma única vez. O `meta` é escrito na criação da sala; quem
 * chega depois não sobrescreve (senão duas cópias locais brigariam pelo
 * `versaoFormato`, que existe justamente para recusar join incompatível).
 *
 * @returns {boolean} true se escreveu agora, false se já havia meta.
 */
export function inicializarMeta(doc: DocCola, { projetoId, versaoFormato = VERSAO_FORMATO, versaoYjs = VERSAO_YJS }: { projetoId?: string | null; versaoFormato?: number; versaoYjs?: string } = {}) {
    if (meta(doc).size > 0) return false;
    doc.transact(() => {
        meta(doc).set('projetoId', projetoId ?? null);
        meta(doc).set('versaoFormato', versaoFormato);
        meta(doc).set('versaoYjs', versaoYjs);
    }, ORIGEM_LOCAL);
    return true;
}

/**
 * O join é compatível? Compara `versaoFormato` do doc com o desta build.
 * Devolve `{ ok, motivo }` em vez de lançar: quem chama decide o que mostrar.
 */
export function conferirCompatibilidade(doc: Pick<Y.Doc, 'getMap'>) {
    const m = meta(doc);
    if (m.size === 0) return { ok: true, motivo: 'sem meta ainda (sala nova)' };
    const versao = m.get('versaoFormato');
    if (versao !== VERSAO_FORMATO) {
        return { ok: false, motivo: `formato ${versao} contra ${VERSAO_FORMATO} desta build` };
    }
    return { ok: true, motivo: `formato ${versao}` };
}

/**
 * Migra esquemas locais anteriores sem descartar texto nem IDs.
 * Deve rodar depois da hidratação do IndexedDB e antes de conectar o provider,
 * para que nenhum peer de outra versão veja um estado parcialmente migrado.
 * v1 também reconstrói posições. Em v1/v2/v3, converte os textos de topo
 * (títulos, conteúdo, legendas e pré-textuais) para Y.Text. Tipos Y.Text já
 * existentes mantêm sua identidade, conteúdo e histórico.
 */
export function migrarFormatoLegado(doc: DocCola) {
    const m = meta(doc);
    const versaoAnterior = m.get('versaoFormato');
    if (![1, 2, VERSAO_FORMATO_ANTERIOR].includes(versaoAnterior as number)) return false;

    const mapa = blocos(doc);
    const ids: string[] = [];
    if (versaoAnterior === 1) {
        const vistos = new Set<string>();
        for (const id of doc.getArray!('ordem').toArray() as string[]) {
            if (mapa.has(id) && !vistos.has(id)) {
                vistos.add(id);
                ids.push(id);
            }
        }
        // Repara também estados antigos com IDs duplicados e preserva blocos
        // órfãos, colocando-os no fim numa ordem determinística.
        for (const [id] of [...mapa.entries()].sort(([a], [b]) => a.localeCompare(b))) {
            if (!vistos.has(id)) ids.push(id);
        }
    }

    doc.transact(() => {
        if (versaoAnterior === 1) ids.forEach((id, posicao) => mapa.get(id)?.set('posicao', posicao));
        for (const [, bloco] of mapa.entries()) {
            const dados = bloco.get('dados');
            if (!(dados instanceof Y.Map)) continue;
            for (const campo of CAMPOS_TEXTO_PADRAO) {
                const valor = dados.get(campo);
                if (typeof valor !== 'string') continue;
                const texto = new Y.Text();
                if (valor) texto.insert(0, valor);
                dados.set(campo, texto);
            }
        }
        m.set('migradoDeFormato', versaoAnterior);
        m.set('versaoFormato', VERSAO_FORMATO);
    }, ORIGEM_LOCAL);
    return true;
}

const paraDados = (dados: Record<string, unknown> | undefined, camposTexto: string | readonly string[]) => {
    const alvo = new Y.Map<unknown>();
    for (const [chave, valor] of Object.entries(dados || {})) {
        if (camposTexto.includes(chave)) {
            const texto = new Y.Text();
            if (valor) texto.insert(0, String(valor));
            alvo.set(chave, texto);
        } else {
            // Valor simples (string, número, booleano, lista). Objeto aninhado
            // entra como valor atômico de propósito: não há merge fino dentro
            // dele, e o protótipo só precisa dos campos de topo.
            alvo.set(chave, structuredClone(valor));
        }
    }
    return alvo;
};

/**
 * Insere um bloco no fim da ordem (ou na posição `indice`).
 *
 * Idempotente por id: se o id já existe, não faz nada e devolve false. É o que
 * evita duplicar bloco quando dois lados criam o mesmo id (a hidratação de uma
 * cópia local, por exemplo).
 *
 * @returns {boolean} true se inseriu agora.
 */
export function inserirBloco(doc: DocCola, bloco: { coluna?: unknown; id?: string; tipo?: string; dados?: Record<string, unknown> }, indice: number | null = null, camposTexto: readonly string[] = CAMPOS_TEXTO_PADRAO) {
    const { id, tipo, dados } = bloco;
    if (!id || !tipo) throw new Error('inserirBloco: preciso de id e tipo');
    if (blocos(doc).has(id)) return false;
    doc.transact(() => {
        const entradas: Array<readonly [string, unknown]> = [
            ['id', id],
            ['tipo', tipo],
            ['posicao', 0],
            ['dados', paraDados(dados, camposTexto)],
            ...(bloco.coluna == null ? [] : [['coluna', bloco.coluna] as const]),
        ];
        blocos(doc).set(id, new Y.Map<unknown>(entradas));
        // O bloco já foi criado acima; retire-o da lista antes de calcular a
        // posição para não inserir seu ID duas vezes no array temporário.
        const ids = idsNaOrdem(doc).filter((blocoId) => blocoId !== id);
        const onde = indice === null || indice === undefined || indice > ids.length
            ? ids.length
            : Math.max(0, indice);
        ids.splice(onde, 0, id);
        ids.forEach((blocoId, posicao) => blocos(doc).get(blocoId)?.set('posicao', posicao));
    }, ORIGEM_LOCAL);
    return true;
}

/** Move o bloco para a posição `indice`. No-op se o id não existe. */
export function moverBloco(doc: Pick<Y.Doc, 'transact' | 'getMap'>, id: string, indice: number) {
    const ids = idsNaOrdem(doc);
    const atual = ids.indexOf(id);
    if (atual === -1) return false;
    const destino = Math.max(0, Math.min(indice, ids.length - 1));
    if (atual === destino) return true;
    doc.transact(() => {
        ids.splice(atual, 1);
        ids.splice(destino, 0, id);
        ids.forEach((blocoId, posicao) => blocos(doc).get(blocoId)?.set('posicao', posicao));
    }, ORIGEM_LOCAL);
    return true;
}

/** Remove o bloco da ordem e do mapa. No-op se o id não existe. */
export function removerBloco(doc: Pick<Y.Doc, 'transact' | 'getMap'>, id: string) {
    if (!blocos(doc).has(id)) return false;
    doc.transact(() => {
        blocos(doc).delete(id);
    }, ORIGEM_LOCAL);
    return true;
}

/** IDs ordenados pela posição gravada no próprio bloco, com desempate estável. */
export function idsNaOrdem(doc: Pick<Y.Doc, 'getMap'>): string[] {
  return [...blocos(doc).entries()]
    .map(([id, bloco]): [string, number] => [id, Number(bloco.get('posicao') ?? Number.MAX_SAFE_INTEGER)])
    .sort(([idA, posA], [idB, posB]) => posA - posB || idA.localeCompare(idB))
    .map(([id]) => id);
}

/** Alias semântico para leitores que precisam da ordem, não do tipo Yjs usado. */
export const ordem = idsNaOrdem;

/**
 * Devolve o bloco como objeto simples, com os `Y.Text` já como string.
 * Devolve null se o id não existe (bloco removido por outro par, por exemplo).
 */
export function lerBloco(doc: Pick<Y.Doc, 'getMap'>, id: string): BlocoDoc | null {
    const bruto = blocos(doc).get(id);
    if (!bruto) return null;
    const dados: Record<string, unknown> = {};
    const mapaDados = bruto.get('dados');
    if (mapaDados instanceof Y.Map) {
        mapaDados.forEach((valor, chave) => {
            dados[chave] = valor instanceof Y.Text ? valor.toString() : structuredClone(valor);
        });
    }
    return { id, tipo: bruto.get('tipo') as BlocoDoc['tipo'], dados,
        ...(bruto.has('coluna') ? { coluna: bruto.get('coluna') as BlocoDoc['coluna'] } : {}),
    };
}

/** O documento inteiro como lista de blocos, na ordem. */
export const lerBlocks = (doc: Pick<Y.Doc, 'getMap'>): BlocoDoc[] => idsNaOrdem(doc)
    .map((id) => lerBloco(doc, id))
    .filter((b): b is BlocoDoc => b != null);

/**
 * O `Y.Text` de um campo de texto de um bloco — o que o binder observa.
 * Devolve null se o bloco ou o campo não existirem.
 */
export function textoDe(doc: Pick<Y.Doc, 'getMap'>, id: string, campo = CAMPOS_TEXTO_PADRAO[0]) {
    const dados = blocos(doc).get(id)?.get('dados');
    const valor = dados instanceof Y.Map ? dados.get(campo) : undefined;
    return valor instanceof Y.Text ? valor : null;
}

/**
 * Aplica o estado de um doc no outro, nos dois sentidos, e devolve quantos
 * updates foram trocados. Existe para os testes e para o harness não precisarem
 * reimplementar o vaivém de `encodeStateAsUpdate`/`applyUpdate`.
 */
export function sincronizar(a: Y.Doc, b: Y.Doc) {
    const deA = Y.encodeStateAsUpdate(a);
    const deB = Y.encodeStateAsUpdate(b);
    Y.applyUpdate(b, deA);
    Y.applyUpdate(a, deB);
    return { deA, deB };
}
