// Testes PUROS dos formulários de referência (sem DOM).
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  TIPOS_REFERENCIA, modoDaReferencia, entradaDaReferencia, camposDaReferencia,
  bibtexDoFormulario, pendenciasReferencia,
} from './referencia-controles.mts';

const bloco = (dados, id = 'ref-1') => ({ id, dados });
const tipo = (id) => TIPOS_REFERENCIA.find((t) => t.id === id);

test('entradaDaReferencia lê o BibTeX colado', () => {
  const entrada = entradaDaReferencia(bloco({
    bibtex: '@book{silva2026,\n  author = {SILVA, Ana},\n  title = {Livro}\n}',
  }));
  assert.equal(entrada.tipo, 'book');
  assert.equal(entrada.chave, 'silva2026');
  assert.equal(entrada.campos.author, 'SILVA, Ana');
});

test('entradaDaReferencia cai no legado e usa o id quando falta a chave', () => {
  const entrada = entradaDaReferencia(bloco(
    { autor: 'SILVA, Ana', titulo: 'Livro', ano: '2026' }, 'ref-9',
  ));
  assert.equal(entrada.tipo, 'misc');
  assert.equal(entrada.chave, 'ref-9');
  assert.equal(entrada.campos.title, 'Livro');
});

test('modoDaReferencia prioriza o modo escolhido e ignora valor desconhecido', () => {
  assert.equal(modoDaReferencia(bloco({ bibtex: '@book{x, title={T}}' })), 'bibtex');
  assert.equal(modoDaReferencia(bloco({ modoReferencia: 'tese' })), 'tese');
  assert.equal(modoDaReferencia(bloco({ modoReferencia: 'inexistente', titulo: 'T' })), 'bibtex');
  assert.equal(modoDaReferencia(bloco({})), 'livro');
});

test('camposDaReferencia acrescenta os campos online e a nota final', () => {
  const campos = camposDaReferencia(tipo('livro'));
  assert.equal(campos.at(-1).key, 'note');
  assert.equal(campos.find((c) => c.key === 'url').obrigatorio, false);
  const doSite = camposDaReferencia(tipo('site'));
  assert.equal(doSite.find((c) => c.key === 'url').obrigatorio, true);
  assert.equal(doSite.find((c) => c.key === 'urldate').obrigatorio, true);
});

test('bibtexDoFormulario preserva campos importados e remove o alias vencido', () => {
  const saida = bibtexDoFormulario({
    entrada: { tipo: 'book', chave: 'x', campos: { author: 'SILVA, Ana', title: 'Antigo', year: '2020' } },
    tipo: tipo('livro'),
    valores: { chave: 'silva2026', title: 'Livro novo', date: '2026-01-02' },
  });
  assert.match(saida, /^@book\{silva2026,/);
  assert.ok(saida.includes('author = {SILVA, Ana}'));
  assert.ok(saida.includes('title = {Livro novo}'));
  assert.ok(saida.includes('date = {2026-01-02}'));
  assert.ok(!saida.includes('year ='));
});

test('bibtexDoFormulario envolve autoria institucional e recusa chave inválida', () => {
  const institucional = bibtexDoFormulario({
    entrada: { tipo: 'misc', chave: 'y', campos: {} },
    tipo: tipo('site'),
    valores: { chave: 'instituto2026', author: 'Instituto Nacional; Setor Sul' },
    institucional: true,
  });
  assert.ok(institucional.includes('author = {{Instituto Nacional} and {Setor Sul}}'));
  assert.equal(bibtexDoFormulario({
    entrada: { tipo: 'book', chave: 'x', campos: {} },
    tipo: tipo('livro'),
    valores: { chave: 'chave com espaço' },
  }), null);
});

test('pendenciasReferencia lista os campos obrigatórios que faltam', () => {
  const pendente = pendenciasReferencia({ tipo: tipo('livro'), valores: {} });
  assert.match(pendente, /^Falta revisar:/);
  for (const label of ['Chave', 'Título', 'Local de publicação', 'Editora', 'Ano de publicação']) {
    assert.ok(pendente.includes(label), `esperava ${label}`);
  }
  assert.equal(pendenciasReferencia({
    tipo: tipo('livro'),
    valores: { chave: 'silva2026', title: 'T', address: 'SP', publisher: 'Ed', year: '2026' },
  }), 'Campos necessários preenchidos.');
});

test('pendenciasReferencia cobra data de acesso, URL válida e chave única', () => {
  const site = pendenciasReferencia({
    tipo: tipo('site'),
    valores: { chave: 'exemplo2026', title: 'T', date: '2026-01-01', url: 'https://exemplo.org' },
  });
  assert.match(site, /Data de acesso/);
  assert.match(pendenciasReferencia({
    tipo: tipo('site'),
    valores: { chave: 'exemplo2026', title: 'T', date: '2026-01-01', url: 'exemplo.org', urldate: '2026-01-02' },
  }), /URL válida/);
  assert.match(pendenciasReferencia({
    tipo: tipo('livro'),
    valores: { chave: 'silva2026', title: 'T', address: 'SP', publisher: 'Ed', year: '2026' },
    chaves: ['silva2026'],
  }), /Chave única/);
});
