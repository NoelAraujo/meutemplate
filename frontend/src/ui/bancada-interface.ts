import { montarRibbonEditor } from './ribbon-editor.ts';
import { montarAparenciaEditor } from './aparencia-editor.ts';
import { iniciarBancadaLayout } from './bancada-layout.ts';

let iniciada = false;
/** Monta só depois dos menus, paleta, inspetor e comandos originais estarem ligados. */
export function iniciarInterfaceBancada(): void {
  if (iniciada) return;
  montarAparenciaEditor(document.getElementById('aba-aparencia') ?? undefined);
  iniciarBancadaLayout();
  montarRibbonEditor();
  iniciada = true;
}
