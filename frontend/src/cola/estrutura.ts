// Ponte entre a lista local de blocos e a ordem colaborativa.
// Mantida pequena e sem dependência de DOM para exercitar o diff de estrutura.
import {
  ORIGEM_LOCAL, idsNaOrdem, inserirBloco, moverBloco, removerBloco,
} from './doc.ts';
import type { BlocoDocumento, DocumentoYjs } from './doc.ts';
import { publicarDadosEstruturais } from './dados.ts';

/** Publica inclusões, remoções, dados e reordenações da lista local no Y.Doc. */
export function publicarEstrutura(
  doc: DocumentoYjs,
  blocosLocais: readonly BlocoDocumento[],
): void {
  const idsLocais = new Set(blocosLocais.map((bloco) => bloco.id));

  doc.transact(() => {
    for (const id of idsNaOrdem(doc)) {
      if (!idsLocais.has(id)) removerBloco(doc, id);
    }

    blocosLocais.forEach((bloco, indice) => {
      if (!inserirBloco(doc, bloco, indice)) moverBloco(doc, bloco.id, indice);
      publicarDadosEstruturais(doc, bloco);
    });
  }, ORIGEM_LOCAL);
}
