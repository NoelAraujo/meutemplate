import test from 'node:test';
import assert from 'node:assert/strict';
import { acompanharTexto, pecasDoBloco, pedacosDoBloco, reunirParagrafos, trocarPecas } from './paragrafo-impresso.mts';

let n = 0;
const linha = (x, y, width, texto, fila, extra = {}) => ({ id: `l${n += 1}`, tipo: 'paragrafo',
  dados: { texto, posLatex: { pagina: 10, x, y, width, size: 9.963, par: 7, fila, caixa: [72, 300, 'j', 12], ...extra } } });
/** Um parágrafo em três linhas, com expoente, itálico no meio da linha e palavra partida. */
const paragrafo = () => {
  n = 0;
  return [
    linha(72, 60, 50, 'Título', 1, { par: 6 }),
    linha(87, 100, 100, 'The classes', 2), linha(187, 96, 4, '1', 2, { size: 6 }), linha(195, 100, 40, 'emulate', 2, { italico: true }),
    linha(72, 112, 228, 'settings are in', 3, { hifen: true }),
    linha(72, 124, 60, 'sufficient.', 4),
  ];
};
const editar = (bloco, depois) => ({ ...bloco, dados: { ...bloco.dados, texto: depois, posLatex: acompanharTexto(bloco.dados.posLatex, bloco.dados.texto, depois) } });
const textos = (bloco) => pecasDoBloco(bloco).map(({ texto }) => texto);

test('as linhas de um parágrafo viram um bloco com o texto corrido', () => {
  const [titulo, p, ...resto] = reunirParagrafos(paragrafo());
  assert.equal(resto.length, 0);
  assert.equal(titulo.dados.posLatex.pecas, undefined, 'linha sozinha fica como está');
  assert.equal(p.id, 'l2');
  assert.equal(p.dados.texto, 'The classes1 emulate settings are insufficient.');
  assert.deepEqual(textos(p), ['The classes', '1', 'emulate', 'settings are in', 'sufficient.']);
  const reunidos = [titulo, p];
  assert.equal(reunirParagrafos(reunidos), reunidos, 'reunir de novo não muda nada');
});

test('linha já editada antes de reunir continua editada', () => {
  const linhas = paragrafo();
  linhas[5].dados = { texto: 'enough.', posLatex: { ...linhas[5].dados.posLatex, original: 'sufficient.' } };
  const p = reunirParagrafos(linhas)[1];
  assert.deepEqual(pedacosDoBloco(p).map(({ corre }) => corre), [true]);
  assert.equal(pecasDoBloco(p)[4].pos.original, 'sufficient.');
});

test('cada trecho impresso acompanha a edição do parágrafo', () => {
  const p = reunirParagrafos(paragrafo())[1];
  const trocar = (de, para) => textos(editar(p, p.dados.texto.replace(de, para)));
  assert.deepEqual(trocar('emulate', 'copy'), ['The classes', '1', 'copy', 'settings are in', 'sufficient.']);
  assert.deepEqual(trocar('are in', 'are really in'), ['The classes', '1', 'emulate', 'settings are really in', 'sufficient.']);
  assert.deepEqual(trocar('The', 'All the'), ['All the classes', '1', 'emulate', 'settings are in', 'sufficient.']);
  assert.deepEqual(trocar('emulate settings', '**emulate settings**'), ['The classes', '1', '**emulate settings**', ' are in', 'sufficient.']);
  const junto = editar(p, p.dados.texto.replace('emulate settings are in', 'X'));
  assert.deepEqual(textos(junto), ['The classes', '1', 'X', '', 'sufficient.']);
  for (const depois of ['', 'novo', `${p.dados.texto} fim`, `No ${p.dados.texto}`]) {
    const b = editar(p, depois);
    const [pedaco] = pedacosDoBloco(b);
    assert.equal(pedaco.partes.map(({ antes, texto, depois: d }) => antes + texto + d).join(''), depois, 'nada do texto se perde');
  }
});

test('trocar um trecho pelo código mantém os outros no lugar', () => {
  const p = reunirParagrafos(paragrafo())[1];
  const vazio = { ...p, dados: { ...p.dados, ...trocarPecas(p, new Map([['l2#2', '']])) } };
  assert.equal(vazio.dados.texto, 'The classes1  settings are insufficient.');
  const cheio = trocarPecas(vazio, new Map([['l2#2', 'copy']]));
  assert.equal(cheio.texto, 'The classes1 copy settings are insufficient.');
  assert.equal(cheio.posLatex.pecas[3].original, 'settings are in');
});

test('editado, corre na caixa e com a entrelinha do compilador; intacto, fica no lugar', () => {
  const p = reunirParagrafos(paragrafo())[1];
  assert.equal(pedacosDoBloco(p)[0].corre, false);
  const [d, ...resto] = pedacosDoBloco(editar(p, p.dados.texto.replace('are', 'were')));
  assert.equal(resto.length, 0);
  assert.deepEqual([d.corre, d.x, d.largura, d.recuo, d.entrelinha, d.linhas, d.fim, d.alinhamento], [true, 72, 228, 15, 12, 3, 124, 'justify']);
  assert.equal(d.partes[1].sobe, 4);
});

test('parágrafo que muda de coluna ou de página: um bloco, dois pedaços, e só o editado corre', () => {
  n = 0;
  const B = { caixa: [310, 540, 'j', 12] };
  const [p, ...resto] = reunirParagrafos([linha(72, 700, 213, 'Texto', 1), linha(72, 712, 228, 'demons', 2, { hifen: true }),
    linha(310, 100, 60, 'tração boa.', 3, B), linha(72, 80, 60, 'Fim.', 4, { pagina: 11 })]);
  assert.equal(resto.length, 0);
  assert.equal(p.dados.texto, 'Texto demonstração boa. Fim.');
  const pedacos = pedacosDoBloco(editar(p, p.dados.texto.replace('boa', 'ótima')));
  assert.deepEqual(pedacos.map(({ pagina, continua, corre }) => [pagina, continua, corre]), [[10, undefined, false], [10, '', true], [11, ' ', false]]);
  assert.equal(pedacos.map(({ continua = '', partes }) => continua + partes.map(({ antes, texto, depois }) => antes + texto + depois).join('')).join(''), 'Texto demonstração ótima. Fim.');
});
