/**
 * Análise de um projeto LaTeX compactado, inteira no navegador: lê o ZIP, escolhe o
 * `.tex` principal, expande os includes (`includes.mts`), converte o texto em blocos neutros
 * (`parser.mts`) e recolhe imagens e bibliografias. Nada do projeto é executado.
 */
import { ErroImportacaoLatex, extrairConteudoZip, normalizarCaminhoSeguro } from './zip.mts';
import { decodificarTexto, extensaoDe } from './caminhos.mts';
import { resolverImagens, pastasGraficasDe } from './imagens.mts';
import type { ImagemImportada } from './imagens.mts';
import { extrairBibliotecasTikz, extrairDefinicoesCores } from '../tikz/sanitizar.mts';
import { expandirIncludes, fonteDaPosicao } from './includes.mts';
import { removerComentarios } from './leitura.mts';
import { pacotesLocais } from './pacotes.mts';
import { parseLatex } from './parser.mts';
import type { BlocoLatex, DocumentoLatex } from './tipos.mts';

export { ErroImportacaoLatex };
export type { ImagemImportada };

const MAX_BIB_BYTES = 4 * 1024 * 1024;

const EXTENSOES_DE_TEXTO = new Set(['.tex', '.ltx', '.tikz', '.pgf']);
const EXTENSOES_DE_ESTILO = new Set(['.sty', '.cls']);

const DOCUMENTO_COMPLETO = /\\documentclass\b[\s\S]*?\\begin\s*\{document\}/iu;
/** Capítulos do pacote `subfiles` e desenhos avulsos: completos, mas raramente o principal. */
const DOCUMENTO_AUXILIAR = /\\documentclass\s*(?:\[[^\]]*\])?\s*\{(?:subfiles|standalone)\}/u;
const COMANDO_BIBLIOGRAFICO = /\\(bibliographystyle|bibliography|addbibresource|printbibliography)(?![A-Za-z])\s*(?:\[([^\]]*)\]\s*)?(?:\{([^}]*)\})?/giu;
const USA_BIBLATEX = /\\usepackage(?:\[[^\]]*\])?\s*\{[^}]*\bbiblatex\b[^}]*\}/iu;

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export interface FonteLinha { arquivo: string; linha: number }

export interface AvisoImportacaoLatex {
  codigo: string;
  mensagem: string;
  trecho?: string;
  arquivo?: string;
  linha?: number;
}

export type BlocoComFonte = BlocoLatex & { fonte: FonteLinha | null };

/** Comando de aparência ou controle que não virou conteúdo. */
export interface DescarteComFonte { trecho: string; arquivo?: string; linha?: number }

export interface ProjetoLatex {
  candidatos: string[];
  arquivoPrincipal: string;
  includes: string[];
  meta: DocumentoLatex['meta'];
  modelo: DocumentoLatex['modelo'];
  blocos: BlocoComFonte[];
  avisos: AvisoImportacaoLatex[];
  citacoes: string[];
  descartes: DescarteComFonte[];
  /** Caminho no ZIP → imagem. As figuras dos blocos citam esse mesmo caminho. */
  assets: Record<string, ImagemImportada>;
  bibliografias: Array<{ arquivo: string; texto: string }>;
  comandosBibliograficos: Array<{ comando: string; opcoes: string; argumento: string }>;
  usaBiblatex: boolean;
  nociteTodos: boolean;
  arquivosUsados: string[];
  arquivosIgnorados: string[];
  /** Tudo o que veio no ZIP: o projeto guarda os arquivos originais. */
  entradas: Map<string, Uint8Array>;
  pastasZip: string[];
}

/** Há mais de um documento completo no ZIP e nenhum foi escolhido. */
export interface EscolhaDePrincipal { candidatos: string[] }

export const ehProjetoAnalisado = (
  resultado: ProjetoLatex | EscolhaDePrincipal,
): resultado is ProjetoLatex => 'arquivoPrincipal' in resultado;

// ---------------------------------------------------------------------------
// Análise
// ---------------------------------------------------------------------------

function escolherPrincipal(candidatos: string[], pedido?: string): string | null {
  if (pedido !== undefined) {
    let seguro: string;
    try { seguro = normalizarCaminhoSeguro(pedido); }
    catch { throw new ErroImportacaoLatex('O arquivo principal selecionado não é válido.'); }
    if (!candidatos.includes(seguro)) {
      throw new ErroImportacaoLatex('O arquivo principal selecionado não é um documento LaTeX completo do ZIP.');
    }
    return seguro;
  }
  if (candidatos.length === 1) return candidatos[0];
  const principais = candidatos.filter((c) => c.split('/').pop()?.toLowerCase() === 'main.tex');
  return principais.length === 1 ? principais[0] : null;
}

function avisosDoProjeto(includes: string[], usaEstiloLocal: boolean, comandos: ProjetoLatex['comandosBibliograficos'], usaBiblatex: boolean): AvisoImportacaoLatex[] {
  const avisos: AvisoImportacaoLatex[] = [];
  const repetidos = [...new Set(includes.filter((nome, i) => includes.indexOf(nome) !== i))].sort();
  if (repetidos.length) {
    avisos.push({ codigo: 'includes_repetidos', mensagem: `Arquivos incluídos mais de uma vez: ${repetidos.join(', ')}` });
  }
  if (usaEstiloLocal) {
    avisos.push({ codigo: 'estilo_local', mensagem: 'Os arquivos .cls e .sty do projeto foram lidos para interpretar macros e ambientes. Confira o resultado das regras de formatação.' });
  }
  if (comandos.length || usaBiblatex) {
    const estilo = comandos.find((c) => c.comando.toLowerCase() === 'bibliographystyle')?.argumento;
    avisos.push({
      codigo: 'estilo_bibliografico',
      mensagem: `Comandos/estilo bibliográfico detectados${estilo ? ` (estilo ${estilo})` : ''}; a aparência original não é reproduzida automaticamente.`,
    });
  }
  return avisos;
}

function lerBibliografias(arquivos: ReadonlyMap<string, Uint8Array>): ProjetoLatex['bibliografias'] {
  let total = 0;
  return [...arquivos].filter(([nome]) => extensaoDe(nome) === '.bib').sort(([a], [b]) => a.localeCompare(b))
    .map(([arquivo, bytes]) => {
      total += bytes.byteLength;
      if (total > MAX_BIB_BYTES) throw new ErroImportacaoLatex('Os arquivos BibTeX excedem o limite total de 4 MB.');
      return { arquivo, texto: decodificarTexto(bytes) };
    });
}

/** Textos das entradas com uma das extensões pedidas. */
function lerTextos(arquivos: ReadonlyMap<string, Uint8Array>, extensoes: ReadonlySet<string>): Map<string, string> {
  return new Map([...arquivos].filter(([nome]) => extensoes.has(extensaoDe(nome))).map(([nome, bytes]) => [nome, decodificarTexto(bytes)]));
}

function analisarEstrutura(texto: string, definicoes: string, somenteModelos: boolean): DocumentoLatex {
  try { return parseLatex(texto, definicoes, somenteModelos); }
  catch (erro) {
    if (erro instanceof ErroImportacaoLatex) throw erro;
    throw new ErroImportacaoLatex(`Não foi possível analisar a estrutura LaTeX: ${String((erro as Error).message).slice(0, 250)}`);
  }
}

export interface ProgressoAnaliseLatex {
  etapa: string;
  porcentagem: number;
}

function converterParaProjeto(
  principal: string,
  candidatos: string[],
  arquivos: ReadonlyMap<string, Uint8Array>,
  textos: ReadonlyMap<string, string>,
  pastasZip: string[],
  aoProgresso?: (progresso: ProgressoAnaliseLatex) => void,
  somenteModelos = false,
): ProjetoLatex {
  const avisos: AvisoImportacaoLatex[] = [];
  aoProgresso?.({ etapa: `Expandindo includes de ${principal}…`, porcentagem: 48 });
  const expandido = expandirIncludes(principal, textos, avisos);
  const ativo = removerComentarios(expandido.texto);
  const estilos = pacotesLocais(principal, ativo, lerTextos(arquivos, EXTENSOES_DE_ESTILO));
  const comandosBibliograficos = [...ativo.matchAll(COMANDO_BIBLIOGRAFICO)]
    .map((c) => ({ comando: c[1], opcoes: c[2] ?? '', argumento: c[3] ?? '' }));
  const usaBiblatex = USA_BIBLATEX.test(ativo);
  avisos.push(...avisosDoProjeto(expandido.includes, estilos.size > 0, comandosBibliograficos, usaBiblatex));

  aoProgresso?.({ etapa: 'Analisando estrutura e blocos LaTeX…', porcentagem: 68 });
  const documento = analisarEstrutura(expandido.texto, [...estilos.values()].join('\n'), somenteModelos);
  const comFonte = <T extends { origem: number }>({ origem, ...dados }: T): Omit<T, 'origem'> & Partial<FonteLinha> =>
    ({ ...dados, ...fonteDaPosicao(expandido, origem) });
  avisos.push(...documento.avisos.map(comFonte));

  aoProgresso?.({ etapa: 'Resolvendo imagens e bibliografia…', porcentagem: 86 });
  const textoDefinicoes = `${[...estilos.values()].join('\n')}\n${ativo}`;
  const imagens = resolverImagens(
    documento.blocos.map((bloco) => ({ ...bloco, fonte: fonteDaPosicao(expandido, bloco.origem) })),
    {
      arquivos,
      principal,
      pastasGraficas: pastasGraficasDe(ativo),
      coresTikz: extrairDefinicoesCores(textoDefinicoes),
      bibliotecasTikz: extrairBibliotecasTikz(textoDefinicoes),
    },
    avisos,
  );
  const bibliografias = lerBibliografias(arquivos);
  const usados = new Set([principal, ...estilos.keys(), ...expandido.includes, ...Object.keys(imagens.assets), ...bibliografias.map((b) => b.arquivo)]);
  aoProgresso?.({ etapa: 'Finalizando análise…', porcentagem: 96 });

  return {
    candidatos, arquivoPrincipal: principal, includes: expandido.includes, meta: documento.meta, modelo: documento.modelo, avisos, ...imagens,
    descartes: documento.descartes.map(comFonte),
    citacoes: documento.citacoes, bibliografias, comandosBibliograficos, usaBiblatex,
    nociteTodos: /\\nocite\s*\{\s*\*\s*\}/u.test(ativo),
    arquivosUsados: [...usados].sort(),
    arquivosIgnorados: [...arquivos.keys()].filter((nome) => !usados.has(nome)).sort(),
    entradas: new Map(arquivos), pastasZip,
  };
}

function candidatosAPrincipal(textos: ReadonlyMap<string, string>): string[] {
  const completos = [...textos].filter(([, texto]) => DOCUMENTO_COMPLETO.test(removerComentarios(texto)));
  const principais = completos.filter(([, texto]) => !DOCUMENTO_AUXILIAR.test(texto));
  return (principais.length ? principais : completos).map(([nome]) => nome).sort();
}

/**
 * Analisa o ZIP de um projeto LaTeX. Com vários documentos completos e nenhum escolhido,
 * devolve só a lista de candidatos.
 */
export async function analisarProjetoLatex(
  zip: Uint8Array,
  arquivoPrincipal?: string,
  signal?: AbortSignal,
  aoProgresso?: (progresso: ProgressoAnaliseLatex) => void,
  somenteModelos = false,
): Promise<ProjetoLatex | EscolhaDePrincipal> {
  aoProgresso?.({ etapa: 'Descompactando o arquivo ZIP…', porcentagem: 16 });
  const { arquivos, pastas: pastasZip } = await extrairConteudoZip(zip, signal);
  aoProgresso?.({ etapa: `Lendo ${arquivos.size} arquivo(s) do pacote…`, porcentagem: 32 });
  const textos = lerTextos(arquivos, EXTENSOES_DE_TEXTO);
  const candidatos = candidatosAPrincipal(textos);
  if (!candidatos.length) throw new ErroImportacaoLatex('Não encontrei arquivo .tex com documentclass e begin{document}.');

  const principal = escolherPrincipal(candidatos, arquivoPrincipal);
  if (principal === null) return { candidatos };
  return converterParaProjeto(principal, candidatos, arquivos, textos, pastasZip, aoProgresso, somenteModelos);
}

/** Relê um projeto já importado a partir dos arquivos guardados, sem passar por um ZIP. */
export function analisarArquivos(arquivos: ReadonlyMap<string, Uint8Array>, principal: string): ProjetoLatex {
  return converterParaProjeto(principal, [principal], arquivos, lerTextos(arquivos, EXTENSOES_DE_TEXTO), []);
}
