import test from 'node:test';
import assert from 'node:assert/strict';

const {
  contextoNoCursor, itensDosBlocos, itensNoTexto, unirCatalogo, opcoesDoContexto,
} = await import('./latex-completar.mts');

test('o cursor numa citação, etiqueta ou comando acha o filtro', () => {
  const texto = 'Veja \\cite{silva, cos} e \\ref{fig:arr} % \\cite{oculto}\n\\beg';
  assert.deepEqual(contextoNoCursor(texto, texto.indexOf('cos') + 3), {
    tipo: 'citacao', inicio: texto.indexOf('cos'), filtro: 'cos',
  });
  assert.deepEqual(contextoNoCursor(texto, texto.indexOf('fig:arr') + 7), {
    tipo: 'etiqueta', inicio: texto.indexOf('fig:arr'), filtro: 'fig:arr',
  });
  assert.equal(contextoNoCursor(texto, texto.indexOf('%') + 12), null);
  assert.deepEqual(contextoNoCursor(texto, texto.length), {
    tipo: 'comando', inicio: texto.lastIndexOf('\\'), filtro: 'beg',
  });
  assert.equal(contextoNoCursor('fim\\\\', 5), null);
});

test('as opções saem dos itens do documento e do arquivo', () => {
  const blocos = [
    { tipo: 'referencia', dados: { chave: 'costa', autor: 'Costa', ano: '2020', titulo: 'Antenas' } },
    { tipo: 'referencia', dados: { chave: 'silva', autor: 'Silva', titulo: 'Radar' } },
    { tipo: 'figura', dados: { etiqueta: 'fig:arranjo' } },
  ];
  const catalogo = unirCatalogo(itensDosBlocos(blocos), itensNoTexto('\\label{eq:af}\n@book{knuth,'));
  const cite = opcoesDoContexto({ tipo: 'citacao', inicio: 0, filtro: 'co' }, catalogo);
  assert.equal(cite[0].inserir, 'costa');
  assert.match(cite[0].detalhe, /Costa/);
  assert.equal(cite.some((op) => op.inserir === 'knuth'), false);
  const todas = opcoesDoContexto({ tipo: 'citacao', inicio: 0, filtro: '' }, catalogo);
  assert.equal(todas.some((op) => op.inserir === 'knuth'), true);
  const etiqueta = opcoesDoContexto({ tipo: 'etiqueta', inicio: 0, filtro: 'eq' }, catalogo);
  assert.deepEqual(etiqueta.map((op) => op.inserir), ['eq:af']);
  const comando = opcoesDoContexto({ tipo: 'comando', inicio: 0, filtro: 'beg' }, catalogo);
  assert.equal(comando[0].inserir, '\\begin{}\n\\end{}');
  assert.equal(comando[0].cursor, 7);
  const ambiente = opcoesDoContexto({ tipo: 'ambiente', inicio: 0, filtro: 'item' }, catalogo);
  assert.equal(ambiente[0].inserir, 'itemize');
});
