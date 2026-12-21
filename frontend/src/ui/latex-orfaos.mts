/**
 * Detecção de imagens e arquivos `.tex` órfãos em projetos LaTeX.
 *
 * Parte do arquivo principal (e de arquivos de classe/estilo `.cls`/`.sty`/`.def`/`.cfg`)
 * e percorre recursivamente todas as referências (`\input`, `\include`, `\subfile`,
 * `\import`, `\includegraphics`, `\includepdf`, `\includesvg`, etc.), respeitando
 * `\graphicspath` e omitindo comentários `%`.
 */

export interface ArquivoProjetoOrfao {
  caminho: string;
  texto?: string;
  asset?: string;
}

export interface ResultadoOrfaos {
  imagens: string[];
  tex: string[];
  emUso: number;
}

const EXT_IMAGEM = /\.(?:png|jpe?g|pdf|svg|eps|webp|gif|bmp|tiff?)$/iu;
const EXT_TEX = /\.(?:tex|ltx|tikz|pgf)$/iu;
const EXT_RAIZ_ESTILO = /\.(?:cls|sty|clo|def|cfg)$/iu;
const EXT_CANDIDATAS = ['.tex', '.ltx', '.tikz', '.pgf', '.pdf', '.png', '.jpg', '.jpeg', '.svg', '.eps', '.webp', '.gif'];

function semComentarios(texto: string): string {
  return texto.replace(/(^|[^\\])%[^\n]*/gu, '$1');
}

function pastaDe(caminho: string): string {
  const i = caminho.lastIndexOf('/');
  return i >= 0 ? caminho.slice(0, i) : '';
}

function normalizarCaminho(bruto: string): string {
  const limpo = bruto.trim().replace(/^["']|["']$/gu, '').replace(/\\/gu, '/');
  const partes: string[] = [];
  for (const seg of limpo.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (partes.length) partes.pop();
    } else {
      partes.push(seg);
    }
  }
  return partes.join('/');
}

function extrairGraphicsPaths(limpo: string): string[] {
  const caminhos: string[] = [];
  const re = /\\graphicspath\s*\{((?:\s*\{[^{}]*\}\s*)+)\}/gu;
  for (const m of limpo.matchAll(re)) {
    for (const sub of m[1].matchAll(/\{([^{}]+)\}/gu)) {
      const dir = normalizarCaminho(sub[1]);
      if (dir) caminhos.push(dir);
    }
  }
  return caminhos;
}

function extrairReferencias(limpo: string): string[] {
  const refs: string[] = [];

  // \includegraphics*?[...]{path}, \includesvg[...]{path}, \includepdf[...]{path}, \pgfimage[...]{path}, \lstinputlisting[...]{path}, \verbatiminput{path}
  const reOpt = /\\(?:includegraphics|includesvg|includepdf|pgfimage|lstinputlisting|verbatiminput|VerbatimInput)\*?(?:\s*\[[^\]]*\])*\s*\{([^{}]+)\}/gu;
  for (const m of limpo.matchAll(reOpt)) refs.push(m[1]);

  // \inputminted[...]{lang}{path}
  const reMinted = /\\inputminted(?:\s*\[[^\]]*\])*\s*\{[^{}]*\}\s*\{([^{}]+)\}/gu;
  for (const m of limpo.matchAll(reMinted)) refs.push(m[1]);

  // \input{path}, \include{path}, \subfile{path}, \IfFileExists{path}, \InputIfFileExists{path}
  const reSimples = /\\(?:input|include|subfile|IfFileExists|InputIfFileExists)\s*\{([^{}]+)\}/gu;
  for (const m of limpo.matchAll(reSimples)) refs.push(m[1]);

  // \input path (sem chaves)
  const reSemChaves = /\\input[ \t]+([^\s%{}]+)/gu;
  for (const m of limpo.matchAll(reSemChaves)) refs.push(m[1]);

  // \import{dir}{file}, \subimport{dir}{file}, \includefrom{dir}{file}, \subincludefrom{dir}{file}
  const reImport = /\\(?:sub)?(?:import|includefrom)\*?\s*\{([^{}]*)\}\s*\{([^{}]+)\}/gu;
  for (const m of limpo.matchAll(reImport)) {
    const dir = m[1].trim();
    const arq = m[2].trim();
    refs.push(dir ? `${dir}/${arq}` : arq);
  }

  return refs;
}

function resolverReferencia(
  refBruta: string,
  pastaFonte: string,
  graphicsPaths: readonly string[],
  porCaminho: ReadonlyMap<string, string>,
  porBase: ReadonlyMap<string, string[]>,
  porStem: ReadonlyMap<string, string[]>,
): string[] {
  const ref = refBruta.trim().replace(/^["']|["']$/gu, '');
  if (!ref) return [];

  // Fallback conservador quando o caminho usa macro (ex.: \figdir/grafico.png): casa pelo nome final.
  if (ref.includes('\\')) {
    const cauda = ref.slice(ref.lastIndexOf('/') + 1);
    if (cauda && !cauda.includes('\\')) {
      const lower = cauda.toLowerCase();
      return [...(porBase.get(lower) ?? []), ...(porStem.get(lower) ?? [])];
    }
    return [];
  }

  const bases = new Set<string>();
  const nRoot = normalizarCaminho(ref);
  if (nRoot) bases.add(nRoot);
  if (pastaFonte) {
    const nRel = normalizarCaminho(`${pastaFonte}/${ref}`);
    if (nRel) bases.add(nRel);
  }
  for (const gp of graphicsPaths) {
    const nGp = normalizarCaminho(`${gp}/${ref}`);
    if (nGp) bases.add(nGp);
    if (pastaFonte) {
      const nGpRel = normalizarCaminho(`${pastaFonte}/${gp}/${ref}`);
      if (nGpRel) bases.add(nGpRel);
    }
  }

  const achados = new Set<string>();
  for (const cand of bases) {
    const exato = porCaminho.get(cand.toLowerCase());
    if (exato) {
      achados.add(exato);
      continue;
    }
    for (const ext of EXT_CANDIDATAS) {
      const comExt = porCaminho.get(`${cand}${ext}`.toLowerCase());
      if (comExt) achados.add(comExt);
    }
  }
  return [...achados];
}

export function encontrarArquivosOrfaos(
  arquivos: Iterable<ArquivoProjetoOrfao>,
  arquivoPrincipal: string,
): ResultadoOrfaos {
  const lista = [...arquivos];
  const porCaminho = new Map<string, string>();
  const textos = new Map<string, string>();
  const porBase = new Map<string, string[]>();
  const porStem = new Map<string, string[]>();

  for (const arq of lista) {
    const norm = normalizarCaminho(arq.caminho);
    if (!norm) continue;
    porCaminho.set(norm.toLowerCase(), arq.caminho);
    if (typeof arq.texto === 'string') textos.set(arq.caminho, arq.texto);
    const base = norm.slice(norm.lastIndexOf('/') + 1).toLowerCase();
    const stem = base.replace(/\.[^.]+$/u, '');
    (porBase.get(base) ?? porBase.set(base, []).get(base)!).push(arq.caminho);
    (porStem.get(stem) ?? porStem.set(stem, []).get(stem)!).push(arq.caminho);
  }

  const graphicsPaths: string[] = [];
  const gpVistos = new Set<string>();
  const coletarGp = (texto: string): void => {
    for (const gp of extrairGraphicsPaths(semComentarios(texto))) {
      if (!gpVistos.has(gp)) {
        gpVistos.add(gp);
        graphicsPaths.push(gp);
      }
    }
  };

  // Coleta \graphicspath do principal e de classes/estilos antes do percurso.
  for (const arq of lista) {
    if (arq.caminho === arquivoPrincipal || EXT_RAIZ_ESTILO.test(arq.caminho)) {
      if (typeof arq.texto === 'string') coletarGp(arq.texto);
    }
  }

  const visitados = new Set<string>();
  const fila: string[] = [];
  const enfileirar = (caminho: string): void => {
    if (visitados.has(caminho)) return;
    visitados.add(caminho);
    fila.push(caminho);
  };

  if (arquivoPrincipal && porCaminho.has(normalizarCaminho(arquivoPrincipal).toLowerCase())) {
    enfileirar(porCaminho.get(normalizarCaminho(arquivoPrincipal).toLowerCase())!);
  }
  for (const arq of lista) {
    if (EXT_RAIZ_ESTILO.test(arq.caminho)) enfileirar(arq.caminho);
  }

  while (fila.length) {
    const atual = fila.shift()!;
    const texto = textos.get(atual);
    if (texto === undefined) continue;
    const limpo = semComentarios(texto);
    coletarGp(texto);
    const pasta = pastaDe(normalizarCaminho(atual));
    for (const ref of extrairReferencias(limpo)) {
      for (const destino of resolverReferencia(ref, pasta, graphicsPaths, porCaminho, porBase, porStem)) {
        enfileirar(destino);
      }
    }
  }

  const imagens: string[] = [];
  const tex: string[] = [];
  let emUso = 0;

  for (const arq of lista) {
    const ehImg = EXT_IMAGEM.test(arq.caminho);
    const ehTex = EXT_TEX.test(arq.caminho);
    if (!ehImg && !ehTex) continue;
    if (arq.caminho === arquivoPrincipal || visitados.has(arq.caminho)) {
      emUso += 1;
      continue;
    }
    if (ehImg) imagens.push(arq.caminho);
    else tex.push(arq.caminho);
  }

  imagens.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  tex.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return { imagens, tex, emUso };
}
