/** Desenha um SVG num canvas e devolve o PNG. Como `<img>`, o SVG não executa scripts nem busca nada na rede. */

const ESCALA_300_DPI = 300 / 96;
const LADO_MAXIMO = 8192;
/** Lado maior de um SVG que não declara largura nem altura. */
const LADO_PADRAO = 800;

export async function rasterizarSvg(svg: Blob): Promise<Blob> {
  const url = URL.createObjectURL(svg);
  try {
    const imagem = new Image();
    imagem.src = url;
    await imagem.decode();
    const largura = imagem.naturalWidth || LADO_PADRAO;
    const altura = imagem.naturalHeight || LADO_PADRAO;
    const escala = Math.min(ESCALA_300_DPI, LADO_MAXIMO / Math.max(largura, altura));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(largura * escala));
    canvas.height = Math.max(1, Math.ceil(altura * escala));
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('Não foi possível gerar a imagem.');
    contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolver, rejeitar) => {
      canvas.toBlob((png) => (png ? resolver(png) : rejeitar(new Error('Falha ao gerar PNG.'))), 'image/png');
    });
  } finally { URL.revokeObjectURL(url); }
}
