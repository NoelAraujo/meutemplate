import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { codeFolding, foldable, foldedRanges, foldEffect } from '@codemirror/language';
import { dobrarLatex, ordenarDobras } from './latex-dobras.mts';

function fim(linhas, numero) {
  const estado = EditorState.create({ doc: linhas.join('\n'), extensions: [dobrarLatex] });
  const linha = estado.doc.line(numero);
  const faixa = foldable(estado, linha.from, linha.to);
  return faixa && estado.doc.lineAt(faixa.to).number;
}

test('a dobra do capítulo preserva a abertura seguinte e inclui as subseções', () => {
  const linhas = ['\\chapterhead{1}{A}', '\\subheading{1.1}{B}', '\\mtoSubtitulo{3}{1.1.1}{C}',
    'texto', '\\subheading{1.2}{D}', 'fim', '\\clearpage', '\\chapterhead{2}{E}'];
  assert.equal(fim(linhas, 1), 6);
  assert.equal(fim(linhas, 2), 4);
  assert.equal(fim(linhas, 3), 4);
});

test('seções com estrela respeitam o fim do documento', () => {
  const linhas = ['\\section*{A}', 'texto', '\\section{B}', 'fim', '\\end{document}'];
  assert.equal(fim(linhas, 1), 2);
  assert.equal(fim(linhas, 3), 4);
});

test('ambientes aninhados preservam o fechamento externo', () => {
  const linhas = ['\\begin{itemize}', '\\begin{itemize}', 'texto', '\\end{itemize}', '\\end{itemize}'];
  assert.equal(fim(linhas, 1), 4);
  assert.equal(fim(linhas, 2), 3);
});

test('recolhe resumo e abstract sem atingir o primeiro capítulo', () => {
  const linhas = ['% meutemplate:bloco id=capa', '% ===== pré-textuais da UNIP =====',
    '\\resumo{Resumo}', '\\abstract{Abstract}', '% meutemplate:fim id=capa', '\\chapter{Início}'];
  assert.equal(fim(linhas, 2), 4);
});

test('a pilha pós-textual preserva o fechamento do documento', () => {
  assert.equal(fim(['% ===== pós-textuais =====', '\\mtoanexo{A}', 'Texto', '\\end{document}'], 1), 3);
});

test('sincroniza capítulos, pré e pós-textuais no mesmo arquivo em ordem de posição', () => {
  const doc = ['% ===== pré-textuais =====', 'Abstract', '% meutemplate:fim id=capa',
    '\\chapter{Introdução}', 'Texto', '% ===== pós-textuais =====', 'Anexo'].join('\n');
  const estado = EditorState.create({ doc, extensions: [dobrarLatex, ordenarDobras, codeFolding()] });
  const grupos = new Map([[4, true], [1, true], [6, true]]);
  const effects = [...grupos].map(([n]) => {
    const linha = estado.doc.line(n);
    return foldEffect.of(foldable(estado, linha.from, linha.to));
  });
  assert.equal(foldedRanges(estado.update({ effects }).state).size, 3);
});
