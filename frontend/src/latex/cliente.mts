/** Ponte entre a interface e o worker de análise de projetos LaTeX. */
import { analisarProjetoLatex, ErroImportacaoLatex } from './projeto.mts';
import type { EscolhaDePrincipal, ProgressoAnaliseLatex, ProjetoLatex } from './projeto.mts';
import type { RespostaAnalise } from './worker.mts';

export type ResultadoAnalise = ProjetoLatex | EscolhaDePrincipal;
export type { ProgressoAnaliseLatex };

const abortada = (): DOMException => new DOMException('Importação cancelada.', 'AbortError');

/**
 * Analisa o ZIP sem travar a página. Abortar o `signal` encerra o worker e rejeita
 * com `AbortError`. Sem suporte a workers, analisa na própria página.
 */
export function analisarZipLatex(
  zip: Uint8Array,
  principal?: string,
  signal?: AbortSignal,
  aoProgresso?: (progresso: ProgressoAnaliseLatex) => void,
): Promise<ResultadoAnalise> {
  if (signal?.aborted) return Promise.reject(abortada());
  if (typeof Worker === 'undefined') return analisarProjetoLatex(zip, principal, signal, aoProgresso, true);

  return new Promise((resolver, rejeitar) => {
    const worker = new Worker(new URL('./worker.mts', import.meta.url), { type: 'module' });
    const encerrar = (): void => { worker.terminate(); signal?.removeEventListener('abort', aoAbortar); };
    const aoAbortar = (): void => { encerrar(); rejeitar(abortada()); };
    signal?.addEventListener('abort', aoAbortar, { once: true });

    worker.onmessage = ({ data }: MessageEvent<RespostaAnalise>) => {
      if (data.tipo === 'progresso') {
        aoProgresso?.(data.progresso);
        return;
      }
      encerrar();
      if (data.ok) resolver(data.resultado);
      else rejeitar(data.amigavel ? new ErroImportacaoLatex(data.erro) : new Error(`Não foi possível analisar o ZIP: ${data.erro}`));
    };
    worker.onerror = () => { encerrar(); rejeitar(new Error('A análise do ZIP falhou inesperadamente.')); };
    worker.postMessage({ zip, principal });
  });
}
