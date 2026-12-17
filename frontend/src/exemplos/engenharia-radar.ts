// Exemplo de Engenharia — radar / arranjo de antenas.
// Dados, pessoas e referências são fictícios.
import { organizarExemploEmPastas } from '../latex/arquivos.mts';
import {
  LINGUAGEM, criarFabrica, fecharDocumento,
} from './montar.ts';
import type { DocumentoExemplo } from './tipos.ts';

// `new URL` com string LITERAL — o Vite precisa ver o caminho no bundle.
const ARRAANJO = new URL('../../imagens/exemplo/radar-arranjo.svg', import.meta.url).href;
const CENARIO = new URL('../../imagens/exemplo/radar-cenario.svg', import.meta.url).href;

export function exemploRadar(): DocumentoExemplo {
  const b = criarFabrica('radar');
  const ano = String(new Date().getFullYear());

  const blocks = [
    // ---------------------------------------------------------------- pré-textuais
    {
      id: 'radar-0',
      tipo: 'pretextuais-ita' as const,
      coluna: 'texto' as const,
      dados: {
        autores: ['Ana Clara Oliveira', 'Lucas Pereira Santos'],
        titulo: 'Análise do padrão de radiação de arranjo de antenas para radar de curto alcance',
        curso: 'Curso de Engenharia Elétrica', ano,
        orientador: 'Marina Costa', orientadorGenero: 'feminino', orientadorTitulacao: 'doutor',
        coorientador: 'Rafael Almeida', coorientadorGenero: 'masculino', coorientadorTitulacao: 'mestre', temCoorientador: true,
        temDedicatoria: true,
        dedicatoria: 'Às pessoas que transformam fórmulas em sistemas que enxergam o mundo.',
        temAgradecimentos: true,
        agradecimentos: 'Agradecemos aos colegas do laboratório de micro-ondas pelas discussões sobre arranjos de antenas e pelas simulações ilustrativas deste exercício de escrita acadêmica.',
        temEpigrafe: true,
        epigrafe: 'Um feixe bem desenhado é uma resposta medida em graus e decibéis.',
        autorEpigrafe: 'Texto original do documento demonstrativo',
        dataAprovacao: `15 de dezembro de ${ano}`,
        resumo: 'Este trabalho demonstrativo analisa o padrão de radiação de um arranjo linear de antenas utilizado em radar de curto alcance. O fator de arranjo é obtido por superposição de campos elementares e representado em coordenada polares. Tabelas reúnem parâmetros fictícios de geometria e ganho, e programas de exemplo ilustram o cálculo numérico do padrão. O documento demonstra recursos de edição acadêmica — figuras, tabelas, equações numeradas, gráficos derivados de equações e referências cruzadas — e não constitui projeto de produto nem especificação de radar real.',
        palavrasChave: 'Antenas. Arranjos lineares. Radar. Padrão de radiação. Documento demonstrativo.',
        abstract: 'This demonstration document analyzes the radiation pattern of a linear antenna array used in a short-range radar. The array factor is obtained by superposition of elementary fields and displayed in polar coordinates. Tables gather fictional geometry and gain parameters, and example programs show numerical evaluation of the pattern. The document showcases academic editing features and does not constitute a product design or a real radar specification.',
        keywords: 'Antennas. Linear arrays. Radar. Radiation pattern. Demonstration document.',
        temListaFiguras: true, temListaTabelas: true, temListaSiglas: true, temListaSimbolos: true,
        siglas: 'ABNT — Associação Brasileira de Normas Técnicas\nITA — Instituto Tecnológico de Aeronáutica\nAF — Fator de arranjo (Array Factor)\nRCS — Área efetiva de retroespalhamento\nRF — Rádio frequência',
        simbolos: '$\\theta$ — Ângulo de observação, em radianos\n$d$ — Espaçamento entre elementos, em metros\n$\\lambda$ — Comprimento de onda, em metros\n$k$ — Número de onda, em rad/m\n$G$ — Ganho relativo, adimensional\n$N$ — Número de elementos do arranjo',
        larguraColunaSimbolosMm: 18, tamanhoFonteSiglasPt: 12,
        temGlossario: true, tituloGlossario: 'Termos usados no documento',
        glossario: 'Lóbulo — Região do padrão de radiação com um máximo relativo.\nGanho — Capacidade de concentrar a radiação em uma direção.\nFeixe — Lóbulo principal do padrão de radiação.\nRCS — Área efetiva de retroespalhamento de um alvo.\nLambda — Comprimento de onda da portadora.',
        temApendice: true, tituloApendice: 'Ficha de medição em câmara anecoica',
        conteudoApendice: 'Ficha elaborada para este exemplo.\nIdentificação do arranjo: A-01.\nFrequência de ensaio: registrar o valor em GHz.\nDistância de medição: registrar em metros.\nPlano de corte: E ou H.\nAnotações: registrar nível de lóbulo lateral e largura de feixe.',
        temAnexo: true, tituloAnexo: 'Material de apoio ilustrativo',
        conteudoAnexo: 'Exemplo de página de anexo. Em um trabalho real, este espaço pode reunir material produzido por terceiros e devidamente identificado. Aqui, todo o conteúdo foi criado para demonstração do editor.',
      },
    },

    // ---------------------------------------------------------------- introdução
    b.cap('Introdução'),
    b.par('Radares de curto alcance empregam, com frequência, arranjos lineares de antenas para concentrar a radiação em um feixe estreito. A geometria do arranjo e a distribuição de fase entre os elementos definem o padrão de radiação — e, por consequência, a resolução angular do sistema. Neste documento, o tema serve de fio condutor para um exemplo de Trabalho de Graduação no formato TG ITA.'),
    b.par('Os nomes de pessoas, as dimensões, as frequências e as referências bibliográficas deste exemplo são **fictícios**. As ilustrações são esquemáticas. O objetivo é permitir experimentar a edição de textos, tabelas, imagens, equações e gráficos com um documento de engenharia completo, sem apresentar projeto de radar nem recomendações de implantação.'),
    b.sec('Objetivos e organização'),
    b.lista('sim', 'Descrever a geometria de um arranjo linear de antenas.\nObter o fator de arranjo e representá-lo em coordenadas polares.\nOrganizar parâmetros de desempenho em tabelas.\nApresentar programas de cálculo e conclusões ilustrativas.'),
    b.par('A leitura começa pela geometria do arranjo e segue para o padrão de radiação. Os capítulos finais apresentam uma análise ilustrativa de resultados e suas limitações. As páginas de listas e o sumário acompanham as figuras, tabelas e títulos do documento.'),
    b.nota('Como usar este exemplo', 'Clique nos textos da folha para editá-los. Selecione figuras, tabelas ou equações para consultar suas opções no Inspetor. Os valores usados aqui são apenas exemplos.'),
    b.sec('Vocabulário e fontes demonstrativas'),
    b.par('O ==fator de arranjo== e o *lóbulo lateral* são termos usados na descrição do padrão de radiação. Este parágrafo mostra **negrito**, *itálico*, __sublinhado__, ~~texto riscado~~ e `código em linha`. Uma nota de rodapé acrescenta uma explicação~O glossário ao final reúne definições breves usadas neste documento demonstrativo.~ sem interromper a leitura.'),
    b.par('A referência \\citeonline{manualAntenas} demonstra a citação integrada à frase. Outra forma de citar aparece no fim deste trecho \\cite{cadernoRadar}. Essas entradas são fictícias e existem para mostrar a bibliografia e seus vínculos com o texto.'),
    b.citacao('Um padrão de radiação só é útil quando outra pessoa consegue repetir a geometria, a frequência e as condições de medida.', 'Texto original deste exemplo'),

    // ---------------------------------------------------------------- arranjo
    b.cap('Arranjo linear de antenas'),
    b.sec('Geometria e notação'),
    b.par('A \\ref{fig:arranjo} apresenta um arranjo linear com $N$ elementos igualmente espaçados de $d$ metros. Cada elemento irradia uma onda esférica; a superposição dos campos no campo distante define o padrão de radiação. As proporções do desenho foram escolhidas para facilitar a leitura e não representam um produto comercial.'),
    b.figura(ARRAANJO, 'Arranjo linear de $N$ elementos com espaçamento $d$.', 'fig:arranjo'),
    b.par('Na \\ref{fig:cenario}, o arranjo é posicionado em um cenário de aplicação com um obstáculo simples. O diagrama é esquemático e serve apenas para situar o problema de observação angular.'),
    b.figura(CENARIO, 'Cenário esquemático de radar de curto alcance com obstáculo.', 'fig:cenario', '70'),
    b.sec('Roteiro de análise'),
    b.lista('nao', 'Fixar frequência de operação e calcular $\\lambda$.\nDefinir número de elementos $N$ e espaçamento $d$.\nAvaliar o fator de arranjo em função de $\\theta$.\nRegistrar largura de feixe e nível de lóbulo lateral.\nComparar configurações em tabela.'),
    b.par('O roteiro anterior é uma lista numerada. A lista de objetivos usa marcadores. Ambos os formatos podem ser editados diretamente na folha e trocados no Inspetor.'),

    // ---------------------------------------------------------------- padrão (★ polar)
    b.cap('Padrão de radiação'),
    b.sec('Fator de arranjo'),
    b.par('Para um arranjo linear uniforme, o fator de arranjo é a soma das contribuições de fase de cada elemento. A \\eqref{eq:af} mostra a expressão numerada e permite testar referências cruzadas.'),
    b.equacao('AF(\\theta)=\\sum_{n=0}^{N-1} e^{j k n d \\sin\\theta}', { numerada: 'sim', etiqueta: 'eq:af' }),
    b.par('A mesma relação, quando desenhada em função do ângulo $\\theta$, produz o padrão de radiação em coordenadas polares. Para o arranjo com espaçamento $d=\\lambda/2$, o lóbulo principal e os laterais podem ser aproximados por uma função simples de $\\theta$ — e é essa função que o editor desenha a seguir. A equação é a legenda da figura; o gráfico é gerado a partir dela, sem imagem externa.'),
    b.equacao('r = \\cos(4\\theta)', {
      numerada: 'nao',
      etiqueta: 'fig:padrao',
      figura: {
        tipo: 'polar',
        altura: 70,
        opcoes: { showGrid: true, showAxisLabels: true, showLegend: false, enforce1to1: true },
      },
    }),
    b.par('Uma forma sem número pode representar o ganho relativo máximo. Neste exemplo, $G_0$ indica o ganho do arranjo isotrópico de referência.'),
    b.equacao('G(\\theta) = G_0 \\cdot |AF(\\theta)|^2', { numerada: 'nao', etiqueta: '' }),
    b.par('A relação $k = 2\\pi/\\lambda$ aparece como matemática em linha própria dentro do parágrafo. Ela liga o número de onda ao comprimento de onda da portadora e é usada em todos os cálculos deste exemplo.'),

    // ---------------------------------------------------------------- resultados
    b.cap('Organização e análise de dados ilustrativos'),
    b.sec('Parâmetros do arranjo'),
    b.par('A \\ref{tab:parametros} reúne dados inventados para três configurações. Os valores são didáticos; a coluna de observações demonstra como combinar texto e números numa tabela editável.'),
    b.tabela('Parâmetros fictícios de três configurações de arranjo.', 'tab:parametros', [
      ['Configuração', 'N', 'd (λ)', 'Ganho relativo'],
      ['A-01', '4', '0,5', '1,00'],
      ['A-02', '8', '0,5', '1,35'],
      ['A-03', '8', '0,7', '1,20'],
    ]),
    b.par('A \\ref{tab:feixe} usa linhas listradas para facilitar a leitura. As células, linhas e colunas podem ser alteradas na própria página.'),
    b.tabela('Largura de feixe e nível de lóbulo lateral por configuração.', 'tab:feixe', [
      ['Configuração', 'Largura de feixe (°)', 'Lóbulo lateral (dB)'],
      ['A-01', '28', '−13'],
      ['A-02', '14', '−13'],
      ['A-03', '11', '−16'],
    ], { listrada: true, credito: '' }),
    b.sec('Programas de avaliação'),
    b.par('Os programas abaixo calculam o módulo do fator de arranjo para um conjunto fictício de ângulos. Eles demonstram as linguagens disponíveis para o realce de código. O exemplo sem realce usa uma linha CSV e permite testar a rolagem horizontal de linhas longas.'),
    b.codigo(LINGUAGEM.PYTHON, 'Fator de arranjo em Python', 'import cmath, math\nN, d_over_lambda = 8, 0.5\nthetas = [i * math.pi / 180 for i in range(0, 181, 10)]\ndef af(theta):\n    k_d = 2 * math.pi * d_over_lambda\n    return abs(sum(cmath.exp(1j * k_d * n * math.sin(theta)) for n in range(N))) / N\nfor t in thetas:\n    print(f"{math.degrees(t):.0f} deg  |AF|={af(t):.3f}")'),
    b.codigo(LINGUAGEM.JULIA, 'Fator de arranjo em Julia', 'N, d_λ = 8, 0.5\nthetas = range(0, π, length=19)\naf(θ) = abs(sum(exp(2im * π * d_λ * n * sin(θ)) for n in 0:N-1)) / N\nfor θ in thetas\n    println(round(rad2deg(θ), digits=0), " deg  |AF|=", round(af(θ), digits=3))\nend'),
    b.codigo(LINGUAGEM.C, 'Fator de arranjo em C', '#include <stdio.h>\n#include <math.h>\nint main(void) {\n    const int N = 8; const double d_l = 0.5;\n    for (int deg = 0; deg <= 180; deg += 10) {\n        double th = deg * M_PI / 180.0, re = 0, im = 0;\n        for (int n = 0; n < N; n++) {\n            double ph = 2 * M_PI * d_l * n * sin(th);\n            re += cos(ph); im += sin(ph);\n        }\n        printf("%3d deg  |AF|=%.3f\\n", deg, sqrt(re*re+im*im)/N);\n    }\n    return 0;\n}'),
    b.codigo(LINGUAGEM.R, 'Fator de arranjo em R', 'N <- 8; d_l <- 0.5\nthetas <- seq(0, pi, length.out = 19)\naf <- function(th) {\n  s <- sapply(0:(N-1), function(n) exp(2i * pi * d_l * n * sin(th)))\n  Mod(sum(s)) / N\n}\ndata.frame(grau = round(thetas * 180 / pi), AF = sapply(thetas, af))'),
    b.codigo(LINGUAGEM.MATLAB, 'Fator de arranjo em Matlab', "N = 8; d_l = 0.5;\nthetas = linspace(0, pi, 19);\naf = zeros(size(thetas));\nfor i = 1:numel(thetas)\n    n = 0:N-1;\n    af(i) = abs(sum(exp(2i*pi*d_l*n*sin(thetas(i))))) / N;\nend\nplot(thetas*180/pi, af); xlabel('\\theta (deg)'); ylabel('|AF|');"),
    b.codigo(LINGUAGEM.SH, 'Registro em shell', "printf 'config,N,d_lambda,ganho\\nA-01,4,0.5,1.00\\nA-02,8,0.5,1.35\\nA-03,8,0.7,1.20\\n'"),
    b.codigo(LINGUAGEM.SEM_REALCE, 'Texto sem realce e sem quebra automática', 'config,N,d_lambda,largura_feixe_grau,lobulo_lateral_db,observacao_da_simulacao\nA-01,4,0.5,28,-13,registro_ficticio_com_uma_descricao_longa_para_experimentar_a_rolagem_horizontal_do_cartao_de_codigo', 'nao'),

    // ---------------------------------------------------------------- conclusões
    b.cap('Conclusões'),
    b.par('A análise de arranjos lineares oferece um tema simples para organizar geometria, equações, gráficos polares e tabelas de desempenho. Neste exemplo, uma mesma informação foi apresentada em texto, figura, equação, gráfico e código. As referências cruzadas mantêm a ligação entre a discussão e os elementos que a ilustram.'),
    b.par('Os resultados numéricos descrevem apenas o conjunto fictício. Um projeto real exigiria especificação de potência, perdas, largura de banda e condições de ensaio. O glossário, o apêndice e o anexo complementam a estrutura acadêmica e podem ser editados ou desativados conforme a necessidade do trabalho.'),
    b.referencia('manualAntenas', 'Manual demonstrativo de arranjos de antenas (referência fictícia)'),
    b.referencia('cadernoRadar', 'Caderno demonstrativo de simulações de radar (referência fictícia)'),
  ];

  return fecharDocumento(organizarExemploEmPastas(blocks));
}
