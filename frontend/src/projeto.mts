// filepath: web/src/projeto.mts
// ============================================================================
// PROJETO — o formato `projeto.ndjson`, a fonte dos dados do documento.
//
// Módulo PURO (sem DOM, sem localStorage, sem registry importado): tudo aqui
// recebe o que precisa por parâmetro, para rodar identicamente no navegador e
// no Node (ver projeto.test.mjs). O app passa o registry real (blocks do
// ./blocks/registry.js); nos testes entra um registry espelho.
//
// Versões do formato:
//   1 — o snapshot antigo do state.js: { literal, nocite, blocks } sem `versao`.
//   2 — acrescenta `versao` e normaliza pranchas legadas (o formato por linhas
//       já existia, mas sem garantia de `dados.linhas`).
//   3 — o atual: a Referência (ABNT) troca cinco campos por uma entrada BibTeX
//       colada. A entrada das referências que já existiam é SINTETIZADA dos
//       campos salvos — nunca o modelo do registry, que trocaria a chave citada
//       por `chave2026` e sumiria com a citação.
// Números de páginas/figuras NUNCA entram aqui: continuam derivados na
// renderização, como manda o PERSISTENCIA-CHECKLIST.md.
// ============================================================================

import { normalizarPrancha } from './blocks/prancha.mts';
import { bibTeXLegado } from './bibtex.mts';
import { CATALOGO } from './blocks/catalogo.mts';
import { COLUNA, TIPO_BLOCO } from './constants.ts';
import { PERFIL_PADRAO, VERSAO_PERFIL, catalogoPadrao, validarSelecaoPerfil } from './perfis/documento.mts';

export const VERSAO_ATUAL = 4;
/** Cabeçalho escrito nos arquivos novos. */
export const FORMATO_NDJSON = 'meutemplate/ndjson/1';
/**
 * Cabeçalhos aceitos na LEITURA. O antigo fica aqui para sempre: o `.ndjson` é o
 * arquivo do usuário, e um projeto salvo antes da renomeação não pode virar lixo
 * porque o produto mudou de nome. O formato é do produto, não de um template —
 * um projeto no TG ITA ou no TCC UNIP também carregava o nome do Artbook no
 * cabeçalho (docs/arquitetura/RENOMEACAO-MEUTEMPLATE.md §4.1).
 */
export const FORMATOS_NDJSON_ACEITOS = ['meutemplate/ndjson/1', 'artbook/ndjson/1'] as const;

/** Bloco serializado no projeto. */
export interface BlocoProjeto {
  id?: string;
  tipo?: string;
  dados?: Record<string, unknown>;
  coluna?: string;
}

/** Projeto canônico, como o `projeto.ndjson` o representa. */
export interface Projeto {
  versao?: number;
  literal?: boolean;
  nocite?: boolean;
  estilo?: { id: string; versao: number } | null;
  metadadosAcademicos?: Record<string, unknown> | null;
  /** Chaves adicionais do cabeçalho NDJSON, guardadas separadas das canônicas. */
  extrasCabecalho?: Record<string, unknown>;
  blocks?: BlocoProjeto[];
}

/** Documento serializável (o que o editor mantém em memória). */
export interface DocumentoSerializavel {
  literal?: boolean;
  nocite?: boolean;
  estilo?: { id: string; versao: number } | null;
  metadadosAcademicos?: Record<string, unknown> | null;
  extrasCabecalho?: Record<string, unknown>;
  blocks: BlocoProjeto[];
}

/** Registry de tipos de bloco (o `blocks/registry.js`, ou um espelho nos testes). */
export type Registry = Record<string, { defaults?: Record<string, unknown> } | undefined>;

const TIPO_PARA_CHAVE: Record<string, string> = Object.fromEntries(
  CATALOGO.flatMap(({ tipo, chaveCurta }) => (chaveCurta ? [[tipo, chaveCurta]] : [])),
);
const CHAVE_PARA_TIPO: Record<string, string> = Object.fromEntries(
  Object.entries(TIPO_PARA_CHAVE).map(([tipo, chave]) => [chave, tipo]),
);

const COLUNAS_VALIDAS = new Set<string>([COLUNA.TEXTO, COLUNA.NOTA]);

/** Incompatibilidade de um pré-textual conhecido: aviso, não corrupção. */
export function pretextualForaDoPerfil(bloco: BlocoProjeto, perfil = PERFIL_PADRAO): boolean {
  if (!bloco || typeof bloco !== 'object') return false;
  const tipo = CATALOGO.find((item) => item.tipo === bloco.tipo);
  return !!tipo?.tipo.startsWith('pretextuais-') && !!tipo.perfis?.length
    && !tipo.perfis.includes(perfil);
}

export interface AvisoProjeto {
  codigo: 'tipo_fora_do_perfil';
  id: string | undefined;
  tipo: string | undefined;
  perfil: string;
  mensagem: string;
}

export function avisosDePerfil(projeto: Projeto): AvisoProjeto[] {
  const perfil = projeto.estilo?.id ?? PERFIL_PADRAO;
  return (projeto.blocks ?? []).filter((b) => pretextualForaDoPerfil(b, perfil)).map((b) => ({
    codigo: 'tipo_fora_do_perfil', id: b.id, tipo: b.tipo, perfil,
    mensagem: `O bloco ${b.id} (${b.tipo}) não pertence ao perfil ${perfil}. Seus dados serão preservados ao editar outros blocos; suas páginas não aparecem neste perfil.`,
  }));
}

/** Projeto serializado a partir do documento aberto. Não muta o documento. */
export function serializar(doc: DocumentoSerializavel): Projeto {
  return {
    versao: VERSAO_ATUAL,
    literal: !!doc.literal,
    nocite: !!doc.nocite,
    estilo: { ...(doc.estilo || { id: PERFIL_PADRAO, versao: VERSAO_PERFIL }) },
    metadadosAcademicos: { ...(doc.metadadosAcademicos || {}) },
    ...(doc.extrasCabecalho && Object.keys(doc.extrasCabecalho).length
      ? { extrasCabecalho: { ...doc.extrasCabecalho } } : {}),
    blocks: doc.blocks.map((b) => {
      const extras = Object.fromEntries(Object.entries(b as Record<string, unknown>)
        .filter(([campo]) => !['id', 'tipo', 'dados', 'coluna'].includes(campo)));
      return {
        ...extras,
        id: b.id,
        tipo: b.tipo,
        dados: b.dados,
        ...(b.coluna ? { coluna: b.coluna } : {}),
      };
    }),
  };
}

/** Codifica o objeto canônico como uma linha de cabeçalho + uma linha por bloco. */
export function paraNDJSON(projeto: Projeto): string {
  const cabecalho = {
    ...(projeto.extrasCabecalho || {}),
    f: FORMATO_NDJSON,
    v: projeto.versao,
    l: !!projeto.literal,
    n: !!projeto.nocite,
    p: projeto.estilo,
    m: projeto.metadadosAcademicos,
  };
  const linhas = [JSON.stringify(cabecalho)];
  for (const bloco of projeto.blocks || []) {
    const extras = Object.fromEntries(Object.entries(bloco)
      .filter(([campo]) => !['id', 'tipo', 'dados', 'coluna', 'i', 'T', 'd', 'C'].includes(campo)));
    const registro = {
      ...extras,
      i: bloco.id,
      T: TIPO_PARA_CHAVE[String(bloco.tipo ?? '')] || bloco.tipo,
      d: bloco.dados,
      ...(bloco.coluna !== undefined ? { C: bloco.coluna } : {}),
    };
    linhas.push(JSON.stringify(registro));
  }
  return `${linhas.join('\n')}\n`;
}

/** NDJSON de projeto para objeto canônico; JSON antigo não é aceito. */
export function parsear(texto: string): { ok: true; projeto: Projeto } | { ok: false; erro: string } {
  const linhas = String(texto).split(/\r?\n/).filter((linha) => linha.trim());
  if (!linhas.length) return { ok: false, erro: 'arquivo NDJSON vazio' };
  const lerLinha = (linha: string, numero: number): unknown => {
    try { return JSON.parse(linha); } catch (e) {
      throw new Error(`linha ${numero}: JSON inválido (${(e as Error).message})`);
    }
  };
  let cabecalho: unknown;
  try { cabecalho = lerLinha(linhas[0], 1); } catch (e) {
    return { ok: false, erro: `NDJSON inválido: ${(e as Error).message}` };
  }
  const cab = cabecalho as Record<string, unknown> | null;
  if (!cab || typeof cab !== 'object' || Array.isArray(cab)
      || !FORMATOS_NDJSON_ACEITOS.includes(cab.f as typeof FORMATOS_NDJSON_ACEITOS[number])) {
    return { ok: false, erro: `formato inválido: esperado cabeçalho ${FORMATO_NDJSON}` };
  }
  const projeto: Projeto = {
    ...(Object.keys(cab).some((campo) => !['f', 'v', 'l', 'n', 'p', 'm'].includes(campo))
      ? { extrasCabecalho: Object.fromEntries(Object.entries(cab).filter(([campo]) => !['f', 'v', 'l', 'n', 'p', 'm'].includes(campo))) }
      : {}),
    versao: cab.v as number | undefined,
    literal: cab.l as boolean | undefined,
    nocite: cab.n as boolean | undefined,
    estilo: cab.p as Projeto['estilo'],
    metadadosAcademicos: cab.m as Record<string, unknown> | null | undefined,
    blocks: [],
  };
  for (let i = 1; i < linhas.length; i += 1) {
    let registro: unknown;
    try { registro = lerLinha(linhas[i], i + 1); } catch (e) {
      return { ok: false, erro: `NDJSON inválido: ${(e as Error).message}` };
    }
    const reg = registro as Record<string, unknown> | null;
    if (!reg || typeof reg !== 'object' || Array.isArray(reg)
        || typeof reg.i !== 'string' || typeof reg.T !== 'string'
        || !Object.hasOwn(reg, 'd')) {
      return { ok: false, erro: `linha ${i + 1}: registro de bloco inválido` };
    }
    projeto.blocks?.push({
      ...Object.fromEntries(Object.entries(reg).filter(([campo]) => !['i', 'T', 'd', 'C'].includes(campo))),
      id: reg.i,
      tipo: CHAVE_PARA_TIPO[reg.T] || reg.T,
      dados: reg.d as Record<string, unknown>,
      ...(Object.hasOwn(reg, 'C') ? { coluna: reg.C as string } : {}),
    });
  }
  return { ok: true, projeto };
}

/** Caminhos de imagem só relativos e dentro da pasta do projeto. */
function errosDeCaminho(caminho: unknown, onde: string): string[] {
  if (typeof caminho !== 'string' || !caminho.trim()) return [];
  const c = caminho.trim();
  if (c.startsWith('/') || /^[A-Za-z]:[\\/]/.test(c) || c.startsWith('\\\\')) {
    return [`${onde}: caminho absoluto não permitido (${c})`];
  }
  if (c.split(/[\\/]/).includes('..')) {
    return [`${onde}: caminho sai da pasta do projeto (${c})`];
  }
  return [];
}

/** Campos de imagem de um bloco, com rótulo para a mensagem de erro. */
function camposDeImagem(b: BlocoProjeto): Array<[unknown, string]> {
  if (b.tipo === TIPO_BLOCO.FIGURA) return [[b.dados?.imagem, `bloco ${b.id ?? '?'} (figura): imagem`]];
  if (b.tipo === TIPO_BLOCO.PRANCHA) {
    return (Array.isArray(b.dados?.linhas) ? b.dados.linhas : []).flatMap((l: { figura?: { imagem?: unknown }; id?: unknown }) => (
      l?.figura ? [[l.figura.imagem, `bloco ${b.id ?? '?'} (prancha, linha ${l.id}): imagem`] as [unknown, string]] : []
    ));
  }
  return [];
}

/**
 * Valida um projeto contra o registry (tipo -> { defaults }). Devolve
 * { ok, erros, avisos }; não lança exceção nem muta nada.
 */
export function validar(projeto: unknown, registry: Registry): { ok: boolean; erros: string[]; avisos: AvisoProjeto[] } {
  if (!projeto || typeof projeto !== 'object' || Array.isArray(projeto)) {
    return { ok: false, erros: ['o projeto não é um objeto'], avisos: [] };
  }
  const p = projeto as Projeto;
  const erros: string[] = [];
  const estilo = validarSelecaoPerfil(catalogoPadrao, p.estilo ?? null) as { ok: boolean; erro?: string };
  if (!estilo.ok) erros.push(estilo.erro ?? 'perfil inválido');
  if (p.metadadosAcademicos !== undefined
      && (!p.metadadosAcademicos || typeof p.metadadosAcademicos !== 'object'
        || Array.isArray(p.metadadosAcademicos))) {
    erros.push('metadadosAcademicos deve ser um objeto');
  }
  const versao = p.versao ?? 1;
  if (!Number.isInteger(versao) || versao < 1) {
    erros.push(`versao inválida: ${JSON.stringify(p.versao)}`);
  } else if (versao > VERSAO_ATUAL) {
    erros.push(`versao ${versao} é mais nova que a suportada (${VERSAO_ATUAL}): atualize o editor`);
  }
  if (!Array.isArray(p.blocks)) {
    erros.push('blocks não é uma lista');
    return { ok: false, erros, avisos: [] };
  }
  const ids = new Set<string>();
  for (const [i, b] of p.blocks.entries()) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) {
      erros.push(`bloco ${i}: não é um objeto`);
      continue;
    }
    if (typeof b.id !== 'string' || !b.id) {
      erros.push(`bloco ${i}: id ausente ou inválido`);
    } else if (ids.has(b.id)) {
      erros.push(`bloco ${b.id}: id duplicado`);
    } else {
      ids.add(b.id);
    }
    if (typeof b.tipo !== 'string' || !registry[b.tipo]) {
      erros.push(`bloco ${b.id ?? i}: tipo desconhecido (${JSON.stringify(b.tipo)})`);
      continue; // sem tipo não dá para validar mais nada do bloco
    }
    if (!b.dados || typeof b.dados !== 'object' || Array.isArray(b.dados)) {
      erros.push(`bloco ${b.id}: dados ausente ou inválido`);
      continue; // sem dados não dá para validar campos
    }
    const faltantes = Object.keys(registry[b.tipo]?.defaults || {})
      .filter((k) => !(k in b.dados!));
    if (faltantes.length) {
      erros.push(`bloco ${b.id} (${b.tipo}): campos obrigatórios ausentes: ${faltantes.join(', ')}`);
    }
    if (pretextualForaDoPerfil(b, p.estilo?.id)) {
      // Valida valores presentes sem completar ou reescrever o bloco preservado.
      for (const campo of CATALOGO.find((item) => item.tipo === b.tipo)!.campos) {
        if (!(campo.chave in b.dados)) continue;
        const valor = b.dados[campo.chave];
        const valido = (valor === null && campo.anulavel)
          || (campo.tipo === 'booleano' && typeof valor === 'boolean')
          || (campo.tipo === 'numero' && typeof valor === 'number' && Number.isFinite(valor))
          || (['texto', 'area', 'imagem', 'simnao'].includes(campo.tipo) && typeof valor === 'string')
          || campo.tipo === 'livre';
        if (!valido || (campo.valores && !campo.valores.includes(valor as string))) {
          erros.push(`bloco ${b.id}: dados.${campo.chave} inválido`);
        }
      }
    }
    if (b.coluna !== undefined && !COLUNAS_VALIDAS.has(b.coluna)) {
      erros.push(`bloco ${b.id}: coluna inválida (${JSON.stringify(b.coluna)})`);
    }
    for (const [caminho, onde] of camposDeImagem(b)) {
      erros.push(...errosDeCaminho(caminho, onde));
    }
  }
  return { ok: erros.length === 0, erros, avisos: avisosDePerfil(p) };
}

/**
 * Sobe um projeto para a versão atual, SEM mutar o original (cópia profunda
 * via JSON). Preenche campos que o tipo ganhou depois de o bloco ter sido
 * salvo (o `defaults` do registry é a referência) e normaliza pranchas da
 * era pré-linhas. Devolve { projeto, de, para, alteracoes }.
 */
export function migrar(projeto: Projeto, registry: Registry): { projeto: Projeto; de: number; para: number; alteracoes: string[] } {
  const p = JSON.parse(JSON.stringify(projeto)) as Projeto;
  const alteracoes: string[] = [];
  if (!Number.isInteger(p.versao)) {
    p.versao = 1;
    alteracoes.push('versao ausente registrada como 1');
  }
  // Normalização de prancha ANTES do preenchimento de defaults: o default
  // `linhas: []` do tipo satisfaria a checagem e a prancha legada (era
  // pré-linhas) perderia a migração. Também cobre projetos que já tinham
  // `versao` mas foram salvos por um caminho que não passava por ela.
  for (const b of Array.isArray(p.blocks) ? p.blocks : []) {
    if (b && b.tipo === TIPO_BLOCO.PRANCHA && !Array.isArray(b.dados?.linhas)) {
      normalizarPrancha(b);
      alteracoes.push(`${b.id}: prancha normalizada para o formato de linhas`);
    }
  }
  // O bloco pré-textual do ITA trocou os campos de apêndice/anexo pelos MESMOS
  // nomes dos outros perfis — `temApendice`/`tituloApendice`/`conteudoApendice`
  // (e o par de anexo) — para entrar no mecanismo compartilhado de elementos
  // pós-textuais: identificação por LETRA, vários elementos e blocos dentro
  // (`_posTextual`). A troca é AQUI, antes do preenchimento de defaults: depois
  // dele o campo novo já existiria com o padrão e o texto salvo no campo antigo
  // ficaria órfão — o apêndice do autor sumiria do documento.
  //
  // Idempotente e sem porteiro de versão: os campos antigos só existem em
  // projeto salvo por uma versão anterior do editor, e a segunda passada não
  // acha mais nada para renomear.
  for (const b of Array.isArray(p.blocks) ? p.blocks : []) {
    if (b && pretextualForaDoPerfil(b, p.estilo?.id)) continue;
    if (!b || b.tipo !== TIPO_BLOCO.PRETEXTUAIS_ITA || !b.dados || typeof b.dados !== 'object') continue;
    for (const [antigo, novo] of [
      ['temApendices', 'temApendice'], ['tituloApendices', 'tituloApendice'], ['apendices', 'conteudoApendice'],
      ['temAnexos', 'temAnexo'], ['tituloAnexos', 'tituloAnexo'], ['anexos', 'conteudoAnexo'],
    ]) {
      if (!(antigo in b.dados)) continue;
      const valor = b.dados[antigo];
      // Só aproveita o valor antigo quando o campo novo ainda não tem conteúdo
      // próprio (senão um projeto migrado e editado perderia a edição).
      const vazio = b.dados[novo] === undefined || b.dados[novo] === '' || b.dados[novo] === false;
      if (vazio) b.dados[novo] = valor;
      delete b.dados[antigo];
      alteracoes.push(`${b.id}: ${antigo} -> ${novo}`);
    }
  }
  // Versão 3: a Referência ganhou o campo `bibtex`. A entrada é sintetizada dos
  // campos que já estavam salvos, e ANTES do preenchimento de defaults abaixo —
  // senão o modelo do registry ocuparia o lugar e a chave citada (`\cite{}`)
  // desapareceria do `.bib`. Referência que já tem entrada não é tocada.
  if ((p.versao ?? 1) < 3) {
    for (const b of Array.isArray(p.blocks) ? p.blocks : []) {
      if (!b || b.tipo !== TIPO_BLOCO.REFERENCIA) continue;
      if (!b.dados || typeof b.dados !== 'object') continue;
      if (String(b.dados.bibtex ?? '').trim()) continue;
      const entrada = bibTeXLegado(b.dados);
      if (entrada) {
        b.dados.bibtex = entrada;
        alteracoes.push(`${b.id}: entrada BibTeX sintetizada dos campos salvos`);
      }
    }
  }
  // Campos que o tipo ganhou DEPOIS de o bloco ter sido salvo entram com o
  // padrão do registry — em qualquer versão, não só na 1. Sem isto um projeto
  // v4 gravado antes de `temFolhaRegistro` existir virava "campos obrigatórios
  // ausentes" no validar e o arquivo inteiro não abria.
  for (const b of Array.isArray(p.blocks) ? p.blocks : []) {
    if (b && pretextualForaDoPerfil(b, p.estilo?.id)) continue;
    const def = b && registry?.[b.tipo ?? ''];
    if (!def?.defaults || !b?.dados || typeof b.dados !== 'object') continue;
    for (const [k, v] of Object.entries(def.defaults)) {
      if (!(k in b.dados)) { b.dados[k] = structuredClone(v); alteracoes.push(`${b.id}: campo ${k} preenchido com o padrão`); }
    }
  }
  if (p.versao === 1) {
    p.versao = 2;
    alteracoes.push('versao 1 -> 2');
  }
  if ((p.versao ?? 1) < 3) {
    const de = p.versao;
    p.versao = 3;
    alteracoes.push(`versao ${de} -> 3`);
  }
  if ((p.versao ?? 1) < 4) {
    p.estilo = { id: PERFIL_PADRAO, versao: VERSAO_PERFIL };
    p.metadadosAcademicos = {};
    alteracoes.push('perfil ausente migrado para Artbook');
    p.versao = 4;
    alteracoes.push('versao 3 -> 4');
  } else {
    if (!p.estilo) p.estilo = { id: PERFIL_PADRAO, versao: VERSAO_PERFIL };
    if (!p.metadadosAcademicos || typeof p.metadadosAcademicos !== 'object' || Array.isArray(p.metadadosAcademicos)) {
      p.metadadosAcademicos = {};
      alteracoes.push('metadados acadêmicos inválidos reiniciados');
    }
  }
  // A normalização também cobre projetos que já tinham `versao` mas salvos
  // por um caminho que não passava por ela (ex.: localStorage antigo).
  return { projeto: p, de: projeto.versao ?? 1, para: p.versao ?? 1, alteracoes };
}

/**
 * Ciclo de abertura: texto (ou objeto) do disco -> documento.
 * Devolve { ok, erros, doc, migracoes }. Quando `ok` é false, `doc` é null:
 * quem chamou mantém o documento que já estava aberto (arquivo corrompido,
 * versão futura ou validação reprovada não apagam o trabalho em tela).
 */
export function abrir(textoOuProjeto: string | Projeto, registry: Registry): {
  ok: boolean;
  erros: string[];
  doc: {
    blocks: BlocoProjeto[];
    literal: boolean;
    nocite: boolean;
    estilo: Projeto['estilo'];
    metadadosAcademicos: Record<string, unknown>;
    extrasCabecalho?: Record<string, unknown>;
  } | null;
  migracoes: string[];
  avisos: AvisoProjeto[];
} {
  const entrada = typeof textoOuProjeto === 'string'
    ? parsear(textoOuProjeto)
    : { ok: true as const, projeto: textoOuProjeto };
  if (!entrada.ok) return { ok: false, erros: [entrada.erro], doc: null, migracoes: [], avisos: [] };
  const migrado = migrar(entrada.projeto, registry);
  const v = validar(migrado.projeto, registry);
  if (!v.ok) return { ok: false, erros: v.erros, doc: null, migracoes: migrado.alteracoes, avisos: v.avisos };
  return {
    ok: true,
    erros: [],
    migracoes: migrado.alteracoes,
    avisos: v.avisos,
    doc: {
      blocks: migrado.projeto.blocks ?? [],
      literal: !!migrado.projeto.literal,
      nocite: !!migrado.projeto.nocite,
      estilo: migrado.projeto.estilo,
      metadadosAcademicos: migrado.projeto.metadadosAcademicos ?? {},
      ...(migrado.projeto.extrasCabecalho && Object.keys(migrado.projeto.extrasCabecalho).length
        ? { extrasCabecalho: migrado.projeto.extrasCabecalho } : {}),
    },
  };
}
