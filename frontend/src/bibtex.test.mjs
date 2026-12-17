import test from 'node:test';
import assert from 'node:assert/strict';
import { analisarBibTeX, dadosDaEntradaBibTeX, detalhesABNTBibTeX, nomesDoBibTeX } from './bibtex.mts';

test('reconhece chave e campos BibTeX com chaves aninhadas e aspas', () => {
  const entrada = analisarBibTeX(`@article{silva-paralelo,
    author = {Ana Maria de Souza and John Smith},
    title = {Uma {GPU} em ação},
    year = "2024",
    journal = {Revista de Computação},
    volume = {12}, number = {2}, pages = {10--28}
  }`);
  assert.equal(entrada.chave, 'silva-paralelo');
  assert.equal(entrada.tipo, 'article');
  assert.equal(entrada.campos.title, 'Uma {GPU} em ação');
  const dados = dadosDaEntradaBibTeX(entrada);
  assert.equal(dados.autor, 'de Souza, Ana Maria; Smith, John');
  assert.equal(dados.ano, '2024');
  assert.equal(dados.titulo, 'Uma {GPU} em ação');
  assert.match(dados.detalhes, /Revista de Computação/);
  assert.match(dados.detalhes, /p\. 10–28/);
  assert.match(dados.detalhes, /2024/);
});

test('deixa uma entrada incompleta sem resultado para a chave não ser inventada', () => {
  assert.equal(analisarBibTeX('@book{minha-chave, title = {sem fechar'), null);
  assert.equal(analisarBibTeX('texto sem entrada'), null);
});

test('monta dados editoriais de livro para a referência ABNT', () => {
  assert.equal(detalhesABNTBibTeX({ tipo: 'book', campos: {
    edition: '2', address: 'São Paulo', publisher: 'Editora Exemplo',
    year: '2026',
  } }), '2 ed. São Paulo: Editora Exemplo. 2026');
});

test('autoria institucional com "and" no nome é UM autor (as chaves protegem)', () => {
  assert.deepEqual(nomesDoBibTeX('{National Aeronautics and Space Administration}'),
    ['{National Aeronautics and Space Administration}']);
  assert.deepEqual(nomesDoBibTeX('Silva, M. AND {Fundação A and B} and Souza, J.'),
    ['Silva, M.', '{Fundação A and B}', 'Souza, J.']);
  const entrada = analisarBibTeX('@online{nasa2024,\n  author = {{National Aeronautics and Space Administration}},\n'
    + '  title = {Blue Marble},\n  year = {2024},\n  url = {https://science.nasa.gov/},\n  urldate = {2026-10-09}\n}');
  assert.equal(dadosDaEntradaBibTeX(entrada).autor, 'National Aeronautics and Space Administration');
});

test('limparTeXDoBibTeX tira acentos TeX, proteção de maiúscula e escapes', async () => {
  const { limparTeXDoBibTeX, analisarBibTeX, dadosDaEntradaBibTeX } = await import('./bibtex.mts');
  assert.equal(limparTeXDoBibTeX("MART{\\'I}NEZ-GAVARA"), 'MARTÍNEZ-GAVARA');
  assert.equal(limparTeXDoBibTeX('{HIN2Vec}: Explore'), 'HIN2Vec: Explore');
  assert.equal(limparTeXDoBibTeX('Morgan \\& Claypool'), 'Morgan & Claypool');
  assert.equal(limparTeXDoBibTeX("MOR\\'{E}, Jorge"), 'MORÉ, Jorge');
  assert.equal(limparTeXDoBibTeX('Fran\\c{c}a'), 'França');
  const dados = dadosDaEntradaBibTeX(analisarBibTeX("@article{k, author={Napoletano, Antonio and MART{\\'I}NEZ, Rafael}, title={{GraRep}: Learning}, year={2019}}"));
  assert.equal(dados.autor, 'Napoletano, Antonio; MARTÍNEZ, Rafael');
  assert.equal(dados.titulo, '{GraRep}: Learning', 'as chaves do título ficam (o contrato de dadosDaEntrada)');
});
