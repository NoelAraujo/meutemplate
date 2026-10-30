#!/usr/bin/env node
/**
 * Trava de `!important` e `:global(` (docs/arquitetura/PLANO-CAMADAS-CSS.md, Fase 6).
 *
 * A migração para `@layer` só se sustenta se as escotilhas da cascata não
 * voltarem a crescer. São duas, com orçamento por arquivo em
 * `scripts/css-orcamento.json`:
 *
 *   • `!important` — vence a camada; fora dos casos escritos, é dívida;
 *   • `:global(`   — fura o escopo do Svelte. Peça de interface nova é
 *                    componente com estilo escopado; cruzar a fronteira do
 *                    componente custa o mesmo que um `!important`.
 *
 * O verificador reprova se algum arquivo passar do seu orçamento, ou se um
 * arquivo novo aparecer com a escotilha sem estar no orçamento.
 *
 * ESBOÇO: o orçamento é o retrato da Fase 0 e ainda não está ligado a build
 * nem a CI. Os números finais saem da Fase 5.
 *
 * Unidade: OCORRÊNCIA, não linha — `a{x:y!important;z:w!important}` conta 2.
 *
 * Uso:
 *   node scripts/verificar-css.mjs              # confere contra o orçamento
 *   node scripts/verificar-css.mjs --atualizar  # regrava o orçamento com a contagem atual
 *
 * Sai com código != 0 se algum arquivo estourar o orçamento.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative, extname, sep } from 'node:path';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const ORCAMENTO = join(RAIZ, 'scripts/css-orcamento.json');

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

/** Comentário que cita a escotilha (a justificativa escrita) não conta. */
function semComentarios(texto, extensao) {
  let limpo = texto.replace(/\/\*[\s\S]*?\*\//g, '');
  if (extensao === '.svelte' || extensao === '.html') limpo = limpo.replace(/<!--[\s\S]*?-->/g, '');
  if (extensao !== '.css') limpo = limpo.replace(/^\s*\/\/.*$/gm, '');
  return limpo;
}

function contar() {
  const contagem = Object.fromEntries(Object.keys(METRICAS).map((m) => [m, {}]));
  for (const raiz of RAIZES) {
    for (const arquivo of arquivos(raiz)) {
      const extensao = extname(arquivo);
      if (!EXTENSOES.has(extensao) || TESTE.test(arquivo)) continue;
      const texto = semComentarios(readFileSync(join(RAIZ, arquivo), 'utf8'), extensao);
      for (const [metrica, { padrao, extensoes }] of Object.entries(METRICAS)) {
        if (!extensoes.has(extensao)) continue;
        const n = (texto.match(padrao) || []).length;
        if (n > 0) contagem[metrica][arquivo] = n;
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
const atual = contar();

if (process.argv.includes('--atualizar')) {
  writeFileSync(ORCAMENTO, `${JSON.stringify(atual, null, 2)}\n`);
  for (const [metrica, porArquivo] of Object.entries(atual)) {
    console.log(`orçamento regravado: ${soma(porArquivo)} ${metrica} em ${Object.keys(porArquivo).length} arquivos`);
  }
  process.exit(0);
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
if (reprovou) process.exit(1);
