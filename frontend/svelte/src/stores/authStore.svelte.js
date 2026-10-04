import { authService } from '../services/authService.js';
import { USUARIO } from '../constants.js';

/**
 * Store reativa de autenticação.
 * Apenas expõe o estado do serviço para componentes Svelte;
 * toda a lógica de sessão permanece no AuthService.
 */
class AuthStore {
  usuario = $state(authService.getUsuario());
  carregando = $state(false);
  erro = $state('');

  constructor() {
    authService.aoMudar((usuario) => {
      this.usuario = usuario;
      if (!usuario) this.erro = '';
    });
  }

  get isLogado() {
    return this.usuario !== null;
  }

  get isPro() {
    return this.usuario?.plano === USUARIO.PLANO_PRO;
  }

  login(email, senha) {
    return this.#executar(() => authService.login(email, senha));
  }

  registrar(email, senha, nome) {
    return this.#executar(() => authService.registrar(email, senha, nome));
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

  /** Executa uma operação de sessão traduzindo falha em estado de erro da UI. */
  async #executar(operacao) {
    this.carregando = true;
    this.erro = '';
    try {
      await operacao();
      return true;
    } catch (err) {
      this.erro = err.message;
      return false;
    } finally {
      this.carregando = false;
    }
  }
}

export const authStore = new AuthStore();
