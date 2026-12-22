// ============================================================================
// PRÉ-TEXTUAIS EM LaTeX — peças comuns aos perfis (`pretextuais-*-tex.mts`).
//
// A etapa separada do item 3 da auditoria (seção 4.3, passo 4): só o que era
// IDÊNTICO byte a byte entre os perfis mora aqui. Cada perfil continua com as
// folhas que são suas — `capa`, `folhaDeRosto`, `fichaCatalografica`,
// `folhaDeAprovacao`, `metadados`, `resumo`/`resumoEstruturado`, `listas` —
// porque os textos e as macros diferem de verdade (classe oficial × folha
// nossa). Onde a mesma peça só muda por opção explícita (vão, justificação e
// comentário do bloco de 82 mm; o título da folha), a opção é parâmetro aqui,
// para o TeX continuar o mesmo byte a byte.
// ============================================================================

import { paraLaTeX } from '../inline.ts';
import { normalizarAutores } from './pretextuais-ita.mts';

/** Os dados de pré-textuais, como o editor os guarda (campo livre por perfil). */
export interface DadosPretextuaisTex {
  [campo: string]: unknown;
}

/** Texto aparado; `null`/`undefined` viram string vazia. */
export function texto(valor: unknown): string {
  return valor == null ? '' : String(valor).trim();
}

/** Uma entrada por linha (listas de siglas/símbolos, palavras-chave, assuntos). */
export function linhas(valor: unknown): string[] {
  const bruto = Array.isArray(valor) ? valor.map(texto) : texto(valor).split(/\r?\n/u);
  return bruto.map((linha) => linha.trim()).filter(Boolean);
}

/** Autores normalizados (o mesmo `normalizarAutores` da folha do ITA). */
export function autoresDe(dados: DadosPretextuaisTex): string[] {
  return normalizarAutores(dados).map(texto).filter(Boolean);
}

/** Folha sem fólio — as pré-textuais que não são listas nem sumário. */
export const SEM_FOLIO = '\\thispagestyle{empty}\n';

/** Título centralizado em negrito a 6 mm do topo, depois do `\\thispagestyle`. */
export function tituloDeFolha(titulo: string): string {
  return SEM_FOLIO + `\\begin{center}{\\bfseries ${titulo}\\par}\\end{center}\n\\vspace{6mm}\n`;
}

/** Opções do bloco de 82 mm encostado à direita (natureza e orientação). */
export interface OpcoesBlocoDireita {
  /** Vão antes do bloco; padrão `1em`. */
  vao?: string;
  /** Justifica o texto (padrão) ou deixa à esquerda (`\\raggedright`). */
  justificado?: boolean;
  /** Comentário de origem da medida (`% CSS ...`), que vai no próprio TeX. */
  comentario: string;
}

/** O bloco de 82 mm encostado à direita, com o comentário de medida do perfil. */
export function blocoDireita(conteudo: string, opcoes: OpcoesBlocoDireita): string {
  const { vao = '1em', justificado = true, comentario } = opcoes;
  return `\\vspace{${vao}}\n`
    + '\\noindent\\hfill\n'
    + `\\begin{minipage}[t]{82mm}% ${comentario}\n`
    + `${justificado ? '\\justifying\n' : '\\raggedright\n'}`
    + `${conteudo}\n`
    + '\\end{minipage}\\par\n';
}

/** Errata (opcional): a mesma folha na UNIP e na UNIFESP. Vazia = não sai. */
export function folhaDeErrata(dados: DadosPretextuaisTex): string {
  if (!dados.temErrata || !texto(dados.errata)) return '';
  return tituloDeFolha('ERRATA')
    + `${paraLaTeX(texto(dados.errata))}\\par\n\\clearpage\n`;
}

/**
 * Dedicatória (ABNT NBR 14724): sem título, na parte inferior da folha e
 * alinhada à direita (metade direita da mancha, 80 mm). Os 5 mm abaixo deixam
 * o bloco a 25 mm da borda (a mancha já termina a 20 mm). Igual na UNIP e na UNIFESP.
 */
export function folhaDeDedicatoria(dados: DadosPretextuaisTex): string {
  return SEM_FOLIO + '\\vspace*{\\fill}\n\\begin{flushright}\n'
    + `\\begin{minipage}{80mm}\\raggedleft ${paraLaTeX(texto(dados.dedicatoria))}\\end{minipage}\\par\n`
    + '\\end{flushright}\n\\vspace*{5mm}\\clearpage\n';
}

/** Agradecimentos: título centralizado e o texto justificado (sem fólio). */
export function folhaDeAgradecimentos(dados: DadosPretextuaisTex): string {
  return tituloDeFolha('AGRADECIMENTOS')
    + `\\justifying ${paraLaTeX(texto(dados.agradecimentos))}\\par\n\\clearpage\n`;
}

/** Epígrafe (ABNT): no pé, à direita, como a dedicatória; autor opcional em redondo. */
export function folhaDeEpigrafe(dados: DadosPretextuaisTex): string {
  return SEM_FOLIO + '\\vspace*{\\fill}\n\\begin{flushright}\n'
    + `\\begin{minipage}{80mm}\\raggedleft ${paraLaTeX(texto(dados.epigrafe))}`
    + (texto(dados.autorEpigrafe) ? `\\\\[\\baselineskip]\\upshape ${paraLaTeX(texto(dados.autorEpigrafe))}` : '')
    + '\\end{minipage}\\par\n\\end{flushright}\n\\vspace*{5mm}\\clearpage\n';
}
