// Colar imagem (Ctrl+V) → `dados` do bloco Figura + `\label{fig:...}` sugerido.
// Lógica PURA: compressão e armazenamento entram por injeção; o handler de paste
// (clipboardData → Blob) é da onda 2.

export interface ImagemColada {
  blob?: Blob;
  dataUrl?: string;
  /** Nome do arquivo, se o navegador der um (colagens costumam vir como "image.png"). */
  nome?: string;
  largura?: number;
  altura?: number;
}

export interface OpcoesFigura {
  legenda?: string;
  credito?: string;
  /** Etiquetas já usadas no documento (com ou sem `fig:`; qualquer tipo). */
  etiquetasExistentes?: Iterable<string>;
  /** Ex.: `(b) => comprimirFiguraWebp(b, codificar)`; aceita Blob ou `{ arquivo }`. */
  comprimir?: (blob: Blob) => Promise<Blob | { arquivo: Blob }>;
  /** Guarda os bytes e devolve a URL (`imagens/<hash>.png`). Sem isso, usa o dataURL. */
  guardar?: (blob: Blob) => Promise<string>;
  ano?: string | number;
}

export interface FiguraMontada {
  dados: Record<string, unknown>;
  etiqueta: string;
  largura?: number;
  altura?: number;
  bytes: number | null;
}

const GENERICOS = /^(image|imagem|img|captura|captura de tela|screenshot|screen ?shot|print|sem[- ]?titulo|untitled|clipboard|blob|pasted[- ]?image|figura|figure|foto|download|unnamed)[\s_-]*\d*$/i;

export function slugDeEtiqueta(texto: string, max = 40): string {
  const s = String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (s.length <= max) return s;
  const corte = s.slice(0, max);
  const i = corte.lastIndexOf('-');
  return (i > 8 ? corte.slice(0, i) : corte).replace(/-+$/, '');
}

/** `\label{fig:...}` único: slug da legenda → slug do nome → `fig:fig-N`. */
export function sugerirEtiquetaFigura(
  { legenda = '', nome = '' }: { legenda?: string; nome?: string },
  existentes: Iterable<string> = [],
): string {
  const usadas = new Set(Array.from(existentes, (e) => String(e).trim().toLowerCase()));
  const livre = (c: string) => !usadas.has(c.toLowerCase());
  const base = String(nome).replace(/\.[a-z0-9]{2,5}$/i, '');
  const legendaUtil = legenda && !/^o que (o desenho|a figura) mostra\.?$/i.test(legenda.trim()) ? legenda : '';
  const slug = slugDeEtiqueta(legendaUtil) || (GENERICOS.test(base.trim()) ? '' : slugDeEtiqueta(base));
  if (slug) {
    const c = `fig:${slug}`;
    if (livre(c)) return c;
    for (let n = 2; ; n++) if (livre(`${c}-${n}`)) return `${c}-${n}`;
  }
  const figs = [...usadas].filter((e) => e.startsWith('fig:')).length;
  for (let n = figs + 1; ; n++) if (livre(`fig:fig-${n}`)) return `fig:fig-${n}`;
}

export function blobDeDataUrl(dataUrl: string): Blob {
  const m = /^data:([^;,]*)((?:;[^;,]*)*?)(;base64)?,(.*)$/s.exec(dataUrl);
  if (!m) throw new TypeError('dataURL inválido.');
  const bin = m[3] ? atob(m[4]) : decodeURIComponent(m[4]);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: m[1] || 'application/octet-stream' });
}

/** Monta os `dados` do bloco `figura` a partir de uma imagem colada. */
export async function montarFiguraDeImagem(imagem: ImagemColada, opcoes: OpcoesFigura = {}): Promise<FiguraMontada> {
  let blob = imagem.blob ?? (imagem.dataUrl ? blobDeDataUrl(imagem.dataUrl) : null);
  if (!blob) throw new TypeError('Nenhuma imagem para colar.');
  if (!blob.type.startsWith('image/')) throw new TypeError('A área de transferência não tem uma imagem.');
  if (opcoes.comprimir) {
    const r = await opcoes.comprimir(blob);
    blob = r instanceof Blob ? r : r.arquivo;
  }
  const url = opcoes.guardar ? await opcoes.guardar(blob)
    : imagem.dataUrl && blob === imagem.blob ? imagem.dataUrl : await blobParaDataUrl(blob);
  const legenda = opcoes.legenda ?? 'O que o desenho mostra.';
  const etiqueta = sugerirEtiquetaFigura({ legenda: opcoes.legenda, nome: imagem.nome }, opcoes.etiquetasExistentes);
  return {
    etiqueta, largura: imagem.largura, altura: imagem.altura, bytes: blob.size,
    dados: {
      imagem: url, figuraLargura: '', legenda, credito: opcoes.credito ?? '',
      anoFonte: String(opcoes.ano ?? new Date().getFullYear()), etiqueta,
    },
  };
}

async function blobParaDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type};base64,${btoa(bin)}`;
}
