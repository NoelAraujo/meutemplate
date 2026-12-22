import { mascararLatex, separarParagrafos, contarPalavras } from './texto.mts';

export interface AchadoCitacaoLonga {
  /** Offsets da citação, incluindo as aspas. */
  inicio: number;
  fim: number;
  /** Texto entre as aspas. */
  texto: string;
  palavras: number;
}

export interface OpcoesCitacaoLonga {
  /** > 3 linhas ≈ 40 palavras (padrão). */
  maxPalavras?: number;
  /** Alternativa/adicional: limite de caracteres (padrão 250). */
  maxCaracteres?: number;
}

const RE_ASPAS = /"([^"\n]+(?:\n(?!\s*\n)[^"\n]*)*)"|“([^”]+)”|«([^»]+)»/g;

export function detectarCitacoesLongas(texto: string, opc: OpcoesCitacaoLonga = {}): AchadoCitacaoLonga[] {
  const maxP = opc.maxPalavras ?? 40;
  const maxC = opc.maxCaracteres ?? 250;
  const out: AchadoCitacaoLonga[] = [];
  for (const par of separarParagrafos(texto)) {
    // aspas dentro de $…$ ou \cmd{} não contam
    const mas = mascararLatex(par.texto);
    const re = new RegExp(RE_ASPAS.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(mas))) {
      const ini = par.inicio + m.index;
      const fim = ini + m[0].length;
      const interno = texto.slice(ini + 1, fim - 1);
      const n = contarPalavras(mascararLatex(interno));
      if (n > maxP || interno.length > maxC) out.push({ inicio: ini, fim, texto: interno.trim(), palavras: n });
    }
  }
  return out;
}

export interface BlocoCitacao { tipo: 'citacao'; dados: { texto: string; autor: string } }
export interface ConversaoCitacao {
  /** Parágrafo sem a citação (antes + depois, já limpo). */
  restante: string;
  antes: string;
  depois: string;
  bloco: BlocoCitacao;
}

const RE_AUTORIA = /^\s*(\([^()]*\d{4}[^()]*\)|\\cite[a-z]*(?:\[[^\]]*\])*\{[^}]*\})/;

/**
 * Converte a citação `achado` do `paragrafo` (texto completo e offsets do mesmo
 * texto) em bloco recuado. A autoria logo após a citação — "(SILVA, 2024)" ou
 * \cite{…} — vira o campo `autor`.
 */
export function converterEmBlocoCitacao(texto: string, achado: Pick<AchadoCitacaoLonga, 'inicio' | 'fim'>): ConversaoCitacao {
  const interno = texto.slice(achado.inicio + 1, achado.fim - 1).replace(/\s*\n\s*/g, ' ').trim();
  const antes = texto.slice(0, achado.inicio);
  let fimCit = achado.fim;
  const resto = texto.slice(fimCit);
  const am = resto.match(RE_AUTORIA);
  let autor = '';
  if (am) { autor = am[1].trim(); fimCit += am[0].length; }
  const depois = texto.slice(fimCit);
  // só o parágrafo da citação entra no resultado
  const iniPar = antes.lastIndexOf('\n\n') < 0 ? 0 : antes.lastIndexOf('\n\n') + 2;
  const fimParRel = depois.search(/\n\s*\n/);
  const parAntes = antes.slice(iniPar);
  const parDepois = fimParRel < 0 ? depois : depois.slice(0, fimParRel);
  const a1 = parAntes.trim().replace(/:$/, '');
  const d1 = parDepois.trim().replace(/^[.,;]\s*/, '');
  const restante = [a1, d1].filter(Boolean).join(' ');
  return { restante, antes: parAntes, depois: parDepois, bloco: { tipo: 'citacao', dados: { texto: interno, autor } } };
}
