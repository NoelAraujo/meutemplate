/**
 * Constantes do protótipo Artbook Svelte.
 * Centraliza strings, configurações e enums para evitar magic values.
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

export const METODO_PAGAMENTO = {
  PIX: 'pix',
  CARTAO: 'cartao'
};

export const PLANO = {
  PRO_MENSAL: 'pro_mensal',
  TCC_PASS: 'tcc_pass',
  FREE: 'free'
};

export const ESTADO_VOIP = {
  INATIVO: 'inativo',
  CONECTANDO: 'conectando',
  ATIVO: 'ativo',
  ERRO: 'erro'
};

export const PALETA_BLOCOS = [
  { tipo: TIPO_BLOCO.PARAGRAFO, rotulo: 'Parágrafo', icone: '¶' },
  { tipo: TIPO_BLOCO.SECAO, rotulo: 'Seção', icone: '§' },
  { tipo: TIPO_BLOCO.FIGURA, rotulo: 'Figura', icone: '🖼' },
  { tipo: TIPO_BLOCO.EQUACAO, rotulo: 'Equação', icone: '∑' },
  { tipo: TIPO_BLOCO.CITACAO, rotulo: 'Citação', icone: '❝' },
  { tipo: TIPO_BLOCO.TABELA, rotulo: 'Tabela', icone: '▦' }
];

export const ERRO_AUTH = {
  CREDENCIAIS: 'Preencha e-mail e senha.',
  GENERICO: 'Não foi possível realizar a operação. Tente novamente.'
};

export const CHAVE_LOCAL_STORAGE = {
  TOKEN: 'artbook_auth_token',
  USUARIO: 'artbook_user_data'
};
