import { montarRibbonEditor } from './ribbon-editor.ts';
import { montarAparenciaEditor } from './aparencia-editor.ts';
import { iniciarBancadaRefinada } from './bancada-refinada.ts';

let iniciada = false;
/** Monta só depois dos menus, paleta, inspetor e comandos originais estarem ligados. */
export function iniciarInterfaceRefinada(): void {
  if (iniciada) return;
  montarAparenciaEditor(document.getElementById('aba-aparencia') ?? undefined);
  iniciarBancadaRefinada();
  montarRibbonEditor();
  iniciada = true;
}
