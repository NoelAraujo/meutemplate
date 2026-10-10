/** Exemplo executável compartilhado pelas instruções dos templates e da CLI. */
export const EXEMPLO_FIGURA_MISTA = JSON.stringify({
  modelo: 'livre', tema: 'claro', titulo: 'Método, energia, contornos e diagrama',
  linhas: [
    { id: 'l-imagem', figura: { tipo: 'imagem', imagem: 'imagens/metodo-a.png', figuraLargura: '1',
      legendaFigura: 'Método de medição', credito: 'Autoria Própria', etiqueta: 'fig:metodo' }, codigo: null },
    { id: 'l-equacao', figura: { tipo: 'equacao', equacaoLatex: String.raw`E=\frac{1}{2}mv^2`, figuraLargura: '1',
      legendaFigura: 'Energia cinética', credito: 'Autoria Própria', etiqueta: 'fig:energia' }, codigo: null },
    { id: 'l-grafico', figura: { tipo: 'grafico', equacaoLatex: 'z=x^2-y^2', figuraLargura: '1',
      grafico: { tipo: 'contour_map', altura: 60, opcoes: { enforce1to1: false,
        domainXMin: '-3', domainXMax: '3', domainYMin: '-2', domainYMax: '2', palette: 'viridis', showColorbar: true } },
      legendaFigura: 'Mapa de contorno', credito: 'Autoria Própria', etiqueta: 'fig:mapa' }, codigo: null },
    { id: 'l-tikz', figura: { tipo: 'tikz', imagem: '',
      tikz: String.raw`\begin{tikzpicture}\draw[->] (0,0)--(2,0);\node at (1,0.4) {Método};\end{tikzpicture}`,
      figuraLargura: '1', legendaFigura: 'Etapa do método', credito: 'Autoria Própria', etiqueta: 'fig:diagrama' }, codigo: null },
  ],
});
