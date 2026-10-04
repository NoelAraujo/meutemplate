// filepath: web/src/ui/midia.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { indiceInsercao, criarDadosFigura, acharArquivoImagem } from './midia.ts';

test('indiceInsercao com lista vazia retorna 0', () => {
  assert.equal(indiceInsercao([], 'qualquer'), 0);
  assert.equal(indiceInsercao(null, null), 0);
});

test('indiceInsercao sem selecaoId retorna o final da lista', () => {
  const blocks = [{ id: 'b1' }, { id: 'b2' }];
  assert.equal(indiceInsercao(blocks, null), 2);
  assert.equal(indiceInsercao(blocks, ''), 2);
});

test('indiceInsercao com bloco selecionado insere logo após ele', () => {
  const blocks = [{ id: 'b1' }, { id: 'b2' }, { id: 'b3' }];
  assert.equal(indiceInsercao(blocks, 'b1'), 1);
  assert.equal(indiceInsercao(blocks, 'b2'), 2);
  assert.equal(indiceInsercao(blocks, 'b3'), 3);
});

test('indiceInsercao com id inexistente insere no fim', () => {
  const blocks = [{ id: 'b1' }, { id: 'b2' }];
  assert.equal(indiceInsercao(blocks, 'nao-existe'), 2);
});

test('criarDadosFigura monta objeto válido com caminho e legenda', () => {
  const dados = criarDadosFigura('imagens/abc.png', 'Minha foto');
  assert.deepEqual(dados, {
    imagem: 'imagens/abc.png',
    legenda: 'Minha foto',
    credito: 'Autoria Própria',
    etiqueta: '',
  });
});

test('acharArquivoImagem detecta Blob de imagem', () => {
  const fakeImage = { type: 'image/png' };
  const fakeText = { type: 'text/plain' };
  assert.equal(acharArquivoImagem([fakeText, fakeImage]), fakeImage);
  assert.equal(acharArquivoImagem([fakeText]), null);
  assert.equal(acharArquivoImagem([]), null);
});
