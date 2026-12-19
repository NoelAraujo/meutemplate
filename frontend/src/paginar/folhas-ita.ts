// filepath: web/src/paginar/folhas-ita.ts
// ============================================================================
// AS FOLHAS ITA: o texto livre do Glossário e o `\leftmark` do cabeçalho
// `fancy` da ita.cls. As dependências chegam por parâmetro — nenhum fechamento
// sobre o `montarCapitulos`.
// ============================================================================

import { TIPO_BLOCO } from '../constants.ts';
import { esc } from '../esc.ts';
import { analisar, palavras } from '../inline.ts';
import type { ContextoRender } from '../inline.ts';
import { fatiaDePalavras } from './fatias.ts';
import type { CapituloMontado, ContextoDeFolha, PaginaDeTextoIta } from './capitulos-tipos.mts';
import type { Fatia } from './tipos.ts';

/** O `\leftmark` do cabeçalho `fancy` da ita.cls, sem marcação. */
export function marcaCorrenteIta(numero: string, titulo: string): string | undefined {
  // `*itálico*` e `**negrito**` do título viram texto simples no cabeçalho.
  const t = titulo.replace(/<[^>]*>/g, '').replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
  const m = numero ? `CAPÍTULO ${numero}. ${t}` : t;
  return m.trim() ? m.toLocaleUpperCase('pt-BR') : undefined;
}

/**
 * Uma folha pós-textual de TEXTO LIVRE: título editável na própria folha e um
 * campo de texto corrido, sem letra e sem blocos dentro.
 *
 * É o formato do GLOSSÁRIO do ITA — o único pós-textual que não entra no
 * mecanismo compartilhado (o glossário não é apêndice nem anexo). O apêndice e
 * o anexo do ITA saem do `montarFolhaPosTextual`, com os outros perfis.
 */
export function montarFolhaTextoIta(pagina: PaginaDeTextoIta, contexto: ContextoDeFolha): CapituloMontado {
  const tituloCampo = `<span data-id="${esc(pagina.blocoId)}" data-campo="${pagina.tituloCampo}" data-pretextual-direct="true" data-placeholder="${pagina.singular} — título" contenteditable="true" spellcheck="false">${esc(pagina.textoTitulo)}</span>`;
  const ctxRender: ContextoRender = {
    origem: null,
    literal: contexto.literal,
    citacoes: contexto.citacoes,
    numerosCitacao: contexto.numerosCitacao,
    estiloCitacao: contexto.estiloCitacao,
    rotulos: contexto.rotulos,
  };
  let texto: Fatia[] = [];
  if (String(pagina.texto ?? '').trim()) {
    const { pedacos } = analisar(pagina.texto, contexto.contadorNotas, { prox: 0 });
    const itens = palavras(pedacos);
    texto = [fatiaDePalavras({
      base: {
        tipo: TIPO_BLOCO.PARAGRAFO,
        id: pagina.id,
        nome: pagina.titulo,
        atributos: ` data-id="${esc(pagina.blocoId)}" data-nome="${esc(pagina.titulo)}" data-campo="${pagina.campo}" contenteditable="true" spellcheck="false"`,
        classe: 'par',
        campoNota: pagina.campo,
        ctx: ctxRender,
      },
      itens,
      de: 0,
      ate: itens.length,
      continua: false,
    })];
  } else {
    const placeholder = `Escreva aqui o conteúdo de ${String(pagina.titulo).toLowerCase()}.`;
    texto = [{
      id: pagina.id,
      tipo: TIPO_BLOCO.PARAGRAFO,
      nome: pagina.titulo,
      html: `<p class="par" data-id="${esc(pagina.blocoId)}" data-nome="${esc(pagina.titulo)}" data-campo="${pagina.campo}" data-placeholder="${esc(placeholder)}" contenteditable="true" spellcheck="false"></p>`,
      notas: [],
      fatiar: null,
    }];
  }
  return {
    cabecalho: {
      id: pagina.id,
      html: `<header class="capitulo capitulo-pos-textual"><span class="tit">${tituloCampo}</span></header>`,
    },
    texto,
    nota: [],
  };
}
