// filepath: web/src/projeto.mjs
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
import { COLUNA, TIPO_BLOCO } from './constants.ts';
import { PERFIL_PADRAO, VERSAO_PERFIL, catalogoPadrao, validarSelecaoPerfil } from './perfis/documento.mts';
import type { BlocoDoc } from './state.ts';

/** Um bloco lido do disco — os campos são validados antes de virarem documento. */
export type BlocoArquivo = { id?: string; tipo?: string; dados?: Record<string, any>; coluna?: string };

/** O projeto canônico, tal qual o `projeto.ndjson` codifica. */
interface ProjetoArquivo {
  versao?: number;
  literal?: boolean;
  nocite?: boolean;
  estilo?: { id: string; versao: number };
  metadadosAcademicos?: Record<string, string>;
  blocks?: BlocoArquivo[];
}

type Registry = Record<string, { defaults?: Record<string, any> }>;
type ResultadoParse = { ok: true; projeto: ProjetoArquivo } | { ok: false; erro: string };

export const VERSAO_ATUAL = 4;
export const FORMATO_NDJSON = 'artbook/ndjson/1';

const TIPO_PARA_CHAVE = {
  capitulo: 'c', secao: 's', paragrafo: 'p', equacao: 'e', prancha: 'P',
  tabela: 't', figura: 'f', codigo: 'k', referencia: 'r', lista: 'l',
  'nota-lateral': 'n', citacao: 'q', 'pretextuais-ita': 'I',
};
const CHAVE_PARA_TIPO = Object.fromEntries(
  Object.entries(TIPO_PARA_CHAVE).map(([tipo, chave]) => [chave, tipo]),
);

const COLUNAS_VALIDAS = new Set([COLUNA.TEXTO, COLUNA.NOTA]);

/** Projeto serializado a partir do documento aberto. Não muta o documento. */
export function serializar(doc: { literal?: boolean; nocite?: boolean; blocks: readonly BlocoArquivo[]; estilo?: { id: string; versao: number }; metadadosAcademicos?: Record<string, string> }) {
  return {
    versao: VERSAO_ATUAL,
    literal: !!doc.literal,
    nocite: !!doc.nocite,
    estilo: { ...(doc.estilo || { id: PERFIL_PADRAO, versao: VERSAO_PERFIL }) },
    metadadosAcademicos: { ...(doc.metadadosAcademicos || {}) },
    blocks: doc.blocks.map((b) => ({
      id: b.id,
      tipo: b.tipo,
      dados: b.dados,
      ...(b.coluna ? { coluna: b.coluna } : {}),
    })),
  };
}

/** Codifica o objeto canônico como uma linha de cabeçalho + uma linha por bloco. */
export function paraNDJSON(projeto: ProjetoArquivo) {
  const cabecalho = {
    f: FORMATO_NDJSON,
    v: projeto.versao,
    l: !!projeto.literal,
    n: !!projeto.nocite,
    p: projeto.estilo,
    m: projeto.metadadosAcademicos,
  };
  const linhas = [JSON.stringify(cabecalho)];
  for (const bloco of projeto.blocks || []) {
    const registro = {
    i: bloco.id,
    T: (TIPO_PARA_CHAVE as Record<string, string>)[bloco.tipo || ''] || bloco.tipo,
    d: bloco.dados,
    ...(bloco.coluna !== undefined ? { C: bloco.coluna } : {}),
};
    linhas.push(JSON.stringify(registro));
  }
  return `${linhas.join('\n')}\n`;
}

/** NDJSON de projeto para objeto canônico; JSON antigo não é aceito. */
export function parsear(texto: unknown): ResultadoParse {
  const linhas = String(texto).split(/\r?\n/).filter((linha) => linha.trim());
  if (!linhas.length) return { ok: false, erro: 'arquivo NDJSON vazio' };
  const lerLinha = (linha: string, numero: number): any => {
    try { return JSON.parse(linha); } catch (e) {
      throw new Error(`linha ${numero}: JSON inválido (${(e as Error).message})`);
    }
  };
  let cabecalho;
  try { cabecalho = lerLinha(linhas[0], 1); } catch (e) {
    return { ok: false, erro: `NDJSON inválido: ${(e as Error).message}` };
  }
  if (!cabecalho || typeof cabecalho !== 'object' || Array.isArray(cabecalho)
      || cabecalho.f !== FORMATO_NDJSON) {
    return { ok: false, erro: 'formato inválido: esperado cabeçalho artbook/ndjson/1' };
  }
  const projeto = {
    versao: cabecalho.v,
    literal: cabecalho.l,
    nocite: cabecalho.n,
    estilo: cabecalho.p,
    metadadosAcademicos: cabecalho.m,
    blocks: [] as BlocoArquivo[],
  };
  for (let i = 1; i < linhas.length; i += 1) {
    let registro;
    try { registro = lerLinha(linhas[i], i + 1); } catch (e) {
      return { ok: false, erro: `NDJSON inválido: ${(e as Error).message}` };
    }
    if (!registro || typeof registro !== 'object' || Array.isArray(registro)
        || typeof registro.i !== 'string' || typeof registro.T !== 'string'
        || !Object.hasOwn(registro, 'd')) {
      return { ok: false, erro: `linha ${i + 1}: registro de bloco inválido` };
    }
    projeto.blocks.push({
      id: registro.i,
      tipo: CHAVE_PARA_TIPO[registro.T] || registro.T,
      dados: registro.d,
      ...(Object.hasOwn(registro, 'C') ? { coluna: registro.C } : {}),
    });
  }
  return { ok: true, projeto };
}

/** Caminhos de imagem só relativos e dentro da pasta do projeto. */
function errosDeCaminho(caminho: unknown, onde: string) {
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
function camposDeImagem(b: BlocoArquivo): [unknown, string][] {
  if (b.tipo === TIPO_BLOCO.FIGURA) return [[b.dados?.imagem, `bloco ${b.id ?? '?'} (figura): imagem`]];
  if (b.tipo === TIPO_BLOCO.PRANCHA) {
    return (Array.isArray(b.dados?.linhas) ? b.dados.linhas : []).flatMap((l: { figura?: { imagem?: unknown }; id?: string }): [unknown, string][] => (
      l?.figura ? [[l.figura.imagem, `bloco ${b.id ?? '?'} (prancha, linha ${l.id}): imagem`]] : []
    ));
  }
  return [];
}

/**
 * Valida um projeto contra o registry (tipo -> { defaults }). Devolve
 * { ok, erros: [] }; não lança exceção nem muta nada.
 */
export function validar(projeto: any, registry: Registry) {
  if (!projeto || typeof projeto !== 'object' || Array.isArray(projeto)) {
    return { ok: false, erros: ['o projeto não é um objeto'] };
  }
  const erros: string[] = [];
  const estilo = validarSelecaoPerfil(catalogoPadrao, projeto.estilo ?? null);
  if (!estilo.ok) erros.push(estilo.erro ?? 'perfil inválido');
  if (projeto.metadadosAcademicos !== undefined
      && (!projeto.metadadosAcademicos || typeof projeto.metadadosAcademicos !== 'object'
        || Array.isArray(projeto.metadadosAcademicos))) {
    erros.push('metadadosAcademicos deve ser um objeto');
  }
  const versao = projeto.versao ?? 1;
  if (!Number.isInteger(versao) || versao < 1) {
    erros.push(`versao inválida: ${JSON.stringify(projeto.versao)}`);
  } else if (versao > VERSAO_ATUAL) {
    erros.push(`versao ${versao} é mais nova que a suportada (${VERSAO_ATUAL}): atualize o editor`);
  }
  if (!Array.isArray(projeto.blocks)) {
    erros.push('blocks não é uma lista');
    return { ok: false, erros };
  }
  const ids = new Set<string>();
  for (const [i, b] of projeto.blocks.entries()) {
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
    const faltantes = Object.keys(registry[b.tipo].defaults || {})
      .filter((k) => !(k in b.dados));
    if (faltantes.length) {
      erros.push(`bloco ${b.id} (${b.tipo}): campos obrigatórios ausentes: ${faltantes.join(', ')}`);
    }
    if (b.coluna !== undefined && !COLUNAS_VALIDAS.has(b.coluna)) {
      erros.push(`bloco ${b.id}: coluna inválida (${JSON.stringify(b.coluna)})`);
    }
    for (const [caminho, onde] of camposDeImagem(b)) {
      erros.push(...errosDeCaminho(caminho, onde));
    }
  }
  return { ok: erros.length === 0, erros };
}

/**
 * Sobe um projeto para a versão atual, SEM mutar o original (cópia profunda
 * via JSON). Preenche campos que o tipo ganhou depois de o bloco ter sido
 * salvo (o `defaults` do registry é a referência) e normaliza pranchas da
 * era pré-linhas. Devolve { projeto, de, para, alteracoes }.
 */
export function migrar(projeto: ProjetoArquivo, registry: Registry) {
  const p: Omit<ProjetoArquivo, 'versao'> & { versao: number } & Record<string, any> = JSON.parse(JSON.stringify(projeto));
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
    if (b && b.tipo === TIPO_BLOCO.PRANCHA && b.dados && !Array.isArray(b.dados.linhas)) {
      normalizarPrancha(b as { tipo?: string; dados: Record<string, any> });
      alteracoes.push(`${b.id}: prancha normalizada para o formato de linhas`);
    }
  }
  // Versão 3: a Referência ganhou o campo `bibtex`. A entrada é sintetizada dos
  // campos que já estavam salvos, e ANTES do preenchimento de defaults abaixo —
  // senão o modelo do registry ocuparia o lugar e a chave citada (`\cite{}`)
  // desapareceria do `.bib`. Referência que já tem entrada não é tocada.
  if (p.versao < 3) {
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
    const def = b && registry?.[b.tipo ?? ''];
    if (!def?.defaults || !b.dados || typeof b.dados !== 'object') continue;
    for (const [k, v] of Object.entries(def.defaults)) {
      if (!(k in b.dados)) { b.dados[k] = structuredClone(v); alteracoes.push(`${b.id}: campo ${k} preenchido com o padrão`); }
    }
  }
  if (p.versao === 1) {
    p.versao = 2;
    alteracoes.push('versao 1 -> 2');
  }
  if (p.versao < 3) {
    const de = p.versao;
    p.versao = 3;
    alteracoes.push(`versao ${de} -> 3`);
  }
  if (p.versao < 4) {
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
  return { projeto: p, de: projeto.versao ?? 1, para: p.versao, alteracoes };
}

/**
 * Ciclo de abertura: texto (ou objeto) do disco -> documento.
 * Devolve { ok, erros, doc, migracoes }. Quando `ok` é false, `doc` é null:
 * quem chamou mantém o documento que já estava aberto (arquivo corrompido,
 * versão futura ou validação reprovada não apagam o trabalho em tela).
 */
export type DocAberto = {
  blocks: BlocoArquivo[];
  literal: boolean;
  nocite: boolean;
  estilo?: { id: string; versao: number };
  metadadosAcademicos?: Record<string, string>;
};
export type ResultadoAbrir =
  | { ok: false; erros: string[]; doc: null; migracoes: string[] }
  | { ok: true; erros: string[]; doc: DocAberto; migracoes: string[] };

export function abrir(textoOuProjeto: unknown, registry: Registry): ResultadoAbrir {
  const entrada: ResultadoParse = typeof textoOuProjeto === 'string'
    ? parsear(textoOuProjeto)
    : { ok: true, projeto: textoOuProjeto as ProjetoArquivo };
  if (!entrada.ok) return { ok: false, erros: [entrada.erro], doc: null, migracoes: [] };
  const migrado = migrar(entrada.projeto, registry);
  const v = validar(migrado.projeto, registry);
  if (!v.ok) return { ok: false, erros: v.erros, doc: null, migracoes: migrado.alteracoes };
  return {
    ok: true,
    erros: [],
    migracoes: migrado.alteracoes,
    doc: {
      blocks: migrado.projeto.blocks ?? [],
      literal: !!migrado.projeto.literal,
      nocite: !!migrado.projeto.nocite,
      estilo: migrado.projeto.estilo,
      metadadosAcademicos: migrado.projeto.metadadosAcademicos,
    },
  };
}
