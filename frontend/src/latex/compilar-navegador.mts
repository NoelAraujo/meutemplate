import { extrairArquivosZip } from './zip.mts';

export async function compilarNavegador(arquivo: File, main: string, signal: AbortSignal) {
  const entradas = await extrairArquivosZip(new Uint8Array(await arquivo.arrayBuffer()), signal);
  const files = Array.from(entradas, ([path, contents]) => ({ path, contents }));
  signal.throwIfAborted();
  const worker = new Worker('/busytex/compilar.js');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<any>((resolve, reject) => {
      timer = setTimeout(() => reject(Error('Tempo esgotado na compilação local.')), 180000);
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      worker.onerror = e => reject(Error(e.message || 'Falha ao carregar o motor de LaTeX.'));
      worker.onmessage = ({ data }) => {
        if (data.erro) reject(Error(data.erro));
        else resolve(data);
      };
      worker.postMessage({ files, main });
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
