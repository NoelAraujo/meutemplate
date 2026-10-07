// Documento demonstrativo de TG ITA. Dados, pessoas e referências são fictícios.
// A Aula 01 usada nos testes de fidelidade fica em exemplo-aula01.ts.
import { COLUNA, CREDITO_PADRAO, TIPO_BLOCO, LINGUAGEM } from './constants.ts';
import type { TipoBloco } from './constants.ts';
import { analisarBibTeX, dadosDaEntradaBibTeX } from './bibtex.mts';

const PALMEIRA = new URL('../imagens/exemplo/palmeira.svg', import.meta.url).href;
const FOLHA = new URL('../imagens/exemplo/folha.svg', import.meta.url).href;

type BlocoExemplo = {
  id: string;
  tipo: TipoBloco;
  coluna: (typeof COLUNA)[keyof typeof COLUNA];
  dados: Record<string, unknown>;
};

type DocumentoExemplo = {
  blocks: BlocoExemplo[];
  literal: false;
  nocite: false;
  estilo: { id: 'tg-ita'; versao: 1 };
  metadadosAcademicos: Record<string, never>;
};

export function exemploPalmeiras(): DocumentoExemplo {
  let sequencia = 0;
  const ano = String(new Date().getFullYear());
  const bloco = (tipo: TipoBloco, dados: Record<string, unknown>): BlocoExemplo => ({ id: `palmeiras-${++sequencia}`, tipo, coluna: COLUNA.TEXTO, dados });
  const par = (texto: string) => bloco(TIPO_BLOCO.PARAGRAFO, { texto });
  const sec = (titulo: string) => bloco(TIPO_BLOCO.SECAO, { titulo });
  const cap = (titulo: string) => bloco(TIPO_BLOCO.CAPITULO, { numero: '', prefixo: '', titulo });
  const codigo = (linguagem: string, titulo: string, texto: string, quebra = 'sim') => bloco(TIPO_BLOCO.CODIGO,
    { linguagem, titulo, codigo: texto, credito: CREDITO_PADRAO, quebra });
  const figura = (imagem: string, legenda: string, etiqueta: string, figuraLargura = '80') => bloco(TIPO_BLOCO.FIGURA,
    { imagem, imagemLargura: 640, imagemAltura: 320, legenda, etiqueta, figuraLargura, credito: CREDITO_PADRAO });
  const referencia = (chave: string, titulo: string) => {
    const bibtex = `@book{${chave},\n  author = {Equipe Editorial},\n  title = {${titulo}},\n  year = {${ano}},\n  address = {São José dos Campos},\n  publisher = {Acervo fictício do documento demonstrativo}\n}`;
    return bloco(TIPO_BLOCO.REFERENCIA, { bibtex, ...dadosDaEntradaBibTeX(analisarBibTeX(bibtex)) });
  };
  const blocks = [
    bloco(TIPO_BLOCO.PRETEXTUAIS_ITA, {
      autores: ['Ana Clara Oliveira', 'Lucas Pereira Santos'],
      titulo: 'Palmeiras: estrutura, observação e representação de dados',
      curso: 'Curso de Engenharia de Computação', ano,
      orientador: 'Marina Costa', orientadorGenero: 'feminino', orientadorTitulacao: 'doutor',
      coorientador: 'Rafael Almeida', coorientadorGenero: 'masculino', coorientadorTitulacao: 'mestre', temCoorientador: true,
      temDedicatoria: true, dedicatoria: 'Às pessoas que aprendem a reconhecer a natureza nas pequenas observações do cotidiano.',
      temAgradecimentos: true, agradecimentos: 'Agradecemos aos colegas que participaram das observações e organizaram os registros deste exercício de escrita acadêmica.',
      temEpigrafe: true, epigrafe: 'Observar uma folha é começar a ler uma paisagem.', autorEpigrafe: 'Texto original do documento demonstrativo',
      dataAprovacao: `15 de dezembro de ${ano}`,
      resumo: 'Este trabalho demonstrativo apresenta um estudo introdutório sobre palmeiras, com ênfase na descrição de suas estruturas e na organização de observações de campo. Figuras esquemáticas, tabelas e modelos matemáticos simples ilustram formas de representar as informações. Um conjunto de medidas fictícias é usado para demonstrar cálculos, gráficos e programas de análise. O documento reúne recursos de edição acadêmica, incluindo referências cruzadas e páginas opcionais, sem constituir uma pesquisa botânica ou um guia de manejo.',
      palavrasChave: 'Palmeiras. Observação. Representação de dados. Documento demonstrativo.',
      abstract: 'This demonstration document introduces palm trees through descriptions of their structures and the organization of field observations. Schematic figures, tables and simple mathematical models illustrate different ways to present information. A fictional measurement dataset demonstrates calculations, charts and analysis programs. The document showcases academic editing features and does not constitute botanical research or a cultivation guide.',
      keywords: 'Palm trees. Observation. Data representation. Demonstration document.',
      temListaFiguras: true, temListaTabelas: true, temListaSiglas: true, temListaSimbolos: true,
      siglas: 'ABNT — Associação Brasileira de Normas Técnicas\nITA — Instituto Tecnológico de Aeronáutica\nCSV — Valores separados por vírgulas\nDAP — Diâmetro à altura do peito',
      simbolos: '$h$ — Altura observada, em metros\n$t$ — Tempo do modelo, em anos\n$\\Delta h$ — Variação de altura\n$\\bar{h}$ — Média das alturas observadas\n$\\alpha$ — Parâmetro ilustrativo do modelo',
      larguraColunaSimbolosMm: 18, tamanhoFonteSiglasPt: 12,
      temGlossario: true, tituloGlossario: 'Termos usados no documento',
      glossario: 'Estipe — Caule de aspecto colunar observado em muitas palmeiras.\nFolíolo — Cada divisão de uma folha composta.\nCopa — Conjunto de folhas na porção superior da planta.',
      temApendice: true, tituloApendice: 'Ficha de observação',
      conteudoApendice: 'Ficha elaborada para este exemplo.\nIdentificação do exemplar: P-01.\nLocal da observação: jardim demonstrativo.\nData: registrar o dia da visita.\nCaracterísticas: descrever folhas, estipe e frutos.\nAnotações: registrar dúvidas e condições de observação.',
      temAnexo: true, tituloAnexo: 'Material de apoio ilustrativo',
      conteudoAnexo: 'Exemplo de página de anexo. Em um trabalho real, este espaço pode reunir material produzido por terceiros e devidamente identificado. Aqui, todo o conteúdo foi criado para demonstração do editor.',
    }),
    cap('Introdução'),
    par('As palmeiras fazem parte de paisagens urbanas, jardins e ambientes naturais. Suas folhas, estipes e frutos oferecem pontos de partida para uma observação cuidadosa. Neste documento, o tema serve de fio condutor para um exemplo de trabalho no formato TG ITA.'),
    par('Os nomes de pessoas, as medidas, os modelos e as referências bibliográficas deste exemplo são **fictícios**. As ilustrações são esquemáticas. O objetivo é permitir experimentar a edição de textos, tabelas, imagens e fórmulas com um documento completo, sem apresentar resultados de pesquisa ou recomendações de cultivo.'),
    sec('Objetivos e organização'),
    bloco(TIPO_BLOCO.LISTA, { marcada: 'sim', itens: 'Descrever as estruturas visíveis de uma palmeira.\nOrganizar observações em tabelas e figuras.\nRepresentar medidas fictícias por equações e programas.\nApresentar conclusões, referências e material complementar.' }),
    par('A leitura começa pela estrutura da planta e segue para o registro de medidas. Os capítulos finais apresentam uma análise ilustrativa e suas limitações. As páginas de listas e o sumário acompanham as figuras, tabelas e títulos do documento.'),
    bloco(TIPO_BLOCO.NOTA_LATERAL, { titulo: 'Como usar este exemplo', corpo: 'Clique nos textos da folha para editá-los. Selecione figuras, tabelas ou equações para consultar suas opções no Inspetor. As medidas usadas aqui são apenas exemplos.' }),
    sec('Vocabulário e fontes demonstrativas'),
    par('O ==estipe== e os *folíolos* são termos usados na descrição das estruturas ilustradas. Este parágrafo mostra **negrito**, *itálico*, __sublinhado__, ~~texto riscado~~ e `código em linha`. Uma nota de rodapé acrescenta uma explicação~O glossário ao final reúne definições breves usadas neste documento demonstrativo.~ sem interromper a leitura.'),
    par('A referência \\citeonline{guiaPalmeiras} demonstra a citação integrada à frase. Outra forma de citar aparece no fim deste trecho \\cite{cadernoCampo}. Essas entradas são fictícias e existem para mostrar a bibliografia e seus vínculos com o texto.'),
    bloco(TIPO_BLOCO.CITACAO, { texto: 'Uma observação se torna mais útil quando outra pessoa consegue entender o que foi registrado e em quais condições.', autor: 'Texto original deste exemplo' }),
    cap('Estrutura e observação das palmeiras'),
    sec('Estipe, folhas e frutos'),
    par('A \\ref{fig:palmeira} apresenta uma representação simplificada de uma palmeira. A copa reúne as folhas; abaixo dela, o estipe sustenta a porção aérea. O desenho também indica uma região com frutos. As proporções foram escolhidas para facilitar a leitura e não representam uma espécie determinada.'),
    figura(PALMEIRA, 'Estruturas externas de uma palmeira em desenho esquemático.', 'fig:palmeira'),
    par('Na \\ref{fig:folha}, os folíolos aparecem distribuídos ao longo do eixo de uma folha. Ao observar uma planta real, é útil registrar a forma geral da folha, sua posição e as diferenças entre exemplares, sem presumir que todas as palmeiras tenham o mesmo aspecto.'),
    figura(FOLHA, 'Representação esquemática de uma folha e seus folíolos.', 'fig:folha', '65'),
    sec('Roteiro de observação'),
    bloco(TIPO_BLOCO.LISTA, { marcada: 'nao', itens: 'Identificar o exemplar e registrar o local.\nObservar a planta inteira antes de descrever os detalhes.\nRegistrar as estruturas visíveis em uma ficha.\nOrganizar fotografias ou desenhos com legendas.\nSeparar observações diretas de hipóteses e dúvidas.' }),
    par('O roteiro anterior é uma lista numerada. A lista de objetivos usa marcadores. Ambos os formatos podem ser editados diretamente na folha e trocados no Inspetor.'),
    cap('Organização e análise de dados ilustrativos'),
    sec('Registro das medidas'),
    par('A \\ref{tab:medidas} reúne dados inventados para três exemplares. As alturas são valores didáticos; a coluna de observações demonstra como combinar texto e números numa tabela editável.'),
    bloco(TIPO_BLOCO.TABELA, { legenda: 'Medidas fictícias de três exemplares.', credito: CREDITO_PADRAO, etiqueta: 'tab:medidas', listrada: false,
      tabela: { linhas: [['Exemplar', 'Altura (m)', 'Observação'], ['P-01', '2,0', 'Folhas abertas'], ['P-02', '3,0', 'Frutos visíveis'], ['P-03', '4,0', 'Copa mais alta']] } }),
    par('A \\ref{tab:tempo} usa linhas listradas para facilitar a leitura. As células, linhas e colunas podem ser alteradas na própria página.'),
    bloco(TIPO_BLOCO.TABELA, { legenda: 'Série temporal fictícia para o modelo de crescimento.', credito: '', etiqueta: 'tab:tempo', listrada: true,
      tabela: { linhas: [['Tempo (anos)', 'Altura (m)'], ['0', '1,0'], ['2', '2,0'], ['4', '3,0'], ['6', '4,0']] } }),
    sec('Equações e representação gráfica'),
    par('Para resumir as três medidas, a média é $\\bar{h}=(2+3+4)/3=3\\,\\mathrm{m}$. A notação matemática em linha permanece junto do texto. A \\eqref{eq:media} mostra uma equação numerada e permite testar referências cruzadas.'),
    bloco(TIPO_BLOCO.EQUACAO, { latex: '\\bar{h}=\\frac{1}{n}\\sum_{i=1}^{n}h_i', numerada: 'sim', etiqueta: 'eq:media' }),
    par('Uma fórmula sem número pode representar uma diferença simples. Neste exemplo, $h_f$ e $h_i$ indicam duas alturas escolhidas para comparação.'),
    bloco(TIPO_BLOCO.EQUACAO, { latex: '\\Delta h=h_f-h_i', numerada: 'nao', etiqueta: '' }),
    par('A relação $$h(t)=h_0+vt$$ aparece como matemática em linha própria dentro do parágrafo. Ela é apenas um modelo linear ilustrativo; o crescimento real de uma planta não é estabelecido por estes dados inventados.'),
    par('O gráfico seguinte representa $y=0{,}5x+1$, usando o tempo no eixo horizontal e uma altura ilustrativa no eixo vertical. A equação serve de legenda. Suas opções de janela, grade e escala ficam disponíveis no Inspetor.'),
    bloco(TIPO_BLOCO.EQUACAO, { latex: 'y=0.5x+1', numerada: 'nao', etiqueta: 'fig:modelo',
      figura: { tipo: 'explicit_2d', altura: 50, opcoes: { windowXMin: '0', windowXMax: '6', windowYMin: '0', windowYMax: '5', showGrid: true } } }),
    sec('Programas de análise'),
    par('Os programas abaixo calculam a média do mesmo conjunto fictício. Eles demonstram as linguagens disponíveis para o realce de código. O exemplo sem realce usa uma linha CSV e permite testar a rolagem horizontal de linhas longas.'),
    codigo(LINGUAGEM.PYTHON, 'Média em Python', 'alturas = [2.0, 3.0, 4.0]\nmedia = sum(alturas) / len(alturas)\nprint(f"Altura média: {media:.1f} m")'),
    codigo(LINGUAGEM.JULIA, 'Média em Julia', 'alturas = [2.0, 3.0, 4.0]\nmedia = sum(alturas) / length(alturas)\nprintln("Altura média: ", media, " m")'),
    codigo(LINGUAGEM.C, 'Média em C', '#include <stdio.h>\nint main(void) {\n    double alturas[] = {2.0, 3.0, 4.0};\n    double media = (alturas[0] + alturas[1] + alturas[2]) / 3;\n    printf("Altura média: %.1f m\\n", media);\n    return 0;\n}'),
    codigo(LINGUAGEM.R, 'Média em R', 'alturas <- c(2.0, 3.0, 4.0)\nmedia <- mean(alturas)\nprint(media)'),
    codigo(LINGUAGEM.MATLAB, 'Média em Matlab', "alturas = [2.0, 3.0, 4.0];\nmedia = mean(alturas);\nfprintf('Altura média: %.1f m\\n', media);"),
    codigo(LINGUAGEM.SH, 'Registro em shell', "printf 'exemplar,altura_m\\nP-01,2.0\\nP-02,3.0\\nP-03,4.0\\n'"),
    codigo(LINGUAGEM.SEM_REALCE, 'Texto sem realce e sem quebra automática', 'identificacao,altura_m,local,descricao_da_observacao\nP-01,2.0,jardim_demonstrativo,registro_ficticio_com_uma_descricao_longa_para_experimentar_a_rolagem_horizontal_do_cartao_de_codigo', 'nao'),
    cap('Conclusões'),
    par('A observação de palmeiras oferece um tema simples para organizar descrições, desenhos e medidas. Neste exemplo, uma mesma informação foi apresentada em texto, tabela, equação, gráfico e código. As referências cruzadas mantêm a ligação entre a discussão e os elementos que a ilustram.'),
    par('Os resultados numéricos descrevem apenas o conjunto fictício. Uma pesquisa real exigiria identificação das espécies, procedimentos de coleta e fontes verificáveis. O glossário, o apêndice e o anexo complementam a estrutura acadêmica e podem ser editados ou desativados conforme a necessidade do trabalho.'),
    referencia('guiaPalmeiras', 'Guia demonstrativo de observação de palmeiras (referência fictícia)'),
    referencia('cadernoCampo', 'Caderno demonstrativo de registros de campo (referência fictícia)'),
  ];
  return { blocks, literal: false, nocite: false, estilo: { id: 'tg-ita', versao: 1 }, metadadosAcademicos: {} };
}
