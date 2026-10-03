import { requisicaoJson } from './apiClient.js';
import { authService } from './authService.js';

/**
 * Serviço de pagamentos e assinaturas.
 * Responsável por iniciar checkout e processar webhooks.
 * Mock controlado para a Fase 0.
 */
class PaymentService {
  /**
   * Inicia uma sessão de checkout para o usuário autenticado.
   * @param {string} plano - identificador do plano
   * @param {string} metodo - 'pix' | 'cartao'
   */
  async iniciarCheckout(plano, metodo) {
    if (!authService.estaLogado()) {
      throw new Error('Usuário não autenticado');
    }

    // return requisicaoJson('/api/pagamentos/checkout', {
    //   metodo: 'POST',
    //   corpo: { plano, metodo }
    // });

    await this.#latencia(400);
    return { checkoutUrl: '#mock-checkout', plano, metodo, status: 'pendente' };
  }

  /**
   * Simula confirmação de pagamento via webhook.
   * Em produção o backend receberia o webhook real do gateway.
   */
  async confirmarPagamento(plano) {
    // return requisicaoJson('/api/pagamentos/webhook', {
    //   metodo: 'POST',
    //   corpo: { plano }
    // });

    await this.#latencia(300);
    const ativado = authService.ativarPlanoPro();
    if (!ativado) throw new Error('Não foi possível ativar o plano');
    return { sucesso: true, plano };
  }

  #latencia(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export const paymentService = new PaymentService();
