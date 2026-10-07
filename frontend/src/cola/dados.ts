// Ponte de dados de todos os blocos. Texto simples usa deltas; estruturas
// compostas (tabela, autores, linhas) permanecem valores atômicos no Y.Map.
import { blocos, ORIGEM_LOCAL, CAMPOS_TEXTO_PADRAO } from './doc.ts';
import type { BlocoDocumento } from './doc.ts';
import { Y } from '../../vendor/cola/cola.mjs';
import type { ColaDoc, ColaMap } from '../../vendor/cola/cola.mjs';
import { aplicarDeltaYText } from './ponte.mts';

export const valoresIguais = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Publica o campo de topo dono de um caminho editável, sem reenviar o bloco. */
export function publicarCampo(doc: ColaDoc, bloco: BlocoDocumento, caminho: string): number {
    const campo = caminho.split('.')[0];
    const dados = blocos(doc).get(bloco.id)?.get('dados') as ColaMap<unknown> | undefined;
    if (!dados || !Object.hasOwn(bloco.dados, campo)) return 0;
    const atual = dados.get(campo);
    const novo = bloco.dados[campo];
    if (atual instanceof Y.Text) return aplicarDeltaYText(atual, novo, ORIGEM_LOCAL);
    if (!dados.has(campo) && CAMPOS_TEXTO_PADRAO.includes(campo)) {
        doc.transact(() => {
            const texto = new Y.Text(String(novo ?? ''));
            dados.set(campo, texto);
        }, ORIGEM_LOCAL);
        return 1;
    }
    if (valoresIguais(atual, novo)) return 0;
    doc.transact(() => dados.set(campo, structuredClone(novo)), ORIGEM_LOCAL);
    return 1;
}

export function publicarColuna(doc: ColaDoc, bloco: BlocoDocumento): number {
    const compartilhado = blocos(doc).get(bloco.id);
    if (!compartilhado || compartilhado.get('coluna') === bloco.coluna) return 0;
    doc.transact(() => {
        if (bloco.coluna == null) compartilhado.delete('coluna');
        else compartilhado.set('coluna', bloco.coluna);
    }, ORIGEM_LOCAL);
    return 1;
}

/** Alterações estruturais podem mudar dados compostos sem passar por input. */
export function publicarDadosEstruturais(doc: ColaDoc, bloco: BlocoDocumento): void {
    const compartilhado = blocos(doc).get(bloco.id);
    if (!compartilhado) return;
    // O tipo também é estrutural: trocar de template converte o bloco
    // pré-textual de um perfil para o do novo, e o par precisa saber.
    if (compartilhado.get('tipo') !== bloco.tipo) compartilhado.set('tipo', bloco.tipo);
    const dados = compartilhado.get('dados') as ColaMap<unknown>;
    for (const campo of Object.keys(bloco.dados)) {
        if (!(dados.get(campo) instanceof Y.Text)) publicarCampo(doc, bloco, campo);
    }
    publicarColuna(doc, bloco);
}
