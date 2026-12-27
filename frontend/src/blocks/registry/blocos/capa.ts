import { COLUNA, TIPO_BLOCO, TIPO_CAMPO } from '../../../constants.ts';
import { paraLaTeX } from '../../../inline.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { editavel, esc, type BlocoComum, type DefinicaoBloco } from '../comum.ts';

function campoCapa(b: BlocoComum, chave: string, placeholder: string, tag = 'div'): string {
  const valor = String(b.dados?.[chave] ?? '');
  return `<${tag} class="capa-${chave}" data-placeholder="${esc(placeholder)}"${editavel(b, chave)}>${esc(valor).replace(/\n/g, '<br>')}</${tag}>`;
}

export const capa: DefinicaoBloco = {
  label: 'Capa',
  categoria: 'abertura',
  dicaInline: 'Capa em página inteira (sem número de página). Clique em qualquer campo para editar diretamente na folha.',
  fields: [
    { key: 'imagem', label: 'Imagem de capa', tipo: 'arquivo' },
    { key: 'etiqueta', label: 'Categoria / selo', tipo: TIPO_CAMPO.TEXTO, inline: true, dica: 'ex.: WHITE PAPER, RELATÓRIO TÉCNICO' },
    { key: 'cabecalho', label: 'Cabeçalho das páginas', tipo: TIPO_CAMPO.TEXTO, dica: 'texto à esquerda no topo das páginas (vazio = usa o selo)' },
    { key: 'titulo', label: 'Título', tipo: TIPO_CAMPO.AREA, inline: true },
    { key: 'subtitulo', label: 'Subtítulo', tipo: TIPO_CAMPO.TEXTO, inline: true },
    { key: 'descricao', label: 'Tipo / autoria', tipo: TIPO_CAMPO.TEXTO, inline: true, dica: 'ex.: Monografia técnica ilustrada' },
    { key: 'data', label: 'Data', tipo: TIPO_CAMPO.TEXTO, inline: true, dica: 'ex.: 16 de dezembro de 2026' },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.CAPA),
  colunaPadrao: COLUNA.TEXTO,
  foraDaGrade: true,
  foraDoFluxo: true,
  espacos: { antes: 0, depois: 0 },
  fatias: (b) => {
    const imagem = String(b.dados?.imagem ?? '').trim();
    const html = '<div class="capa-folha">'
      + (imagem ? `<img class="capa-imagem" src="${esc(imagem)}" alt="">` : '')
      + '<div class="capa-faixa-topo" aria-hidden="true"></div>'
      + '<div class="capa-corpo">'
      + '<div class="capa-bloco-superior">'
      + campoCapa(b, 'etiqueta', 'WHITE PAPER')
      + campoCapa(b, 'titulo', 'Título do documento', 'h1')
      + campoCapa(b, 'subtitulo', 'Subtítulo')
      + '</div>'
      + '<div class="capa-bloco-inferior">'
      + campoCapa(b, 'descricao', 'Descrição ou autoria')
      + campoCapa(b, 'data', 'Data')
      + '</div>'
      + '</div>'
      + '<div class="capa-faixa-base" aria-hidden="true"></div>'
      + '</div>';
    return [{
      tipo: TIPO_BLOCO.CAPA,
      id: b.id,
      nome: 'Capa',
      html: '',
      notas: [],
      fatiar: null,
      paginaEspecial: {
        id: `${b.id}-capa`,
        titulo: 'Capa',
        html,
        classes: 'papel-pretextual papel-capa-editorial',
        blocoId: b.id,
        semFolio: true,
        contaFolha: false,
        paridadeAlvo: '',
      },
    }];
  },
  toTeX: (b, ctx) => {
    const tex = (chave: string) => paraLaTeX(String(b.dados?.[chave] ?? '').trim());
    const etiqueta = tex('etiqueta');
    const titulo = tex('titulo');
    const subtitulo = tex('subtitulo');
    const descricao = tex('descricao');
    const data = tex('data');
    const cabecalho = tex('cabecalho') || etiqueta;
    return [
      // O adaptador do Nuwell repete os dois no topo e no pé das páginas.
      ...(ctx.perfil === 'nuwell-report' && titulo ? [`\\title{${titulo}}`] : []),
      ...(ctx.perfil === 'nuwell-report' && cabecalho ? [`\\renewcommand{\\mtoNuwellCabecalho}{${cabecalho}}`] : []),
      // Só o adaptador do Nuwell define as cores; nos outros elas nascem aqui.
      ...(ctx.perfil === 'nuwell-report' ? [] : ['\\providecolor{mar}{HTML}{006C65}\\providecolor{tinta}{HTML}{163447}\\providecolor{fundo}{HTML}{ECF5F3}']),
      '\\begin{titlepage}',
      '\\begin{tikzpicture}[remember picture,overlay]',
      '\\fill[mar] (current page.north west) rectangle ([yshift=-1.4cm]current page.north east);',
      '\\fill[fundo] (current page.south west) rectangle ([yshift=2.7cm]current page.south east);',
      '\\end{tikzpicture}',
      '\\par\\sffamily\\vspace*{38mm}',
      ...(etiqueta ? [`\\color{mar}{\\bfseries\\large ${etiqueta}\\par}`, '\\vspace{8mm}'] : []),
      ...(titulo ? [`\\color{tinta}{\\raggedright\\bfseries\\fontsize{32}{38}\\selectfont ${titulo}\\par}`, '\\vspace{10mm}'] : []),
      ...(subtitulo ? [`{\\Large ${subtitulo}\\par}`] : []),
      '\\vfill',
      ...(descricao ? [`\\color{tinta}{\\large ${descricao}\\par}`] : []),
      ...(data ? [`\\vspace{3mm}{${data}\\par}`] : []),
      '\\vspace{18mm}',
      '\\end{titlepage}',
      '',
    ].join('\n');
  },
  resumo: (b) => String(b.dados?.titulo || 'Capa').trim(),
};
