// filepath: web/src/perfis/pagina-limpa.test.mjs
// Os dois templates simples ("Página limpa · 1 coluna" e "· 2 colunas"): folha
// A4 em branco, sem nada obrigatório, com composição de uma ou de duas colunas
// IGUAIS. O teste cobre o contrato que liga catálogo, CSS e pacote LaTeX — é o
// que faz o cartão do seletor, a folha e o `.tex` falarem a mesma língua.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { catalogoPadrao, resolverPerfil } from './documento.mts';
import { pacoteDoPerfil, perfisComPacote } from './exportacao-latex.mts';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const CSS = readFileSync(path.join(RAIZ, 'frontend/css/pagina-limpa.css'), 'utf8');

const perfil = (id) => catalogoPadrao.find((item) => item.id === id);

test('os dois templates existem no grupo Autoral, com as composições certas', () => {
  const uma = perfil('pagina-limpa');
  const duas = perfil('pagina-duas-colunas');
  assert.ok(uma && duas);
  assert.equal(uma.grupo, 'Autoral');
  assert.equal(duas.grupo, 'Autoral');
  assert.equal(uma.composicao, 'uma-coluna');
  assert.equal(duas.composicao, 'duas-colunas');
  assert.deepEqual([...uma.css], ['css/academico.css', 'css/pagina-limpa.css']);
  assert.deepEqual([...duas.css], ['css/academico.css', 'css/pagina-limpa.css']);
  // Só a folha de DUAS colunas deixa o autor escolher a coluna de qualquer bloco.
  assert.equal(uma.colunasLivres, false);
  assert.equal(duas.colunasLivres, true);
  for (const item of [uma, duas]) {
    for (const css of item.css) assert.ok(existsSync(path.join(RAIZ, 'frontend', css)), `${item.id}: falta ${css}`);
  }
});

test('o CSS da folha limpa define a geometria A4 e as duas colunas iguais', () => {
  // A4 com 25 mm de margem: 210 - 50 = 160 mm de mancha; 297 - 50 = 247 mm.
  for (const [nome, valor] of [
    ['--papel-w', '210mm'], ['--papel-h', '297mm'],
    ['--mancha-w', '160mm'], ['--mancha-h', '247mm'],
    ['--m-topo', '25mm'], ['--m-lat', '25mm'],
  ]) {
    assert.match(CSS, new RegExp(`${nome}:\\s*${valor};`, 'u'), `${nome} = ${valor}`);
  }
  // Uma coluna: a mancha inteira. Duas: 76 + 8 + 76 = 160 mm.
  assert.match(CSS, /\[data-composicao="uma-coluna"\] \{\s*--gutter: 0mm;\s*--col-nota: 0mm;\s*--col-texto: 160mm;/u);
  assert.match(CSS, /\[data-composicao="duas-colunas"\] \{\s*--gutter: 8mm;\s*--col-nota: 76mm;\s*--col-texto: 76mm;/u);
  // O Artbook também é `duas-colunas`, e esta folha fica carregada depois de uma
  // troca de template: regra sem o id do perfil deformaria o livro.
  assert.doesNotMatch(CSS, /html\[data-composicao/u);
  // Sem cor de marca e sem a régua do fólio do livro.
  assert.match(CSS, /--mustard: #111;/u);
  assert.match(CSS, /\.folio \.regua \{ display: none; \}/u);
});

test('cada template tem pacote LaTeX com o adaptador dele', () => {
  assert.ok(perfisComPacote().includes('pagina-limpa'));
  assert.ok(perfisComPacote().includes('pagina-duas-colunas'));
  const uma = pacoteDoPerfil('pagina-limpa');
  const duas = pacoteDoPerfil('pagina-duas-colunas');
  assert.equal(uma.classe, 'article');
  assert.equal(duas.classe, 'article');
  assert.deepEqual([...uma.opcoes], ['11pt', 'a4paper']);
  assert.deepEqual([...uma.adaptadores], ['meutemplate-limpo']);
  assert.deepEqual([...duas.adaptadores], ['meutemplate-limpo-duas-colunas']);
  // A de duas colunas precisa do paracol; as duas, do abntex2cite do adaptador.
  assert.ok(duas.dependencias.includes('paracol'));
  assert.equal(uma.citacao, 'adaptador');
  assert.equal(uma.aproximado, false);
  for (const adaptador of [...uma.adaptadores, ...duas.adaptadores]) {
    assert.ok(existsSync(path.join(RAIZ, 'referencia/adaptadores', `${adaptador}.sty`)), `falta ${adaptador}.sty`);
  }
});

test('o adaptador de duas colunas troca a grade por paracol com o texto à esquerda', () => {
  const fonte = readFileSync(path.join(RAIZ, 'referencia/adaptadores/meutemplate-limpo-duas-colunas.sty'), 'utf8');
  assert.match(fonte, /\\RequirePackage\{paracol\}/u);
  assert.match(fonte, /\\renewcommand\{\\gridstart\}\{\\begin\{paracol\}\{2\}\\switchcolumn\}/u);
  assert.match(fonte, /\\renewcommand\{\\gridmid\}\{\\switchcolumn\}/u);
  assert.match(fonte, /\\renewcommand\{\\gridend\}\{\\end\{paracol\}\}/u);
  // A ordem importa: o gerador emite a coluna de NOTAS primeiro. Sem o
  // `\switchcolumn` no `\gridstart`, o texto sairia à direita no PDF.
  assert.match(fonte, /setcolumnwidth\{76mm\/8mm,76mm\}/u);
});

test('a página limpa não é um template acadêmico: não tem pré-textuais nem regras ABNT', () => {
  // O teste do seletor garante o cartão; aqui o que importa é que o perfil não
  // puxe CSS de instituição nem blocos pré-textuais obrigatórios.
  for (const id of ['pagina-limpa', 'pagina-duas-colunas']) {
    const item = resolverPerfil(catalogoPadrao, { id, versao: 1 });
    assert.ok(item);
    assert.ok(!item.css.some((css) => /tg-ita|tcc-unip|tese-|usp|fapesp/u.test(css)), id);
  }
});
