// filepath: web/src/paginar/folhas-pos-textuais.ts
// ============================================================================
// AS FOLHAS PÓS-TEXTUAIS (APÊNDICE/ANEXO): o formato compartilhado pela UNIP,
// USP e ITA — identificação por LETRA, grupo e blocos dentro — e o da UNIFESP,
// que usa NÚMERO arábico. O que muda entre os perfis entra por parâmetro.
// ============================================================================

import type { ContextoBloco } from '../blocks/registry/comum.ts';
import { TIPO_BLOCO } from '../constants.ts';
import { esc } from '../esc.ts';
import { analisar, palavras } from '../inline.ts';
import type { ContextoRender } from '../inline.ts';
import { fatiaDePalavras } from './fatias.ts';
import type {
  BlocoDeCapitulo, CapituloMontado, ContextoDeFolha,
  PaginaPosTextualMontavel, PaginaPosTextualUnifespMontavel, RegistroDeBlocos,
} from './capitulos-tipos.mts';
import type { Fatia } from './tipos.ts';

export interface DependenciasFolhaPosTextual extends ContextoDeFolha {
  ctx: ContextoBloco;
  registry: RegistroDeBlocos;
  blocosPosTextuais: ReadonlyMap<string, BlocoDeCapitulo[]>;
}

function contextoRender(deps: ContextoDeFolha): ContextoRender {
  return {
    origem: null,
    literal: deps.literal,
    citacoes: deps.citacoes,
    numerosCitacao: deps.numerosCitacao,
    estiloCitacao: deps.estiloCitacao,
    rotulos: deps.rotulos,
  };
}

/**
 * Uma folha pós-textual (APÊNDICE/ANEXO) a partir do que o gerador do perfil
 * devolve. A UNIP, a USP e o ITA compartilham o formato INTEIRO — identificação
 * por LETRA, grupo, blocos dentro; o que muda entre eles é só a classe do
 * cabeçalho, e por isso ela entra por parâmetro.
 */
export function montarFolhaPosTextual(
  { pagina, blocoPretextual, classeTitulo }: {
    pagina: PaginaPosTextualMontavel;
    blocoPretextual?: BlocoDeCapitulo | null;
    classeTitulo: string;
  },
  deps: DependenciasFolhaPosTextual,
): CapituloMontado {
  const ctxRender = contextoRender(deps);
  const rotulo = pagina.titulo.split(' – ')[0];
  const tipoElemento = pagina.tipoElemento === 'apendice' ? 'apêndice' : 'anexo';
  const tituloAtributos = pagina.tituloDireto
    ? `data-id="${esc(pagina.blocoId)}" data-pretextual-direct="true"`
    : `data-id="${esc(pagina.blocoId)}"`;
  const titulo = `${esc(rotulo)} – <span ${tituloAtributos} data-campo="${pagina.tituloCampo}" data-placeholder="Título do ${tipoElemento}" contenteditable="true" spellcheck="false">${esc(pagina.textoTitulo)}</span>`;
  const posAttrs = `data-pos-textual-bloco="${esc(blocoPretextual?.id || '')}" data-pos-textual-campo="${pagina.campo}" data-pos-textual-grupo="${esc(pagina.grupo)}" data-pos-textual-letra="${esc(pagina.letra)}" data-pos-textual-tipo="${pagina.tipoElemento}"`;
  let texto: Fatia[] = [];
  const blocosDentro = deps.blocosPosTextuais.get(pagina.grupo) || [];
  if (String(pagina.texto ?? '').trim()) {
    const { pedacos } = analisar(pagina.texto, deps.contadorNotas, { prox: 0 });
    const itens = palavras(pedacos);
    texto = [fatiaDePalavras({
      base: {
        tipo: TIPO_BLOCO.PARAGRAFO, id: pagina.id, nome: pagina.titulo,
        atributos: ` data-id="${esc(pagina.blocoId)}" data-nome="${esc(pagina.titulo)}" data-campo="${pagina.campo}" ${posAttrs} contenteditable="true" spellcheck="false"`,
        classe: 'par', campoNota: pagina.campo,
        ctx: ctxRender,
      },
      itens, de: 0, ate: itens.length, continua: false,
    })];
  } else if (!blocosDentro.length) {
    // Com blocos dentro, o convite para escrever seria uma linha em branco antes deles.
    texto = [{
      id: pagina.id, tipo: TIPO_BLOCO.PARAGRAFO, nome: pagina.titulo,
      html: `<p class="par" data-id="${esc(pagina.blocoId)}" data-nome="${esc(pagina.titulo)}" data-campo="${pagina.campo}" ${posAttrs} data-placeholder="Escreva o conteúdo deste elemento." contenteditable="true" spellcheck="false"></p>`,
      notas: [], fatiar: null,
    }];
  }
  for (const blocoPosTextual of blocosDentro) {
    const definicao = deps.registry[blocoPosTextual.tipo];
    if (definicao) texto.push(...definicao.fatias(blocoPosTextual, deps.ctx));
  }
  return {
    capituloId: pagina.id,
    cabecalho: {
      id: pagina.id,
      html: `<header class="capitulo capitulo-pos-textual${classeTitulo ? ` ${classeTitulo}` : ''}" data-id="${esc(pagina.id)}" data-nome="${esc(pagina.titulo)}" ${posAttrs}><span class="tit">${titulo}</span></header>`,
    },
    texto, nota: [],
  };
}

/**
 * A mesma folha na UNIFESP: o rótulo é "Apêndice 1"/"Anexo 1", o atributo de
 * identificação é arábico (`numero`), a folha ganha a classe própria e o
 * convite para escrever aparece mesmo quando há blocos dentro.
 */
export function montarFolhaPosTextualUnifesp(
  { pagina, blocoPretextual }: {
    pagina: PaginaPosTextualUnifespMontavel;
    blocoPretextual?: BlocoDeCapitulo | null;
  },
  deps: DependenciasFolhaPosTextual,
): CapituloMontado {
  const ctxRender = contextoRender(deps);
  // "Apêndice 1" / "Anexo 1" — o rótulo já vem montado pelo gerador.
  const rotulo = pagina.titulo.split(' – ')[0];
  const tipoElemento = pagina.tipoElemento;
  const tituloAtributos = pagina.tituloDireto
    ? `data-id="${esc(pagina.blocoId)}" data-pretextual-direct="true"`
    : `data-id="${esc(pagina.blocoId)}"`;
  const titulo = `${esc(rotulo)} – <span ${tituloAtributos} data-campo="${pagina.tituloCampo}" data-placeholder="Título do ${tipoElemento}" contenteditable="true" spellcheck="false">${esc(pagina.textoTitulo)}</span>`;
  const posAttrs = `data-pos-textual-bloco="${esc(blocoPretextual?.id || '')}" data-pos-textual-campo="${pagina.campo}" data-pos-textual-grupo="${esc(pagina.grupo)}" data-pos-textual-letra="${esc(pagina.numero)}" data-pos-textual-tipo="${tipoElemento}"`;
  let texto: Fatia[] = [];
  if (String(pagina.texto ?? '').trim()) {
    const { pedacos } = analisar(pagina.texto, deps.contadorNotas, { prox: 0 });
    const itens = palavras(pedacos);
    texto = [fatiaDePalavras({
      base: {
        tipo: TIPO_BLOCO.PARAGRAFO, id: pagina.id, nome: pagina.titulo,
        atributos: ` data-id="${esc(pagina.blocoId)}" data-nome="${esc(pagina.titulo)}" data-campo="${pagina.campo}" ${posAttrs} contenteditable="true" spellcheck="false"`,
        classe: 'par', campoNota: pagina.campo,
        ctx: ctxRender,
      },
      itens, de: 0, ate: itens.length, continua: false,
    })];
  } else {
    texto = [{
      id: pagina.id, tipo: TIPO_BLOCO.PARAGRAFO, nome: pagina.titulo,
      html: `<p class="par" data-id="${esc(pagina.blocoId)}" data-nome="${esc(pagina.titulo)}" data-campo="${pagina.campo}" ${posAttrs} data-placeholder="Escreva o conteúdo deste elemento." contenteditable="true" spellcheck="false"></p>`,
      notas: [], fatiar: null,
    }];
  }
  for (const blocoPosTextual of deps.blocosPosTextuais.get(pagina.grupo) || []) {
    const definicao = deps.registry[blocoPosTextual.tipo];
    if (definicao) texto.push(...definicao.fatias(blocoPosTextual, deps.ctx));
  }
  return {
    capituloId: pagina.id,
    cabecalho: {
      id: pagina.id,
      tituloSecao: rotulo,
      html: `<header class="capitulo capitulo-pos-textual unifesp-titulo-sem-numero" data-id="${esc(pagina.id)}" data-nome="${esc(pagina.titulo)}" ${posAttrs}><span class="tit">${titulo}</span></header>`,
    },
    texto, nota: [],
  };
}
