// ============================================================================
// Identificação de ilustração e tabela no `.tex`, por perfil — o espelho do que
// `desenho.ts`/`tabela.ts` desenham na folha.
//
// O Nuwell-Report não é ABNT, mas usa o mesmo mecanismo ("Figura 2.1. título").
// Nos quatro perfis ABNT (TG ITA, Tese ITA, TCC UNIP, Tese UNIFESP) a folha
// segue a NBR 14724 §5.8/§5.9: "Tipo N – título", acima ou abaixo conforme o
// modelo, e a fonte logo depois. Os demais (Artbook, USP, FAPESP) continuam com
// o `\sidecaption` do artbook.cls/academico.sty, que é o que a folha deles
// desenha. Quem dá a FORMA (alinhamento, corpo, rótulo em caixa alta) é o
// adaptador `.sty` do perfil; aqui só se decide o quê e onde.
// ============================================================================
import { escaparLaTeX, paraLaTeX } from '../../inline.ts';
import { creditoDe } from './comum.ts';
import type { BlocoComum } from './comum.ts';
import { ehFonteAutoriaPropria } from './desenho.ts';

const PERFIS_ABNT = new Set(['tg-ita', 'tese-ita', 'tcc-unip', 'tese-unifesp', 'nuwell-report']);

/** O perfil desenha a identificação ABNT (e não o `\sidecaption`)? Inclui o Nuwell. */
export function perfilAbnt(perfil: unknown): boolean {
  return PERFIS_ABNT.has(String(perfil ?? ''));
}

const ita = (perfil: unknown) => perfil === 'tg-ita' || perfil === 'tese-ita';

/** A fonte abaixo da ilustração/tabela, como a folha a escreve ('' = nenhuma). */
export function fonteTeX(perfil: unknown, bloco: BlocoComum, tipo: 'figura' | 'tabela', gabarito = true): string {
  const credito = creditoDe(bloco);
  const opcoes = { gabarito };
  if (perfil === 'tcc-unip') {
    // `fonteIlustracaoUnipHTML`: autoria própria vira "Elaborado pelo autor (ano)".
    if (ehFonteAutoriaPropria(credito)) {
      const ano = String(bloco.dados?.anoFonte || new Date().getFullYear());
      return `\\mtoFonte{Fonte: Elaborado pelo autor (${paraLaTeX(ano, escaparLaTeX, opcoes)}).}`;
    }
    if (!credito) return '';
    return `\\mtoFonte{Fonte: ${paraLaTeX(credito, escaparLaTeX, opcoes)}${/[.!?]$/u.test(credito) ? '' : '.'}}`;
  }
  if (perfil === 'tese-unifesp') return credito ? `\\mtoFonte{${paraLaTeX(credito, escaparLaTeX, opcoes)}}` : '';
  // ITA: a figura leva o crédito entre parênteses na própria identificação
  // (`legendaHTML`, ramo tg-ita); a tabela, "Fonte:" no rodapé.
  if (ita(perfil) && tipo === 'tabela' && credito) return `\\mtoFonte{\\textbf{Fonte:} ${paraLaTeX(credito, escaparLaTeX, opcoes)}}`;
  return '';
}

/** A identificação vai acima (`true`) ou abaixo do conteúdo? */
export function identificacaoAcima(perfil: unknown, tipo: 'figura' | 'tabela'): boolean {
  return tipo === 'tabela' || perfil === 'tcc-unip';
}

/**
 * `\mtoIdentificacao` completo. `rotulo` é o "Figura~\thefigure" (o número
 * continua dinâmico no PDF); `titulo` já é LaTeX.
 */
export function identificacaoTeX({ perfil, bloco, tipo, rotulo, titulo, contador, gabarito = true }: {
  perfil: unknown;
  bloco: BlocoComum;
  tipo: 'figura' | 'tabela';
  rotulo: string;
  titulo: string;
  /** Contador LaTeX do número (o Quadro tem o seu, `mtQuadro`). */
  contador?: string;
  /** Versão do professor: a legenda com lacuna mostra a resposta. */
  gabarito?: boolean;
}): string {
  const credito = creditoDe(bloco);
  const opcoes = { gabarito };
  // TG/Tese ITA e Nuwell: "Figura 2.1 - título (crédito)", sem autocitar autoria própria.
  const comCredito = (ita(perfil) || perfil === 'nuwell-report') && tipo === 'figura' && credito && !ehFonteAutoriaPropria(credito)
    ? `${titulo} (${paraLaTeX(credito, escaparLaTeX, opcoes)})` : titulo;
  const lista = tipo === 'figura' ? 'lof' : 'lot';
  const numero = contador ?? (tipo === 'figura' ? 'figure' : 'table');
  return `\\mtoIdentificacao{${lista}}{${numero}}{${rotulo}}{${comCredito}}{${titulo}}`;
}
