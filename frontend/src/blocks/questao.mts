// filepath: web/src/blocks/questao.mts
// ============================================================================
// QUESTÃO — tipos de pergunta prontos para a folha de atividade (módulo puro).
//
// Um só bloco (`questao`) com cinco FORMAS: múltipla escolha, verdadeiro ou
// falso, ligar colunas, banco de palavras e ordenar passos. O autor escreve os
// itens em linhas simples; aqui se decide a ordem em que aparecem e qual é o
// gabarito DESSA ordem — a versão B de uma prova embaralha as alternativas, e o
// gabarito dela tem de acompanhar. O DOM e o `.tex` só desenham o que sai daqui.
// ============================================================================

import { embaralharComSemente, sementeDaVersao, versaoEmbaralha } from './folha-atividade.mts';

export const FORMAS_QUESTAO = [
  { id: 'multipla', rotulo: 'Múltipla escolha', dica: 'Uma alternativa por linha; o gabarito é a letra (ex.: B).' },
  { id: 'vf', rotulo: 'Verdadeiro ou falso', dica: 'Uma afirmação por linha; o gabarito é V ou F por afirmação (ex.: V F V).' },
  { id: 'ligar', rotulo: 'Ligar colunas', dica: 'Uma ligação por linha, no formato “esquerda = direita”.' },
  { id: 'banco', rotulo: 'Banco de palavras', dica: 'Uma palavra por linha; use as lacunas {{palavra}} no texto da atividade.' },
  { id: 'ordenar', rotulo: 'Ordenar passos', dica: 'Os passos na ordem CORRETA, um por linha; a folha os embaralha.' },
] as const;

export type FormaQuestao = (typeof FORMAS_QUESTAO)[number]['id'];

/** No máximo 12 itens por questão: cabe numa folha e as letras ficam A–L. */
export const MAX_ITENS_QUESTAO = 12;

export function formaDaQuestao(valor: unknown): FormaQuestao {
  return FORMAS_QUESTAO.some((f) => f.id === valor) ? valor as FormaQuestao : 'multipla';
}

/** As linhas do campo `itens`: sem vazias, aparadas, no máximo 12. */
export function itensDaQuestao(texto: unknown): string[] {
  return String(texto ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, MAX_ITENS_QUESTAO);
}

const LETRAS = 'ABCDEFGHIJKL';
const letraMaiuscula = (i: number): string => LETRAS[i] ?? String(i + 1);
const letraMinuscula = (i: number): string => letraMaiuscula(i).toLowerCase();

export interface ItemMontado {
  texto: string;
  /** A marca ao lado: "A", "B"… (alternativas), "a", "b"… (coluna direita) ou número. */
  marca: string;
  /** O item é a resposta certa (só múltipla escolha e V/F). */
  correto?: boolean;
  /** Na ligação: o que está do outro lado. */
  par?: string;
}

export interface QuestaoMontada {
  forma: FormaQuestao;
  itens: ItemMontado[];
  /** Segunda coluna (ligar colunas). */
  direita: ItemMontado[];
  /** O gabarito na ORDEM EXIBIDA; vazio quando não há resposta definida. */
  gabarito: string;
}

export interface OpcoesDaQuestao {
  id?: string;
  folhaId?: unknown;
  versao?: unknown;
}

/** As letras de "B", "B, D" ou "bd" como índices (A = 0). */
export function indicesDeLetras(texto: unknown): number[] {
  const indices = new Set<number>();
  for (const letra of String(texto ?? '').toUpperCase()) {
    const i = LETRAS.indexOf(letra);
    if (i >= 0) indices.add(i);
  }
  return [...indices].sort((a, b) => a - b);
}

/** "V F V", "v,f,v" ou "VFV" como lista de booleanos. */
export function respostasDeVerdadeiroOuFalso(texto: unknown): boolean[] {
  return [...String(texto ?? '').toUpperCase()].filter((c) => c === 'V' || c === 'F').map((c) => c === 'V');
}

/**
 * A questão pronta para desenhar. A ordem exibida depende da VERSÃO da folha:
 * versão B/C embaralha alternativas e afirmações; ligar, banco e ordenar sempre
 * aparecem embaralhados (senão a resposta estaria na cara), e a versão só
 * muda a semente.
 */
export function montarQuestao(dados: Record<string, unknown> | undefined, opcoes: OpcoesDaQuestao = {}): QuestaoMontada {
  const forma = formaDaQuestao(dados?.forma);
  const linhas = itensDaQuestao(dados?.itens);
  const embaralha = versaoEmbaralha(opcoes.versao);
  const versaoDaSemente = embaralha ? opcoes.versao : '';
  const semente = (parte: string): string => sementeDaVersao(opcoes.folhaId, versaoDaSemente, `${parte}:${opcoes.id ?? ''}`);
  const vazio: QuestaoMontada = { forma, itens: [], direita: [], gabarito: '' };

  if (forma === 'multipla') {
    const certas = new Set(indicesDeLetras(dados?.resposta));
    const ordem = linhas.map((_, i) => i);
    const exibida = embaralha ? embaralharComSemente(ordem, semente('m')) : ordem;
    const itens = exibida.map((origem, posicao) => ({
      texto: linhas[origem], marca: letraMaiuscula(posicao), correto: certas.has(origem),
    }));
    const gabarito = itens.filter((i) => i.correto).map((i) => i.marca).join(', ');
    return { ...vazio, itens, gabarito };
  }

  if (forma === 'vf') {
    const respostas = respostasDeVerdadeiroOuFalso(dados?.resposta);
    const ordem = linhas.map((_, i) => i);
    const exibida = embaralha ? embaralharComSemente(ordem, semente('v')) : ordem;
    const itens = exibida.map((origem, posicao) => ({
      texto: linhas[origem], marca: String(posicao + 1), correto: respostas[origem] === true,
    }));
    const definida = respostas.length > 0;
    const gabarito = definida
      ? exibida.map((origem) => (respostas[origem] === undefined ? '?' : respostas[origem] ? 'V' : 'F')).join(', ') : '';
    return { ...vazio, itens, gabarito };
  }

  if (forma === 'ligar') {
    const pares = linhas.map((linha) => {
      const corte = linha.indexOf('=');
      return corte < 0 ? null : { esquerda: linha.slice(0, corte).trim(), direita: linha.slice(corte + 1).trim() };
    }).filter((p): p is { esquerda: string; direita: string } => !!p && !!p.esquerda && !!p.direita);
    const ordemEsquerda = embaralha ? embaralharComSemente(pares, semente('le')) : pares;
    const direitaSorteada = embaralharComSemente(pares, semente('ld'));
    const letraDoPar = new Map(direitaSorteada.map((p, i) => [p, letraMinuscula(i)] as const));
    const itens = ordemEsquerda.map((p, i) => ({ texto: p.esquerda, marca: String(i + 1), par: letraDoPar.get(p) }));
    const direita = direitaSorteada.map((p, i) => ({ texto: p.direita, marca: letraMinuscula(i) }));
    const gabarito = itens.map((i) => `${i.marca}-${i.par}`).join(', ');
    return { ...vazio, itens, direita, gabarito };
  }

  if (forma === 'banco') {
    const palavras = embaralharComSemente(linhas, semente('b'));
    return { ...vazio, itens: palavras.map((texto) => ({ texto, marca: '' })) };
  }

  // ordenar: a ordem CERTA é a do autor; a folha mostra uma troca dela.
  const ordem = linhas.map((_, i) => i);
  const exibida = embaralharComSemente(ordem, semente('o'));
  const itens = exibida.map((origem) => ({ texto: linhas[origem], marca: '', correto: false }));
  const gabarito = exibida.map((origem) => String(origem + 1)).join(', ');
  return { ...vazio, itens, gabarito };
}

/** O rótulo do gabarito, como a folha do professor o imprime. */
export function textoDoGabaritoDaQuestao(q: QuestaoMontada): string {
  if (!q.gabarito) return '';
  if (q.forma === 'multipla') return `Resposta: ${q.gabarito}`;
  if (q.forma === 'vf') return `Gabarito: ${q.gabarito}`;
  if (q.forma === 'ligar') return `Ligações: ${q.gabarito}`;
  if (q.forma === 'ordenar') return `Ordem certa: ${q.gabarito}`;
  return '';
}

/** O que cada atalho do menu "+ Adicionar aqui" cria. */
export const MODELOS_DE_QUESTAO: ReadonlyArray<{ forma: FormaQuestao; rotulo: string; dados: Record<string, string> }> = Object.freeze<Array<{ forma: FormaQuestao; rotulo: string; dados: Record<string, string> }>>([
  { forma: 'multipla', rotulo: 'Múltipla escolha', dados: {
    forma: 'multipla', enunciado: 'Qual alternativa está correta?', resposta: 'A',
    itens: 'Primeira alternativa\nSegunda alternativa\nTerceira alternativa\nQuarta alternativa' } },
  { forma: 'vf', rotulo: 'Verdadeiro ou falso', dados: {
    forma: 'vf', enunciado: 'Marque V (verdadeiro) ou F (falso).', resposta: 'V F V',
    itens: 'Primeira afirmação\nSegunda afirmação\nTerceira afirmação' } },
  { forma: 'ligar', rotulo: 'Ligar colunas', dados: {
    forma: 'ligar', enunciado: 'Ligue cada item da esquerda ao seu par.',
    itens: 'Sol = Estrela\nLua = Satélite\nTerra = Planeta' } },
  { forma: 'banco', rotulo: 'Banco de palavras', dados: {
    forma: 'banco', enunciado: 'Complete o texto com as palavras do quadro.',
    itens: 'evapora\ncondensa\nprecipita' } },
  { forma: 'ordenar', rotulo: 'Ordenar passos', dados: {
    forma: 'ordenar', enunciado: 'Numere os passos na ordem correta.',
    itens: 'Primeiro passo\nSegundo passo\nTerceiro passo' } },
]);
