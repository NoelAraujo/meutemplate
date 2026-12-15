// filepath: web/src/blocks/folha-atividade.mts
// ============================================================================
// FOLHA DE ATIVIDADE — modelo puro da página inteira de exercícios.
//
// O bloco `folha` guarda só o cabeçalho (título, subtítulo, modelo). O CONTEÚDO
// são os blocos comuns que vêm DEPOIS dele no documento, até o próximo `folha`
// ou `capitulo` — mesma ideia de `_grupo`/`_papel` do `material.mts`: os blocos
// continuam sendo os tipos de sempre, com IDs e edição normais.
//
// Módulo PURO (sem DOM): o agrupamento, o modelo e a área escolhida por
// `d._area` são testáveis no Node e usados pelo paginador e pelo renderizador.
// ============================================================================

import { TIPO_BLOCO } from '../constants.ts';

/** Identificadores dos modelos. O id vai para o documento salvo. */
export const MODELO_FOLHA = {
  CAIXAS: 'caixas',
  COLUNAS: 'colunas',
  LEITURA: 'leitura',
  INVESTIGACAO: 'investigacao',
  MISTA: 'mista',
} as const;

export type ModeloFolhaId = (typeof MODELO_FOLHA)[keyof typeof MODELO_FOLHA];

/** Áreas de um modelo: a letra é a mesma de `d._area`. */
export const AREAS_FOLHA = ['a', 'b', 'c', 'd'] as const;
export type AreaFolha = (typeof AREAS_FOLHA)[number];

export interface AreaDoModelo {
  id: AreaFolha;
  rotulo: string;
}

export interface ModeloFolha {
  id: string;
  rotulo: string;
  descricao: string;
  areas: readonly AreaDoModelo[];
}

/**
 * Os modelos na ordem em que o inspetor os mostra.
 *
 * Cada modelo declara as áreas que possui — é a letra de `d._area`. O primeiro
 * modelo (`caixas`) é a rede para documento antigo ou id desconhecido.
 */
export const MODELOS_FOLHA: readonly ModeloFolha[] = Object.freeze([
  Object.freeze({
    id: MODELO_FOLHA.CAIXAS,
    rotulo: 'Caixas',
    descricao: 'Uma área única de largura total, com o conteúdo empilhado.',
    areas: Object.freeze([
      Object.freeze({ id: 'a', rotulo: 'Conteúdo' }),
    ]),
  }),
  Object.freeze({
    id: MODELO_FOLHA.COLUNAS,
    rotulo: 'Duas colunas',
    descricao: 'Duas colunas de mesma largura, com o conteúdo em duas áreas independentes.',
    areas: Object.freeze([
      Object.freeze({ id: 'a', rotulo: 'Esquerda' }),
      Object.freeze({ id: 'b', rotulo: 'Direita' }),
    ]),
  }),
  Object.freeze({
    id: MODELO_FOLHA.LEITURA,
    rotulo: 'Texto + atividades',
    descricao: 'Texto de leitura à esquerda, com a nota de fonte ao fim, e atividades à direita.',
    areas: Object.freeze([
      Object.freeze({ id: 'a', rotulo: 'Texto' }),
      Object.freeze({ id: 'b', rotulo: 'Atividades' }),
    ]),
  }),
  Object.freeze({
    id: MODELO_FOLHA.INVESTIGACAO,
    rotulo: 'Quadro de investigação',
    descricao: 'Matriz 2×2 para hipótese, procedimento, registro e conclusão.',
    areas: Object.freeze([
      Object.freeze({ id: 'a', rotulo: 'Hipótese' }),
      Object.freeze({ id: 'b', rotulo: 'Procedimento' }),
      Object.freeze({ id: 'c', rotulo: 'Registro' }),
      Object.freeze({ id: 'd', rotulo: 'Conclusão' }),
    ]),
  }),
  Object.freeze({
    id: MODELO_FOLHA.MISTA,
    rotulo: 'Página mista',
    descricao: 'Topo em duas colunas (texto e esquema) e uma área de largura total abaixo.',
    areas: Object.freeze([
      Object.freeze({ id: 'a', rotulo: 'Texto e lacunas' }),
      Object.freeze({ id: 'b', rotulo: 'Esquema ou figura' }),
      Object.freeze({ id: 'c', rotulo: 'Largura total' }),
    ]),
  }),
]);

export const PAPEIS_FOLHA = {
  BRANCO: 'branco',
  PAUTADO: 'pautado',
  QUADRICULADO: 'quadriculado',
  CALIGRAFIA: 'caligrafia',
  MILIMETRADO: 'milimetrado',
  PONTILHADO: 'pontilhado',
} as const;
export type PapelFolha = (typeof PAPEIS_FOLHA)[keyof typeof PAPEIS_FOLHA];

export const DENSIDADES_FOLHA = {
  NORMAL: 'normal',
  COMPACTA: 'compacta',
} as const;
export type DensidadeFolha = (typeof DENSIDADES_FOLHA)[keyof typeof DENSIDADES_FOLHA];

/** O modelo pelo id, com `caixas` como rede: documento antigo não quebra. */
export function modeloDaFolha(id: unknown): ModeloFolha {
  return MODELOS_FOLHA.find((modelo) => modelo.id === id) || MODELOS_FOLHA[0];
}

/** O papel válido ou o branco padrão. */
export function papelDaFolha(valor: unknown): PapelFolha {
  return (Object.values(PAPEIS_FOLHA) as string[]).includes(String(valor))
    ? valor as PapelFolha : PAPEIS_FOLHA.BRANCO;
}

/** A densidade válida ou a normal padrão. */
export function densidadeDaFolha(valor: unknown): DensidadeFolha {
  return valor === DENSIDADES_FOLHA.COMPACTA ? DENSIDADES_FOLHA.COMPACTA : DENSIDADES_FOLHA.NORMAL;
}

/** Textos de estado da folha. Ficam aqui (módulo puro) para teste e renderizador não divergirem. */
export const TEXTO_AREA_VAZIA = 'Arraste um bloco para cá';
export const TEXTO_ESTADO_FOLHA = {
  UMA_PAGINA: '1 página',
  TRANSBORDOU: 'Conteúdo maior que a página',
} as const;

/** O indicador do rodapé diz se a folha cabe numa página ou estourou. */
export function textoEstadoDaFolha(estourou: boolean): string {
  return estourou ? TEXTO_ESTADO_FOLHA.TRANSBORDOU : TEXTO_ESTADO_FOLHA.UMA_PAGINA;
}

/**
 * Rótulo acessível da folha inteira. O título pode vir com marcação inline
 * (`*itálico*`, `{{lacuna}}`); quem chama passa o texto simples, para o leitor
 * de tela não ouvir os asteriscos da fonte.
 */
export function rotuloAcessivelDaFolha(titulo: unknown): string {
  const limpo = String(titulo ?? '').trim();
  return limpo ? `Folha de atividade: ${limpo}` : 'Folha de atividade';
}

/** Rótulo acessível de uma área do modelo (ex.: "Área: Hipótese"). */
export function rotuloAcessivelDaArea(rotulo: string): string {
  return `Área: ${rotulo}`;
}

/** Folga de subpixel ao comparar alturas medidas no DOM (px). */
export const TOLERANCIA_TRANSBORDO_PX = 0.5;

/**
 * O conteúdo estourou o espaço disponível da folha?
 *
 * Fica aqui (módulo puro) para o teste decidir com alturas simuladas: o
 * renderizador mede de verdade no `#medidor` e passa as duas alturas em px.
 * Sem medição confiável (`NaN`), não avisa. A tolerância evita o falso
 * positivo de arredondamento de meio pixel do navegador.
 */
export function transbordou(alturaConteudo: number, alturaDisponivel: number): boolean {
  if (!Number.isFinite(alturaConteudo) || !Number.isFinite(alturaDisponivel)) return false;
  return alturaConteudo > alturaDisponivel + TOLERANCIA_TRANSBORDO_PX;
}

export interface BlocoComFolha {
  id?: string;
  tipo?: string;
  dados?: Record<string, unknown>;
}

/** O bloco abre/termina o conteúdo de uma folha? Só `folha` e `capitulo`. */
export function ehLimiteDaFolha(bloco: BlocoComFolha | null | undefined): boolean {
  return bloco?.tipo === TIPO_BLOCO.FOLHA || bloco?.tipo === TIPO_BLOCO.CAPITULO;
}

/**
 * A área escolhida por `d._area` para um bloco de conteúdo.
 *
 * `_area` fora da lista ou área que o modelo não tem cai na área padrão (a
 * primeira do modelo) — o bloco nunca some por causa de uma marcação antiga.
 */
export function areaDoBloco(bloco: BlocoComFolha | null | undefined, modelo: ModeloFolha): AreaFolha {
  const escolhida = bloco?.dados?._area;
  if (typeof escolhida === 'string') {
    const valida = modelo.areas.find((area) => area.id === escolhida);
    if (valida) return valida.id;
  }
  return modelo.areas[0]?.id ?? 'a';
}

/**
 * Os blocos que são o CONTEÚDO da folha em `indiceFolha`: os seguintes, em
 * ordem, até (sem incluir) o próximo `folha` ou `capitulo`, ou o fim do
 * documento. Devolve o intervalo meio-aberto `[inicio, fim)` e a lista.
 */
export function conteudoDepoisDaFolha<T extends BlocoComFolha>(
  blocos: readonly T[], indiceFolha: number,
): { inicio: number; fim: number; blocos: T[] } {
  const inicio = Math.max(0, indiceFolha + 1);
  let fim = inicio;
  while (fim < blocos.length && !ehLimiteDaFolha(blocos[fim])) fim += 1;
  return { inicio, fim, blocos: blocos.slice(inicio, fim) };
}


/** Opções do ambiente LaTeX `folhaatividade` (chave=valor, sem espaço). */
export function opcoesTeXDaFolha(d: Record<string, unknown> | undefined): string {
  return [
    `modelo=${modeloDaFolha(d?.modelo).id}`,
    `densidade=${densidadeDaFolha(d?.densidade)}`,
    `papel=${papelDaFolha(d?.papel)}`,
    `cabecalho=${d?.cabecalho === false ? 'false' : 'true'}`,
  ].join(',');
}

/** Um bloco de conteúdo com o TeX que os `toTeX` dos filhos já geraram. */
export interface ItemTeXDaFolha {
  bloco: BlocoComFolha;
  tex: string;
}

/**
 * Reparte o TeX dos blocos de conteúdo pelas áreas do modelo, na ordem das
 * áreas e preservando a ordem do documento dentro de cada área. É a mesma
 * regra de `areaDoBloco` do paginador; item sem TeX (referência, índice) não
 * vira espaço em branco.
 */
export function agruparTeXDaFolha(
  itens: readonly ItemTeXDaFolha[], modelo: ModeloFolha,
): Array<{ area: AreaFolha; tex: string[] }> {
  const porArea = new Map<AreaFolha, string[]>();
  for (const area of modelo.areas) porArea.set(area.id, []);
  for (const item of itens) {
    const area = areaDoBloco(item.bloco, modelo);
    const destino = porArea.get(area) || porArea.get(modelo.areas[0]?.id ?? 'a');
    const tex = String(item.tex ?? '').trim();
    if (tex) destino!.push(tex);
  }
  return modelo.areas.map((area) => ({ area: area.id, tex: porArea.get(area.id) ?? [] }));
}

// ============================================================================
// FORMATO, VERSÃO, CABEÇALHO E PONTOS — recursos para montar a atividade.
// Tudo puro: o paginador, a barra, o gabarito e o `.tex` usam as mesmas contas.
// ============================================================================

/** Como a folha ocupa o papel: inteira, duas por página (com corte) ou em A5. */
export const FORMATOS_FOLHA = {
  PAGINA: 'pagina',
  DUAS: 'duas',
  A5: 'a5',
} as const;
export type FormatoFolha = (typeof FORMATOS_FOLHA)[keyof typeof FORMATOS_FOLHA];

export const ROTULO_FORMATO_FOLHA: Readonly<Record<FormatoFolha, string>> = Object.freeze({
  pagina: 'Página inteira',
  duas: 'Duas por página',
  a5: 'A5 (148 × 210 mm)',
});

export function formatoDaFolha(valor: unknown): FormatoFolha {
  return valor === FORMATOS_FOLHA.DUAS || valor === FORMATOS_FOLHA.A5 ? valor : FORMATOS_FOLHA.PAGINA;
}

const MM_EM_PX = 96 / 25.4;
/** Faixa de papel entre as duas cópias, onde fica a linha de corte (mm). */
export const FAIXA_DE_CORTE_MM = 8;
export const A5_MM = Object.freeze({ largura: 148, altura: 210 });

/**
 * A caixa (px) que UMA folha ocupa dentro da mancha do papel. É a conta de
 * que o paginador precisa para decidir o transbordo com o formato certo.
 */
export function caixaDoFormato(formato: FormatoFolha, mancha: { largura: number; altura: number }): { largura: number; altura: number } {
  if (formato === FORMATOS_FOLHA.DUAS) {
    return { largura: mancha.largura, altura: Math.max(0, (mancha.altura - FAIXA_DE_CORTE_MM * MM_EM_PX) / 2) };
  }
  if (formato === FORMATOS_FOLHA.A5) {
    return {
      largura: Math.min(mancha.largura, A5_MM.largura * MM_EM_PX),
      altura: Math.min(mancha.altura, A5_MM.altura * MM_EM_PX),
    };
  }
  return mancha;
}

/** Versão da prova: vazio = sem versão; A = ordem do autor; B e C = embaralhadas. */
export const VERSOES_FOLHA = ['', 'A', 'B', 'C'] as const;
export type VersaoFolha = (typeof VERSOES_FOLHA)[number];

export function versaoDaFolha(valor: unknown): VersaoFolha {
  const v = String(valor ?? '').trim().toUpperCase();
  return (VERSOES_FOLHA as readonly string[]).includes(v) ? v as VersaoFolha : '';
}

/** A versão embaralha o conteúdo? Só B e C; A guarda a ordem do autor. */
export const versaoEmbaralha = (versao: unknown): boolean => {
  const v = versaoDaFolha(versao);
  return v === 'B' || v === 'C';
};

/** Os campos de identificação padrão da linha do cabeçalho. */
export const CAMPOS_PADRAO_DO_CABECALHO = 'Nome, Turma, Data';

/**
 * Campos de identificação ("Nome, Turma, Data"): separados por vírgula ou
 * ponto e vírgula, sem repetidos, no máximo 6 e cada um com até 24 letras.
 * Vazio cai no padrão; um cabeçalho sem nenhum campo só vem de `cabecalho: false`.
 */
export function camposDoCabecalho(d: Record<string, unknown> | undefined): string[] {
  const bruto = String(d?.camposCabecalho ?? '').trim() || CAMPOS_PADRAO_DO_CABECALHO;
  const vistos = new Set<string>();
  const campos: string[] = [];
  for (const parte of bruto.split(/[,;\n]/)) {
    const nome = parte.trim().replace(/[:_]+$/, '').slice(0, 24).trim();
    const chave = nome.toLowerCase();
    if (!nome || vistos.has(chave)) continue;
    vistos.add(chave);
    campos.push(nome);
    if (campos.length === 6) break;
  }
  return campos.length ? campos : CAMPOS_PADRAO_DO_CABECALHO.split(', ');
}

/** Pontos de um bloco (`dados.pontos`): número ≥ 0 com vírgula ou ponto, ou 0. */
export function pontosDoBloco(dados: Record<string, unknown> | undefined): number {
  const bruto = dados?.pontos;
  if (bruto === undefined || bruto === null || String(bruto).trim() === '') return 0;
  const numero = Number(String(bruto).trim().replace(',', '.'));
  return Number.isFinite(numero) && numero > 0 ? Math.min(1000, Math.round(numero * 100) / 100) : 0;
}

/** "2 pontos", "1 ponto", "0,5 ponto": a forma impressa, com vírgula decimal. */
export function textoDePontos(pontos: number, curto = false): string {
  const texto = String(pontos).replace('.', ',');
  const unidade = curto ? (pontos === 1 ? 'pt' : 'pts') : (pontos <= 1 ? 'ponto' : 'pontos');
  return `${texto} ${unidade}`;
}

/** A soma dos pontos dos blocos de conteúdo (cada bloco conta uma vez). */
export function totalDePontos(blocos: readonly BlocoComFolha[]): number {
  const soma = blocos.reduce((total, bloco) => total + pontosDoBloco(bloco.dados), 0);
  return Math.round(soma * 100) / 100;
}

// --- embaralhar com semente (a mesma versão dá sempre a mesma ordem) --------

/** Hash de texto em 32 bits (FNV-1a): a semente de cada embaralhamento. */
export function hashDeTexto(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i += 1) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Gerador pseudoaleatório pequeno e estável (mulberry32). */
function geradorComSemente(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A lista embaralhada com a semente, sem mexer na original. Com mais de um item,
 * nunca devolve a ordem de entrada (um "embaralhado" igual ao original passaria
 * por versão B sem mudar nada).
 */
export function embaralharComSemente<T>(lista: readonly T[], semente: string): T[] {
  const copia = [...lista];
  if (copia.length < 2) return copia;
  const ordemOriginal = copia.map((_, i) => i);
  for (let tentativa = 0; tentativa < 8; tentativa += 1) {
    const sorteio = geradorComSemente(hashDeTexto(`${semente}#${tentativa}`));
    const indices = [...ordemOriginal];
    for (let i = indices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(sorteio() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    if (indices.some((valor, i) => valor !== i)) return indices.map((i) => lista[i]);
  }
  return [...copia.slice(1), copia[0]];
}

/** A semente de um embaralhamento: folha + versão + o que está sendo embaralhado. */
export const sementeDaVersao = (folhaId: unknown, versao: unknown, parte: unknown = ''): string =>
  `${String(folhaId ?? '')}|${versaoDaFolha(versao)}|${String(parte ?? '')}`;

/**
 * As questões da folha, na ordem em que a VERSÃO as mostra.
 *
 * Uma "questão" começa num `exercicio-titulo` e vai até o próximo; o que vem
 * antes do primeiro título (a leitura, as instruções) fica onde está. As
 * questões se embaralham dentro da mesma área — mudar de área mudaria o layout.
 * Versão sem embaralho devolve a ordem do autor.
 */
export function ordemDeExibicaoDaFolha<T extends BlocoComFolha>(
  itens: readonly T[], modelo: ModeloFolha, folhaId: unknown, versao: unknown,
): T[] {
  if (!versaoEmbaralha(versao)) return [...itens];
  const porArea = new Map<string, T[]>();
  for (const area of modelo.areas) porArea.set(area.id, []);
  for (const item of itens) porArea.get(areaDoBloco(item, modelo))!.push(item);
  const saida: T[] = [];
  for (const area of modelo.areas) {
    const lista = porArea.get(area.id) ?? [];
    const antes: T[] = [];
    const questoes: T[][] = [];
    for (const item of lista) {
      if (item.tipo === TIPO_BLOCO.EXERCICIO_TITULO) questoes.push([item]);
      else if (questoes.length) questoes[questoes.length - 1].push(item);
      else antes.push(item);
    }
    const sorteadas = embaralharComSemente(questoes, sementeDaVersao(folhaId, versao, `q:${area.id}`));
    saida.push(...antes, ...sorteadas.flat());
  }
  return saida;
}
