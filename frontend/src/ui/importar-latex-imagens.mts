/** Guarda no armazenamento do editor as imagens de um projeto LaTeX importado. */
import { MIME_SVG } from '../latex/imagens.mts';
import type { ImagemImportada } from '../latex/imagens.mts';
import { rasterizarSvg } from '../rasterizar-svg.mts';

export interface ImagensGuardadas {
  /** Caminho no ZIP → URL da imagem guardada. */
  urls: Map<string, string>;
  /** Imagens que não puderam ser convertidas; a figura fica sem arquivo. */
  falhas: string[];
}

/** PNG e JPEG seguem byte a byte; o armazenamento não aceita SVG, que vira PNG a 300 dpi. */
async function paraEnvio({ mime, dados }: ImagemImportada): Promise<Blob> {
  const original = new Blob([dados as BlobPart], { type: mime });
  return mime === MIME_SVG ? await rasterizarSvg(original) : original;
}

async function enviar(imagem: Blob): Promise<string> {
  const resposta = await fetch('/api/imagens', {
    method: 'POST', headers: { 'Content-Type': imagem.type, 'X-Artbook-Upload': '1' }, body: imagem,
  });
  const dados = await resposta.json().catch(() => ({})) as { url?: string; erro?: string };
  if (!resposta.ok || !dados.url) throw new Error(dados.erro || 'Não foi possível guardar uma das imagens importadas.');
  return dados.url;
}

/** Falha de conversão é avisada e não impede a importação; falha de envio interrompe antes de criar o projeto. */
export async function guardarImagensImportadas(assets: Readonly<Record<string, ImagemImportada>>): Promise<ImagensGuardadas> {
  const guardadas: ImagensGuardadas = { urls: new Map(), falhas: [] };
  for (const [caminho, imagem] of Object.entries(assets)) {
    let pronta: Blob;
    try { pronta = await paraEnvio(imagem); }
    catch { guardadas.falhas.push(caminho); continue; }
    guardadas.urls.set(caminho, await enviar(pronta));
  }
  return guardadas;
}
