import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareTikz, texAscii, AMARELO_TEMA } from './preprocess.mts';
import { linhaDoBloco, blocosDaLinha } from '../blocks/prancha.mts';

test('TikZ com acentos portugueses vira macros ASCII e preserva as opções da figura', () => {
  const codigo = String.raw`\begin{tikzpicture}[scale=2]\node {Círculo, ação};\end{tikzpicture}`;
  const preparado = prepareTikz(codigo);
  assert.match(preparado, /\\begin\{tikzpicture\}\[scale=2\]/);
  assert.ok(preparado.includes(String.raw`C\aA{\i }rculo, a\cC{c}\aT{a}o`));
  assert.match(preparado, /\\definecolor\{ctraco\}/);
});

test('nenhum byte fora do Latin-1 sobra para o motor do TikZJax', () => {
  const codigo = 'ação, Ângelo, 2ª fase, 3º ano, travessão — reticências… “aspas”';
  const preparado = prepareTikz(codigo);
  for (const ch of preparado) {
    assert.ok(ch.charCodeAt(0) <= 0xff, `caractere fora do Latin-1: ${JSON.stringify(ch)}`);
  }
  assert.ok(!preparado.includes('ª'));
  assert.ok(!preparado.includes('—'));
});

test('preenchimento padrão é o amarelo do tema, injetado só em região fechada', () => {
  const preparado = prepareTikz(String.raw`\begin{tikzpicture}\draw (0,0) circle (1);\end{tikzpicture}`);
  assert.ok(preparado.includes(`\\definecolor{cpreench}{HTML}{${AMARELO_TEMA.slice(1)}}`));
  assert.ok(preparado.includes(String.raw`\draw[fill=cpreench] (0,0) circle (1);`));

  const roxo = prepareTikz(String.raw`\begin{tikzpicture}\draw (0,0) circle (1);\end{tikzpicture}`, { fill: '#123456' });
  assert.ok(roxo.includes('\\definecolor{cpreench}{HTML}{123456}'));
  assert.ok(!roxo.includes(AMARELO_TEMA.slice(1)));
});

test('cor explícita vence e traço solto não ganha preenchimento', () => {
  const preparado = prepareTikz([
    String.raw`\begin{tikzpicture}`,
    String.raw`\draw[thick, fill=blue!20] (0,0) circle (1);`,
    String.raw`\draw[fill=none] (0,0) rectangle (1,1);`,
    String.raw`\draw[->] (0,0) -- (1,0);`,
    String.raw`\draw[domain=0:1, smooth] plot ({\x},{\x});`,
    String.raw`\draw[very thin, gray!40] (0,0) grid (2,2);`,
    String.raw`\end{tikzpicture}`
  ].join('\n'));
  assert.ok(preparado.includes(String.raw`\draw[thick, fill=blue!20] (0,0) circle (1);`));
  assert.ok(preparado.includes(String.raw`\draw[fill=none] (0,0) rectangle (1,1);`));
  assert.ok(preparado.includes(String.raw`\draw[->] (0,0) -- (1,0);`));
  assert.ok(preparado.includes(String.raw`\draw[domain=0:1, smooth] plot ({\x},{\x});`));
  assert.ok(preparado.includes(String.raw`\draw[very thin, gray!40] (0,0) grid (2,2);`));

  const comTraco = prepareTikz(
    String.raw`\begin{tikzpicture}\draw (0,0) circle (1);\draw[draw=red] (0,0) rectangle (1,1);\end{tikzpicture}`,
    { stroke: '#333333' }
  );
  assert.ok(comTraco.includes(String.raw`\draw[fill=cpreench, draw=ctraco] (0,0) circle (1);`));
  assert.ok(comTraco.includes(String.raw`\draw[draw=red, fill=cpreench]`));
});

test('acento e cedilha viram composição manual, não \\accent', () => {
  assert.equal(texAscii('í'), String.raw`\aA{\i }`);
  assert.equal(texAscii('ç'), String.raw`\cC{c}`);
  const preparado = prepareTikz(String.raw`\begin{tikzpicture}\node {ação};\end{tikzpicture}`);
  assert.ok(preparado.includes(String.raw`\def\aA#1{`));
  assert.ok(preparado.includes(String.raw`\def\cC#1{`));
  assert.ok(!preparado.includes(String.raw`\'{`));
});

test('mover a figura para a prancha e de volta preserva código TikZ e imagem compilada', () => {
  const tikz = String.raw`\begin{tikzpicture}\draw (0,0) circle (1);\end{tikzpicture}`;
  const linha = linhaDoBloco({ tipo: 'figura', dados: { imagem: 'imagens/tikz.png', tikz } });
  assert.equal(linha.figura.tikz, tikz);
  const [bloco] = blocosDaLinha(linha);
  assert.equal(bloco.dados.tikz, tikz);
  assert.equal(bloco.dados.imagem, 'imagens/tikz.png');
});
