// Parte pura das ações da folha: duplicar, guardar como modelo e gerar o
// gabarito. O DOM (menu, prompt, redesenho) fica em `acoes-folha.ts`.
import { COLUNA, TIPO_BLOCO } from '../constants.ts';
import {
  conteudoDepoisDaFolha, modeloDaFolha, ordemDeExibicaoDaFolha, type BlocoComFolha,
} from '../blocks/folha-atividade.mts';
import { montarQuestao } from '../blocks/questao.mts';

export interface BlocoDeFolha extends BlocoComFolha {
  id: string;
  tipo: string;
  dados: Record<string, unknown>;
  coluna?: string;
}

type NovoId = () => string;

/** A folha, o fim do conteúdo dela e os blocos de conteúdo. */
export function faixaDaFolha(blocos: readonly BlocoDeFolha[], folhaId: string | null | undefined) {
  const indice = blocos.findIndex((b) => b.id === folhaId && b.tipo === TIPO_BLOCO.FOLHA);
  if (indice < 0) return null;
  const { fim, blocos: conteudo } = conteudoDepoisDaFolha(blocos, indice);
  return { indice, fim, folha: blocos[indice], conteudo };
}

/** O título sem a marcação inline (`**negrito**`, `{{lacuna}}`, `$x$`). */
const textoSimples = (texto: string): string =>
  texto.replace(/\{\{([^{}|\n]+)[^{}\n]*\}\}/g, '$1').replace(/[*_`$]/g, '').replace(/\s+/g, ' ').trim();

const copiar = <T,>(valor: T): T => JSON.parse(JSON.stringify(valor)) as T;

/** Cópia dos blocos com ids novos. */
function clonarComIdsNovos(lista: readonly BlocoDeFolha[], novoId: NovoId): BlocoDeFolha[] {
  return lista.map((b) => ({ ...copiar(b), id: novoId() }));
}

/** Duplica a folha e o conteúdo dela, logo DEPOIS do conteúdo. */
export function duplicarFolha(blocos: readonly BlocoDeFolha[], folhaId: string, novoId: NovoId) {
  const faixa = faixaDaFolha(blocos, folhaId);
  if (!faixa) return null;
  const copia = clonarComIdsNovos([faixa.folha, ...faixa.conteudo], novoId);
  return {
    blocos: [...blocos.slice(0, faixa.fim), ...copia, ...blocos.slice(faixa.fim)],
    novaFolhaId: copia[0].id,
  };
}

// --- modelos que o professor guarda -----------------------------------------

export const CHAVE_MODELOS_SALVOS = 'artbook-modelos-folha-v1';
export const MAX_MODELOS_SALVOS = 30;

export interface ModeloSalvo {
  id: string;
  nome: string;
  criadoEm: number;
  /** Folha + conteúdo, sem ids (cada inserção ganha ids novos). */
  blocos: Array<{ tipo: string; dados: Record<string, unknown>; coluna?: string }>;
}

/** O nome do modelo: aparado, sem quebra de linha e com até 60 letras. */
export function nomeDoModelo(bruto: unknown, reserva = 'Modelo sem nome'): string {
  const nome = String(bruto ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return nome || reserva;
}

/** Lê a lista guardada; qualquer coisa fora do formato é descartada. */
export function lerModelosSalvos(texto: string | null | undefined): ModeloSalvo[] {
  if (!texto) return [];
  let bruto: unknown;
  try { bruto = JSON.parse(texto); } catch { return []; }
  if (!Array.isArray(bruto)) return [];
  const modelos: ModeloSalvo[] = [];
  for (const m of bruto) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !Array.isArray(m.blocos)) continue;
    const blocos = m.blocos.filter((b: { tipo?: unknown; dados?: unknown }) =>
      typeof b?.tipo === 'string' && b.dados && typeof b.dados === 'object');
    if (blocos[0]?.tipo !== TIPO_BLOCO.FOLHA) continue;
    modelos.push({ id: m.id, nome: nomeDoModelo(m.nome), criadoEm: Number(m.criadoEm) || 0, blocos });
  }
  return modelos.slice(0, MAX_MODELOS_SALVOS);
}

/** O modelo novo no começo da lista; passando do limite, o mais antigo sai. */
export function guardarModelo(
  atuais: readonly ModeloSalvo[], blocos: readonly BlocoDeFolha[], folhaId: string, nome: string,
  novoId: NovoId, agora = Date.now(),
): ModeloSalvo[] | null {
  const faixa = faixaDaFolha(blocos, folhaId);
  if (!faixa) return null;
  const modelo: ModeloSalvo = {
    id: novoId(), nome: nomeDoModelo(nome), criadoEm: agora,
    blocos: [faixa.folha, ...faixa.conteudo].map((b) => ({
      tipo: b.tipo, dados: copiar(b.dados), ...(b.coluna ? { coluna: b.coluna } : {}),
    })),
  };
  return [modelo, ...atuais].slice(0, MAX_MODELOS_SALVOS);
}

export const removerModelo = (atuais: readonly ModeloSalvo[], id: string): ModeloSalvo[] =>
  atuais.filter((m) => m.id !== id);

/** Insere o modelo salvo logo depois do conteúdo da folha em `depoisDaFolhaId` (ou no fim). */
export function inserirModeloSalvo(
  blocos: readonly BlocoDeFolha[], modelo: ModeloSalvo, depoisDaFolhaId: string | null, novoId: NovoId,
) {
  const faixa = depoisDaFolhaId ? faixaDaFolha(blocos, depoisDaFolhaId) : null;
  const posicao = faixa ? faixa.fim : blocos.length;
  const novos: BlocoDeFolha[] = modelo.blocos.map((b) => ({
    id: novoId(), tipo: b.tipo, dados: copiar(b.dados), coluna: b.coluna ?? COLUNA.TEXTO,
  }));
  return { blocos: [...blocos.slice(0, posicao), ...novos, ...blocos.slice(posicao)], novaFolhaId: novos[0].id };
}

// --- gabarito -----------------------------------------------------------------

export interface LinhaDeGabarito {
  rotulo: string;
  respostas: string[];
}

/** As palavras das lacunas `{{palavra}}` de um texto, na ordem. */
export function palavrasDasLacunas(texto: string): string[] {
  const achadas: string[] = [];
  for (const m of texto.matchAll(/\{\{([^{}\n]+?)\}\}/g)) {
    const palavra = m[1].split('|')[0].trim();
    if (palavra) achadas.push(palavra);
  }
  return achadas;
}

/**
 * O que o professor confere, por questão e na ORDEM EM QUE A VERSÃO MOSTRA:
 * gabarito das questões prontas, resposta dos espaços e palavras das lacunas.
 * As lacunas e os espaços sem título vão para "Questão N".
 */
export function linhasDoGabarito(blocos: readonly BlocoDeFolha[], folhaId: string): LinhaDeGabarito[] {
  const faixa = faixaDaFolha(blocos, folhaId);
  if (!faixa) return [];
  const modelo = modeloDaFolha(faixa.folha.dados.modelo);
  const versao = faixa.folha.dados.versao;
  const exibidos = ordemDeExibicaoDaFolha(faixa.conteudo, modelo, faixa.folha.id, versao);
  const linhas: LinhaDeGabarito[] = [];
  let atual: LinhaDeGabarito | null = null;
  let titulos = 0;
  let avulsas = 0;
  for (const b of exibidos as BlocoDeFolha[]) {
    if (b.tipo === TIPO_BLOCO.EXERCICIO_TITULO) {
      titulos += 1;
      atual = { rotulo: `${String(titulos).padStart(2, '0')} / ${textoSimples(String(b.dados.titulo ?? '')).trim()}`.replace(/ \/ $/, ''), respostas: [] };
      linhas.push(atual);
      continue;
    }
    const respostas: string[] = [];
    if (b.tipo === TIPO_BLOCO.QUESTAO) {
      const q = montarQuestao(b.dados, { id: b.id, folhaId: faixa.folha.id, versao });
      if (q.gabarito) respostas.push(q.gabarito);
    } else if (b.tipo === TIPO_BLOCO.ESPACO_RESPOSTA) {
      for (const campo of ['resposta', 'respostaLado']) {
        const texto = String(b.dados[campo] ?? '').trim();
        if (texto) respostas.push(texto.replace(/\s*\n+\s*/g, ' '));
      }
    }
    const lacunas = Object.entries(b.dados)
      .filter(([chave, valor]) => !chave.startsWith('_') && typeof valor === 'string')
      .flatMap(([, valor]) => palavrasDasLacunas(valor as string));
    if (lacunas.length) respostas.push(`lacunas: ${lacunas.join(', ')}`);
    if (!respostas.length) continue;
    if (!atual) { avulsas += 1; atual = { rotulo: `Questão ${avulsas}`, respostas: [] }; linhas.push(atual); }
    atual.respostas.push(...respostas);
  }
  return linhas.filter((l) => l.respostas.length);
}

/**
 * Os blocos da folha de gabarito: uma folha de largura total e uma lista com
 * uma linha por questão. Ficam marcados como `resolucao`, então SOMEM na
 * versão do aluno (a folha e a lista juntas, sem deixar a lista órfã).
 */
export function blocosDoGabarito(
  blocos: readonly BlocoDeFolha[], folhaId: string, novoId: NovoId,
): { blocos: BlocoDeFolha[]; novaFolhaId: string; linhas: LinhaDeGabarito[] } | null {
  const faixa = faixaDaFolha(blocos, folhaId);
  if (!faixa) return null;
  const linhas = linhasDoGabarito(blocos, folhaId);
  if (!linhas.length) return { blocos: [...blocos], novaFolhaId: '', linhas };
  const titulo = textoSimples(String(faixa.folha.dados.titulo ?? '')).trim();
  const versao = String(faixa.folha.dados.versao ?? '').trim();
  const folha: BlocoDeFolha = {
    id: novoId(), tipo: TIPO_BLOCO.FOLHA, coluna: COLUNA.TEXTO,
    dados: {
      titulo: titulo ? `Gabarito: ${titulo}` : 'Gabarito',
      subtitulo: `Folha de correção do professor${versao ? ` · versão ${versao}` : ''}.`,
      modelo: 'caixas', papel: 'branco', densidade: 'normal', cabecalho: false, _papel: 'resolucao',
    },
  };
  const lista: BlocoDeFolha = {
    id: novoId(), tipo: TIPO_BLOCO.LISTA, coluna: COLUNA.TEXTO,
    dados: {
      itens: linhas.map((l) => `**${l.rotulo}** — ${l.respostas.join(' · ')}`).join('\n'),
      marcada: 'sim', _papel: 'resolucao',
    },
  };
  return {
    blocos: [...blocos.slice(0, faixa.fim), folha, lista, ...blocos.slice(faixa.fim)],
    novaFolhaId: folha.id, linhas,
  };
}
