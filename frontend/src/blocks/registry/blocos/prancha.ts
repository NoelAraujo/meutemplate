// filepath: web/src/blocks/registry/blocos/prancha.ts
import { modeloPorId, sangrarAtivo } from '../../prancha.mts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO, TIPO_LINHA_PRANCHA } from '../../../constants.ts';
import { CAMPO_ETIQUETA, OPCOES_LINGUAGEM, campoLarguraImagem } from '../comum.ts';
import { htmlDaDobra, htmlDaPrancha } from '../prancha-folha.ts';
import { toTeXDaFiguraComposta, toTeXDaPrancha } from '../prancha-tex.ts';
import { fatiasDaPranchaComposta } from '../prancha-composta.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';

// Prancha: a página inteira, em modelo livre (linhas de figura e código) ou
// num dos mockups de figura (grade, colunas, figura na dobra).
export const prancha: DefinicaoBloco = {
  label: 'Prancha (página inteira)',
  categoria: 'prancha',
  fields: [
    { key: 'modelo', label: 'Modelo da página', tipo: 'modelos',
      dica: 'o mockup distribui as figuras na mancha; "Livre" são as linhas de figura e código' },
    { key: 'noTexto', label: 'No fluxo do texto (figura composta)', tipo: 'alternancia',
      dica: 'exibe as subfiguras em grade dentro do texto em vez de ocupar uma página inteira' },
    { key: 'recorte', label: 'Recortar para preencher a célula', tipo: 'alternancia',
      dica: 'corta o excesso de cada figura para todas ficarem do mesmo tamanho (os mockups de grade e de colunas)' },
    { key: 'vao', label: 'Vão entre as figuras', tipo: TIPO_CAMPO.TEXTO,
      dica: 'em mm (ex.: 2); vazio = o padrão do livro (4mm na horizontal, 18pt entre linhas). Vale nos mockups de figura' },
    { key: 'sangrar', label: 'Sangrar na página inteira', tipo: 'alternancia',
      dica: 'o conteúdo ocupa o papel todo (176×240mm), por baixo das margens da mancha — a página sai sem fólio' },
    { key: 'tema', label: 'Fundo da página', tipo: TIPO_CAMPO.ESCOLHA,
      opcoes: [['escuro', 'degradê escuro'], ['claro', 'branco']] },
  ],
  /**
   * Campos de UMA célula (figura ou código) da prancha. É o que o inspetor
   * mostra quando o clique cai dentro de uma célula — a `key` é relativa à
   * célula, e o inspetor monta o caminho `linhas.<id>.<tipo>.<key>`.
   */
  camposCelula: {
    [TIPO_LINHA_PRANCHA.FIGURA]: [
      { key: 'tipo', label: 'Conteúdo da parte', tipo: TIPO_CAMPO.ESCOLHA,
        opcoes: [['imagem', 'Imagem'], ['equacao', 'Equação'], ['tikz', 'Desenho TikZ'], ['grafico', 'Gráfico de equação']] },
      { key: 'imagem', label: 'Imagem', tipo: 'arquivo', dica: 'escolha uma imagem do computador' },
      { key: 'equacaoLatex', label: 'Equação em LaTeX', tipo: TIPO_CAMPO.AREA,
        dica: 'A fórmula será composta como uma subfigura matemática.' },
      { key: 'legendaFigura', label: 'Legenda', tipo: TIPO_CAMPO.AREA, inline: true },
      campoLarguraImagem('Largura do desenho (% da célula)'),
      { key: 'credito', label: 'Crédito', tipo: TIPO_CAMPO.TEXTO,
        dica: 'aceita \\citeonline{chave}. Vazio: sai sem crédito' },
      CAMPO_ETIQUETA,
    ],
    [TIPO_LINHA_PRANCHA.CODIGO]: [
      { key: 'linguagem', label: 'Linguagem', tipo: TIPO_CAMPO.ESCOLHA, opcoes: OPCOES_LINGUAGEM },
      { key: 'codigo', label: 'Código', tipo: TIPO_CAMPO.AREA, inline: true },
      { key: 'creditoPrograma', label: 'Crédito do programa', tipo: TIPO_CAMPO.TEXTO,
        dica: 'aceita \\citeonline{chave}. Vazio: sai sem crédito' },
    ],
  },
  dicaInline: 'Escreva legendas, créditos e código na própria página. Use + título se precisar de cabeçalho. Os outros botões acrescentam ou removem linhas; abra “imagem” para escolher um arquivo e ajustar a largura, ou “código” para escolher a linguagem. Clique numa célula para editar só ela no painel da direita. No painel, o Modelo da página troca as linhas por um mockup que distribui as figuras na mancha.',
  defaults: defaultsDoTipo(TIPO_BLOCO.PRANCHA),
  colunaPadrao: COLUNA.TEXTO,
  foraDaGrade: true,
  espacos: { antes: 0, depois: 0 },
  /**
   * A prancha vira uma folha inteira (`p.prancha`). O modelo da dobra vira
   * DUAS: uma ímpar (metade esquerda da figura) e a par seguinte (a direita),
   * como o par de páginas do livro — cada uma com o seu `dobra`.
   */
  fatias: (b, ctx) => {
    const perfil = ctx.documento?.estilo?.id;
    if (b.dados?.noTexto || (perfil && perfil !== 'artbook')) return fatiasDaPranchaComposta(b, ctx);
    const base = { tipo: TIPO_BLOCO.PRANCHA, id: b.id, nome: 'Prancha', html: '', notas: [], fatiar: null };
    const escuro = b.dados?.tema !== 'claro';
    const sangrar = sangrarAtivo(b.dados ?? {});
    const modelo = modeloPorId(b.dados?.modelo);
    if (modelo.tipo === 'dobra') {
      return ['esquerda', 'direita'].map((lado) => ({
        ...base,
        prancha: { escuro, raio: '0.62', sangrar, dobra: lado, html: htmlDaDobra(b, ctx, lado) },
      }));
    }
    return [{ ...base, prancha: { escuro, raio: '0.62', sangrar, html: htmlDaPrancha(b, ctx) } }];
  },
  toTeX: (b, ctx) => (b.dados?.noTexto || (ctx.perfil && ctx.perfil !== 'artbook'))
    ? toTeXDaFiguraComposta(b, ctx.perfil || 'artbook')
    : toTeXDaPrancha(b),
  resumo: (b) => String(b.dados?.titulo || b.dados?.numero || '').trim(),
};
