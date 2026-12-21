/** Guarda no armazenamento do editor as imagens de um projeto LaTeX importado. */
import { mimeDaImagem, MIME_PDF, MIME_SVG, MIME_TIKZ } from '../latex/imagens.mts';
import type { ImagemImportada } from '../latex/imagens.mts';
import { ConversorPdf } from '../rasterizar-pdf.mts';
import { rasterizarSvg } from '../rasterizar-svg.mts';
import { configurarPoolTikz, rasterizarTikz } from '../tikz/local.mts';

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
async function paraEnvio({ mime, dados, paginaPdf }: ImagemImportada, conversor: ConversorPdf): Promise<Blob> {
  const original = new Blob([dados as BlobPart], { type: mime });
  if (mime === MIME_SVG) return await rasterizarSvg(original);
  if (mime === MIME_PDF) return await conversor.converter(original, paginaPdf);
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

export interface PlanoParalelismoImagens {
  pdfWorkers: number;
  tikzWorkers: number;
  filasTikz: number;
}

/**
 * Dimensiona separadamente workers de PDF e TikZ conforme a carga do projeto e
 * o hardware reportado (sustentado por benchmarks Node + Brave):
 * - Cada worker WASM do TikZ ocupa ~350–450 MiB PSS; teto absoluto em 4.
 * - Com TikZ presente, 2 workers PDF já terminam antes do TikZ sem disputar CPU/GC.
 * - Sem TikZ, PDFs escalam até 4 workers com baixo consumo de RAM.
 * - `filasTikz = tikzWorkers + 1` faz pipelining entre WASM (SVG) e canvas (PNG).
 */
export function planejarParalelismoImagens({
  qtdPdfs,
  qtdTikz,
  modoLocal,
  nucleos,
  memoria,
}: {
  qtdPdfs: number;
  qtdTikz: number;
  modoLocal: boolean;
  nucleos: number;
  memoria?: number;
}): PlanoParalelismoImagens {
  if (!modoLocal) {
    return {
      pdfWorkers: qtdPdfs > 0 ? 1 : 0,
      tikzWorkers: qtdTikz > 0 ? 1 : 0,
      filasTikz: qtdTikz > 0 ? 1 : 0,
    };
  }
  const cpu = Math.max(1, Math.floor(nucleos || 1));
  const mem = typeof memoria === 'number' && Number.isFinite(memoria) ? memoria : 8;

  let tikzWorkers = 0;
  if (qtdTikz > 0) {
    let tetoTikz = 1;
    if (qtdTikz > 1 && mem > 2 && cpu > 2) {
      if (mem <= 4 || cpu <= 4) tetoTikz = 2;
      else if (mem <= 8 || cpu < 8) tetoTikz = 3;
      else tetoTikz = 4;
    }
    tikzWorkers = Math.min(qtdTikz, tetoTikz);
  }
  const filasTikz = tikzWorkers >= 2 && qtdTikz > tikzWorkers ? tikzWorkers + 1 : tikzWorkers;

  let pdfWorkers = 0;
  if (qtdPdfs > 0) {
    if (mem <= 2 || cpu <= 2) pdfWorkers = 1;
    else if (qtdTikz > 0) pdfWorkers = Math.min(2, qtdPdfs);
    else {
      const tetoPdf = mem <= 4 ? 2 : Math.min(4, Math.max(1, Math.floor(cpu / 2)));
      pdfWorkers = Math.min(qtdPdfs, tetoPdf);
    }
  }

  return { pdfWorkers, tikzWorkers, filasTikz };
}

/** Falha de conversão é avisada e não impede a importação; falha de envio interrompe antes de criar o projeto. */
export async function guardarImagensImportadas(
  assets: Readonly<Record<string, ImagemImportada>>,
  opcoes: OpcoesGuardarImagens = {},
): Promise<ImagensGuardadas> {
  const guardadas: ImagensGuardadas = { urls: new Map(), dimensoes: new Map(), blobsPorNome: new Map(), falhas: [] };
  const entradas = Object.entries(assets);
  const total = entradas.length;
  let concluidas = 0;

  async function preparar([caminho, imagem]: [string, ImagemImportada], conversor?: ConversorPdf) {
    let pronta: Blob;
    try { pronta = await paraEnvio(imagem, conversor ?? new ConversorPdf()); }
    catch (erro) {
      console.warn('Falha na conversão da figura LaTeX', caminho, erro);
      // Uma versão PNG ao lado do PDF só pode representar a primeira página.
      const png = imagem.mime === MIME_PDF && (imagem.paginaPdf ?? 1) === 1 && /\.pdf$/i.test(caminho)
        ? opcoes.entradas?.get(caminho.slice(0, -4) + '.png') : undefined;
      if (!png || mimeDaImagem(caminho, png) !== 'image/png') {
        return null;
      }
      pronta = new Blob([png as BlobPart], { type: 'image/png' });
    }

    const medida = await medirImagem(pronta);
    const nome = opcoes.modoLocal ? await nomePorHash(pronta) : null;
    const url = nome ? `imagens/${nome}` : await enviar(pronta);
    return { medida, nome, url, pronta };
  }

  const pdfs: number[] = [];
  const tikzs: number[] = [];
  const outras: number[] = [];
  for (const [i, [, imagem]] of entradas.entries()) {
    if (imagem.mime === MIME_PDF) pdfs.push(i);
    else if (imagem.mime === MIME_TIKZ) tikzs.push(i);
    else outras.push(i);
  }

  const nucleos = globalThis.navigator?.hardwareConcurrency ?? 2;
  const memoria = (globalThis.navigator as Navigator & { deviceMemory?: number })?.deviceMemory;
  const plano = planejarParalelismoImagens({
    qtdPdfs: pdfs.length,
    qtdTikz: tikzs.length,
    modoLocal: !!opcoes.modoLocal,
    nucleos,
    memoria,
  });

  const resultados: Awaited<ReturnType<typeof preparar>>[] = [];
  let interrompido = false;
  async function processar(i: number, conversor?: ConversorPdf) {
    resultados[i] = await preparar(entradas[i], conversor);
    if (!interrompido) opcoes.aoProgresso?.(++concluidas, total, entradas[i][0]);
  }

  if (!opcoes.modoLocal) {
    // No modo servidor, preserve a ordem original de envio de todas as imagens.
    const conversor = pdfs.length ? new ConversorPdf() : undefined;
    try {
      for (let i = 0; i < entradas.length; i++) await processar(i, conversor);
    } finally {
      conversor?.encerrar();
    }
  } else {
    if (plano.tikzWorkers > 0) configurarPoolTikz(plano.tikzWorkers);
    let proximoPdf = 0;
    let proximoTikz = 0;
    const tarefas: Promise<void>[] = [];

    // Filas dedicadas aos PDFs (cada uma reutiliza seu próprio PDFWorker).
    for (let w = 0; w < plano.pdfWorkers; w++) {
      tarefas.push((async () => {
        const conversor = new ConversorPdf();
        try {
          while (!interrompido && proximoPdf < pdfs.length) {
            await processar(pdfs[proximoPdf++], conversor);
          }
        } catch (erro) {
          interrompido = true;
          throw erro;
        } finally {
          conversor.encerrar();
        }
      })());
    }

    // Filas dedicadas ao TikZ (com pipelining: tikzWorkers + 1 filas alimentam o pool WASM).
    for (let w = 0; w < plano.filasTikz; w++) {
      tarefas.push((async () => {
        try {
          while (!interrompido && proximoTikz < tikzs.length) {
            await processar(tikzs[proximoTikz++]);
          }
        } catch (erro) {
          interrompido = true;
          throw erro;
        }
      })());
    }

    // PNGs, JPEGs e SVGs rodam em uma fila leve própria sem atrasar PDFs nem TikZ.
    if (outras.length) {
      tarefas.push((async () => {
        try {
          for (const i of outras) {
            if (interrompido) return;
            await processar(i);
          }
        } catch (erro) {
          interrompido = true;
          throw erro;
        }
      })());
    }

    try {
      const concluidos = await Promise.allSettled(tarefas);
      for (const tarefa of concluidos) if (tarefa.status === 'rejected') throw tarefa.reason;
    } finally {
      if (plano.tikzWorkers > 0) configurarPoolTikz(1);
    }
  }

  // Reconstrua os mapas e avisos na ordem original, independentemente dos tempos de conversão.
  for (const [i, [caminho]] of entradas.entries()) {
    const resultado = resultados[i];
    if (!resultado) {
      guardadas.falhas.push(caminho);
      continue;
    }
    const { medida, nome, url, pronta } = resultado;
    if (medida) guardadas.dimensoes.set(caminho, medida);
    guardadas.urls.set(caminho, url);
    if (nome) guardadas.blobsPorNome.set(nome, pronta);
  }
  return guardadas;
}
