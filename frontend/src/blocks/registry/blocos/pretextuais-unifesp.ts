import { COLUNA, TIPO_BLOCO } from '../../../constants.ts';
import { gerarPaginasPretextuaisTeseUnifesp } from '../../../perfis/pretextuais-tese-unifesp.mts';
import { documentoTemConteudo } from '../../../paginar/capitulos.ts';
import { esc } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { renderizadorDeEntrada } from '../../../perfis/entrada-de-lista.mts';
import type { ContextoRender } from '../../../inline.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { texDosPretextuaisUnifesp, type DadosPretextuaisUnifesp } from '../../../perfis/pretextuais-unifesp-tex.mts';

const gerar = gerarPaginasPretextuaisTeseUnifesp as unknown as (opcoes: {
  id?: unknown; blocks?: unknown; dados?: unknown; numeros?: unknown; temReferencias?: unknown; renderizar?: unknown;
}) => Array<{ paginaEspecial: Record<string, unknown> }>;

/**
 * Páginas pré-textuais da tese/dissertação da UNIFESP.
 *
 * Bloco PRÓPRIO, e não o da UNIP: são instituições diferentes, e a lista de
 * folhas e a ordem divergem (a UNIFESP tem errata, folha de identificação e
 * declaração de uso de IA; o TCC UNIP não). Compartilhar o mesmo tipo faria o
 * inspetor e o catálogo mentirem sobre qual modelo o autor está seguindo.
 * Ver `perfis/pretextuais-tese-unifesp.mts`.
 */
export const pretextuaisUnifesp: DefinicaoBloco = {
  categoria: 'abertura',
  label: 'Páginas pré-textuais · UNIFESP',
  dicaInline: 'Edite os textos diretamente nas folhas. A numeração pré-textual começa na folha de identificação, em algarismos romanos.',
  fields: [{ key: 'estrutura', label: '', tipo: 'area', inline: true }],
  defaults: defaultsDoTipo(TIPO_BLOCO.PRETEXTUAIS_UNIFESP),
  colunaPadrao: COLUNA.TEXTO,
  foraDaGrade: true,
  foraDoFluxo: true,
  espacos: { antes: 0, depois: 0 },
  fatias: (b, ctx) => {
    if (ctx.documento?.estilo?.id !== 'tese-unifesp') return [];
    return gerar({
      id: b.id,
      blocks: ctx.documento?.blocks || [],
      dados: b.dados,
      numeros: ctx.numeros,
      temReferencias: !!ctx.refsCitadas?.length || documentoTemConteudo(ctx.documento),
      renderizar: renderizadorDeEntrada(ctx as ContextoRender),
    }).map(({ paginaEspecial }) => ({
      tipo: TIPO_BLOCO.PRETEXTUAIS_UNIFESP,
      id: b.id,
      nome: 'Páginas pré-textuais · UNIFESP',
      html: `<div data-id="${esc(b.id)}" data-nome="Páginas pré-textuais · UNIFESP"></div>`,
      notas: [],
      fatiar: null,
      paginaEspecial: { ...paginaEspecial, blocoId: b.id },
    }));
  },
  // A UNIFESP não tem classe oficial em LaTeX (a norma 4.1 sai em Word): as
  // folhas são NOSSAS, medidas do CSS do perfil — ver
  // `perfis/pretextuais-unifesp-tex.mts`. É uma APROXIMAÇÃO declarada.
  toTeX: (b, ctx) => texDosPretextuaisUnifesp((b.dados || {}) as DadosPretextuaisUnifesp, (ctx.documento?.blocks || []) as never),
  resumo: () => 'Capa, folha de rosto, ficha, identificação, aprovação, resumos, listas e sumário',
};
