// filepath: web/src/app/estado.ts
// ============================================================================
// O ESTADO COMPARTILHADO DO PONTO DE ENTRADA.
//
// O `app.ts` guardava tudo em `let` de módulo. Depois de dividi-lo, esses `let`
// precisavam de um dono comum — é este objeto. Ele é MUTÁVEL de propósito: cada
// módulo lê e escreve os campos que são seus, como antes, só que agora o dono
// aparece no call site (`estado.editor` em vez de `editor`).
//
// Regra: só entra aqui o que MAIS DE UM módulo toca. Estado de um módulo só
// continua dentro dele.
// ============================================================================

import type { PaginaFinal, Rotulo } from '../paginar.ts';
import type { MapaNotas, Nota, SelecaoLocal } from '../editar.ts';
import type { criarEditor } from '../editar.ts';
import type { criarModoSugerir } from '../ui/modo-sugerir.ts';
import type { criarEditorMatematico } from '../matematica.ts';
import type { criarInserterInline } from '../ui/inserter-inline.ts';
import type { criarPaleta } from '../ui/palette.ts';
import type { criarListasDeBlocos } from '../ui/listas.ts';
import type { criarInspetor } from '../ui/inspetor.ts';
import type { criarControleDeZoom } from '../ui/zoom.ts';
import type { criarCanalFiguras } from '../cola/figuras.ts';
import type { CodificadorWebp } from '../cola/compressao-figura.ts';
import type { entrarNaSala } from '../cola/sala.ts';
import { criarResolutorFigurasP2P } from '../cola/figuras-editor.mts';
import type { Y } from '../../vendor/cola/cola.mjs';

/** Uma célula (figura ou código) escolhida dentro de uma prancha. */
export interface CelulaPrancha { id: string; linha: string; tipo: 'figura' | 'codigo' }

/** Célula escolhida na TABELA (linha/coluna do modelo). */
export interface CelulaTabela { id: string | null; linha?: number; coluna?: number }

/** A sessão devolvida por `entrarNaSala` (cola/sala.ts). */
export type SessaoCola = Awaited<ReturnType<typeof entrarNaSala>>;

/** O que o app e a colaboração precisam saber da sala em curso. */
export interface SalaColaborativa {
  editavel: boolean;
  hidratada: boolean;
  copiaLocalPronta: boolean;
  criar: boolean;
  sessao: SessaoCola | null;
  aoUpdate: ((update: unknown, origem: string) => void) | null;
  aoAwareness?: () => void;
  convite?: string;
  limiteParticipantes?: number;
  canalFiguras?: ReturnType<typeof criarCanalFiguras>;
}

/** Diagnóstico do último cursor publicado no awareness (ferramenta de teste). */
export interface DiagnosticoCursorPublicacao {
  cursor: SelecaoLocal | null;
  editavel: boolean;
  motivo: string | null;
  tamanhoTexto?: number;
}

export const estado = {
  // --- O que a ÚLTIMA renderização decidiu e os painéis leem depois. ---
  tela: {
    numeros: new Map<string, string>(),
    /** número da nota -> { texto, id do bloco, campo, índice dentro do campo }. */
    notas: new Map<number, Nota>() as MapaNotas,
    /** etiqueta -> { tipo, nome, numero }: as etiquetas `\label{}` do documento. */
    rotulos: new Map<string, Rotulo>(),
    /** As páginas do último desenho completo: a lista de blocos agrupa por elas. */
    paginas: [] as PaginaFinal[],
  },

  /** Célula escolhida na tabela; os botões de estrutura atuam nessa posição. */
  celulaTabela: null as CelulaTabela | null,
  /** Célula escolhida dentro de uma prancha. */
  celulaPrancha: null as CelulaPrancha | null,
  /** Bloco que está piscando na folha: { id, ate } (ver `pintarPiscada`). */
  piscada: null as { id: string; ate: number } | null,

  // --- Widgets criados adiante, quando as funções de desenho já existem. ---
  editorMat: null as ReturnType<typeof criarEditorMatematico> | null,
  editor: null as ReturnType<typeof criarEditor> | null,
  modoSugerir: null as ReturnType<typeof criarModoSugerir> | null,
  fluxoRevisao: null as { alternar(abrir?: boolean): void; definirOrientador(ativo: boolean): void; atualizar(): void; destruir(): void } | null,
  inserterInline: null as ReturnType<typeof criarInserterInline> | null,
  paleta: null as ReturnType<typeof criarPaleta> | null,
  listas: null as ReturnType<typeof criarListasDeBlocos> | null,
  inspetorUI: null as ReturnType<typeof criarInspetor> | null,
  controleDeZoom: null as ReturnType<typeof criarControleDeZoom> | null,

  // --- Colaboração. ---
  salaColaborativa: null as SalaColaborativa | null,
  undoColaborativo: null as Y.UndoManager | null,
  atualizacoesTextoColaborativo: 0,
  identidadesTextoColaborativo: new WeakMap<object, number>(),
  proximaIdentidadeTexto: 1,
  diagnosticoCursorPublicacao: null as DiagnosticoCursorPublicacao | null,
  parametrosColaboracao: new URLSearchParams(location.search),
  conviteColaboracao: null as string | null,
  carregarCodecWebp: null as Promise<CodificadorWebp> | null,

  // --- Imagens: medidas já conhecidas nesta sessão. ---
  medidasPorImagem: new Map<string, { largura: number; altura: number }>(),
  /** O desenho já pediu um redesenho para aprender este `src`? (evita laço) */
  aprendizadosEmCurso: new Set<string>(),

  // --- Render. ---
  agendado: undefined as ReturnType<typeof setTimeout> | undefined,
  ultimoAvisoDePaginacao: '',

  /** Resolvedor de figuras P2P: troca `artbook-p2p:<hash>` pela URL local. */
  figurasP2P: criarResolutorFigurasP2P(),
};

estado.conviteColaboracao = estado.parametrosColaboracao.get('cola');
