import { LATENCIA, MENSAGEM } from '../constants.ts';
import { authService } from './authService.ts';
import { simularLatencia } from './latencia.ts';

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
  async iniciarCheckout(plano: string, metodo: string) {
    if (!authService.estaLogado()) {
      throw new Error(MENSAGEM.USUARIO_NAO_AUTENTICADO);
    }

    // return requisicaoJson('/api/pagamentos/checkout', {
    //   metodo: 'POST',
    //   corpo: { plano, metodo }
    // });

    await simularLatencia(LATENCIA.PAGAMENTO);
    return { checkoutUrl: '#mock-checkout', plano, metodo, status: 'pendente' };
  }

  /**
   * Simula confirmação de pagamento via webhook.
   * Em produção o backend receberia o webhook real do gateway.
   */
  async confirmarPagamento(plano: string) {
    // return requisicaoJson('/api/pagamentos/webhook', {
    //   metodo: 'POST',
    //   corpo: { plano }
    // });

    await simularLatencia(LATENCIA.CONFIRMACAO);
    const ativado = authService.ativarPlanoPro();
    if (!ativado) throw new Error(MENSAGEM.PLANO_NAO_ATIVADO);
    return { sucesso: true, plano };
  }
}

export const paymentService = new PaymentService();
