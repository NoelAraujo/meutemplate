import { infoDe, rotuloComInfo } from './inspetor-info.mts';
import { abrirEditorTikz } from '../tikz/editor.ts';
import { TITULACOES_ORIENTADOR } from '../perfis/orientacao-ita.mts';
// filepath: web/src/ui/inspetor.js
// ============================================================================
// O INSPETOR — o formulário do bloco selecionado.
//
// Ele é montado a partir de `def.fields` no registry: cada tipo de bloco declara
// seus campos e o inspetor só sabe desenhar cinco formas (texto, área, escolha,
// alternância, arquivo). Tipo novo no registry não exige mexer aqui.
//
// ARMADILHA: o inspetor NÃO pode ser redesenhado enquanto se digita — o campo
// perderia o foco e o cursor. Por isso a digitação só chama `agendar()` (o
// redesenho adiado do app); `desenhar()` é chamado quando a SELEÇÃO muda.
//
// O estado do documento vem do `state.js` direto. O que é do app — a lista de
// etiquetas, o redesenho adiado e o envio de imagem — chega pronto.
//
// Os campos saem em SEÇÕES DOBRÁVEIS (Conteúdo / Aparência / Crédito /
// Referência). Quem decide a seção de cada campo é o `./grupos.js`, pela chave:
// nenhum bloco do registry precisa declarar grupo. Bloco de um campo só sai
// plano, sem cabeçalho.
//
// A PRANCHA é o único tipo com campos aninhados: quando o clique na folha cai
// numa célula (figura ou código), o inspetor troca o formulário da prancha pelo
// da célula — os campos vêm de `def.camposCelula`. Quem sabe qual célula está
// escolhida é o `app.js`; aqui ela chega pela função `celulaPrancha()`.
// ============================================================================

import * as st from '../state.ts';
import { catalogoPadrao, resolverPerfil } from '../perfis/documento.mts';
import { analisarBibTeX, bibTeXLegado, dadosDaEntradaBibTeX } from '../bibtex.mts';
import { entradaABNT } from '../bibliografia.ts';
import type { Referencia } from '../bibliografia.ts';
import {
  TIPOS_REFERENCIA, modoDaReferencia, entradaDaReferencia, htmlControlesReferencia,
  bibtexDoFormulario, pendenciasReferencia,
} from './referencia-controles.mts';
import type { BlocoReferencia } from './referencia-controles.mts';
import { blocks } from '../blocks/registry.ts';
import {
  PAPEIS, ROTULO_PAPEL, ROTULO_TIPO_GRUPO, TIPO_GRUPO, TIPOS_GRUPO, blocosDoGrupo, comMaterial,
  duplicarGrupo, grupoDoMaterial, materialDoDocumento, moverGrupo, nomeDoGrupo,
  normalizarMaterial, papelDoBloco, type TipoGrupo,
} from '../material.mts';
import { MODELOS, capacidadeDoModelo, gradeDoModelo, linhasComFigura, modeloAceitaRecorte, modeloPorId } from '../blocks/prancha.mts';
import type { EntradaPrancha } from '../blocks/prancha.mts';
import { MODELOS_FOLHA, modeloDaFolha } from '../blocks/folha-atividade.mts';
import {
  folhaDoBloco, htmlDaAreaDaFolha, htmlDoSeletorDeModeloDaFolha,
} from './inspetor-folha.mts';
import { COLUNA, DATA_ATTR, TIPO_BLOCO, TIPO_CAMPO, TIPO_LINHA_PRANCHA } from '../constants.ts';
import { esc } from '../esc.ts';
import { PALETAS, TIPOS_DE_FIGURA, camposDoTipo, opcoesEfetivas } from '../math/figuras-opcoes.mts';
import { normalizarFigura } from '../math/figuras.ts';
import {
  gerarAbstract, podeGerarAbstract, traduzirResumoLocal,
} from '../perfis/traducao-resumo.mts';
import {
  temCoorientadorAtivo, paginaOpcionalAtiva,
  LISTAS_OPCIONAIS_ITA, listaOpcionalAtiva, entradasListasIta, PAGINAS_POS_TEXTUAIS_ITA,
} from '../perfis/pretextuais-ita.mts';
import { especializacaoDoCurso } from '../perfis/pretextuais-ita-folhas.mts';
import { catalogoDeCurso, catalogosDoPerfil, itensVisiveis } from '../perfis/cursos.mts';
import type { CatalogoDeCursos } from '../perfis/cursos.mts';
import { GRUPO, GRUPOS_ABERTOS_PADRAO, agruparEmSecoes } from './grupos.ts';
import type { IdGrupo } from './grupos.ts';
import { ACOES_INLINE, calcularEstatisticasTexto, htmlEstatisticas, htmlBarraSintaxe } from './inspetor-stats.mts';
import { criarCartaoDeImagem } from './inspetor-imagem.ts';
import { htmlDasLacunas, removerLacuna, trocarLacuna } from './inspetor-lacunas.mts';
import {
  acaoDoEvento, aoMudarEquacao, figuraDaAcao, htmlDoControle, opcoesPara, tipoEscolhido,
} from './figura-controles.mts';
import type { AcaoFigura, OpcaoFigura } from './figura-controles.mts';
import type { DefinicaoBloco } from '../blocks/registry/comum.ts';
import type { TipoBloco } from '../constants.ts';

/**
 * Os cursos de graduação da UNIP, da FONTE ÚNICA dos catálogos
 * (`perfis/cursos.mts`). O inspetor da UNIP tem um seletor próprio, mais rico
 * (com o campo de curso personalizado); ele lê a lista daqui para não haver
 * duas cópias — as demais telas usam o seletor genérico de `htmlDosCatalogos`.
 */
const itensDoCursoUnip: readonly string[] = catalogoDeCurso('tcc-unip', 'curso')?.itens ?? [];
const catalogoCursoUnip = catalogoDeCurso('tcc-unip', 'curso');
const catalogoCidadeUnip = catalogoDeCurso('tcc-unip', 'cidade');

function opcoesUnip(catalogo: CatalogoDeCursos | null, atual: string, filtro = ''): string {
  if (!catalogo) return '';
  const chave = (texto: string): string => texto.normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('pt-BR');
  const visiveis = itensVisiveis(catalogo, filtro);
  const foraDaLista = Boolean(atual) && !visiveis.some((item) => chave(item) === chave(atual));
  const preservada = foraDaLista
    ? `<option value="${esc(atual)}" selected>${catalogo.itens.includes(atual) ? esc(atual) : `Personalizado: ${esc(atual)}`}</option>`
    : '';
  const opcoes = visiveis.map((item) => `<option value="${esc(item)}"${chave(item) === chave(atual) ? ' selected' : ''}>${esc(item)}</option>`).join('');
  return `<option value=""${atual ? '' : ' selected'}>— Selecione —</option>${preservada}${opcoes}`;
}

/** Rótulo do campo, para o formulário do catálogo. */
const ROTULO_DO_CATALOGO: Record<string, string> = {
  curso: 'Curso',
  programa: 'Programa de pós-graduação',
  area: 'Área de concentração',
  opcao: 'Opção',
  unidade: 'Unidade / campus',
};

/**
 * O formulário de um campo que tem CATÁLOGO OFICIAL (curso, programa, área,
 * opção, unidade). O `<select>` leva `data-key`, então quem grava é o mesmo
 * caminho de todo campo do inspetor — não há handler novo.
 *
 * A PROCEDÊNCIA do catálogo (unidade, cidade, fonte e data da conferência) NÃO
 * é mostrada: ela é registro nosso, mora em `perfis/cursos.mts` e em
 * `docs/arquitetura/CURSOS-E-PROGRAMAS.md`. O autor do trabalho quer escolher o
 * curso, não ler a nossa nota de manutenção.
 */
/**
 * As `<option>` de um catálogo — com a cascata aplicada e o valor atual
 * preservado.
 *
 * Exportada porque é usada em DOIS momentos: ao montar o formulário e ao
 * ATUALIZAR as opções na hora em que o campo que filtra muda (ver
 * `atualizarCascata`). Duas montagens diferentes divergiriam.
 */
export function opcoesDoCatalogo(catalogo: CatalogoDeCursos, atual: string, valorDoFiltro: unknown): string {
  const visiveis = itensVisiveis(catalogo, valorDoFiltro);
  const conhecido = catalogo.itens.includes(atual);
  // O valor que já está no bloco NUNCA some do formulário: se o filtro o esconde
  // (é de outra cidade), ele entra como a primeira opção.
  const foraDoFiltro = Boolean(atual) && !visiveis.includes(atual);
  const personalizado = foraDoFiltro
    ? `<option value="${esc(atual)}" selected>${conhecido ? esc(atual) : `Personalizado: ${esc(atual)}`}</option>`
    : '';
  const opcoes = visiveis
    .map((item) => `<option value="${esc(item)}"${item === atual ? ' selected' : ''}>${esc(item)}</option>`)
    .join('');
  return `<option value=""${atual ? '' : ' selected'}>— Selecione —</option>${personalizado}${opcoes}`;
}

export function sincronizarCatalogos(painel: HTMLElement, perfil: string, bloco: BlocoInspetor, campoMudado: string): void {
  for (const select of painel.querySelectorAll<HTMLSelectElement>('[data-catalogo-campo]')) {
    const campo = select.dataset.catalogoCampo ?? '';
    const catalogo = catalogoDeCurso(perfil, campo);
    if (!catalogo || (campoMudado && campo !== campoMudado && catalogo.filtro?.campo !== campoMudado)) continue;
    const atual = String(bloco.dados?.[campo] ?? '').trim();
    select.innerHTML = opcoesDoCatalogo(catalogo, atual,
      catalogo.filtro ? bloco.dados?.[catalogo.filtro.campo] : '');
  }
  if (perfil === 'tcc-unip' && (!campoMudado || campoMudado === 'cidade')) {
    const cidade = String(bloco.dados?.cidade ?? '').trim();
    const selectCidade = painel.querySelector<HTMLSelectElement>('[data-unip-cidade-select]');
    if (selectCidade && catalogoCidadeUnip) {
      selectCidade.innerHTML = opcoesUnip(catalogoCidadeUnip, cidade);
    }
    const curso = String(bloco.dados?.curso ?? '').trim();
    const selectCurso = painel.querySelector<HTMLSelectElement>('[data-unip-curso-select]');
    if (selectCurso) {
      selectCurso.innerHTML = opcoesUnip(catalogoCursoUnip, itensDoCursoUnip.includes(curso) ? curso : '', cidade)
        + `<option value="__outro__"${curso && !itensDoCursoUnip.includes(curso) ? ' selected' : ''}>Outro curso…</option>`;
      selectCurso.value = curso && !itensDoCursoUnip.includes(curso) ? '__outro__' : curso;
    }
  }
}

export function limparCatalogosIncompativeis(perfil: string, bloco: BlocoInspetor, campoMudado: string): string[] {
  const limpos: string[] = [];
  for (const { campo, catalogo } of catalogosDoPerfil(perfil)) {
    if (catalogo.filtro?.campo !== campoMudado) continue;
    const atual = String(bloco.dados?.[campo] ?? '').trim();
    if (atual && !itensVisiveis(catalogo, bloco.dados?.[campoMudado]).includes(atual)) {
      limpos.push(campo);
    }
  }
  return limpos;
}

export function htmlDoCatalogoDeCursos({ bloco, campo, catalogo, aberto }: {
  bloco: BlocoInspetor;
  campo: string;
  catalogo: CatalogoDeCursos;
  aberto: boolean;
}): string {
  const atual = String(bloco.dados?.[campo] ?? '').trim();
  const rotulo = ROTULO_DO_CATALOGO[campo] ?? campo;
  // CASCATA: se o catálogo depende de outro campo (na UNIFESP, a cidade), só os
  // itens daquele valor aparecem. Escolher São José dos Campos tira da lista os
  // programas da Escola Paulista de Medicina.
  const filtro = catalogo.filtro ? bloco.dados?.[catalogo.filtro.campo] : '';
  return `<details class="grupo-campos" data-grupo="catalogo-${esc(campo)}"${aberto ? ' open' : ''}>`
    + `<summary>${esc(catalogo.titulo)}</summary>`
    + '<div class="grupo-corpo">'
    + `<div class="campo"><label for="catalogo-${esc(campo)}">${esc(rotulo)}</label>`
    + `<select id="catalogo-${esc(campo)}" class="campo" data-key="${esc(campo)}" data-catalogo-campo="${esc(campo)}">`
    + opcoesDoCatalogo(catalogo, atual, filtro)
    + '</select></div>'
    + '</div></details>';
}

interface DadosInspetor extends Record<string, unknown> {
  figura?: unknown;
  latex?: unknown;
  texto?: unknown;
  linhas?: LinhaPrancha[];
  modelo?: string;
  bibtex?: unknown;
  chave?: unknown;
  imagem?: unknown;
  curso?: unknown;
  resumo?: unknown;
  palavrasChave?: unknown;
  abstract?: unknown;
  keywords?: unknown;
  [campo: string]: unknown;
}
interface LinhaPrancha extends Record<string, unknown> {
  id: string;
  figura?: Record<string, unknown>;
  codigo?: Record<string, unknown>;
}
interface BlocoInspetor {
  id: string;
  tipo: TipoBloco;
  dados: DadosInspetor;
  coluna?: string;
}
interface CelulaPrancha { id: string; linha: string; tipo: 'figura' | 'codigo' }
interface CampoInspetor {
  key: string;
  label: string;
  tipo: string;
  dica?: string;
  inline?: boolean;
  opcoes?: Array<[string, string]>;
  min?: number;
  max?: number;
  passo?: number;
}
type CargaFiguraInspetor =
  | { estado: 'carregando'; latex?: string }
  | { estado: 'erro'; mensagem: string; latex?: string }
  | { estado: 'pronto'; opcoes?: OpcaoFigura[]; motivo?: string; latex?: string };
interface DefinicaoInspetor extends Omit<DefinicaoBloco, 'fields'> {
  fields?: CampoInspetor[] | ((bloco: BlocoInspetor) => CampoInspetor[]);
  camposCelula?: Partial<Record<'figura' | 'codigo', CampoInspetor[]>>;
}
interface RotuloDocumento { nome: string; numero: string }
interface DocumentoInspetor {
  blocks: BlocoInspetor[];
  estilo?: { id?: string } | null;
}
interface EstadoInspetor {
  doc: DocumentoInspetor;
  selecao: string | null;
  blocoPorId(id: string | null): BlocoInspetor | null;
  checkpoint(): void;
  updateDados(id: string, campo: string, valor: unknown): void;
  lerDados(bloco: BlocoInspetor, caminho: string): unknown;
  salvar(): void;
  setColuna(id: string, coluna: string | undefined): void;
}
interface OpcoesInspetor {
  elInspetor: HTMLElement;
  paginas: HTMLElement;
  rotulos: () => Map<string, RotuloDocumento>;
  numeros?: () => Map<string, string>;
  /** Avisa que a ordem ou a quantidade de blocos mudou (a colaboração publica a estrutura). */
  aoMudarEstrutura?: () => void;
  celulaPrancha?: () => CelulaPrancha | null;
  aoVoltarParaPrancha?: () => void;
  agendar: () => void;
  redesenhar: (opcoes?: { inspetor?: boolean }) => void;
  aoEscolherImagem: (id: string, campo: string, input: HTMLInputElement, propagarErro?: boolean) => void | Promise<void>;
  aoAdicionarPosTextual?: (tipo: string | undefined) => void;
  registrarDiagnostico?: RegistrarDiagnostico;
}
interface RegistrarDiagnostico {
  (modulo: string, etapa: string, detalhes?: Record<string, unknown>): void;
  (evento: Record<string, unknown>): void;
}

const estado = st as unknown as EstadoInspetor;

function blocoReferencia(bloco: BlocoInspetor): BlocoReferencia {
  const texto = (valor: unknown): string | undefined => valor == null ? undefined : String(valor);
  return {
    id: bloco.id,
    dados: {
      bibtex: texto(bloco.dados.bibtex),
      chave: texto(bloco.dados.chave),
      titulo: texto(bloco.dados.titulo),
      autor: texto(bloco.dados.autor),
      ano: texto(bloco.dados.ano),
      detalhes: texto(bloco.dados.detalhes),
      modoReferencia: texto(bloco.dados.modoReferencia),
      autoriaInstitucional: typeof bloco.dados.autoriaInstitucional === 'boolean'
        ? bloco.dados.autoriaInstitucional : undefined,
    },
  };
}

function referenciaBibliografica(bloco: BlocoInspetor): Referencia {
  const referencia = blocoReferencia(bloco).dados;
  return {
    autor: referencia.autor,
    titulo: referencia.titulo,
    detalhes: referencia.detalhes,
    ano: referencia.ano,
    bibtex: referencia.bibtex,
    chave: referencia.chave,
  };
}

function tipoDaFigura(figura: unknown): unknown {
  if (typeof figura !== 'object' || figura === null || !('tipo' in figura)) return undefined;
  return figura.tipo;
}

function gruposAbertosConhecidos(abertos: ReadonlySet<string>): IdGrupo[] {
  return Object.values(GRUPO).filter((grupo) => abertos.has(grupo));
}

function controlesOrientador(dados: DadosInspetor, pessoa: 'orientador' | 'coorientador'): string {
  const co = pessoa === 'coorientador';
  const pessoaLabel = co ? 'coorientador' : 'orientador';
  const generoKey = co ? 'coorientadorGenero' : 'orientadorGenero';
  const titulacaoKey = co ? 'coorientadorTitulacao' : 'orientadorTitulacao';
  const genero = dados[generoKey] === 'feminino' ? 'feminino' : 'masculino';
  return '<div class="campo">'
    + `<label for="${generoKey}">Gênero do ${pessoaLabel}</label>`
    + `<select id="${generoKey}" class="campo" data-key="${generoKey}">`
    + `<option value="masculino"${genero === 'masculino' ? ' selected' : ''}>Masculino — ${co ? 'Coorientador' : 'Orientador'}</option>`
    + `<option value="feminino"${genero === 'feminino' ? ' selected' : ''}>Feminino — ${co ? 'Coorientadora' : 'Orientadora'}</option>`
    + '</select></div>'
    + `<div class="campo"><label for="${titulacaoKey}">Titulação do ${pessoaLabel}</label>`
    + `<select id="${titulacaoKey}" class="campo" data-key="${titulacaoKey}">`
    + TITULACOES_ORIENTADOR.map(t => `<option value="${esc(t.valor)}"${t.valor === (dados[titulacaoKey] || '') ? ' selected' : ''}>${esc(t.label)}</option>`).join('')
    + '</select></div>';
}

/**
 * @param {object} opts
 * @param {HTMLElement} opts.elInspetor
 * @param {HTMLElement} opts.paginas       folhas editáveis
 * @param {() => Map} opts.rotulos       etiquetas do documento (do paginador)
 * @param {() => Map} opts.numeros       números do documento (do paginador)
 * @param {() => object|null} opts.celulaPrancha  célula escolhida na folha
 * @param {() => void} opts.aoVoltarParaPrancha   solta a célula escolhida
 * @param {() => void} opts.agendar      redesenho adiado, para a digitação
 * @param {(opts?: object) => void} opts.redesenhar
 * @param {(id: string, campo: string, input: HTMLElement) => void} opts.aoEscolherImagem
 * @param {(evento: object) => void} opts.registrarDiagnostico
 * @returns {{desenhar: () => void}}
 */
/** A página (número impresso na folha) em que o bloco aparece primeiro, ou null se ainda não foi desenhado. */
function paginaDoBlocoNaTela(id: string): string | null {
  const valor = id.replace(/["\\\n]/g, '\\$&');
  const el = document.querySelector(`#paginas [data-id="${valor}"][data-nome]`);
  return el?.closest<HTMLElement>('.papel')?.dataset.pagina ?? null;
}

export function criarInspetor({
  elInspetor, paginas, rotulos, numeros = () => new Map(),
  celulaPrancha = () => null, aoVoltarParaPrancha = () => {},
  agendar, redesenhar, aoEscolherImagem, aoAdicionarPosTextual = () => {}, registrarDiagnostico = () => {},
  aoMudarEstrutura = () => {},
}: OpcoesInspetor): { desenhar: () => void } {
  let versaoImagem = 0;
  const cartaoDeImagem = criarCartaoDeImagem({
    elInspetor,
    baseURI: () => document.baseURI,
  });

  // -------------------------------------------------------------------------
  // Figura da equação (Plotly) — ver ui/figura-controles.mts
  // -------------------------------------------------------------------------
  // O bloco Equação é o ÚNICO que oferece figura, e só ele: `$...$` no meio do
  // texto e `$$...$$` dentro de um parágrafo não ganham a opção.
  //
  // A lista de figuras vem do motor (6 MB, carregado na primeira vez), então o
  // desenho é em duas etapas: a caixa sai já com "procurando…" e, quando a
  // resposta chega, troca-se SÓ a caixa — nunca o inspetor inteiro, que pode
  // estar com o cursor num campo.
  const cargasDaFigura = new Map<string, CargaFiguraInspetor>();
  const buscandoFigura = new Set<string>();

  function alvoDaFigura(): BlocoInspetor | null {
    const b = estado.blocoPorId(estado.selecao);
    return b && b.tipo === TIPO_BLOCO.EQUACAO ? b : null;
  }

  function caixaDaFigura(b: BlocoInspetor): string {
    return htmlDoControle({
      figura: b.dados.figura,
      latex: String(b.dados.latex ?? ''),
      carga: cargasDaFigura.get(b.id) || { estado: 'carregando' },
    });
  }

  function repintarCaixaDaFigura(): void {
    const caixa = elInspetor.querySelector('[data-figura-caixa]');
    const b = alvoDaFigura();
    if (!caixa || !b) return;
    caixa.outerHTML = caixaDaFigura(b);
  }

  /** Busca (uma vez por LaTeX) as figuras que a equação aceita. */
  function buscarFigurasDaEquacao(b: BlocoInspetor | null): void {
    if (!b) return;
    const latex = String(b.dados.latex ?? '').trim();
    const chave = `${b.id}\u0000${latex}`;
    if (buscandoFigura.has(chave)) return;
    buscandoFigura.add(chave);
    const anterior = cargasDaFigura.get(b.id);
    if (anterior?.latex !== latex) {
      cargasDaFigura.set(b.id, { estado: 'carregando', latex });
      repintarCaixaDaFigura();
    }
    opcoesPara(latex).then((resultado) => {
      buscandoFigura.delete(chave);
      // A equação pode ter mudado (ou o bloco sumido) enquanto o motor carregava.
      const atual = estado.blocoPorId(b.id);
      if (!atual || String(atual.dados.latex ?? '').trim() !== latex) return;
      cargasDaFigura.set(b.id, resultado.erro
        ? { estado: 'erro', mensagem: resultado.erro, latex }
        : { estado: 'pronto', opcoes: resultado.opcoes, motivo: resultado.motivo, latex });
      repintarCaixaDaFigura();
    });
  }

  /** O candidato do tipo escolhido: é dele que sai o padrão do `enforce1to1` e
   *  o nome das variáveis dos campos de janela/domínio. */
  function candidatoDaFigura(b: BlocoInspetor, tipo: unknown): OpcaoFigura['candidate'] | null {
    const carga = cargasDaFigura.get(b.id);
    return carga?.estado === 'pronto'
      ? carga.opcoes?.find((opcao) => opcao.id === tipo)?.candidate ?? null
      : null;
  }

  /** Grava a figura decidida pela ação e redesenha a folha — e a caixa, quando
   *  a ação muda o que ela mostra (gerar, trocar de tipo, remover, altura). Uma
   *  CONFIGURAÇÃO não remonta a caixa: os controles já mostram o que o usuário
   *  acabou de mexer, e remontar tiraria o foco de quem alterna várias
   *  caixinhas seguidas. */
  function aplicarAcaoDeFigura(b: BlocoInspetor, acao: AcaoFigura): void {
    const decisao = figuraDaAcao({
      acao: acao.acao,
      altura: acao.altura,
      tipo: tipoEscolhido(elInspetor),
      figura: b.dados.figura,
      chave: acao.chave,
      valor: acao.valor,
      candidate: candidatoDaFigura(b, tipoDaFigura(b.dados.figura)),
    });
    if (!decisao.mudou) return;
    estado.checkpoint();
    estado.updateDados(b.id, 'figura', decisao.figura);
    redesenhar(decisao.repintar ? { inspetor: true } : undefined);
  }

  function atualizarEstatisticas(): void {
    const b = estado.blocoPorId(estado.selecao);
    const cartao = elInspetor.querySelector('.inspetor-stats');
    if (cartao && b && (b.tipo === TIPO_BLOCO.PARAGRAFO || b.tipo === TIPO_BLOCO.CITACAO)) {
      cartao.outerHTML = htmlEstatisticas(calcularEstatisticasTexto(b.dados.texto));
    }
  }
  /**
   * Reconstrói só a lista de lacunas do inspetor, sem mexer no resto do painel.
   * O bloco muda por fora do formulário (desfazer, edição direta na folha, um
   * update remoto), e a lista precisa acompanhar sem perder o cursor de quem
   * está digitando nem a rolagem do painel.
   */
  function atualizarLacunas(): void {
    const b = estado.blocoPorId(estado.selecao);
    if (!b) return;
    const def = blocks[b.tipo] as unknown as DefinicaoInspetor;
    // A referência retorna antes da lista no `htmlDoBloco` (e o BibTeX tem
    // chaves duplas de verdade); não inventa uma seção que o desenho não tem.
    if (b.tipo === TIPO_BLOCO.REFERENCIA || celulaEscolhida(b, def)) return;
    const atuais = [...elInspetor.querySelectorAll<HTMLElement>('.inspetor-lacunas')];
    // Quem está digitando a resposta já vê o valor no próprio campo; trocar o nó
    // agora tiraria o foco e o cursor a cada pausa do redesenho adiado.
    const foco = document.activeElement;
    if (foco && atuais.some((secao) => secao.contains(foco))) return;
    const { definicaoCampos } = camposDoFormulario(b, def);
    let html = '';
    for (const f of definicaoCampos) {
      if (f.tipo === TIPO_CAMPO.TEXTO || f.tipo === TIPO_CAMPO.AREA) html += htmlDasLacunas(f.key, b.dados[f.key]);
    }
    const primeiro = atuais[0] ?? null;
    const barra = elInspetor.querySelector('.barra-sintaxe-inline');
    const pai = primeiro?.parentNode ?? barra?.parentNode ?? elInspetor;
    const referencia = primeiro ?? barra;
    const modelo = document.createElement('div');
    modelo.innerHTML = html;
    for (const nova of [...modelo.children]) pai.insertBefore(nova, referencia);
    for (const secao of atuais) secao.remove();
  }

  /** Lista as etiquetas do documento, para copiar no `\ref{}` do texto. */
  function ajudaEtiquetas(): string {
    const atuais = rotulos();
    if (!atuais.size) {
      return '<div class="campo"><label>Etiquetas</label><div class="ajuda">'
        + 'Nenhuma etiqueta ainda. Preencha a <b>Etiqueta</b> aqui e cite no texto com '
        + '<code>\\ref{fig:x}</code> (ou <code>\\eqref{eq:x}</code> em equação).</div></div>';
    }
    const lista = [...atuais.entries()]
      .map(([k, v]) => `<code>\\ref{${esc(k)}}</code> = ${esc(v.nome)} ${esc(v.numero)}`)
      .join('<br>');
    return `<div class="campo"><label>Etiquetas do documento</label><div class="ajuda">${lista}</div></div>`;
  }

  function usaUmaColuna(): boolean {
    const perfil = resolverPerfil(catalogoPadrao, estado.doc);
    const material = materialDoDocumento(st.doc.metadadosAcademicos);
    if (perfil?.id === 'artbook' && material.somenteExercicios) return material.layout === 'uma-coluna';
    return perfil?.composicao !== 'duas-colunas';
  }

  /** A escolha de coluna só existe nas apresentações com duas colunas. */
  function campoColuna(def: DefinicaoInspetor, b: BlocoInspetor): string {
    // Nas folhas de composição livre ("Página limpa · 2 colunas") QUALQUER bloco
    // pode ir para qualquer coluna — é o usuário que monta a página. Nos demais
    // perfis, só os tipos que declaram `trocaColuna` (citação, nota, figura…).
    const colunasLivres = resolverPerfil(catalogoPadrao, estado.doc)?.colunasLivres === true;
    if ((!def.trocaColuna && !colunasLivres) || usaUmaColuna()) return '';
    const atual = b.coluna || def.colunaPadrao;
    const materialExercicios = resolverPerfil(catalogoPadrao, estado.doc)?.id === 'artbook'
      && materialDoDocumento(st.doc.metadadosAcademicos).somenteExercicios;
    const iguais = materialExercicios || colunasLivres;
    return `<div class="campo"><label>${materialExercicios ? 'Coluna do exercício' : 'Coluna'}</label><div class="colunas">`
      + `<button data-coluna="texto" aria-pressed="${atual === COLUNA.TEXTO}">${iguais ? 'esquerda' : 'texto principal'}</button>`
      + `<button data-coluna="nota" aria-pressed="${atual === COLUNA.NOTA}">${iguais ? 'direita' : 'notas laterais'}</button>`
      + '</div></div>';
  }

  /**
   * O mini-desenho de um modelo, montado a partir da própria especificação: as
   * células saem com a proporção dos spans e as colunas com a largura real. É o
   * "mockup" que o autor escolhe — o desenho não pode divergir da grade.
   */
  function desenhoDoModelo(m: ReturnType<typeof modeloPorId>): string {
    const celulas = (quantas: number, proporcoes?: number[]) => Array.from({ length: quantas },
      (_, i) => `<span class="md-celula" style="flex:${proporcoes ? proporcoes[i] : 1}"></span>`).join('');
    const grupo = (dentro: string, largura?: number) => `<span class="md-grupo"${largura ? ` style="flex:${largura}"` : ''}>${dentro}</span>`;
    if (m.tipo === 'grade' || m.tipo === 'faixas') {
      // O `faixas` cresce com as figuras; na miniatura vale o desenho de duas.
      return '<span class="modelo-desenho md-grade">'
        + gradeDoModelo(m, 2).map((spans) => grupo(celulas(spans.length, spans))).join('')
        + '</span>';
    }
    if (m.tipo === 'colunas') {
      return '<span class="modelo-desenho md-colunas">'
        + (m.colunas ?? []).map((largura, i) => grupo(celulas(m.destaque && i === 0 ? 1 : 2), largura)).join('')
        + '</span>';
    }
    if (m.tipo === 'dobra') {
      return '<span class="modelo-desenho md-dobra">'
        + grupo(celulas(1)) + grupo(celulas(1)) + '</span>';
    }
    return '<span class="modelo-desenho md-livre">'
      + grupo(celulas(1)) + grupo(celulas(2)) + '</span>';
  }

  /** O rótulo do campo; com dica, ganha o "i" que abre o texto. */
  function rotuloDoCampo(f: CampoInspetor): string {
    return f.dica
      ? `<div class="rotulo-com-info"><label>${esc(f.label)}</label>${infoDe(String(f.dica))}</div>`
      : `<label>${esc(f.label)}</label>`;
  }

  /** O seletor visual de modelos: a "página mockup" da prancha. */
  function campoModelos(f: CampoInspetor, v: unknown): string {
    const atual = modeloPorId(v).id;
    return `<div class="campo">${rotuloDoCampo(f)}`
      + '<div class="modelos">'
      + MODELOS.map((m) => `<button type="button" class="modelo" data-modelo="${esc(m.id)}"`
        + ` aria-pressed="${m.id === atual}" title="${esc(m.dica || m.rotulo)}">`
        + desenhoDoModelo(m)
        + `<span class="modelo-nome">${esc(m.rotulo)}</span></button>`).join('')
      + '</div></div>';
  }

  /** O HTML de UM campo, conforme o `tipo` declarado no registry.
   *
   *  `chave` é o caminho no documento (`data-key`): num bloco é a própria
   *  `f.key`; numa célula de prancha é `linhas.<id>.<tipo>.<key>`, que é o
   *  caminho que o `updateDados` do state já entende. */
  function campoHTML(f: CampoInspetor, v: unknown, chave = f.key): string {
    // A dica do campo vira um "i" ao lado do rótulo (ajuda sob demanda), não um parágrafo embaixo.
    const ajuda = '';
    if (f.tipo === 'modelos') return campoModelos(f, v);
    if (f.tipo === 'area') {
      const linhas = Math.min(24, Math.max(4, String(v).split('\n').length + 1));
      return `<div class="campo">${rotuloDoCampo(f)}`
        + `<textarea data-key="${esc(chave)}" rows="${linhas}">${esc(v)}</textarea>${ajuda}</div>`;
    }
    if (f.tipo === 'escolha') {
      return `<div class="campo">${rotuloDoCampo(f)}`
        + `<select class="campo" data-key="${esc(chave)}">`
        + (f.opcoes || []).map(([val, rot]) => `<option value="${esc(val)}"${String(v) === String(val) ? ' selected' : ''}>${esc(rot)}</option>`).join('')
        + `</select>${ajuda}</div>`;
    }
    if (f.tipo === 'alternancia') {
      return '<div class="campo campo-com-info"><label class="campo-opcao">'
        + `<input type="checkbox" data-key="${esc(chave)}"${(chave === 'cabecalho' ? v !== false : v === true) ? ' checked' : ''}> ${esc(f.label)}`
        + `</label>${f.dica ? infoDe(String(f.dica)) : ''}</div>`;
    }
    if (f.tipo === 'arquivo') {
      return `<div class="campo">${rotuloDoCampo(f)}`
        + (v ? cartaoDeImagem.html(String(v), chave)
          : `<button type="button" data-upload-select="${esc(chave)}">Escolher imagem</button>`)
        + `<button type="button" data-tikz="${esc(chave)}">${chave.startsWith('linhas.') ? 'Compilar TikZ e inserir na subfigura' : 'Criar / editar TikZ'}</button>`
        + `<input type="file" accept="image/*" hidden data-upload-key="${esc(chave)}">`
        + (v ? `<div class="ajuda">${esc(v)}</div>` : '')
        + `${ajuda}</div>`;
    }
    if (f.tipo === 'faixa') {
      const min = f.min ?? 1;
      const max = f.max ?? 100;
      const passo = f.passo ?? 1;
      const bruto = Number(String(v ?? '').replace(',', '.'));
      const percentual = Number.isFinite(bruto) && bruto > 0
        ? Math.max(min, Math.min(max, bruto <= 1 ? bruto * 100 : bruto))
        : max;
      const valor = Number(percentual.toFixed(2));
      return `<div class="campo">${rotuloDoCampo(f)}`
        + `<div class="controle-faixa-numero" data-faixa-pareada>`
        + `<input type="range" min="${min}" max="${max}" step="${passo}" value="${valor}"`
        + ` data-key="${esc(chave)}" aria-label="Ajustar ${esc(f.label)}">`
        + '<div class="controle-faixa-numero-valor">'
        + `<input type="number" min="${min}" max="${max}" step="${passo}" value="${valor}"`
        + ` data-key="${esc(chave)}" aria-label="Digitar ${esc(f.label)}">`
        + '<span aria-hidden="true">%</span></div></div>'
        + `${ajuda}</div>`;
    }
    return `<div class="campo">${rotuloDoCampo(f)}`
      + `<input type="text" data-key="${esc(chave)}" value="${esc(v)}">${ajuda}</div>`;
  }

  /** A célula de prancha sob o cursor, se este bloco for a prancha dela e a
   *  célula (linha + figura/código) ainda existir. */
  function celulaEscolhida(b: BlocoInspetor, def: DefinicaoInspetor): CelulaPrancha | null {
    const celula = celulaPrancha?.();
    if (!celula || celula.id !== b.id || !def.camposCelula?.[celula.tipo]) return null;
    const linha = b.dados.linhas?.find((l) => l.id === celula.linha);
    return linha?.[celula.tipo] ? celula : null;
  }

  const NOME_CELULA = {
    [TIPO_LINHA_PRANCHA.FIGURA]: 'Figura da prancha',
    [TIPO_LINHA_PRANCHA.CODIGO]: 'Código da prancha',
  };

  /** Num mockup a legenda não é desenhada na folha: o campo sai do painel da
   *  célula (senão o painel prometeria um texto que não aparece). */
  function camposDaCelula(b: BlocoInspetor, def: DefinicaoInspetor, celula: CelulaPrancha, modelo: ReturnType<typeof modeloPorId>): CampoInspetor[] {
    const campos = def.camposCelula?.[celula.tipo] ?? [];
    const base = estado.doc.estilo?.id !== 'artbook' || modelo.tipo === 'livre' ? campos : campos.filter((f) => f.key !== 'legendaFigura');
    if (celula.tipo !== TIPO_LINHA_PRANCHA.FIGURA) return base;
    const linha = b.dados.linhas?.find((l) => l.id === celula.linha);
    const conteudo = String(linha?.figura?.tipo || 'imagem');
    return base.filter((f) => {
      if (f.key === 'imagem') return conteudo === 'imagem' || conteudo === 'tikz';
      if (f.key === 'equacaoLatex') return conteudo === 'equacao' || conteudo === 'grafico';
      return true;
    }).map((f) => f.key === 'imagem' && conteudo === 'tikz'
      ? { ...f, label: 'Imagem do desenho TikZ', dica: 'Use Criar / editar TikZ para compilar o código e salvar o retrato que aparece na página e no PDF.' }
      : f);
  }

  /** A parte selecionada mantém o título geral da composição no mesmo formulário. */
  function htmlDaCelula(b: BlocoInspetor, def: DefinicaoInspetor, celula: CelulaPrancha): string {
    const prefixo = `linhas.${celula.linha}.${celula.tipo}.`;
    const modelo = modeloPorId(b.dados.modelo);
    const campos = camposDaCelula(b, def, celula, modelo);
    const numero = numeros().get(`${b.id}:${celula.linha}:${celula.tipo}`);
    const escritos = campos.filter((f) => f.inline).map((f) => esc(f.label)).join(' e ');
    const compoeFigura = estado.doc.estilo?.id !== 'artbook';
    const notaModelo = compoeFigura || modelo.tipo === 'livre' ? ''
      : ` O modelo <b>${esc(modelo.rotulo)}</b> não desenha legendas — a etiqueta continua`
        + ' valendo para o <code>\\ref{}</code> no texto.';
    const nome = compoeFigura ? (celula.tipo === 'figura' ? 'Subfigura' : 'Código') : NOME_CELULA[celula.tipo];
    const html = `<p class="vazio"><b>${esc(nome || 'Célula da prancha')}</b>`
      + (numero ? ` — ${esc(numero)}` : '') + '</p>'
      + '<div class="ajuda" style="margin-bottom:8px">'
      + (escritos ? `O texto de <b>${escritos}</b> é escrito na folha. ` : '')
      + (compoeFigura ? '' : 'Este painel vale só para esta célula.') + notaModelo + '</div>'
      + (compoeFigura ? '' : '<div class="campo"><button type="button" data-voltar-prancha>← Opções da prancha</button></div>');
    const itens: Array<{ chave: string; html: string }> = [];
    if (compoeFigura) {
      itens.push({ chave: 'titulo', html: campoHTML(
        { key: 'titulo', label: 'Título da figura composta', tipo: TIPO_CAMPO.TEXTO },
        b.dados.titulo ?? '', 'titulo',
      ) });
    }
    if (campos.some((f) => f.key === 'etiqueta')) {
      itens.push({ chave: 'etiqueta', html: ajudaEtiquetas() });
    }
    for (const f of campos) {
      if (f.inline) continue;
      const chave = prefixo + f.key;
      itens.push({ chave: f.key, html: campoHTML(f, estado.lerDados(b, chave) ?? '', chave) });
    }
    const configuracaoGrafico = celula.tipo === TIPO_LINHA_PRANCHA.FIGURA
      && String(b.dados.linhas?.find((l) => l.id === celula.linha)?.figura?.tipo || '') === 'grafico'
      ? htmlDaConfiguracaoGrafico(b, celula) : '';
    return html + agruparEmSecoes(itens, gruposAbertosConhecidos(abertos)) + configuracaoGrafico;
  }

  function htmlDaConfiguracaoGrafico(b: BlocoInspetor, celula: CelulaPrancha): string {
    const linha = b.dados.linhas?.find((l) => l.id === celula.linha);
    const f = linha?.figura ?? {};
    const atual = normalizarFigura(f.grafico || { tipo: 'contour_map', altura: 60, opcoes: {} })!;
    const rotulos: Record<string, string> = {
      explicit_2d: 'Função explícita 2D', polar: 'Polar', parametric_2d: 'Paramétrica 2D',
      linear_constraint: 'Restrição linear', ode_1st: 'EDO de primeira ordem', ode_2nd: 'EDO de segunda ordem',
      definite_integral: 'Integral definida', indefinite_integral: 'Integral indefinida',
      surface_3d: 'Superfície 3D', surface_3d_pm: 'Superfície 3D (paramétrica)',
      parametric_3d: 'Curva paramétrica 3D', parametric_surface_3d: 'Superfície paramétrica 3D',
      contour_map: 'Mapa de contorno', pde_heat: 'Mapa de calor (EDP)',
      vector_field_2d: 'Campo vetorial 2D', vector_field_3d: 'Campo vetorial 3D',
    };
    const tipo = TIPOS_DE_FIGURA.includes(atual.tipo) ? atual.tipo : 'contour_map';
    const opcoes = opcoesEfetivas({ tipo, opcoes: atual.opcoes });
    const path = `linhas.${celula.linha}.figura.grafico`;
    const tipos = TIPOS_DE_FIGURA.map((id) => `<option value="${esc(id)}"${id === tipo ? ' selected' : ''}>${esc(rotulos[id] || id)}</option>`).join('');
    const checks = ['showGrid', 'showAxisLabels', 'showColorbar', 'enforce1to1']
      .filter((chave) => chave !== 'enforce1to1' || camposDoTipo(tipo).some((campo) => campo.chave === chave)).map((chave) => {
      const rotulo = chave === 'showGrid' ? 'Grade de fundo' : chave === 'showAxisLabels' ? 'Rótulos dos eixos'
        : chave === 'enforce1to1' ? 'Manter proporção 1:1 dos eixos' : 'Escala de cores';
      return `<label><input type="checkbox" data-grafico-config="${chave}" data-grafico-path="${esc(path)}"${opcoes[chave] !== false ? ' checked' : ''}> ${rotulo}</label>`;
    }).join('');
    const paletas = PALETAS.map((p) => `<option value="${esc(p.valor)}"${p.valor === opcoes.palette ? ' selected' : ''}>${esc(p.label)}</option>`).join('');
    return '<details class="campo figura-config" open><summary>Configuração do gráfico</summary><div class="figura-config-corpo">'
      + `<label class="campo-rotulo">Tipo de gráfico<select data-grafico-config="tipo" data-grafico-path="${esc(path)}">${tipos}</select></label>`
      + `<label class="campo-rotulo">Altura do gráfico (mm)<input type="number" min="20" max="160" step="5" value="${atual.altura}" data-grafico-config="altura" data-grafico-path="${esc(path)}"></label>`
      + `<div class="opcoes-coluna">${checks}</div>`
      + `<label class="campo-rotulo">Paleta de cores<select data-grafico-config="palette" data-grafico-path="${esc(path)}">${paletas}</select></label>`
      + '<p class="ajuda">O tipo precisa ser compatível com a expressão. Exemplo de mapa de contorno: <code>z=x^2-y^2</code>.</p>'
      + '</div></details>';
  }

  /**
   * O que o modelo escolhido faz com o que está guardado na prancha: figuras
   * que não cabem no mockup e células de código (que só o modelo Livre desenha).
   * É aviso, não perda — nada é apagado do documento.
   */
  function avisoDoModeloDaPrancha(b: BlocoInspetor): string {
    if (estado.doc.estilo?.id === 'tg-ita') return '';
    const modelo = modeloPorId(b.dados.modelo);
    const figuras = linhasComFigura(b.dados as EntradaPrancha).length;
    const capacidade = capacidadeDoModelo(modelo);
    const notas = [];
    if (capacidade !== null && figuras > capacidade) {
      notas.push(`<b>${esc(modelo.rotulo)}</b> desenha ${capacidade} figura(s) e a prancha tem `
        + `${figuras}: as que sobram ficam guardadas até você trocar o modelo.`);
    }
    const codigos = (b.dados.linhas || []).filter((l) => l?.codigo).length;
    if (codigos && modelo.tipo !== 'livre') {
      notas.push(`${codigos} célula(s) de código ficam guardadas — elas só aparecem no modelo Livre.`);
    }
    if (!notas.length) return '';
    return `<div class="ajuda" style="margin-bottom:8px">${notas.join(' ')}</div>`;
  }

  /** Os campos do formulário e os recortes que valem para o bloco. */
  function camposDoFormulario(b: BlocoInspetor, def: DefinicaoInspetor) {
    // Campos com `inline: true` são editados na própria folha: aqui não aparecem,
    // para não existirem dois lugares dizendo a mesma coisa. O recorte só vale
    // nos mockups de célula fixa (grade e colunas), e o vão só nos mockups: no
    // Livre as linhas têm as proporções próprias, e os campos nem aparecem.
    const modelo = b.tipo === TIPO_BLOCO.PRANCHA ? modeloPorId(b.dados.modelo) : null;
    const figuraComposta = modelo && estado.doc.estilo?.id !== 'artbook';
    const definicaoCampos = (figuraComposta
      ? [{ key: 'titulo', label: 'Título da figura composta', tipo: TIPO_CAMPO.TEXTO }]
      : typeof def.fields === 'function' ? def.fields(b) : def.fields) ?? [];
    const campos = definicaoCampos.filter((f) => {
      if (f.inline) return false;
      // O CSS acadêmico mantém todas as células com fundo branco.
      if (b.tipo === TIPO_BLOCO.TABELA && f.key === 'listrada' && usaUmaColuna()) return false;
      if (f.key === 'recorte') return !!modelo && modeloAceitaRecorte(modelo);
      if (f.key === 'vao') return !!modelo && modelo.tipo !== 'livre';
      return true;
    });
    const temInline = definicaoCampos.some((f) => f.inline) || b.tipo === TIPO_BLOCO.PRANCHA;
    return { definicaoCampos, campos, temInline, figuraComposta };
  }

  /** O formulário do bloco inteiro (o caminho de sempre). */
  function htmlDoBloco(b: BlocoInspetor, def: DefinicaoInspetor): string {
    const { definicaoCampos, campos, temInline, figuraComposta } = camposDoFormulario(b, def);
    const pagina = paginaDoBlocoNaTela(b.id);
    const posicao = estado.doc.blocks.findIndex((x) => x.id === b.id);
    const total = estado.doc.blocks.length;
    let html = '<div class="insp-cabecalho">'
      + `<div class="insp-titulo"><span class="insp-nome"><b>${esc(figuraComposta ? 'Figura composta' : def.label)}</b>`
      + (temInline && def.dicaInline && !figuraComposta ? infoDe(String(def.dicaInline)) : '') + '</span>'
      + `<span class="insp-meta">${pagina ? `Página ${esc(pagina)} · ` : ''}bloco ${posicao + 1} de ${total}</span></div>`
      + '<div class="insp-acoes" role="group" aria-label="Ações do bloco">'
      + `<button type="button" data-ins-bloco="up" title="Mover o bloco para cima" aria-label="Mover o bloco para cima"${posicao <= 0 ? ' disabled' : ''}>↑</button>`
      + `<button type="button" data-ins-bloco="down" title="Mover o bloco para baixo" aria-label="Mover o bloco para baixo"${posicao >= total - 1 ? ' disabled' : ''}>↓</button>`
      + '<button type="button" data-ins-bloco="dup" title="Duplicar o bloco" aria-label="Duplicar o bloco">⧉</button>'
      + '<button type="button" data-ins-bloco="del" class="insp-perigo" title="Excluir o bloco" aria-label="Excluir o bloco">✕</button>'
      + '</div></div>';
    html += '<div class="campo ocultar-bloco-opcao">'
      + `<label class="rotulo-checkbox campo-opcao"><input type="checkbox" data-key="_oculto"${b.dados._oculto === true ? ' checked' : ''}>`
      + '<span>Ocultar este bloco da impressão</span></label>'
      + infoDe('O bloco continua salvo e editável. No LaTeX, fica dentro de <code>comment</code>; referências ficam comentadas no <code>.bib</code>.')
      + '</div>';

    // Material do aluno e do professor: o papel é a marcação do AUTOR (nada é
    // deduzido do texto) e o grupo transforma uma sequência de blocos comuns na
    // unidade do exercício. A decisão de quem aparece em cada versão fica em
    // Documento → Material (ver `material.mts`).
    if (!String(b.tipo || '').startsWith('pretextuais-')) {
      const papelAtual = papelDoBloco(b) || '';
      const grupo = nomeDoGrupo(b);
      // Fechado por padrão: num texto comum o material não é assunto. Abre sozinho quando o bloco
      // já tem papel ou grupo (e lembra o que o autor abriu).
      const abertoMaterial = abertos.has('material') || !!papelAtual || !!grupo;
      const membros = grupo ? blocosDoGrupo(st.doc.blocks, grupo).length : 0;
      const config = grupo ? grupoDoMaterial(materialDoDocumento(st.doc.metadadosAcademicos), grupo) : null;
      const off = grupo ? '' : ' disabled';
      const opcaoTipo = (tipo: TipoGrupo) => `<option value="${esc(tipo)}"${config?.tipo === tipo ? ' selected' : ''}>${esc(ROTULO_TIPO_GRUPO[tipo])}</option>`;
      const opcaoPapel = '<option value=""' + (config?.papel ? '' : ' selected') + '>— Sem papel próprio —</option>'
        + PAPEIS.map((papel) => `<option value="${esc(papel)}"${config?.papel === papel ? ' selected' : ''}>${esc(ROTULO_PAPEL[papel])}</option>`).join('');
      const resumo = grupo ? `${esc(grupo)} · ${membros}` : (papelAtual ? esc(ROTULO_PAPEL[papelAtual as keyof typeof ROTULO_PAPEL] ?? papelAtual) : 'sem marcação');
      html += `<details class="grupo-campos material-secao" data-grupo="material"${abertoMaterial ? ' open' : ''}>`
        + `<summary>Material<span class="insp-resumo">${resumo}</span></summary><div class="grupo-corpo">`
        + '<div class="campo material-do-bloco">'
        + rotuloComInfo('material-papel', 'Papel no material', 'A versão do aluno omite dica, resolução e orientação; "somente exercícios" deixa o texto corrido de fora.')
        + '<select id="material-papel" class="campo" data-key="_papel">'
        + '<option value=""' + (papelAtual ? '' : ' selected') + '>— Sem marcação —</option>'
        + PAPEIS.map((papel) => `<option value="${esc(papel)}"${papelAtual === papel ? ' selected' : ''}>${esc(ROTULO_PAPEL[papel])}</option>`).join('')
        + '</select>'
        + rotuloComInfo('material-grupo', 'Grupo (exercício)', 'Blocos com o mesmo grupo formam um exercício — o enunciado, a dica, a resolução e a figura dele.')
        + `<input id="material-grupo" class="campo" type="text" data-key="_grupo" value="${esc(grupo)}" placeholder="ex.: exercicio-banquete">`
        + '</div>'
        // O grupo é uma UNIDADE: move e duplica inteiro, com os blocos na ordem em que estão.
        // Sem grupo os controles ficam à vista, desativados, com o motivo.
        + `<div class="campo material-grupo-acoes"${grupo ? '' : ' data-sem-grupo'}>`
        + (grupo
          ? `<div class="insp-nota"><b>${esc(grupo)}</b> · ${membros} bloco(s) neste exercício</div>`
          : '<div class="insp-nota">Defina um grupo acima para ativar as opções do exercício.</div>')
        + '<label class="campo-rotulo" for="material-grupo-tipo">Natureza do grupo</label>'
        + `<select id="material-grupo-tipo" class="campo" data-material-grupo="tipo"${off}>${TIPOS_GRUPO.filter((tipo) => tipo !== TIPO_GRUPO.DUPLA || config?.tipo === TIPO_GRUPO.DUPLA).map(opcaoTipo).join('')}</select>`
        + '<label class="campo-rotulo" for="material-grupo-papel">Papel dos blocos sem marcação própria</label>'
        + `<select id="material-grupo-papel" class="campo" data-material-grupo="papel"${off}>${opcaoPapel}</select>`
        + `<label class="rotulo-checkbox campo-opcao"><input type="checkbox" data-material-grupo="ocultoNaImpressao"${config?.ocultoNaImpressao ? ' checked' : ''}${off}>`
        + '<span>Ocultar o exercício da impressão</span>' + infoDe('O exercício continua no projeto e na lista; só não sai na folha nem na impressão.') + '</label>'
        + `<label class="rotulo-checkbox campo-opcao"><input type="checkbox" data-material-grupo="paginaPropria"${config?.paginaPropria ? ' checked' : ''}${off}>`
        + '<span>Começar em página nova</span></label>'
        + '<div class="material-grupo-botoes">'
        + `<button type="button" class="campo-botao" data-material-acao="grupo-up" title="Mover o exercício inteiro para cima"${off}>↑ Subir o exercício</button>`
        + `<button type="button" class="campo-botao" data-material-acao="grupo-down" title="Mover o exercício inteiro para baixo"${off}>↓ Descer o exercício</button>`
        + `<button type="button" class="campo-botao" data-material-acao="grupo-dup" title="Duplicar o exercício inteiro, com IDs novos"${off}>⧉ Duplicar o exercício</button>`
        + '</div></div></div></details>';
    }

    // Só a dica PRÓPRIA do bloco (a da Prancha, a da Tabela…): a linha genérica
    // "o texto é editado na folha" se repetia em todo bloco e foi removida — não
    // valia uma vez por bloco, e o manual já diz isso.
    // O bloco de conteúdo dentro de uma folha escolhe em qual área do modelo
    // daquela folha entra — a mesma regra do paginador (`folhaDoBloco`).
    const folhaDona = folhaDoBloco(st.doc.blocks, b.id);
    if (folhaDona) html += htmlDaAreaDaFolha(folhaDona, b);
    if (b.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA || b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP
      || b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIFESP || b.tipo === TIPO_BLOCO.PRETEXTUAIS_USP_IFSC) {
      const destacado = document.documentElement.dataset.pretextualDestaques === 'todos';
      html += `<div class="campo pretextual-destaques"><button type="button" class="pretextual-destaque-toggle" data-pretextual-destacar aria-pressed="${destacado}">${destacado ? 'Ocultar realce adicional' : 'Realçar campos editáveis'}</button>`
        + '<button type="button" class="pretextual-destaque-toggle" data-pretextual-remover>Remover páginas pré-textuais</button></div>';
      // Seletor dos campos que têm CATÁLOGO OFICIAL (curso, programa, área,
      // opção, unidade) — vale para TODO template com lista em
      // `perfis/cursos.mts`. A UNIP e o ITA ficam de fora porque já têm um grupo
      // próprio mais completo, que lê a MESMA lista (e mostra a procedência).
      const perfilDoDocumento = document.documentElement.dataset.perfilDocumento ?? '';
      if (!['tcc-unip', 'tg-ita', 'tese-ita'].includes(perfilDoDocumento)) {
        for (const { campo, catalogo } of catalogosDoPerfil(perfilDoDocumento)) {
          html += htmlDoCatalogoDeCursos({
            bloco: b, campo, catalogo, aberto: abertos.has(`catalogo-${campo}`),
          });
        }
      }
      if (b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP && document.documentElement.dataset.perfilDocumento === 'tcc-unip') {
        const opcao = (chave: string, rotulo: string) => `<label class="rotulo-checkbox"><input type="checkbox" data-key="${chave}"${b.dados[chave] ? ' checked' : ''}> <span>${rotulo}</span></label>`;
        const gruposUnip: string[] = ['unip-curso', 'unip-orientacao', 'unip-ficha', 'unip-pre-textuais', 'unip-listas', 'unip-pos-textuais'];
        const grupoUnip = (id: string, nome: string, conteudo: string) => `<details class="grupo-campos" data-grupo="${id}"${abertos.has(id) || (id === 'unip-curso' && !gruposUnip.some((g) => abertos.has(g))) ? ' open' : ''}><summary>${nome}</summary><div class="grupo-corpo">${conteudo}</div></details>`;
        html += '<div class="ajuda">Os campos de capa, rosto, aprovação e resumo são editados diretamente nas folhas. A ficha catalográfica é montada automaticamente; informe a área de concentração e os assuntos para completar a catalogação.</div>';
        const cursoAtual = String(b.dados.curso || '').trim();
        const cursoConhecido = itensDoCursoUnip.includes(cursoAtual);
        const cidadeAtual = String(b.dados.cidade || '').trim();
        const opcoesCurso = opcoesUnip(catalogoCursoUnip, cursoConhecido ? cursoAtual : '', cidadeAtual);
        const outroSelecionado = !cursoConhecido && Boolean(cursoAtual);
        html += grupoUnip('unip-curso', 'Curso de graduação',
          '<div class="campo unip-cidade-seletor">'
          + '<label for="unip-cidade-select">Cidade ou localidade</label>'
          + `<select id="unip-cidade-select" class="campo" data-key="cidade" data-unip-cidade-select>`
          + `${opcoesUnip(catalogoCidadeUnip, cidadeAtual)}</select>`
          + '<div class="ajuda">As opções de curso consideram os campi e polos registrados para esta cidade.</div></div>'
          + '<div class="campo unip-curso-seletor">'
          + '<label for="unip-curso-select">Selecione o curso</label>'
          + `<select id="unip-curso-select" class="campo" data-unip-curso-select>`
          + `${opcoesCurso}`
          + `<option value="__outro__"${outroSelecionado ? ' selected' : ''}>Outro curso…</option></select>`
          + `<div class="unip-curso-personalizado"${outroSelecionado ? '' : ' hidden'}>`
          + '<label for="unip-curso-personalizado">Nome do curso</label>'
          + `<input id="unip-curso-personalizado" class="campo" type="text" data-key="curso" value="${esc(outroSelecionado ? cursoAtual : '')}" placeholder="Digite o nome do curso">`
          + '</div>'
          + '<div class="campo unip-grau-seletor">'
          + '<label for="unip-grau-select">Título de graduação</label>'
          + `<select id="unip-grau-select" class="campo" data-unip-grau-select>`
          + `<option value=""${!b.dados.grauGraduacao ? ' selected' : ''}>— Conforme o modelo UNIP —</option>`
          + `<option value="bacharelado"${b.dados.grauGraduacao === 'bacharelado' ? ' selected' : ''}>Bacharel</option>`
          + `<option value="licenciatura"${b.dados.grauGraduacao === 'licenciatura' ? ' selected' : ''}>Licenciado</option>`
          + `<option value="tecnologia"${b.dados.grauGraduacao === 'tecnologia' ? ' selected' : ''}>Tecnólogo</option>`
          + `<option value="outro"${b.dados.grauGraduacao === 'outro' ? ' selected' : ''}>Outro título…</option></select>`
          + `<div class="unip-grau-personalizado"${b.dados.grauGraduacao === 'outro' ? '' : ' hidden'}>`
          + '<label for="unip-titulo-graduacao">Título</label>'
          + `<input id="unip-titulo-graduacao" class="campo" type="text" data-key="tituloGraduacao" value="${esc(b.dados.tituloGraduacao || '')}" placeholder="Ex.: Engenheiro">`
          + '</div></div>'
          + '</div>');
        const temCoorientadorUnip = temCoorientadorAtivo(b.dados);
        html += grupoUnip('unip-orientacao', 'Orientação',
          `<div class="unip-orientador-campos"><h4>Orientador(a)</h4>${controlesOrientador(b.dados, 'orientador')}</div>`
          + '<div class="campo pretextual-coorientador-campo"><label class="rotulo-checkbox">'
          + `<input type="checkbox" data-key="temCoorientador"${temCoorientadorUnip ? ' checked' : ''}>`
          + ' <span>Incluir coorientador(a)</span></label></div>'
          + (temCoorientadorUnip ? `<div class="unip-orientador-campos"><h4>Coorientador(a)</h4>${controlesOrientador(b.dados, 'coorientador')}</div>` : ''));
        html += grupoUnip('unip-ficha', 'Ficha catalográfica',
          `<div class="campo"><label for="unip-ficha-area">Área de concentração</label><input id="unip-ficha-area" class="campo" type="text" data-key="fichaAreaConcentracao" value="${esc(b.dados.fichaAreaConcentracao || '')}" placeholder="Ex.: Tecnologia da Informação"></div>`
          + `<div class="campo"><label for="unip-ficha-assuntos">Assuntos</label><textarea id="unip-ficha-assuntos" class="campo" data-key="fichaAssuntos" rows="3" placeholder="Um assunto por linha ou separados por ponto e vírgula">${esc(b.dados.fichaAssuntos || '')}</textarea><div class="ajuda">Se deixar em branco, a ficha usa as palavras-chave do resumo.</div></div>`);
        const elegivelUnip = podeGerarAbstract({ ...b.dados });
        html += grupoUnip('unip-traducao', 'Tradução do resumo',
          '<div class="campo traducao-resumo">'
          + `<button type="button" data-gerar-abstract${elegivelUnip ? '' : ' disabled'}>Traduzir resumo e palavras-chave</button>`
          + `<p class="ajuda" data-traducao-status aria-live="polite">${elegivelUnip
            ? 'Traduz os campos preenchidos e atualiza Abstract e Keywords. A tradução roda neste navegador; na primeira vez, o modelo será baixado e guardado em cache.'
            : 'Preencha o Resumo ou as Palavras-chave para habilitar a tradução.'}</p></div>`);
        const paginasOpcionais = '<div class="unip-opcoes-grade">'
          + opcao('temDedicatoria', 'Dedicatória') + opcao('temAgradecimentos', 'Agradecimentos') + opcao('temEpigrafe', 'Epígrafe')
          + opcao('temErrata', 'Errata')
          + '</div>'
          + '<div class="campo">' + opcao('frenteVerso', 'Frente e verso (anverso)')
          + '<p class="ajuda">O manual da UNIP exige toda seção primária e os pré-textuais no anverso '
          + '(a ficha catalográfica é a exceção, no verso). Desmarque só se for imprimir frente apenas.</p></div>';
        html += grupoUnip('unip-pre-textuais', 'Páginas pré-textuais opcionais', paginasOpcionais);
        const listasOpcionais = '<div class="unip-opcoes-grade">'
          + opcao('temListaFiguras', 'Lista de ilustrações') + opcao('temListaTabelas', 'Lista de tabelas')
          + opcao('temAbreviaturas', 'Lista de abreviaturas') + opcao('temSiglas', 'Lista de siglas')
          + opcao('temSimbolos', 'Lista de símbolos') + '</div>';
        html += grupoUnip('unip-listas', 'Listas opcionais', listasOpcionais);
        html += grupoUnip('unip-pos-textuais', 'Elementos pós-textuais', '<div class="unip-opcoes-grade">'
          + opcao('temApendice', 'Apêndices') + opcao('temAnexo', 'Anexos') + '</div>'
          + '<div class="unip-acoes-pos-textuais"><button type="button" data-adicionar-pos-textual="apendice">+ Adicionar apêndice</button>'
          + '<button type="button" data-adicionar-pos-textual="anexo">+ Adicionar anexo</button></div>');
      }
      if (b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIFESP
        && document.documentElement.dataset.perfilDocumento === 'tese-unifesp') {
        const opcaoU = (chave: string, rotulo: string) => `<label class="rotulo-checkbox"><input type="checkbox" data-key="${chave}"${b.dados[chave] === true ? ' checked' : ''}> <span>${rotulo}</span></label>`;
        html += '<div class="ajuda">Capa, folha de rosto, ficha, folha de identificação, aprovação e resumo estruturado são editados diretamente nas folhas.</div>';
        html += '<details class="grupo-campos" data-grupo="unifesp-pre-textuais" open><summary>Páginas opcionais</summary><div class="grupo-corpo">'
          + '<div class="opcoes-coluna" style="display:flex;flex-direction:column;gap:2px;margin:6px 0;">'
          + opcaoU('temErrata', 'Errata')
          + opcaoU('temDedicatoria', 'Dedicatória')
          + opcaoU('temAgradecimentos', 'Agradecimentos')
          + opcaoU('temEpigrafe', 'Epígrafe')
          + '</div>'
          + '<div class="campo">' + opcaoU('frenteVerso', 'Frente e verso (anverso)')
          + '<p class="ajuda">Marque para imprimir frente e verso: cada elemento pré-textual e cada seção '
          + 'primária passa a começar no anverso, com a folha em branco que faltar.</p></div>'
          + '</div></details>';
        html += '<details class="grupo-campos" data-grupo="unifesp-listas"><summary>Listas</summary><div class="grupo-corpo">'
          + '<div class="ajuda">A norma 4.1.15 pede a lista de figuras e a de tabelas quando houver cinco ou mais. Deixe desmarcado para seguir a contagem automática.</div>'
          + '<div class="opcoes-coluna" style="display:flex;flex-direction:column;gap:2px;margin:6px 0;">'
          + opcaoU('temListaFiguras', 'Lista de figuras')
          + opcaoU('temListaTabelas', 'Lista de tabelas')
          + opcaoU('temAbreviaturas', 'Lista de abreviaturas, siglas e símbolos')
          + '</div></div></details>';
        html += '<details class="grupo-campos" data-grupo="unifesp-ia"><summary>Declaração de uso de IA</summary><div class="grupo-corpo">'
          + '<div class="ajuda">A declaração é obrigatória (norma 4.1.10). A folha sai por padrão com as duas declarações — a de uso e a negativa; apague a que não se aplica.</div>'
          + `<label class="rotulo-checkbox"><input type="checkbox" data-key="temDeclaracaoIA"${b.dados.temDeclaracaoIA !== false ? ' checked' : ''}> <span>Incluir a folha de declaração</span></label>`
          + '</div></details>';
      }
      if (b.tipo === TIPO_BLOCO.PRETEXTUAIS_ITA
        && ['tg-ita', 'tese-ita'].includes(document.documentElement.dataset.perfilDocumento!)) {
        // Os grupos dobráveis usam o mesmo .grupo-campos da figura; o id entra
        // em `abertos` no toggle e sobrevive ao redesenho. Se nenhum grupo do
        // bloco estiver aberto, o primeiro abre — regra do agruparEmSecoes.
        const idsPretextual = ['pretextual-conteudo', 'pretextual-orientacao', 'pretextual-paginas', 'pretextual-traducao'];
        const grupoPretextual = (id: string, nome: string, corpo: string) => {
          const aberta = abertos.has(id)
            || (id === idsPretextual[0] && !idsPretextual.some((g) => abertos.has(g)));
          return `<details class="grupo-campos" data-grupo="${id}"${aberta ? ' open' : ''}>`
            + `<summary>${nome}</summary><div class="grupo-corpo">${corpo}</div></details>`;
        };

        const catalogoIta = catalogoDeCurso('tg-ita', 'curso');
        const itensIta: readonly string[] = catalogoIta?.itens ?? [];
        const cursoAtual = String(b.dados.curso || '').trim();
        const cursoConhecido = itensIta.includes(cursoAtual);
        const opcoesCurso = itensIta.map((c) => (
          `<option value="${esc(c)}" title="${esc(c)}"${c === cursoAtual ? ' selected' : ''}>${esc(especializacaoDoCurso(c))}</option>`
        )).join('');
        const opcaoPersonalizada = (!cursoConhecido && cursoAtual)
          ? `<option value="${esc(cursoAtual)}" data-custom="true" selected>Personalizado: ${esc(cursoAtual)}</option>`
          : '';
        const opcaoVazia = `<option value=""${!cursoAtual ? ' selected' : ''}>— Selecione um curso do ITA —</option>`;
        html += grupoPretextual('pretextual-conteudo', 'Conteúdo',
          '<div class="campo pretextual-curso-seletor">'
          + '<label for="pretextual-curso-select">Curso de Graduação</label>'
          + `<select id="pretextual-curso-select" class="campo" data-key="curso" data-pretextual-curso>`
          + `${opcaoVazia}${opcoesCurso}${opcaoPersonalizada}`
          + '</select>'
          + '</div>');

        const temCoorientador = temCoorientadorAtivo(b.dados);
        const temDedicatoria = paginaOpcionalAtiva(b.dados, 'dedicatoria');
        const temAgradecimentos = paginaOpcionalAtiva(b.dados, 'agradecimentos');
        const temEpigrafe = paginaOpcionalAtiva(b.dados, 'epigrafe');
        // Direto, e não `paginaOpcionalAtiva`: a errata nasce desligada.
        const temErrata = b.dados.temErrata === true;

        html += grupoPretextual('pretextual-orientacao', 'Orientação',
          controlesOrientador(b.dados, 'orientador')
          + '<div class="campo pretextual-coorientador-campo">'
          + '<label class="rotulo-checkbox">'
          + `<input type="checkbox" data-key="temCoorientador"${temCoorientador ? ' checked' : ''}>`
          + ' <span>Incluir coorientador(a)</span>'
          + '</label></div>'
          + (temCoorientador ? controlesOrientador(b.dados, 'coorientador') : ''));

        const listas = entradasListasIta({ blocks: estado.doc.blocks, dados: b.dados, numeros: numeros() });
        let opcoesPaginas = '<div class="campo pretextual-paginas-opcionais">'
          + '<label>Páginas Opcionais</label>'
          + '<div class="opcoes-coluna" style="display:flex;flex-direction:column;gap:2px;margin:6px 0;">'
          + `<label class="rotulo-checkbox"><input type="checkbox" data-key="temDedicatoria"${temDedicatoria ? ' checked' : ''}> <span>Dedicatória</span></label>`
          + `<label class="rotulo-checkbox"><input type="checkbox" data-key="temAgradecimentos"${temAgradecimentos ? ' checked' : ''}> <span>Agradecimentos</span></label>`
          + `<label class="rotulo-checkbox"><input type="checkbox" data-key="temEpigrafe"${temEpigrafe ? ' checked' : ''}> <span>Epígrafe</span></label>`
          + `<label class="rotulo-checkbox"><input type="checkbox" data-key="temErrata"${temErrata ? ' checked' : ''}> <span>Errata</span></label>`
          + '</div></div>'
          + '<div class="campo pretextual-listas-opcionais"><label>Listas opcionais</label>';
        for (const lista of LISTAS_OPCIONAIS_ITA) {
          const prop = `tem${lista.chave[0].toUpperCase()}${lista.chave.slice(1)}`;
          const ativa = listaOpcionalAtiva(b.dados, lista.chave, listas[lista.chave]);
          opcoesPaginas += `<label class="rotulo-checkbox"><input type="checkbox" data-key="${prop}"${ativa ? ' checked' : ''}> <span>${esc(lista.titulo)}</span></label>`;
        }
        opcoesPaginas += '<div class="pretextual-ajustes-listas">'
          + '<label for="pretextual-largura-simbolos">Largura da coluna de símbolos (mm)</label>'
          + `<input id="pretextual-largura-simbolos" type="number" min="8" max="50" step="0.5" data-key="larguraColunaSimbolosMm" value="${esc(b.dados.larguraColunaSimbolosMm ?? 12.5)}">`
          + '<label for="pretextual-fonte-siglas">Tamanho do texto de abreviaturas e siglas (pt)</label>'
          + `<input id="pretextual-fonte-siglas" type="number" min="8" max="20" step="0.5" data-key="tamanhoFonteSiglasPt" value="${esc(b.dados.tamanhoFonteSiglasPt ?? 12)}">`
          + '</div>';
        opcoesPaginas += '</div>';
        opcoesPaginas += '<div class="campo pretextual-pos-textuais"><label>Páginas pós-textuais</label>'
          + '<div class="opcoes-coluna" style="display:flex;flex-direction:column;gap:2px;margin:6px 0;">';
        for (const pagina of PAGINAS_POS_TEXTUAIS_ITA) {
          const prop = `tem${pagina.chave[0].toUpperCase()}${pagina.chave.slice(1)}`;
          const ativa = b.dados[prop] === true;
          opcoesPaginas += `<label class="rotulo-checkbox"><input type="checkbox" data-key="${prop}"${ativa ? ' checked' : ''}> <span>${esc(pagina.titulo)}</span></label>`;
        }
        // As MESMAS ações do bloco da UNIP: o primeiro apêndice/anexo liga o
        // elemento A (que mora neste bloco, editável na própria folha); do
        // segundo em diante nasce um capítulo com `_posTextual` e a letra
        // seguinte (ver `app/colaboracao.ts`).
        opcoesPaginas += '</div>'
          + '<div class="unip-acoes-pos-textuais"><button type="button" data-adicionar-pos-textual="apendice">+ Adicionar apêndice</button>'
          + '<button type="button" data-adicionar-pos-textual="anexo">+ Adicionar anexo</button></div>';
        // A Folha de Registro é a última folha do TG: obrigatória na versão
        // FINAL, mas nasce DESLIGADA, como as demais pós-textuais opcionais —
        // um trabalho em rascunho não precisa dela. Campo ausente vale
        // desligado, o mesmo que `folhaRegistroAtiva` responde.
        const registroAtivo = b.dados.temFolhaRegistro === true;
        opcoesPaginas += '<label class="rotulo-checkbox"><input type="checkbox" data-key="temFolhaRegistro"'
          + `${registroAtivo ? ' checked' : ''}> <span>Folha de Registro do Documento</span></label>`;
        opcoesPaginas += '</div>'
          + '<div class="campo" style="margin-top:8px">'
          + `<label class="rotulo-checkbox"><input type="checkbox" data-key="frenteVerso"${b.dados.frenteVerso === true ? ' checked' : ''}> <span>Frente e verso (anverso)</span></label>`
          + '<p class="ajuda">Marque para imprimir frente e verso: cada elemento pré-textual e cada seção '
          + 'primária passa a começar no anverso, com a folha em branco que faltar.</p></div>'
          + '</div>';
        html += grupoPretextual('pretextual-paginas', 'Páginas e listas', opcoesPaginas);

        const elegivel = podeGerarAbstract({ ...b.dados });
        html += grupoPretextual('pretextual-traducao', 'Tradução automática',
          '<div class="campo traducao-resumo">'
          + `<button type="button" data-gerar-abstract${elegivel ? '' : ' disabled'}>Traduzir Resumo e Palavras-chave</button>`
          + `<p class="ajuda" data-traducao-status aria-live="polite">${elegivel
            ? 'Traduz os campos preenchidos e atualiza Abstract e Keywords. A tradução roda neste navegador; na primeira vez, o modelo será baixado e guardado em cache.'
            : 'Preencha o Resumo ou as Palavras-chave para habilitar a tradução.'}</p></div>`);
      }
    }
    if (b.tipo === TIPO_BLOCO.PARAGRAFO || b.tipo === TIPO_BLOCO.CITACAO) {
      html += htmlEstatisticas(calcularEstatisticasTexto(b.dados.texto));
    }
    if (b.tipo === TIPO_BLOCO.REFERENCIA) {
      const bibtex = String(b.dados.bibtex || '').trim() || bibTeXLegado({ ...b.dados, chave: String(b.dados.chave || b.id) });
      const entrada = analisarBibTeX(bibtex);
      const chave = entrada?.chave || b.dados.chave || 'chave';
      html += '<div class="ajuda" style="margin-bottom:8px">A chave reconhecida é '
        + `<span data-bibtex-resumo><code>\\cite{${esc(chave)}}</code></span>. `
        + 'A referência só aparece na lista quando é citada no texto.</div>';
      html += htmlControlesReferencia(blocoReferencia(b));
      if (modoDaReferencia(blocoReferencia(b)) === 'bibtex') {
        const camposReferencia = typeof def.fields === 'function' ? def.fields(b) : def.fields ?? [];
        const campoBibtex = camposReferencia.find((campo) => campo.key === 'bibtex');
        if (campoBibtex) html += campoHTML(campoBibtex, bibtex);
      }
      return html + '<div class="referencia-previa"><span class="inspetor-rotulo">Prévia da referência</span>'
        + '<p data-referencia-previa></p></div>';
    }
    if (b.tipo === TIPO_BLOCO.PRANCHA) html += avisoDoModeloDaPrancha(b);
    // Itens na ordem em que devem aparecer DENTRO da seção; o agrupador só
    // distribui. A ajuda das etiquetas é do campo `etiqueta`, por isso entra
    // como item dele em vez de solta no topo.
    const itens: Array<{ chave: string; html: string }> = [];
    if (definicaoCampos.some((f) => f.key === 'etiqueta')) {
      itens.push({ chave: 'etiqueta', html: ajudaEtiquetas() });
    }
    const coluna = campoColuna(def, b);
    if (coluna) itens.push({ chave: 'coluna', html: coluna });
    if (b.tipo === TIPO_BLOCO.NOTA_LATERAL && !usaUmaColuna() && (b.coluna || def.colunaPadrao) === COLUNA.NOTA) {
      const opcoes = estado.doc.blocks.filter(alvo => alvo.id !== b.id
        && (alvo.coluna || blocks[alvo.tipo]?.colunaPadrao) === COLUNA.TEXTO
        && !blocks[alvo.tipo]?.foraDoFluxo)
        .map((alvo, i) => {
          const definicao = blocks[alvo.tipo];
          const resumo = alvo.dados.titulo || alvo.dados.texto || alvo.dados.legenda || definicao?.label || alvo.tipo;
          return `<option value="${esc(alvo.id)}"${b.dados.blocoLateral === alvo.id ? ' selected' : ''}>${i + 1}. ${esc(String(resumo).slice(0, 90))}</option>`;
        }).join('');
      itens.push({ chave: 'coluna', html: '<div class="campo"><label for="nota-bloco-lateral">Ao lado do bloco</label>'
        + `<select id="nota-bloco-lateral" data-nota-bloco><option value="">Posição automática</option>${opcoes}</select>`
        + '<div class="ajuda">A nota acompanha o bloco quando o texto muda.</div></div>' });
    }
    for (const f of campos) {
      // O campo `figura` é o único COMPOSTO (dois `<select>` e dois botões, com
      // estado de carregamento): não cabe no `campoHTML`, que desenha um
      // controle por vez. A referência (incluindo o `bibtex`) já retornou acima.
      const valor = f.key === 'anoFonte' ? (b.dados.anoFonte || String(new Date().getFullYear()))
        : (b.dados[f.key] ?? '');
      itens.push({
        chave: f.key,
        html: b.tipo === TIPO_BLOCO.FOLHA && f.key === 'modelo'
          ? htmlDoSeletorDeModeloDaFolha(f, valor)
          : f.tipo === TIPO_CAMPO.FIGURA
            ? caixaDaFigura(b)
            : campoHTML(f, valor),
      });
    }

    html += agruparEmSecoes(itens, gruposAbertosConhecidos(abertos));
    // Lacunas de atividade: o texto do bloco pode trazer várias; a lista edita
    // cada uma. Vale para os campos `inline` também, porque é no texto escrito
    // direto na folha que elas costumam aparecer.
    for (const f of definicaoCampos) {
      if (f.tipo === TIPO_CAMPO.TEXTO || f.tipo === TIPO_CAMPO.AREA) html += htmlDasLacunas(f.key, b.dados[f.key]);
    }
    const textoComAtalhos = b.tipo === TIPO_BLOCO.PARAGRAFO || b.tipo === TIPO_BLOCO.CITACAO || b.tipo === TIPO_BLOCO.NOTA_LATERAL;
    if (textoComAtalhos) {
      html += htmlBarraSintaxe();
    }
    return html;
  }

  function desenhar() {
    const versao = ++versaoImagem;
    const b = estado.blocoPorId(estado.selecao);
    if (!b) {
      elInspetor.innerHTML = '<p class="vazio">Clique num bloco da lista (ou numa folha) para editar.</p>';
      return;
    }
    const def = blocks[b.tipo] as unknown as DefinicaoInspetor;
    const celula = celulaEscolhida(b, def);
    elInspetor.innerHTML = celula ? htmlDaCelula(b, def, celula) : htmlDoBloco(b, def);
    if (b.tipo === TIPO_BLOCO.REFERENCIA) atualizarResumoReferencia(b);
    // A caixa da figura já saiu (com "procurando…" ou com o que estava em
    // cache); aqui se dispara a busca das opções, se ainda não houver.
    if (!celula && b.tipo === TIPO_BLOCO.EQUACAO) buscarFigurasDaEquacao(b);
    if (celula) {
      const imagem = celula.tipo === TIPO_LINHA_PRANCHA.FIGURA
        ? String(estado.lerDados(b, `linhas.${celula.linha}.figura.imagem`) || '') : '';
      if (imagem) cartaoDeImagem.carregarMetadados(imagem, versao, () => versaoImagem);
    } else if (b.tipo === TIPO_BLOCO.FIGURA && b.dados.imagem) {
      cartaoDeImagem.carregarMetadados(String(b.dados.imagem), versao, () => versaoImagem);
    }
  }

  function valoresReferencia(): Record<string, string> {
    return Object.fromEntries([...elInspetor.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[data-referencia-campo]')]
      .map(campo => [campo.dataset.referenciaCampo ?? '', campo.value]));
  }

  function atualizarResumoReferencia(b: BlocoInspetor): void {
    const previa = elInspetor.querySelector('[data-referencia-previa]');
    if (previa) previa.textContent = entradaABNT(referenciaBibliografica(b)).replace(/\*\*/gu, '');
    const pendencias = elInspetor.querySelector('[data-referencia-pendencias]');
    const tipo = TIPOS_REFERENCIA.find(t => t.id === modoDaReferencia(blocoReferencia(b)));
    if (pendencias && tipo) {
      pendencias.textContent = pendenciasReferencia({ tipo, valores: valoresReferencia(),
      chaves: estado.doc.blocks.filter(outro => outro.tipo === TIPO_BLOCO.REFERENCIA && outro.id !== b.id)
          .map(outro => entradaDaReferencia(blocoReferencia(outro)).chave) });
    }
  }

  function editarReferenciaGuiada(e: Event): boolean {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo?.closest('[data-referencia-campo], [data-referencia-autoria]')) return false;
    const b = estado.blocoPorId(estado.selecao);
    if (!b || b.tipo !== TIPO_BLOCO.REFERENCIA) return false;
    const referencia = blocoReferencia(b);
    const tipo = TIPOS_REFERENCIA.find(t => t.id === modoDaReferencia(referencia));
    if (!tipo) return false;
    const institucional = elInspetor.querySelector<HTMLSelectElement>('[data-referencia-autoria]')?.value === 'entidade';
    const bibtex = bibtexDoFormulario({ entrada: entradaDaReferencia(referencia), tipo,
      valores: valoresReferencia(), institucional });
    if (bibtex) {
      estado.updateDados(b.id, 'modoReferencia', tipo.id);
      estado.updateDados(b.id, 'autoriaInstitucional', institucional);
      estado.updateDados(b.id, 'bibtex', bibtex);
      const entrada = analisarBibTeX(bibtex);
      if (entrada) {
        for (const [chave, valor] of Object.entries(dadosDaEntradaBibTeX(entrada) ?? {})) estado.updateDados(b.id, chave, valor);
        const resumo = elInspetor.querySelector('[data-bibtex-resumo]');
        if (resumo) resumo.innerHTML = `<code>\\cite{${esc(entrada.chave)}}</code>`;
      }
      agendar();
    }
    atualizarResumoReferencia(b);
    return true;
  }

  /**
   * Refaz as opções dos seletores que têm CASCATA, sem reconstruir o painel.
   *
   * O `desenhar()` roda quando a SELEÇÃO muda; uma troca de campo não o chama.
   * Trocar a cidade, então, deixava a lista de programas como estava, e o filtro
   * só valia na primeira montagem. Aqui as opções são refeitas na hora, com o
   * resto do painel (e o foco de quem está mexendo) intacto.
   */
  function atualizarCascata(b: BlocoInspetor, campoMudado = ''): void {
    const perfil = document.documentElement.dataset.perfilDocumento ?? '';
    // Ao trocar a cidade, descarte escolhas de unidade/programa que pertencem
    // a outro campus. Preservar essas opções fazia a lista nova continuar
    // mostrando a anterior como se ainda fosse válida.
    if (campoMudado) {
      for (const campo of limparCatalogosIncompativeis(perfil, b, campoMudado)) {
        estado.updateDados(b.id, campo, '');
      }
    }
    // Sincroniza também o próprio campo: uma escolha na folha não pode deixar
    // a cidade anterior aparecendo no inspetor.
    sincronizarCatalogos(elInspetor, perfil, b, campoMudado);
  }

  /** A figura da folha acompanha o slider na hora (o redesenho vem depois, adiado). */
  function larguraAoVivo(id: string, valor: number): void {
    if (!Number.isFinite(valor) || valor <= 0) return;
    const fig = paginas.querySelector<HTMLElement>(`figure.figura[data-id="${CSS.escape(id)}"]:not([data-celula-tipo])`);
    const moldura = fig?.querySelector<HTMLElement>('.figura-moldura');
    if (!fig || !moldura) return;
    moldura.style.maxWidth = `${Math.min(100, valor <= 1 ? valor * 100 : valor).toFixed(2)}%`;
    fig.querySelector('.figura-imagem-wrap')?.classList.add('figura-escalada');
    paginas.dispatchEvent(new CustomEvent('figura-largura-ao-vivo'));
  }

  function aoEditarCampo(e: Event): void {
    if (editarReferenciaGuiada(e)) return;
    const alvo = e.target instanceof Element ? e.target : null;
    const campo = alvo?.closest<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[data-key]');
    if (!campo) return;
    const b = estado.blocoPorId(estado.selecao);
    if (!b) return;
    const input = campo instanceof HTMLInputElement ? campo : null;
    const chave = campo.dataset.key;
    if (!chave) return;
    const faixaPareada = campo.closest<HTMLElement>('[data-faixa-pareada]');
    if (faixaPareada && input) {
      for (const par of faixaPareada.querySelectorAll<HTMLInputElement>('input[data-key]')) {
        if (par !== input) par.value = input.value;
      }
    }
    if (input?.type === 'checkbox') estado.checkpoint();
    const valor = input?.type === 'checkbox' ? input.checked
      : campo.type === 'number' || campo.type === 'range' ? Number(campo.value) : campo.value;
    registrarDiagnostico('inspetor', 'campo-alterado', {
      blocoId: b.id,
      tipo: b.tipo,
      chave,
      tipoInput: campo.type,
      valor,
    });
    estado.updateDados(b.id, chave, valor);
    if (chave === 'figuraLargura' && typeof valor === 'number') larguraAoVivo(b.id, valor);
    if (chave.endsWith('.figura.tipo')) {
      estado.salvar();
      redesenhar({ inspetor: true });
      return;
    }
    // A CASCATA precisa reagir NA HORA: o `desenhar()` só acontece quando a
    // SELEÇÃO muda, então trocar a cidade não refazia a lista de programas.
    atualizarCascata(b, chave);
    if (b.tipo === TIPO_BLOCO.REFERENCIA && chave === 'bibtex') {
      const entrada = analisarBibTeX(campo.value);
      const resumo = elInspetor.querySelector('[data-bibtex-resumo]');
      if (entrada) {
        const dados = dadosDaEntradaBibTeX(entrada) ?? {};
        for (const [chave, reconhecido] of Object.entries(dados)) estado.updateDados(b.id, chave, reconhecido);
        if (resumo) resumo.innerHTML = `<code>\\cite{${esc(entrada.chave)}}</code> · ${esc(entrada.tipo)}`;
      } else if (resumo) {
        resumo.textContent = 'BibTeX incompleto ou inválido';
      }
      atualizarResumoReferencia(b);
    }
    if (input?.type === 'checkbox') {
      estado.salvar();
      redesenhar({ inspetor: true });
    } else {
      agendar();
    }
  }

  // Seções abertas. Precisa sobreviver ao `desenhar()`, senão trocar de bloco
  // fecharia tudo de novo. `toggle` NÃO borbulha: o ouvinte é na captura.
  let abertos = new Set<string>(GRUPOS_ABERTOS_PADRAO);
  elInspetor.addEventListener('toggle', () => {
    abertos = new Set(
      [...elInspetor.querySelectorAll<HTMLElement>('.grupo-campos[open]')]
        .map((d) => d.dataset.grupo)
        .filter((id): id is string => id !== undefined),
    );
  }, true);

  /** Muda um atributo do GRUPO (natureza, papel, ocultar) em `m.material`. */
  function aoEditarGrupo(e: Event): boolean {
    const alvo = e.target instanceof Element ? e.target : null;
    const campo = alvo?.closest<HTMLInputElement | HTMLSelectElement>('[data-material-grupo]');
    const b = estado.blocoPorId(estado.selecao);
    const grupo = nomeDoGrupo(b);
    if (!campo || !grupo) return false;
    const material = materialDoDocumento(st.doc.metadadosAcademicos);
    const config = grupoDoMaterial(material, grupo);
    const chave = campo.dataset.materialGrupo!;
    const valor = campo instanceof HTMLInputElement && campo.type === 'checkbox' ? campo.checked : campo.value;
    const novo = normalizarMaterial({
      ...material,
      grupos: {
        ...material.grupos,
        [grupo]: {
          ...config,
          [chave]: chave === 'papel' ? (valor || null) : valor,
        },
      },
    });
    st.checkpoint();
    st.doc.metadadosAcademicos = comMaterial(st.doc.metadadosAcademicos, novo);
    st.salvar();
    redesenhar({ inspetor: true });
    return true;
  }

  /** Edita uma lacuna pela lista do inspetor: reescreve só a marcação dela no campo. */
  function aoEditarLacuna(e: Event): boolean {
    const alvo = e.target instanceof Element ? e.target : null;
    const item = alvo?.closest<HTMLElement>('[data-lacuna-indice]');
    const b = estado.blocoPorId(estado.selecao);
    if (!alvo || !item || !b) return false;
    const campo = item.dataset.lacunaCampo ?? '';
    const indice = Number(item.dataset.lacunaIndice);
    const atual = String(b.dados[campo] ?? '');
    let novo = atual;
    if (alvo.closest('[data-lacuna-remover]')) {
      if (e.type !== 'click') return true;
      novo = removerLacuna(atual, indice);
    } else if (alvo instanceof HTMLInputElement && alvo.hasAttribute('data-lacuna-resposta')) {
      novo = trocarLacuna(atual, indice, { resposta: alvo.value });
    } else if (alvo instanceof HTMLInputElement && alvo.hasAttribute('data-lacuna-letras')) {
      novo = trocarLacuna(atual, indice, { letras: alvo.checked });
    } else if (alvo instanceof HTMLInputElement && alvo.hasAttribute('data-lacuna-largura')) {
      const mm = alvo.value === '' ? null : Math.max(5, Math.min(170, Number(alvo.value)));
      novo = trocarLacuna(atual, indice, { largura: mm });
    } else return false;
    if (novo === atual) return true;
    if (e.type !== 'input' || alvo instanceof HTMLInputElement && alvo.type === 'checkbox') estado.checkpoint();
    estado.updateDados(b.id, campo, novo);
    if (e.type === 'input' && alvo instanceof HTMLInputElement && alvo.type === 'text') agendar();
    else { estado.salvar(); redesenhar({ inspetor: true }); }
    return true;
  }
  elInspetor.addEventListener('click', (e: Event) => { aoEditarLacuna(e); });
  elInspetor.addEventListener('change', (e: Event) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (alvo?.closest('[data-lacuna-indice]') && alvo.matches('input[type=checkbox], input[type=number]')) aoEditarLacuna(e);
  });

  elInspetor.addEventListener('input', (e: Event) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (alvo?.closest('[data-lacuna-indice]')) {
      if (alvo.matches('input[type=text]')) aoEditarLacuna(e);
      return;
    }
    if (aoEditarGrupo(e)) return;
    aoEditarCampo(e);
  });
  // O desenho do documento também pode ter mudado o texto do bloco (desfazer,
  // update remoto, edição na folha). A lista de lacunas é refeita por inteiro
  // no `desenhar()`, mas o render comum não chama o inspetor; aqui ela se
  // atualiza sozinha, sem tocar nos outros campos.
  document.addEventListener('artbook:documento-renderizado', atualizarLacunas);

  // O texto da folha atualiza o state sem reconstruir o inspetor. Atualizamos
  // apenas este cartão, depois do listener de input do editor em #paginas.
  document.addEventListener('input', (e: Event) => {
    const alvo = e.target instanceof HTMLElement ? e.target : null;
    if (!alvo) return;
    if (paginas.contains(alvo) && alvo.closest<HTMLElement>('[data-id]')?.dataset.id === estado.selecao) {
      atualizarEstatisticas();
      atualizarLacunas();
    }
    const campoPretextual = alvo.closest<HTMLElement>('[data-pretextual-direct]');
    if (!campoPretextual || !paginas.contains(campoPretextual)
        || campoPretextual.dataset.id !== estado.selecao) return;

    // Editar a CIDADE na própria folha também refaz a lista de programas do
    // inspetor: a cascata não pode depender de ONDE o campo foi mexido.
    const blocoNaFolha = estado.blocoPorId(estado.selecao);
    if (blocoNaFolha) atualizarCascata(blocoNaFolha, campoPretextual.dataset.campo ?? '');

    if (campoPretextual.dataset.campo === 'curso') {
      const selectCurso = elInspetor.querySelector<HTMLSelectElement>('[data-pretextual-curso], [data-unip-curso-select]');
      if (selectCurso) {
        const bloco = estado.blocoPorId(estado.selecao);
        const valorAtual = String(bloco?.dados?.curso || '').trim();
        if (selectCurso.hasAttribute('data-unip-curso-select')) {
          const personalizado = elInspetor.querySelector<HTMLElement>('.unip-curso-personalizado');
          const entradaPersonalizada = personalizado?.querySelector<HTMLInputElement>('[data-key="curso"]');
          const conhecido = itensDoCursoUnip.includes(valorAtual);
          selectCurso.value = conhecido ? valorAtual : (valorAtual ? '__outro__' : '');
          if (entradaPersonalizada) entradaPersonalizada.value = conhecido ? '' : valorAtual;
          if (personalizado) personalizado.hidden = conhecido || !valorAtual;
          return;
        }
        const opt = [...selectCurso.options].find((o) => o.value === valorAtual);
        if (!opt && valorAtual) {
          let optCustom = selectCurso.querySelector<HTMLOptionElement>('option[data-custom]');
          if (!optCustom) {
            optCustom = document.createElement('option');
            optCustom.dataset.custom = 'true';
            selectCurso.appendChild(optCustom);
          }
          optCustom.value = valorAtual;
          optCustom.textContent = `Personalizado: ${valorAtual}`;
          selectCurso.value = valorAtual;
        } else if (opt) {
          selectCurso.value = valorAtual;
        } else {
          selectCurso.value = '';
        }
      }
      return;
    }

    if (!['resumo', 'palavrasChave', 'abstract'].includes(campoPretextual.dataset.campo ?? '')) return;
    const botao = elInspetor.querySelector<HTMLButtonElement>('[data-gerar-abstract]');
    const bloco = estado.blocoPorId(estado.selecao);
    if (!botao || !bloco || botao.dataset.busy === 'true') return;
    const dadosAtuais = estado.blocoPorId(estado.selecao)?.dados || bloco.dados;
    const elegivel = podeGerarAbstract({ ...dadosAtuais });
    botao.disabled = !elegivel;
    const status = elInspetor.querySelector('[data-traducao-status]');
    if (status) status.textContent = elegivel
      ? 'Clique para traduzir novamente os campos preenchidos; os resultados existentes serão atualizados.'
      : 'Preencha o Resumo ou as Palavras-chave para habilitar a tradução.';
  });

  // Preserva o caret da folha no clique dos atalhos, como a barra de formato.
  elInspetor.addEventListener('mousedown', (e: MouseEvent) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (alvo?.closest('button[data-ins-acao]')) e.preventDefault();
  });

  /**
   * Mover/duplicar o GRUPO (o exercício inteiro). A conta é do `material.mts`
   * — o inspetor só entrega o documento e o nome do grupo. Um clique é um
   * passo do desfazer (`aplicarBlocos` faz o checkpoint).
   */
  function acaoDoGrupo(acao: string | undefined): void {
    const b = estado.blocoPorId(estado.selecao);
    const grupo = nomeDoGrupo(b);
    if (!b || !grupo) return;
    if (acao === 'grupo-dup') {
      const resultado = duplicarGrupo(st.doc.blocks, grupo, st.novoIdBloco);
      if (!resultado) return;
      st.aplicarBlocos(resultado.blocos, { selecao: resultado.ids[0] });
    } else if (acao === 'grupo-up' || acao === 'grupo-down') {
      const novos = moverGrupo(estado.doc.blocks, grupo, acao === 'grupo-up' ? -1 : 1);
      if (!novos) return;
      st.aplicarBlocos(novos, { selecao: st.selecao });
    } else {
      return;
    }
    estado.salvar();
    redesenhar({ inspetor: true });
  }

  /** Mover, duplicar e excluir o bloco aberto — os mesmos gestos da lista, um passo do desfazer cada. */
  function acaoDoBloco(acao: string | undefined): void {
    const b = estado.blocoPorId(estado.selecao);
    if (!b) return;
    if (acao === 'up') st.moveBlock(b.id, -1);
    else if (acao === 'down') st.moveBlock(b.id, +1);
    else if (acao === 'dup') st.duplicateBlock(b.id);
    else if (acao === 'del') {
      st.removeBlock(b.id);
    } else return;
    aoMudarEstrutura();
    redesenhar({ inspetor: true });
  }

  elInspetor.addEventListener('click', (e: MouseEvent) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    const acaoMaterial = alvo.closest<HTMLElement>('[data-material-acao]');
    if (acaoMaterial) { acaoDoGrupo(acaoMaterial.dataset.materialAcao); return; }
    const acaoBloco = alvo.closest<HTMLButtonElement>('[data-ins-bloco]');
    if (acaoBloco && !acaoBloco.disabled) { acaoDoBloco(acaoBloco.dataset.insBloco); return; }
    const adicionarPosTextual = alvo.closest<HTMLElement>('[data-adicionar-pos-textual]');
    if (adicionarPosTextual) {
      aoAdicionarPosTextual(adicionarPosTextual.dataset.adicionarPosTextual);
      return;
    }
    const tipoReferencia = alvo.closest<HTMLElement>('[data-referencia-tipo]');
    if (tipoReferencia) {
      const b = estado.blocoPorId(estado.selecao);
      const modo = tipoReferencia.dataset.referenciaTipo;
      if (!b || b.tipo !== TIPO_BLOCO.REFERENCIA
          || !(modo === 'bibtex' || TIPOS_REFERENCIA.some(t => t.id === modo))) return;
      estado.checkpoint();
      estado.updateDados(b.id, 'modoReferencia', modo);
      estado.salvar();
      redesenhar({ inspetor: true });
      return;
    }
    // A volta é do app (ele é quem guarda a célula escolhida); ele redesenha.
    if (alvo.closest('[data-voltar-prancha]')) { aoVoltarParaPrancha(); return; }
    const botaoAbstract = alvo.closest<HTMLButtonElement>('[data-gerar-abstract]');
    if (botaoAbstract) {
      const b = estado.blocoPorId(estado.selecao);
      if (!b || (b.tipo !== TIPO_BLOCO.PRETEXTUAIS_ITA && b.tipo !== TIPO_BLOCO.PRETEXTUAIS_UNIP)) return;
      const perfilTraducao = b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP ? 'tcc-unip' : 'tg-ita';
      const id = b.id;
      const resumo = String(b.dados.resumo ?? '').trim();
      const palavrasChave = String(b.dados.palavrasChave ?? '').trim();
      const status = elInspetor.querySelector('[data-traducao-status]');
      if (!podeGerarAbstract({ ...b.dados, resumo, palavrasChave })) return;
      botaoAbstract.dataset.busy = 'true';
      botaoAbstract.disabled = true;
      if (status) status.textContent = 'Preparando o modelo local e traduzindo… Na primeira vez, o download pode demorar.';
      registrarDiagnostico({ modulo: 'traducao-resumo', etapa: 'inicio', perfil: perfilTraducao, motor: 'bergamot', caracteres: resumo.length + palavrasChave.length });
      const inicioTraducao = performance.now();
      gerarAbstract({
        resumo,
        abstract: b.dados.abstract,
        palavrasChave,
        keywords: b.dados.keywords,
        getDados: () => estado.blocoPorId(id)?.dados ?? {},
        traduzir: (texto) => traduzirResumoLocal(texto, {
          progresso: (() => {
            let ultimoPct = -2, ultimoToque = 0;
            return (evento) => {
              if (!status?.isConnected) return;
              if (evento.status === 'download') {
                const baixados = evento.baixados ?? 0;
                const total = evento.total ?? 0;
                const pct = total
                  ? Math.min(100, Math.round(100 * baixados / total)) : -1;
                // Os chunks chegam dezenas de vezes por segundo; a barra só
                // redesenha quando o percentual muda (ou a cada 150 ms).
                const agora = performance.now();
                if (pct === ultimoPct && agora - ultimoToque < 150) return;
                ultimoPct = pct; ultimoToque = agora;
                const mb = baixados
                  ? ` ${(baixados / 1048576).toFixed(1)} de ${(total / 1048576).toFixed(0)} MB` : '';
                status.innerHTML = 'Baixando o modelo local de tradução…'
                  + `<span class="traducao-progresso${pct < 0 ? ' indeterminado' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100"${pct >= 0 ? ` aria-valuenow="${pct}"` : ''}><i${pct >= 0 ? ` style="width:${pct}%"` : ''}></i></span>`
                  + `<span class="traducao-progresso-num">${pct >= 0 ? pct + '%' : ''}${mb}</span>`;
              } else {
                ultimoPct = -2;
                status.innerHTML = 'Traduzindo neste navegador…'
                  + '<span class="traducao-progresso indeterminado" role="progressbar"><i></i></span>'
                  + '<span class="traducao-progresso-num">O resultado precisará de revisão humana.</span>';
              }
            };
          })(),
        }),
        gravar(texto, keywordsTraduzidas) {
          estado.checkpoint();
          if (texto) estado.updateDados(id, 'abstract', texto);
          if (keywordsTraduzidas) estado.updateDados(id, 'keywords', keywordsTraduzidas);
          registrarDiagnostico({ modulo: 'traducao-resumo', etapa: 'concluida', perfil: perfilTraducao, motor: 'bergamot', caracteres: texto.length + keywordsTraduzidas.length, duracaoMs: Math.round(performance.now() - inicioTraducao) });
          redesenhar({ inspetor: true });
        },
      }).then((resultado) => {
        if (resultado.gerado) return;
        const mensagem = resultado.motivo === 'resumo-alterado'
          ? 'O Resumo mudou durante a tradução. Gere novamente para usar a versão atual.'
          : resultado.motivo === 'palavras-chave-alteradas'
            ? 'As palavras-chave mudaram durante a tradução. Gere novamente para usar a versão atual.'
            : resultado.motivo === 'abstract-preenchido'
              ? 'O Abstract foi preenchido durante a tradução; o seu texto foi preservado.'
              : resultado.motivo === 'keywords-preenchidos'
                ? 'As Keywords foram preenchidas durante a tradução; o seu texto foi preservado.'
                : 'A tradução não retornou texto. Tente novamente.';
        registrarDiagnostico({ modulo: 'traducao-resumo', etapa: 'nao-aplicada', perfil: perfilTraducao, motivo: resultado.motivo });
        if (status?.isConnected) status.textContent = mensagem;
        if (botaoAbstract.isConnected) {
          delete botaoAbstract.dataset.busy;
          botaoAbstract.disabled = !podeGerarAbstract({
            resumo: estado.blocoPorId(id)?.dados.resumo,
            palavrasChave: estado.blocoPorId(id)?.dados.palavrasChave,
          });
        }
      }).catch((erro) => {
        registrarDiagnostico({ modulo: 'traducao-resumo', etapa: 'falha-modelo', perfil: perfilTraducao, motor: 'bergamot', erro: String(erro?.message || erro).slice(0, 240) });
        if (status?.isConnected) status.textContent = 'Não foi possível carregar o tradutor. Verifique a conexão e tente novamente.';
        if (botaoAbstract.isConnected) {
          delete botaoAbstract.dataset.busy;
          botaoAbstract.disabled = !podeGerarAbstract({
            resumo: estado.blocoPorId(id)?.dados.resumo,
            palavrasChave: estado.blocoPorId(id)?.dados.palavrasChave,
          });
        }
      });
      return;
    }
    // Modelo da prancha/folha: troca o mockup e REPAGINA (a folha muda de desenho).
    const btnModelo = alvo.closest<HTMLButtonElement>('button[data-modelo]');
    if (btnModelo) {
      const bloco = estado.blocoPorId(estado.selecao);
      if (!bloco) return;
      const escolhido = btnModelo.dataset.modelo;
      if (bloco.tipo === TIPO_BLOCO.PRANCHA) {
        if (modeloPorId(bloco.dados.modelo).id === escolhido) return;
        estado.checkpoint();
        estado.updateDados(bloco.id, 'modelo', escolhido);
        redesenhar({ inspetor: true });
        return;
      }
      if (bloco.tipo === TIPO_BLOCO.FOLHA) {
        if (!escolhido || !MODELOS_FOLHA.some((m) => m.id === escolhido)) return;
        if (modeloDaFolha(bloco.dados.modelo).id === escolhido) return;
        estado.checkpoint();
        estado.updateDados(bloco.id, 'modelo', escolhido);
        redesenhar({ inspetor: true });
        return;
      }
      return;
    }
    // Figura da equação: gerar, trocar ou remover.
    const acaoFigura = acaoDoEvento(e);
    if (acaoFigura) {
      const b = alvoDaFigura();
      if (b) aplicarAcaoDeFigura(b, acaoFigura);
      return;
    }
    const atalho = alvo.closest<HTMLButtonElement>('button[data-ins-acao]');
    if (atalho) {
      const acao = ACOES_INLINE.find((item) => item.id === atalho.dataset.insAcao);
      const selecao = window.getSelection();
      const range = selecao?.rangeCount ? selecao.getRangeAt(0) : null;
      const inicio = range
        ? range.startContainer instanceof Element
          ? range.startContainer : range.startContainer.parentElement
        : null;
      const campo = inicio?.closest<HTMLElement>('[data-campo][contenteditable="true"]');
      if (!acao || !selecao || !range || !campo || !paginas.contains(campo) || campo.dataset.id !== estado.selecao
          || !campo.contains(range.endContainer) || campo.hasAttribute(DATA_ATTR.TEX)) return;

      const prefixo = document.createTextNode(acao.prefixo);
      const sufixo = document.createTextNode(acao.sufixo);
      const conteudo = range.collapsed ? document.createTextNode(acao.exemplo) : range.extractContents();
      const trecho = document.createDocumentFragment();
      trecho.append(prefixo, conteudo, sufixo);
      range.insertNode(trecho);
      const novaSelecao = document.createRange();
      novaSelecao.setStartAfter(prefixo);
      novaSelecao.setEndBefore(sufixo);
      selecao.removeAllRanges();
      selecao.addRange(novaSelecao);
      campo.focus({ preventScroll: true });
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const tikz = alvo.closest<HTMLElement>('[data-tikz]');
    if (tikz) {
      const b = estado.blocoPorId(estado.selecao);
      const campo = tikz.dataset.tikz;
      if (!b || !campo) return;
      const campoCodigo = campo.replace(/[^.]+$/, 'tikz');
      abrirEditorTikz({
        codigo: String(estado.lerDados(b, campoCodigo) || ''),
        inserir: async (arquivo, codigo) => {
          if (!estado.blocoPorId(b.id)) throw new Error('A figura foi removida do documento.');
          const input = document.createElement('input');
          input.type = 'file';
          const arquivos = new DataTransfer();
          arquivos.items.add(arquivo);
          input.files = arquivos.files;
          await aoEscolherImagem(b.id, campo, input, true);
          estado.updateDados(b.id, campoCodigo, codigo);
          estado.salvar();
          redesenhar({ inspetor: true });
        },
      });
      return;
    }
    const escolher = alvo.closest<HTMLElement>('[data-upload-select]');
    if (escolher) {
      elInspetor.querySelector<HTMLElement>(`[data-upload-key="${escolher.dataset.uploadSelect}"]`)?.click();
      return;
    }
    const btn = alvo.closest<HTMLButtonElement>('button[data-coluna]');
    if (!btn || usaUmaColuna()) return;
    const b = estado.blocoPorId(estado.selecao);
    if (!b) return;
    estado.setColuna(b.id, btn.dataset.coluna);
    redesenhar({ inspetor: true });
  });

  elInspetor.addEventListener('change', (e: Event) => {
    const alvo = e.target instanceof Element ? e.target : null;
    if (!alvo) return;
    if (alvo instanceof HTMLSelectElement && alvo.hasAttribute('data-nota-bloco')) {
      const b = estado.blocoPorId(estado.selecao);
      if (!b || b.tipo !== TIPO_BLOCO.NOTA_LATERAL) return;
      estado.checkpoint();
      estado.updateDados(b.id, 'blocoLateral', alvo.value);
      estado.salvar();
      redesenhar({ inspetor: true });
      return;
    }
    const controleGrafico = alvo.closest<HTMLElement>('[data-grafico-config]');
    if (controleGrafico) {
      const bloco = estado.blocoPorId(estado.selecao);
      const path = controleGrafico.dataset.graficoPath;
      const chave = controleGrafico.dataset.graficoConfig;
      if (!bloco || !path || !chave) return;
      const atual = (estado.lerDados(bloco, path) as Record<string, unknown> | undefined)
        || { tipo: 'contour_map', altura: 60, opcoes: {} };
      const proximo = structuredClone(atual);
      if (chave === 'tipo') proximo.tipo = TIPOS_DE_FIGURA.includes((alvo as HTMLSelectElement).value)
        ? (alvo as HTMLSelectElement).value : 'contour_map';
      else if (chave === 'altura') proximo.altura = Math.max(20, Math.min(160, Number((alvo as HTMLInputElement).value) || 60));
      else {
        const opcoes = (proximo.opcoes && typeof proximo.opcoes === 'object' ? proximo.opcoes : {}) as Record<string, unknown>;
        opcoes[chave] = alvo instanceof HTMLInputElement && alvo.type === 'checkbox' ? alvo.checked : (alvo as HTMLSelectElement).value;
        proximo.opcoes = opcoes;
      }
      estado.checkpoint();
      estado.updateDados(bloco.id, path, proximo);
      agendar();
      return;
    }
    const cidadeUnip = alvo.closest<HTMLSelectElement>('[data-unip-cidade-select]');
    if (cidadeUnip) {
      const bloco = estado.blocoPorId(estado.selecao);
      if (bloco && String(bloco.dados.cidade ?? '') !== cidadeUnip.value) aoEditarCampo(e);
      return;
    }
    const catalogo = alvo.closest<HTMLSelectElement>('select[data-catalogo-campo]');
    if (catalogo) {
      const bloco = estado.blocoPorId(estado.selecao);
      const chave = catalogo.dataset.key;
      // O input normalmente já gravou a escolha. Aceita change sozinho sem
      // duplicar gravação e agendamento quando os dois eventos chegam.
      if (bloco && chave && String(bloco.dados[chave] ?? '') !== catalogo.value) aoEditarCampo(e);
      return;
    }
    const grauUnip = alvo.closest<HTMLSelectElement>('[data-unip-grau-select]');
    if (grauUnip) {
      const outro = grauUnip.value === 'outro';
      const campoOutro = elInspetor.querySelector<HTMLElement>('.unip-grau-personalizado');
      if (campoOutro) campoOutro.hidden = !outro;
      const bloco = estado.blocoPorId(estado.selecao);
      if (bloco) {
        estado.updateDados(bloco.id, 'grauGraduacao', grauUnip.value);
        agendar();
      }
      if (outro) campoOutro?.querySelector('input')?.focus();
      return;
    }
    const cursoUnip = alvo.closest<HTMLSelectElement>('[data-unip-curso-select]');
    if (cursoUnip) {
      const outro = cursoUnip.value === '__outro__';
      const campoOutro = elInspetor.querySelector<HTMLElement>('.unip-curso-personalizado');
      if (campoOutro) campoOutro.hidden = !outro;
      if (outro) {
        campoOutro?.querySelector('input')?.focus();
        return;
      }
      const bloco = estado.blocoPorId(estado.selecao);
      if (bloco) {
        estado.updateDados(bloco.id, 'curso', cursoUnip.value);
        agendar();
      }
      return;
    }
    if (alvo.closest('[data-referencia-autoria]')) {
      estado.checkpoint();
      editarReferenciaGuiada(e);
      return;
    }
    // Altura do quadro da figura: aplica na hora (é ajuste de desenho, não
    // escolha de conteúdo).
    const acaoFigura = acaoDoEvento(e);
    if (acaoFigura) {
      const b = alvoDaFigura();
      if (b) aplicarAcaoDeFigura(b, acaoFigura);
      return;
    }
    const input = alvo.closest<HTMLInputElement>('[data-upload-key]');
    if (input?.dataset.uploadKey && estado.selecao) aoEscolherImagem(estado.selecao, input.dataset.uploadKey, input);
    if (alvo.closest('[data-key]')) aoEditarCampo(e);
  });

  // A equação (ou a figura dela) pode ter sido mexida no painel flutuante: as
  // opções — e o botão — são outros. Refaz só a caixa, sem tocar no resto do
  // inspetor (o cursor pode estar num campo).
  aoMudarEquacao(() => {
    const b = alvoDaFigura();
    if (!b) return;
    repintarCaixaDaFigura();
    const latex = String(b.dados.latex ?? '').trim();
    if (cargasDaFigura.get(b.id)?.latex === latex) return;
    cargasDaFigura.delete(b.id);
    buscarFigurasDaEquacao(b);
  });

  return { desenhar };
}
