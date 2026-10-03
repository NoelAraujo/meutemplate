import { requisicao } from './apiClient.js';
import { obterMotor } from '../motor/motorReal.js';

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
      throw new Error('O documento está vazio: nada para exportar.');
    }
    const { gerarTeX, gerarBib } = await import('../../../../frontend/src/exportar.js');
    return { tex: gerarTeX(doc, motor.ctxNumeros()), bib: gerarBib(doc) };
  }

  /** Gera o .tex e devolve {nome, conteudo} para a UI baixar como quiser. */
  async tex(nome) {
    const { tex } = await this.#gerarConteudo();
    return { nome: `${nome || 'capitulo'}.tex`, conteudo: tex, tipo: 'application/x-tex' };
  }

  /** Gera o .bib (vazio se o documento não tiver referências). */
  async bib(nome) {
    const { bib } = await this.#gerarConteudo();
    return { nome: `${nome || 'referencias'}.bib`, conteudo: bib, tipo: 'application/x-bibtex' };
  }

  /**
   * Pacote compilável: POST /api/exportar → blob zip + lista de imagens que o
   * .tex referencia e não existem no disco.
   */
  async zip(nome, projetoId = null) {
    const { tex, bib } = await this.#gerarConteudo();
    const res = await requisicao('/api/exportar', {
      metodo: 'POST',
      corpo: { nome: nome || 'capitulo', projeto: projetoId, tex, bib }
    });
    if (!res.ok) {
      const corpo = await res.json().catch(() => null);
      throw new Error(corpo?.erro || `Erro ${res.status} do servidor`);
    }
    const faltando = JSON.parse(res.headers.get('X-Artbook-Faltando') || '[]');
    return { blob: await res.blob(), nome: `${nome || 'capitulo'}.zip`, faltando };
  }

  /** Dispara o download no navegador. */
  baixar(conteudo, nome, tipo) {
    const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: nome });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

export const exportService = new ExportService();
