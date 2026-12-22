import { mascararLatex, separarParagrafos, separarFrases, palavras, type Trecho } from './texto.mts';

export type TipoVicio = 'eco' | 'frase-longa' | 'paragrafo-muro' | 'primeira-pessoa';

export interface AchadoVicio {
  tipo: TipoVicio;
  inicio: number;
  fim: number;
  mensagem: string;
  /** eco: a palavra; primeira-pessoa: o trecho encontrado. */
  termo?: string;
  /** eco: offsets de cada ocorrência. */
  ocorrencias?: Array<{ inicio: number; fim: number }>;
  /** frase-longa / paragrafo-muro: contagem de palavras. */
  palavras?: number;
}

export interface OpcoesVicios {
  /** Perfil impessoal (ABNT): ativa a checagem de 1ª pessoa. */
  impessoal?: boolean;
  maxPalavrasFrase?: number;      // padrão 40
  maxPalavrasParagrafo?: number;  // padrão 200
  /** Tamanho da janela de frases vizinhas para o eco (padrão 3). */
  janelaEco?: number;
  /** Ocorrências mínimas na janela (padrão 3). */
  minEco?: number;
}

const STOP = new Set(('a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela pelos pelas para com sem sob sobre entre ate ate e ou mas nem que se como quando onde porque pois ' +
  'ao aos à às é são foi foram ser ter tem têm há mais menos muito muita muitos muitas também já não sim seu sua seus suas este esta estes estas esse essa esses essas isso isto aquele aquela ' +
  'cada outro outra outros outras mesmo mesma assim então porém contudo todavia entretanto ainda apenas podem pode deve devem sendo sido está estão tal tais pelo').split(/\s+/));

/** Radical simples para juntar singular/plural. */
function chave(p: string): string {
  const s = p.toLowerCase();
  return s.length > 4 && s.endsWith('s') ? s.slice(0, -1) : s;
}

const RE_1P = new RegExp(
  '(?<![\\p{L}])(?:eu|meu|minha|meus|minhas|comigo|mim|n[óo]s|nosso|nossa|nossos|nossas|conosco|' +
  'fiz|fizemos|realizei|realizamos|desenvolvi|desenvolvemos|propus|propusemos|analisei|analisamos|escolhi|escolhemos|' +
  'acredito|acreditamos|entendo|entendemos|percebi|percebemos|observei|observamos|considero|consideramos|verifiquei|verificamos)(?![\\p{L}])', 'giu');

export function analisarVicios(texto: string, opc: OpcoesVicios = {}): AchadoVicio[] {
  const maxF = opc.maxPalavrasFrase ?? 40;
  const maxP = opc.maxPalavrasParagrafo ?? 200;
  const janela = opc.janelaEco ?? 3;
  const minEco = opc.minEco ?? 3;
  const mascarado = mascararLatex(texto);
  const achados: AchadoVicio[] = [];

  for (const par of separarParagrafos(mascarado)) {
    const frases = separarFrases(par.texto, par.inicio);
    const nPar = palavras(par.texto).length;
    if (nPar > maxP) {
      achados.push({ tipo: 'paragrafo-muro', inicio: par.inicio, fim: par.fim, palavras: nPar,
        mensagem: `Parágrafo com ${nPar} palavras (limite ${maxP}); considere dividir.` });
    }
    for (const f of frases) {
      const n = palavras(f.texto).length;
      if (n > maxF) {
        achados.push({ tipo: 'frase-longa', inicio: f.inicio, fim: f.fim, palavras: n,
          mensagem: `Frase com ${n} palavras (limite ${maxF}); considere dividir.` });
      }
    }
    // Eco: palavra de conteúdo repetida minEco+ vezes numa janela de frases vizinhas.
    const porFrase: Array<Array<Trecho & { k: string }>> = frases.map((f) =>
      palavras(f.texto, f.inicio)
        .filter((p) => p.texto.length >= 4 && !STOP.has(p.texto.toLowerCase()) && !/^\d/.test(p.texto))
        .map((p) => ({ ...p, k: chave(p.texto) })));
    const vistos = new Set<string>();
    const w = Math.min(janela, frases.length);
    for (let i = 0; i + w <= frases.length; i++) {
      const grupos = new Map<string, Array<Trecho & { k: string }>>();
      for (const fr of porFrase.slice(i, i + w)) for (const p of fr) (grupos.get(p.k) ?? grupos.set(p.k, []).get(p.k)!).push(p);
      for (const [k, ocs] of grupos) {
        if (ocs.length < minEco) continue;
        const id = `${k}@${ocs[0].inicio}`;
        if (vistos.has(id)) continue;
        // evita repetir o mesmo eco em janela deslizante
        if (ocs.every((o) => vistos.has(`${k}#${o.inicio}`))) continue;
        ocs.forEach((o) => vistos.add(`${k}#${o.inicio}`));
        vistos.add(id);
        achados.push({ tipo: 'eco', termo: ocs[0].texto.toLowerCase(), inicio: ocs[0].inicio, fim: ocs[ocs.length - 1].fim,
          ocorrencias: ocs.map((o) => ({ inicio: o.inicio, fim: o.fim })),
          mensagem: `"${ocs[0].texto.toLowerCase()}" aparece ${ocs.length} vezes em frases vizinhas.` });
      }
    }
  }

  if (opc.impessoal) {
    for (const m of mascarado.matchAll(RE_1P)) {
      achados.push({ tipo: 'primeira-pessoa', termo: m[0], inicio: m.index!, fim: m.index! + m[0].length,
        mensagem: `"${m[0]}": 1ª pessoa; prefira a forma impessoal.` });
    }
  }
  return achados.sort((a, b) => a.inicio - b.inicio || a.fim - b.fim);
}

/**
 * Perfil que pede texto impessoal: trabalhos acadêmicos/institucionais em
 * português (ITA, UNIP, UNIFESP, USP, FAPESP). Fora: pôster, perfis do grupo
 * "Autoral" (artbook, página limpa, Nuwell) e versões em inglês (`-en`), pois a
 * lista de 1ª pessoa é do português.
 */
export function perfilEhImpessoal(perfil?: { familia?: string; grupo?: string; id?: string } | null): boolean {
  if (!perfil || perfil.familia === 'poster') return false;
  const id = perfil.id ?? '';
  if (/-en$/i.test(id) || /^(artbook|pagina-|nuwell|poster-)/i.test(id)) return false;
  if (/^autoral$/i.test((perfil.grupo ?? '').trim())) return false;
  return /^(tg-ita|tese-ita|tcc-unip|tese-unifesp|usp-|fapesp-)/i.test(id)
    || /^(ita|unip|unifesp|usp|fapesp)$/i.test((perfil.grupo ?? '').trim());
}
