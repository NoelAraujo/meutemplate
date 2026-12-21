import test from 'node:test';
import assert from 'node:assert/strict';
import { editarReferencia } from './referencia-na-folha.mts';
import { linhaDaReferencia } from './paginar/regras-capitulos.mts';
import { bibtexDe } from './bibliografia.ts';

const bibtex = '@book{silva,\n  author = {Ana Silva}, title = "Grafos e redes",\n  year = 2020, publisher = {Grafos}, doi = {10.123/teste}\n}';
const ref = { bibtex };
for (const estilo of ['autor-data', 'numerico', 'numerico-abnt', 'numerico-colchetes']) {
  test('a edição do título preserva chave, campos repetidos e formatação em ' + estilo, () => {
    const texto = linhaDaReferencia(ref, 3, estilo);
    const ficha = editarReferencia(ref, texto.replace('Grafos e redes', 'Nós e conexões'), 3, estilo);
    assert.equal(ficha.bibtex, bibtex.replace('Grafos e redes', 'Nós e conexões'));
    assert.equal(ficha.titulo, 'Nós e conexões');
    assert.ok(bibtexDe([ficha]).includes(ficha.bibtex));
    assert.equal(editarReferencia(ficha, linhaDaReferencia(ficha, 3, estilo), 3, estilo), 'igual');
  });
}
test('a autoria formatada e o ano voltam aos campos da citação', () => {
  const texto = linhaDaReferencia(ref, 1, 'autor-data');
  const a = editarReferencia(ref, texto.replace('SILVA', 'Souza'), 1, 'autor-data');
  assert.equal(a.autor, 'Souza, Ana');
  const b = editarReferencia(a, linhaDaReferencia(a, 1, 'autor-data').replace('2020', '2022'), 1, 'autor-data');
  assert.equal(b.ano, '2022');
  assert.equal(b.bibtex, bibtex.replace('Silva', 'Souza').replace('2020', '2022'));
});
test('não atribui numeração e alterações ambíguas a um campo arbitrário', () => {
  const texto = linhaDaReferencia(ref, 2, 'numerico-colchetes');
  assert.equal(editarReferencia(ref, texto.replace('[2]', '[4]'), 2, 'numerico-colchetes'), null);
  assert.equal(editarReferencia(ref, 'Outro texto.', 2, 'numerico-colchetes'), null);
});
