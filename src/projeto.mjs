// filepath: web/src/projeto.mjs
// ============================================================================
// PROJETO — o formato `projeto.json`, a fonte dos dados do documento.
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

import { normalizarPrancha } from './blocks/prancha.mjs';
import { bibTeXLegado } from './bibtex.mjs';
import { COLUNA, TIPO_BLOCO } from './constants.js';

export const VERSAO_ATUAL = 3;

const COLUNAS_VALIDAS = new Set([COLUNA.TEXTO, COLUNA.NOTA]);

/** Projeto serializado a partir do documento aberto. Não muta o documento. */
export function serializar(doc) {
  return {
    versao: VERSAO_ATUAL,
    literal: !!doc.literal,
    nocite: !!doc.nocite,
    blocks: doc.blocks.map((b) => ({
      id: b.id,
      tipo: b.tipo,
      dados: b.dados,
      ...(b.coluna ? { coluna: b.coluna } : {}),
    })),
  };
}

/** JSON de texto para projeto; `ok: false` sem exceção (arquivo corrompido). */
export function parsear(texto) {
  let projeto;
  try { projeto = JSON.parse(texto); } catch (e) {
    return { ok: false, erro: `JSON inválido: ${e.message}` };
  }
  if (!projeto || typeof projeto !== 'object' || Array.isArray(projeto)) {
    return { ok: false, erro: 'o arquivo não contém um projeto (objeto JSON)' };
  }
  return { ok: true, projeto };
}

/** Caminhos de imagem só relativos e dentro da pasta do projeto. */
function errosDeCaminho(caminho, onde) {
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
function camposDeImagem(b) {
  if (b.tipo === TIPO_BLOCO.FIGURA) return [[b.dados?.imagem, `bloco ${b.id ?? '?'} (figura): imagem`]];
  if (b.tipo === TIPO_BLOCO.PRANCHA) {
    return (Array.isArray(b.dados?.linhas) ? b.dados.linhas : []).flatMap((l) => (
      l?.figura ? [[l.figura.imagem, `bloco ${b.id ?? '?'} (prancha, linha ${l.id}): imagem`]] : []
    ));
  }
  return [];
}

/**
 * Valida um projeto contra o registry (tipo -> { defaults }). Devolve
 * { ok, erros: [] }; não lança exceção nem muta nada.
 */
export function validar(projeto, registry) {
  if (!projeto || typeof projeto !== 'object' || Array.isArray(projeto)) {
    return { ok: false, erros: ['o projeto não é um objeto'] };
  }
  const erros = [];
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
  const ids = new Set();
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
export function migrar(projeto, registry) {
  const p = JSON.parse(JSON.stringify(projeto));
  const alteracoes = [];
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
  if (p.versao === 1) {
    for (const b of Array.isArray(p.blocks) ? p.blocks : []) {
      const def = b && registry?.[b.tipo];
      if (!def?.defaults || !b.dados || typeof b.dados !== 'object') continue;
      for (const [k, v] of Object.entries(def.defaults)) {
        if (!(k in b.dados)) { b.dados[k] = v; alteracoes.push(`${b.id}: campo ${k} preenchido com o padrão`); }
      }
    }
    p.versao = 2;
    alteracoes.push('versao 1 -> 2');
  }
  if (p.versao < 3) {
    const de = p.versao;
    p.versao = 3;
    alteracoes.push(`versao ${de} -> 3`);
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
export function abrir(textoOuProjeto, registry) {
  const entrada = typeof textoOuProjeto === 'string'
    ? parsear(textoOuProjeto)
    : { ok: true, projeto: textoOuProjeto };
  if (!entrada.ok) return { ok: false, erros: [entrada.erro], doc: null, migracoes: [] };
  const migrado = migrar(entrada.projeto, registry);
  const v = validar(migrado.projeto, registry);
  if (!v.ok) return { ok: false, erros: v.erros, doc: null, migracoes: migrado.alteracoes };
  return {
    ok: true,
    erros: [],
    migracoes: migrado.alteracoes,
    doc: {
      blocks: migrado.projeto.blocks,
      literal: !!migrado.projeto.literal,
      nocite: !!migrado.projeto.nocite,
    },
  };
}
