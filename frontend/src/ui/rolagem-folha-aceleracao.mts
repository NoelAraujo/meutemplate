/** Velocidade (px/s) de quem segura uma seta: começa devagar e acelera até o teto. */
export const VELOCIDADE_INICIAL = 500;
export const VELOCIDADE_MAXIMA = 3200;
export const TEMPO_ATE_O_TETO_MS = 1400;

export function velocidadeSegurando(msSegurando: number, reduzirMovimento = false): number {
  if (reduzirMovimento) return VELOCIDADE_INICIAL;
  const t = Math.min(1, Math.max(0, msSegurando) / TEMPO_ATE_O_TETO_MS);
  return VELOCIDADE_INICIAL + (VELOCIDADE_MAXIMA - VELOCIDADE_INICIAL) * t * t;
}

/** Quanto rolar neste quadro: o tempo decorrido limitado, para uma aba em segundo plano não saltar. */
export function passoDoQuadro(msSegurando: number, dtMs: number, reduzirMovimento = false): number {
  return velocidadeSegurando(msSegurando, reduzirMovimento) * (Math.min(Math.max(dtMs, 0), 50) / 1000);
}

/** Posição do filete (e da alça de arrasto) dentro de uma trilha de `altura` px. */
export function polegar(scrollTop: number, scrollHeight: number, clientHeight: number, altura: number, minimo = 24) {
  const sobra = scrollHeight - clientHeight;
  if (sobra <= 1 || altura <= 0) return { visivel: false, topo: 0, altura: 0 };
  const alt = Math.min(altura, Math.max(minimo, (clientHeight / scrollHeight) * altura));
  return { visivel: true, topo: (Math.min(Math.max(scrollTop, 0), sobra) / sobra) * (altura - alt), altura: alt };
}
