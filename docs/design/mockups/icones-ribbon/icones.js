(function (global) {
  'use strict';

  /*
   * Ícones do laboratório.
   * - O bloco ATUAIS guarda os desenhos que o app usa hoje (Bootstrap Icons 1.2.7,
   *   MIT, copiados de frontend/src/ui/ribbon-icones.mts) apenas para a coluna "Antes".
   * - ICONES desenha o MESMO comando em cinco famílias: contorno (fio, pincel, prumo),
   *   massa preenchida com recortes (bloco) e duas tintas (duotone).
   *   Tudo é SVG inline, sem fonte de ícone, sem rede.
   */
  var ATUAIS = {
  "layout-text-window": "<g fill=\"currentColor\"><path d=\"M3 6.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1h-5a.5.5 0 0 1-.5-.5m0 3a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1h-5a.5.5 0 0 1-.5-.5m.5 2.5a.5.5 0 0 0 0 1h5a.5.5 0 0 0 0-1z\"/><path d=\"M2 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V2a2 2 0 0 0-2-2zm12 1a1 1 0 0 1 1 1v1H1V2a1 1 0 0 1 1-1zm1 3v10a1 1 0 0 1-1 1h-2V4zm-4 0v11H2a1 1 0 0 1-1-1V4z\"/></g>",
  "type": "<path fill=\"currentColor\" d=\"m2.244 13.081l.943-2.803H6.66l.944 2.803H8.86L5.54 3.75H4.322L1 13.081zm2.7-7.923L6.34 9.314H3.51l1.4-4.156zm9.146 7.027h.035v.896h1.128V8.125c0-1.51-1.114-2.345-2.646-2.345c-1.736 0-2.59.916-2.666 2.174h1.108c.068-.718.595-1.19 1.517-1.19c.971 0 1.518.52 1.518 1.464v.731H12.19c-1.647.007-2.522.8-2.522 2.058c0 1.319.957 2.18 2.345 2.18c1.06 0 1.716-.43 2.078-1.011zm-1.763.035c-.752 0-1.456-.397-1.456-1.244c0-.65.424-1.115 1.408-1.115h1.805v.834c0 .896-.752 1.525-1.757 1.525\"/>",
  "file-code": "<g fill=\"currentColor\"><path d=\"M6.646 5.646a.5.5 0 1 1 .708.708L5.707 8l1.647 1.646a.5.5 0 0 1-.708.708l-2-2a.5.5 0 0 1 0-.708zm2.708 0a.5.5 0 1 0-.708.708L10.293 8L8.646 9.646a.5.5 0 0 0 .708.708l2-2a.5.5 0 0 0 0-.708z\"/><path d=\"M2 2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zm10-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1\"/></g>",
  "file-text": "<g fill=\"currentColor\"><path d=\"M5 4a.5.5 0 0 0 0 1h6a.5.5 0 0 0 0-1zm-.5 2.5A.5.5 0 0 1 5 6h6a.5.5 0 0 1 0 1H5a.5.5 0 0 1-.5-.5M5 8a.5.5 0 0 0 0 1h6a.5.5 0 0 0 0-1zm0 2a.5.5 0 0 0 0 1h3a.5.5 0 0 0 0-1z\"/><path d=\"M2 2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zm10-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1\"/></g>",
  "eraser": "<path fill=\"currentColor\" d=\"M8.086 2.207a2 2 0 0 1 2.828 0l3.879 3.879a2 2 0 0 1 0 2.828l-5.5 5.5A2 2 0 0 1 7.879 15H5.12a2 2 0 0 1-1.414-.586l-2.5-2.5a2 2 0 0 1 0-2.828zm2.121.707a1 1 0 0 0-1.414 0L4.16 7.547l5.293 5.293l4.633-4.633a1 1 0 0 0 0-1.414zM8.746 13.547L3.453 8.254L1.914 9.793a1 1 0 0 0 0 1.414l2.5 2.5a1 1 0 0 0 .707.293H7.88a1 1 0 0 0 .707-.293z\"/>",
  "journal-bookmark": "<g fill=\"currentColor\"><path fill-rule=\"evenodd\" d=\"M6 8V1h1v6.117L8.743 6.07a.5.5 0 0 1 .514 0L11 7.117V1h1v7a.5.5 0 0 1-.757.429L9 7.083L6.757 8.43A.5.5 0 0 1 6 8\"/><path d=\"M3 0h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2v-1h1v1a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v1H1V2a2 2 0 0 1 2-2\"/><path d=\"M1 5v-.5a.5.5 0 0 1 1 0V5h.5a.5.5 0 0 1 0 1h-2a.5.5 0 0 1 0-1zm0 3v-.5a.5.5 0 0 1 1 0V8h.5a.5.5 0 0 1 0 1h-2a.5.5 0 0 1 0-1zm0 3v-.5a.5.5 0 0 1 1 0v.5h.5a.5.5 0 0 1 0 1h-2a.5.5 0 0 1 0-1z\"/></g>",
  "list-ol": "<g fill=\"currentColor\"><path fill-rule=\"evenodd\" d=\"M5 11.5a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5m0-4a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5m0-4a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5\"/><path d=\"M1.713 11.865v-.474H2c.217 0 .363-.137.363-.317c0-.185-.158-.31-.361-.31c-.223 0-.367.152-.373.31h-.59c.016-.467.373-.787.986-.787c.588-.002.954.291.957.703a.595.595 0 0 1-.492.594v.033a.615.615 0 0 1 .569.631c.003.533-.502.8-1.051.8c-.656 0-1-.37-1.008-.794h.582c.008.178.186.306.422.309c.254 0 .424-.145.422-.35c-.002-.195-.155-.348-.414-.348h-.3zm-.004-4.699h-.604v-.035c0-.408.295-.844.958-.844c.583 0 .96.326.96.756c0 .389-.257.617-.476.848l-.537.572v.03h1.054V9H1.143v-.395l.957-.99c.138-.142.293-.304.293-.508c0-.18-.147-.32-.342-.32a.33.33 0 0 0-.342.338zM2.564 5h-.635V2.924h-.031l-.598.42v-.567l.629-.443h.635z\"/></g>",
  "person-workspace": "<g fill=\"currentColor\"><path d=\"M4 16s-1 0-1-1s1-4 5-4s5 3 5 4s-1 1-1 1zm4-5.95a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5\"/><path d=\"M2 1a2 2 0 0 0-2 2v9.5A1.5 1.5 0 0 0 1.5 14h.653a5.4 5.4 0 0 1 1.066-2H1V3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v9h-2.219c.554.654.89 1.373 1.066 2h.653a1.5 1.5 0 0 0 1.5-1.5V3a2 2 0 0 0-2-2z\"/></g>",
  "mortarboard": "<g fill=\"currentColor\"><path d=\"M8.211 2.047a.5.5 0 0 0-.422 0l-7.5 3.5a.5.5 0 0 0 .025.917l7.5 3a.5.5 0 0 0 .372 0L14 7.14V13a1 1 0 0 0-1 1v2h3v-2a1 1 0 0 0-1-1V6.739l.686-.275a.5.5 0 0 0 .025-.917zM8 8.46L1.758 5.965L8 3.052l6.242 2.913z\"/><path d=\"M4.176 9.032a.5.5 0 0 0-.656.327l-.5 1.7a.5.5 0 0 0 .294.605l4.5 1.8a.5.5 0 0 0 .372 0l4.5-1.8a.5.5 0 0 0 .294-.605l-.5-1.7a.5.5 0 0 0-.656-.327L8 10.466zm-.068 1.873l.22-.748l3.496 1.311a.5.5 0 0 0 .352 0l3.496-1.311l.22.748L8 12.46z\"/></g>",
  "layout-split": "<path fill=\"currentColor\" d=\"M0 3a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2zm8.5-1v12H14a1 1 0 0 0 1-1V3a1 1 0 0 0-1-1zm-1 0H2a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h5.5z\"/>",
  "card-checklist": "<g fill=\"currentColor\"><path d=\"M14.5 3a.5.5 0 0 1 .5.5v9a.5.5 0 0 1-.5.5h-13a.5.5 0 0 1-.5-.5v-9a.5.5 0 0 1 .5-.5zm-13-1A1.5 1.5 0 0 0 0 3.5v9A1.5 1.5 0 0 0 1.5 14h13a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 14.5 2z\"/><path d=\"M7 5.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1h-5a.5.5 0 0 1-.5-.5m-1.496-.854a.5.5 0 0 1 0 .708l-1.5 1.5a.5.5 0 0 1-.708 0l-.5-.5a.5.5 0 1 1 .708-.708l.146.147l1.146-1.147a.5.5 0 0 1 .708 0M7 9.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1h-5a.5.5 0 0 1-.5-.5m-1.496-.854a.5.5 0 0 1 0 .708l-1.5 1.5a.5.5 0 0 1-.708 0l-.5-.5a.5.5 0 0 1 .708-.708l.146.147l1.146-1.147a.5.5 0 0 1 .708 0\"/></g>",
  "file-earmark-text": "<g fill=\"currentColor\"><path d=\"M5.5 7a.5.5 0 0 0 0 1h5a.5.5 0 0 0 0-1zM5 9.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1h-5a.5.5 0 0 1-.5-.5m0 2a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 0 1h-2a.5.5 0 0 1-.5-.5\"/><path d=\"M9.5 0H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V4.5zm0 1v2A1.5 1.5 0 0 0 11 4.5h2V14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1z\"/></g>",
  "file-earmark": "<path fill=\"currentColor\" d=\"M14 4.5V14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2h5.5zm-3 0A1.5 1.5 0 0 1 9.5 3V1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V4.5z\"/>",
  "lightbulb": "<path fill=\"currentColor\" d=\"M2 6a6 6 0 1 1 10.174 4.31c-.203.196-.359.4-.453.619l-.762 1.769A.5.5 0 0 1 10.5 13a.5.5 0 0 1 0 1a.5.5 0 0 1 0 1l-.224.447a1 1 0 0 1-.894.553H6.618a1 1 0 0 1-.894-.553L5.5 15a.5.5 0 0 1 0-1a.5.5 0 0 1 0-1a.5.5 0 0 1-.46-.302l-.761-1.77a2 2 0 0 0-.453-.618A5.98 5.98 0 0 1 2 6m6-5a5 5 0 0 0-3.479 8.592c.263.254.514.564.676.941L5.83 12h4.342l.632-1.467c.162-.377.413-.687.676-.941A5 5 0 0 0 8 1\"/>",
  "check2-square": "<g fill=\"currentColor\"><path d=\"M3 14.5A1.5 1.5 0 0 1 1.5 13V3A1.5 1.5 0 0 1 3 1.5h8a.5.5 0 0 1 0 1H3a.5.5 0 0 0-.5.5v10a.5.5 0 0 0 .5.5h10a.5.5 0 0 0 .5-.5V8a.5.5 0 0 1 1 0v5a1.5 1.5 0 0 1-1.5 1.5z\"/><path d=\"m8.354 10.354l7-7a.5.5 0 0 0-.708-.708L8 9.293L5.354 6.646a.5.5 0 1 0-.708.708l3 3a.5.5 0 0 0 .708 0\"/></g>",
  "chat-square-text": "<g fill=\"currentColor\"><path d=\"M14 1a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-2.5a2 2 0 0 0-1.6.8L8 14.333L6.1 11.8a2 2 0 0 0-1.6-.8H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1zM2 0a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2.5a1 1 0 0 1 .8.4l1.9 2.533a1 1 0 0 0 1.6 0l1.9-2.533a1 1 0 0 1 .8-.4H14a2 2 0 0 0 2-2V2a2 2 0 0 0-2-2z\"/><path d=\"M3 3.5a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5M3 6a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9A.5.5 0 0 1 3 6m0 2.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1h-5a.5.5 0 0 1-.5-.5\"/></g>",
  "question-square": "<g fill=\"currentColor\"><path d=\"M14 1a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1zM2 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V2a2 2 0 0 0-2-2z\"/><path d=\"M5.255 5.786a.237.237 0 0 0 .241.247h.825c.138 0 .248-.113.266-.25c.09-.656.54-1.134 1.342-1.134c.686 0 1.314.343 1.314 1.168c0 .635-.374.927-.965 1.371c-.673.489-1.206 1.06-1.168 1.987l.003.217a.25.25 0 0 0 .25.246h.811a.25.25 0 0 0 .25-.25v-.105c0-.718.273-.927 1.01-1.486c.609-.463 1.244-.977 1.244-2.056c0-1.511-1.276-2.241-2.673-2.241c-1.267 0-2.655.59-2.75 2.286m1.557 5.763c0 .533.425.927 1.01.927c.609 0 1.028-.394 1.028-.927c0-.552-.42-.94-1.029-.94c-.584 0-1.009.388-1.009.94\"/></g>"
};

  var FAMILIAS = {
    fio: {
      nome: 'Fio', tipo: 'linha', traco: 1.35, ponta: 'round', juncao: 'round',
      resumo: 'Linear fino', descricao: 'Traço de 1,35 px, cantos e pontas arredondados. Muito ar, pouca tinta.'
    },
    pincel: {
      nome: 'Pincel', tipo: 'linha', traco: 2.15, ponta: 'round', juncao: 'round',
      resumo: 'Traço grosso', descricao: 'Traço de 2,15 px, pontas redondas. Formas cheias e mais simpáticas.'
    },
    bloco: {
      nome: 'Bloco', tipo: 'bloco',
      resumo: 'Preenchido', descricao: 'Silhuetas preenchidas com recortes vazados. Leitura forte mesmo em 16 px.'
    },
    duotone: {
      nome: 'Duotone', tipo: 'duotone', traco: 1.45, ponta: 'round', juncao: 'round',
      resumo: 'Duas tintas', descricao: 'Massa em tom de destaque com contorno na tinta do texto.'
    },
    prumo: {
      nome: 'Prumo', tipo: 'linha', traco: 1.6, ponta: 'butt', juncao: 'miter',
      resumo: 'Geométrico', descricao: 'Traço reto de 1,6 px, pontas cortadas e cantos em ângulo — desenho técnico.'
    }
  };
  var ORDEM_FAMILIAS = ['fio', 'pincel', 'bloco', 'duotone', 'prumo'];

  var ICONES = {
    'template': {
      linhas: [
        'M6 2.8h12A2.6 2.6 0 0 1 20.6 5.4v13.2A2.6 2.6 0 0 1 18 21.2H6a2.6 2.6 0 0 1-2.6-2.6V5.4A2.6 2.6 0 0 1 6 2.8Z',
        'M3.4 8.2h17.2',
        'M9.6 8.2v13',
        'M12.8 11.8h4.8',
        'M12.8 15.1h4.8',
        'M6 11.8h1.6M6 15.1h1.6'
      ],
      solido: [
        'M6 2.8h12A2.6 2.6 0 0 1 20.6 5.4v13.2A2.6 2.6 0 0 1 18 21.2H6a2.6 2.6 0 0 1-2.6-2.6V5.4A2.6 2.6 0 0 1 6 2.8Z'
      ],
      cortes: [
        'M3.4 8.2h17.2',
        'M9.6 8.2v13',
        'M12.8 11.8h4.8',
        'M12.8 15.1h4.8',
        'M6 11.8h1.6M6 15.1h1.6'
      ],
      corteTraco: 1.7
    },
    'texto-literal': {
      linhas: [
        'M3.5 19.6 7.7 4.4h1.4l4.2 15.2',
        'M5.5 14h6.1',
        'M17.1 13.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8Z',
        'M20 13.6v5.8'
      ],
      solido: [
        'M2.5 20 7.2 3.8h2.1L13.8 20h-2.5l-.9-3.4H5.9L5 20Zm4.45-5.9h3.8L8.85 7Z',
        'M17 13.7a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Zm0 1.5a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6ZM19.8 13.7h1.6v5.6h-1.6Z'
      ]
    },
    'codigo-latex': {
      linhas: [
        'M9.7 5.6 4.2 12l5.5 6.4',
        'M14.3 5.6 19.8 12l-5.5 6.4',
        'M13.6 4.9 10.4 19.1'
      ],
      solido: [
        'M9.9 4.8 3.6 12l6.3 7.2 1.8-1.6L6.9 12l4.8-5.6Z',
        'M14.1 4.8 20.4 12l-6.3 7.2-1.8-1.6L17.1 12l-4.8-5.6Z',
        'M13.1 4.2h2.1L11.8 19.8h-2.1Z'
      ]
    },
    'exemplo': {
      linhas: [
        'M6.8 2.6h6.1l4.7 4.7v12.5a1.6 1.6 0 0 1-1.6 1.6H6.8a1.6 1.6 0 0 1-1.6-1.6V4.2a1.6 1.6 0 0 1 1.6-1.6Z',
        'M12.9 2.6v4.8h4.7',
        'M11.4 10.2l1.1 2.9 2.9 1.1-2.9 1.1-1.1 2.9-1.1-2.9-2.9-1.1 2.9-1.1Z'
      ],
      solido: [
        'M6.8 2.6h6.1l4.7 4.7v12.5a1.6 1.6 0 0 1-1.6 1.6H6.8a1.6 1.6 0 0 1-1.6-1.6V4.2a1.6 1.6 0 0 1 1.6-1.6Z'
      ],
      cortes: ['M12.9 2.6v4.8h4.7'],
      cortesCheios: ['M11.4 10.2l1.1 2.9 2.9 1.1-2.9 1.1-1.1 2.9-1.1-2.9-2.9-1.1 2.9-1.1Z'],
      corteTraco: 1.7
    },
    'exemplo-atividades': {
      linhas: [
        'M6.8 2.6h6.1l4.7 4.7v12.5a1.6 1.6 0 0 1-1.6 1.6H6.8a1.6 1.6 0 0 1-1.6-1.6V4.2a1.6 1.6 0 0 1 1.6-1.6Z',
        'M12.9 2.6v4.8h4.7',
        'M8.2 10.1h2.6v2.6H8.2Z',
        'M8.8 11.4l.8.9 1.4-1.7',
        'M12.4 11.4h3.8',
        'M8.2 14.7h2.6v2.6H8.2Z',
        'M8.8 16l.8.9 1.4-1.7',
        'M12.4 16h3.8'
      ],
      solido: [
        'M6.8 2.6h6.1l4.7 4.7v12.5a1.6 1.6 0 0 1-1.6 1.6H6.8a1.6 1.6 0 0 1-1.6-1.6V4.2a1.6 1.6 0 0 1 1.6-1.6Z'
      ],
      cortes: ['M12.9 2.6v4.8h4.7', 'M8.2 10.1h2.6v2.6H8.2Z', 'M8.8 11.4l.8.9 1.4-1.7', 'M12.4 11.4h3.8', 'M8.2 14.7h2.6v2.6H8.2Z', 'M8.8 16l.8.9 1.4-1.7', 'M12.4 16h3.8'],
      cortesCheios: [],
      corteTraco: 1.5
    },
    'limpar': {
      linhas: [
        { d: 'M6.2 8.2h11.6a2.2 2.2 0 0 1 2.2 2.2v3.2a2.2 2.2 0 0 1-2.2 2.2H6.2a2.2 2.2 0 0 1-2.2-2.2v-3.2a2.2 2.2 0 0 1 2.2-2.2Z', t: 'rotate(-32 12 12)' },
        { d: 'M9.7 8.2v7.6', t: 'rotate(-32 12 12)' },
        'M4.2 20.9h15.6'
      ],
      solido: [
        { d: 'M6.2 8.2h11.6a2.2 2.2 0 0 1 2.2 2.2v3.2a2.2 2.2 0 0 1-2.2 2.2H6.2a2.2 2.2 0 0 1-2.2-2.2v-3.2a2.2 2.2 0 0 1 2.2-2.2Z', t: 'rotate(-32 12 12)' },
        'M5.2 20.2h13.6v1.4H5.2Z'
      ],
      cortes: [{ d: 'M9.7 8.2v7.6', t: 'rotate(-32 12 12)' }],
      corteTraco: 1.8
    },
    'autor-data': {
      linhas: [
        'M7 3.2h10A2.2 2.2 0 0 1 19.2 5.4v13.2A2.2 2.2 0 0 1 17 20.8H7a2.2 2.2 0 0 1-2.2-2.2V5.4A2.2 2.2 0 0 1 7 3.2Z',
        'M7.8 3.2v17.6',
        'M11.4 3.2v6.6l2.1-1.6 2.1 1.6V3.2'
      ],
      solido: [
        'M7 3.2h10A2.2 2.2 0 0 1 19.2 5.4v13.2A2.2 2.2 0 0 1 17 20.8H7a2.2 2.2 0 0 1-2.2-2.2V5.4A2.2 2.2 0 0 1 7 3.2Z'
      ],
      cortes: ['M7.8 3.2v17.6'],
      cortesCheios: ['M11.4 3.2v6.6l2.1-1.6 2.1 1.6V3.2Z'],
      corteTraco: 1.8
    },
    'numerico': {
      linhas: [
        'M8.4 5.2H5.2v13.6h3.2',
        'M15.6 5.2h3.2v13.6h-3.2',
        'M11 9.2v6.9',
        'M9.9 10.4 11 9.3'
      ],
      solido: [
        'M8.9 4.4H4.4v15.2h4.5v-2H6.4V6.4h2.5Z',
        'M15.1 4.4h4.5v15.2h-4.5v-2h2.5V6.4h-2.5Z',
        'M10.8 7.2h2v9.6h-2Z',
        'M9.3 9.1 10.8 7.2v2.4L9.3 10.9Z'
      ]
    },
    'professor': {
      linhas: [
        'M8.3 4.5a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z',
        'M3.2 19.7c0-3 2.2-4.9 5.1-4.9s5.1 1.9 5.1 4.9Z',
        'M15.6 6.4h4.4a1.2 1.2 0 0 1 1.2 1.2v8a1.2 1.2 0 0 1-1.2 1.2h-4.4a1.2 1.2 0 0 1-1.2-1.2v-8a1.2 1.2 0 0 1 1.2-1.2Z',
        'M16.1 9.7h3M16.1 12.4h3'
      ],
      solido: [
        'M8.3 4.5a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z',
        'M3.2 19.7c0-3 2.2-4.9 5.1-4.9s5.1 1.9 5.1 4.9Z',
        'M15.6 6.4h4.4a1.2 1.2 0 0 1 1.2 1.2v8a1.2 1.2 0 0 1-1.2 1.2h-4.4a1.2 1.2 0 0 1-1.2-1.2v-8a1.2 1.2 0 0 1 1.2-1.2Z'
      ],
      cortes: ['M16.1 9.7h3M16.1 12.4h3'],
      corteTraco: 1.7
    },
    'aluno': {
      linhas: [
        'M12 5.6 3 10l9 4.4L21 10Z',
        'M7.2 12.1v3.4c0 2.2 2.2 3.7 4.8 3.7s4.8-1.5 4.8-3.7v-3.4',
        'M21 10v4.4'
      ],
      solido: [
        'M12 5.2 2.8 9.7 12 14.2l9.2-4.5Z',
        'M7.2 12.1v3.4c0 2.2 2.2 3.7 4.8 3.7s4.8-1.5 4.8-3.7v-3.4L12 14.4Z',
        'M20.8 9.8h1v5.2h-1Z'
      ]
    },
    'comparar': {
      linhas: [
        'M5 4.4h4.4a1.4 1.4 0 0 1 1.4 1.4v12.4a1.4 1.4 0 0 1-1.4 1.4H5a1.4 1.4 0 0 1-1.4-1.4V5.8A1.4 1.4 0 0 1 5 4.4Z',
        'M14.6 4.4H19a1.4 1.4 0 0 1 1.4 1.4v12.4a1.4 1.4 0 0 1-1.4 1.4h-4.4a1.4 1.4 0 0 1-1.4-1.4V5.8a1.4 1.4 0 0 1 1.4-1.4Z',
        'M6 8.4h3M6 11.2h3',
        'M15.6 8.4h3M15.6 11.2h3'
      ],
      solido: [
        'M5 4.4h4.4a1.4 1.4 0 0 1 1.4 1.4v12.4a1.4 1.4 0 0 1-1.4 1.4H5a1.4 1.4 0 0 1-1.4-1.4V5.8A1.4 1.4 0 0 1 5 4.4Z',
        'M14.6 4.4H19a1.4 1.4 0 0 1 1.4 1.4v12.4a1.4 1.4 0 0 1-1.4 1.4h-4.4a1.4 1.4 0 0 1-1.4-1.4V5.8a1.4 1.4 0 0 1 1.4-1.4Z'
      ],
      cortes: ['M6 8.4h3M6 11.2h3', 'M15.6 8.4h3M15.6 11.2h3'],
      corteTraco: 1.7
    },
    'exercicios': {
      linhas: [
        'M8.4 5.4H7a2 2 0 0 0-2 2v10.8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.4a2 2 0 0 0-2-2h-1.4',
        'M9.6 2.2h4.8a1.4 1.4 0 0 1 1.4 1.4v1.4a1.4 1.4 0 0 1-1.4 1.4H9.6A1.4 1.4 0 0 1 8.2 5V3.6a1.4 1.4 0 0 1 1.4-1.4Z',
        'M8.8 11.2l1.4 1.4 2.5-2.7',
        'M14.3 12.2h2.8',
        'M8.8 16.3l1.4 1.4 2.5-2.7',
        'M14.3 17.3h2.8'
      ],
      solido: [
        'M7 4.9h10a2.5 2.5 0 0 1 2.5 2.5v11.2a2.5 2.5 0 0 1-2.5 2.5H7a2.5 2.5 0 0 1-2.5-2.5V7.4A2.5 2.5 0 0 1 7 4.9Z',
        'M9.6 2.2h4.8a1.4 1.4 0 0 1 1.4 1.4v1.4a1.4 1.4 0 0 1-1.4 1.4H9.6A1.4 1.4 0 0 1 8.2 5V3.6a1.4 1.4 0 0 1 1.4-1.4Z'
      ],
      cortes: [
        'M8.6 6.6h6.8',
        'M8.8 11.2l1.4 1.4 2.5-2.7',
        'M14.3 12.2h2.8',
        'M8.8 16.3l1.4 1.4 2.5-2.7',
        'M14.3 17.3h2.8'
      ],
      corteTraco: 1.7
    },
    'texto-principal': {
      linhas: [
        'M6.8 2.6h6.1l4.7 4.7v12.5a1.6 1.6 0 0 1-1.6 1.6H6.8a1.6 1.6 0 0 1-1.6-1.6V4.2a1.6 1.6 0 0 1 1.6-1.6Z',
        'M12.9 2.6v4.8h4.7',
        'M8.4 11.4h6.4M8.4 14.6h6.4M8.4 17.8h4'
      ],
      solido: [
        'M6.8 2.6h6.1l4.7 4.7v12.5a1.6 1.6 0 0 1-1.6 1.6H6.8a1.6 1.6 0 0 1-1.6-1.6V4.2a1.6 1.6 0 0 1 1.6-1.6Z'
      ],
      cortes: ['M12.9 2.6v4.8h4.7', 'M8.4 11.4h6.4M8.4 14.6h6.4M8.4 17.8h4'],
      corteTraco: 1.7
    },
    'uma-coluna': {
      linhas: [
        'M7.6 2.8h8.8A1.4 1.4 0 0 1 17.8 4.2v15.6a1.4 1.4 0 0 1-1.4 1.4H7.6a1.4 1.4 0 0 1-1.4-1.4V4.2A1.4 1.4 0 0 1 7.6 2.8Z',
        'M8.8 8.4h6.4M8.8 11.7h6.4M8.8 15h6.4M8.8 18.3h4.2'
      ],
      solido: [
        'M7.6 2.8h8.8A1.4 1.4 0 0 1 17.8 4.2v15.6a1.4 1.4 0 0 1-1.4 1.4H7.6a1.4 1.4 0 0 1-1.4-1.4V4.2A1.4 1.4 0 0 1 7.6 2.8Z'
      ],
      cortes: ['M8.8 8.4h6.4M8.8 11.7h6.4M8.8 15h6.4M8.8 18.3h4.2'],
      corteTraco: 1.7
    },
    'duas-colunas': {
      linhas: [
        'M7.6 2.8h8.8A1.4 1.4 0 0 1 17.8 4.2v15.6a1.4 1.4 0 0 1-1.4 1.4H7.6a1.4 1.4 0 0 1-1.4-1.4V4.2A1.4 1.4 0 0 1 7.6 2.8Z',
        'M11.9 8.4v11.2',
        'M8 9h3.1M8 12.4h3.1M8 15.8h3.1',
        'M12.8 9h3.1M12.8 12.4h3.1M12.8 15.8h3.1'
      ],
      solido: [
        'M7.6 2.8h8.8A1.4 1.4 0 0 1 17.8 4.2v15.6a1.4 1.4 0 0 1-1.4 1.4H7.6a1.4 1.4 0 0 1-1.4-1.4V4.2A1.4 1.4 0 0 1 7.6 2.8Z'
      ],
      cortes: ['M11.9 8.4v11.2', 'M8 9h3.1M8 12.4h3.1M8 15.8h3.1', 'M12.8 9h3.1M12.8 12.4h3.1M12.8 15.8h3.1'],
      corteTraco: 1.55
    },
    'dicas': {
      linhas: [
        'M8.5 16.8c0-1.7-1-2.6-2-3.8a5.6 5.6 0 1 1 11 0c-1 1.2-2 2.1-2 3.8Z',
        'M9.4 18.2h5.2M10.1 20.5h3.8'
      ],
      solido: [
        'M8.5 16.8c0-1.7-1-2.6-2-3.8a5.6 5.6 0 1 1 11 0c-1 1.2-2 2.1-2 3.8Z',
        'M9.3 17.5h5.4v1.4H9.3Z',
        'M10.1 19.8h3.8v1.4h-3.8Z'
      ]
    },
    'resolucoes': {
      linhas: [
        'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z',
        'M8.3 12.3l2.4 2.4 4.9-5.1'
      ],
      solido: ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z'],
      cortes: ['M8.3 12.3l2.4 2.4 4.9-5.1'],
      corteTraco: 2.2
    },
    'orientacoes': {
      linhas: [
        'M6 4.6h12a2.4 2.4 0 0 1 2.4 2.4v7.4A2.4 2.4 0 0 1 18 16.8h-5.6L8 20.4v-3.6H6a2.4 2.4 0 0 1-2.4-2.4V7A2.4 2.4 0 0 1 6 4.6Z',
        'M7.4 8.5h9.2M7.4 11.9h5.7'
      ],
      solido: [
        'M6 4.6h12a2.4 2.4 0 0 1 2.4 2.4v7.4A2.4 2.4 0 0 1 18 16.8h-5.6L8 20.4v-3.6H6a2.4 2.4 0 0 1-2.4-2.4V7A2.4 2.4 0 0 1 6 4.6Z'
      ],
      cortes: ['M7.4 8.5h9.2M7.4 11.9h5.7'],
      corteTraco: 1.7
    },
    'enunciados': {
      linhas: [
        'M7.4 4.2h9.2a3.2 3.2 0 0 1 3.2 3.2v9.2a3.2 3.2 0 0 1-3.2 3.2H7.4a3.2 3.2 0 0 1-3.2-3.2V7.4a3.2 3.2 0 0 1 3.2-3.2Z',
        'M9.4 9.6a2.7 2.7 0 0 1 5.3.6c0 1.7-2.6 2.2-2.6 4',
        'M12.1 16.7v1.2'
      ],
      solido: [
        'M7.4 4.2h9.2a3.2 3.2 0 0 1 3.2 3.2v9.2a3.2 3.2 0 0 1-3.2 3.2H7.4a3.2 3.2 0 0 1-3.2-3.2V7.4a3.2 3.2 0 0 1 3.2-3.2Z'
      ],
      cortes: ['M9.4 9.6a2.7 2.7 0 0 1 5.3.6c0 1.7-2.6 2.2-2.6 4', 'M12.1 16.7v1.2'],
      corteTraco: 2
    }
  };

  var mascaraSeq = 0;

  function path(peca) {
    if (typeof peca === 'string') return '<path d="' + peca + '"/>';
    var t = peca.t ? ' transform="' + peca.t + '"' : '';
    return '<path d="' + peca.d + '"' + t + '/>';
  }

  function paths(lista) {
    var out = '';
    if (!lista) return out;
    for (var i = 0; i < lista.length; i++) out += path(lista[i]);
    return out;
  }

  function renderIcone(nome, familiaId, tamanho) {
    var def = ICONES[nome] || ICONES.template;
    var fid = FAMILIAS[familiaId] ? familiaId : 'fio';
    var fam = FAMILIAS[fid];
    var tam = tamanho || 24;
    var abertura = '<svg viewBox="0 0 24 24" width="' + tam + '" height="' + tam + '" class="icone icone--' + fid + '" aria-hidden="true" focusable="false" fill="none" xmlns="http://www.w3.org/2000/svg">';
    if (fam.tipo === 'bloco') {
      var id = 'rb-mascara-' + (++mascaraSeq);
      var cortes = '';
      if (def.cortes && def.cortes.length) {
        cortes += '<g fill="none" stroke="#000" stroke-width="' + (def.corteTraco || 1.8) + '" stroke-linecap="round" stroke-linejoin="round">' + paths(def.cortes) + '</g>';
      }
      if (def.cortesCheios && def.cortesCheios.length) {
        cortes += '<g fill="#000">' + paths(def.cortesCheios) + '</g>';
      }
      return abertura + '<defs><mask id="' + id + '" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="#fff"/>' + cortes + '</mask></defs><g fill="currentColor" fill-rule="evenodd" mask="url(#' + id + ')">' + paths(def.solido) + '</g></svg>';
    }
    if (fam.tipo === 'duotone') {
      return abertura + '<g class="icone-tom" fill="var(--rb-icon-accent)" fill-rule="evenodd">' + paths(def.solido) + '</g><g fill="none" stroke="currentColor" stroke-width="' + fam.traco + '" stroke-linecap="' + fam.ponta + '" stroke-linejoin="' + fam.juncao + '" stroke-miterlimit="4">' + paths(def.linhas) + '</g></svg>';
    }
    return abertura + '<g fill="none" stroke="currentColor" stroke-width="' + fam.traco + '" stroke-linecap="' + fam.ponta + '" stroke-linejoin="' + fam.juncao + '" stroke-miterlimit="4">' + paths(def.linhas) + '</g></svg>';
  }

  function renderAtual(simbolo, tamanho) {
    var tam = tamanho || 30;
    var conteudo = ATUAIS[simbolo] || '';
    return '<svg viewBox="0 0 16 16" width="' + tam + '" height="' + tam + '" class="icone icone--atual" aria-hidden="true" focusable="false" fill="currentColor" xmlns="http://www.w3.org/2000/svg">' + conteudo + '</svg>';
  }

  global.MockupIcones = {
    FAMILIAS: FAMILIAS,
    ORDEM_FAMILIAS: ORDEM_FAMILIAS,
    ICONES: ICONES,
    ATUAIS: ATUAIS,
    icone: renderIcone,
    atual: renderAtual
  };
})(window);
