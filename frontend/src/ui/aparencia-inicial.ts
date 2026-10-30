import { CHAVE_APARENCIA, TOKENS_CORES, aparenciaPadrao, lerAparenciaSalva } from './aparencia-editor-modelo.mts';

/** Aplica preferências antes de montar o HTML; não depende do boot do motor. */
export function prepararAparenciaInicial(): void {
  const raiz = document.documentElement;
  let estado = aparenciaPadrao();
  try { estado = lerAparenciaSalva(localStorage.getItem(CHAVE_APARENCIA)); } catch { /* Storage bloqueado usa o padrão. */ }
  raiz.dataset.bancada = 'sim';
  for (const [cor, token] of Object.entries(TOKENS_CORES)) {
    raiz.style.setProperty(token, estado.colors[cor as keyof typeof estado.colors]);
  }
  raiz.style.setProperty('--editor-raio-cards', `${estado.cardRadius}px`);
  raiz.style.setProperty('--editor-raio-paginas', `${estado.pageRadius}px`);
}
