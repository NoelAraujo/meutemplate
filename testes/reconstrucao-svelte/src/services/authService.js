import { CHAVE_LOCAL_STORAGE, ERRO_AUTH, LATENCIA, USUARIO } from '../constants.js';
import { simularLatencia } from './latencia.js';

/**
 * Serviço de autenticação.
 * Mantém o estado mínimo necessário em memória e persiste token/dados no localStorage.
 * Operações assíncronas podem ser trocadas por chamadas reais ao backend sem alterar a UI.
 */
class AuthService {
  #ouvintes = [];
  #usuario = null;
  #token = null;

  constructor() {
    this.#restaurarSessao();
  }

  getUsuario() {
    return this.#usuario;
  }

  getToken() {
    return this.#token;
  }

  estaLogado() {
    return this.#usuario !== null;
  }

  eAssinantePro() {
    return this.#usuario?.plano === USUARIO.PLANO_PRO && this.#usuario?.status === USUARIO.STATUS_ATIVO;
  }

  login(email, senha) {
    return this.#autenticar(email, senha, null);
  }

  registrar(email, senha, nome) {
    return this.#autenticar(email, senha, nome);
  }

  logout() {
    this.#limparSessao();
  }

  ativarPlanoPro() {
    return this.#atualizarUsuario({ plano: USUARIO.PLANO_PRO, status: USUARIO.STATUS_ATIVO });
  }

  atualizarNome(nome) {
    return this.#atualizarUsuario({ nome });
  }

  aoMudar(callback) {
    this.#ouvintes.push(callback);
    return () => {
      this.#ouvintes = this.#ouvintes.filter((cb) => cb !== callback);
    };
  }

  /**
   * Caminho único de login/cadastro: valida, simula a rede, cria a sessão mock.
   * `nome` nulo usa a parte local do e-mail (comportamento do login).
   */
  async #autenticar(email, senha, nome) {
    if (!email || !senha) {
      throw new Error(ERRO_AUTH.CREDENCIAIS);
    }
    // Mock controlado: em produção substituir por requisição ao backend.
    await simularLatencia(LATENCIA.AUTENTICAR);
    this.#definirSessao('mock-jwt-' + Math.random().toString(36).slice(2), {
      id: 'usr_' + Math.random().toString(36).slice(2, 9),
      email,
      nome: nome || email.split('@')[0],
      plano: USUARIO.PLANO_FREE,
      status: USUARIO.STATUS_ATIVO
    });
    return this.#usuario;
  }

  #atualizarUsuario(patch) {
    if (!this.#usuario) return false;
    this.#usuario = { ...this.#usuario, ...patch };
    this.#persistir();
    this.#notificar();
    return true;
  }

  #definirSessao(token, usuario) {
    this.#token = token;
    this.#usuario = usuario;
    this.#persistir();
    this.#notificar();
  }

  #limparSessao() {
    this.#token = null;
    this.#usuario = null;
    localStorage.removeItem(CHAVE_LOCAL_STORAGE.TOKEN);
    localStorage.removeItem(CHAVE_LOCAL_STORAGE.USUARIO);
    this.#notificar();
  }

  #persistir() {
    if (this.#token) {
      localStorage.setItem(CHAVE_LOCAL_STORAGE.TOKEN, this.#token);
    }
    if (this.#usuario) {
      localStorage.setItem(CHAVE_LOCAL_STORAGE.USUARIO, JSON.stringify(this.#usuario));
    }
  }

  #restaurarSessao() {
    const token = localStorage.getItem(CHAVE_LOCAL_STORAGE.TOKEN);
    const raw = localStorage.getItem(CHAVE_LOCAL_STORAGE.USUARIO);
    if (!token || !raw) return;
    try {
      this.#token = token;
      this.#usuario = JSON.parse(raw);
    } catch {
      this.#limparSessao();
    }
  }

  #notificar() {
    for (const cb of this.#ouvintes) {
      cb(this.#usuario);
    }
  }
}

export const authService = new AuthService();
