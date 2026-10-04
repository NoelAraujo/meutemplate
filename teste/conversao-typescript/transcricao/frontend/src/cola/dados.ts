// Ponte de dados de todos os blocos. Texto simples usa deltas; estruturas
// compostas (tabela, autores, linhas) permanecem valores atômicos no Y.Map.
import { blocos, ORIGEM_LOCAL, CAMPOS_TEXTO_PADRAO } from './doc.ts';
import { Y } from '../../vendor/cola/cola.mjs';
import { aplicarDeltaYText } from './ponte.mts';

type DocCola = Pick<Y.Doc, 'transact' | 'getMap'>;

type BlocoCola = { id: string; tipo?: string; dados: Record<string, any>; coluna?: string };

const YText = Y.Text;

export const valoresIguais = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Publica o campo de topo dono de um caminho editável, sem reenviar o bloco. */
export function publicarCampo(doc: DocCola, bloco: BlocoCola, caminho: string) {
    const campo = caminho.split('.')[0];
    const dados = blocos(doc).get(bloco.id)?.get('dados');
    if (!(dados instanceof Y.Map) || !Object.hasOwn(bloco.dados, campo)) return 0;
    const atual = dados.get(campo);
    const novo = bloco.dados[campo];
    if (atual instanceof YText) return aplicarDeltaYText(atual, novo, ORIGEM_LOCAL);
    if (!dados.has(campo) && CAMPOS_TEXTO_PADRAO.includes(campo)) {
        doc.transact(() => {
            const texto = new YText(String(novo ?? ''));
            dados.set(campo, texto);
        }, ORIGEM_LOCAL);
        return 1;
    }
    if (valoresIguais(atual, novo)) return 0;
    const mapa = dados;
    doc.transact(() => mapa.set(campo, structuredClone(novo)), ORIGEM_LOCAL);
    return 1;
}

export function publicarColuna(doc: DocCola, bloco: BlocoCola) {
    const compartilhado = blocos(doc).get(bloco.id);
    if (!compartilhado || compartilhado.get('coluna') === bloco.coluna) return 0;
    doc.transact(() => {
        if (bloco.coluna == null) compartilhado.delete('coluna');
        else compartilhado.set('coluna', bloco.coluna);
    }, ORIGEM_LOCAL);
    return 1;
}

/** Alterações estruturais podem mudar dados compostos sem passar por input. */
export function publicarDadosEstruturais(doc: DocCola, bloco: BlocoCola) {
    const compartilhado = blocos(doc).get(bloco.id);
    if (!compartilhado) return;
    const dados = compartilhado.get('dados');
    for (const campo of Object.keys(bloco.dados)) {
        if (!(dados instanceof Y.Map) || !(dados.get(campo) instanceof YText)) publicarCampo(doc, bloco, campo);
    }
    publicarColuna(doc, bloco);
}
