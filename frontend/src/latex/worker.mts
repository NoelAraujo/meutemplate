/** Executa a análise do ZIP fora do fio principal; terminar o worker cancela a análise de verdade. */
import { analisarProjetoLatex } from './projeto.mts';

interface PedidoAnalise { zip: Uint8Array; principal?: string }

export type RespostaAnalise =
  | { ok: true; resultado: Awaited<ReturnType<typeof analisarProjetoLatex>> }
  | { ok: false; erro: string; amigavel: boolean };

interface EscopoDoWorker {
  onmessage: ((evento: MessageEvent<PedidoAnalise>) => void) | null;
  postMessage(mensagem: RespostaAnalise): void;
}
const escopo = self as unknown as EscopoDoWorker;

escopo.onmessage = async ({ data }) => {
  try {
    escopo.postMessage({ ok: true, resultado: await analisarProjetoLatex(data.zip, data.principal) });
  } catch (erro) {
    const e = erro as Error;
    escopo.postMessage({ ok: false, erro: e.message, amigavel: e.name === 'ErroImportacaoLatex' });
  }
};
