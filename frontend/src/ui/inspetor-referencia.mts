// filepath: web/src/ui/inspetor-referencia.mts
// ============================================================================
// REFERÊNCIA NO INSPETOR — o painel guiado e a chave BibTeX reconhecida.
//
// A prévia (data-referencia-previa) e as pendências são preenchidas depois pelo
// inspetor, no DOM; aqui só se monta o HTML a partir do bloco e do registry.
// ============================================================================

import { analisarBibTeX, bibTeXLegado } from '../bibtex.mts';
import { esc } from '../esc.ts';
import {
  htmlControlesReferencia, modoDaReferencia,
} from './referencia-controles.mts';
import type { BlocoReferencia } from './referencia-controles.mts';
import { campoHTML } from './inspetor-campos.mts';
import type { BlocoInspetor, ContextoDeImagem, DefinicaoInspetor } from './inspetor-campos.mts';

export function blocoReferencia(bloco: BlocoInspetor): BlocoReferencia {
  const texto = (valor: unknown): string | undefined => valor == null ? undefined : String(valor);
  return {
    id: bloco.id,
    dados: {
      bibtex: texto(bloco.dados.bibtex),
      chave: texto(bloco.dados.chave),
      titulo: texto(bloco.dados.titulo),
      autor: texto(bloco.dados.autor),
      ano: texto(bloco.dados.ano),
      detalhes: texto(bloco.dados.detalhes),
      modoReferencia: texto(bloco.dados.modoReferencia),
      autoriaInstitucional: typeof bloco.dados.autoriaInstitucional === 'boolean'
        ? bloco.dados.autoriaInstitucional : undefined,
    },
  };
}

/** A ajuda da chave, os controles e a prévia do bloco de referência. */
export function htmlDaReferencia(
  b: BlocoInspetor, def: DefinicaoInspetor, contexto: ContextoDeImagem,
): string {
  const bibtex = String(b.dados.bibtex || '').trim() || bibTeXLegado({ ...b.dados, chave: String(b.dados.chave || b.id) });
  const entrada = analisarBibTeX(bibtex);
  const chave = entrada?.chave || b.dados.chave || 'chave';
  let html = '<div class="ajuda" style="margin-bottom:8px">A chave reconhecida é '
    + `<span data-bibtex-resumo><code>\\cite{${esc(chave)}}</code></span>. `
    + 'A referência só aparece na lista quando é citada no texto.</div>';
  html += htmlControlesReferencia(blocoReferencia(b));
  if (modoDaReferencia(blocoReferencia(b)) === 'bibtex') {
    const camposReferencia = typeof def.fields === 'function' ? def.fields(b) : def.fields ?? [];
    const campoBibtex = camposReferencia.find((campo) => campo.key === 'bibtex');
    if (campoBibtex) html += campoHTML(campoBibtex, bibtex, contexto);
  }
  return html + '<div class="referencia-previa"><span class="inspetor-rotulo">Prévia da referência</span>'
    + '<p data-referencia-previa></p></div>';
}
