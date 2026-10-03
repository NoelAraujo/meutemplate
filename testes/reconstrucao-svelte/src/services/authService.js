import { CHAVE_LOCAL_STORAGE } from '../constants.js';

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
    return this.#usuario?.plano === 'pro' && this.#usuario?.status === 'active';
  }

  async login(email, senha) {
    if (!email || !senha) {
      throw new Error('Preencha e-mail e senha.');
    }

    // Mock controlado: em produção substituir por requisição ao backend.
    await this.#simularLatencia(300);

    const usuario = {
      id: 'usr_' + Math.random().toString(36).slice(2, 9),
      email,
      nome: email.split('@')[0],
      plano: 'free',
      status: 'active'
    };

    const token = 'mock-jwt-' + Math.random().toString(36).slice(2);
    this.#definirSessao(token, usuario);
    return usuario;
  }

  async registrar(email, senha, nome) {
    if (!email || !senha) {
      throw new Error('Preencha e-mail e senha.');
    }

    await this.#simularLatencia(300);

    const usuario = {
      id: 'usr_' + Math.random().toString(36).slice(2, 9),
      email,
      nome: nome || email.split('@')[0],
      plano: 'free',
      status: 'active'
    };

    const token = 'mock-jwt-' + Math.random().toString(36).slice(2);
    this.#definirSessao(token, usuario);
    return usuario;
  }

  logout() {
    this.#limparSessao();
  }

  ativarPlanoPro() {
    if (!this.#usuario) return false;
    this.#usuario = { ...this.#usuario, plano: 'pro', status: 'active' };
    this.#persistir();
    this.#notificar();
    return true;
  }

  atualizarNome(nome) {
    if (!this.#usuario) return false;
    this.#usuario = { ...this.#usuario, nome };
    this.#persistir();
    this.#notificar();
    return true;
  }

  aoMudar(callback) {
    this.#ouvintes.push(callback);
    return () => {
      this.#ouvintes = this.#ouvintes.filter((cb) => cb !== callback);
    };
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
    if (token && raw) {
      try {
        this.#token = token;
        this.#usuario = JSON.parse(raw);
      } catch {
        this.#limparSessao();
      }
    }
  }

  #notificar() {
    for (const cb of this.#ouvintes) {
      cb(this.#usuario);
    }
  }

  #simularLatencia(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export const authService = new AuthService();
