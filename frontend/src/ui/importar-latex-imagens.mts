/** Guarda no armazenamento do editor as imagens de um projeto LaTeX importado. */
import { mimeDaImagem, MIME_PDF, MIME_SVG, MIME_TIKZ } from '../latex/imagens.mts';
import type { ImagemImportada } from '../latex/imagens.mts';
import { rasterizarPdf } from '../rasterizar-pdf.mts';
import { rasterizarSvg } from '../rasterizar-svg.mts';
import { rasterizarTikz } from '../tikz/local.mts';

export interface DimensoesImagem { largura: number; altura: number }

export interface ImagensGuardadas {
  /** Caminho no ZIP → URL da imagem guardada (`imagens/<hash>.<ext>`). */
  urls: Map<string, string>;
  /** Caminho no ZIP → dimensões naturais em pixels, para evitar repaginações ao abrir o projeto. */
  dimensoes: Map<string, DimensoesImagem>;
  /** No modo pasta local: nome do arquivo (`<hash>.<ext>`) → Blob pronto para gravar em `<projeto>/imagens/`. */
  blobsPorNome: Map<string, Blob>;
  /** Imagens que não puderam ser convertidas; a figura fica sem arquivo. */
  falhas: string[];
}

export interface OpcoesGuardarImagens {
  entradas?: ReadonlyMap<string, Uint8Array>;
  /** Quando true, gera o nome pelo hash SHA-256 localmente sem precisar enviar para `/api/imagens`. */
  modoLocal?: boolean;
  aoProgresso?: (atual: number, total: number, caminho: string) => void;
}

/** PNG e JPEG seguem byte a byte; SVG, PDF e TikZ viram PNG a 300 dpi no navegador. */
async function paraEnvio({ mime, dados, paginaPdf }: ImagemImportada): Promise<Blob> {
  const original = new Blob([dados as BlobPart], { type: mime });
  if (mime === MIME_SVG) return await rasterizarSvg(original);
  if (mime === MIME_PDF) return await rasterizarPdf(original, paginaPdf);
  if (mime === MIME_TIKZ) return await rasterizarTikz(original);
  return original;
}

async function nomePorHash(imagem: Blob): Promise<string> {
  const bytes = new Uint8Array(await imagem.arrayBuffer());
  const extensao = imagem.type === 'image/jpeg' ? 'jpg' : 'png';
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 24)}.${extensao}`;
}

async function enviar(imagem: Blob): Promise<string> {
  const resposta = await fetch('/api/imagens', {
    method: 'POST', headers: { 'Content-Type': imagem.type, 'X-Artbook-Upload': '1' }, body: imagem,
  });
  const dados = await resposta.json().catch(() => ({})) as { url?: string; erro?: string };
  if (!resposta.ok || !dados.url) throw new Error(dados.erro || 'Não foi possível guardar uma das imagens importadas.');
  return dados.url;
}

async function medirImagem(imagem: Blob): Promise<DimensoesImagem | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(imagem);
    try {
      return bitmap.width > 0 && bitmap.height > 0
        ? { largura: Math.round(bitmap.width), altura: Math.round(bitmap.height) }
        : null;
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}

/** Falha de conversão é avisada e não impede a importação; falha de envio interrompe antes de criar o projeto. */
export async function guardarImagensImportadas(
  assets: Readonly<Record<string, ImagemImportada>>,
  opcoes: OpcoesGuardarImagens = {},
): Promise<ImagensGuardadas> {
  const guardadas: ImagensGuardadas = { urls: new Map(), dimensoes: new Map(), blobsPorNome: new Map(), falhas: [] };
  const entradas = Object.entries(assets);
  const total = entradas.length;
  let atual = 0;

  for (const [caminho, imagem] of entradas) {
    atual += 1;
    opcoes.aoProgresso?.(atual, total, caminho);
    let pronta: Blob;
    try { pronta = await paraEnvio(imagem); }
    catch (erro) {
      console.warn('Falha na conversão da figura LaTeX', caminho, erro);
      // Uma versão PNG ao lado do PDF só pode representar a primeira página.
      const png = imagem.mime === MIME_PDF && (imagem.paginaPdf ?? 1) === 1 && /\.pdf$/i.test(caminho)
        ? opcoes.entradas?.get(caminho.slice(0, -4) + '.png') : undefined;
      if (!png || mimeDaImagem(caminho, png) !== 'image/png') {
        guardadas.falhas.push(caminho);
        continue;
      }
      pronta = new Blob([png as BlobPart], { type: 'image/png' });
    }

    const medida = await medirImagem(pronta);
    if (medida) guardadas.dimensoes.set(caminho, medida);

    if (opcoes.modoLocal) {
      const nome = await nomePorHash(pronta);
      guardadas.urls.set(caminho, `imagens/${nome}`);
      guardadas.blobsPorNome.set(nome, pronta);
    } else {
      guardadas.urls.set(caminho, await enviar(pronta));
    }
  }
  return guardadas;
}
