// filepath: web/src/material.mts
// ============================================================================
// MATERIAL — quem lê o quê: papéis do autor, grupos (exercícios) e versões.
//
// O QUE É: a marcação que o AUTOR faz no bloco, e a decisão de quais dessas
// marcas aparecem em cada versão do material (aluno, professor) e no material
// de exercícios. É a única fonte: nada aqui tenta adivinhar a categoria pelo
// texto — sem marcação, o bloco entra em todas as versões.
//
// ONDE MORA (tudo no próprio projeto, nunca em número de página):
//   * `d._papel`  — 'enunciado' | 'dica' | 'resolucao' | 'orientacao';
//   * `d._grupo`  — nome do grupo a que o bloco pertence ('exercicio-banquete');
//   * `d._oculto` — o bloco não aparece na folha nem na impressão (já existia);
//   * `m.material` — a configuração do documento: versão corrente, categorias
//     ocultas na versão do aluno e os atributos de cada grupo.
//
// O grupo é uma SEQUÊNCIA de blocos comuns, não um tipo de bloco novo: o
// exercício continua sendo parágrafo + código + figura + nota lateral + dica +
// resolução, e cada um deles mantém o seu tipo e o seu ID. Assim mover, editar
// e paginar continuam valendo, e um projeto antigo abre sem migração.
//
// Módulo PURO (sem DOM): roda no Node nos testes e é lido pelo paginador, pela
// exportação LaTeX e pelo inspetor.
// ============================================================================

/** Categoria do bloco dentro do material, marcada pelo autor. */
export const PAPEL = {
  ENUNCIADO: 'enunciado',
  DICA: 'dica',
  RESOLUCAO: 'resolucao',
  ORIENTACAO: 'orientacao',
} as const;

export type Papel = (typeof PAPEL)[keyof typeof PAPEL];

export const PAPEIS: readonly Papel[] = Object.freeze([
  PAPEL.ENUNCIADO, PAPEL.DICA, PAPEL.RESOLUCAO, PAPEL.ORIENTACAO,
]);

export const ROTULO_PAPEL: Readonly<Record<Papel, string>> = Object.freeze({
  [PAPEL.ENUNCIADO]: 'Enunciado',
  [PAPEL.DICA]: 'Dica',
  [PAPEL.RESOLUCAO]: 'Resolução',
  [PAPEL.ORIENTACAO]: 'Orientação ao professor',
});

/** Versões do mesmo projeto. A do professor é a completa. */
export const VERSAO_MATERIAL = {
  PROFESSOR: 'professor',
  ALUNO: 'aluno',
} as const;

export type VersaoMaterial = (typeof VERSAO_MATERIAL)[keyof typeof VERSAO_MATERIAL];

/** Composição aplicada ao recorte de exercícios no perfil Artbook. */
export const LAYOUT_FOLHA = {
  UMA_COLUNA: 'uma-coluna',
  DUAS_COLUNAS: 'duas-colunas',
} as const;
export type LayoutFolha = (typeof LAYOUT_FOLHA)[keyof typeof LAYOUT_FOLHA];
export const ROTULO_LAYOUT_FOLHA: Readonly<Record<LayoutFolha, string>> = Object.freeze({
  [LAYOUT_FOLHA.UMA_COLUNA]: 'Uma coluna',
  [LAYOUT_FOLHA.DUAS_COLUNAS]: 'Duas colunas',
});

export const VERSAO_MATERIAL_PADRAO: VersaoMaterial = VERSAO_MATERIAL.PROFESSOR;

/** Natureza do grupo: exercício proposto, resolvido, atividade em dupla… */
export const TIPO_GRUPO = {
  PROPOSTO: 'proposto',
  RESOLVIDO: 'resolvido',
  DUPLA: 'dupla',
  OUTRO: 'outro',
} as const;

export type TipoGrupo = (typeof TIPO_GRUPO)[keyof typeof TIPO_GRUPO];

export const TIPOS_GRUPO: readonly TipoGrupo[] = Object.freeze([
  TIPO_GRUPO.PROPOSTO, TIPO_GRUPO.RESOLVIDO, TIPO_GRUPO.DUPLA, TIPO_GRUPO.OUTRO,
]);

export const ROTULO_TIPO_GRUPO: Readonly<Record<TipoGrupo, string>> = Object.freeze({
  [TIPO_GRUPO.PROPOSTO]: 'Exercício proposto',
  [TIPO_GRUPO.RESOLVIDO]: 'Exercício resolvido',
  [TIPO_GRUPO.DUPLA]: 'Atividade em dupla',
  [TIPO_GRUPO.OUTRO]: 'Agrupamento do texto',
});

/** O que a versão do aluno omite por padrão: dica, resolução e orientação. */
export const PAPEIS_OCULTOS_NO_ALUNO_PADRAO: readonly Papel[] = Object.freeze([
  PAPEL.DICA, PAPEL.RESOLUCAO, PAPEL.ORIENTACAO,
]);

export interface GrupoDoMaterial {
  tipo: TipoGrupo;
  titulo: string;
  /** Papel dos blocos do grupo que não têm `_papel` próprio. */
  papel: Papel | null;
  /** Some da folha e da impressão sem sair do projeto. */
  ocultoNaImpressao: boolean;
  paginaPropria: boolean;
}

export interface Material {
  versao: VersaoMaterial;
  /** A folha mostra só os grupos de exercício (o texto corrido fica fora). */
  somenteExercicios: boolean;
  /** Mostra o texto corrido e oculta os grupos de exercício. */
  somenteTextoPrincipal: boolean;
  /** Layout da folha A4 quando `somenteExercicios` está ativo no Artbook. */
  layout: LayoutFolha;
  ocultosNoAluno: readonly Papel[];
  grupos: Readonly<Record<string, GrupoDoMaterial>>;
}

export interface BlocoComMaterial {
  id?: string;
  tipo?: string;
  dados?: Record<string, unknown>;
}

export const MATERIAL_PADRAO: Material = Object.freeze({
  versao: VERSAO_MATERIAL_PADRAO,
  somenteExercicios: false,
  somenteTextoPrincipal: false,
  layout: LAYOUT_FOLHA.UMA_COLUNA,
  ocultosNoAluno: PAPEIS_OCULTOS_NO_ALUNO_PADRAO,
  grupos: Object.freeze({}),
});

const ehPapel = (valor: unknown): valor is Papel =>
  typeof valor === 'string' && (PAPEIS as readonly string[]).includes(valor);

const ehTipoGrupo = (valor: unknown): valor is TipoGrupo =>
  typeof valor === 'string' && (TIPOS_GRUPO as readonly string[]).includes(valor);

const ehLayoutFolha = (valor: unknown): valor is LayoutFolha =>
  typeof valor === 'string' && (Object.values(LAYOUT_FOLHA) as readonly string[]).includes(valor);

/** Nome de grupo utilizável: sem espaços nas pontas, e vazio não é grupo. */
export function nomeDoGrupo(bloco: BlocoComMaterial | null | undefined): string {
  const nome = bloco?.dados?._grupo;
  return typeof nome === 'string' ? nome.trim() : '';
}

export function papelDoBloco(bloco: BlocoComMaterial | null | undefined): Papel | null {
  const papel = bloco?.dados?._papel;
  return ehPapel(papel) ? papel : null;
}

function normalizarGrupo(valor: unknown): GrupoDoMaterial {
  const bruto = (valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : {}) as Record<string, unknown>;
  return Object.freeze({
    tipo: ehTipoGrupo(bruto.tipo) ? bruto.tipo : TIPO_GRUPO.PROPOSTO,
    titulo: typeof bruto.titulo === 'string' ? bruto.titulo.trim() : '',
    papel: ehPapel(bruto.papel) ? bruto.papel : null,
    ocultoNaImpressao: bruto.ocultoNaImpressao === true,
    paginaPropria: bruto.paginaPropria === true,
  });
}

/**
 * A configuração do material a partir do que veio do projeto. Campo ausente ou
 * inválido cai no padrão; o que o autor escreveu e é válido é preservado.
 */
export function normalizarMaterial(valor: unknown): Material {
  const bruto = (valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : {}) as Record<string, unknown>;
  const versao = bruto.versao === VERSAO_MATERIAL.ALUNO ? VERSAO_MATERIAL.ALUNO : VERSAO_MATERIAL.PROFESSOR;
  const listaOcultos = Array.isArray(bruto.ocultosNoAluno) ? bruto.ocultosNoAluno : null;
  const ocultos = listaOcultos
    ? Object.freeze(PAPEIS.filter((papel) => listaOcultos.includes(papel)))
    : PAPEIS_OCULTOS_NO_ALUNO_PADRAO;
  // Nomes livres como "__proto__" também precisam sobreviver à serialização.
  const grupos: Record<string, GrupoDoMaterial> = Object.create(null);
  if (bruto.grupos && typeof bruto.grupos === 'object' && !Array.isArray(bruto.grupos)) {
    for (const [nome, config] of Object.entries(bruto.grupos as Record<string, unknown>)) {
      const limpo = nome.trim();
      if (limpo) grupos[limpo] = normalizarGrupo(config);
    }
  }
  return Object.freeze({
    versao,
    somenteExercicios: bruto.somenteExercicios === true,
    somenteTextoPrincipal: bruto.somenteTextoPrincipal === true,
    layout: ehLayoutFolha(bruto.layout) ? bruto.layout : LAYOUT_FOLHA.UMA_COLUNA,
    ocultosNoAluno: ocultos,
    grupos: Object.freeze({ ...grupos }),
  });
}

/** A configuração guardada em `m.material` do cabeçalho do projeto. */
export function materialDoDocumento(metadados: unknown): Material {
  const meta = metadados && typeof metadados === 'object' && !Array.isArray(metadados)
    ? metadados as Record<string, unknown> : {};
  return normalizarMaterial(meta.material);
}

/** Metadados com a configuração do material trocada (sem mutar o original). */
export function comMaterial(metadados: unknown, material: Material): Record<string, unknown> {
  const meta = metadados && typeof metadados === 'object' && !Array.isArray(metadados)
    ? metadados as Record<string, unknown> : {};
  return { ...meta, material };
}

/** O grupo configurado, ou o padrão de exercício proposto. */
export function grupoDoMaterial(material: Material, nome: string): GrupoDoMaterial {
  return Object.hasOwn(material.grupos, nome) ? material.grupos[nome] : normalizarGrupo({});
}

/** Um grupo é material de exercício? `outro` é agrupamento do texto corrido. */
export function ehGrupoDeExercicio(grupo: Pick<GrupoDoMaterial, 'tipo'>): boolean {
  return grupo.tipo !== TIPO_GRUPO.OUTRO;
}

/**
 * O papel efetivo do bloco: a marcação do próprio bloco vence; sem ela, vale o
 * papel do grupo. Nada é deduzido do texto.
 */
export function papelEfetivo(bloco: BlocoComMaterial, material: Material): Papel | null {
  const proprio = papelDoBloco(bloco);
  if (proprio) return proprio;
  const nome = nomeDoGrupo(bloco);
  return nome ? grupoDoMaterial(material, nome).papel : null;
}

/**
 * O bloco entra na folha desta versão?
 *
 * A ordem das decisões é a do autor: oculto (bloco), oculto (grupo), papel
 * oculto nesta versão e, por último, o recorte "somente exercícios".
 */
export function blocoVisivel(bloco: BlocoComMaterial, material: Material): boolean {
  if (bloco?.dados?._oculto === true) return false;
  const nome = nomeDoGrupo(bloco);
  const grupo = nome ? material.grupos[nome] : null;
  if (grupo?.ocultoNaImpressao) return false;
  const papel = papelEfetivo(bloco, material);
  if (papel && !papelImpresso(material, papel)) return false;
  if (material.somenteExercicios) {
    if (!nome || !ehGrupoDeExercicio(grupoDoMaterial(material, nome))) return false;
  }
  if (material.somenteTextoPrincipal && nome
    && ehGrupoDeExercicio(grupoDoMaterial(material, nome))) return false;
  return true;
}

/** Esta versão imprime o que tem este papel? A do professor imprime tudo. */
export function papelImpresso(material: Material, papel: Papel): boolean {
  return material.versao !== VERSAO_MATERIAL.ALUNO || !material.ocultosNoAluno.includes(papel);
}

/**
 * O gabarito escrito dentro do espaço para resposta segue a mesma regra da
 * resolução: quem oculta as resoluções na versão do aluno oculta os dois.
 */
export function gabaritoImpresso(material: Material): boolean {
  return papelImpresso(material, PAPEL.RESOLUCAO);
}

/** Os blocos que esta versão do material mostra, na ordem do projeto. */
export function blocosVisiveis<T extends BlocoComMaterial>(
  blocos: readonly T[], material: Material,
): T[] {
  return blocos.filter((bloco) => blocoVisivel(bloco, material));
}

export interface GrupoNoDocumento extends GrupoDoMaterial {
  nome: string;
  /** IDs dos blocos do grupo, na ordem em que aparecem no projeto. */
  blocos: string[];
}

/** Os grupos do documento, na ordem da primeira aparição. */
export function gruposDoDocumento(
  blocos: readonly BlocoComMaterial[], material: Material,
): GrupoNoDocumento[] {
  const ordem: string[] = [];
  const ids = new Map<string, string[]>();
  for (const bloco of blocos) {
    const nome = nomeDoGrupo(bloco);
    if (!nome) continue;
    if (!ids.has(nome)) {
      ids.set(nome, []);
      ordem.push(nome);
    }
    if (bloco.id) ids.get(nome)!.push(bloco.id);
  }
  return ordem.map((nome) => ({
    nome,
    ...grupoDoMaterial(material, nome),
    blocos: ids.get(nome)!,
  }));
}

/** O grupo inteiro, na ordem do documento — a unidade que se move e se duplica. */
export function blocosDoGrupo<T extends BlocoComMaterial>(
  blocos: readonly T[], nome: string,
): T[] {
  const alvo = nome.trim();
  if (!alvo) return [];
  return blocos.filter((bloco) => nomeDoGrupo(bloco) === alvo);
}

/**
 * A faixa do grupo no documento: `[inicio, fim]` fechado. `null` quando o
 * grupo não existe ou quando os blocos dele NÃO são contíguos — mover uma
 * unidade partida no meio de outro texto não tem significado, e a operação
 * prefere recusar a inventar uma ordem.
 */
export function faixaDoGrupo(
  blocos: readonly BlocoComMaterial[], nome: string,
): { inicio: number; fim: number } | null {
  const alvo = nome.trim();
  if (!alvo) return null;
  const indices = blocos
    .map((bloco, indice) => (nomeDoGrupo(bloco) === alvo ? indice : -1))
    .filter((indice) => indice >= 0);
  if (!indices.length) return null;
  const inicio = indices[0];
  const fim = indices[indices.length - 1];
  return fim - inicio + 1 === indices.length ? { inicio, fim } : null;
}

/** A unidade vizinha: o grupo inteiro ou um bloco solto. */
function unidadeEm(blocos: readonly BlocoComMaterial[], indice: number, passo: -1 | 1): number {
  const nome = nomeDoGrupo(blocos[indice]);
  let cursor = indice;
  while (cursor + passo >= 0 && cursor + passo < blocos.length
    && nome && nomeDoGrupo(blocos[cursor + passo]) === nome) {
    cursor += passo;
  }
  return cursor;
}

/**
 * Move o grupo como UMA unidade, trocando-o com o vizinho — que é o grupo
 * inteiro do lado ou um bloco solto. Nada dentro do grupo muda de ordem, e os
 * IDs continuam os mesmos. Devolve `null` quando não há para onde mover.
 */
export function moverGrupo<T extends BlocoComMaterial>(
  blocos: readonly T[], nome: string, direcao: -1 | 1,
): T[] | null {
  const faixa = faixaDoGrupo(blocos, nome);
  if (!faixa) return null;
  const copia = [...blocos];
  if (direcao < 0) {
    if (faixa.inicio === 0) return null;
    const anterior = unidadeEm(copia, faixa.inicio - 1, -1);
    const unidade = copia.splice(anterior, faixa.inicio - anterior);
    copia.splice(faixa.fim + 1 - unidade.length, 0, ...unidade);
    return copia;
  }
  if (faixa.fim >= copia.length - 1) return null;
  const proximo = unidadeEm(copia, faixa.fim + 1, 1);
  const unidade = copia.splice(faixa.fim + 1, proximo - faixa.fim);
  copia.splice(faixa.inicio, 0, ...unidade);
  return copia;
}

/**
 * Duplica o grupo inteiro logo depois dele, com IDs novos e o nome do grupo
 * trocado (`-copia`, `-copia-2`…): a cópia é um exercício próprio, não uma
 * segunda metade do original. Vínculos de nota lateral que apontam para dentro
 * do grupo são remapeados para os blocos novos — a cópia não perde as partes
 * dela. Devolve `null` quando o grupo não existe ou não é contíguo.
 */
export function duplicarGrupo<T extends BlocoComMaterial>(
  blocos: readonly T[], nome: string, gerarId: () => string,
): { blocos: T[]; grupo: string; ids: string[] } | null {
  const faixa = faixaDoGrupo(blocos, nome);
  if (!faixa) return null;
  const alvo = nome.trim();
  const usados = new Set(blocos.map((bloco) => nomeDoGrupo(bloco)).filter(Boolean));
  let novoNome = `${alvo}-copia`;
  for (let n = 2; usados.has(novoNome); n += 1) novoNome = `${alvo}-copia-${n}`;
  const novos = new Map<string, string>();
  const copias = blocos.slice(faixa.inicio, faixa.fim + 1).map((bloco) => {
    const id = gerarId();
    if (bloco.id) novos.set(bloco.id, id);
    return { ...bloco, id };
  });
  for (const copia of copias) {
    // Cópia PROFUNDA: a tabela, as linhas da prancha e a figura da equação são
    // objetos, e um clone raso faria editar a cópia mexer no original.
    const dados: Record<string, unknown> = structuredClone(copia.dados || {});
    if (nomeDoGrupo(copia)) dados._grupo = novoNome;
    const lateral = dados.blocoLateral;
    if (typeof lateral === 'string' && novos.has(lateral)) dados.blocoLateral = novos.get(lateral);
    copia.dados = dados;
  }
  const saida = [...blocos];
  saida.splice(faixa.fim + 1, 0, ...copias);
  return { blocos: saida, grupo: novoNome, ids: copias.map((copia) => String(copia.id)) };
}

/** Uma linha para a interface: "Versão do aluno · somente exercícios". */
export function resumoDoMaterial(material: Material): string {
  const versao = material.versao === VERSAO_MATERIAL.ALUNO ? 'Versão do aluno' : 'Versão do professor';
  if (material.somenteExercicios) return `${versao} · somente exercícios`;
  if (material.somenteTextoPrincipal) return `${versao} · somente texto principal`;
  return versao;
}

/** Um bloco pronto de modelo: o tipo e os dados, nada de ID (quem cria é o editor). */
export interface BlocoDeModelo {
  tipo: string;
  dados: Record<string, unknown>;
}

const TEXTO_DO_MODELO: Readonly<Record<TipoGrupo, { enunciado: string; dica: string; resolucao: string; orientacao: string }>> = Object.freeze({
  [TIPO_GRUPO.PROPOSTO]: {
    enunciado: 'Enunciado do exercício. Escreva o que o aluno deve resolver e o que ele deve entregar.',
    dica: 'Dica para o aluno. A versão do aluno omite esta marcação por padrão.',
    resolucao: 'Resposta esperada. Sai aqui dentro e some na versão do aluno.',
    orientacao: 'Orientação ao professor: o que observar na correção.',
  },
  [TIPO_GRUPO.RESOLVIDO]: {
    enunciado: 'Enunciado do exercício resolvido em aula.',
    dica: 'Passo a passo da resolução, para consulta.',
    resolucao: 'Resolução completa, com o resultado e a justificativa.',
    orientacao: 'Orientação ao professor: o ponto que costuma confundir a turma.',
  },
  [TIPO_GRUPO.DUPLA]: {
    enunciado: 'Atividade em dupla. Descreva a tarefa e como as duas pessoas devem registrar a resposta.',
    dica: 'Dica para a dupla, se ela travar.',
    resolucao: 'Resposta esperada da dupla. Sai aqui dentro e some na versão do aluno.',
    orientacao: 'Orientação ao professor: como formar as duplas e o que observar na conversa.',
  },
  [TIPO_GRUPO.OUTRO]: {
    enunciado: 'Enunciado.', dica: 'Dica.', resolucao: 'Resolução.', orientacao: 'Orientação ao professor.',
  },
});

/**
 * Um modelo básico de atividade: os blocos comuns já marcados com o papel e o
 * grupo, com os campos A PREENCHER. Nada de conteúdo inventado — o professor
 * escreve o enunciado e a resolução.
 *
 * O grupo é o mesmo para todos os blocos, então o modelo já nasce como UMA
 * unidade (move e duplica inteiro) e entra na versão do aluno sem a resolução.
 */
export function modeloDeExercicio(tipo: TipoGrupo, grupo: string): BlocoDeModelo[] {
  const textos = TEXTO_DO_MODELO[tipo] || TEXTO_DO_MODELO[TIPO_GRUPO.PROPOSTO];
  const bloco = (papel: Papel, texto: string): BlocoDeModelo => ({
    tipo: 'paragrafo',
    dados: { texto, _papel: papel, _grupo: grupo },
  });
  // O número é automático: o autor só dá nome ao exercício.
  const titulo: BlocoDeModelo = {
    tipo: 'exercicio-titulo',
    dados: { titulo: 'Título do exercício', _papel: PAPEL.ENUNCIADO, _grupo: grupo },
  };
  // As atividades são resolvidas NO PAPEL: o modelo reserva uma caixa logo depois
  // do enunciado, e o gabarito mora dentro dela. O espaço carrega o papel do
  // enunciado para continuar na versão do aluno; só o gabarito some.
  const resposta: BlocoDeModelo = {
    tipo: 'espaco-resposta',
    dados: { rotulo: '', linhas: '4', estilo: 'caixa', resposta: textos.resolucao, _papel: PAPEL.ENUNCIADO, _grupo: grupo },
  };
  const blocos = [titulo, bloco(PAPEL.ENUNCIADO, textos.enunciado)];
  // O resolvido é exemplo de aula: a resolução fica à vista, sem caixa para responder.
  if (tipo === TIPO_GRUPO.RESOLVIDO) blocos.push(bloco(PAPEL.RESOLUCAO, textos.resolucao));
  else blocos.push(resposta);
  if (tipo === TIPO_GRUPO.DUPLA) blocos.push(bloco(PAPEL.ORIENTACAO, textos.orientacao));
  return blocos;
}

/**
 * Onde um exercício novo entra: nunca no meio de outro. O ponto de inserção vem
 * do bloco selecionado, e o selecionado costuma ser o título do exercício anterior.
 */
export function indiceForaDoGrupo(blocos: readonly BlocoComMaterial[], indice: number): number {
  let fim = indice;
  while (fim > 0 && fim < blocos.length) {
    const anterior = nomeDoGrupo(blocos[fim - 1]);
    if (!anterior || nomeDoGrupo(blocos[fim]) !== anterior) break;
    fim += 1;
  }
  return fim;
}

/** O primeiro nome livre daquela família: `exercicio-1`, `exercicio-2`… */
export function nomeDeGrupoLivre(blocos: readonly BlocoComMaterial[], prefixo: string): string {
  const usados = new Set(blocos.map((bloco) => nomeDoGrupo(bloco)).filter(Boolean));
  for (let n = 1; ; n += 1) {
    const nome = `${prefixo}-${n}`;
    if (!usados.has(nome)) return nome;
  }
}

/** O prefixo do nome do grupo, por tipo de atividade. */
export function prefixoDoGrupo(tipo: TipoGrupo): string {
  if (tipo === TIPO_GRUPO.DUPLA) return 'atividade-dupla';
  if (tipo === TIPO_GRUPO.RESOLVIDO) return 'exercicio-resolvido';
  return 'exercicio';
}
