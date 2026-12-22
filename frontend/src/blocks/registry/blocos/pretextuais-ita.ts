import { COLUNA, TIPO_BLOCO } from '../../../constants.ts';
import { gerarPaginasPretextuaisIta } from '../../../perfis/pretextuais-ita.mts';
import { gerarPaginasPretextuaisTeseIta } from '../../../perfis/pretextuais-tese-ita.mts';
import { documentoTemConteudo } from '../../../paginar/capitulos.ts';
import { esc } from '../comum.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { renderizadorDeEntrada } from '../../../perfis/entrada-de-lista.mts';
import type { ContextoRender } from '../../../inline.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { texDosPretextuaisIta, type DadosPretextuaisIta } from '../../../perfis/pretextuais-ita-tex.mts';

type Gerador = (opcoes: {
  id?: unknown; blocks?: unknown; dados?: unknown; numeros?: unknown; temReferencias?: unknown; renderizar?: unknown;
}) => Array<{ paginaEspecial: Record<string, unknown> }>;

const gerar = gerarPaginasPretextuaisIta as unknown as Gerador;
const gerarTese = gerarPaginasPretextuaisTeseIta as unknown as Gerador;

/** Os dois perfis do ITA que têm páginas pré-textuais. */
export const PERFIS_COM_PRETEXTUAIS_ITA = ['tg-ita', 'tese-ita'] as const;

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
    const perfil = ctx.documento?.estilo?.id;
    if (perfil !== 'tg-ita' && perfil !== 'tese-ita') return [];
    // O MESMO bloco serve a graduação e a pós: os campos são os mesmos e quem
    // edita é a folha, não o inspetor. O que muda é o jogo de folhas — ver o
    // cabeçalho de `perfis/pretextuais-tese-ita.mts`.
    const gerarAgora = perfil === 'tese-ita' ? gerarTese : gerar;
    return gerarAgora({
      id: b.id,
      blocks: ctx.documento?.blocks || [],
      dados: b.dados,
      numeros: ctx.numeros,
      temReferencias: !!ctx.refsCitadas?.length || documentoTemConteudo(ctx.documento),
      renderizar: renderizadorDeEntrada(ctx as ContextoRender),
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
  // Quem imprime capa, folha de rosto e ficha é a `ita.cls` (`\maketitle`), a
  // partir dos metadados — ver `perfis/pretextuais-ita-tex.mts`.
  toTeX: (b, ctx) => texDosPretextuaisIta((b.dados || {}) as DadosPretextuaisIta, ctx.perfil, (ctx.documento?.blocks || []) as never),
  resumo: () => 'Folha de rosto, resumos, listas e sumário',
};
