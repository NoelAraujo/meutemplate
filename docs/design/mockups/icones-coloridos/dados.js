(function (global) {
  'use strict';

  /*
   * Recorte: categoria Layout do ribbon atual (5 grupos, 19 comandos).
   * Estrutura, rótulos, ícones e estados vêm de:
   * frontend/src/ui/ribbon-editor.ts, frontend/svelte/src/menus/menus-da-barra.ts
   * e frontend/src/ui/ribbon-icones.mts.
   * A única coisa que muda nesta rodada é a cor aplicada ao SVG de cada comando.
   */

  var GRUPOS = [
    {
      id: 'documento', titulo: 'Documento',
      itens: [
        { id: 'template', appId: 'abrir-templates', rotulo: 'Template', simbolo: 'layout-text-window', tipo: 'acao', fala: 'abriria o seletor de modelos.', tituloApp: 'Escolher a formatação do documento' },
        { id: 'texto-literal', appId: 'literal', rotulo: 'Texto Literal', simbolo: 'type', tipo: 'toggle', tituloApp: 'Preserva espaços e quebras de linha exatas' },
        { id: 'codigo-latex', appId: 'modo-latex', rotulo: 'Código LaTeX ao lado', simbolo: 'file-code', tipo: 'toggle', inicial: true, tituloApp: 'Divide a tela entre o código LaTeX e a folha. Os dois lados editam o mesmo documento.' },
        { id: 'exemplo', appId: 'exemplo', rotulo: 'Carregar Exemplo', simbolo: 'file-text', tipo: 'acao', fala: 'carregaria o exemplo de engenharia (radar / antenas).', tituloApp: 'Carrega um documento TG ITA de engenharia (radar / antenas)' },
        { id: 'exemplo-atividades', appId: 'exemplo-atividades', rotulo: 'Carregar Exemplo de atividades', simbolo: 'file-text', tipo: 'acao', fala: 'carregaria o exemplo de atividades (ciclo da água).', tituloApp: 'Carrega um documento Artbook com cinco folhas de atividade (ciclo da água)' },
        { id: 'limpar', appId: 'limpar', rotulo: 'Limpar texto', simbolo: 'eraser', tipo: 'acao', fala: 'pediria confirmação antes de esvaziar o documento.', tituloApp: 'Esvazia o documento' }
      ]
    },
    {
      id: 'referencias', titulo: 'Referências',
      itens: [
        { id: 'autor-data', appId: 'citacao-autor-data', rotulo: 'Autor-data (SOBRENOME, 2020)', simbolo: 'journal-bookmark', tipo: 'radio', radio: 'citacao', inicial: true, tituloApp: 'Sistema ABNT autor-data: a chamada mostra o sobrenome e o ano, e a lista fica em ordem alfabética' },
        { id: 'numerico', appId: 'citacao-numerico', rotulo: 'Numérico [1]', simbolo: 'list-ol', tipo: 'radio', radio: 'citacao', tituloApp: 'Sistema numérico: a chamada mostra o número, e a lista é numerada na ordem de citação' }
      ]
    },
    {
      id: 'material', titulo: 'Material',
      itens: [
        { id: 'professor', appId: 'material-professor', rotulo: 'Versão do professor', simbolo: 'person-workspace', tipo: 'radio', radio: 'versao', inicial: true, tituloApp: 'Material completo: inclui dicas, resoluções e orientações' },
        { id: 'aluno', appId: 'material-aluno', rotulo: 'Versão do aluno', simbolo: 'mortarboard', tipo: 'radio', radio: 'versao', tituloApp: 'Omite dica, resolução e orientação ao professor (configurável no projeto)' },
        { id: 'comparar', appId: 'comparar-versoes', rotulo: 'Comparar versões', simbolo: 'layout-split', tipo: 'toggle', tituloApp: 'Mostra lado a lado a versão do aluno e a do professor, sem alterar o documento' },
        { id: 'exercicios', appId: 'material-somente-exercicios', rotulo: 'Somente exercícios', simbolo: 'card-checklist', tipo: 'toggle', tituloApp: 'A folha, a impressão e o .tex trazem só os grupos de exercício, sem o texto corrido' },
        { id: 'texto-principal', appId: 'material-somente-texto-principal', rotulo: 'Somente texto principal', simbolo: 'file-earmark-text', tipo: 'toggle', tituloApp: 'Oculta os exercícios na folha e mantém o texto principal' }
      ]
    },
    {
      id: 'folha-exercicios', titulo: 'Folha de exercícios · Artbook',
      itens: [
        { id: 'uma-coluna', appId: 'material-layout-uma-coluna', rotulo: 'Uma coluna · A4', simbolo: 'file-earmark', tipo: 'radio', radio: 'folha', inicial: true, tituloApp: 'Uma coluna em folha A4 quando “Somente exercícios” estiver ligado' },
        { id: 'duas-colunas', appId: 'material-layout-duas-colunas', rotulo: 'Duas colunas · A4', simbolo: 'layout-split', tipo: 'radio', radio: 'folha', tituloApp: 'Duas colunas equilibradas em folha A4 quando “Somente exercícios” estiver ligado' }
      ]
    },
    {
      id: 'aluno', titulo: 'Na versão do aluno',
      itens: [
        { id: 'dicas', appId: 'material-aluno-dica', rotulo: 'Ocultar dicas', simbolo: 'lightbulb', tipo: 'toggle', inicial: true },
        { id: 'resolucoes', appId: 'material-aluno-resolucao', rotulo: 'Ocultar resoluções', simbolo: 'check2-square', tipo: 'toggle', inicial: true },
        { id: 'orientacoes', appId: 'material-aluno-orientacao', rotulo: 'Ocultar orientações ao professor', simbolo: 'chat-square-text', tipo: 'toggle', inicial: true },
        { id: 'enunciados', appId: 'material-aluno-enunciado', rotulo: 'Ocultar enunciados', simbolo: 'question-square', tipo: 'toggle' }
      ]
    }
  ];

  var ESQUEMAS = [
    {
      id: 'individuais', nome: 'Cores individuais',
      resumo: 'Uma matiz própria por comando. Variedade com saturação controlada e sem neon.',
      estilo: 'cor', alvo: 4.5,
      cores: {
        'template': '#2C598C', 'texto-literal': '#52358D', 'codigo-latex': '#257483',
        'exemplo': '#30824C', 'exemplo-atividades': '#5B7D2C', 'limpar': '#91322B',
        'autor-data': '#2C7770', 'numerico': '#3B388A', 'professor': '#855723',
        'aluno': '#2A6C89', 'comparar': '#843984', 'exercicios': '#3E7830',
        'texto-principal': '#3C4D7C', 'uma-coluna': '#707C1F', 'duas-colunas': '#8C4C2C',
        'dicas': '#87751D', 'resolucoes': '#2F7960', 'orientacoes': '#6E3E89',
        'enunciados': '#8C3157'
      }
    },
    {
      id: 'sobrio', nome: 'Sóbrio acadêmico',
      resumo: 'Tintas baixas, de anotação. A cor aparece, mas não disputa com o texto.',
      estilo: 'cor', alvo: 4.5,
      cores: {
        'template': '#3E5C7E', 'texto-literal': '#5A487F', 'codigo-latex': '#376C76',
        'exemplo': '#407753', 'exemplo-atividades': '#5C7439', 'limpar': '#86413C',
        'autor-data': '#396F6A', 'numerico': '#49487A', 'professor': '#785936',
        'aluno': '#3D687B', 'comparar': '#7D4A7D', 'exercicios': '#486F3E',
        'texto-principal': '#485270', 'uma-coluna': '#6D7632', 'duas-colunas': '#80533C',
        'dicas': '#776C31', 'resolucoes': '#3D715F', 'orientacoes': '#6E4983',
        'enunciados': '#82405B'
      }
    },
    {
      id: 'semantico', nome: 'Semântico por grupo',
      resumo: 'Cada grupo puxa uma família de cor; o comando varia o tom dentro dela. “Limpar texto” fica vermelho por ser destrutivo.',
      estilo: 'cor', alvo: 4.5,
      cores: {
        'template': '#30547E', 'texto-literal': '#394584', 'codigo-latex': '#2A6B7E',
        'exemplo': '#32698F', 'exemplo-atividades': '#315B9B', 'limpar': '#8E352F',
        'autor-data': '#2C7264', 'numerico': '#3A807E', 'professor': '#613776',
        'aluno': '#7B3D71', 'comparar': '#5B427B', 'exercicios': '#6A396A',
        'texto-principal': '#744B81', 'uma-coluna': '#826726', 'duas-colunas': '#827629',
        'dicas': '#7D3157', 'resolucoes': '#713D4C', 'orientacoes': '#87404C',
        'enunciados': '#843367'
      }
    },
    {
      id: 'viva', nome: 'Viva, mas elegante',
      resumo: 'Joias profundas: mais saturação, mesma luminosidade baixa e contraste de sobra.',
      estilo: 'cor', alvo: 4.5,
      cores: {
        'template': '#23538B', 'texto-literal': '#4B298E', 'codigo-latex': '#1E7080',
        'exemplo': '#228142', 'exemplo-atividades': '#577E20', 'limpar': '#93271F',
        'autor-data': '#22776F', 'numerico': '#2C2989', 'professor': '#855319',
        'aluno': '#1E6685', 'comparar': '#862D86', 'exercicios': '#347B23',
        'texto-principal': '#2B4282', 'uma-coluna': '#6F7C18', 'duas-colunas': '#8C4521',
        'dicas': '#847115', 'resolucoes': '#237B5E', 'orientacoes': '#682E8A',
        'enunciados': '#8D2551'
      }
    },
    {
      id: 'duotone', nome: 'Duotone sutil',
      resumo: 'O traço continua o mesmo; um halo tênue da própria cor dá o segundo tom atrás do glifo.',
      estilo: 'halo', alvo: 4.5,
      cores: {
        'template': '#365E8C', 'texto-literal': '#593F8D', 'codigo-latex': '#2E7684',
        'exemplo': '#398452', 'exemplo-atividades': '#5F7F34', 'limpar': '#913C36',
        'autor-data': '#347972', 'numerico': '#44418B', 'professor': '#845C2E',
        'aluno': '#33708A', 'comparar': '#894389', 'exercicios': '#457B37',
        'texto-principal': '#44537E', 'uma-coluna': '#717C29', 'duas-colunas': '#8C5336',
        'dicas': '#84752A', 'resolucoes': '#377B65', 'orientacoes': '#72458C',
        'enunciados': '#8D3A5C'
      }
    },
    {
      id: 'contraste', nome: 'Alto contraste',
      resumo: 'As mesmas famílias em tons bem fundos: 19/19 acima de 7:1 no repouso.',
      estilo: 'cor', alvo: 7.0,
      cores: {
        'template': '#20456F', 'texto-literal': '#3E266D', 'codigo-latex': '#1C5C69',
        'exemplo': '#226538', 'exemplo-atividades': '#45611F', 'limpar': '#71241E',
        'autor-data': '#206059', 'numerico': '#2C296A', 'professor': '#6B4519',
        'aluno': '#1E546B', 'comparar': '#652965', 'exercicios': '#2F6222',
        'texto-principal': '#2B3A64', 'uma-coluna': '#545E15', 'duas-colunas': '#6B381F',
        'dicas': '#655713', 'resolucoes': '#22624D', 'orientacoes': '#522B69',
        'enunciados': '#69213F'
      }
    }
  ];

  var ESQUEMA_PADRAO = 'individuais';
  var AMOSTRA_ESQUEMA = ['template', 'codigo-latex', 'autor-data', 'professor', 'uma-coluna', 'dicas'];
  var COMANDO_PROVA_PADRAO = 'codigo-latex';

  global.DadosRibbonCores = {
    GRUPOS: GRUPOS,
    ESQUEMAS: ESQUEMAS,
    ESQUEMA_PADRAO: ESQUEMA_PADRAO,
    AMOSTRA_ESQUEMA: AMOSTRA_ESQUEMA,
    COMANDO_PROVA_PADRAO: COMANDO_PROVA_PADRAO
  };
})(window);
