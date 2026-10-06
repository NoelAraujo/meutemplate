import { COLUNA, TIPO_BLOCO } from '../../../constants.ts';
import { gerarPaginasPretextuaisUnip } from '../../../perfis/pretextuais-unip.mts';
import { documentoTemConteudo } from '../../../paginar/capitulos.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { texDosPretextuaisUnip, type DadosPretextuaisUnip } from '../../../perfis/pretextuais-unip-tex.mts';

const gerar = gerarPaginasPretextuaisUnip as unknown as (opcoes: {
  id?: unknown; blocks?: unknown; dados?: unknown; numeros?: unknown; temReferencias?: unknown;
}) => Array<{ paginaEspecial: Record<string, unknown> }>;

export const pretextuaisUnip: DefinicaoBloco = {
  categoria: 'abertura',
  label: 'Páginas pré-textuais · TCC UNIP',
  dicaInline: 'Edite os campos diretamente nas folhas. Ative elementos opcionais no painel à direita.',
  fields: [{ key: 'estrutura', label: '', tipo: 'area', inline: true }],
  defaults: defaultsDoTipo(TIPO_BLOCO.PRETEXTUAIS_UNIP),
  colunaPadrao: COLUNA.TEXTO,
  foraDaGrade: true,
  foraDoFluxo: true,
  espacos: { antes: 0, depois: 0 },
  fatias: (b, ctx) => {
    if (ctx.documento?.estilo?.id !== 'tcc-unip') return [];
    return gerar({
      id: b.id,
      blocks: ctx.documento?.blocks || [],
      dados: b.dados,
      numeros: ctx.numeros,
      temReferencias: !!ctx.refsCitadas?.length || (ctx.documento?.estilo?.id === 'tcc-unip' && documentoTemConteudo(ctx.documento)),
    }).map(({ paginaEspecial }) => ({
      tipo: TIPO_BLOCO.PRETEXTUAIS_UNIP,
      id: b.id,
      nome: 'Páginas pré-textuais · TCC UNIP',
      html: `<div data-id="${b.id}" data-nome="Páginas pré-textuais · TCC UNIP"></div>`,
      notas: [],
      fatiar: null,
      paginaEspecial: { ...paginaEspecial, blocoId: b.id },
    }));
  },
  // A UNIP não tem classe que imprima folha: as pré-textuais são NOSSAS, em
  // LaTeX, medidas pelo CSS do perfil — ver `perfis/pretextuais-unip-tex.mts`.
  toTeX: (b) => texDosPretextuaisUnip((b.dados || {}) as DadosPretextuaisUnip),
  resumo: () => 'Capa, folha de rosto, resumos, listas e sumário',
};
