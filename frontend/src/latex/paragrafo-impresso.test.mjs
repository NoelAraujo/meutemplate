import test from 'node:test';
import assert from 'node:assert/strict';
import { paragrafosEditados } from './paragrafo-impresso.mts';

let n = 0;
const linha = (x, y, width, texto, extra = {}) => ({ id: `l${n += 1}`, texto, pos: { pagina: 10, x, y, width, size: 9.963, ...extra } });
/** A página da Introdução do livro do Tufte, com a geometria do PDF. */
const pagina = () => {
  n = 0;
  return [
    linha(72, 163.656, 105.6, 'Introduction', { size: 20.663 }),
    linha(83.955, 222.944, 278.3, 'Esse livro é uma coisa diferente', { original: 'This sample book' }),
    linha(362.291, 219.328, 3.5, '1', { size: 7.97 }),
    linha(406.745, 220.051, 2.2, '1', { size: 4.981 }),
    linha(410.753, 222.944, 124, 'Edward R. Tufte.', { size: 7.97 }),
    linha(406.745, 232.907, 127, 'of Quantitative', { size: 7.97 }),
    linha(72, 236.892, 78.5, 'and the use of the'), linha(153.016, 236.892, 59.8, 'tufte-book'), linha(215.283, 236.892, 144, 'and document'),
    linha(72, 250.839, 32.2, 'classes.'),
    ...[500, 520].map((y) => ({ ...linha(72, y, 457, 'largura total'), pos: { pagina: 2, x: 72, y, width: 457, size: 9.963 } })),
    ...Array.from({ length: 6 }, (_, i) => ({ ...linha(72, 240.41 + i * 13.948, 307.6, 'corpo'), pos: { pagina: 14, x: 72, y: 240.41 + i * 13.948, width: 307.6, size: 9.963 } })),
  ];
};

test('a linha editada traz o parágrafo inteiro e quebra na largura da coluna', () => {
  const [p, ...resto] = paragrafosEditados(pagina());
  assert.equal(resto.length, 0);
  assert.deepEqual(p.partes.map(({ id, espaco }) => id + (espaco ? '+' : '')), ['l2', 'l3', 'l7+', 'l8+', 'l9+', 'l10+']);
  assert.equal(p.alinhamento, 'left');
  assert.equal(p.x, 72);
  assert.ok(Math.abs(p.recuo - 11.955) < 0.01 && Math.abs(p.largura - 307.6) < 0.01, JSON.stringify(p));
  assert.equal(p.linhas, 3);
  assert.ok(Math.abs(p.partes[1].sobe - 3.6) < 0.1);
});

test('título centralizado continua no centro e o resto da página não muda', () => {
  n = 0;
  const posta = (x, y, w, t, e) => linha(x, y, w, t, { size: 23.91, ...e });
  const [p] = paragrafosEditados([posta(204, 300, 46.8, 'Part I'), posta(153.582, 340, 147.67, 'The Primeira Part', { original: 'The First Part' })]);
  assert.equal(p.alinhamento, 'center');
  assert.ok(Math.abs(p.x + p.largura / 2 - 227.4) < 0.1);
  assert.deepEqual(paragrafosEditados([posta(204, 300, 46.8, 'Part I')]), []);
});

test('com os dados do compilador, parágrafo, caixa e entrelinha não são deduzidos', () => {
  n = 0;
  const posta = (x, y, w, texto, fila, caixa, extra) => linha(x, y, w, texto, { par: 7, fila, caixa, ...extra });
  const A = [72, 300, 'j', 12];
  const B = [310, 540, 'j', 12];
  const paginas = [posta(87, 700, 213, 'Texto novo', 1, A, { original: 'Texto' }), posta(72, 712, 228, 'demons', 2, A, { hifen: true }), posta(310, 100, 60, 'tração.', 3, B)];
  const [p, ...resto] = paragrafosEditados(paginas);
  assert.equal(resto.length, 0, 'o pedaço na outra coluna fica onde está');
  assert.deepEqual([p.x, p.largura, p.recuo, p.entrelinha, p.linhas, p.alinhamento], [72, 228, 15, 12, 2, 'justify']);
  const junto = paragrafosEditados([paginas[0], paginas[1], posta(72, 724, 60, 'tração.', 3, A)])[0];
  assert.deepEqual(junto.partes.map(({ espaco }) => espaco), [false, true, false]);
});
