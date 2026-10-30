import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contarTexto, semComentarios } from './verificar-css.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const TS = join(RAIZ, 'frontend/node_modules');

test('CSS comment masker ignores comments but preserves strings, URLs and declarations', () => {
  const css = String.raw`.x{content:"/* !important */";background:url("https://host/a//b");color:red!important} /* :global( */`;
  const normalizado = semComentarios(css, '.css');
  assert.match(normalizado, /content:"\/\* !important \*\//);
  assert.match(normalizado, /https:\/\/host\/a\/\/b/);
  assert.deepEqual(contarTexto(css, '.css'), { '!important': 2, ':global(': 0 });
});

test('AST comments leave JS URL, regex, template, interpolation and CSS string literals intact', () => {
  const js = [
    'const url = "https://host/a//b";',
    String.raw`const rx = /\/\/ !important|\/\* :global\(/;`,
    'const tpl = `https://host/a//b !important :global( ${"/* !important :global("}`;',
    'const css = ".x{color:red!important}";',
    '// !important :global(',
    '/* !important :global( */',
    'const end = 1; // !important :global(',
    'export { url, rx, tpl, css, end };',
  ].join('\n');
  const normalized = semComentarios(js, '.mts');
  assert.match(normalized, /https:\/\/host\/a\/\/b/);
  assert.match(normalized, /`https:\/\/host\/a\/\/b !important :global\(/);
  assert.ok(normalized.includes('"/* !important :global("'));
  assert.match(normalized, /\.x\{color:red!important\}/);
  assert.deepEqual(contarTexto(js, '.mts'), { '!important': 4, ':global(': 0 });
});

test('Svelte and HTML remove HTML/CSS comments and JS comments only in script blocks', () => {
  const svelte = [
    '<!-- !important :global( -->',
    '<style>/* !important :global( */ .x{color:red!important} :global(.foo){color:blue}</style>',
    '<script lang="ts">',
    'const url = "https://host/a//b";',
    String.raw`const rx = /\/\/ !important/;`,
    'const tpl = `https://host/a//b !important :global( ${"/* !important :global("}`;',
    '// !important :global(',
    'const end = 1; /* !important :global( */',
    '</script>',
  ].join('\n');
  assert.deepEqual(contarTexto(svelte, '.svelte'), { '!important': 4, ':global(': 3 });
  assert.ok(semComentarios(svelte, '.svelte').includes('"/* !important :global("'));
  const html = '<!-- !important --><style>/* !important */.x{color:red!important}</style>'
    + '<script>const url="https://host/a//b"; // !important\n</script>';
  assert.deepEqual(contarTexto(html, '.html'), { '!important': 1, ':global(': 0 });
});

test('comment-insertion invariant holds over 256 valid Svelte source variants', () => {
  const markers = [
    '<!-- !important :global( -->', '<!-- !important :global( -->',
    '/* !important :global( */', '/* !important :global( */',
    '/* !important :global( */', '// !important :global(',
    '/* !important :global( */', '/* !important :global( */',
  ];
  const expected = { '!important': 3, ':global(': 2 };
  for (let mask = 0; mask < 256; mask++) {
    const comment = (bit, place) => (mask & (1 << bit)) ? markers[bit] + place : place;
    const htmlLead = (mask & 1) ? markers[0] + '\n' : '';
    const htmlMiddle = (mask & 2) ? '\n' + markers[1] + '\n' : '\n';
    const style = `<style>${comment(2, '.x{color:red!important}')} ${comment(3, ':global(.foo){color:blue}')}</style>`;
    const interpolationComment = (mask & 64) ? '/* !important :global( */ ' : '';
    const scriptLines = [
      comment(4, 'const url = "https://host/a//b";'),
      String.raw`const rx = /\/\/ !important/;`,
      'const tpl = `https://host/a//b !important :global( ${' + interpolationComment + '"value"}`;',
      (mask & 32) ? 'const end = 1; // !important :global(' : 'const end = 1;',
      comment(7, 'export { url, rx, tpl, end };'),
    ];
    const trailingScriptComment = (mask & 16) ? `${markers[4]}\n` : '';
    const source = `${htmlLead}${style}${htmlMiddle}<script lang="ts">\n${scriptLines.join('\n')}\n${trailingScriptComment}</script>`;
    assert.deepEqual(contarTexto(source, '.svelte'), expected, `mask=${mask}`);
  }
});

function criarFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'verificar-css-cli-'));
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  mkdirSync(join(dir, 'frontend/css'), { recursive: true });
  mkdirSync(join(dir, 'frontend/src'), { recursive: true });
  mkdirSync(join(dir, 'frontend/svelte/src/componentes'), { recursive: true });
  writeFileSync(join(dir, 'frontend/package.json'), '{"type":"module"}\n');
  symlinkSync(TS, join(dir, 'frontend/node_modules'), 'dir');
  copyFileSync(join(RAIZ, 'scripts/verificar-css.mjs'), join(dir, 'scripts/verificar-css.mjs'));
  writeFileSync(join(dir, 'frontend/css/artbook.css'), '.x{color:red!important}\n');
  writeFileSync(join(dir, 'frontend/svelte/src/componentes/EditorCompleto.svelte'),
    `<style>${Array.from({ length: 13 }, (_, i) => `:global(.g${i}){color:red}`).join('\n')}</style>\n`);
  const budget = {
    '!important': { 'frontend/css/artbook.css': 1 },
    ':global(': { 'frontend/svelte/src/componentes/EditorCompleto.svelte': 13 },
  };
  writeFileSync(join(dir, 'scripts/css-orcamento.json'), `${JSON.stringify(budget, null, 2)}\n`);
  writeFileSync(join(dir, 'frontend/css/comment-probe.css'), '/* !important :global( */\n.x{color:red}\n');
  writeFileSync(join(dir, 'frontend/svelte/src/CommentProbe.svelte'),
    '<!-- !important :global( --><style>/* !important :global( */</style>'
    + '<script>// !important :global(\nconst x=1; // !important :global(\n</script>');
  writeFileSync(join(dir, 'frontend/src/comment-probe.mts'), '// !important\nconst x=1; // !important\n');
  return dir;
}

function executarCli(dir) {
  return spawnSync('node', [join(dir, 'scripts/verificar-css.mjs')], {
    cwd: dir, encoding: 'utf8',
  });
}

test('CLI fixture budget final 1/13 aceita baseline e comentários em todas as fontes', (t) => {
  const dir = criarFixture();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const result = executarCli(dir);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /1 !important em 1 arquivos/);
  assert.match(result.stdout, /13 :global\( em 1 arquivos/);
});

test('CLI rejeita important excedente e arquivo novo sem orçamento', (t) => {
  const dir = criarFixture();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'frontend/css/artbook.css'), '.x{color:red!important}.y{color:blue!important}\n');
  writeFileSync(join(dir, 'frontend/css/new.css'), '.new{color:red!important}\n');
  const result = executarCli(dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /frontend\/css\/artbook\.css: 2 !important \(orçamento 1\)/);
  assert.match(result.stderr, /frontend\/css\/new\.css: 1 !important \(orçamento 0\)/);
});

test('CLI rejeita :global excedente e arquivo Svelte novo sem orçamento', (t) => {
  const dir = criarFixture();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const fonte = join(dir, 'frontend/svelte/src/componentes/EditorCompleto.svelte');
  writeFileSync(fonte, readFileSync(fonte, 'utf8').replace('</style>', ':global(.extra){color:blue}</style>'));
  writeFileSync(join(dir, 'frontend/svelte/src/New.svelte'), '<style>:global(.new){color:red}</style>\n');
  const result = executarCli(dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /EditorCompleto\.svelte: 14 :global\( \(orçamento 13\)/);
  assert.match(result.stderr, /frontend\/svelte\/src\/New\.svelte: 1 :global\( \(orçamento 0\)/);
});

test('CLI ignora comentário JS inline sem esconder strings reais', (t) => {
  const dir = criarFixture();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'frontend/src/comment-probe.mts'), [
    '// !important',
    'const url = "https://host/a//b"; // !important',
    String.raw`const rx = /\/\/ hello/;`,
    'const css = ".x{color:red}";',
  ].join('\n'));
  const result = executarCli(dir);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /1 !important em 1 arquivos/);
});
