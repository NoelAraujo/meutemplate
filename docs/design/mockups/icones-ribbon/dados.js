(function (global) {
  'use strict';

  /*
   * Dados do laboratório. Fonte da verdade do ribbon real:
   * frontend/src/ui/ribbon-editor.ts (catálogo e grupos), frontend/svelte/src/menus/menus-da-barra.ts
   * (itens, títulos e ícones atuais) e frontend/src/ui/ribbon-icones.mts (mapa de símbolos).
   * O recorte de prévia é a categoria Layout (5 grupos, 19 comandos).
   */

  var ATUAL = {
    claro: {
      band: '#FFFFFF', groupBg: '#FFFFFF', ink: '#262C35', muted: '#596574', line: '#DEDEDE',
      accent: '#1456CC', onAccent: '#FFFFFF', selected: '#E5EFFF', selectedInk: '#1456CC',
      hover: '#F1F3F6', iconAccent: '#B9C9E8', focus: '#1456CC', danger: '#B3261E',
      title: '#FFFFFF', titleText: '#242424', canvas: '#E6E6E6'
    },
    escuro: {
      band: '#24272C', groupBg: '#24272C', ink: '#F1F4FA', muted: '#BDC7D4', line: '#464B53',
      accent: '#94BDFF', onAccent: '#102345', selected: '#263F64', selectedInk: '#94BDFF',
      hover: '#2C3036', iconAccent: '#3D5680', focus: '#94BDFF', danger: '#FF8A80',
      title: '#191B1F', titleText: '#FFFFFF', canvas: '#15171A'
    }
  };

  var DIRECOES = [
    {
      id: 'editorial', nome: 'Editorial Clássico', rotulo: 'Editorial',
      familiaPadrao: 'fio',
      resumo: 'Papel quente, tinta vinho e tipografia de revista. O documento como objeto editorial.',
      voz: 'Serifa editorial · versaletes',
      ativo: 'filete inferior + marca ✓ + peso',
      tokens: {
        claro: {
          band: '#F7F0E2', groupBg: '#FBF5E9', ink: '#2A211C', muted: '#6B5C4E', line: '#DDCEB7',
          accent: '#8A2F3A', onAccent: '#FFF8EC', selected: '#F0DAC7', selectedInk: '#3B211C',
          hover: '#EFE5D3', iconAccent: '#DFB8A7', focus: '#8A2F3A', danger: '#A0362B',
          title: '#2A211C', titleText: '#F7F0E2', canvas: '#E6DDCC'
        },
        escuro: {
          band: '#1C1713', groupBg: '#241D18', ink: '#F0E6D6', muted: '#B7A791', line: '#463A2D',
          accent: '#DD9A86', onAccent: '#2A1210', selected: '#3E2C22', selectedInk: '#F7ECDC',
          hover: '#2D241D', iconAccent: '#6B4038', focus: '#DD9A86', danger: '#F08E80',
          title: '#0F0C0A', titleText: '#F0E6D6', canvas: '#120F0D'
        }
      },
      estilo: {
        '--rb-raio-item': '4px', '--rb-raio-grupo': '0px', '--rb-item-width': '90px',
        '--rb-item-min': '66px', '--rb-item-gap': '2px',
        '--rb-font-label': '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Liberation Serif", serif',
        '--rb-font-group': '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Liberation Serif", serif',
        '--rb-label-size': '11.5px', '--rb-label-weight': '500',
        '--rb-group-size': '11px', '--rb-group-weight': '600',
        '--rb-group-tracking': '0.07em', '--rb-group-transform': 'none'
      }
    },
    {
      id: 'tecnico', nome: 'Prumo de Engenharia', rotulo: 'Prumo',
      familiaPadrao: 'prumo',
      resumo: 'Mesa de desenho: malha, marcações e azul de projeto. Cada grupo vira uma peça cotada.',
      voz: 'Sans técnica + mono cotada',
      ativo: 'moldura + barra lateral + canto + peso',
      tokens: {
        claro: {
          band: '#F2F8F9', groupBg: '#FFFFFF', ink: '#12242E', muted: '#4F6470', line: '#C2D5DC',
          accent: '#0E6480', onAccent: '#F3FBFD', selected: '#D5EBF1', selectedInk: '#0A2C38',
          hover: '#E4F0F3', iconAccent: '#A7D5E1', focus: '#0E6480', danger: '#AC3525',
          title: '#0D2A37', titleText: '#EAF5F8', canvas: '#DDE8EB'
        },
        escuro: {
          band: '#0B1A23', groupBg: '#102530', ink: '#E1EEF3', muted: '#9DB5C0', line: '#29434F',
          accent: '#5FC4E0', onAccent: '#06212B', selected: '#163E4E', selectedInk: '#DDF4FA',
          hover: '#16303C', iconAccent: '#2B5B6B', focus: '#5FC4E0', danger: '#FF9A84',
          title: '#071219', titleText: '#E1EEF3', canvas: '#050D12'
        }
      },
      estilo: {
        '--rb-raio-item': '2px', '--rb-raio-grupo': '2px', '--rb-item-width': '86px',
        '--rb-item-min': '66px', '--rb-item-gap': '2px',
        '--rb-font-label': '"Inter", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif',
        '--rb-font-group': 'ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace',
        '--rb-label-size': '11.5px', '--rb-label-weight': '500',
        '--rb-group-size': '10.5px', '--rb-group-weight': '600',
        '--rb-group-tracking': '0.12em', '--rb-group-transform': 'uppercase'
      }
    },
    {
      id: 'papel', nome: 'Papel & Tinta', rotulo: 'Papel & Tinta',
      familiaPadrao: 'pincel',
      resumo: 'Risografia e carimbo: papel cru, tinta vermelha e sombras de impressão fora de registro.',
      voz: 'Humanista + itálico de caderno',
      ativo: 'carimbo ✓ + contorno + sombra + peso',
      tokens: {
        claro: {
          band: '#F5EBD7', groupBg: '#FAF3E4', ink: '#26221C', muted: '#6C6150', line: '#D9C8AC',
          accent: '#AD3C26', onAccent: '#FFF9EE', selected: '#F3D5BE', selectedInk: '#2C1E17',
          hover: '#EEE1C9', iconAccent: '#E4B59C', focus: '#AD3C26', danger: '#9E2B22',
          title: '#2A221B', titleText: '#F7EEDD', canvas: '#E8DEC9'
        },
        escuro: {
          band: '#1D1813', groupBg: '#272019', ink: '#F2E8D5', muted: '#BDAC92', line: '#493C2D',
          accent: '#EE8A6C', onAccent: '#2C140E', selected: '#41301F', selectedInk: '#F8EBD8',
          hover: '#30271E', iconAccent: '#724637', focus: '#EE8A6C', danger: '#F39A85',
          title: '#120F0C', titleText: '#F2E8D5', canvas: '#14110D'
        }
      },
      estilo: {
        '--rb-raio-item': '10px', '--rb-raio-grupo': '12px', '--rb-item-width': '102px',
        '--rb-item-min': '68px', '--rb-item-gap': '3px',
        '--rb-font-label': '"Optima", "Candara", "Trebuchet MS", "Segoe UI", system-ui, sans-serif',
        '--rb-font-group': 'Georgia, "Times New Roman", serif',
        '--rb-label-size': '11.5px', '--rb-label-weight': '500',
        '--rb-group-size': '12px', '--rb-group-weight': '500',
        '--rb-group-tracking': '0.01em', '--rb-group-transform': 'none'
      }
    },
    {
      id: 'geometria', nome: 'Cartaz Geométrico', rotulo: 'Cartaz',
      familiaPadrao: 'bloco',
      resumo: 'Grade suíça, massas chapadas e um azul elétrico. Nada de meio-tom.',
      voz: 'Geométrica seca · caixa alta',
      ativo: 'inversão em bloco + quadrado de canto + peso',
      tokens: {
        claro: {
          band: '#EEEAE0', groupBg: '#F5F2EA', ink: '#171614', muted: '#585349', line: '#CCC5B6',
          accent: '#1E43E8', onAccent: '#F7F5EE', selected: '#171614', selectedInk: '#F5F1E7',
          hover: '#E1DCD0', iconAccent: '#BFC6FF', focus: '#1E43E8', danger: '#B53518',
          title: '#171614', titleText: '#F5F1E7', canvas: '#DDD8CC'
        },
        escuro: {
          band: '#111110', groupBg: '#1A1A18', ink: '#F1EEE5', muted: '#B6AF9F', line: '#3B3933',
          accent: '#9BA8FF', onAccent: '#0A1030', selected: '#F1EEE5', selectedInk: '#151412',
          hover: '#24231F', iconAccent: '#393F77', focus: '#9BA8FF', danger: '#FF9472',
          title: '#151412', titleText: '#F1EEE5', canvas: '#0B0B0A'
        }
      },
      estilo: {
        '--rb-raio-item': '0px', '--rb-raio-grupo': '0px', '--rb-item-width': '84px',
        '--rb-item-min': '66px', '--rb-item-gap': '2px',
        '--rb-font-label': '"Futura", "Century Gothic", "Avenir Next", "Montserrat", "Trebuchet MS", sans-serif',
        '--rb-font-group': '"Futura", "Century Gothic", "Avenir Next", "Montserrat", "Trebuchet MS", sans-serif',
        '--rb-label-size': '11.5px', '--rb-label-weight': '500',
        '--rb-group-size': '10px', '--rb-group-weight': '800',
        '--rb-group-tracking': '0.14em', '--rb-group-transform': 'uppercase'
      }
    },
    {
      id: 'sinal', nome: 'Estação Sinal', rotulo: 'Sinal',
      familiaPadrao: 'duotone',
      resumo: 'Terminal noturno: fósforo verde, monoespaçada e contraste de painel. Para quem trabalha com a luz apagada.',
      voz: 'Mono de terminal',
      ativo: 'inversão em fósforo + LED de estado + peso',
      tokens: {
        claro: {
          band: '#ECF2EB', groupBg: '#F7FAF5', ink: '#0D1D14', muted: '#456150', line: '#C2D4C4',
          accent: '#1E6B3D', onAccent: '#F4FBF5', selected: '#10281A', selectedInk: '#E2F4E8',
          hover: '#E0EAE1', iconAccent: '#B7E38A', focus: '#1E6B3D', danger: '#A33A1D',
          title: '#0C1C14', titleText: '#E2F4E8', canvas: '#DEE8DD'
        },
        escuro: {
          band: '#07130E', groupBg: '#0B1B14', ink: '#E2F4E9', muted: '#9DB9A9', line: '#244232',
          accent: '#B9F04B', onAccent: '#07130E', selected: '#B9F04B', selectedInk: '#07130E',
          hover: '#10261C', iconAccent: '#4F7A56', focus: '#B9F04B', danger: '#FF9474',
          title: '#030907', titleText: '#E2F4E9', canvas: '#030806'
        }
      },
      estilo: {
        '--rb-raio-item': '3px', '--rb-raio-grupo': '3px', '--rb-item-width': '90px',
        '--rb-item-min': '68px', '--rb-item-gap': '2px',
        '--rb-font-label': 'ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace',
        '--rb-font-group': 'ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace',
        '--rb-label-size': '10.5px', '--rb-label-weight': '500',
        '--rb-group-size': '10px', '--rb-group-weight': '600',
        '--rb-group-tracking': '0.14em', '--rb-group-transform': 'uppercase'
      }
    }
  ];

  var RIBBON = {
    categoria: 'Layout',
    grupos: [
      {
        id: 'documento', titulo: 'Documento',
        itens: [
          { id: 'template', rotulo: 'Template', atual: 'layout-text-window', tipo: 'acao', fala: 'abriria o seletor de modelos.', tituloApp: 'Escolher a formatação do documento' },
          { id: 'texto-literal', rotulo: 'Texto Literal', atual: 'type', tipo: 'toggle', tituloApp: 'Preserva espaços e quebras de linha exatas' },
          { id: 'codigo-latex', rotulo: 'Código LaTeX ao lado', atual: 'file-code', tipo: 'toggle', inicial: true, tituloApp: 'Divide a tela entre o código LaTeX e a folha. Os dois lados editam o mesmo documento.' },
          { id: 'exemplo', rotulo: 'Carregar Exemplo', atual: 'file-text', tipo: 'acao', fala: 'carregaria o exemplo de engenharia (radar / antenas).', tituloApp: 'Carrega um documento TG ITA de engenharia (radar / antenas)' },
          { id: 'exemplo-atividades', rotulo: 'Carregar Exemplo de atividades', atual: 'file-text', tipo: 'acao', fala: 'carregaria o exemplo de atividades (ciclo da água).', tituloApp: 'Carrega um documento Artbook com cinco folhas de atividade (ciclo da água)' },
          { id: 'limpar', rotulo: 'Limpar texto', atual: 'eraser', tipo: 'acao', perigo: true, fala: 'pediria confirmação antes de esvaziar o documento.', tituloApp: 'Esvazia o documento' }
        ]
      },
      {
        id: 'referencias', titulo: 'Referências',
        itens: [
          { id: 'autor-data', rotulo: 'Autor-data (SOBRENOME, 2020)', atual: 'journal-bookmark', tipo: 'radio', radio: 'citacao', inicial: true, tituloApp: 'Sistema ABNT autor-data: a chamada mostra o sobrenome e o ano, e a lista fica em ordem alfabética' },
          { id: 'numerico', rotulo: 'Numérico [1]', atual: 'list-ol', tipo: 'radio', radio: 'citacao', tituloApp: 'Sistema numérico: a chamada mostra o número, e a lista é numerada na ordem de citação' }
        ]
      },
      {
        id: 'material', titulo: 'Material',
        itens: [
          { id: 'professor', rotulo: 'Versão do professor', atual: 'person-workspace', tipo: 'radio', radio: 'versao', inicial: true, tituloApp: 'Material completo: inclui dicas, resoluções e orientações' },
          { id: 'aluno', rotulo: 'Versão do aluno', atual: 'mortarboard', tipo: 'radio', radio: 'versao', tituloApp: 'Omite dica, resolução e orientação ao professor (configurável no projeto)' },
          { id: 'comparar', rotulo: 'Comparar versões', atual: 'layout-split', tipo: 'toggle', tituloApp: 'Mostra lado a lado a versão do aluno e a do professor, sem alterar o documento' },
          { id: 'exercicios', rotulo: 'Somente exercícios', atual: 'card-checklist', tipo: 'toggle', tituloApp: 'A folha, a impressão e o .tex trazem só os grupos de exercício, sem o texto corrido' },
          { id: 'texto-principal', rotulo: 'Somente texto principal', atual: 'file-earmark-text', tipo: 'toggle', tituloApp: 'Oculta os exercícios na folha e mantém o texto principal' }
        ]
      },
      {
        id: 'folha-exercicios', titulo: 'Folha de exercícios · Artbook',
        itens: [
          { id: 'uma-coluna', rotulo: 'Uma coluna · A4', atual: 'file-earmark', tipo: 'radio', radio: 'folha', inicial: true, tituloApp: 'Uma coluna em folha A4 quando “Somente exercícios” estiver ligado' },
          { id: 'duas-colunas', rotulo: 'Duas colunas · A4', atual: 'layout-split', tipo: 'radio', radio: 'folha', tituloApp: 'Duas colunas equilibradas em folha A4 quando “Somente exercícios” estiver ligado' }
        ]
      },
      {
        id: 'aluno', titulo: 'Na versão do aluno',
        itens: [
          { id: 'dicas', rotulo: 'Ocultar dicas', atual: 'lightbulb', tipo: 'toggle', inicial: true },
          { id: 'resolucoes', rotulo: 'Ocultar resoluções', atual: 'check2-square', tipo: 'toggle', inicial: true },
          { id: 'orientacoes', rotulo: 'Ocultar orientações ao professor', atual: 'chat-square-text', tipo: 'toggle', inicial: true },
          { id: 'enunciados', rotulo: 'Ocultar enunciados', atual: 'question-square', tipo: 'toggle' }
        ]
      }
    ]
  };

  var TOKEN_NOMES = {
    band: 'Superfície', groupBg: 'Cartão do grupo', ink: 'Tinta', muted: 'Tinta secundária',
    line: 'Linha', accent: 'Destaque', onAccent: 'Sobre destaque', selected: 'Seleção',
    selectedInk: 'Tinta na seleção', hover: 'Hover', iconAccent: 'Tom duotone',
    focus: 'Foco', danger: 'Perigo', title: 'Barra superior', titleText: 'Texto da barra',
    canvas: 'Fundo da bancada'
  };

  var AMOSTRAS = ['band', 'ink', 'muted', 'accent', 'onAccent', 'selected', 'selectedInk', 'iconAccent', 'danger'];

  var PARES_CONTRASTE = [
    { frente: 'ink', fundo: 'band', nome: 'Texto / superfície', minimo: 4.5 },
    { frente: 'muted', fundo: 'band', nome: 'Texto secundário / superfície', minimo: 4.5 },
    { frente: 'selectedInk', fundo: 'selected', nome: 'Texto ativo / seleção', minimo: 4.5 },
    { frente: 'onAccent', fundo: 'accent', nome: 'Texto sobre destaque', minimo: 4.5 },
    { frente: 'accent', fundo: 'band', nome: 'Ícone e marca / superfície', minimo: 3 },
    { frente: 'danger', fundo: 'band', nome: 'Perigo / superfície', minimo: 4.5 },
    { frente: 'focus', fundo: 'band', nome: 'Anel de foco / superfície', minimo: 3 }
  ];

  var MAPA_APP = {
    band: '--editor-ribbon', groupBg: '--editor-panel', ink: '--editor-text', muted: '--editor-muted',
    line: '--editor-border', accent: '--editor-accent', onAccent: '--editor-on-accent',
    selected: '--editor-selected', title: '--editor-title', titleText: '--editor-title-text', canvas: '--editor-canvas'
  };

  var INVENTARIO = [
    {
      categoria: 'Arquivo',
      grupos: [
        { titulo: 'Arquivo', itens: ['Salvar', 'Abrir projetos…', 'Importar projeto LaTeX…', 'Editar CSS do documento…'] },
        { titulo: 'Exportação', itens: ['Pacote LaTeX', 'Código LaTeX', 'Bibliografia', 'Imprimir / PDF'] }
      ]
    },
    {
      categoria: 'Início',
      grupos: [
        { titulo: 'Área de transferência', itens: ['Colar', 'Copiar'] },
        { titulo: 'Formatação', itens: ['Fonte', 'Tamanho da fonte', 'Negrito', 'Itálico', 'Sublinhado'] },
        { titulo: 'Texto', itens: ['Parágrafo', 'Título', 'Lista'] },
        { titulo: 'Documento', itens: ['Template', 'Código LaTeX'] },
        { titulo: 'Zoom', itens: ['Na largura', 'Página inteira'] },
        { titulo: 'Painéis', itens: ['Inspetor'] }
      ]
    },
    {
      categoria: 'Inserir',
      nota: 'Depende do perfil e do estado do documento. Núcleo: Abertura, Texto principal, Figuras, tabelas e código e Referências. Também entram os grupos da paleta do perfil (Abertura, Texto principal, Exercícios, Figuras, tabelas e código, Apartes na margem, Pranchas e Referências). Os grupos marcados como condicionais só aparecem quando o perfil/estado permite.',
      grupos: [
        { titulo: 'Abertura', itens: ['Capítulo'] },
        { titulo: 'Texto principal', itens: ['Seção (com subníveis)', 'Parágrafo', 'Lista', 'Citação longa', 'Equação'] },
        { titulo: 'Figuras, tabelas e código', itens: ['Figura', 'Linha do tempo', 'Tabela', 'Código'] },
        { titulo: 'Referências', itens: ['Referência'] },
        { titulo: 'Trabalho acadêmico', condicional: true, itens: ['Páginas pré-textuais'] },
        { titulo: 'Apêndices e anexos', condicional: true, itens: ['Novo apêndice', 'Novo anexo'] },
        { titulo: 'Exercícios', condicional: true, itens: ['Exercício proposto', 'Exercício resolvido'] },
        { titulo: 'Recursos científicos', condicional: true, itens: ['Recurso científico'] }
      ]
    },
    {
      categoria: 'Layout', destaque: true,
      nota: 'É o recorte do laboratório: 5 grupos e 19 comandos, os mesmos da faixa do print.',
      grupos: [
        { titulo: 'Documento', itens: ['Template', 'Texto Literal', 'Código LaTeX ao lado', 'Carregar Exemplo', 'Carregar Exemplo de atividades', 'Limpar texto'] },
        { titulo: 'Referências', itens: ['Autor-data (SOBRENOME, 2020)', 'Numérico [1]'] },
        { titulo: 'Material', itens: ['Versão do professor', 'Versão do aluno', 'Comparar versões', 'Somente exercícios', 'Somente texto principal'] },
        { titulo: 'Folha de exercícios · Artbook', itens: ['Uma coluna · A4', 'Duas colunas · A4'] },
        { titulo: 'Na versão do aluno', itens: ['Ocultar dicas', 'Ocultar resoluções', 'Ocultar orientações ao professor', 'Ocultar enunciados'] }
      ]
    },
    {
      categoria: 'Revisão',
      grupos: [
        { titulo: 'Edição', itens: ['Editar diretamente', 'Sugerir alterações', 'Comentar trecho', 'Próxima revisão', 'Revisar citações de objetos', 'Criar parágrafo de análise ao inserir'] },
        { titulo: 'Edição em equipe', nota: 'Compartilhar figura e Sair da sala aparecem conforme o estado da sala.', itens: ['Criar sala de colaboração', 'Compartilhar figura', 'Sair da sala'] }
      ]
    },
    {
      categoria: 'Exibir',
      grupos: [
        { titulo: 'Painéis', itens: ['Estrutura', 'Inspetor'] },
        { titulo: 'Zoom', itens: ['Encaixar na largura', 'Página inteira'] },
        { titulo: 'Páginas', itens: ['Páginas lado a lado', 'Empilhar pré-textuais', 'Empilhar capítulos', 'Empilhar pós-textuais'] },
        { titulo: 'Área de trabalho', itens: ['Sincronizar empilhamento', 'Edição fluida', 'Tema escuro', 'Estrutura sempre aberta'] },
        { titulo: 'Réguas e medidas', itens: ['Réguas', 'Cotas das bordas', 'Medir trecho', 'Unidade da régua'] },
        { titulo: 'Etiquetas LaTeX', itens: ['Editar ao duplo clique no objeto', 'Editar ao passar o mouse'] }
      ]
    },
    {
      categoria: 'Aparência',
      grupos: [
        { titulo: 'Aparência', itens: ['Cores e fundos', 'Tema escuro'] },
        { titulo: 'Leitura', itens: ['Edição fluida', 'Estrutura aberta'] }
      ]
    },
    {
      categoria: 'IA',
      grupos: [
        { titulo: 'Edição com a IA que você usa', itens: ['Copiar trecho para a IA…', 'Colar resposta da IA…'] },
        { titulo: 'Arquivos do agente', itens: ['Atualizar arquivos do agente'] }
      ]
    }
  ];

  global.MockupDados = {
    ATUAL: ATUAL,
    DIRECOES: DIRECOES,
    RIBBON: RIBBON,
    TOKEN_NOMES: TOKEN_NOMES,
    AMOSTRAS: AMOSTRAS,
    PARES_CONTRASTE: PARES_CONTRASTE,
    MAPA_APP: MAPA_APP,
    INVENTARIO: INVENTARIO
  };
})(window);
