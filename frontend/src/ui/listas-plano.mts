// filepath: web/src/ui/listas-plano.mts
// ============================================================================
// O PLANO DA ÁRVORE DA LISTA — o núcleo PURO do arrasto.
//
// A lista de blocos da barra é uma árvore feita de DOM (páginas, capítulos,
// seções, pranchas e células). Quando o autor SOLTA um arrasto, é essa árvore
// que diz o novo documento. Aqui essa tradução é pura: entra a árvore como
// DADOS (ids de blocos, linhas e a hierarquia de cada sublista) e saem os
// blocos reordenados. Nada lê `document`, `state` ou eventos.
//
// Quem chama monta a árvore (ver `coletarArvore` em `ui/listas.ts`) e decide o
// que fazer com o plano: a prévia desenha e joga fora; soltar grava de uma vez.
//
// A ordem das passagens importa e é a mesma do comportamento antigo:
//   1) célula que ficou no FLUXO vira bloco(s) (figura e/ou programa);
//   2) cada sublista de prancha refaz as linhas dela na ordem do DOM;
//   3) a ordem do livro é o fluxo, com as referências no fim.
// A fotografia das linhas é tirada ANTES de tudo para uma linha que muda de
// prancha não se perder no caminho.
// ============================================================================

import { TIPO_BLOCO } from '../constants.ts';
import {
  blocosDaLinha, linhaDoBloco, linhasComFigura, modeloParaFiguras, tipoDaLinha,
  type LinhaPrancha,
} from '../blocks/prancha.mts';

/** O destino pós-textual que um bloco declara nos próprios dados. */
export interface PosTextualDoBloco {
  id?: string;
  campo?: string;
  grupo?: string;
  letra?: string;
  tipoElemento?: string;
  marcador?: boolean;
}

/** Os dados de um bloco, com os campos que a lista lê. */
export interface DadosDaLista {
  linhas?: LinhaPrancha[];
  modelo?: unknown;
  chave?: unknown;
  temApendice?: unknown;
  temAnexo?: unknown;
  _posTextual?: PosTextualDoBloco | null;
  [campo: string]: unknown;
}

/** O bloco como a lista o vê (o `state.js` ainda é JS). */
export interface BlocoDaLista {
  id: string;
  tipo: string;
  dados: DadosDaLista;
}

/** A célula escolhida no painel (prancha + linha + tipo). */
export interface CelulaEscolhida {
  id: string;
  linha: string;
  tipo: string | null;
}

/** O plano do arrasto: o documento que a árvore representa agora. */
export interface PlanoDaArvore {
  blocks: BlocoDaLista[];
  celula: CelulaEscolhida | null;
  selecao: string | null;
  seguir: string | null;
}

/** O item que estava na mão do autor, já reduzido a dados. */
export interface ArrastadoDaArvore {
  /** `li[data-id]` do bloco, quando o arrasto é de um bloco. */
  id?: string | null;
  /** `li[data-linha]` da célula, quando o arrasto é de uma linha. */
  linha?: string | null;
  /** Prancha dona (`.prancha-filhos[data-dona]`), quando a linha mora nela. */
  dona?: string | null;
}

/** Um item da lista do fluxo: bloco do livro ou célula que ficou fora da prancha. */
export type ItemDaArvore = { id: string } | { linha: string };

/** Uma sublista `.prancha-filhos`: a dona e os itens na ordem do DOM. */
export interface PranchaDaArvore {
  dona: string;
  itens: Array<{ id: string } | { linha: string }>;
}

/** Um grupo pós-textual: o destino declarado e os ids que ele contém. */
export interface GrupoPosTextualDaArvore {
  destino: PosTextualDoBloco;
  ids: string[];
}

/** A árvore da lista como dados, sem um único HTMLElement. */
export interface ArvoreDaLista {
  /** `li[data-id]` e `li[data-linha]` do fluxo, em ordem (sem as pranchas). */
  fluxo: ItemDaArvore[];
  /** As sublistas das pranchas, na ordem em que aparecem. */
  pranchas: PranchaDaArvore[];
  /** Ids da lista de referências, na ordem. */
  referencias: string[];
  /** Grupos `.pagina-grupo[data-pos-textual-campo]` e os ids de cada um. */
  gruposPosTextuais: GrupoPosTextualDaArvore[];
  /** Ids dos grupos que NÃO são pós-textuais (limpam `_posTextual`). */
  gruposDoFluxo: string[][];
}

export interface OpcoesDoPlano {
  /** O documento atual; o plano trabalha numa cópia e não o muta. */
  blocos: BlocoDaLista[];
  arvore: ArvoreDaLista;
  /** Seleção de partida; um bloco novo vira a seleção final. */
  selecao: string | null;
  /** Gerador de ids para os blocos que nascem de células soltas no fluxo. */
  novosIds: () => string;
  /** O que está na mão do autor (para a folha seguir o lugar certo). */
  arrastado?: ArrastadoDaArvore | null;
}

/**
 * Traduz a árvore num documento — SEM tocar no estado.
 *
 * O plano é calculado sobre uma CÓPIA do documento: é isso que permite a
 * prévia (quem arrasta desenha os blocos do plano e o joga fora) e o commit
 * (quem solta grava o mesmo plano).
 */
export function planejarArvore({
  blocos: blocosDeEntrada, arvore, selecao: selecaoInicial, novosIds, arrastado = null,
}: OpcoesDoPlano): PlanoDaArvore {
  const blocos: BlocoDaLista[] = blocosDeEntrada.map((b) => ({
    ...b,
    dados: b.tipo === TIPO_BLOCO.PRANCHA ? structuredClone(b.dados) : { ...b.dados },
  }));
  const porId = new Map<string, BlocoDaLista>(blocos.map((b) => [b.id, b]));
  let celula: CelulaEscolhida | null = null;
  let selecao = selecaoInicial;
  const linhasDoDocumento = new Map<string, LinhaPrancha>();
  for (const b of blocos) {
    for (const linha of b.dados?.linhas || []) {
      if (linha.id) linhasDoDocumento.set(linha.id, linha);
    }
  }

  // 1) Uma célula que ficou no FLUXO vira bloco (uma linha "figura e código"
  //    vira dois, na ordem: a figura e depois o programa). Ela entra no FIM e
  //    a passagem 3 a coloca no lugar certo — é o que o arrasto sempre fez.
  const novosPorLinha = new Map<string, string[]>();
  for (const item of arvore.fluxo) {
    if (!('linha' in item)) continue;
    const linha = linhasDoDocumento.get(item.linha);
    const conversao = linha ? blocosDaLinha(linha) : [];
    const ids = conversao.map((conv) => {
      const id = novosIds();
      // `blocosDaLinha` só devolve conversão de célula com figura ou código.
      const novoBloco: BlocoDaLista = { id, tipo: conv!.tipo, dados: conv!.dados as DadosDaLista };
      blocos.push(novoBloco);
      porId.set(id, novoBloco);
      selecao = id;      // o bloco novo nasce selecionado, como no `insertBlockAt`
      return id;
    });
    if (ids.length) novosPorLinha.set(item.linha, ids);
  }

  // 2) Cada sublista de prancha refaz as linhas dela na ordem do DOM — é o que
  //    reordena as células, muda uma de prancha e recebe o bloco que virou
  //    célula. As linhas que não estão em nenhuma sublista ficam de fora.
  for (const { dona, itens } of arvore.pranchas) {
    const novas: LinhaPrancha[] = [];
    for (const item of itens) {
      if ('linha' in item) {
        const linha = linhasDoDocumento.get(item.linha);
        if (linha) novas.push(linha);
        continue;
      }
      const i = blocos.findIndex((b) => b.id === item.id);
      if (i < 0) continue;
      const bloco = blocos[i];
      const linha = linhaDoBloco(bloco);
      if (!linha) continue;
      blocos.splice(i, 1);
      porId.delete(bloco.id);
      if (selecao === bloco.id) selecao = blocos[Math.min(i, blocos.length - 1)]?.id ?? null;
      novas.push(linha);
      celula = { id: dona, linha: linha.id!, tipo: tipoDaLinha(linha) };
    }
    const prancha = porId.get(dona);
    if (!prancha) continue;
    prancha.dados.linhas = novas;
    subirEscada(prancha);
  }

  // 3) A ordem do livro são os DOIS grupos: o fluxo na ordem da lista, e as
  //    referências depois (elas não caem no meio do texto).
  const idsDaOrdem: string[] = [];
  // Elementos pré-textuais ficam fora da sequência reordenável de conteúdo.
  const tiposDaSequencia: string[] = [
    TIPO_BLOCO.PRETEXTUAIS_ITA, TIPO_BLOCO.PRETEXTUAIS_UNIP, TIPO_BLOCO.PRETEXTUAIS_UNIFESP,
    TIPO_BLOCO.PRETEXTUAIS_USP_IFSC, TIPO_BLOCO.PRETEXTUAIS_FAPESP,
  ];
  for (const b of blocosDeEntrada) {
    if (tiposDaSequencia.includes(b.tipo)) idsDaOrdem.push(b.id);
  }
  for (const item of arvore.fluxo) {
    if ('linha' in item) idsDaOrdem.push(...(novosPorLinha.get(item.linha) || []));
    else idsDaOrdem.push(item.id);
  }
  for (const id of arvore.referencias) idsDaOrdem.push(id);
  const blocksOrdenados = reordenarLocal(blocos, idsDaOrdem);

  // Destino pós-textual de cada bloco: quem está num grupo pós-textual recebe o
  // destino do grupo; quem está num grupo comum perde o destino antigo.
  const temPosTextual = arvore.gruposPosTextuais.length > 0
    || blocksOrdenados.some((b) => b.dados?._posTextual);
  if (temPosTextual) {
    const posTextualIds = new Set<string>();
    for (const grupo of arvore.gruposPosTextuais) {
      for (const id of grupo.ids) {
        if (!id) continue;
        posTextualIds.add(id);
        const bloco = porId.get(id);
        if (!bloco) continue;
        bloco.dados._posTextual = {
          id: grupo.destino.id,
          campo: grupo.destino.campo,
          grupo: grupo.destino.grupo,
          letra: grupo.destino.letra,
          tipoElemento: grupo.destino.tipoElemento,
        };
      }
    }
    for (const ids of arvore.gruposDoFluxo) {
      for (const id of ids) {
        if (!id || posTextualIds.has(id)) continue;
        const bloco = porId.get(id);
        if (bloco?.dados?._posTextual) delete bloco.dados._posTextual;
      }
    }
  }
  return {
    blocks: blocksOrdenados,
    celula,
    selecao,
    seguir: idSeguido(arrastado, novosPorLinha),
  };
}

/**
 * O bloco que a FOLHA deve acompanhar no desenho da prévia — o que está na mão
 * do autor, já convertido para o documento do plano.
 *
 * A linha que ficou no fluxo vira bloco(s) com ids NOVOS: é o primeiro deles
 * (a figura, quando a linha é "figura e código"). A que entrou numa prancha
 * perdeu o id de bloco do fluxo — quem se acompanha é a PRANCHA que a recebeu,
 * que é onde ela vai aparecer. Sem isto a vista ficava parada na página de onde
 * o bloco saiu.
 */
export function idSeguido(
  arrastado: ArrastadoDaArvore | null | undefined,
  novosPorLinha: Map<string, string[]>,
): string | null {
  if (!arrastado) return null;
  if (arrastado.dona) return arrastado.dona;
  if (arrastado.linha) return novosPorLinha.get(arrastado.linha)?.[0] ?? null;
  return arrastado.id || null;
}

/** Reordena blocos pelos ids, como o `st.reordenar` (o que não está na lista vai ao fim). */
export function reordenarLocal(blocos: BlocoDaLista[], ids: string[]): BlocoDaLista[] {
  const restantes = new Map(blocos.map((b) => [b.id, b]));
  const novo: BlocoDaLista[] = [];
  for (const id of ids) {
    const b = restantes.get(id);
    if (b) { novo.push(b); restantes.delete(id); }
  }
  for (const b of restantes.values()) novo.push(b);
  return novo;
}

/**
 * Sobe a escada de mosaicos quando a prancha passou a ter mais figuras do que
 * o modelo atual desenha (ver `modeloParaFiguras` em blocks/prancha.mts).
 *
 * Recebe o BLOCO, não o id: quem chama é o plano, que trabalha numa cópia — e
 * é a cópia que precisa subir a escada antes de virar documento.
 */
export function subirEscada(prancha: BlocoDaLista | undefined): void {
  if (!prancha) return;
  const modelo = modeloParaFiguras(linhasComFigura(prancha.dados).length, prancha.dados.modelo);
  if (modelo !== prancha.dados.modelo) prancha.dados.modelo = modelo;
}
