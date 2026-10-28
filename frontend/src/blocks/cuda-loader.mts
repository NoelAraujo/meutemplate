import { registrarBlocoOpcional } from './registry.ts';

let pacoteCuda: Promise<void> | null = null;
let redesenharCuda: (() => void) | null = null;
let instalarCuda: ((redesenhar: () => void) => void) | null = null;
let editorInstalado = false;
function iniciarEditor() {
  if (!editorInstalado && redesenharCuda && instalarCuda) {
    editorInstalado = true;
    instalarCuda(redesenharCuda);
  }
}
export function configurarEditorCuda(redesenhar: () => void) {
  redesenharCuda = redesenhar;
  iniciarEditor();
}

function carregarEstilo(): Promise<void> {
  if (document.querySelector('link[data-pacote-opcional="cuda"]')) return Promise.resolve();
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.dataset.pacoteOpcional = 'cuda';
  // `no-inline` evita embutir o CSS no JS comum (Vite inlineia assets pequenos
  // por padrão), mantendo a folha como requisição separada e sob demanda.
  link.href = new URL('../../css/cuda.css?no-inline', import.meta.url).href;
  const carregado = new Promise<void>((resolve, reject) => {
    link.onload = () => resolve();
    link.onerror = () => reject(new Error('Não foi possível carregar o estilo do diagrama CUDA.'));
  });
  document.head.append(link);
  return carregado;
}

/** Carrega o renderer CUDA e o CSS uma única vez, somente quando solicitados. */
export function carregarPacoteCuda(): Promise<void> {
  if (!pacoteCuda) {
    pacoteCuda = Promise.all([
      import('./registry/blocos/diagrama-cuda.ts'),
      import('../ui/cuda-editor.ts'),
      carregarEstilo(),
    ]).then(([modulo, editor]) => {
      registrarBlocoOpcional('diagrama-cuda', modulo.diagramaCuda);
      instalarCuda = editor.instalarEditorCuda;
      iniciarEditor();
    }).catch((erro) => {
      pacoteCuda = null;
      document.querySelector('link[data-pacote-opcional="cuda"]')?.remove();
      throw erro;
    });
  }
  return pacoteCuda;
}
