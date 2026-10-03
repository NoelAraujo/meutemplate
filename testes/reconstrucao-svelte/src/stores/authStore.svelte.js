import { authService } from '../services/authService.js';

/**
 * Store reativa de autenticação.
 * Apenas expõe o estado do serviço para componentes Svelte;
 * toda a lógica de sessão permanece no AuthService.
 */
class AuthStore {
  usuario = $state(authService.getUsuario());
  carregando = $state(false);
  erro = $state('');

  #cancelarOuvinte;

  constructor() {
    this.#cancelarOuvinte = authService.aoMudar((usuario) => {
      this.usuario = usuario;
      if (!usuario) this.erro = '';
    });
  }

  get isLogado() {
    return this.usuario !== null;
  }

  get isPro() {
    return this.usuario?.plano === 'pro';
  }

  async login(email, senha) {
    this.carregando = true;
    this.erro = '';
    try {
      await authService.login(email, senha);
      return true;
    } catch (err) {
      this.erro = err.message;
      return false;
    } finally {
      this.carregando = false;
    }
  }

  async registrar(email, senha, nome) {
    this.carregando = true;
    this.erro = '';
    try {
      await authService.registrar(email, senha, nome);
      return true;
    } catch (err) {
      this.erro = err.message;
      return false;
    } finally {
      this.carregando = false;
    }
  }

  logout() {
    authService.logout();
  }

  ativarPro() {
    return authService.ativarPlanoPro();
  }

  atualizarNome(nome) {
    return authService.atualizarNome(nome);
  }
}

export const authStore = new AuthStore();
