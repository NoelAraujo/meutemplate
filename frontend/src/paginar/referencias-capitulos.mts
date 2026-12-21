// filepath: web/src/paginar/referencias-capitulos.mts
// ============================================================================
// A PÁGINA DE REFERÊNCIAS (o `\referencias{referencias}` do .cls): uma
// entrada por referência citada, no formato do estilo do perfil. Cada entrada é
// um parágrafo fatiável com a classe `referencia`.
// ============================================================================

import { TIPO_BLOCO } from '../constants.ts';
import { analisar, palavras } from '../inline.ts';
import type { ContextoRender } from '../inline.ts';
import { fatiaDePalavras } from './fatias.ts';
import type { CapituloMontado, ContextoDeFolha, ReferenciaCitada } from './capitulos-tipos.mts';
import { linhaDaReferencia } from './regras-capitulos.mts';
import type { Fatia } from './tipos.ts';

export interface DependenciasReferencias extends ContextoDeFolha {
  refsCitadas: ReferenciaCitada[];
  ita: boolean;
}

export function montarPaginaDeReferencias({
  refsCitadas, numerosCitacao, estiloCitacao, contadorNotas, citacoes, rotulos, ita,
}: DependenciasReferencias): CapituloMontado {
  const ctxRef: ContextoRender = {
    origem: null, literal: false, citacoes, numerosCitacao, estiloCitacao, rotulos,
  };
  const fatias: Fatia[] = refsCitadas.map((r, indice) => {
    // O número sai de `numerosCitacao` para bater exatamente com a chamada no
    // texto; o FORMATO da entrada depende do estilo (ver `linhaDaReferencia`).
    const numero = numerosCitacao?.get(String(r.chave || '').trim()) ?? indice + 1;
    const textoManual = typeof r.textoManual === 'string' && r.textoManual.trim() ? r.textoManual : '';
    const textoEntrada = textoManual || linhaDaReferencia(r, numero, estiloCitacao);
    const { pedacos } = analisar(textoEntrada, contadorNotas, { prox: 0 });
    const itens = palavras(pedacos);
    return fatiaDePalavras({
      base: {
        tipo: TIPO_BLOCO.PARAGRAFO, id: r.id, nome: 'Referência',
        atributos: ` data-id="${r.id}" data-nome="Referência" data-campo="textoManual" data-numero-ref="${numero}" data-estilo-ref="${estiloCitacao ?? 'autor-data'}" contenteditable="true" spellcheck="true"`,
        // `referencia` é o gancho do perfil: a lista tem entrelinha própria
        // (simples) e, no perfil UNIFESP, recuo pendurado. Sem a classe o
        // perfil não teria como distinguir a entrada de um parágrafo comum.
        classe: 'par referencia', campoNota: 'textoManual', ctx: ctxRef,
      },
      itens, de: 0, ate: itens.length, continua: false,
    });
  });
  return {
    cabecalho: {
      id: '__referencias',
      tituloSecao: 'Referências',
      marcaCorrente: ita ? 'REFERÊNCIAS' : undefined,
      html: '<header class="capitulo capitulo-referencias">'
        + '<span class="tit">Referências</span></header>',
    },
    nota: [],
    texto: fatias,
  };
}
