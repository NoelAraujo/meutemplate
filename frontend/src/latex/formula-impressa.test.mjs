import test from 'node:test';
import assert from 'node:assert/strict';
import { formulaImpressa } from './formula-impressa.mts';

const arquivo = 'main.tex';
const x = 'x = \\cos(2\\pi z)';
const y = 'y = \\sin(2\\pi z)';
const fonte = '\\begin{marginfigure}\n\\caption{A hélice\n$x = \\cos(2\\pi z)$, $y = \\sin(2\\pi z)$.\nFim.}\n\\end{marginfigure}';

function legenda(linha = 4) {
  let texto = '';
  const pecas = [
    ['Figura 1: A hélice ', 0], ['x', 1], [' = ', 1, x], ['cos', 1], ['(2πz)', 1],
    [', ', 0], ['y', 2], [' = ', 2, y], ['sin(2πz)', 2], ['. Fim.', 0],
  ].map(([original, formula, latex]) => {
    const de = texto.length;
    texto += original;
    return { original, de, ate: texto.length, formula, latex, fonte: ['./main.tex', linha, linha] };
  });
  return { id: 'legenda', tipo: 'paragrafo', dados: { texto, posLatex: { pecas } } };
}

test('a função matemática acompanha a digitação, preservando a outra equação e o texto', () => {
  const bloco = legenda();
  const { dados } = bloco;
  let antes = fonte;
  for (const funcao of ['s', 'si', 'sin', 'cos']) {
    const depois = fonte.replace('cos', funcao);
    const novo = formulaImpressa([bloco, legenda(37)], arquivo, antes, depois);
    assert.equal(novo.texto, 'Figura 1: A hélice $' + x.replace('cos', funcao) + '$, y = sin(2πz). Fim.');
    dados.posLatex = novo.posLatex;
    dados.texto = novo.texto;
    antes = depois;
  }
});

test('respeita o arquivo de origem e recusa associações ambíguas', () => {
  const novo = fonte.replace('cos', 'tan');
  assert.equal(formulaImpressa([legenda()], 'outro.tex', fonte, novo), null);
  assert.equal(formulaImpressa([legenda(), legenda()], arquivo, fonte, novo), null);
  assert.equal(formulaImpressa([legenda()], arquivo, fonte, fonte.replace('hélice', 'curva')), undefined);
});
