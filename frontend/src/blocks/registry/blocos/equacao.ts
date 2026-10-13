// filepath: web/src/blocks/registry/blocos/equacao.ts
import { htmlMatematica } from '../../../matematica.ts';
import { normalizarFigura } from '../../../math/figuras.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { CAMPO_ETIQUETA, attr, attrEtiqueta, creditoDe } from '../comum.ts';
import { equacaoComoBloco, equacaoEmModoMatematico, htmlDaEquacaoComFigura, toTeXDaEquacaoComFigura } from '../equacao-figura.ts';
import { ehFonteAutoriaPropria } from '../desenho.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';

// --- equação em linha própria -------------------------------------------
// O .cls carrega amsmath; no corpo a equação sai como \[ ... \] e, na coluna
// estreita, como \sideequation (que encolhe se não couber nos 38,76mm).
// O desenho é estático (MathLive); a edição abre o <math-field> num painel.
export const equacao: DefinicaoBloco = {
  categoria: 'ilustracao',
  label: 'Equação',
  fields: (b) => [
    { key: 'latex', label: 'LaTeX', tipo: TIPO_CAMPO.AREA, inline: true },
    // A figura TOMA O LUGAR da equação na folha, e a equação vira a legenda
    // dela — por isso o campo vem logo depois do LaTeX, e não no fim.
    { key: 'figura', label: 'Figura (Plotly)', tipo: TIPO_CAMPO.FIGURA,
      dica: 'a equação vira legenda da figura; na exportação o gráfico vira imagem e o .tex o leva' },
    ...(normalizarFigura(b.dados?.figura) && ehFonteAutoriaPropria(creditoDe(b))
      ? [{ key: 'anoFonte', label: 'Ano da fonte (autoria própria)', tipo: TIPO_CAMPO.TEXTO,
        dica: 'Preenchido automaticamente com o ano atual; pode ser alterado.' }]
      : []),
    { key: 'numerada', label: 'Numerada', tipo: TIPO_CAMPO.ESCOLHA, opcoes: [['nao', 'não'], ['sim', 'sim']],
      dica: 'numerar é o que permite citar a equação com \\ref{}; com figura quem numera é a figura' },
    CAMPO_ETIQUETA,
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.EQUACAO),
  colunaPadrao: COLUNA.TEXTO,
  trocaColuna: true,
  dicaInline: 'Clique na equação na folha para abrir o editor (MathLive). '
    + 'No texto do parágrafo também vale: $x=3$ na linha e $$x=3$$ em linha própria.',
  // \abovedisplayskip/\belowdisplayskip valem ~10pt no corpo de 10pt.
  espacos: { antes: 10, depois: 10 },
  fatias: (b, ctx) => {
    const tex = String(b.dados?.latex || '').trim();
    const figura = normalizarFigura(b.dados?.figura);
    return [{
      tipo: TIPO_BLOCO.EQUACAO, id: b.id, nome: 'Equação',
      html: figura
        ? htmlDaEquacaoComFigura({ bloco: b, ctx, tex, figura, def: equacao })
        : htmlMatematica(tex, {
          exibicao: true,
          bloco: true,
          numero: String(ctx.numeros?.get(b.id) || ''),
          atributos: `${attr(b, equacao)}${attrEtiqueta(b)} data-campo="latex"`,
        }),
      notas: [], fatiar: null,
    }];
  },
  toTeX: (b, ctx) => {
    const tex = String(b.dados?.latex || '').trim();
    const etiqueta = String(b.dados?.etiqueta || '').trim();
    const numerada = String(b.dados?.numerada || 'nao') === 'sim' || !!etiqueta;
    // Com figura, quem manda é a FIGURA: o PNG gerado na exportação entra no
    // lugar da equação e a equação vira a legenda — o mesmo que a folha
    // desenha. Sem o PNG (exportação sem o motor, ou uma equação que deixou de
    // ser plotável), cai no comportamento de sempre: a equação.
    const png = normalizarFigura(b.dados?.figura)
      ? String((b.dados?.figuraPng as { caminho?: unknown } | undefined)?.caminho || '').trim() : '';
    if (png) return toTeXDaEquacaoComFigura({ bloco: b, tex, etiqueta, png, perfil: ctx?.perfil });
    if (b.coluna === COLUNA.NOTA) return `\\sideequation{${equacaoEmModoMatematico(tex)}}`;
    return equacaoComoBloco(tex, { numerada, etiqueta });
  },
  resumo: (b) => String(b.dados?.latex || '').trim(),
};
