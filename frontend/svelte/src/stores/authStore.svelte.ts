import { authService } from '../services/authService.ts';
import { USUARIO } from '../constants.ts';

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

  login(email: string, senha: string) {
    return this.#executar(() => authService.login(email, senha));
  }

  registrar(email: string, senha: string, nome: string) {
    return this.#executar(() => authService.registrar(email, senha, nome));
  }

  logout() {
    authService.logout();
  }

  ativarPro() {
    return authService.ativarPlanoPro();
  }

  atualizarNome(nome: string) {
    return authService.atualizarNome(nome);
  }

  /** Executa uma operação de sessão traduzindo falha em estado de erro da UI. */
  async #executar(operacao: () => Promise<unknown>): Promise<boolean> {
    this.carregando = true;
    this.erro = '';
    try {
      await operacao();
      return true;
    } catch (err) {
      this.erro = err instanceof Error ? err.message : String(err);
      return false;
    } finally {
      this.carregando = false;
    }
  }
}

export const authStore = new AuthStore();
