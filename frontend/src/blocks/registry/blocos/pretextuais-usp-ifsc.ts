import { COLUNA, TIPO_BLOCO } from '../../../constants.ts';
import { gerarPaginasPretextuaisUspIfsc } from '../../../perfis/pretextuais-usp-ifsc.mts';
import { texDosPretextuaisUsp, type DadosPretextuaisUsp } from '../../../perfis/pretextuais-usp-ifsc-tex.mts';
import { documentoTemConteudo } from '../../../paginar/capitulos.ts';
import { esc } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { renderizadorDeEntrada } from '../../../perfis/entrada-de-lista.mts';
import type { ContextoRender } from '../../../inline.ts';
import { defaultsDoTipo } from '../../catalogo.mts';

const gerar = gerarPaginasPretextuaisUspIfsc as unknown as (opcoes: {
  id?: unknown; blocks?: unknown; dados?: unknown; numeros?: unknown;
  temReferencias?: unknown; renderizar?: unknown; ingles?: unknown;
}) => Array<{ paginaEspecial: Record<string, unknown> }>;

/**
 * Páginas pré-textuais da USP (IFSC, São Carlos) — Pacote USPSC 3.2.
 *
 * UM bloco serve os DOIS templates da USP: o layout é o mesmo e o que muda é a
 * língua, que o perfil do documento decide (`usp-ifsc` × `usp-ifsc-en`). O
 * `ingles` entra no gerador e troca os rótulos, o título e a ORDEM do
 * resumo/abstract. Ver `perfis/pretextuais-usp-ifsc.mts`.
 */
export const pretextuaisUspIfsc: DefinicaoBloco = {
  categoria: 'abertura',
  label: 'Páginas pré-textuais · USP IFSC',
  dicaInline: 'Edite os textos diretamente nas folhas. A capa não conta na numeração e nenhuma folha pré-textual imprime número, como no modelo da USP.',
  fields: [{ key: 'estrutura', label: '', tipo: 'area', inline: true }],
  defaults: defaultsDoTipo(TIPO_BLOCO.PRETEXTUAIS_USP_IFSC),
  colunaPadrao: COLUNA.TEXTO,
  foraDaGrade: true,
  foraDoFluxo: true,
  espacos: { antes: 0, depois: 0 },
  fatias: (b, ctx) => {
    const perfil = ctx.documento?.estilo?.id;
    if (perfil !== 'usp-ifsc' && perfil !== 'usp-ifsc-en') return [];
    return gerar({
      id: b.id,
      blocks: ctx.documento?.blocks || [],
      dados: b.dados,
      numeros: ctx.numeros,
      temReferencias: !!ctx.refsCitadas?.length || documentoTemConteudo(ctx.documento),
      renderizar: renderizadorDeEntrada(ctx as ContextoRender),
      ingles: perfil === 'usp-ifsc-en',
    }).map(({ paginaEspecial }) => ({
      tipo: TIPO_BLOCO.PRETEXTUAIS_USP_IFSC,
      id: b.id,
      nome: 'Páginas pré-textuais · USP IFSC',
      html: `<div data-id="${esc(b.id)}" data-nome="Páginas pré-textuais · USP IFSC"></div>`,
      notas: [],
      fatiar: null,
      paginaEspecial: { ...paginaEspecial, blocoId: b.id },
    }));
  },
  // Quem imprime capa, folha de rosto, ficha e resumo é a `USPSC.cls`
  // (`\imprimircapa`/`\imprimirfolhaderosto*` + os ambientes dela) — ver
  // `perfis/pretextuais-usp-ifsc-tex.mts`.
  toTeX: (b, ctx) => texDosPretextuaisUsp(
    (b.dados || {}) as DadosPretextuaisUsp, ctx.perfil === 'usp-ifsc-en',
    (ctx.documento?.blocks || []) as never),
  resumo: () => 'Capa, folha de rosto, ficha, errata, aprovação, resumos, listas e sumário',
};
