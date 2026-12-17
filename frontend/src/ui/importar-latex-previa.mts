/** Resumo estrutural da importação LaTeX: métricas de blocos, imagens e árvore de títulos. */
import { TIPO_BLOCO } from '../constants.ts';
import { textoSimples } from '../inline.ts';
import type { BlocoImportado, ResultadoImportacaoLatex } from '../latex/blocos.mts';
import { MIME_PDF, MIME_SVG, MIME_TIKZ } from '../latex/imagens.mts';
import type { ProjetoLatex } from '../latex/projeto.mts';
import { catalogoPadrao, resolverPerfil } from '../perfis/documento.mts';
import { TIPOS_PRETEXTUAIS } from '../perfis/pretextual-do-perfil.mts';

const ENTRADAS_NA_ESTRUTURA = 200;

const NIVEIS_TITULO: Record<string, { nivel: number; etiqueta: string }> = {
  [TIPO_BLOCO.CAPITULO]: { nivel: 1, etiqueta: 'Cap.' },
  [TIPO_BLOCO.SECAO]: { nivel: 2, etiqueta: 'Seção' },
  [TIPO_BLOCO.SUBSECAO]: { nivel: 3, etiqueta: 'Sub.' },
  [TIPO_BLOCO.SUBSUBSECAO]: { nivel: 4, etiqueta: 'Sub²' },
};

const plural = (n: number, singular: string, pluralForma: string): string =>
  `${n} ${n === 1 ? singular : pluralForma}`;

/** Texto curto de abertura do diálogo; os detalhes estruturais vão no painel abaixo. */
export function resumoDaImportacao(projeto: ProjetoLatex, _convertido: ResultadoImportacaoLatex): string {
  const lidos = plural(projeto.arquivosUsados.length, 'arquivo processado', 'arquivos processados');
  const ignorados = projeto.arquivosIgnorados.length
    ? ` · ${plural(projeto.arquivosIgnorados.length, 'arquivo não importado', 'arquivos não importados')}`
    : '';
  return [
    `Principal: ${projeto.arquivoPrincipal} (${lidos}${ignorados})`,
    'A importação criará um projeto novo. O ZIP e arquivos .cls/.sty não ficam anexados ao projeto.',
  ].join('\n');
}

export interface PreviaVisual { elemento: HTMLElement; liberar(): void }

function elemento<K extends keyof HTMLElementTagNameMap>(tag: K, conteudo = '', classe = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.textContent = conteudo;
  if (classe) el.className = classe;
  return el;
}

interface EntradaEstrutura {
  nivel: number;
  etiqueta: string;
  titulo: string;
  arquivo: string;
  paragrafos: number;
  figuras: number;
  tabelas: number;
  equacoes: number;
  outros: number;
}

function extrairEstrutura(
  blocos: readonly BlocoImportado[],
  origens: ResultadoImportacaoLatex['origensBlocos'],
): EntradaEstrutura[] {
  const entradas: EntradaEstrutura[] = [];
  let atual: EntradaEstrutura | null = null;

  const contar = (entrada: EntradaEstrutura, tipo: string): void => {
    if (tipo === TIPO_BLOCO.PARAGRAFO) entrada.paragrafos += 1;
    else if (tipo === TIPO_BLOCO.FIGURA || tipo === TIPO_BLOCO.PRANCHA) entrada.figuras += 1;
    else if (tipo === TIPO_BLOCO.TABELA) entrada.tabelas += 1;
    else if (tipo === TIPO_BLOCO.EQUACAO) entrada.equacoes += 1;
    else entrada.outros += 1;
  };

  for (const bloco of blocos) {
    // As folhas do modelo têm o painel delas; aqui é só o texto do trabalho.
    if (TIPOS_PRETEXTUAIS.has(bloco.tipo)) continue;
    const info = NIVEIS_TITULO[bloco.tipo];
    const origem = origens[bloco.id];
    if (info) {
      atual = {
        nivel: info.nivel,
        etiqueta: info.etiqueta,
        titulo: textoSimples(bloco.dados.titulo) || '(sem título)',
        arquivo: origem?.arquivo ?? '',
        paragrafos: 0,
        figuras: 0,
        tabelas: 0,
        equacoes: 0,
        outros: 0,
      };
      entradas.push(atual);
      continue;
    }
    if (!atual) {
      atual = {
        nivel: 1,
        etiqueta: 'Início',
        titulo: 'Antes do primeiro título',
        arquivo: origem?.arquivo ?? '',
        paragrafos: 0,
        figuras: 0,
        tabelas: 0,
        equacoes: 0,
        outros: 0,
      };
      entradas.push(atual);
    }
    contar(atual, bloco.tipo);
  }
  return entradas;
}

function resumoConteudo(entrada: EntradaEstrutura): string {
  const partes: string[] = [];
  if (entrada.paragrafos) partes.push(`${entrada.paragrafos} par.`);
  if (entrada.figuras) partes.push(`${entrada.figuras} fig.`);
  if (entrada.tabelas) partes.push(`${entrada.tabelas} tab.`);
  if (entrada.equacoes) partes.push(`${entrada.equacoes} eq.`);
  if (entrada.outros) partes.push(`${entrada.outros} out.`);
  return partes.join(' · ');
}

function cartaoMetrica(valor: string | number, rotulo: string, detalhe = ''): HTMLElement {
  const card = elemento('div', '', 'latex-metrica');
  card.append(elemento('strong', String(valor)), elemento('span', rotulo));
  if (detalhe) card.append(elemento('small', detalhe));
  return card;
}

/** Campos da folha de rosto que vale a pena conferir antes de importar, na ordem da folha. */
const CAMPOS_DA_FOLHA_DE_ROSTO: ReadonlyArray<[chave: string, rotulo: string]> = [
  ['autores', 'Autoria'], ['titulo', 'Título'], ['curso', 'Curso'], ['area', 'Área'], ['orientador', 'Orientação'],
  ['coorientador', 'Coorientação'], ['dataAprovacao', 'Data'], ['ano', 'Ano'], ['dedicatoria', 'Dedicatória'],
  ['agradecimentos', 'Agradecimentos'], ['epigrafe', 'Epígrafe'], ['resumo', 'Resumo'], ['abstract', 'Abstract'],
  ['palavrasChave', 'Palavras-chave'], ['siglas', 'Siglas'], ['simbolos', 'Símbolos'],
];
const LIMITE_DO_CAMPO = 110;

/** O modelo que o importador reconheceu e os dados que já vão preenchidos; `null` sem modelo. */
function painelDoModelo({ modelo }: ProjetoLatex): HTMLElement | null {
  const perfil = modelo && resolverPerfil(catalogoPadrao, modelo.perfil);
  if (!modelo || !perfil) return null;
  const painel = elemento('div', '', 'latex-estrutura');
  const lista = elemento('ol', '', 'latex-estrutura-lista');
  for (const [chave, rotulo] of CAMPOS_DA_FOLHA_DE_ROSTO) {
    const valor = [modelo.dados[chave] ?? ''].flat().join(', ').replace(/\s+/gu, ' ');
    if (!valor) continue;
    const item = elemento('li', '', 'latex-estrutura-item');
    const linha = elemento('div', '', 'latex-estrutura-linha');
    linha.append(
      elemento('span', rotulo, 'latex-estrutura-badge'),
      elemento('span', valor.length > LIMITE_DO_CAMPO ? `${valor.slice(0, LIMITE_DO_CAMPO)}…` : valor, 'latex-estrutura-nome'),
    );
    item.append(linha);
    lista.append(item);
  }
  painel.append(
    elemento('h3', `Modelo reconhecido: ${perfil.nome}. O projeto abre neste tema, com estes dados preenchidos:`, 'latex-estrutura-titulo'),
    lista,
  );
  return painel;
}

/**
 * Painel de resumo da estrutura do documento, montado só com `textContent`
 * (nenhum dado do ZIP vira HTML).
 */
export function montarPreviaLatex(
  projeto: ProjetoLatex,
  convertido: ResultadoImportacaoLatex,
): PreviaVisual {
  const raiz = elemento('section', '', 'latex-resumo');
  const porTipo = new Map<string, number>();
  for (const bloco of convertido.blocks) {
    porTipo.set(bloco.tipo, (porTipo.get(bloco.tipo) ?? 0) + 1);
  }

  const assets = Object.values(projeto.assets);
  const totalPdfs = assets.filter((a) => a.mime === MIME_PDF).length;
  const totalSvgs = assets.filter((a) => a.mime === MIME_SVG).length;
  const totalTikz = assets.filter((a) => a.mime === MIME_TIKZ).length;
  const conversoes: string[] = [];
  if (totalPdfs) conversoes.push(`${totalPdfs} PDF → PNG`);
  if (totalSvgs) conversoes.push(`${totalSvgs} SVG → PNG`);
  if (totalTikz) conversoes.push(`${totalTikz} TikZ → PNG`);

  const figuras = convertido.blocks.filter((b) => b.tipo === TIPO_BLOCO.FIGURA);
  const pranchas = convertido.blocks.filter((b) => b.tipo === TIPO_BLOCO.PRANCHA);
  const totalFiguras = figuras.length + pranchas.length;
  const figurasSemArquivo = figuras.filter((b) => !b.dados.imagem).length;

  const grade = elemento('div', '', 'latex-resumo-metricas');
  grade.append(cartaoMetrica(convertido.blocks.length, 'Blocos'));
  const capitulos = porTipo.get(TIPO_BLOCO.CAPITULO) ?? 0;
  if (capitulos) grade.append(cartaoMetrica(capitulos, capitulos === 1 ? 'Capítulo' : 'Capítulos'));
  const secoes = (porTipo.get(TIPO_BLOCO.SECAO) ?? 0)
    + (porTipo.get(TIPO_BLOCO.SUBSECAO) ?? 0)
    + (porTipo.get(TIPO_BLOCO.SUBSUBSECAO) ?? 0);
  if (secoes) grade.append(cartaoMetrica(secoes, secoes === 1 ? 'Seção' : 'Seções'));
  const paragrafos = porTipo.get(TIPO_BLOCO.PARAGRAFO) ?? 0;
  if (paragrafos) grade.append(cartaoMetrica(paragrafos, paragrafos === 1 ? 'Parágrafo' : 'Parágrafos'));
  if (totalFiguras) {
    const detalhesFig: string[] = [];
    if (pranchas.length) detalhesFig.push(`${pranchas.length} composta(s)`);
    if (figurasSemArquivo) detalhesFig.push(`${figurasSemArquivo} sem imagem`);
    grade.append(cartaoMetrica(
      totalFiguras,
      totalFiguras === 1 ? 'Figura' : 'Figuras',
      detalhesFig.join(' · '),
    ));
  }
  const tabelas = porTipo.get(TIPO_BLOCO.TABELA) ?? 0;
  if (tabelas) grade.append(cartaoMetrica(tabelas, tabelas === 1 ? 'Tabela' : 'Tabelas'));
  const equacoes = porTipo.get(TIPO_BLOCO.EQUACAO) ?? 0;
  if (equacoes) grade.append(cartaoMetrica(equacoes, equacoes === 1 ? 'Equação' : 'Equações'));
  const referencias = porTipo.get(TIPO_BLOCO.REFERENCIA) ?? 0;
  if (referencias) grade.append(cartaoMetrica(referencias, referencias === 1 ? 'Referência' : 'Referências'));
  const codigos = porTipo.get(TIPO_BLOCO.CODIGO) ?? 0;
  if (codigos) grade.append(cartaoMetrica(codigos, 'Código / LaTeX'));
  grade.append(cartaoMetrica(
    assets.length,
    assets.length === 1 ? 'Imagem local' : 'Imagens locais',
    conversoes.join(' · '),
  ));
  raiz.append(grade);
  const doModelo = painelDoModelo(projeto);
  if (doModelo) raiz.append(doModelo);

  const entradas = extrairEstrutura(convertido.blocks, convertido.origensBlocos);
  const blocoEstrutura = elemento('div', '', 'latex-estrutura');
  const tituloEstrutura = elemento(
    'h3',
    `Estrutura do documento (${entradas.length})`,
    'latex-estrutura-titulo',
  );
  blocoEstrutura.append(tituloEstrutura);

  const lista = elemento('ol', '', 'latex-estrutura-lista');
  for (const entrada of entradas.slice(0, ENTRADAS_NA_ESTRUTURA)) {
    const item = elemento('li', '', `latex-estrutura-item nivel-${entrada.nivel}`);
    const cabecalho = elemento('div', '', 'latex-estrutura-linha');
    cabecalho.append(
      elemento('span', entrada.etiqueta, 'latex-estrutura-badge'),
      elemento('span', entrada.titulo, 'latex-estrutura-nome'),
    );
    const meta = resumoConteudo(entrada);
    if (meta) cabecalho.append(elemento('span', meta, 'latex-estrutura-meta'));
    item.append(cabecalho);
    if (entrada.arquivo) item.append(elemento('small', entrada.arquivo, 'latex-estrutura-origem'));
    lista.append(item);
  }
  blocoEstrutura.append(lista);
  if (entradas.length > ENTRADAS_NA_ESTRUTURA) {
    blocoEstrutura.append(
      elemento('p', `Mostrando as primeiras ${ENTRADAS_NA_ESTRUTURA} de ${entradas.length} entradas.`, 'latex-estrutura-mais'),
    );
  }
  raiz.append(blocoEstrutura);

  return { elemento: raiz, liberar: () => {} };
}
