import { requisicao, erroDaResposta } from './apiClient.ts';
import { LATENCIA, MENSAGEM } from '../constants.ts';
import { obterMotor } from '../motor/motorReal.ts';

const NOME_PADRAO = 'capitulo';
const NOME_PADRAO_BIB = 'referencias';

/**
 * Serviço de exportação.
 *
 * `.tex` e `.bib` são gerados no cliente pelo MESMO código do editor
 * (`frontend/src/exportar.js`) sobre o documento real do motor Vanilla;
 * `.zip` envia tex/bib ao backend (`POST /api/exportar`), que acrescenta
 * artbook.cls, fontes e as imagens que o .tex usa.
 */
class ExportService {
  async #gerarConteudo() {
    const motor = await obterMotor();
    const doc = motor.documento();
    if (!doc.blocks.length) {
      throw new Error(MENSAGEM.DOCUMENTO_VAZIO);
    }
    const { gerarTeX, gerarBib } = await import('../../../src/exportar.js');
    return { tex: gerarTeX(doc, motor.ctxNumeros()), bib: gerarBib(doc) };
  }

  /** Gera o .tex e devolve {nome, conteudo} para a UI baixar como quiser. */
  async tex(nome?: string) {
    const { tex } = await this.#gerarConteudo();
    return { nome: `${nome || NOME_PADRAO}.tex`, conteudo: tex, tipo: 'application/x-tex' };
  }

  /** Gera o .bib (vazio se o documento não tiver referências). */
  async bib(nome?: string) {
    const { bib } = await this.#gerarConteudo();
    return { nome: `${nome || NOME_PADRAO_BIB}.bib`, conteudo: bib, tipo: 'application/x-bibtex' };
  }

  /**
   * Pacote compilável: POST /api/exportar → blob zip + lista de imagens que o
   * .tex referencia e não existem no disco.
   */
  async zip(nome?: string, projetoId: string | null = null) {
    const nomeArquivo = nome || NOME_PADRAO;
    const { tex, bib } = await this.#gerarConteudo();
    const res = await requisicao('/api/exportar', {
      metodo: 'POST',
      corpo: { nome: nomeArquivo, projeto: projetoId, tex, bib }
    });
    if (!res.ok) throw await erroDaResposta(res);
    const faltando = JSON.parse(res.headers.get('X-Artbook-Faltando') || '[]');
    return { blob: await res.blob(), nome: `${nomeArquivo}.zip`, faltando };
  }

  /** Dispara o download no navegador. */
  baixar(conteudo: Blob | string, nome: string, tipo: string): void {
    const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: nome });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), LATENCIA.REVOGAR_BLOB);
  }
}

export const exportService = new ExportService();
