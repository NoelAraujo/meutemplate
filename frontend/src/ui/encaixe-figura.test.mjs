import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encaixarFigura, posicionarFigura } from './encaixe-figura.mts';

const doc = () => [
  { id: 'a', tipo: 'paragrafo', dados: { texto: 'a' } },
  { id: 'f', tipo: 'figura', dados: { imagem: 'x.jpg', posicaoEditorial: 'faixa', quadro: 'q1', quadroPeso: '2' } },
  { id: 'b', tipo: 'paragrafo', dados: { texto: 'b' } },
  { id: 'c', tipo: 'paragrafo', dados: { texto: 'c', posicaoEditorial: 'faixa', quadro: 'q2' } },
  { id: 'g', tipo: 'figura', dados: { imagem: 'y.jpg' } },
];
const ids = (blocos) => blocos.map((b) => b.id).join('');
const dados = (blocos, id) => blocos.find((b) => b.id === id).dados;

test('soltar no lado do parágrafo move a foto, sai do quadro e contorna', () => {
  const r = encaixarFigura(doc(), 'f', { tipo: 'direita', alvoId: 'b' });
  assert.equal(ids(r), 'afbcg');
  assert.deepEqual(dados(r, 'f'), { imagem: 'x.jpg', figuraPosicao: 'direita' });
});

test('soltar entre parágrafos deixa a foto no texto', () => {
  const r = encaixarFigura(doc(), 'f', { tipo: 'texto', alvoId: 'b', lado: 'depois' });
  assert.equal(ids(r), 'abfcg');
  assert.deepEqual(dados(r, 'f'), { imagem: 'x.jpg' });
});

test('soltar dentro de um quadro põe a foto nele', () => {
  const r = encaixarFigura(doc(), 'g', { tipo: 'texto', alvoId: 'c', lado: 'depois' });
  assert.equal(dados(r, 'g').quadro, 'q2');
  assert.equal(dados(r, 'g').posicaoEditorial, 'faixa');
});

test('soltar ao pé da página cria um quadro novo', () => {
  const r = encaixarFigura(doc(), 'g', { tipo: 'quadro', alvoId: 'a' });
  assert.equal(ids(r), 'agfbc');
  assert.deepEqual(dados(r, 'g'), { imagem: 'y.jpg', posicaoEditorial: 'faixa', quadro: 'quadro-g' });
});

test('soltar ao lado de outra foto forma uma fileira', () => {
  const blocos = [...doc(), { id: 'h', tipo: 'figura', dados: { imagem: 'z.jpg' } }];
  const r = encaixarFigura(blocos, 'h', { tipo: 'fileira', alvoId: 'g', lado: 'antes' });
  assert.equal(ids(r), 'afbchg');
  assert.equal(dados(r, 'h').galeria, 'fileira-g');
  assert.equal(dados(r, 'g').galeria, 'fileira-g');
});

test('a barra troca só a posição, e nada muda devolve null', () => {
  const r = posicionarFigura(doc(), 'f', 'larga');
  assert.equal(ids(r), 'afbcg');
  assert.deepEqual(dados(r, 'f'), { imagem: 'x.jpg', figuraPosicao: 'larga' });
  assert.equal(posicionarFigura(doc(), 'g', 'texto'), null);
  assert.equal(encaixarFigura(doc(), 'g', { tipo: 'texto', alvoId: 'c', lado: 'depois' }) === null, false);
  assert.equal(encaixarFigura(doc(), 'g', { tipo: 'texto', alvoId: 'g', lado: 'antes' }), null);
});

test('o documento original não é alterado', () => {
  const blocos = doc();
  const antes = JSON.stringify(blocos);
  encaixarFigura(blocos, 'f', { tipo: 'esquerda', alvoId: 'b' });
  assert.equal(JSON.stringify(blocos), antes);
});
