/** Renderiza uma página (1-based, padrão a primeira) de figura PDF em PNG (300 dpi) no navegador. */

const ESCALA_300_DPI = 300 / 72;
const LADO_MAXIMO = 4096;

let pdfjsPromessa: Promise<typeof import('pdfjs-dist')> | null = null;

async function carregarPdfJs(): Promise<typeof import('pdfjs-dist')> {
  if (!pdfjsPromessa) {
    pdfjsPromessa = import('pdfjs-dist').then((pdfjs) => {
      if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url,
        ).href;
      }
      return pdfjs;
    });
  }
  return await pdfjsPromessa;
}

export async function rasterizarPdf(pdf: Blob, numero = 1): Promise<Blob> {
  const pdfjs = await carregarPdfJs();
  const dados = new Uint8Array(await pdf.arrayBuffer());
  const tarefa = pdfjs.getDocument({ data: dados, useSystemFonts: true });
  const doc = await tarefa.promise;
  try {
    const pagina = await doc.getPage(numero);
    try {
      const base = pagina.getViewport({ scale: 1 });
      const maiorLado = Math.max(base.width, base.height, 1);
      const escala = Math.min(ESCALA_300_DPI, LADO_MAXIMO / maiorLado);
      const viewport = pagina.getViewport({ scale: escala });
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
    } finally {
      pagina.cleanup();
    }
  } finally {
    await tarefa.destroy();
  }
}
