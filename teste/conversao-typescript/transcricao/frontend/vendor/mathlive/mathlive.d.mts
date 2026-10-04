// Tipos mínimos do bundle vendor/mathlive/mathlive.mjs (MathLive 0.110.0).
// Só cobre a superfície usada pelo editor — não é um porte dos .d.ts oficiais.

export function convertLatexToMarkup(latex: string, opcoes?: { displayMode?: boolean }): string;

export class MathfieldElement extends HTMLElement {
  static fontsDirectory: string;
  static soundsDirectory: string | null;
  static plonkSound: string | null;
  static mathVirtualKeyboardPolicy: 'auto' | 'manual' | 'sandboxed' | 'off';

  value: string;
  position: number;
  readonly lastOffset: number;
  executeCommand(comando: string | string[]): boolean;
  focus(): void;
  blur(): void;
}

export interface MathVirtualKeyboard {
  visible: boolean;
  show(): void;
  hide(): void;
  toggle?(): void;
}
