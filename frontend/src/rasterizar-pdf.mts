/** Renderiza uma página (1-based, padrão a primeira) de figura PDF em PNG (300 dpi) no navegador. */

const ESCALA_300_DPI = 300 / 72;
const LADO_MAXIMO = 4096;

let pdfjsPromessa: Promise<typeof import('pdfjs-dist/legacy/build/pdf.mjs')> | null = null;

async function carregarPdfJs(): Promise<typeof import('pdfjs-dist/legacy/build/pdf.mjs')> {
  if (!pdfjsPromessa) {
    pdfjsPromessa = import('pdfjs-dist/legacy/build/pdf.mjs').then(async (pdfjs) => {
      if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        // O Vite publica o worker da mesma versão no desenvolvimento e no build.
        const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      }
      return pdfjs;
    }).catch((erro) => {
      pdfjsPromessa = null;
      throw erro;
    });
  }
  return await pdfjsPromessa;
}

type WorkerPdf = import('pdfjs-dist/legacy/build/pdf.mjs').PDFWorker;

/** Cada faixa de conversão reutiliza um worker até o fim da importação. */
export class ConversorPdf {
  private worker?: WorkerPdf;

  async converter(pdf: Blob, numero = 1): Promise<Blob> {
    const pdfjs = await carregarPdfJs();
    this.worker ??= pdfjs.PDFWorker.create({});
    try {
      return await rasterizarPdf(pdf, numero, this.worker);
    } catch (erro) {
      this.encerrar();
      throw erro;
    }
  }

  encerrar(): void {
    this.worker?.destroy();
    this.worker = undefined;
  }
}

export async function rasterizarPdf(pdf: Blob, numero = 1, worker?: WorkerPdf): Promise<Blob> {
  const pdfjs = await carregarPdfJs();
  const dados = new Uint8Array(await pdf.arrayBuffer());
  const tarefa = pdfjs.getDocument({ data: dados, useSystemFonts: true, worker });
  try {
    const doc = await tarefa.promise;
    const pagina = await doc.getPage(numero);
    try {
      const base = pagina.getViewport({ scale: 1 });
      const maiorLado = Math.max(base.width, base.height, 1);
      const escala = Math.min(ESCALA_300_DPI, LADO_MAXIMO / maiorLado);
      const renderizar = async (escalaFinal: number): Promise<Blob> => {
        const viewport = pagina.getViewport({ scale: escalaFinal });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        const contexto = canvas.getContext('2d');
        if (!contexto) throw new Error('Não foi possível gerar a imagem do PDF.');
        contexto.fillStyle = '#ffffff';
        contexto.fillRect(0, 0, canvas.width, canvas.height);
        await pagina.render({ canvas, canvasContext: contexto, viewport }).promise;
        return await new Promise<Blob>((resolver, rejeitar) => {
          canvas.toBlob((png) => (png ? resolver(png) : rejeitar(new Error('Falha ao gerar PNG do PDF.'))), 'image/png');
        });
      };
      try {
        return await renderizar(escala);
      } catch (erro) {
        // Canvas grandes podem exceder a memória disponível no navegador.
        console.warn('Falha ao renderizar PDF. Tentando com metade da resolução.', erro);
        return await renderizar(escala / 2);
      }
    } finally {
      pagina.cleanup();
    }
  } finally {
    await tarefa.destroy();
  }
}
