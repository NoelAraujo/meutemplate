/** Imagens do ZIP citadas pelas figuras: localização, formato e limites. */
import { ErroImportacaoLatex } from './zip.mts';
import { diretorioDe, extensaoDe, juntarCaminho } from './caminhos.mts';
import { sanitizarFonteTikz } from '../tikz/sanitizar.mts';
import type { AvisoImportacaoLatex, BlocoComFonte } from './projeto.mts';

const MAX_IMAGENS_BYTES = 240 * 1024 * 1024;
const EXTENSOES_IMPLICITAS = ['.png', '.jpg', '.jpeg', '.svg', '.pdf', '.eps'];
const GRAPHICSPATH = /\\graphicspath\s*\{((?:\s*\{[^{}]*\}\s*)+)\}/gu;

export const MIME_SVG = 'image/svg+xml';
export const MIME_PDF = 'application/pdf';
export const MIME_TIKZ = 'text/x-tikz';
/** Pasta dos desenhos em TikZ entre os arquivos do projeto importado. */
export const PASTA_TIKZ = 'tikz/';

/** Os bytes entram como estão no ZIP: transparência, resolução e proporção não mudam. */
export interface ImagemImportada { paginaPdf?: number; mime: string; dados: Uint8Array }

/** O formato vem do conteúdo, não da extensão: o armazenamento recusa PNG/JPEG de fachada. */
export function mimeDaImagem(caminho: string, dados: Uint8Array): string | null {
  const comeca = (...assinatura: number[]): boolean => assinatura.every((byte, i) => dados[i] === byte);
  if (comeca(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (comeca(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (comeca(0x25, 0x50, 0x44, 0x46, 0x2d)) return MIME_PDF;
  return extensaoDe(caminho) === '.svg' ? MIME_SVG : null;
}

/** Pastas do `\graphicspath`, na ordem em que foram declaradas. */
export function pastasGraficasDe(texto: string): string[] {
  return [...texto.matchAll(GRAPHICSPATH)]
    .flatMap(([, grupo]) => [...grupo.matchAll(/\{([^{}]*)\}/gu)].map(([, pasta]) => pasta.trim()))
    .filter((pasta) => pasta && !pasta.startsWith('/'));
}

interface Acervo {
  arquivos: ReadonlyMap<string, Uint8Array>;
  principal: string;
  pastasGraficas: readonly string[];
  coresTikz?: ReadonlyMap<string, string>;
  bibliotecasTikz?: readonly string[];
}

function localizarImagem(citada: string, arquivo: string, acervo: Acervo, porMinusculas: ReadonlyMap<string, string>): string | null {
  const nome = citada.replaceAll('"', '').trim();
  if (!nome || nome.startsWith('/')) return null;
  const bases = [diretorioDe(acervo.principal), diretorioDe(arquivo), ''];
  const pastas = ['', ...acervo.pastasGraficas];
  const caminhos = pastas.flatMap((pasta) => bases.map((base) => juntarCaminho(base, pasta, nome)))
    .filter((caminho): caminho is string => !!caminho);
  const tentativas = caminhos.flatMap((caminho) => [caminho, ...EXTENSOES_IMPLICITAS.map((extensao) => caminho + extensao)]);
  const exata = tentativas.find((caminho) => acervo.arquivos.has(caminho));
  if (exata) return exata;
  // Projeto feito em Windows ou macOS: o nome pode diferir só em maiúsculas.
  const semCaixa = tentativas.find((caminho) => porMinusculas.has(caminho.toLowerCase()));
  return semCaixa ? porMinusculas.get(semCaixa.toLowerCase())! : null;
}

/** Troca o caminho citado de cada figura pelo caminho no ZIP ('' sem imagem utilizável) e junta os arquivos. */
export function resolverImagens(
  blocos: readonly BlocoComFonte[], acervo: Acervo, avisos: AvisoImportacaoLatex[],
): { blocos: BlocoComFonte[]; assets: Record<string, ImagemImportada> } {
  const porMinusculas = new Map([...acervo.arquivos.keys()].map((caminho) => [caminho.toLowerCase(), caminho]));
  const assets: Record<string, ImagemImportada> = {};
  const codificador = new TextEncoder();
  let total = 0;
  let contadorTikz = 0;

  const usar = (citada: string, fonte: BlocoComFonte['fonte']): string => {
    const avisar = (codigo: string, mensagem: string): string => { avisos.push({ codigo, mensagem, ...fonte }); return ''; };
    const caminho = localizarImagem(citada, fonte?.arquivo ?? acervo.principal, acervo, porMinusculas);
    if (!caminho) return avisar('imagem_ausente', `Imagem ausente no ZIP: ${citada}`);
    if (Object.hasOwn(assets, caminho)) return caminho;
    const dados = acervo.arquivos.get(caminho)!;
    const mime = mimeDaImagem(caminho, dados);
    if (!mime) {
      return avisar('imagem_formato_nao_suportado',
        `Formato de imagem não importado: ${caminho}. Converta para PNG e escolha o arquivo no bloco da figura.`);
    }
    total += dados.byteLength;
    if (total > MAX_IMAGENS_BYTES) throw new ErroImportacaoLatex('As imagens referenciadas excedem o limite total de 240 MB.');
    assets[caminho] = { mime, dados };
    return caminho;
  };

  const usarTikz = (tikzFonte: string, fonte: BlocoComFonte['fonte']): string => {
    const sanitizado = sanitizarFonteTikz(tikzFonte, {
      cores: acervo.coresTikz,
      bibliotecas: acervo.bibliotecasTikz,
    });
    if (!sanitizado.ok) {
      avisos.push({
        codigo: 'tikz_nao_sanitizado',
        mensagem: `Diagrama TikZ ignorado por segurança: ${sanitizado.motivo}`,
        ...fonte,
      });
      return '';
    }
    contadorTikz += 1;
    const chave = `${PASTA_TIKZ}figura-${contadorTikz}.tikz`;
    const dados = codificador.encode(JSON.stringify(sanitizado.dados));
    assets[chave] = { mime: MIME_TIKZ, dados };
    return chave;
  };

  const resolverFigura = <T extends { imagem: string; tikzFonte?: string }>(fig: T, fonte: BlocoComFonte['fonte']): T => {
    if (fig.imagem) return { ...fig, imagem: usar(fig.imagem, fonte) };
    if (fig.tikzFonte) return { ...fig, imagem: usarTikz(fig.tikzFonte, fonte) };
    return fig;
  };

  return {
    blocos: blocos.map((bloco) => {
      if (bloco.tipo === 'figura') return resolverFigura(bloco, bloco.fonte);
      if (bloco.tipo === 'prancha') {
        return { ...bloco, subfiguras: bloco.subfiguras.map((sub) => resolverFigura(sub, bloco.fonte)) };
      }
      return bloco;
    }),
    assets,
  };
}

/** Resolve também imagens incluídas por macros que só o TeX expandiu. */
export function resolverFigurasCompiladas(arquivos: ReadonlyMap<string, Uint8Array>, principal: string,
  assets: Record<string, ImagemImportada>) {
  let total = Object.values(assets).reduce((s, a) => s + a.dados.byteLength, 0);
  const pasta = diretorioDe(principal);
  return (nome: string, pagina = 1): string | null => {
    const relativo = juntarCaminho(pasta, nome);
    let caminho = relativo && arquivos.has(relativo) ? relativo : nome;
    if (!arquivos.has(caminho)) {
      const opcoes = [...arquivos.keys()].filter(k => k.endsWith('/' + nome));
      if (opcoes.length !== 1) return null;
      caminho = opcoes[0];
    }
    const dados = arquivos.get(caminho);
    if (!dados) return null;
    const mime = mimeDaImagem(caminho, dados);
    if (!mime) return null;
    const paginaPdf = mime === MIME_PDF && Number.isInteger(pagina) && pagina > 1 ? pagina : undefined;
    const chave = paginaPdf ? caminho + '#page=' + paginaPdf : caminho;
    if (!Object.hasOwn(assets, chave)) {
      total += dados.byteLength;
      if (total > MAX_IMAGENS_BYTES) throw new ErroImportacaoLatex('As imagens referenciadas excedem o limite total de 240 MB.');
      assets[chave] = { mime, dados, paginaPdf };
    }
    return chave;
  };
}
