/**
 * Constantes do protótipo Meu Template (Svelte).
 * Centraliza strings, configurações e enums para evitar magic values.
 *
 * Não há NADA de conta, plano ou pagamento aqui: essa parte é do produto
 * hospedado, em outro repositório (docs/arquitetura/PLANO-OPEN-CORE.md §3.2).
 * O editor aberto não conhece preço nem nome de plano.
 */

export const AMBIENTE = {
  DEV: 'development',
  PROD: 'production',
  TEST: 'test'
};

export const STATUS_SALVAMENTO = {
  SALVO: 'salvo',
  EDITANDO: 'editando',
  SALVANDO: 'salvando',
  CONFLITO: 'conflito'
};

export const FORMATO_PAGINA = {
  ARTBOOK: 'artbook',
  TG_ITA: 'tg-ita'
};

export const ABA_PAINEL = {
  ESTRUTURA: 'estrutura',
  INSERIR: 'inserir',
  INSPETOR: 'inspetor'
};

export const TIPO_BLOCO = {
  PARAGRAFO: 'paragrafo',
  SECAO: 'secao',
  CAPITULO: 'capitulo',
  FIGURA: 'figura',
  EQUACAO: 'equacao',
  CITACAO: 'citacao',
  TABELA: 'tabela'
};

export const COLUNA = {
  TEXTO: 'texto',
  NOTA: 'nota'
};

export const PALETA_BLOCOS = [
  { tipo: TIPO_BLOCO.PARAGRAFO, rotulo: 'Parágrafo', icone: '¶' },
  { tipo: TIPO_BLOCO.SECAO, rotulo: 'Seção', icone: '§' },
  { tipo: TIPO_BLOCO.FIGURA, rotulo: 'Figura', icone: '🖼' },
  { tipo: TIPO_BLOCO.EQUACAO, rotulo: 'Equação', icone: '∑' },
  { tipo: TIPO_BLOCO.CITACAO, rotulo: 'Citação', icone: '❝' },
  { tipo: TIPO_BLOCO.TABELA, rotulo: 'Tabela', icone: '▦' }
];

/** Mensagens de erro de domínio, sem repetição literal pelos serviços. */
export const MENSAGEM = {
  PROJETO_NAO_ENCONTRADO: 'Projeto não encontrado',
  DOCUMENTO_VAZIO: 'O documento está vazio: nada para exportar.'
};

/** Latências simuladas dos serviços mock (ms) — nenhuma solta no corpo. */
export const LATENCIA = {
  LISTAR: 80,
  CRIAR: 120,
  CARREGAR: 100,
  SALVAR: 100,
  EXCLUIR: 100,
  RENOMEAR: 100,
  SALVAR_PROTOTIPO: 400,
  REVOGAR_BLOB: 10000
};
