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

/** Plano e situação gravados no usuário autenticado (authService). */
export const USUARIO = {
  PLANO_FREE: 'free',
  PLANO_PRO: 'pro',
  STATUS_ATIVO: 'active'
};

/** Etapas do modal de checkout — usadas como máquina de estados da UI. */
export const ETAPA_CHECKOUT = {
  PLANOS: 'planos',
  PAGAMENTO: 'pagamento',
  SUCESSO: 'sucesso',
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

/** Mensagens de erro de domínio, sem repetição literal pelos serviços. */
export const MENSAGEM = {
  PROJETO_NAO_ENCONTRADO: 'Projeto não encontrado',
  USUARIO_NAO_AUTENTICADO: 'Usuário não autenticado',
  PLANO_NAO_ATIVADO: 'Não foi possível ativar o plano',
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
  AUTENTICAR: 300,
  PAGAMENTO: 400,
  CONFIRMACAO: 300,
  SALVAR_PROTOTIPO: 400,
  ANIMACAO_MODAL: 300,
  REVOGAR_BLOB: 10000
};

/** Meses de validade exibidos para a assinatura Pro (apenas demonstração). */
export const MESES_ASSINATURA = 6;

export const CHAVE_LOCAL_STORAGE = {
  TOKEN: 'artbook_auth_token',
  USUARIO: 'artbook_user_data'
};
