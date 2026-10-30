#!/usr/bin/env node
/**
 * Trava `!important` e `:global(` com orçamento por arquivo em
 * `scripts/css-orcamento.json`. CSS novo entra na camada certa; estilo de
 * componente fica escopado. A trava está ativa e roda no prebuild do frontend.
 *
 * Unidade: ocorrência, não linha. O verificador remove comentários conforme a
 * linguagem, preservando strings, regexes, templates e demais literais.
 * TypeScript já é dependência de desenvolvimento do frontend e chega por `npm ci`.
 *
 * Uso:
 *   node scripts/verificar-css.mjs              # confere contra o orçamento
 *   node scripts/verificar-css.mjs --atualizar  # regrava o orçamento com a contagem atual
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join, relative, extname, sep, resolve } from 'node:path';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const ORCAMENTO = join(RAIZ, 'scripts/css-orcamento.json');
const requireFrontend = createRequire(join(RAIZ, 'frontend/package.json'));
const ts = requireFrontend('typescript');

/** Onde mora CSS nosso: folhas, `<style>` de Svelte e CSS injetado por código. */
const RAIZES = ['frontend/css', 'frontend/src', 'frontend/svelte/src', 'frontend/index.html'];
const IGNORADOS = new Set(['node_modules', 'dist', '.vite', 'vendor']);
const EXTENSOES = new Set(['.css', '.svelte', '.html', '.ts', '.mts', '.js', '.mjs']);
/** Testes citam as escotilhas para afirmar sobre elas; não são CSS servido. */
const TESTE = /\.test\.[mc]?[jt]s$/;

/** Cada métrica: o que conta e em que tipo de arquivo ela existe. */
const METRICAS = {
  '!important': { padrao: /!\s*important\b/gi, extensoes: EXTENSOES,
    conselho: 'CSS novo entra na camada certa, não ganha !important' },
  ':global(': { padrao: /:global\(/g, extensoes: new Set(['.svelte']),
    conselho: 'estilo de componente fica escopado; o global mora em frontend/css, na sua camada' },
};

function* arquivos(caminho) {
  const absoluto = join(RAIZ, caminho);
  if (!statSync(absoluto, { throwIfNoEntry: false })) return;
  if (!statSync(absoluto).isDirectory()) { yield caminho; return; }
  for (const nome of readdirSync(absoluto)) {
    if (IGNORADOS.has(nome)) continue;
    yield* arquivos(relative(RAIZ, join(absoluto, nome)).split(sep).join('/'));
  }
}

function mascarar(texto, intervalos) {
  if (!intervalos.length) return texto;
  // TypeScript comment offsets are UTF-16 code-unit offsets, as are JS strings.
  const chars = texto.split('');
  for (const { pos, end } of intervalos) {
    for (let i = pos; i < end; i++) {
      if (chars[i] !== '\n' && chars[i] !== '\r') chars[i] = ' ';
    }
  }
  return chars.join('');
}

/** CSS comments are trivia only outside quoted strings (including url strings). */
function comentariosCss(texto) {
  const intervalos = [];
  let aspas = '', escapado = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (aspas) {
      if (escapado) escapado = false;
      else if (ch === '\\') escapado = true;
      else if (ch === aspas) aspas = '';
      continue;
    }
    if (ch === '"' || ch === "'") { aspas = ch; continue; }
    if (ch !== '/' || texto[i + 1] !== '*') continue;
    const fim = texto.indexOf('*/', i + 2);
    const end = fim < 0 ? texto.length : fim + 2;
    intervalos.push({ pos: i, end });
    i = end - 1;
  }
  return intervalos;
}

/**
 * Collect genuine TypeScript/JavaScript comments from AST trivia. Comment
 * ranges, unlike regexes over source, do not mistake slash pairs inside a URL,
 * regex literal, quoted string, template quasi, or interpolation literal.
 */
function comentariosJs(texto, typescript = ts) {
  const fonte = typescript.createSourceFile('audit.ts', texto, typescript.ScriptTarget.Latest, true,
    typescript.ScriptKind.TS);
  const encontrados = new Map();
  const guardar = (ranges) => {
    for (const r of ranges ?? []) encontrados.set(`${r.pos}:${r.end}`, { pos: r.pos, end: r.end });
  };
  function visitar(no) {
    guardar(typescript.getLeadingCommentRanges(texto, no.getFullStart()));
    guardar(typescript.getTrailingCommentRanges(texto, no.getEnd()));
    typescript.forEachChild(no, visitar);
  }
  visitar(fonte);
  return [...encontrados.values()].sort((a, b) => a.pos - b.pos);
}

/** Read an HTML tag's end while respecting quoted attributes. */
function fimDaTag(texto, inicio) {
  let aspas = '';
  for (let i = inicio + 1; i < texto.length; i++) {
    if (aspas) {
      if (texto[i] === aspas) aspas = '';
      else if (texto[i] === '\\') i++;
    } else if (texto[i] === '"' || texto[i] === "'") aspas = texto[i];
    else if (texto[i] === '>') return i + 1;
  }
  return texto.length;
}

/** HTML comments plus CSS/JS comments only inside their raw-text elements. */
function comentariosHtml(texto, typescript = ts) {
  const intervalos = [];
  let i = 0;
  while (i < texto.length) {
    if (texto.startsWith('<!--', i)) {
      const fim = texto.indexOf('-->', i + 4);
      const end = fim < 0 ? texto.length : fim + 3;
      intervalos.push({ pos: i, end });
      i = end;
      continue;
    }
    if (texto[i] !== '<') { i++; continue; }
    const abertura = /^<\s*(script|style)\b/i.exec(texto.slice(i));
    if (!abertura || /^<\s*\//.test(texto.slice(i))) {
      const end = fimDaTag(texto, i);
      i = end > i + 1 ? end : i + 1;
      continue;
    }
    const tag = abertura[1].toLowerCase();
    const corpoInicio = fimDaTag(texto, i);
    if (corpoInicio <= i + abertura[0].length - 1 || texto[corpoInicio - 2] === '/') {
      i = corpoInicio;
      continue;
    }
    const fechamento = new RegExp(`<\\/\\s*${tag}\\s*>`, 'ig');
    fechamento.lastIndex = corpoInicio;
    const m = fechamento.exec(texto);
    const corpoFim = m ? m.index : texto.length;
    const corpo = texto.slice(corpoInicio, corpoFim);
    const relativos = tag === 'style' ? comentariosCss(corpo) : comentariosJs(corpo, typescript);
    intervalos.push(...relativos.map(({ pos, end }) => ({ pos: corpoInicio + pos, end: corpoInicio + end })));
    i = m ? fechamento.lastIndex : texto.length;
  }
  return intervalos;
}

/** Pure normalizer exported for focused lexer/comment regression tests. */
export function semComentarios(texto, extensao, typescript = ts) {
  if (extensao === '.css') return mascarar(texto, comentariosCss(texto));
  if (extensao === '.svelte' || extensao === '.html') {
    return mascarar(texto, comentariosHtml(texto, typescript));
  }
  if (['.ts', '.mts', '.js', '.mjs'].includes(extensao)) {
    return mascarar(texto, comentariosJs(texto, typescript));
  }
  return texto;
}

/** Count both gates in one source string after language-aware comment removal. */
export function contarTexto(texto, extensao, typescript = ts) {
  const limpo = semComentarios(texto, extensao, typescript);
  return Object.fromEntries(Object.entries(METRICAS).map(([metrica, { padrao, extensoes }]) => {
    if (!extensoes.has(extensao)) return [metrica, 0];
    return [metrica, (limpo.match(padrao) || []).length];
  }));
}

export function contar() {
  const contagem = Object.fromEntries(Object.keys(METRICAS).map((m) => [m, {}]));
  for (const raiz of RAIZES) {
    for (const arquivo of arquivos(raiz)) {
      const extensao = extname(arquivo);
      if (!EXTENSOES.has(extensao) || TESTE.test(arquivo)) continue;
      const texto = readFileSync(join(RAIZ, arquivo), 'utf8');
      const porTexto = contarTexto(texto, extensao);
      for (const metrica of Object.keys(METRICAS)) {
        if (porTexto[metrica] > 0) contagem[metrica][arquivo] = porTexto[metrica];
      }
    }
  }
  for (const metrica of Object.keys(contagem)) {
    contagem[metrica] = Object.fromEntries(
      Object.entries(contagem[metrica]).sort(([a], [b]) => a.localeCompare(b)));
  }
  return contagem;
}

const soma = (porArquivo) => Object.values(porArquivo).reduce((s, n) => s + n, 0);

export function main(args = process.argv.slice(2)) {
  const atual = contar();
  if (args.includes('--atualizar')) {
    writeFileSync(ORCAMENTO, `${JSON.stringify(atual, null, 2)}\n`);
    for (const [metrica, porArquivo] of Object.entries(atual)) {
      console.log(`orçamento regravado: ${soma(porArquivo)} ${metrica} em ${Object.keys(porArquivo).length} arquivos`);
    }
    return 0;
  }

  const orcamento = JSON.parse(readFileSync(ORCAMENTO, 'utf8'));
  let reprovou = false;
  for (const [metrica, porArquivo] of Object.entries(atual)) {
    const limites = orcamento[metrica] ?? {};
    const estouros = [];
    const folgas = [];
    for (const [arquivo, n] of Object.entries(porArquivo)) {
      const limite = limites[arquivo] ?? 0;
      if (n > limite) estouros.push(`${arquivo}: ${n} ${metrica} (orçamento ${limite})`);
      else if (n < limite) folgas.push(`${arquivo}: ${n} (orçamento ${limite})`);
    }
    for (const [arquivo, limite] of Object.entries(limites)) {
      if (!(arquivo in porArquivo) && limite > 0) folgas.push(`${arquivo}: 0 (orçamento ${limite})`);
    }
    if (folgas.length) {
      console.log(`${metrica} abaixo do orçamento — baixe-o com --atualizar para travar o ganho:`);
      for (const linha of folgas) console.log(`  ${linha}`);
    }
    if (estouros.length) {
      console.error(`\n${metrica} acima do orçamento (${METRICAS[metrica].conselho}):`);
      for (const linha of estouros) console.error(`  ✗ ${linha}`);
      reprovou = true;
    } else {
      console.log(`✓ ${soma(porArquivo)} ${metrica} em ${Object.keys(porArquivo).length} arquivos, dentro do orçamento.`);
    }
  }
  return reprovou ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  process.exitCode = main();
}
