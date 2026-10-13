// ============================================================================
// Imagens EMBUTIDAS (`data:` URI) no `.tex` exportado.
//
// A folha desenha uma figura cuja imagem é um `data:image/svg+xml;base64,...`
// (o exemplo usa duas), e o `toTeX` repassava esse texto ao `\includegraphics`
// — o LaTeX procura um ARQUIVO com esse nome e a figura saía vazia, só com a
// legenda. Aqui cada imagem embutida vira um arquivo em `imagens/`, que o
// backend já empacota (`imagensLocais`, ver `serve.py::_exportar_pacote`).
//
// O SVG é rasterizado no navegador (o pdfLaTeX não lê SVG sem o Inkscape) com
// folga de resolução; PNG/JPEG embutidos só são decodificados. O nome sai de um
// hash do conteúdo: a mesma imagem vira o mesmo arquivo em toda exportação.
// ============================================================================

const RE_EMBUTIDA = /\\includegraphics(\[[^\]]*\])?\{(data:image\/[^}]+)\}/g;
/** Fator sobre o tamanho natural do SVG: 640 px viram 1920 px (~300 dpi em 16 cm). */
const ESCALA_SVG = 3;
const LADO_MAXIMO = 4000;

async function resumo(texto: string): Promise<string> {
  const bytes = new TextEncoder().encode(texto);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash.slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}

function carregar(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('imagem embutida inválida'));
    img.src = uri;
  });
}

/** PNG (em base64, sem o prefixo `data:`) do SVG embutido. */
async function svgParaPng(uri: string): Promise<string> {
  const img = await carregar(uri);
  const largura = img.naturalWidth || 640;
  const altura = img.naturalHeight || 480;
  const escala = Math.min(ESCALA_SVG, LADO_MAXIMO / Math.max(largura, altura));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(largura * escala);
  canvas.height = Math.round(altura * escala);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas indisponível');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png').split(',')[1] ?? '';
}

/**
 * Devolve o `.tex` com as imagens embutidas trocadas por `imagens/<nome>` e os
 * arquivos (base64) para mandar junto em `imagensLocais`. Uma imagem que não
 * pôde ser convertida fica como estava (e o backend a lista como faltando).
 */
export async function extrairImagensEmbutidas(tex: string): Promise<{ tex: string; imagens: Record<string, string> }> {
  const imagens: Record<string, string> = {};
  const nomes = new Map<string, string>();
  for (const [, , uri] of tex.matchAll(RE_EMBUTIDA)) {
    if (nomes.has(uri)) continue;
    const mime = /^data:image\/([a-z+.-]+)/i.exec(uri)?.[1]?.toLowerCase() ?? '';
    try {
      if (mime.startsWith('svg')) {
        const nome = `embutida-${await resumo(uri)}.png`;
        imagens[nome] = await svgParaPng(uri);
        nomes.set(uri, nome);
      } else if (/^(png|jpe?g)$/.test(mime) && uri.includes(';base64,')) {
        const nome = `embutida-${await resumo(uri)}.${mime === 'png' ? 'png' : 'jpg'}`;
        imagens[nome] = uri.slice(uri.indexOf(',') + 1);
        nomes.set(uri, nome);
      }
    } catch (erro) {
      console.warn('[artbook] imagem embutida não exportada:', erro);
    }
  }
  const novo = tex.replace(RE_EMBUTIDA, (inteiro, opcoes: string | undefined, uri: string) =>
    nomes.has(uri) ? `\\includegraphics${opcoes ?? ''}{imagens/${nomes.get(uri)}}` : inteiro);
  return { tex: novo, imagens };
}
