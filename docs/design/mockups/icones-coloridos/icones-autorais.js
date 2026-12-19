(function (global) {
  'use strict';

  /*
   * Famílias autorais desenhadas para este mockup: Caderno e Esquadro.
   * Nenhum desenho foi copiado de sistemas de terceiros. O conjunto
   * "atual" continua sendo o Bootstrap Icons já usado pelo ribbon.
   * Caderno: 20x20, traço 1,7, pontas e junções arredondadas, dobra de folha.
   * Esquadro: 20x20, traço 1,55, pontas quadradas, arestas retas e cantos cortados.
   */

  var PAG_A = '<path d="M3.5 2.1H11.6L16.5 7.0V17.9H3.5Z"/><path d="M11.6 2.1V7.0H16.5"/>';
  var PAG_B = '<path d="M3.2 2.0H11.5L16.7 7.2V18.0H8.0L3.2 13.2Z"/>';
  var CHECK_A = '<path d="M6.0 11.4L8.5 13.9L13.8 8.3"/>';

  var ICONES_A = {
    template: PAG_A +
      '<rect x="5.5" y="8.7" width="4.0" height="2.5" rx="0.8"/><rect x="10.4" y="8.7" width="4.0" height="2.5" rx="0.8"/><rect x="5.5" y="12.0" width="4.0" height="2.5" rx="0.8"/><rect x="10.4" y="12.0" width="4.0" height="2.5" rx="0.8"/>',
    'texto-literal':
      '<path d="M3.9 16.4L7.1 4.2L10.3 16.4"/><path d="M5.2 12.5H9.0"/><circle cx="13.0" cy="12.7" r="2.2"/><path d="M15.2 9.6V16.4"/><path d="M3.2 17.3H16.8"/>',
    'codigo-latex':
      '<rect x="2.7" y="2.9" width="6.5" height="14.2" rx="2.0"/><rect x="10.8" y="2.9" width="6.5" height="14.2" rx="2.0"/><path d="M4.9 6.2L8.0 13.8"/><path d="M12.5 7.3H15.7"/><path d="M12.5 9.8H15.7"/><path d="M12.5 12.3H14.6"/>',
    exemplo: PAG_A +
      '<path d="M5.4 12.5A4.9 4.9 0 0 1 12.0 6.7"/><path d="M8.3 10.6L10.2 8.7"/><circle cx="10.8" cy="8.1" r=".6" fill="currentColor" stroke="none"/><path d="M8.1 12.2V15.5"/><path d="M6.7 15.5H9.5"/><path d="M12.7 7.2Q13.7 6.2 13.1 5.0"/>',
    'exemplo-atividades': PAG_A +
      '<path d="M10 7.2C8.5 9.3 7.0 10.9 7.0 12.5A3.0 3.0 0 0 0 13.0 12.5C13.0 10.9 11.5 9.3 10 7.2Z"/><path d="M6.3 16.1Q8.0 15.2 9.7 16.1T13.1 16.1"/>',
    limpar:
      '<path d="M3.8 14.1L8.4 6.1H12.6L8.0 14.1Z"/><path d="M5.6 10.8H9.8"/><path d="M2.9 15.9H4.7"/><path d="M6.0 16.2H6.8"/><path d="M11.4 15.8H16.8"/>',
    'autor-data':
      '<path d="M6.9 4.3Q4.2 10.0 6.9 15.7"/><path d="M13.1 4.3Q15.8 10.0 13.1 15.7"/><path d="M8.6 6.3H11.4V12.6L10.0 11.7L8.6 12.6Z"/>',
    numerico:
      '<path d="M7.3 4.6H5.2V15.4H7.3"/><path d="M12.7 4.6H14.8V15.4H12.7"/><path d="M9.5 8.1L10.8 7.0V13.2"/><path d="M9.3 13.4H12.0"/>',
    professor:
      '<circle cx="6.1" cy="10.2" r="3.0"/><circle cx="13.9" cy="10.2" r="3.0"/><path d="M9.1 9.8Q10 9.2 10.9 9.8"/><path d="M3.1 9.2L1.7 7.8"/><path d="M16.9 9.2L18.3 7.8"/>',
    aluno:
      '<path d="M2.9 8.7L10 4.8L17.1 8.7L10 12.6Z"/><path d="M5.3 10.6V13.2C6.9 14.3 8.4 14.8 10 14.8C11.6 14.8 13.1 14.3 14.7 13.2V10.6"/><path d="M13.7 9.6V14.6"/><circle cx="13.7" cy="15.1" r=".6" fill="currentColor" stroke="none"/>',
    comparar:
      '<path d="M2.7 4.8H6.8L9.0 7.0V16.6H2.7Z"/><path d="M6.8 4.8V7.0H9.0"/><path d="M4.0 9.5H7.5"/><path d="M4.0 11.5H7.5"/><path d="M11.4 3.7H15.5L17.7 5.9V15.5H11.4Z"/><path d="M15.5 3.7V5.9H17.7"/><path d="M12.7 8.6H16.2"/><path d="M12.7 10.6H15.6"/>',
    exercicios: PAG_A +
      '<rect x="5.8" y="8.7" width="2.5" height="2.5" rx="0.6"/><path d="M6.2 10.0L6.9 10.7L7.8 9.5"/><path d="M9.4 10.0H14.2"/><rect x="5.8" y="12.3" width="2.5" height="2.5" rx="0.6"/><path d="M6.2 13.6L6.9 14.3L7.8 13.1"/><path d="M9.4 13.6H13.3"/>',
    'texto-principal': PAG_A +
      '<path d="M6.0 8.8H14.0"/><path d="M6.0 11.0H14.0"/><path d="M6.0 13.2H12.4"/><path d="M6.0 15.4H10.2"/>',
    'uma-coluna': PAG_A +
      '<path d="M7.0 9.0H13.0"/><path d="M7.0 11.2H13.0"/><path d="M7.0 13.4H12.2"/><path d="M7.0 15.6H11.2"/>',
    'duas-colunas': PAG_A +
      '<path d="M6.0 9.2H9.2"/><path d="M6.0 11.6H9.2"/><path d="M6.0 14.0H8.4"/><path d="M10.8 9.2H14.0"/><path d="M10.8 11.6H14.0"/><path d="M10.8 14.0H13.2"/>',
    dicas:
      '<path d="M10 4.4C7.6 4.4 5.8 6.3 5.8 8.6C5.8 10.1 6.6 11.2 7.7 12.0V13.4H12.3V12.0C13.4 11.2 14.2 10.1 14.2 8.6C14.2 6.3 12.4 4.4 10 4.4Z"/><path d="M8.1 13.4H11.9"/><path d="M8.5 14.8H11.5"/><path d="M8.4 9.0Q10 7.4 11.6 9.0"/><path d="M10 2.4V3.4"/><path d="M4.2 5.2L5.0 6.0"/><path d="M15.8 5.2L15.0 6.0"/>',
    resolucoes: PAG_A + CHECK_A,
    orientacoes:
      '<path d="M4.6 4.4H15.4Q16.6 4.4 16.6 5.6V11.9Q16.6 13.1 15.4 13.1H9.8L7.4 15.4V13.1H4.6Q3.4 13.1 3.4 11.9V5.6Q3.4 4.4 4.6 4.4Z"/><path d="M6.3 7.3H13.7"/><path d="M6.3 9.5H11.7"/>',
    enunciados: PAG_A +
      '<path d="M7.6 8.8C7.6 6.6 12.4 6.6 12.4 9.0C12.4 10.4 10.0 10.7 10.0 12.4"/><circle cx="10" cy="14.3" r=".65" fill="currentColor" stroke="none"/>'
  };

  var ICONES_B = {
    template: PAG_B +
      '<rect x="5.5" y="8.6" width="4.1" height="2.6"/><rect x="10.4" y="8.6" width="4.1" height="2.6"/><rect x="5.5" y="12.1" width="4.1" height="2.6"/><rect x="10.4" y="12.1" width="4.1" height="2.6"/>',
    'texto-literal':
      '<path d="M8.4 4.2H10.9C12.6 4.2 13.8 5.4 13.8 7.2C13.8 9.0 12.6 10.2 10.9 10.2H8.4"/><path d="M8.4 4.2V16.0"/><path d="M11.0 4.2V16.0"/><path d="M8.4 16.0H11.0"/>',
    'codigo-latex':
      '<rect x="2.8" y="2.8" width="6.4" height="14.4" rx="0.5"/><rect x="10.8" y="2.8" width="6.4" height="14.4" rx="0.5"/><path d="M5.6 7.0L4.2 9.5L5.6 12.0"/><path d="M6.8 7.0L8.2 9.5L6.8 12.0"/><path d="M7.6 6.5L6.2 12.5"/><path d="M12.4 7.5H15.8"/><path d="M12.4 10.0H15.8"/><path d="M12.4 12.5H14.6"/>',
    exemplo: PAG_B +
      '<circle cx="9.8" cy="11.3" r="2.8"/><path d="M9.8 11.3L12.0 9.1"/><circle cx="11.4" cy="9.7" r=".55" fill="currentColor" stroke="none"/><path d="M13.0 7.8Q14.0 6.8 13.7 5.6"/>',
    'exemplo-atividades': PAG_B +
      '<path d="M10 7.1L6.9 12.0C6.2 13.1 6.9 14.4 7.7 15.0C8.9 15.9 11.0 15.9 12.2 15.0C13.1 14.4 13.8 13.1 13.1 12.0Z"/><path d="M6.4 16.0Q8.0 15.2 9.6 16.0T12.8 16.0"/>',
    limpar:
      '<path d="M4.0 14.1L8.4 6.1H12.8L8.4 14.1Z"/><path d="M5.8 10.6H10.0"/><path d="M2.8 16.0H4.6"/><path d="M6.4 16.0H7.2"/><path d="M11.4 15.8H16.8"/>',
    'autor-data':
      '<path d="M6.9 4.3Q4.2 10.0 6.9 15.7"/><path d="M13.1 4.3Q15.8 10.0 13.1 15.7"/><path d="M8.6 6.3H11.4V12.6L10.0 11.7L8.6 12.6Z"/>',
    numerico:
      '<path d="M7.3 4.6H5.2V15.4H7.3"/><path d="M12.7 4.6H14.8V15.4H12.7"/><path d="M9.5 8.1L10.8 7.0V13.2"/><path d="M9.3 13.4H12.0"/>',
    professor:
      '<rect x="3.2" y="6.8" width="5.6" height="6.0" rx="0.5"/><rect x="11.2" y="6.8" width="5.6" height="6.0" rx="0.5"/><path d="M8.8 9.8H11.2"/><path d="M3.2 8.4L1.8 7.0"/><path d="M16.8 8.4L18.2 7.0"/>',
    aluno:
      '<path d="M2.8 8.4L10 4.2L17.2 8.4L10 12.6Z"/><path d="M5.4 10.8V13.4H14.6V10.8"/><path d="M13.8 9.6V14.8"/><rect x="13.4" y="14.8" width="0.8" height="0.8" fill="currentColor" stroke="none"/>',
    comparar:
      '<path d="M2.7 4.8H6.8L9.0 7.0V16.6H2.7Z"/><path d="M6.8 4.8V7.0H9.0"/><path d="M4.0 9.5H7.5"/><path d="M4.0 11.5H7.5"/><path d="M11.4 3.7H15.5L17.7 5.9V15.5H11.4Z"/><path d="M15.5 3.7V5.9H17.7"/><path d="M12.7 8.6H16.2"/><path d="M12.7 10.6H15.6"/>',
    exercicios: PAG_B +
      '<rect x="5.8" y="8.7" width="2.5" height="2.5"/><path d="M6.2 10.0L6.9 10.7L7.8 9.5"/><path d="M9.4 10.0H14.2"/><rect x="5.8" y="12.3" width="2.5" height="2.5"/><path d="M6.2 13.6L6.9 14.3L7.8 13.1"/><path d="M9.4 13.6H13.3"/>',
    'texto-principal': PAG_B +
      '<path d="M6.0 8.8H14.0"/><path d="M6.0 11.0H14.0"/><path d="M6.0 13.2H12.4"/><path d="M6.0 15.4H10.2"/>',
    'uma-coluna': PAG_B +
      '<path d="M7.0 9.0H13.0"/><path d="M7.0 11.2H13.0"/><path d="M7.0 13.4H12.2"/><path d="M7.0 15.6H11.2"/>',
    'duas-colunas': PAG_B +
      '<path d="M6.0 9.2H9.2"/><path d="M6.0 11.6H9.2"/><path d="M6.0 14.0H8.4"/><path d="M10.8 9.2H14.0"/><path d="M10.8 11.6H14.0"/><path d="M10.8 14.0H13.2"/>',
    dicas:
      '<path d="M10 4.4C7.6 4.4 5.8 6.3 5.8 8.6C5.8 10.1 6.6 11.2 7.7 12.0V13.4H12.3V12.0C13.4 11.2 14.2 10.1 14.2 8.6C14.2 6.3 12.4 4.4 10 4.4Z"/><path d="M8.1 13.4H11.9"/><path d="M8.5 14.8H11.5"/><path d="M8.4 9.0Q10 7.4 11.6 9.0"/><path d="M10 2.4V3.4"/><path d="M4.2 5.2L5.0 6.0"/><path d="M15.8 5.2L15.0 6.0"/>',
    resolucoes: PAG_B + CHECK_A,
    orientacoes:
      '<path d="M4.6 4.4H15.4Q16.6 4.4 16.6 5.6V11.9Q16.6 13.1 15.4 13.1H9.8L7.4 15.4V13.1H4.6Q3.4 13.1 3.4 11.9V5.6Q3.4 4.4 4.6 4.4Z"/><path d="M6.3 7.3H13.7"/><path d="M6.3 9.5H11.7"/>',
    enunciados: PAG_B +
      '<path d="M7.6 8.8C7.6 6.6 12.4 6.6 12.4 9.0C12.4 10.4 10.0 10.7 10.0 12.4"/><circle cx="10" cy="14.3" r=".65" fill="currentColor" stroke="none"/>'
  };

  var ATRIBUTOS = {
    caderno: 'viewBox="0 0 20 20" width="100%" height="100%" class="icone-svg" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"',
    esquadro: 'viewBox="0 0 20 20" width="100%" height="100%" class="icone-svg" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="square" stroke-linejoin="miter" xmlns="http://www.w3.org/2000/svg"'
  };

  var ICONES = { caderno: ICONES_A, esquadro: ICONES_B };

  var FAMILIAS = [
    {
      id: 'atual', nome: 'Atual (referência)', autoral: false,
      resumo: 'Os 19 desenhos que o ribbon usa hoje (Bootstrap Icons), mantidos no Antes e no seletor como linha de base.'
    },
    {
      id: 'caderno', nome: 'Caderno', autoral: true,
      resumo: 'Traço arredondado de 1,7 px, dobra de página e detalhes de anotação. Mais orgânico, de banca de estudo.'
    },
    {
      id: 'esquadro', nome: 'Esquadro', autoral: true,
      resumo: 'Traço seco de 1,55 px, pontas quadradas e folhas com cantos cortados. Mais técnico, de projeto e diagrama.'
    }
  ];

  var FAMILIA_PADRAO = 'caderno';
  var AMOSTRA_FAMILIA = ['template', 'texto-literal', 'codigo-latex', 'autor-data', 'comparar', 'dicas'];

  function render(familiaId, item) {
    if (!item) return '';
    if (familiaId === 'atual' || !ICONES[familiaId]) {
      return global.IconesRibbon ? global.IconesRibbon.render(item.simbolo) : '';
    }
    var conteudo = ICONES[familiaId][item.id];
    if (!conteudo) return global.IconesRibbon ? global.IconesRibbon.render(item.simbolo) : '';
    return '<svg ' + ATRIBUTOS[familiaId] + '>' + conteudo + '</svg>';
  }

  global.FamiliasIcones = {
    FAMILIAS: FAMILIAS,
    FAMILIA_PADRAO: FAMILIA_PADRAO,
    AMOSTRA_FAMILIA: AMOSTRA_FAMILIA,
    render: render
  };
})(window);
