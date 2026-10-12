import { TIPO_BLOCO } from '../constants.ts';

const CHAVE_PREFERENCIA = 'artbook-rascunho-analise-ao-inserir-v1';

export function analiseAutomaticaAtiva(): boolean {
  try { return localStorage.getItem(CHAVE_PREFERENCIA) !== 'nao'; } catch { return true; }
}

export function definirAnaliseAutomatica(ativa: boolean): void {
  try { localStorage.setItem(CHAVE_PREFERENCIA, ativa ? 'sim' : 'nao'); } catch { /* vale durante esta sessão */ }
}

const ABERTURAS: Record<string, readonly ((referencia: string) => string)[]> = {
  [TIPO_BLOCO.FIGURA]: [
    (ref) => `Como se observa em \\ref{${ref}}, [insira aqui a análise].`,
    (ref) => `A \\ref{${ref}} apresenta [insira aqui a análise].`,
    (ref) => `A análise da \\ref{${ref}} mostra [insira aqui a análise].`,
  ],
  [TIPO_BLOCO.TABELA]: [
    (ref) => `Como se observa na \\ref{${ref}}, [insira aqui a análise].`,
    (ref) => `A \\ref{${ref}} reúne [insira aqui os principais resultados].`,
    (ref) => `Os dados da \\ref{${ref}} indicam [insira aqui a análise].`,
  ],
  [TIPO_BLOCO.EQUACAO]: [
    (ref) => `A equação \\eqref{${ref}} expressa [explique aqui o significado dos termos e da relação].`,
    (ref) => `Como mostra a equação \\eqref{${ref}}, [explique aqui o resultado].`,
    (ref) => `A relação descrita pela equação \\eqref{${ref}} permite [insira aqui a análise].`,
  ],
};

/** Texto inicial que cita o objeto e deixa a análise para o autor completar. */
export function paragrafoInicialDeAnalise(tipo: string, etiqueta: string): string | null {
  if (!analiseAutomaticaAtiva()) return null;
  const opcoes = ABERTURAS[tipo];
  const chave = String(etiqueta || '').trim();
  if (!opcoes?.length || !chave) return null;
  const indice = Math.floor(Math.random() * opcoes.length);
  return opcoes[indice](chave);
}
