import test from 'node:test';
import assert from 'node:assert/strict';
import { dividirLinhasTabela, LINHAS_SEM_MEDIDA } from './pretextuais-tabela-paginas.mts';

const base = { classesArtigo: 'lista', classeTabela: 'tabela', htmlTitulo: '<h1>T</h1>' };

test('tabela pré-textual: sem linhas dá uma folha vazia; cabendo tudo, uma folha', () => {
  assert.deepEqual(dividirLinhasTabela({ ...base, linhas: [] }), [[]]);
  assert.equal(dividirLinhasTabela({ ...base, linhas: ['<tr></tr>', '<tr></tr>'] }).length, 1);
});

test('tabela pré-textual: o excedente segue para a folha seguinte, sem perder linhas', () => {
  const linhas = Array.from({ length: LINHAS_SEM_MEDIDA * 2 + 3 }, (_, i) => `<tr>${i}</tr>`);
  const grupos = dividirLinhasTabela({ ...base, linhas });
  assert.equal(grupos.length, 3);
  assert.deepEqual(grupos.flat(), linhas);
  assert.ok(grupos.every((g) => g.length <= LINHAS_SEM_MEDIDA));
});
