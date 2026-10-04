#!/usr/bin/env node
// Remove diretivas @ts-expect-error que o tsc reporta como não usadas (TS2578).
// Se a linha tem código antes do comentário, remove só o trecho do comentário.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = new URL('..', import.meta.url).pathname;
let out = '';
try {
  out = execSync(`${join(RAIZ, 'node_modules/.bin/tsc')} -p ${join(RAIZ, 'tsconfig.json')} --noEmit 2>&1 || true`, { encoding: 'utf8' });
} catch (e) { out = e.stdout || ''; }

const porArquivo = new Map();
for (const m of out.matchAll(/^(.+?)\((\d+),(\d+)\): error TS2578/gm)) {
  const [, arq, linha] = m;
  if (!porArquivo.has(arq)) porArquivo.set(arq, []);
  porArquivo.get(arq).push(Number(linha));
}

let removidas = 0;
for (const [arq, linhas] of porArquivo) {
  const cam = join(RAIZ, arq);
  const src = readFileSync(cam, 'utf8').split('\n');
  const apagar = new Set();
  for (const n of linhas) {
    const l = src[n - 1];
    const i = l.indexOf('// @ts-expect-error');
    if (i < 0) continue;
    if (l.slice(0, i).trim() === '') apagar.add(n - 1);
    else src[n - 1] = l.slice(0, i).trimEnd();
    removidas++;
  }
  writeFileSync(cam, src.filter((_, i) => !apagar.has(i)).join('\n'));
}
console.log(`diretivas removidas: ${removidas} em ${porArquivo.size} arquivo(s)`);
