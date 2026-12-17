/** Prévia da importação LaTeX: resumo em texto e uma página de amostra dos primeiros blocos. */
import { TIPO_BLOCO } from '../constants.ts';
import { textoSimples } from '../inline.ts';
import type { BlocoImportado, ResultadoImportacaoLatex } from '../latex/blocos.mts';
import type { ImagemImportada, ProjetoLatex } from '../latex/projeto.mts';

const BLOCOS_NA_PAGINA = 12;
const ARQUIVOS_NO_RESUMO = 6;

const TITULOS_HTML: Record<string, string> = {
  [TIPO_BLOCO.CAPITULO]: 'h1', [TIPO_BLOCO.SECAO]: 'h2',
  [TIPO_BLOCO.SUBSECAO]: 'h3', [TIPO_BLOCO.SUBSUBSECAO]: 'h4',
};

const texto = (valor: unknown): string => (typeof valor === 'string' || typeof valor === 'number' ? String(valor) : '');
const listar = (nomes: readonly string[]): string =>
  nomes.slice(0, ARQUIVOS_NO_RESUMO).join(', ') + (nomes.length > ARQUIVOS_NO_RESUMO ? ', …' : '');

/** Texto do diálogo: arquivos e contagem de blocos; a amostra vai na página e os avisos vão no relatório. */
export function resumoDaImportacao(projeto: ProjetoLatex, convertido: ResultadoImportacaoLatex): string {
  const porTipo = new Map<string, number>();
  for (const bloco of convertido.blocks) porTipo.set(bloco.tipo, (porTipo.get(bloco.tipo) ?? 0) + 1);
  const contagem = [...porTipo].map(([tipo, quantidade]) => `${quantidade} ${tipo}`).join(', ');

  return [
    `Arquivo: ${projeto.arquivoPrincipal}`,
    `Arquivos processados (${projeto.arquivosUsados.length}): ${listar(projeto.arquivosUsados)}`,
    `Arquivos não importados (${projeto.arquivosIgnorados.length}): ${listar(projeto.arquivosIgnorados)}`,
    `Blocos: ${contagem}`,
    `Imagens locais reconhecidas: ${Object.keys(projeto.assets).length}`,
    'O ZIP e arquivos .cls/.sty não ficam anexados ao projeto. Guarde o arquivo original.',
    'A importação criará um projeto novo.',
  ].join('\n');
}

export interface PreviaVisual { elemento: HTMLElement; liberar(): void }

function elemento<K extends keyof HTMLElementTagNameMap>(tag: K, conteudo = '', classe = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.textContent = conteudo;
  if (classe) el.className = classe;
  return el;
}

function tabelaDaPrevia(dados: Record<string, unknown>): HTMLElement | null {
  const linhas = (dados.tabela as { linhas?: unknown } | undefined)?.linhas;
  if (!Array.isArray(linhas)) return null;
  const tabela = document.createElement('table');
  linhas.forEach((linha, indice) => {
    if (!Array.isArray(linha)) return;
    const tr = document.createElement('tr');
    for (const celula of linha) tr.append(elemento(indice === 0 && dados.cabecalho ? 'th' : 'td', textoSimples(celula)));
    tabela.append(tr);
  });
  return tabela;
}

/**
 * Página de amostra com os primeiros blocos, montada só com `textContent` (nada do ZIP vira HTML).
 * `liberar` revoga as URLs das imagens e deve ser chamado ao fechar o diálogo.
 */
export function montarPreviaLatex(
  blocos: readonly BlocoImportado[],
  imagens: Readonly<Record<string, ImagemImportada>>,
  origens: ResultadoImportacaoLatex['origensBlocos'],
): PreviaVisual {
  const pagina = elemento('article', '', 'latex-preview');
  const urls: string[] = [];

  const figura = (dados: Record<string, unknown>): HTMLElement => {
    const el = document.createElement('figure');
    const imagem = imagens[texto(dados.imagem)];
    if (imagem) {
      const img = document.createElement('img');
      const url = URL.createObjectURL(new Blob([imagem.dados as BlobPart], { type: imagem.mime }));
      urls.push(url);
      img.src = url;
      img.alt = textoSimples(dados.legenda);
      el.append(img);
    } else el.append(elemento('p', 'Imagem não disponível para a prévia.'));
    if (dados.legenda) el.append(elemento('figcaption', textoSimples(dados.legenda)));
    return el;
  };

  for (const bloco of blocos.slice(0, BLOCOS_NA_PAGINA)) {
    const d = bloco.dados;
    if (TITULOS_HTML[bloco.tipo]) pagina.append(elemento(TITULOS_HTML[bloco.tipo] as 'h1', textoSimples(d.titulo)));
    else if (bloco.tipo === TIPO_BLOCO.LISTA) {
      const lista = document.createElement(d.marcada === 'sim' ? 'ul' : 'ol');
      for (const linha of texto(d.itens).split('\n').filter(Boolean)) lista.append(elemento('li', textoSimples(linha.trim())));
      pagina.append(lista);
    } else if (bloco.tipo === TIPO_BLOCO.FIGURA) pagina.append(figura(d));
    else if (bloco.tipo === TIPO_BLOCO.TABELA) { const t = tabelaDaPrevia(d); if (t) pagina.append(t); }
    else if (bloco.tipo === TIPO_BLOCO.EQUACAO) pagina.append(elemento('pre', texto(d.latex), 'latex-preview-equacao'));
    else if (bloco.tipo === TIPO_BLOCO.CODIGO) pagina.append(elemento('pre', texto(d.codigo)));
    else if (bloco.tipo === TIPO_BLOCO.REFERENCIA) {
      pagina.append(elemento('p', [d.autores, d.titulo, d.ano, d.chave].map(texto).filter(Boolean).join('. '), 'latex-preview-referencia'));
    } else pagina.append(elemento('p', textoSimples(d.texto ?? d.corpo ?? bloco.tipo)));

    const origem = origens[bloco.id];
    if (origem) pagina.append(elemento('small', `${origem.arquivo}:${origem.linha}`));
  }
  if (blocos.length > BLOCOS_NA_PAGINA) {
    pagina.append(elemento('p', `Prévia dos primeiros ${BLOCOS_NA_PAGINA} de ${blocos.length} blocos.`));
  }
  return { elemento: pagina, liberar: () => urls.forEach((url) => URL.revokeObjectURL(url)) };
}
