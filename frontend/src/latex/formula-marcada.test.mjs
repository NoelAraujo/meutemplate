import test from 'node:test';
import assert from 'node:assert/strict';
import {
  atualizarFormula, deslocarOrigem, doEditor, formulaTocada, lerFormula, origemValida, paraOEditor, soNoCodigo,
} from './formula-marcada.mts';

const arquivo = 'main.tex';
/** Origem do interior da n-ésima ocorrência de `tex` no fonte. */
const origem = (fonte, tex, n = 0) => {
  let de = -1;
  for (let i = 0; i <= n; i++) de = fonte.indexOf(tex, de + 1);
  return { arquivo, de, ate: de + tex.length };
};
const x = 'x = \\cos(2\\pi z)';
const y = 'y = \\sin(2\\pi z)';
// O caso que a linha do SyncTeX não resolvia: as fórmulas estão na linha 3, e a legenda fecha na 4.
const fonte = `\\begin{marginfigure}\n\\caption{A hélice\n$${x}$, $${y}$.\nFim.}\n\\end{marginfigure}`;

function legenda(id = 'legenda', formula = 1) {
  let texto = '';
  const pecas = [
    ['Figura 1: A hélice '], ['x', x, 0], ['=', x, 0], ['cos', x, 0], ['(2πz)', x, 0],
    [', '], ['y', y, 1], ['= sin(2πz)', y, 1], ['. Fim.'],
  ].map(([original, tex, n], i) => {
    if (i > 1) texto += original === '=' ? ' ' : '';
    const de = texto.length;
    texto += original;
    return { original, de, ate: texto.length, pagina: 0, x: i * 10, y: 5, width: 9, size: 10, ...(tex ? { formula: formula + n, origem: origem(fonte, tex) } : {}) };
  });
  return { id, tipo: 'paragrafo', dados: { texto, posLatex: { pecas } } };
}

test('digitar no código muda só aquela fórmula, em todas as aparições dela', () => {
  let blocos = [legenda(), legenda('lista-de-figuras', 7)];
  let antes = fonte;
  for (const funcao of ['s', 'si', 'sin', 'tan']) {
    const depois = fonte.replace('cos', funcao);
    const tocada = formulaTocada(blocos, arquivo, antes, depois);
    assert.equal(depois.slice(tocada.de, tocada.ate), x.replace('cos', funcao));
    blocos = blocos.map((b) => ({ ...b, dados: { ...b.dados, posLatex: { pecas: b.dados.posLatex.pecas.map((p) => (
      p.origem ? { ...p, origem: deslocarOrigem(p.origem, arquivo, antes, depois) } : p)) } } }));
    const novos = new Map(atualizarFormula(blocos, tocada, depois).map(({ id, ...dados }) => [id, dados]));
    assert.deepEqual([...novos.keys()], ['legenda', 'lista-de-figuras']);
    for (const { texto } of novos.values()) assert.equal(texto, `Figura 1: A hélice $${x.replace('cos', funcao)}$, y= sin(2πz). Fim.`.replace('y= ', 'y= '));
    blocos = blocos.map((b) => ({ ...b, dados: novos.get(b.id) }));
    antes = depois;
  }
  assert.equal(fonte.replace('cos', 'tan').slice(blocos[0].dados.posLatex.pecas[6].origem.de).startsWith(y), true, 'a vizinha andou junto');
});

test('mudança em prosa não é de fórmula, e matemática sem marca não vira prosa', () => {
  assert.equal(formulaTocada([legenda()], arquivo, fonte, fonte.replace('hélice', 'curva')), undefined);
  assert.equal(formulaTocada([legenda()], 'outro.tex', fonte, fonte.replace('cos', 'tan')), null);
  assert.equal(formulaTocada([], arquivo, fonte, fonte.replace('cos', 'tan')), null);
});

test('duas fórmulas idênticas continuam distintas', () => {
  const f = 'a $r=1$ e $r=1$ fim';
  const segunda = origem(f, 'r=1', 1);
  const pos = (o, formula) => ({ original: 'r=1', de: 0, ate: 3, pagina: 0, x: 0, y: 0, width: 1, size: 10, formula, origem: o });
  const bloco = { id: 'b', tipo: 'paragrafo', dados: { texto: 'r=1r=1', posLatex: { pecas: [pos(origem(f, 'r=1'), 1), { ...pos(segunda, 2), de: 3, ate: 6 }] } } };
  const depois = 'a $r=1$ e $r=2$ fim';
  const [novo] = atualizarFormula([bloco], formulaTocada([bloco], arquivo, f, depois), depois);
  assert.equal(novo.texto, 'r=1$r=2$');
});

test('equação em bloco espalhada por várias peças fica na de corpo maior', () => {
  const f = '\\[ \\frac{a}{b} = 1 \\]';
  const o = { arquivo, de: 2, ate: f.length - 2 };
  const peca = (id, texto, size, px) => ({ id, tipo: 'paragrafo', dados: { texto, posLatex: { pagina: 0, x: px, y: 0, width: 1, size, formula: 3, origem: o } } });
  const novos = atualizarFormula([peca('n', 'a', 7, 1), peca('d', 'b', 7, 1), peca('i', '= 1', 10, 5), peca('z', ')', 10, 9)], o, f);
  assert.deepEqual(novos.map(({ id, texto }) => [id, texto]), [['n', ''], ['d', ''], ['i', '$\\displaystyle \\frac{a}{b} = 1$'], ['z', '']]);
});

test('o interior editável deixa de fora rótulo e espaços, e confere os delimitadores', () => {
  const eq = '\\begin{equation}\\label{eq:b}\n x^2\\,\n\\end{equation}';
  const o = { arquivo, de: 16, ate: eq.indexOf('\\end') };
  assert.equal(lerFormula(eq, o).tex, 'x^2\\,');
  assert.equal(lerFormula(eq, o).exibicao, true);
  assert.equal(lerFormula('a $x$ b', { arquivo, de: 3, ate: 4 }).exibicao, false);
  assert.equal(lerFormula('a $x\\ $ b', { arquivo, de: 3, ate: 6 }).tex, 'x\\ ');
  assert.equal(lerFormula('\\(x\\)', { arquivo, de: 2, ate: 3 }).tex, 'x');
  assert.equal(lerFormula('a  x  b', { arquivo, de: 3, ate: 4 }), null, 'sem delimitador não é fórmula');
  assert.equal(lerFormula('$x$', { arquivo, de: 1, ate: 99 }), null);
});

test('alinhamento vai e volta do editor sem o ambiente externo', () => {
  const al = '\\begin{align}\n a &= b \\\\\n c &= d\n\\end{align}';
  const f = lerFormula(al, { arquivo, de: 13, ate: al.indexOf('\\end') });
  assert.equal(paraOEditor(f), '\\begin{aligned}a &= b \\\\\n c &= d\\end{aligned}');
  assert.equal(doEditor(f, '\\begin{aligned}a&=b\\\\ c&=e\\end{aligned}'), 'a&=b\\\\ c&=e');
  assert.match(soNoCodigo({ ...f, tex: 'a \\label{x} \\\\ b' }), /rótulos/u);
  assert.match(soNoCodigo({ ...f, tex: '\\text{se $n$}' }), /outra fórmula/u);
  assert.equal(soNoCodigo({ ...f, tex: '50\\% x' }), null);
});

test('não grava o que quebraria o .tex', () => {
  const f = lerFormula('$x$', { arquivo, de: 1, ate: 2 });
  for (const ruim of ['', '  ', 'a$b', 'a}', '{a', 'a % b', 'a\\', 'a\n\nb']) assert.equal(doEditor(f, ruim), null, JSON.stringify(ruim));
  assert.equal(doEditor(f, ' \\{a\\} '), '\\{a\\}');
});

test('a origem anda com o arquivo e se perde só quando o delimitador sai', () => {
  const f = 'um $x$ dois $y$';
  const o = origem(f, 'y');
  assert.deepEqual(deslocarOrigem(o, arquivo, f, 'zero um $x$ dois $y$'), { arquivo, de: 18, ate: 19 });
  assert.deepEqual(deslocarOrigem(o, arquivo, f, f + ' três'), o);
  assert.deepEqual(deslocarOrigem(o, arquivo, f, 'um $x$ dois $y+1$'), { ...o, ate: o.ate + 2 });
  assert.equal(origemValida(deslocarOrigem(o, arquivo, f, 'um $x$ dois')), false);
  assert.equal(deslocarOrigem(o, 'outro.tex', f, ''), o);
  assert.equal(origemValida({ arquivo, linha: 3, ordem: 0 }), false, 'formato antigo pede recompilação');
});
