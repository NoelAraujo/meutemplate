import { escoparCss } from '../latex/estilo.mts';

export function editarCssLatex(meta: Record<string, unknown>, salvar: (css: string) => void, avisar: (texto: string) => void) {
  const origem = meta.importacaoLatex;
  if (!origem || typeof origem !== 'object' || !('cssOriginal' in origem) || typeof origem.cssOriginal !== 'string') {
    avisar('Este projeto não tem CSS extraído de LaTeX.');
    return;
  }
  const original = origem.cssOriginal;
  const modal = document.createElement('dialog');
  modal.id = 'editar-css-latex';
  modal.innerHTML = '<form><strong>CSS do documento</strong><textarea aria-label="CSS do documento" spellcheck="false"></textarea>'
    + '<output role="alert"></output><button type="button">Restaurar original</button> '
    + '<button type="button">Cancelar</button> <button type="submit">Aplicar CSS</button></form>';
  const editor = modal.querySelector('textarea')!;
  editor.value = String(meta.cssLatex ?? original);
  const [restaurar, cancelar] = modal.querySelectorAll('button');
  restaurar.onclick = () => { editor.value = original; };
  cancelar.onclick = () => modal.close();
  modal.querySelector('form')!.onsubmit = event => {
    event.preventDefault();
    try {
      escoparCss(editor.value);
      salvar(editor.value);
      modal.close();
    } catch (erro) {
      modal.querySelector('output')!.value = (erro as Error).message;
    }
  };
  modal.onclose = () => modal.remove();
  document.body.append(modal);
  modal.showModal();
  editor.focus();
}
