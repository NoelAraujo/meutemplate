// filepath: web/src/cola/estrutura.js
// Ponte experimental entre a lista de blocos local e a ordem colaborativa.
// Mantida fora de app.js para poder validar o diff de estrutura em Node.
import {
  ORIGEM_LOCAL, idsNaOrdem, inserirBloco, moverBloco, removerBloco,
} from './doc.js';
import { publicarDadosEstruturais } from './dados.js';

/** Publica inclusões, remoções e reordenações da lista local no Y.Doc. */
export function publicarEstrutura(doc, blocosLocais) {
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
