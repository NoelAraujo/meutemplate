// Tipos mínimos do bundle vendor/cola/cola.mjs (yjs + y-webrtc + y-indexeddb).
// Só cobre a superfície usada pelo editor — não é um porte dos .d.ts do yjs.
// O namespace `Y` permite usar `Y.Doc`/`Y.UndoManager` como valor E como tipo,
// que é como o app escreve as posições relativas e o desfazer colaborativo.

declare namespace Y {
  class Doc {
    store: { clients: globalThis.Map<number, unknown[]> };
    clientID: number;
    getMap<T = unknown>(nome: string): Map<T>;
    getArray<T = unknown>(nome: string): Array<T>;
    getText(nome: string): Text;
    transact(fn: () => void, origem?: unknown): void;
    on(evento: 'update' | 'destroy' | string, cb: (...args: any[]) => void): void;
    off(evento: string, cb: (...args: any[]) => void): void;
    destroy(): void;
  }

  class Map<T = unknown> {
    constructor(entradas?: Iterable<readonly [string, unknown]>);
    size: number;
    get(chave: string): T | undefined;
    set(chave: string, valor: T): T;
    has(chave: string): boolean;
    delete(chave: string): void;
    keys(): IterableIterator<string>;
    values(): IterableIterator<T>;
    entries(): IterableIterator<[string, T]>;
    forEach(cb: (valor: T, chave: string, mapa: Map<T>) => void): void;
    observe(cb: (evento: unknown, transacao: unknown) => void): void;
    unobserve(cb: (evento: unknown, transacao: unknown) => void): void;
    toJSON(): Record<string, T>;
  }

  class Array<T = unknown> {
    length: number;
    insert(indice: number, itens: T[]): void;
    delete(indice: number, tamanho: number): void;
    push(itens: T[]): void;
    toArray(): T[];
    toJSON(): T[];
    get(indice: number): T;
    observe(cb: (evento: unknown, transacao: unknown) => void): void;
    unobserve(cb: (evento: unknown, transacao: unknown) => void): void;
    [Symbol.iterator](): IterableIterator<T>;
  }

  class Text {
    constructor(conteudo?: string);
    length: number;
    doc: Doc | null;
    insert(indice: number, conteudo: string, atributos?: Record<string, unknown>): void;
    delete(indice: number, tamanho: number): void;
    toString(): string;
    toJSON(): string;
    toDelta(): unknown[];
    observe(cb: (evento: unknown, transacao: unknown) => void): void;
    unobserve(cb: (evento: unknown, transacao: unknown) => void): void;
  }

  type AbstractType = Map<unknown> | Text;

  class UndoManager {
    constructor(escopo: AbstractType | AbstractType[], opcoes?: {
      trackedOrigins?: Set<unknown>;
      captureTimeout?: number;
      deleteFilter?: (item: unknown) => boolean;
    });
    undo(): void;
    redo(): void;
    destroy(): void;
    /** Os botões Desfazer/Refazer da barra leem o tamanho das pilhas. */
    undoStack: unknown[];
    redoStack: unknown[];
    on(evento: 'stack-item-added' | 'stack-item-popped' | 'stack-cleared', fn: () => void): void;
  }

  interface AbsolutePosition {
    type: AbstractType;
    index: number;
  }

  function applyUpdate(doc: Doc, update: Uint8Array, origem?: unknown): void;
  function encodeStateAsUpdate(doc: Doc, vetorAlvo?: Uint8Array): Uint8Array;
  function encodeStateVector(doc: Doc): Uint8Array;
  /** Une N updates num só. Comutativo, associativo e idempotente. */
  function mergeUpdates(updates: Uint8Array[]): Uint8Array;
  function createRelativePositionFromTypeIndex(tipo: AbstractType, indice: number, assoc?: number): unknown;
  function encodeRelativePosition(posicao: unknown): Uint8Array;
  function decodeRelativePosition(bytes: Uint8Array): unknown;
  function createAbsolutePositionFromRelativePosition(posicao: unknown, doc: Doc): AbsolutePosition | null;
}

/** Aliases mantidos para quem importa os tipos do vendor por nome. */
export type ColaDoc = Y.Doc;
export type ColaMap<T = unknown> = Y.Map<T>;
export type ColaText = Y.Text;
export type ColaArray<T = unknown> = Y.Array<T>;

export { Y };

/** Runtime providers included by the same bundled module. Their detailed
 * event APIs are declared locally by the room lifecycle adapter. */
export const WebrtcProvider: new (
  topic: string,
  doc: ColaDoc,
  options?: unknown,
) => unknown;

export const IndexeddbPersistence: new (
  name: string,
  doc: ColaDoc,
) => unknown;
