import { COLUNA, TIPO_BLOCO } from '../../../constants.ts';
import { defaultsPretextuaisUnip, gerarPaginasPretextuaisUnip } from '../../../perfis/pretextuais-unip.mts';
import type { Bloco, CtxPaginacao } from '../comum.ts';

export const pretextuaisUnip = {
  categoria: 'abertura',
  label: 'Páginas pré-textuais · TCC UNIP',
  dicaInline: 'Edite os campos diretamente nas folhas. Ative elementos opcionais no painel à direita.',
  fields: [{ key: 'estrutura', label: '', tipo: 'area', inline: true }],
  defaults: structuredClone(defaultsPretextuaisUnip),
  colunaPadrao: COLUNA.TEXTO,
  foraDaGrade: true,
  foraDoFluxo: true,
  espacos: { antes: 0, depois: 0 },
  fatias: (b: Bloco, ctx: CtxPaginacao) => {
    if (ctx.documento?.estilo?.id !== 'tcc-unip') return [];
    return gerarPaginasPretextuaisUnip({
      id: b.id,
      blocks: ctx.documento?.blocks || [],
      dados: b.dados,
      numeros: ctx.numeros,
      temReferencias: true,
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
  toTeX: () => '',
  resumo: () => 'Capa, folha de rosto, resumos, listas e sumário',
};
