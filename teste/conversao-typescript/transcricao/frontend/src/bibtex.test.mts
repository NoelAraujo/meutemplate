import test from 'node:test';
import assert from 'node:assert/strict';
import { analisarBibTeX, dadosDaEntradaBibTeX, detalhesABNTBibTeX } from './bibtex.mts';

test('reconhece chave e campos BibTeX com chaves aninhadas e aspas', () => {
  const entrada = analisarBibTeX(`@article{silva-paralelo,
    author = {Ana Maria de Souza and John Smith},
    title = {Uma {GPU} em ação},
    year = "2024",
    journal = {Revista de Computação},
    volume = {12}, number = {2}, pages = {10--28}
  }`);
  assert.equal(entrada!.chave, 'silva-paralelo');
  assert.equal(entrada!.tipo, 'article');
  assert.equal(entrada!.campos.title, 'Uma {GPU} em ação');
  const dados = dadosDaEntradaBibTeX(entrada!);
  assert.equal(dados!.autor, 'de Souza, Ana Maria; Smith, John');
  assert.equal(dados!.ano, '2024');
  assert.equal(dados!.titulo, 'Uma {GPU} em ação');
  assert.match(dados!.detalhes, /Revista de Computação/);
  assert.match(dados!.detalhes, /p\. 10–28/);
  assert.match(dados!.detalhes, /2024/);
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
