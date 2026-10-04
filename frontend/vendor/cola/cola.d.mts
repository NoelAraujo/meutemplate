/** Minimal types for the Yjs API consumed from the bundled `cola.mjs`. */
export interface ColaDoc {
  getMap<T = unknown>(name: string): ColaMap<T>;
  getArray<T = unknown>(name: string): ColaArray<T>;
  transact(operation: () => void, origin?: unknown): void;
  destroy(): void;
}

export interface ColaMap<T = unknown> {
  readonly size: number;
  get(key: string): T | undefined;
  set(key: string, value: T): void;
  has(key: string): boolean;
  delete(key: string): void;
  entries(): IterableIterator<[string, T]>;
  forEach(callback: (value: T, key: string, map: ColaMap<T>) => void): void;
}

export interface ColaText {
  insert(index: number, text: string, attributes?: Record<string, unknown>): void;
  toString(): string;
}

export interface ColaArray<T = unknown> {
  toArray(): T[];
}

export const Y: {
  Doc: new () => ColaDoc;
  Map: new <T = unknown>(entries?: Iterable<readonly [string, T]>) => ColaMap<T>;
  Text: new (text?: string) => ColaText;
  encodeStateAsUpdate(doc: ColaDoc): Uint8Array;
  applyUpdate(doc: ColaDoc, update: Uint8Array, origin?: unknown): void;
};
