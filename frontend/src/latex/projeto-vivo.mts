/**
 * Mantém a folha e os arquivos `.tex` originais de um projeto importado em acordo.
 *
 * Os arquivos são a fonte; a folha é uma leitura deles. Editar o código relê o projeto
 * inteiro (dezenas de ms) e muda só os blocos que mudaram, com os mesmos ids. Editar a
 * folha procura o trecho no arquivo, troca só aquelas palavras e RELÊ: se a leitura não
 * der exatamente o que está na folha, o arquivo volta ao que era e a pessoa é avisada.
 * Nenhum palpite fica gravado no fonte.
 */
import { paraLaTeX } from '../inline.ts';
import { TIPO_BLOCO } from '../constants.ts';
import { arquivosDoProjeto, bytesDoTexto, ehEstrutural, escreverArquivo, type BlocoDeArquivo } from './arquivos-projeto.mts';
import type { Faixa } from './faixas.mts';
import { apontarImagens, blocosDoProjeto } from './blocos.mts';
import { PASTA_TIKZ, type ImagemImportada } from './imagens.mts';
import { lerGrupo } from './leitura.mts';
import { escaparRegex, remendo } from './remendo.mts';
import { analisarArquivos, type FonteLinha } from './projeto.mts';

export interface ImagemGuardada { url: string; largura?: number; altura?: number }
/** Caminho no projeto (ou `tikz:<resumo>`) → imagem já convertida para a folha. */
export type ImagensDoProjeto = Record<string, ImagemGuardada>;

export interface BlocoDaFolha extends BlocoDeArquivo { coluna?: string; arquivo?: string }
export interface BlocoLido extends BlocoDaFolha { fonte: FonteLinha | null }

export interface Leitura {
  blocos: BlocoLido[];
  /** Desenhos TikZ e imagens que ainda não têm versão para a folha. */
  semImagem: Array<{ chave: string; imagem: ImagemImportada }>;
}

/** O nome do desenho (`figura-3.tikz`) muda quando entra outro antes dele; o conteúdo não. */
export function chaveDaImagem(caminho: string, { dados }: ImagemImportada): string {
  if (!caminho.startsWith(PASTA_TIKZ)) return caminho;
  let h = 0x811c9dc5;
  for (const byte of dados) h = Math.imul(h ^ byte, 16777619);
  return `tikz:${(h >>> 0).toString(16)}-${dados.length}`;
}

/** Só a assinatura importa na releitura: a imagem em si já foi convertida. */
const ASSINATURA_PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);

export function lerProjeto(
  blocos: readonly BlocoDaFolha[], principal: string, imagens: ImagensDoProjeto, gerarId: () => string,
): Leitura {
  const entradas = new Map([...arquivosDoProjeto(blocos)].map(([caminho, { texto }]) => (
    [caminho, texto === undefined ? ASSINATURA_PNG : bytesDoTexto(texto)] as const)));
  const projeto = analisarArquivos(entradas, principal);
  const { blocks, origensBlocos } = blocosDoProjeto(projeto, gerarId);
  const urls = new Map<string, string>();
  const dimensoes = new Map<string, { largura: number; altura: number }>();
  const semImagem: Leitura['semImagem'] = [];
  for (const [caminho, imagem] of Object.entries(projeto.assets)) {
    const chave = chaveDaImagem(caminho, imagem);
    const guardada = imagens[chave];
    if (!guardada) { semImagem.push({ chave, imagem }); continue; }
    urls.set(caminho, guardada.url);
    if (guardada.largura && guardada.altura) dimensoes.set(caminho, { largura: guardada.largura, altura: guardada.altura });
  }
  return {
    semImagem,
    blocos: apontarImagens(blocks, urls, dimensoes).map((bloco) => ({ ...bloco, fonte: origensBlocos[bloco.id] ?? null })),
  };
}

// ---------------------------------------------------------------------------
// Identidade dos blocos entre duas leituras
// ---------------------------------------------------------------------------

/** Os ids internos das células de prancha são novos a cada leitura e não contam como mudança. */
const texto = (valor: unknown): string => JSON.stringify(valor, (chave, v) => (chave === 'id' ? undefined : v)) ?? '';
const assinatura = (bloco: BlocoDaFolha): string => `${bloco.tipo}|${bloco.coluna ?? ''}|${texto(bloco.dados)}`;

/** Pares `[i, j]` da maior subsequência comum, com o começo e o fim iguais resolvidos sem tabela. */
export function alinhar(a: readonly string[], b: readonly string[]): Array<[number, number]> {
  let inicio = 0;
  while (inicio < a.length && inicio < b.length && a[inicio] === b[inicio]) inicio += 1;
  let fim = 0;
  while (fim < a.length - inicio && fim < b.length - inicio && a[a.length - 1 - fim] === b[b.length - 1 - fim]) fim += 1;
  const n = a.length - inicio - fim;
  const m = b.length - inicio - fim;
  const pares: Array<[number, number]> = Array.from({ length: inicio }, (_, i) => [i, i]);
  if (n && m && n * m <= 4_000_000) {
    const tabela = new Uint16Array((n + 1) * (m + 1));
    const em = (i: number, j: number): number => i * (m + 1) + j;
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        tabela[em(i, j)] = a[inicio + i] === b[inicio + j]
          ? tabela[em(i + 1, j + 1)] + 1 : Math.max(tabela[em(i + 1, j)], tabela[em(i, j + 1)]);
      }
    }
    for (let i = 0, j = 0; i < n && j < m;) {
      if (a[inicio + i] === b[inicio + j]) { pares.push([inicio + i, inicio + j]); i += 1; j += 1; }
      else if (tabela[em(i + 1, j)] >= tabela[em(i, j + 1)]) i += 1;
      else j += 1;
    }
  }
  for (let k = fim; k > 0; k -= 1) pares.push([a.length - k, b.length - k]);
  return pares;
}

/** Dá à leitura nova os ids da anterior: blocos iguais primeiro, depois os do mesmo tipo entre eles. */
export function casarLeituras(antes: readonly BlocoLido[], depois: readonly BlocoLido[]): BlocoLido[] {
  const saida = depois.map((bloco) => ({ ...bloco }));
  let i0 = 0;
  let j0 = 0;
  for (const [i, j] of [...alinhar(antes.map(assinatura), depois.map(assinatura)), [antes.length, depois.length] as [number, number]]) {
    let cursor = i0;
    for (let k = j0; k < j; k += 1) {
      let achado = cursor;
      while (achado < i && antes[achado].tipo !== saida[k].tipo) achado += 1;
      if (achado < i) { saida[k].id = antes[achado].id; cursor = achado + 1; }
    }
    if (i < antes.length) saida[j].id = antes[i].id;
    i0 = i + 1;
    j0 = j + 1;
  }
  return saida;
}

/**
 * Na abertura do projeto: devolve os ids da folha, pela linha de origem guardada na última
 * sincronização. `apagados` traz os que a folha já não tem; o que não casa com nada é código
 * que a folha ainda não conhece e entra nela, em vez de ser tomado por bloco apagado.
 */
export function casarPorOrigem(
  lidos: readonly BlocoLido[], folha: readonly BlocoDaFolha[], origens: Readonly<Record<string, FonteLinha>>,
): { lidos: BlocoLido[]; novos: Set<string> } {
  const filas = new Map<string, string[]>();
  const onde = (fonte: FonteLinha | null | undefined): string => (fonte ? `${fonte.arquivo}:${fonte.linha}` : '');
  const entrar = (chave: string, id: string): void => { (filas.get(chave) ?? filas.set(chave, []).get(chave)!).push(id); };
  const naFolha = new Set(folha.map((bloco) => bloco.id));
  for (const bloco of folha) if (!ehEstrutural(bloco)) entrar(`${bloco.tipo}|${onde(origens[bloco.id])}`, bloco.id);
  for (const [id, fonte] of Object.entries(origens)) if (!naFolha.has(id)) entrar(`apagado|${onde(fonte)}`, id);
  const novos = new Set<string>();
  const saida = lidos.map((bloco) => {
    const id = filas.get(`${bloco.tipo}|${onde(bloco.fonte)}`)?.shift()
      ?? (bloco.fonte ? filas.get(`apagado|${onde(bloco.fonte)}`)?.shift() : undefined);
    if (id === undefined) novos.add(bloco.id);
    return id === undefined ? bloco : { ...bloco, id };
  });
  return { lidos: saida, novos };
}

export const origensDe = (lidos: readonly BlocoLido[]): Record<string, FonteLinha> =>
  Object.fromEntries(lidos.flatMap(({ id, fonte }) => (fonte ? [[id, fonte]] : [])));

// ---------------------------------------------------------------------------
// Código → folha
// ---------------------------------------------------------------------------

/**
 * Leva à folha o que mudou entre duas leituras. O que só existe na folha (largura ajustada,
 * papel de material, bloco sem equivalente no código) continua onde estava.
 */
export function codigoParaFolha<T extends BlocoDaFolha>(
  folha: readonly T[], antes: readonly BlocoLido[], depois: readonly BlocoLido[],
): T[] {
  const anterior = new Map(antes.map((bloco) => [bloco.id, bloco]));
  const atual = new Map(folha.map((bloco) => [bloco.id, bloco]));
  const vivos = new Set(depois.map((bloco) => bloco.id));
  const presos = new Map<string, T[]>([['', []]]);
  let ancora = '';
  for (const bloco of folha) {
    if (vivos.has(bloco.id)) { ancora = bloco.id; presos.set(ancora, []); }
    else if (!anterior.has(bloco.id)) presos.get(ancora)!.push(bloco);
  }
  const saida: T[] = [...presos.get('')!];
  for (const novo of depois) {
    const velho = anterior.get(novo.id);
    const naFolha = atual.get(novo.id);
    if (!velho) {
      const copia: BlocoDaFolha & { fonte?: FonteLinha | null } = { ...novo };
      delete copia.fonte;
      saida.push(copia as T);
    } else if (naFolha) {
      const dados = { ...naFolha.dados };
      let mudou = false;
      for (const campo of new Set([...Object.keys(velho.dados), ...Object.keys(novo.dados)])) {
        if (texto(velho.dados[campo]) === texto(novo.dados[campo])) continue;
        mudou = true;
        if (campo in novo.dados) dados[campo] = novo.dados[campo];
        else delete dados[campo];
      }
      if (novo.tipo === TIPO_BLOCO.REFERENCIA && velho.dados.bibtex !== novo.dados.bibtex && dados.textoManual) {
        delete dados.textoManual;
      }
      saida.push(mudou ? { ...naFolha, dados } : naFolha);
    }
    saida.push(...(presos.get(novo.id) ?? []));
  }
  return saida;
}

// ---------------------------------------------------------------------------
// Folha → código
// ---------------------------------------------------------------------------

interface Troca { arquivo: string; de: number; ate: number; texto: string }

/** Compara como o LaTeX lê: espaço a mais não conta; parágrafo e item de lista, sim. */
const normal = (campo: string, s: string): string => campo === 'codigo' ? s.trimEnd() :
  s.split(campo === 'itens' ? /\n/u : /\n\s*\n/u).map((parte) => parte.replace(/\s+/gu, ' ').trim()).filter(Boolean).join('\n');

const offsetDaLinha = (fonte: string, linha: number): number => {
  let pos = 0;
  for (let n = 1; n < linha; n += 1) {
    const quebra = fonte.indexOf('\n', pos);
    if (quebra < 0) return fonte.length;
    pos = quebra + 1;
  }
  return pos;
};

const TITULO = /\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?\s*(?:\[[^\]]*\]\s*)?(?=\{)/u;
const DENTRO_DO_PARAGRAFO = new Set<string>([TIPO_BLOCO.NOTA_LATERAL]);

/** O trecho que o bloco ocupa no arquivo, para apagar, mover ou inserir depois dele. */
export function regiaoDoBloco(fonte: string, linha: number, tipo: string): { de: number; ate: number } {
  const de = offsetDaLinha(fonte, linha);
  const fimDaLinha = (pos: number): number => { const n = fonte.indexOf('\n', pos); return n < 0 ? fonte.length : n; };
  const primeira = fonte.slice(de, fimDaLinha(de));
  const titulo = TITULO.exec(primeira);
  if (titulo) {
    let fim = lerGrupo(fonte, de + titulo.index + titulo[0].length)?.fim ?? fimDaLinha(de);
    const etiqueta = /^\s*\\label\s*(?=\{)/u.exec(fonte.slice(fim));
    if (etiqueta) fim = lerGrupo(fonte, fim + etiqueta[0].length)?.fim ?? fim;
    return { de: de + titulo.index, ate: fim };
  }
  const abre = /\\begin\s*\{([^{}]+)\}/u.exec(primeira);
  if (abre && tipo !== TIPO_BLOCO.PARAGRAFO) {
    let fundo = 0;
    const marcas = new RegExp(`\\\\(begin|end)\\s*\\{${escaparRegex(abre[1])}\\}`, 'gu');
    marcas.lastIndex = de + abre.index;
    for (let m = marcas.exec(fonte); m; m = marcas.exec(fonte)) {
      fundo += m[1] === 'begin' ? 1 : -1;
      if (!fundo) return { de: de + abre.index, ate: m.index + m[0].length };
    }
  }
  if (tipo === TIPO_BLOCO.REFERENCIA) {
    const chave = fonte.indexOf('{', de);
    return { de, ate: (chave >= 0 && lerGrupo(fonte, chave)?.fim) || fimDaLinha(de) };
  }
  const resto = /\n[ \t]*(?:\n|\\(?:begin|end|part|chapter|section|subsection|subsubsection|paragraph|input|include)\b)|$/u.exec(fonte.slice(de))!;
  return { de, ate: de + resto.index };
}

const COMANDO_PADRAO: Record<string, string> = {
  [TIPO_BLOCO.CAPITULO]: 'section', [TIPO_BLOCO.SECAO]: 'subsection', [TIPO_BLOCO.SUBSECAO]: 'subsubsection', [TIPO_BLOCO.SUBSUBSECAO]: 'paragraph',
};
const COMANDO_COM_CAPITULO: Record<string, string> = {
  [TIPO_BLOCO.CAPITULO]: 'chapter', [TIPO_BLOCO.SECAO]: 'section', [TIPO_BLOCO.SUBSECAO]: 'subsection', [TIPO_BLOCO.SUBSUBSECAO]: 'subsubsection',
};

/** LaTeX comum de um bloco novo. O `toTeX` do editor usa macros do pacote, que o projeto importado não tem. */
export function latexComum({ tipo, dados }: BlocoDaFolha, temCapitulos: boolean): string | null {
  const t = (campo: string): string => String(dados[campo] ?? '');
  const etiqueta = t('etiqueta') ? `\\label{${t('etiqueta')}}` : '';
  const comando = dados.parte ? 'part' : (temCapitulos ? COMANDO_COM_CAPITULO : COMANDO_PADRAO)[tipo];
  if (comando) return `\\${comando}${dados.semNumero ? '*' : ''}{${paraLaTeX(t('titulo'))}}${etiqueta}`;
  switch (tipo) {
    case TIPO_BLOCO.PARAGRAFO: return paraLaTeX(t('texto')) || null;
    case TIPO_BLOCO.EQUACAO: {
      const ambiente = dados.numerada === 'nao' ? 'equation*' : 'equation';
      return `\\begin{${ambiente}}${etiqueta}\n  ${t('latex').trim()}\n\\end{${ambiente}}`;
    }
    case TIPO_BLOCO.LISTA: {
      const ambiente = dados.marcada === 'nao' ? 'enumerate' : 'itemize';
      const itens = t('itens').split('\n').filter((item) => item.trim()).map((item) => `  \\item ${paraLaTeX(item)}`);
      return itens.length ? `\\begin{${ambiente}}\n${itens.join('\n')}\n\\end{${ambiente}}` : null;
    }
    case TIPO_BLOCO.CITACAO: return `\\begin{quote}\n${paraLaTeX(t('texto'))}\n\\end{quote}`;
    case TIPO_BLOCO.CODIGO: return `\\begin{verbatim}\n${t('codigo')}\n\\end{verbatim}`;
    case TIPO_BLOCO.REFERENCIA: return t('bibtex').trim() || null;
    default: return null;
  }
}

/** Campos cujo texto existe no `.tex`. Os demais (largura, papel, tema) são ajustes só da folha. */
const CAMPOS_DE_TEXTO = new Set(['texto', 'titulo', 'subtitulo', 'itens', 'latex', 'codigo', 'legenda', 'credito', 'corpo',
  'autor', 'bibtex', 'legendaFigura', 'descricao', 'tabela', 'etiqueta', 'data']);
const CAMPOS_CRUS = new Set(['latex', 'codigo', 'bibtex', 'etiqueta']);

interface Diferenca { campo: string; velho: string; novo: string }

function diferencas(velho: unknown, novo: unknown, campo = '', dentro = false): Diferenca[] {
  if (typeof velho === 'string' && typeof novo === 'string') {
    return dentro && velho !== novo ? [{ campo, velho, novo }] : [];
  }
  if (!velho || !novo || typeof velho !== 'object' || typeof novo !== 'object') return [];
  return Object.keys(velho).flatMap((chave) => diferencas(
    (velho as Record<string, unknown>)[chave], (novo as Record<string, unknown>)[chave],
    Array.isArray(velho) ? campo : chave, dentro || CAMPOS_DE_TEXTO.has(chave),
  ));
}

function diferencasDeTexto(velho: BlocoDaFolha, novo: BlocoDaFolha): Diferenca[] {
  const todas = diferencas(velho.dados, novo.dados).filter((d) => normal(d.campo, d.velho) !== normal(d.campo, d.novo));
  // Na referência, os campos da ficha saem da entrada BibTeX: quando ela mudou, basta ela.
  const entrada = todas.filter((d) => d.campo === 'bibtex');
  return entrada.length ? entrada : todas;
}

export interface ResultadoFolha<T> { origemRecusada?: FonteLinha; blocos: T[]; lidos: BlocoLido[]; avisos: string[]; recusados: string[]; mudou: boolean }

const MAX_TENTATIVAS = 60;

/**
 * Leva aos arquivos o que a folha mudou desde a última leitura. `ignorar` traz as edições já
 * recusadas (id + conteúdo), para não tentar de novo a cada tecla.
 */
export function folhaParaCodigo<T extends BlocoDaFolha>(
  folha: readonly T[], antes: readonly BlocoLido[], reler: (blocos: readonly T[]) => BlocoLido[],
  ignorar: ReadonlySet<string> = new Set(),
): ResultadoFolha<T> {
  let blocos = [...folha];
  let lidos = [...antes];
  const avisos = new Set<string>();
  const recusados: string[] = [];
  let mudou = false;
  let tentativas = 0;
  let origemRecusada: FonteLinha | undefined;
  const naFolha = new Map(folha.map((bloco) => [bloco.id, bloco]));
  const fonteDe = (arquivo: string): string => arquivosDoProjeto(blocos).get(arquivo)?.texto ?? '';
  const temCapitulos = [...arquivosDoProjeto(blocos).values()].some((a) => /^[^%\n]*\\chapter\b/mu.test(a.texto ?? ''));

  const aplicar = (trocas: Troca[], conferir: (novos: BlocoLido[]) => boolean, falha?: (motivo: string) => void): boolean => {
    if (!trocas.length) return false;
    if (tentativas >= MAX_TENTATIVAS) {
      falha?.('O editor atingiu o limite de verificações nesta atualização.');
      return false;
    }
    tentativas += 1;
    let proximos = blocos;
    for (const troca of [...trocas].sort((a, b) => b.de - a.de)) {
      const fonte = arquivosDoProjeto(proximos).get(troca.arquivo)?.texto;
      if (fonte === undefined) {
        falha?.('O arquivo de origem não está disponível.');
        return false;
      }
      proximos = escreverArquivo(proximos, troca.arquivo, fonte.slice(0, troca.de) + troca.texto + fonte.slice(troca.ate));
    }
    let novos: BlocoLido[];
    try { novos = casarLeituras(lidos, reler(proximos)); } catch {
      falha?.('O editor não conseguiu ler o LaTeX após a substituição.');
      return false;
    }
    if (!conferir(novos)) return false;
    blocos = proximos;
    lidos = novos;
    mudou = true;
    return true;
  };
  const recusar = (chave: string, aviso: string): void => { recusados.push(chave); avisos.add(aviso); };
  /** Fora os citados, todos os blocos têm de ler igual a antes. */
  const restoIgual = (novos: readonly BlocoLido[], menos: ReadonlySet<string>): boolean => {
    const velhos = new Map(lidos.map((bloco) => [bloco.id, assinatura(bloco)]));
    return novos.every((bloco) => menos.has(bloco.id) || velhos.get(bloco.id) === assinatura(bloco));
  };

  // 1. Textos alterados.
  const alterados = lidos.flatMap((lido) => {
    const atual = naFolha.get(lido.id);
    if (!atual) return [];
    const difs = diferencasDeTexto(lido, atual);
    const chave = `${lido.id}|${texto(difs)}`;
    return difs.length && !ignorar.has(chave) ? [{ id: lido.id, atual, difs, chave }] : [];
  });
  const trocasDe = (id: string, difs: Diferenca[]): Troca[] | null => {
    const i = lidos.findIndex((bloco) => bloco.id === id);
    const { fonte } = lidos[i];
    const alvos = fonte ? [fonte.arquivo] : [...arquivosDoProjeto(blocos).values()].filter((a) => a.caminho.endsWith('.tex')).map((a) => a.caminho);
    const trocas: Troca[] = [];
    for (const { campo, velho, novo } of difs) {
      const emTeX = CAMPOS_CRUS.has(campo) ? (s: string) => s : paraLaTeX;
      let achada: Troca | null = null;
      for (const arquivo of alvos) {
        const codigo = fonteDe(arquivo);
        const de = fonte ? offsetDaLinha(codigo, fonte.linha) : 0;
        const seguinte = fonte && lidos.slice(i + 1).find((b) => b.fonte?.arquivo === arquivo && b.fonte.linha > fonte.linha && !DENTRO_DO_PARAGRAFO.has(b.tipo));
        const ate = seguinte ? offsetDaLinha(codigo, seguinte.fonte!.linha) : codigo.length;
        const r = remendo(codigo.slice(de, ate), emTeX(velho), emTeX(novo)) ?? remendo(codigo.slice(de, ate), velho, novo);
        if (r) { achada = { arquivo, de: de + r.de, ate: de + r.ate, texto: r.texto }; break; }
      }
      if (!achada) return null;
      trocas.push(achada);
    }
    return trocas;
  };
  const leComoNaFolha = (novos: readonly BlocoLido[], alvo: { id: string; atual: BlocoDaFolha; difs: Diferenca[] }): boolean => {
    const lido = novos.find((bloco) => bloco.id === alvo.id);
    if (!lido) return false;
    // Na referência, o campo editado muda a entrada BibTeX inteira; confere só o que a pessoa tocou.
    const tocados = new Set(alvo.difs.map((d) => d.campo));
    return diferencasDeTexto(lido, alvo.atual).every((d) => alvo.atual.tipo === TIPO_BLOCO.REFERENCIA && !tocados.has(d.campo)
      ? d.campo === 'bibtex' : false);
  };
  /** A ficha da folha passa a citar a entrada que está no `.bib`. */
  const acertarBibtex = (id: string): void => {
    const bibtex = lidos.find((bloco) => bloco.id === id)?.dados.bibtex;
    blocos = blocos.map((bloco) => (bloco.id === id && bloco.tipo === TIPO_BLOCO.REFERENCIA && bloco.dados.bibtex !== bibtex
      ? { ...bloco, dados: { ...bloco.dados, bibtex } } : bloco));
  };
  const prontas = alterados.map((alvo) => trocasDe(alvo.id, alvo.difs));
  const todos = new Set(alterados.map((alvo) => alvo.id));
  const emLote = alterados.length > 1 && prontas.every(Boolean) && aplicar(prontas.flatMap((t) => t!), (novos) => (
    novos.length === lidos.length && restoIgual(novos, todos) && alterados.every((alvo) => leComoNaFolha(novos, alvo))));
  if (emLote) for (const alvo of alterados) acertarBibtex(alvo.id);
  else {
    for (const alvo of alterados) {
      const so = new Set([alvo.id]);
      let motivo = 'O editor não encontrou uma correspondência única para o texto original no código.';
      const conferir = (novos: BlocoLido[]): boolean => {
        if (novos.length !== lidos.length) motivo = 'A substituição mudaria a quantidade de blocos do documento.';
        else if (!restoIgual(novos, so)) motivo = 'A substituição também alteraria outros trechos do documento.';
        else if (!leComoNaFolha(novos, alvo)) motivo = 'Ao reler o código, o editor não obteve o mesmo texto que você digitou.';
        else return true;
        return false;
      };
      if (aplicar(trocasDe(alvo.id, alvo.difs) ?? [], conferir, m => { motivo = m; })) { acertarBibtex(alvo.id); continue; }
      const motivoDaTroca = motivo;
      // Item novo de lista, parágrafo vazio: não há palavra para trocar, então reescreve o bloco.
      const { fonte } = lidos.find((bloco) => bloco.id === alvo.id)!;
      const inteiro = fonte && !DENTRO_DO_PARAGRAFO.has(alvo.atual.tipo) ? latexComum(alvo.atual, temCapitulos) : null;
      if (inteiro && fonte && aplicar([{ arquivo: fonte.arquivo, ...regiaoDoBloco(fonteDe(fonte.arquivo), fonte.linha, alvo.atual.tipo), texto: inteiro }], conferir)) continue;
      origemRecusada ??= fonte ?? undefined;
      const destino = fonte ? ` em ${fonte.arquivo}, linha ${fonte.linha}` : ' no código LaTeX';
      recusar(alvo.chave, `Alteração da folha não aplicada ao arquivo. ${motivoDaTroca} Edite o trecho${destino}.`);
    }
  }

  // 2. Blocos apagados.
  for (const lido of [...lidos]) {
    if (naFolha.has(lido.id) || ignorar.has(`${lido.id}|apagado`)) continue;
    const fonte = lidos.find((bloco) => bloco.id === lido.id)?.fonte;
    const codigo = fonte ? fonteDe(fonte.arquivo) : '';
    const regiao = fonte && regiaoDoBloco(codigo, fonte.linha, lido.tipo);
    const trocas = regiao ? [{ arquivo: fonte!.arquivo, ...regiao, ate: regiao.ate + /^[ \t]*\n?(?:[ \t]*\n)?/u.exec(codigo.slice(regiao.ate))![0].length, texto: '' }] : [];
    if (!aplicar(trocas, (novos) => novos.length === lidos.length - 1 && !novos.some((b) => b.id === lido.id) && restoIgual(novos, new Set()))) {
      recusar(`${lido.id}|apagado`, 'O bloco saiu da folha, mas o trecho continua no .tex.');
    }
  }

  // 3. Blocos novos, na ordem da folha.
  const conhecidos = new Set(antes.map((bloco) => bloco.id));
  let anterior: string | null = null;
  for (const bloco of folha) {
    if (ehEstrutural(bloco)) continue;
    if (conhecidos.has(bloco.id)) { if (!DENTRO_DO_PARAGRAFO.has(bloco.tipo)) anterior = bloco.id; continue; }
    const chave = `${bloco.id}|${texto(bloco.dados)}`;
    if (ignorar.has(chave)) continue;
    const codigoNovo = latexComum(bloco, temCapitulos);
    const ehReferencia = bloco.tipo === TIPO_BLOCO.REFERENCIA;
    const bib = ehReferencia ? [...arquivosDoProjeto(blocos).values()].find((a) => a.caminho.endsWith('.bib')) : undefined;
    const vizinho = lidos.find((b) => b.id === anterior && b.fonte && b.tipo !== TIPO_BLOCO.REFERENCIA)?.fonte;
    let troca: Troca | null = null;
    if (codigoNovo && bib) troca = { arquivo: bib.caminho, de: bib.texto!.length, ate: bib.texto!.length, texto: `\n${codigoNovo}\n` };
    else if (codigoNovo && vizinho && !ehReferencia) {
      const { ate } = regiaoDoBloco(fonteDe(vizinho.arquivo), vizinho.linha, naFolha.get(anterior!)!.tipo);
      troca = { arquivo: vizinho.arquivo, de: ate, ate, texto: `\n\n${codigoNovo}\n` };
    }
    const entrou = troca && aplicar([troca], (novos) => {
      const ids = new Set(lidos.map((b) => b.id));
      const extras = novos.filter((b) => !ids.has(b.id));
      if (novos.length !== lidos.length + 1 || extras.length !== 1 || extras[0].tipo !== bloco.tipo) return false;
      if (!restoIgual(novos, new Set([extras[0].id]))) return false;
      extras[0].id = bloco.id;
      return true;
    });
    if (entrou) { conhecidos.add(bloco.id); anterior = bloco.id; }
    else if (codigoNovo !== null || !['', undefined].includes(bloco.tipo)) recusar(chave, 'O bloco novo existe só na folha: não há equivalente no .tex.');
  }

  // 4. Ordem trocada.
  const ordemFolha = folha.filter((b) => lidos.some((l) => l.id === b.id)).map((b) => b.id);
  const ordemLida = lidos.filter((l) => naFolha.has(l.id)).map((l) => l.id);
  const parados = new Set(alinhar(ordemFolha, ordemLida).map(([i]) => ordemFolha[i]));
  ordemFolha.forEach((id, i) => {
    const chave = `${id}|movido|${ordemFolha[i - 1] ?? ''}`;
    if (parados.has(id) || ignorar.has(chave)) return;
    const bloco = lidos.find((b) => b.id === id)!;
    const destino = lidos.find((b) => b.id === ordemFolha[i - 1])?.fonte;
    if (bloco.fonte && destino) {
      const origem = regiaoDoBloco(fonteDe(bloco.fonte.arquivo), bloco.fonte.linha, bloco.tipo);
      const trecho = fonteDe(bloco.fonte.arquivo).slice(origem.de, origem.ate);
      const { ate } = regiaoDoBloco(fonteDe(destino.arquivo), destino.linha, naFolha.get(ordemFolha[i - 1])!.tipo);
      const ok = aplicar([
        { arquivo: bloco.fonte.arquivo, ...origem, texto: '' },
        { arquivo: destino.arquivo, de: ate, ate, texto: `\n\n${trecho}\n` },
      ], (novos) => {
        const posicao = novos.findIndex((b) => assinatura(b) === assinatura(bloco));
        if (novos.length !== lidos.length || posicao < 0) return false;
        novos[posicao].id = id;
        return novos[posicao - 1]?.id === ordemFolha[i - 1] && restoIgual(novos, new Set([id]));
      });
      if (ok) return;
    }
    recusar(chave, 'A ordem mudou só na folha: não consegui mover o trecho no .tex.');
  });

  return { blocos: blocos as T[], lidos, avisos: [...avisos], recusados, mudou, origemRecusada };
}

/** Onde cada bloco está no arquivo aberto, para ligar o cursor à folha. */
export function faixasDosLidos(lidos: readonly BlocoLido[], caminho: string, fonte: string): Faixa[] {
  const pontos = lidos.filter((bloco) => bloco.fonte?.arquivo === caminho).map(({ id, fonte: f }) => ({ id, linha: f!.linha }))
    .sort((a, b) => a.linha - b.linha);
  const inicios = [0];
  for (let i = fonte.indexOf('\n'); i >= 0; i = fonte.indexOf('\n', i + 1)) inicios.push(i + 1);
  const de = (linha: number): number => inicios[linha - 1] ?? fonte.length;
  return pontos.map(({ id, linha }, i) => ({ id, de: de(linha), ate: i + 1 < pontos.length ? de(pontos[i + 1].linha) - 1 : fonte.length }))
    .filter((faixa) => faixa.ate > faixa.de);
}
