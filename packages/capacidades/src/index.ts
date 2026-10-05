/**
 * Vocabulário de capacidade — o lado ABERTO do produto.
 *
 * A regra que este módulo existe para sustentar
 * (docs/arquitetura/PLANO-OPEN-CORE.md §5.1):
 *
 *   O código pergunta por CAPACIDADE (`cloud.compilar`).
 *   Ele NUNCA pergunta por plano, preço ou limite.
 *
 * Por quê: o plano de controle mora em outro repositório. Se o código aberto
 * soubesse o que é "Premium", mudar o preço viraria um commit aqui — e o
 * repositório público passaria a carregar a tabela de preços.
 *
 * Os NOMES canônicos vivem em `contracts/capabilities.json`, que é a fonte única
 * consumida pelos dois repos. Este módulo não os repete: ele recebe a lista.
 */
export type Capacidade = string;

/** O que mostrar quando a capacidade não está disponível. Vem do plano de controle. */
export interface Oferta {
  titulo: string;
  descricao?: string;
  /** Para onde levar quem quiser contratar. */
  url?: string;
}

export interface ProvedorDeCapacidades {
  /** O titular pode usar esta capacidade AGORA? */
  tem(capacidade: Capacidade): boolean;
  /** Como oferecer a capacidade indisponível (texto e link vêm do provedor). */
  oferta(capacidade: Capacidade): Oferta | null;
  /** Renova o que expirou. No modo local não faz nada. */
  revisar(): Promise<void>;
}

/**
 * Provedor do modo self-host: **não tem nenhuma capacidade de nuvem** e não faz
 * rede. As capacidades LOCAIS (editar, exportar, imprimir, colaborar em P2P) não
 * passam por aqui de propósito — elas não são permissão, são o produto. Ninguém
 * precisa perguntar se pode editar o próprio texto.
 */
export function provedorLocal(): ProvedorDeCapacidades {
  return {
    tem: () => false,
    oferta: () => null,
    revisar: async () => {},
  };
}

/**
 * Provedor a partir de uma lista (o que o plano de controle concedeu) e das
 * ofertas para o que não foi concedido.
 *
 * Esta é a única implementação que o lado aberto precisa: ela não decide nada,
 * só responde o que lhe foi dito. Quem decide é quem assina o token.
 */
export function provedorDeLista(
  capacidades: Iterable<Capacidade>,
  ofertas: Record<Capacidade, Oferta> = {},
): ProvedorDeCapacidades {
  const concedidas = new Set(capacidades);
  return {
    tem: (capacidade) => concedidas.has(capacidade),
    oferta: (capacidade) => ofertas[capacidade] ?? null,
    revisar: async () => {},
  };
}

/**
 * Confere as reivindicações de um token de entitlement
 * (`contracts/entitlements.v1.schema.json`) e devolve as capacidades válidas.
 *
 * O que este módulo NÃO faz: verificar a ASSINATURA. Ela é Ed25519 e a chave
 * pública é do lado fechado; enquanto não houver o verificador, este módulo
 * assume que quem chama já verificou — e por isso ele é conservador no resto:
 *
 * - token expirado não concede nada (é o que faz o cancelamento valer em
 *   minutos, com TTL curto);
 * - capacidade que não está em `contracts/capabilities.json` é DESCARTADA em
 *   silêncio: token de um plano que este build não conhece não pode virar
 *   comportamento indefinido;
 * - a lista de capacidades conhecidas é sempre passada por quem chama, nunca
 *   lida daqui — o contrato é a fonte única.
 */
export function capacidadesDoToken(
  reivindicacoes: { caps?: unknown; exp?: unknown } | null | undefined,
  conhecidas: Iterable<Capacidade>,
  agoraEmSegundos: number,
): Capacidade[] {
  if (!reivindicacoes || typeof reivindicacoes !== 'object') return [];
  const exp = Number(reivindicacoes.exp);
  if (!Number.isFinite(exp) || exp <= agoraEmSegundos) return [];
  const permitidas = new Set(conhecidas);
  const caps = Array.isArray(reivindicacoes.caps) ? reivindicacoes.caps : [];
  return caps.filter((capacidade): capacidade is string =>
    typeof capacidade === 'string' && permitidas.has(capacidade));
}
