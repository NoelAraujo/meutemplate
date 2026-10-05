import { COLUNA, TIPO_BLOCO } from '../../../constants.ts';
import { gerarPaginasPretextuaisIta } from '../../../perfis/pretextuais-ita.mts';
import { documentoTemConteudo } from '../../../paginar/capitulos.ts';
import { esc } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';

const gerar = gerarPaginasPretextuaisIta as unknown as (opcoes: {
  id?: unknown; blocks?: unknown; dados?: unknown; numeros?: unknown; temReferencias?: unknown;
}) => Array<{ paginaEspecial: Record<string, unknown> }>;

export const pretextuaisIta: DefinicaoBloco = {
  categoria: 'abertura',
  label: 'Páginas pré-textuais · TG ITA',
  dicaInline: 'Edite os textos diretamente nas folhas. Autores podem ser adicionados um por linha, até cinco alunos. Listas e sumário acompanham o documento.',
  fields: [{ key: 'estrutura', label: '', tipo: 'area', inline: true }],
  defaults: defaultsDoTipo(TIPO_BLOCO.PRETEXTUAIS_ITA),
  colunaPadrao: COLUNA.TEXTO,
  foraDaGrade: true,
  foraDoFluxo: true,
  espacos: { antes: 0, depois: 0 },
  fatias: (b, ctx) => {
    if (ctx.documento?.estilo?.id !== 'tg-ita') return [];
    return gerar({
      id: b.id,
      blocks: ctx.documento?.blocks || [],
      dados: b.dados,
      numeros: ctx.numeros,
      temReferencias: !!ctx.refsCitadas?.length || (ctx.documento?.estilo?.id === 'tg-ita' && documentoTemConteudo(ctx.documento)),
    }).map(({ paginaEspecial }) => ({
      tipo: TIPO_BLOCO.PRETEXTUAIS_ITA,
      id: b.id,
      nome: 'Páginas pré-textuais · TG ITA',
      html: `<div data-id="${esc(b.id)}" data-nome="Páginas pré-textuais · TG ITA"></div>`,
      notas: [],
      fatiar: null,
      paginaEspecial: { ...paginaEspecial, blocoId: b.id },
    }));
  },
  toTeX: () => '', // exportação LaTeX acadêmica está fora do escopo atual
  resumo: () => 'Capa, folhas iniciais, resumos, listas e sumário',
};
