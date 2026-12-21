/** Executa a análise do ZIP fora do fio principal; terminar o worker cancela a análise de verdade. */
import { analisarProjetoLatex } from './projeto.mts';
import type { ProgressoAnaliseLatex } from './projeto.mts';

interface PedidoAnalise { zip: Uint8Array; principal?: string }

export type RespostaAnalise =
  | { tipo: 'progresso'; progresso: ProgressoAnaliseLatex }
  | { tipo: 'resultado'; ok: true; resultado: Awaited<ReturnType<typeof analisarProjetoLatex>> }
  | { tipo: 'resultado'; ok: false; erro: string; amigavel: boolean };

interface EscopoDoWorker {
  onmessage: ((evento: MessageEvent<PedidoAnalise>) => void) | null;
  postMessage(mensagem: RespostaAnalise): void;
}
const escopo = self as unknown as EscopoDoWorker;

escopo.onmessage = async ({ data }) => {
  try {
    const resultado = await analisarProjetoLatex(data.zip, data.principal, undefined, (progresso) => {
      escopo.postMessage({ tipo: 'progresso', progresso });
    }, true);
    escopo.postMessage({ tipo: 'resultado', ok: true, resultado });
  } catch (erro) {
    const e = erro as Error;
    escopo.postMessage({ tipo: 'resultado', ok: false, erro: e.message, amigavel: e.name === 'ErroImportacaoLatex' });
  }
};
