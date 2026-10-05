/**
 * Latência simulada compartilhada pelos serviços mock.
 * Existia copiada em vários serviços; agora tem um único dono.
 */
export function simularLatencia(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
