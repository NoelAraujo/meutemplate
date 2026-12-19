// filepath: web/src/constants.ts
// ============================================================================
// CONSTANTES - Centraliza magic strings e valores fixos do sistema
//
// Objetivo: Eliminar magic strings espalhados pelo código, facilitar
// manutenção e prevenir erros de digitação. Segue o princípio DRY e
// single source of truth.
// ============================================================================

// ---------------------------------------------------------------------------
// Colunas da grade do artbook.cls
// ---------------------------------------------------------------------------
export const COLUNA = {
  TEXTO: 'texto',      // Coluna de leitura (principal)
  NOTA: 'nota',        // Coluna estreita (notas laterais)
} as const;

// ---------------------------------------------------------------------------
// Tipos de campo do inspetor
// ---------------------------------------------------------------------------
export const TIPO_CAMPO = {
  TEXTO: 'texto',
  AREA: 'area',
  ESCOLHA: 'escolha',
  // Campo composto: o controle de figura da equação (painel direito e painel
  // flutuante). Não é um `<input>` — é uma caixa com `<select>` e botões, e por
  // isso tem tratamento próprio no inspetor (ver ui/figura-controles.mjs).
  FIGURA: 'figura',
} as const;

// ---------------------------------------------------------------------------
// Tipos de bloco do editor
// ---------------------------------------------------------------------------
export const TIPO_BLOCO = {
  CAPITULO: 'capitulo',
  SECAO: 'secao',
  SUBSECAO: 'subsecao',
  SUBSUBSECAO: 'subsubsecao',
  SUBSUBSUBSECAO: 'subsubsubsecao',
  PARAGRAFO: 'paragrafo',
  LISTA: 'lista',
  CODIGO: 'codigo',
  EQUACAO: 'equacao',
  TABELA: 'tabela',
  CRONOGRAMA: 'cronograma',
  LINHA_DO_TEMPO: 'linha-do-tempo',
  DIAGRAMA_CUDA: 'diagrama-cuda',
  FIGURA: 'figura',
  // Único tipo que os recursos de nuvem acrescentam: a cena 3D não tem análogo
  // na paleta e precisa de retrato para o PDF (ver registry/blocos/objeto-3d.ts).
  OBJETO_3D: 'objeto-3d',
  NOTA_LATERAL: 'nota-lateral',
  CITACAO: 'citacao',
  REFERENCIA: 'referencia',
  INDICE: 'indice',
  // Espaço para resposta ESCRITA À MÃO: as atividades são impressas em papel.
  ESPACO_RESPOSTA: 'espaco-resposta',
  EXERCICIO_TITULO: 'exercicio-titulo',
  // Pergunta pronta (múltipla escolha, V/F, ligar colunas, banco de palavras, ordenar).
  QUESTAO: 'questao',
  PRANCHA: 'prancha',
  // Página A4 de atividade: o bloco guarda o cabeçalho (título, subtítulo,
  // modelo) e os blocos comuns seguintes até o próximo `folha`/`capitulo` são
  // o conteúdo dela (ver blocks/folha-atividade.mts).
  FOLHA: 'folha',
  CAPA: 'capa',
  PRETEXTUAIS_FAPESP: 'pretextuais-fapesp',
  PRETEXTUAIS_ITA: 'pretextuais-ita',
  PRETEXTUAIS_UNIP: 'pretextuais-unip',
  PRETEXTUAIS_UNIFESP: 'pretextuais-unifesp',
  PRETEXTUAIS_USP_IFSC: 'pretextuais-usp-ifsc',
  // Arquivos de um projeto LaTeX importado (latex/arquivos-projeto.mts): não entram na folha.
  ARQUIVO: 'arquivo',
  PASTA: 'pasta',
} as const;
export type TipoBloco = (typeof TIPO_BLOCO)[keyof typeof TIPO_BLOCO];

// ---------------------------------------------------------------------------
// Linguagens de programação para realce de sintaxe
// ---------------------------------------------------------------------------
export const LINGUAGEM = {
  JULIA: 'Julia',
  PYTHON: 'Python',
  C: 'C',
  SH: 'sh',
  R: 'R',
  MATLAB: 'Matlab',
  SEM_REALCE: '',
} as const;

// ---------------------------------------------------------------------------
// Classes CSS principais
// ---------------------------------------------------------------------------
export const CLASSE_CSS = {
  CODIGO: 'codigo',
  CODIGO_INICIO: 'codigo-inicio',
  CODIGO_FIM: 'codigo-fim',
  CODIGO_QUEBRA: 'codigo-quebra',
  PAR: 'par',
  LISTA: 'lista',
  NOTA: 'nota',
  BLOCO: 'bloco',
  BLOCO_CODIGO: 'bloco-codigo',
  KEYTERM: 'keyterm',
  FNMARK: 'fnmark',
  MAT_BLOCO: 'mat-bloco',
  MAT_EXIBICAO: 'mat-exibicao',
} as const;

// ---------------------------------------------------------------------------
// Atributos data-*
// ---------------------------------------------------------------------------
export const DATA_ATTR = {
  ID: 'data-id',
  CAMPO: 'data-campo',
  NOME: 'data-nome',
  TEX: 'data-tex',
  MAT: 'data-mat',
  CITE: 'data-cite',
  CITEONLINE: 'data-citeonline',
  REF: 'data-ref',
  REFEQ: 'data-refeq',
  NOTA: 'data-nota',
  PRANCHA_ACT: 'data-prancha-act',
  PRANCHA_KEY: 'data-prancha-key',
  PRANCHA_UPLOAD: 'data-prancha-upload',
  PRANCHA_REMOVE_TITLE: 'data-prancha-act',
} as const;

// ---------------------------------------------------------------------------
// Campos que confirmam com Enter (uma linha)
// ---------------------------------------------------------------------------
export const CAMPO_UMA_LINHA = [
  'numero',
  'titulo',
  'autor',
  'credito',
  'creditoPrograma',
  'legenda',
  'rotulo',
  'tabela',
] as const;

// ---------------------------------------------------------------------------
// Campos cujo texto vem de <pre> (espaço e quebra contam)
// ---------------------------------------------------------------------------
export const CAMPO_TEXTO_CRU = ['codigo', 'siglas', 'simbolos'] as const;

// ---------------------------------------------------------------------------
// Campo especial para notas de rodapé
// ---------------------------------------------------------------------------
export const CAMPO_NOTAS = 'notas';

// ---------------------------------------------------------------------------
// Tipos de linha da prancha
// ---------------------------------------------------------------------------
export const TIPO_LINHA_PRANCHA = {
  FIGURA: 'figura',
  CODIGO: 'codigo',
} as const;

// ---------------------------------------------------------------------------
// Categorias da paleta
// ---------------------------------------------------------------------------
export const CATEGORIA_PALETA = {
  ABERTURA: 'Abertura',
  TEXTO_PRINCIPAL: 'Texto principal',
  FIGURAS_TABELAS_CODIGO: 'Figuras, tabelas e código',
  APARTES_MARGEM: 'Apartes na margem',
  REFERENCIAS: 'Referências',
} as const;

// ---------------------------------------------------------------------------
// Constantes de medição
// ---------------------------------------------------------------------------
export const MEDICAO = {
  PX_POR_MM: 96 / 25.4,
  MIN_PALAVAS_CORTE: 3,
  MIN_ITENS_CORTE: 2,
  CACHE_MEDIDAS_MAX: 4000,
  DELAY_REDESENHO: 450, // ms
} as const;

// ---------------------------------------------------------------------------
// Crédito padrão do .cls
// ---------------------------------------------------------------------------
export const CREDITO_PADRAO = 'Autoria Própria';

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------
export const ehColunaTexto = (coluna: string): coluna is typeof COLUNA.TEXTO => coluna === COLUNA.TEXTO;
export const ehColunaNota = (coluna: string): coluna is typeof COLUNA.NOTA => coluna === COLUNA.NOTA;

/**
 * Último segmento de um caminho de campo: `linhas.<id>.codigo.codigo` -> `codigo`.
 *
 * O `data-campo` de uma listagem da prancha é um CAMINHO (o `editar.js` precisa
 * dele inteiro para gravar no lugar certo); quem decide o comportamento é o
 * campo final. Comparar o caminho inteiro deixaria passar um `codigo` aninhado.
 */
export const nomeDoCampo = (campo: unknown): string => String(campo || '').split('.').at(-1) || '';
export const ehCampoUmaLinha = (campo: unknown): boolean => CAMPO_UMA_LINHA.some((nome) => nome === nomeDoCampo(campo));
export const ehCampoTextoCru = (campo: unknown): boolean => CAMPO_TEXTO_CRU.some((nome) => nome === nomeDoCampo(campo));

// Freeze os objetos para evitar mutação acidental
Object.freeze(COLUNA);
Object.freeze(TIPO_CAMPO);
Object.freeze(TIPO_BLOCO);
Object.freeze(LINGUAGEM);
Object.freeze(CLASSE_CSS);
Object.freeze(DATA_ATTR);
Object.freeze(CATEGORIA_PALETA);
Object.freeze(MEDICAO);
Object.freeze(TIPO_LINHA_PRANCHA);
