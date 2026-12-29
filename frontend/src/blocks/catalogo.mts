/** Metadados puros dos tipos de bloco usados pelo fluxo de edição com IA. */
export interface MetadadosTipoBloco {
  readonly tipo: string;
  readonly chaveCurta?: string;
  readonly nome: string;
  readonly descricao: string;
  readonly aliases: readonly string[];
  readonly perfis?: readonly string[];
}

export interface CampoCatalogo {
  readonly chave: string;
  readonly tipo: 'texto' | 'area' | 'simnao' | 'booleano' | 'numero' | 'imagem'
    | 'tabela' | 'linhas' | 'livre';
  readonly inline?: boolean;
  readonly obrigatorio: boolean;
  /** Aceita `null` além do próprio tipo — hoje só os três estados das listas. */
  readonly anulavel?: boolean;
  readonly descricao: string;
  readonly valores?: readonly string[];
  readonly campos?: readonly CampoCatalogo[];
}

export interface TipoCatalogo extends MetadadosTipoBloco {
  readonly campos: readonly CampoCatalogo[];
  readonly defaults: Readonly<Record<string, unknown>>;
}

/**
 * Nomes e identificadores que a IA pode usar para descrever blocos.
 * Defaults e campos são acrescentados ao catálogo na próxima etapa de F0.
 */
export const TIPOS_CATALOGO: readonly MetadadosTipoBloco[] = [
  // Arquivos de um projeto LaTeX importado. Não entram na folha nem na paleta.
  { tipo: 'arquivo', nome: 'Arquivo do projeto', descricao: 'Arquivo original de um projeto LaTeX importado: texto em `texto`, binário em `asset`.', aliases: [] },
  { tipo: 'pasta', nome: 'Pasta do projeto', descricao: 'Pasta vazia de um projeto LaTeX importado.', aliases: [] },
  { tipo: 'cronograma', nome: 'Cronograma de projeto', descricao: 'Grade de atividades por período, com células marcadas para indicar execução.', aliases: ['gantt', 'cronograma-projeto'] },
  { tipo: 'linha-do-tempo', chaveCurta: 'L', nome: 'Linha do tempo', descricao: 'Eventos em sequência (ou proporcionais ao ano), com marcos em círculo preenchido.', aliases: ['timeline', 'cronologia', 'linha-tempo'] },
  { tipo: 'diagrama-cuda', nome: 'Diagrama CUDA', descricao: 'Representa grid, blocos e threads CUDA com coordenadas e índices globais calculados.', aliases: ['cuda', 'grid-cuda', 'threads-cuda'] },
  { tipo: 'pretextuais-fapesp', nome: 'Folhas de rosto · FAPESP', descricao: 'Identificação e resumo do projeto FAPESP; português e inglês no Auxílio Regular.', aliases: [], perfis: ['fapesp-regular', 'fapesp-bolsas'] },
  { tipo: 'capa', nome: 'Capa', descricao: 'Capa editorial em página inteira (selo, título, subtítulo, autoria e data), sem número de página.', aliases: ['titlepage', 'cover'], perfis: ['rose-editorial-a4', 'rose-editorial-14x21', 'nuwell-report', 'artbook', 'pagina-limpa', 'pagina-duas-colunas'] },
  { tipo: 'capitulo', chaveCurta: 'c', nome: 'Capítulo', descricao: 'Abre um capítulo do trabalho.', aliases: ['chapter'] },
  { tipo: 'secao', chaveCurta: 's', nome: 'Seção', descricao: 'Organiza o texto em uma seção.', aliases: ['section'] },
  { tipo: 'subsecao', nome: 'Subseção', descricao: 'Organiza o texto em uma subseção.', aliases: ['subsection'] },
  { tipo: 'subsubsecao', nome: 'Subsubseção', descricao: 'Organiza o texto em uma subseção de terceiro nível.', aliases: ['subsubsection'] },
  { tipo: 'subsubsubsecao', nome: 'Subsubsubseção', descricao: 'Organiza o texto em uma subseção de quarto nível (o 5.º nível da NBR 6024).', aliases: ['subsubsubsection'] },
  { tipo: 'paragrafo', chaveCurta: 'p', nome: 'Parágrafo', descricao: 'Contém texto corrido do trabalho.', aliases: ['paragraph', 'par'] },
  { tipo: 'lista', chaveCurta: 'l', nome: 'Lista', descricao: 'Apresenta itens com marcadores ou numeração.', aliases: ['list'] },
  { tipo: 'codigo', chaveCurta: 'k', nome: 'Código', descricao: 'Apresenta código-fonte com linguagem identificada.', aliases: ['code'] },
  { tipo: 'equacao', chaveCurta: 'e', nome: 'Equação', descricao: 'Apresenta uma expressão matemática em LaTeX.', aliases: ['equation'] },
  { tipo: 'tabela', chaveCurta: 't', nome: 'Tabela', descricao: 'Apresenta dados organizados em células.', aliases: ['table'] },
  { tipo: 'figura', chaveCurta: 'f', nome: 'Figura', descricao: 'Apresenta uma imagem do projeto com legenda e crédito.', aliases: ['figure'] },
  { tipo: 'objeto-3d', nome: 'Objeto 3D', descricao: 'Apresenta uma cena tridimensional gerada por recurso de nuvem: a geometria fica viva no editor e o PDF recebe um retrato.', aliases: ['3d', 'objeto3d', 'cena-3d'] },
  { tipo: 'nota-lateral', chaveCurta: 'n', nome: 'Nota lateral', descricao: 'Apresenta uma observação na margem.', aliases: ['side-note', 'sidenote'] },
  { tipo: 'citacao', chaveCurta: 'q', nome: 'Citação destacada', descricao: 'Destaca uma citação com autoria.', aliases: ['quote', 'quotation'] },
  { tipo: 'referencia', chaveCurta: 'r', nome: 'Referência bibliográfica', descricao: 'Registra uma entrada bibliográfica em BibTeX.', aliases: ['reference', 'bibliography-entry'] },
  { tipo: 'indice', nome: 'Índice', descricao: 'Índice de assunto em ordem alfabética, com as páginas onde cada termo aparece (NBR 6034).', aliases: ['index'] },
  { tipo: 'espaco-resposta', chaveCurta: 'R', nome: 'Espaço para resposta', descricao: 'Reserva linhas pautadas para o aluno escrever a resposta à mão na folha impressa.', aliases: ['resposta', 'answer-space', 'linhas-resposta'] },
  { tipo: 'questao', chaveCurta: 'Q', nome: 'Questão', descricao: 'Pergunta pronta para a folha de atividade: múltipla escolha, verdadeiro ou falso, ligar colunas, banco de palavras ou ordenar passos.', aliases: ['question', 'multipla-escolha', 'quiz'] },
  { tipo: 'exercicio-titulo', nome: 'Título de exercício', descricao: 'Dá nome e número automático ao exercício: 01 / Título.', aliases: ['exercise-title'] },
  { tipo: 'prancha', chaveCurta: 'P', nome: 'Prancha', descricao: 'Compõe uma página inteira com figuras e código.', aliases: ['plate'] },
  { tipo: 'folha', chaveCurta: 'F', nome: 'Folha de atividade', descricao: 'Página inteira de atividade: cabeçalho, áreas de conteúdo e rodapé, com os blocos seguintes como conteúdo.', aliases: ['folha-atividade', 'worksheet', 'atividade'], perfis: ['artbook', 'pagina-limpa', 'pagina-duas-colunas', 'nuwell-report'] },
  { tipo: 'pretextuais-ita', chaveCurta: 'I', nome: 'Páginas pré-textuais · ITA', descricao: 'Gera as páginas pré-textuais do ITA: TG na graduação e folha de rosto, resumos, listas e sumário na pós-graduação.', aliases: ['ita-front-matter'], perfis: ['tg-ita', 'tese-ita'] },
  { tipo: 'pretextuais-unip', nome: 'Páginas pré-textuais · TCC UNIP', descricao: 'Gera as páginas pré-textuais do perfil TCC UNIP.', aliases: ['unip-front-matter'], perfis: ['tcc-unip'] },
  { tipo: 'pretextuais-unifesp', chaveCurta: 'U', nome: 'Páginas pré-textuais · UNIFESP', descricao: 'Gera as páginas pré-textuais da tese ou dissertação da UNIFESP.', aliases: ['unifesp-front-matter'], perfis: ['tese-unifesp'] },
  { tipo: 'pretextuais-usp-ifsc', nome: 'Páginas pré-textuais · USP IFSC', descricao: 'Gera as páginas pré-textuais da tese ou dissertação do IFSC (USP, Pacote USPSC): capa, folha de rosto, ficha, errata, aprovação, resumo/abstract, listas e sumário.', aliases: ['usp-front-matter', 'usp-ifsc-front-matter'], perfis: ['usp-ifsc', 'usp-ifsc-en'] },
];

for (const tipo of TIPOS_CATALOGO) {
  Object.freeze(tipo.aliases);
  if (tipo.perfis) Object.freeze(tipo.perfis);
  Object.freeze(tipo);
}
Object.freeze(TIPOS_CATALOGO);

const campo = (chave: string, tipo: CampoCatalogo['tipo'], descricao: string,
  opcoes: Partial<CampoCatalogo> = {}): CampoCatalogo => Object.freeze({
  chave, tipo, obrigatorio: true, descricao, ...opcoes,
});

const semNumero = campo('semNumero', 'booleano', 'Título sem número, fora da contagem (ex.: Resumo).', { obrigatorio: false });
const camposPorDefaults = (defaults: Record<string, unknown>, descricao: string): CampoCatalogo[] => (
  Object.entries(defaults).map(([chave, valor]) => campo(chave,
      // `null` = três estados (sim/não/automático): o default nulo diz que o
      // gerador decide, e o inspetor mostra a caixa desmarcada até o usuário
      // escolher. Sem `anulavel` o schema recusaria o próprio default.
      valor === null ? 'booleano'
      : typeof valor === 'boolean' ? 'booleano' : typeof valor === 'number' ? 'numero'
      : Array.isArray(valor) ? 'livre' : 'texto', descricao,
      valor === null ? { anulavel: true } : {}))
);

const credito = 'Autoria Própria';
const ano = String(new Date().getFullYear());
const linguagem = 'Julia';
// Composição do Livro Editorial: opcionais, só o motor desses perfis os lê.
const opc = { obrigatorio: false };
const quadroEditorial = [
  campo('posicaoEditorial', 'texto', 'Livro Editorial A4: vazio (fluxo), "faixa" (quadro ao pé) ou "lateral".', { ...opc, valores: ['faixa', 'lateral'] }),
  campo('quadro', 'texto', 'Blocos vizinhos com o mesmo valor formam um quadro.', opc),
  campo('quadroPeso', 'texto', 'Largura relativa do quadro na faixa.', opc),
];
const fotoEditorial = [
  campo('figuraPosicao', 'texto', 'Livro Editorial: "esquerda", "direita" (texto contorna) ou "larga".', { ...opc, valores: ['esquerda', 'direita', 'larga'] }),
  campo('galeria', 'texto', 'Figuras vizinhas com o mesmo valor formam uma fileira.', opc),
  campo('galeriaAltura', 'texto', 'Altura da fileira de fotos, em mm.', opc),
  campo('focoFoto', 'texto', 'Parte da foto que continua visível quando a fileira ou a largura da página a corta: "horizontal% vertical%", ex.: "50% 20%".', opc),
];
const capituloEditorial = [
  campo('larguraLateral', 'texto', 'Livro Editorial A4: largura da coluna lateral da abertura, em mm.', opc),
  campo('ladoLateral', 'texto', 'Lado da coluna lateral.', { ...opc, valores: ['esquerda', 'direita'] }),
  campo('colunas', 'texto', '"1" compõe o capítulo em uma coluna.', { ...opc, valores: ['1'] }),
  campo('semCabecalho', 'simnao', 'Folha de abertura sem cabeçalho corrente.', { ...opc, valores: ['sim', 'nao'] }),
  campo('semFolio', 'simnao', 'Folha de abertura sem número.', { ...opc, valores: ['sim', 'nao'] }),
  campo('tituloCorrente', 'texto', 'Título abreviado do cabeçalho corrente.', opc),
  campo('retratoAbertura', 'texto', 'Livro Editorial A4: "grande" amplia o retrato da abertura ilustrada.', { ...opc, valores: ['grande'] }),
];

const definições: Record<string, Pick<TipoCatalogo, 'campos' | 'defaults'>> = {
  arquivo: {
    campos: [
      campo('caminho', 'texto', 'Caminho do arquivo no projeto.'),
      campo('texto', 'area', 'Conteúdo do arquivo, quando é texto.', { obrigatorio: false }),
      campo('codificacao', 'texto', 'Codificação original quando não é UTF-8.', { obrigatorio: false }),
      campo('asset', 'texto', 'Arquivo binário guardado (imagens/…).', { obrigatorio: false }),
    ],
    defaults: { caminho: '' },
  },
  pasta: {
    campos: [campo('caminho', 'texto', 'Caminho da pasta no projeto.')],
    defaults: { caminho: '' },
  },
  'pretextuais-fapesp': { campos: [], defaults: { titulo: '', tituloIngles: '', pesquisador: '', instituicao: '', candidato: '', modalidade: 'Mestrado', resumo: '', abstract: '' } },
  capa: {
    campos: [
      campo('imagem', 'imagem', 'Imagem de fundo da capa.', { obrigatorio: false }),
      campo('etiqueta', 'texto', 'Categoria ou selo acima do título (ex.: WHITE PAPER).', { inline: true }),
      campo('titulo', 'area', 'Título do documento.', { inline: true }),
      campo('subtitulo', 'texto', 'Subtítulo.', { inline: true }),
      campo('descricao', 'texto', 'Tipo do documento ou autoria.', { inline: true }),
      campo('data', 'texto', 'Data impressa no pé da capa.', { inline: true }),
      campo('cabecalho', 'texto', 'Texto à esquerda no topo das páginas do Nuwell-Report; vazio usa a etiqueta.', { obrigatorio: false }),
      campo('fonte', 'texto', 'Fonte da capa; vazio usa a do modelo.', { obrigatorio: false, valores: ['heros', 'roman', 'sans'] }),
      campo('tituloTamanho', 'texto', 'Tamanho do título, em % do modelo: de 50 a 200; vazio = 100.', { obrigatorio: false }),
      campo('subtituloTamanho', 'texto', 'Tamanho do subtítulo, em % do modelo: de 50 a 200; vazio = 100.', { obrigatorio: false }),
      campo('textosTamanho', 'texto', 'Tamanho do selo, da autoria e da data, em % do modelo: de 50 a 200; vazio = 100.', { obrigatorio: false }),
    ],
    defaults: { etiqueta: '', titulo: '', subtitulo: '', descricao: '', data: '' },
  },
  capitulo: {
    campos: [campo('numero', 'texto', 'Número impresso do capítulo.'), campo('prefixo', 'texto', 'Prefixo usado na numeração das seções.'), campo('titulo', 'texto', 'Título do capítulo.'), campo('etiqueta', 'texto', 'Etiqueta LaTeX para referências cruzadas.', { obrigatorio: false }), semNumero, ...capituloEditorial,
      campo('parte', 'texto', 'Palavra impressa com o número da parte (ex.: Parte, Part). Preenchida, o bloco abre uma PARTE do documento: número romano próprio, fora da contagem dos capítulos.', { obrigatorio: false })],
    defaults: { numero: '', prefixo: '', titulo: 'Novo capítulo' },
  },
  secao: { campos: [campo('titulo', 'texto', 'Título da seção.'), campo('etiqueta', 'texto', 'Etiqueta LaTeX para referências cruzadas.', { obrigatorio: false }), semNumero], defaults: { titulo: 'Nova seção' } },
  subsecao: { campos: [campo('titulo', 'texto', 'Título da subseção.'), campo('etiqueta', 'texto', 'Etiqueta LaTeX para referências cruzadas.', { obrigatorio: false }), semNumero], defaults: { titulo: 'Nova subseção' } },
  subsubsecao: { campos: [campo('titulo', 'texto', 'Título da subsubseção.'), campo('etiqueta', 'texto', 'Etiqueta LaTeX para referências cruzadas.', { obrigatorio: false }), semNumero], defaults: { titulo: 'Nova subsubseção' } },
  subsubsubsecao: { campos: [campo('titulo', 'texto', 'Título da subsubsubseção.'), campo('etiqueta', 'texto', 'Etiqueta LaTeX para referências cruzadas.', { obrigatorio: false }), semNumero], defaults: { titulo: 'Nova subsubsubseção' } },
  paragrafo: { campos: [campo('papelEditorial', 'texto', 'Função do parágrafo no livro ilustrado.', { obrigatorio: false }), campo('destinoSumario', 'texto', 'ID do capítulo de destino no sumário.', { obrigatorio: false }), campo('texto', 'area', 'Texto corrido; aceita marcação inline.', { inline: true }), ...quadroEditorial], defaults: { texto: 'Escreva aqui. Uma linha em branco começa outro parágrafo.' } },
  lista: {
    campos: [campo('itens', 'area', 'Um item por linha.', { inline: true }), campo('estiloNumeracao', 'texto', 'Estilo da lista numerada.', { valores: ['decimal', 'alfabetica'], obrigatorio: false }), campo('marcada', 'simnao', 'Usa marcadores em vez de numeração.', { valores: ['sim', 'nao'] })],
    defaults: { itens: 'Primeiro item\nSegundo item', marcada: 'sim' },
  },
  codigo: {
    campos: [campo('linguagem', 'texto', 'Linguagem para realce de sintaxe.'), campo('titulo', 'texto', 'Título opcional.'), campo('credito', 'texto', 'Crédito do código.'), campo('quebra', 'simnao', 'Quebra linhas longas.', { valores: ['sim', 'nao'] }), campo('codigo', 'area', 'Código-fonte.')],
    defaults: { linguagem, titulo: '', credito, quebra: 'sim', codigo: 'function soma(a, b)\n    return a + b\nend' },
  },
  equacao: {
    campos: [campo('latex', 'area', 'Expressão matemática em LaTeX.', { inline: true }), campo('numerada', 'simnao', 'Exibe numeração.', { valores: ['sim', 'nao'] }), campo('anoFonte', 'texto', 'Ano da fonte quando a autoria é própria.'), campo('etiqueta', 'texto', 'Chave para referências cruzadas.'), campo('figura', 'livre', 'Configuração opcional do gráfico.', { obrigatorio: false })],
    defaults: { latex: 'x = 3', numerada: 'nao', anoFonte: ano, etiqueta: '' },
  },
  cronograma: {
    campos: [campo('unidade', 'texto', 'Unidade do período.'), campo('periodos', 'texto', 'Quantidade de períodos, de 1 a 36.'), campo('atividades', 'area', 'Uma atividade por linha: nome | 1-3, 6.'), campo('descricoes', 'livre', 'Parágrafos de descrição, na ordem das atividades.'), campo('mostrarDetalhes', 'booleano', 'Exibe descrições antes da grade.'), campo('mostrarNomes', 'booleano', 'Mostra nomes em vez dos números das atividades.'), campo('legenda', 'texto', 'Legenda do cronograma.'), campo('etiqueta', 'texto', 'Chave para referências cruzadas.')],
    defaults: { unidade: 'Trimestre', periodos: '12', atividades: 'Revisão bibliográfica | 1-5\nPreparação dos dados | 2-5\nDesenvolvimento do modelo | 2-7\nImplementação e experimentos | 8-11\nAnálise dos resultados | 9-11\nRedação dos relatórios | 4, 8, 12', mostrarNomes: true, mostrarDetalhes: true, descricoes: [], legenda: 'Cronograma de atividades do projeto.', etiqueta: '' },
  },
  'linha-do-tempo': {
    campos: [
      campo('eventos', 'area', 'Um evento por linha: Rótulo | data | marco (o "marco" é opcional e desenha o círculo preenchido).'),
      campo('escala', 'texto', 'Posição dos eventos: sequência (ordem) ou proporcional (ano, mês e dia da data).', { valores: ['sequencia', 'proporcional'] }),
      campo('orientacao', 'texto', 'Reta na horizontal, na vertical ou na vertical com as datas numa coluna à esquerda.', { valores: ['horizontal', 'vertical', 'datas-a-esquerda'] }),
      campo('mostrarDatas', 'booleano', 'Mostra a data de cada evento.'),
      campo('ocultarAviso', 'booleano', 'Não imprime o aviso de que o espaçamento é ilustrativo.', { obrigatorio: false }),
      campo('titulo', 'texto', 'Título acima do desenho.'),
      campo('legenda', 'texto', 'Legenda da figura.'),
      campo('credito', 'texto', 'Crédito da figura.'),
      campo('etiqueta', 'texto', 'Chave para referências cruzadas.'),
      campo('descricao', 'area', 'Descrição acessível; vazio usa a lista de eventos.'),
    ],
    defaults: {
      eventos: 'Início do projeto | 2024\nPrimeiro protótipo | 2024\nTestes com usuários | 2025\nEntrega final | 2026 | marco',
      escala: 'sequencia',
      orientacao: 'horizontal',
      mostrarDatas: true,
      titulo: '',
      legenda: 'Linha do tempo do projeto.',
      credito: 'Autoria Própria',
      etiqueta: '',
      descricao: '',
    },
  },
  'diagrama-cuda': {
    campos: [
      campo('dimGrid', 'texto', 'Dimensão do grid.', { valores: ['1D', '2D', '3D'] }),
      campo('dimBloco', 'texto', 'Dimensão do bloco.', { valores: ['1D', '2D', '3D'] }),
      campo('gridX', 'texto', 'Quantidade de blocos no eixo x.'), campo('gridY', 'texto', 'Quantidade de blocos no eixo y.'), campo('gridZ', 'texto', 'Quantidade de blocos no eixo z.'),
      campo('blocoX', 'texto', 'Threads por bloco no eixo x.'), campo('blocoY', 'texto', 'Threads por bloco no eixo y.'), campo('blocoZ', 'texto', 'Threads por bloco no eixo z.'),
      campo('modo', 'texto', 'Informação exibida.', { valores: ['estrutura', 'indices', 'trabalho'] }),
      campo('n', 'texto', 'Tamanho opcional do vetor; aplica a regra explícita i < n.'), campo('destaques', 'texto', 'Índices globais a destacar, separados por vírgula.'),
      campo('rotuloTrabalho', 'texto', 'Rótulo do vetor, tarefa ou elemento associado.'),
      campo('titulo', 'texto', 'Título do diagrama.'), campo('legenda', 'area', 'Legenda do diagrama.', { inline: true }), campo('credito', 'texto', 'Crédito.'), campo('etiqueta', 'texto', 'Chave para referências cruzadas.'), campo('descricao', 'area', 'Descrição acessível do diagrama.'),
    ],
    defaults: { dimGrid: '1D', dimBloco: '1D', gridX: '2', gridY: '1', gridZ: '1', blocoX: '4', blocoY: '1', blocoZ: '1', modo: 'indices', n: '6', destaques: '', rotuloTrabalho: 'elemento', titulo: 'Grid de threads CUDA', legenda: 'Cada thread calcula um índice global por linearização em ordem x.', credito, etiqueta: '', descricao: 'Grid CUDA com dois blocos de quatro threads; índices globais de 0 a 7 e regra de validade i menor que n.' },
  },
  tabela: {
    campos: [campo('tipoTabela', 'texto', 'Tabela numérica ou quadro textual.', { valores: ['tabela', 'quadro'], obrigatorio: false }), campo('cabecalho', 'booleano', 'Trata a primeira linha como cabeçalho.', { obrigatorio: false }), campo('legenda', 'area', 'Legenda da tabela.', { inline: true }), campo('credito', 'texto', 'Crédito da tabela.'), campo('nota', 'area', 'Nota geral: explica os sinais convencionais usados nas células (IBGE 1993 §4.8.2).', { inline: true }), campo('etiqueta', 'texto', 'Chave para referências cruzadas.'), campo('listrada', 'booleano', 'Alterna a cor das linhas.'), campo('tabela', 'tabela', 'Células organizadas em linhas e colunas.', { campos: [campo('linhas', 'linhas', 'Matriz de células de texto.')] })],
    defaults: { legenda: 'O que a tabela mostra.', credito, nota: '', etiqueta: '', listrada: false, tabela: { linhas: [['Coluna A', 'Coluna B'], ['valor 1', 'valor 2']] } },
  },
  figura: {
    campos: [campo('imagem', 'imagem', 'Caminho de imagem existente no projeto.'), campo('tikz', 'area', 'Código TikZ que gerou a imagem; recompilável no editor de imagens.', { obrigatorio: false }), campo('diagrama', 'livre', 'Modelo estruturado opcional de composição de imagem usado por diagramas gerados pela CLI.', { obrigatorio: false }), campo('figuraLargura', 'texto', 'Largura máxima relativa à coluna.'), campo('figuraRecorte', 'texto', 'Recorte da imagem em % do original, na ordem esquerda;topo;direita;base (ex.: 10;0;10;5).', { obrigatorio: false }), campo('legenda', 'area', 'Legenda da figura.', { inline: true }), campo('credito', 'texto', 'Crédito da figura.'), campo('anoFonte', 'texto', 'Ano da fonte quando a autoria é própria.'), campo('etiqueta', 'texto', 'Chave para referências cruzadas.'), campo('imagemLargura', 'numero', 'Largura original medida da imagem.', { obrigatorio: false }), campo('imagemAltura', 'numero', 'Altura original medida da imagem.', { obrigatorio: false }), ...quadroEditorial, ...fotoEditorial],
    defaults: { imagem: '', figuraLargura: '', legenda: 'O que o desenho mostra.', credito, anoFonte: ano, etiqueta: '' },
  },
  'objeto-3d': {
    campos: [campo('imagem', 'imagem', 'Retrato da cena: é o que vai para o PDF.'), campo('cena', 'livre', 'Geometria da cena, preservada para reabrir no editor.', { obrigatorio: false }), campo('figuraLargura', 'texto', 'Largura máxima do retrato relativa à coluna.'), campo('legenda', 'area', 'Legenda do objeto.', { inline: true }), campo('credito', 'texto', 'Crédito do objeto.'), campo('anoFonte', 'texto', 'Ano da fonte quando a autoria é própria.'), campo('nuvem', 'livre', 'Procedência: capacidade de nuvem e entradas usadas.', { obrigatorio: false }), campo('etiqueta', 'texto', 'Chave para referências cruzadas.'), campo('imagemLargura', 'numero', 'Largura original medida do retrato.', { obrigatorio: false }), campo('imagemAltura', 'numero', 'Altura original medida do retrato.', { obrigatorio: false })],
    // `cena` e `nuvem` NÃO entram nos defaults: são opcionais e só existem
    // quando o objeto veio da nuvem. Um `objeto-3d` criado à mão na paleta
    // nasce sem geometria e sem procedência — e o teste do catálogo exige
    // que chave em `defaults` seja campo obrigatório.
    defaults: { imagem: '', figuraLargura: '', legenda: 'O que a cena mostra.', credito, anoFonte: ano, etiqueta: '' },
  },
  'nota-lateral': {
    campos: [
      campo('titulo', 'texto', 'Título opcional da nota.', { inline: true }),
      campo('corpo', 'area', 'Conteúdo da nota.', { inline: true }),
      campo('blocoLateral', 'texto', 'ID do bloco de texto ao lado do qual a nota aparece. Vazio ou omitido usa a posição automática; só alinha em duas colunas.', { obrigatorio: false }),
      // A coluna é estreita: justificar texto curto abre buracos. O autor escolhe.
      // OPCIONAL de propósito: notas de projetos antigos não têm o campo e
      // continuam válidas (ausente = justificado, o comportamento de sempre).
      campo('alinhamento', 'texto', 'Alinhamento do texto da nota.', { valores: ['justificado', 'esquerda'], obrigatorio: false }),
    ],
    defaults: { titulo: 'Observação', corpo: 'Conteúdo da nota lateral.' },
  },
  citacao: {
    campos: [campo('texto', 'area', 'Texto da citação.', { inline: true }), campo('autor', 'texto', 'Autoria da citação.', { inline: true }), ...quadroEditorial],
    defaults: { texto: 'A frase que merece destaque.', autor: credito },
  },
  questao: {
    campos: [
      campo('forma', 'texto', 'Tipo da questão.', { valores: ['multipla', 'vf', 'ligar', 'banco', 'ordenar'] }),
      campo('enunciado', 'area', 'Enunciado da questão.', { inline: true }),
      campo('itens', 'area', 'Itens, um por linha: alternativas, afirmações, "esquerda = direita", palavras ou passos na ordem certa.'),
      campo('resposta', 'texto', 'Gabarito: letra (B, B D) na múltipla escolha ou V F por afirmação. Aparece só na versão do professor.', { obrigatorio: false }),
      campo('pontos', 'texto', 'Valor da questão (ex.: 1 ou 0,5), somado no total da folha.', { obrigatorio: false }),
    ],
    defaults: { forma: 'multipla', enunciado: 'Qual alternativa está correta?', itens: 'Primeira alternativa\nSegunda alternativa\nTerceira alternativa\nQuarta alternativa' },
  },
  'exercicio-titulo': {
    campos: [campo('titulo', 'texto', 'Título do exercício. O número é automático.'), campo('pontos', 'texto', 'Valor do exercício (ex.: 2), somado no total da folha.', { obrigatorio: false })],
    defaults: { titulo: 'Título do exercício' },
  },
  'espaco-resposta': {
    campos: [
      campo('rotulo', 'texto', 'Rótulo impresso acima do espaço (ex.: Resposta, Cálculo).'),
      campo('linhas', 'texto', 'Quantidade de linhas/quadros de 1 a 30.'),
      campo('estilo', 'texto', 'Aparência do espaço de resposta.', { valores: ['linhas', 'quadriculado', 'caixa'], obrigatorio: false }),
      campo('resposta', 'area', 'Gabarito impresso dentro do espaço. Segue a regra das resoluções: some na versão do aluno, sem mudar a altura.', { obrigatorio: false }),
      campo('rotuloFlutuante', 'booleano', 'Põe o rótulo como etiqueta sobre a borda superior da caixa, em caixa alta e com o fundo da folha.', { obrigatorio: false }),
      campo('alturaMm', 'numero', 'Altura em mm (10 a 250); quando presente vale no lugar de linhas × 9 mm.', { obrigatorio: false }),
      campo('papel', 'texto', 'Papel do espaço; prevalece sobre a aparência quando diferente de "herdar".', { valores: ['herdar', 'branco', 'pautado', 'quadriculado'], obrigatorio: false }),
      campo('lado', 'texto', 'Texto opcional que ativa um segundo campo de resposta igual ao lado.', { obrigatorio: false }),
      campo('rotuloLado', 'texto', 'Rótulo do segundo campo de resposta ao lado.', { obrigatorio: false }),
      campo('respostaLado', 'area', 'Gabarito do segundo campo ao lado. Segue a regra das resoluções: some na versão do aluno, sem mudar a altura.', { obrigatorio: false }),
      campo('desenho', 'booleano', 'Caixa de desenho: sem pauta, borda sólida e altura própria (padrão 60 mm).', { obrigatorio: false }),
    ],
    // `estilo` e os campos novos são OPCIONAIS de propósito (projetos/blocos
    // criados antes deles continuam válidos; estilo ausente cai em "linhas" e os
    // novos são ausência pura). Por isso eles NÃO entram em `defaults`: a regra
    // do catálogo é `defaults` == campos obrigatórios (ver catalogo.test.mjs).
    defaults: { rotulo: 'Resposta', linhas: '6' },
  },
  indice: {
    campos: [campo('titulo', 'texto', 'Título do índice: ele define a função ("Índice de assunto", "Índice onomástico"...).'), campo('termos', 'area', 'Um termo por linha, em ordem livre — o índice ordena. "termo, ver outro" e "termo, ver também outro" criam remissivas.', { inline: true })],
    defaults: { titulo: 'Índice', termos: 'cupim\ntérmita, ver cupim' },
  },
  referencia: {
    campos: [campo('bibtex', 'area', 'Entrada bibliográfica BibTeX.'), campo('chave', 'texto', 'Chave de citação derivada.'), campo('autor', 'texto', 'Autoria derivada.'), campo('titulo', 'texto', 'Título derivado.'), campo('ano', 'texto', 'Ano derivado.'), campo('detalhes', 'texto', 'Dados editoriais derivados.')],
    defaults: { bibtex: '', chave: '', autor: '', titulo: '', ano: '', detalhes: '' },
  },
  prancha: {
    campos: [campo('modelo', 'texto', 'Modelo de composição da página.'), campo('noTexto', 'booleano', 'Figura composta no fluxo do texto, em vez de página inteira.', { obrigatorio: false }), campo('etiqueta', 'texto', 'Etiqueta LaTeX da figura composta inteira, para referências cruzadas.', { obrigatorio: false }), campo('credito', 'texto', 'Crédito geral da figura composta, guardado na importação LaTeX.', { obrigatorio: false }), campo('recorte', 'booleano', 'Recorta imagens para preencher as células.'), campo('sangrar', 'booleano', 'Usa a página inteira, sem margens.'), campo('vao', 'texto', 'Espaço entre elementos.'), campo('tema', 'texto', 'Tema visual da página.', { valores: ['escuro', 'claro'] }), campo('mostrarTitulo', 'booleano', 'Exibe o título.'), campo('numero', 'texto', 'Número da prancha.'), campo('titulo', 'texto', 'Título da prancha.'), campo('linhas', 'linhas', 'Linhas de figuras e código.', { campos: [campo('id', 'texto', 'Identificador da linha.'), campo('figura', 'livre', 'Uma parte de figura: imagem, equação, gráfico dinâmico ou desenho TikZ rasterizado, com legenda e crédito.', { campos: [campo('tipo', 'texto', 'Conteúdo da parte: imagem, equacao, tikz ou grafico.', { valores: ['imagem', 'equacao', 'tikz', 'grafico'], obrigatorio: false }), campo('imagem', 'imagem', 'Imagem da parte; no tipo tikz é o PNG produzido pelo editor TikZ.', { obrigatorio: false }), campo('tikz', 'area', 'Código fonte do desenho TikZ.', { obrigatorio: false }), campo('equacaoLatex', 'area', 'Equação em LaTeX quando tipo=equacao ou grafico.', { obrigatorio: false }), campo('grafico', 'livre', 'Configuração do gráfico de equação (tipo, altura e opções).', { obrigatorio: false }), campo('graficoPng', 'livre', 'PNG gerado na exportação LaTeX.', { obrigatorio: false }), campo('figuraLargura', 'texto', 'Largura máxima da imagem.', { obrigatorio: false }), campo('legendaFigura', 'area', 'Descrição desta parte.', { inline: true }), campo('credito', 'texto', 'Crédito desta parte.', { obrigatorio: false }), campo('etiqueta', 'texto', 'Rótulo para citar a subfigura.', { obrigatorio: false })] }), campo('codigo', 'livre', 'Linguagem, código e crédito do programa.')] })],
    defaults: { modelo: 'livre', recorte: false, sangrar: false, vao: '', tema: 'escuro', mostrarTitulo: false, numero: '', titulo: '', linhas: [{ id: 'l0', figura: { tipo: 'imagem', imagem: '', equacaoLatex: '', figuraLargura: '1', legendaFigura: 'O desenho à esquerda.', credito, etiqueta: '' }, codigo: { linguagem, codigo: 'function curva(x)\n    return sin(x) / (1 + x^2)\nend', creditoPrograma: credito } }] },
  },
  'pretextuais-ita': {
    campos: [],
    defaults: { autores: [''], titulo: '', curso: '', ano, orientador: '', coorientador: '', orientadorGenero: 'masculino', orientadorTitulacao: '', coorientadorGenero: 'masculino', coorientadorTitulacao: '', temCoorientador: false, temDedicatoria: true, temAgradecimentos: true, temEpigrafe: true, dataAprovacao: '', dedicatoria: '', agradecimentos: '', epigrafe: '', autorEpigrafe: '', resumo: '', palavrasChave: '', abstract: '', keywords: '', siglas: '', simbolos: '', larguraColunaSimbolosMm: 12.5, tamanhoFonteSiglasPt: 12, temApendice: false, tituloApendice: '', conteudoApendice: '', temAnexo: false, tituloAnexo: '', conteudoAnexo: '', temGlossario: false, tituloGlossario: '', glossario: '', temErrata: false, errata: '', frenteVerso: false, natureza: '', area: '', local: 'São José dos Campos, SP - Brasil', linhaAprovacao: '', orientadorVinculo: '', coorientadorVinculo: '', orientadorInstituicao: '', coorientadorInstituicao: '', coordenador: '', coordenadorGenero: 'masculino', cdu: '', autorGenero: '', autorSobrenome: '', reitor: '', reitorVinculo: '', enderecoAutor: '', fichaPaginas: '', fichaAssunto: '', fichaAssuntos: '', naturezaCip: '', referenciaBibliografica: '', tipoTrabalho: 'Dissertação', temFolhaRegistro: false, paginasRegistro: '', registroNacional: '', registroSigilo: '', registroOrgaoInterno: '', registroPalavrasResult: '', registroApresentacao: '' },
  },
  'pretextuais-unifesp': {
    campos: [],
    defaults: {
      autores: [''], titulo: '', subtitulo: '', cidade: 'São Paulo', ano,
      unidade: 'Escola Paulista de Medicina', programa: '', tipoTrabalho: 'Dissertação',
      tituloObtido: 'Mestre(a) em Ciências', natureza: '',
      orientador: '', orientadorInstituicao: '', coorientador: '', temCoorientador: false, dataAprovacao: '',
      banca0: '', banca1: '', banca2: '', banca3: '', banca4: '',
      banca0Instituicao: '', banca1Instituicao: '', banca2Instituicao: '', banca3Instituicao: '', banca4Instituicao: '',
      chefeDepartamento: '', coordenadorCurso: '',
      fichaTitulo: '', fichaPaginas: '', fichaNatureza: '', fichaTituloIngles: '', fichaAssuntos: '',
      temErrata: false, errata: '', frenteVerso: false,
      temDedicatoria: false, dedicatoria: '',
      temAgradecimentos: false, agradecimentos: '',
      temDeclaracaoIA: true, declaracaoIA: '', declaracaoIANegativa: '',
      // Página divisória antes de cada seção primária: a norma 2.4.3 oferece
      // duas formas para o título primário, e a segunda é a divisória (título
      // na parte inferior, alinhado à direita). É opção do Template 1.
      temDivisorias: false,
      temEpigrafe: false, epigrafe: '', autorEpigrafe: '',
      resumoObjetivo: '', resumoMetodos: '', resumoResultados: '', resumoConclusao: '', palavrasChave: '',
      abstractObjective: '', abstractMethods: '', abstractResults: '', abstractConclusion: '', keywords: '',
      // `null` = AUTOMÁTICO (a norma 4.1.15 pede a lista quando houver cinco
      // ou mais). Não usar `undefined`: o campo não sobrevive ao JSON do
      // projeto e a migração o reenche a cada abertura.
      temListaFiguras: null, temListaTabelas: null, temAbreviaturas: null, abreviaturas: '',
      // Apêndice e anexo com NÚMEROS consecutivos: "Apêndice 1 – Título"
      // (norma 4.3.1/4.3.2), e não as letras da ABNT. Os campos são os MESMOS
      // nomes do bloco da UNIP, que já tem o mecanismo de vários elementos
      // (`_posTextual`) — o que muda é o rótulo e o esquema de numeração.
      temApendice: false, tituloApendice: '', conteudoApendice: '',
      temAnexo: false, tituloAnexo: '', conteudoAnexo: '',
    },
  },
  // A folha de atividade é a página inteira de exercícios: o cabeçalho mora
  // nela; o conteúdo são os blocos comuns que vêm depois no documento.
  folha: {
    campos: [
      campo('titulo', 'texto', 'Título serifado no topo da folha.', { inline: true }),
      campo('subtitulo', 'texto', 'Linha de orientação abaixo do título.', { inline: true }),
      campo('modelo', 'texto', 'Modelo da folha: caixas, colunas, leitura, investigacao ou mista.', { valores: ['caixas', 'colunas', 'leitura', 'investigacao', 'mista'] }),
      campo('papel', 'texto', 'Fundo das áreas de resposta.', { valores: ['branco', 'pautado', 'quadriculado', 'caligrafia', 'milimetrado', 'pontilhado'] }),
      campo('densidade', 'texto', 'Espaçamento do conteúdo da folha.', { valores: ['normal', 'compacta'] }),
      campo('cabecalho', 'booleano', 'Imprime a linha de identificação (Nome / Turma / Data) acima do título.'),
      campo('camposCabecalho', 'texto', 'Campos da linha de identificação, separados por vírgula (até 6). Vazio = Nome, Turma, Data.', { obrigatorio: false }),
      campo('escola', 'texto', 'Nome da escola ou da disciplina, impresso em letras pequenas acima da identificação.', { obrigatorio: false }),
      campo('nota', 'booleano', 'Imprime o campo "Nota: ___ / total" com a soma dos pontos da folha.', { obrigatorio: false }),
      campo('formato', 'texto', 'Como a folha ocupa o papel: página inteira, duas por página (com linha de corte) ou A5.', { valores: ['pagina', 'duas', 'a5'], obrigatorio: false }),
      campo('versao', 'texto', 'Versão da prova: vazio, A (ordem do autor), B ou C (questões e alternativas embaralhadas).', { valores: ['', 'A', 'B', 'C'], obrigatorio: false }),
    ],
    defaults: { titulo: '', subtitulo: '', modelo: 'caixas', papel: 'branco', densidade: 'normal', cabecalho: true },
  },
  'pretextuais-unip': {
    campos: [],
    defaults: { autores: [''], titulo: '', subtitulo: '', curso: '', grauGraduacao: '', tituloGraduacao: '', cidade: '', ano, fichaAreaConcentracao: '', fichaAssuntos: '', natureza: '', orientador: '', orientadorGenero: 'masculino', orientadorTitulacao: '', coorientador: '', coorientadorGenero: 'masculino', coorientadorTitulacao: '', temCoorientador: false, dataAprovacao: '', banca0: '', banca1: '', banca2: '', temDedicatoria: false, dedicatoria: '', temAgradecimentos: false, agradecimentos: '', temEpigrafe: false, epigrafe: '', autorEpigrafe: '', temErrata: false, errata: '', frenteVerso: true, resumo: '', palavrasChave: '', abstract: '', keywords: '', temListaFiguras: false, temListaTabelas: false, temAbreviaturas: false, abreviaturas: '', temSiglas: false, siglas: '', temSimbolos: false, simbolos: '', temApendice: false, tituloApendice: '', conteudoApendice: '', temAnexo: false, tituloAnexo: '', conteudoAnexo: '' },
  },
  // A USP tem DOIS templates (português e inglês) para o MESMO bloco: o layout
  // é um só, e a língua decide a ORDEM do resumo (em inglês o abstract precede o
  // resumo), os rótulos da folha de rosto ("Advisor:", "Concentration area:") e
  // o texto padrão da natureza do trabalho. Por isso os campos de texto que
  // dependem da língua nascem VAZIOS: quem os preenche é o gerador, com o padrão
  // do idioma do perfil, e o autor edita por cima (ver `pretextuais-usp-ifsc.mts`).
  'pretextuais-usp-ifsc': {
    campos: [],
    defaults: {
      autores: [''], autorFicha: '', autorAbreviado: '',
      titulo: '', tituloIngles: '',
      universidade: 'Universidade de São Paulo', unidade: 'Instituto de Física de São Carlos',
      local: 'São Carlos', ano,
      notaFolhaRosto: '',
      tipoTrabalho: '', tipoTrabalhoIngles: '', tituloObtido: '',
      area: '', opcao: '', preambulo: '', notaFicha: '',
      orientador: '', orientadorGenero: 'feminino', orientadorFicha: '', orientadorCorpoFicha: '',
      temCoorientador: false, coorientador: '', coorientadorGenero: 'masculino', coorientadorFicha: '',
      fichaPaginas: '', fichaAssuntos: '', cutter: '',
      notaAutorizacao: '', notaBiblioteca: '',
      temErrata: false, errata: '',
      temDedicatoria: false, dedicatoria: '',
      temAgradecimentos: false, agradecimentos: '',
      temEpigrafe: false, epigrafe: '', autorEpigrafe: '',
      resumo: '', palavrasChave: '', abstract: '', keywords: '',
      temListaFiguras: null, temListaTabelas: null, temListaQuadros: null,
      temAbreviaturas: null, abreviaturas: '',
      temSimbolos: null, simbolos: '',
      // APÊNDICE e ANEXO com blocos dentro, pelo MESMO mecanismo da UNIP: o
      // modelo do USPSC identifica cada um por LETRA maiúscula consecutiva
      // ("APÊNDICE A – Título", ABNT NBR 14724), e o `_posTextual` é o que
      // permite uma tabela ou figura morar dentro dele. Os elementos EXTRAS
      // (B, C…) vêm de um capítulo com `_posTextual.marcador`.
      temApendice: false, tituloApendice: '', conteudoApendice: '',
      temAnexo: false, tituloAnexo: '', conteudoAnexo: '',
      frenteVerso: true,
    },
  },
};

/** Catálogo completo de metadados de IA, defaults e campos do formato. */
export const CATALOGO: readonly TipoCatalogo[] = Object.freeze(TIPOS_CATALOGO.map((tipo) => {
  const definicao = definições[tipo.tipo];
  const campos = tipo.tipo.startsWith('pretextuais-')
    ? camposPorDefaults(definicao.defaults, tipo.descricao) : [...definicao.campos];
  if (tipo.tipo === 'pretextuais-ita') {
    for (const chave of ['temListaFiguras', 'temListaTabelas', 'temListaSiglas', 'temListaSimbolos']) {
      campos.push(campo(chave, 'booleano', 'Opção legada de lista pré-textual.', { obrigatorio: false }));
    }
  }
  for (const item of campos) Object.freeze(item);
  Object.freeze(campos);
  return Object.freeze({ ...tipo, ...definicao, campos, defaults: Object.freeze(definicao.defaults) });
}));
const CATALOGO_POR_TIPO = new Map(CATALOGO.map((tipo) => [tipo.tipo, tipo]));

/** Novo objeto de defaults para o registry, sem expor os dados do catálogo à mutação. */
export function defaultsDoTipo(tipo: string): Record<string, unknown> {
  const item = CATALOGO_POR_TIPO.get(tipo);
  if (!item) throw new Error(`tipo de bloco ausente do catálogo: ${tipo}`);
  return structuredClone(item.defaults);
}

const semAcentos = (valor: string): string => valor.normalize('NFD')
  .replace(/[\u0300-\u036f]/gu, '').toLocaleLowerCase('pt-BR').trim();

/** Resolve tipo, nome legível, chave curta ou alias para um tipo conhecido. */
export function tipoPorNome(nome: string): TipoCatalogo | null {
  if (typeof nome !== 'string') return null;
  // As chaves do NDJSON diferenciam maiúsculas de minúsculas (`p` ≠ `P`).
  const exato = CATALOGO.find((tipo) => tipo.tipo === nome || tipo.chaveCurta === nome);
  if (exato) return exato;
  const procurado = semAcentos(nome);
  if (!procurado) return null;
  return CATALOGO.find((tipo) => [tipo.tipo, tipo.nome, ...tipo.aliases]
    .some((termo) => semAcentos(termo) === procurado)) ?? null;
}

/** Tipos universais e os específicos do perfil solicitado. */
export function tiposDoPerfil(perfil: string): readonly TipoCatalogo[] {
  return CATALOGO.filter((tipo) => !tipo.perfis || tipo.perfis.includes(perfil));
}
