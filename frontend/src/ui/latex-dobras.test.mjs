import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { codeFolding, foldable, foldedRanges, foldEffect } from '@codemirror/language';
import { separarMarcadores } from '../latex/faixas.mts';
import { campoFaixas, definirFaixas, dobrarLatex, ordenarDobras, dobrasDaPilha } from './latex-dobras.mts';

/** O estado como o painel o monta: texto sem marcadores e os blocos no campo de faixas. */
function estadoDe(marcado, extensoes = [dobrarLatex]) {
  const { texto, faixas } = separarMarcadores(marcado);
  const vazio = EditorState.create({ doc: texto, extensions: [campoFaixas, ...extensoes] });
  return vazio.update({ effects: definirFaixas.of(faixas) }).state;
}

/** `numero` é a linha no texto que a pessoa vê. */
function fim(linhas, numero) {
  const estado = estadoDe(linhas.join('\n'));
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
  assert.equal(fim(linhas, 1), 3);
});

test('as faixas acompanham a edição, sem engolir o texto vizinho', () => {
  const estado = estadoDe('% meutemplate:bloco id=a\num\n% meutemplate:fim id=a\n\n% meutemplate:bloco id=b\ndois\n% meutemplate:fim id=b');
  const depois = estado.update({ changes: [{ from: 0, insert: 'x' }, { from: 3, insert: '\n' }] }).state;
  const trechos = depois.field(campoFaixas).map((f) => [f.id, depois.sliceDoc(f.de, f.ate)]);
  assert.deepEqual(trechos, [['a', 'xum'], ['b', 'dois']]);
  const semA = depois.update({ changes: { from: 0, to: 3 } }).state;
  assert.deepEqual(semA.field(campoFaixas).map((f) => f.id), ['b']);
});

test('a pilha pós-textual preserva o fechamento do documento', () => {
  assert.equal(fim(['% ===== pós-textuais =====', '\\mtoanexo{A}', 'Texto', '\\end{document}'], 1), 3);
});

test('sincroniza capítulos, pré e pós-textuais no mesmo arquivo em ordem de posição', () => {
  const doc = ['% meutemplate:bloco id=capa', '% ===== pré-textuais =====', 'Abstract', '% meutemplate:fim id=capa',
    '\\chapter{Introdução}', 'Texto', '% ===== pós-textuais =====', 'Anexo'].join('\n');
  const estado = estadoDe(doc, [dobrarLatex, ordenarDobras, codeFolding()]);
  const grupos = new Map([[3, true], [1, true], [5, true]]);
  const effects = [...grupos].map(([n]) => {
    const linha = estado.doc.line(n);
    return foldEffect.of(foldable(estado, linha.from, linha.to));
  });
  assert.equal(foldedRanges(estado.update({ effects }).state).size, 3);
});

test('uma figura deslocada não esconde os blocos visíveis seguintes', () => {
  const { texto, faixas: blocos } = separarMarcadores(['titulo', 'figura', 'lista', 'texto', 'fim'].map(id =>
    '% meutemplate:bloco id=' + id + '\n' + id + '\n% meutemplate:fim id=' + id).join('\n\n'));
  const ocultos = new Map(['figura', 'texto', 'fim'].map(id => [id, 'titulo']));
  const faixas = dobrasDaPilha(texto, blocos, ocultos, false, false, false);
  assert.equal(faixas.length, 2);
  assert.equal(texto.slice(faixas[0].from, faixas[0].to), 'figura');
  assert.match(texto.slice(faixas[1].from, faixas[1].to), /^texto\n\nfim$/u);
  ocultos.delete('figura');
  assert.equal(dobrasDaPilha(texto, blocos, ocultos, false, false, false).length, 1);
  assert.deepEqual(dobrasDaPilha(texto, blocos, new Map(), false, false, false), []);
});

test('a capa permanece visível e o abstract é recolhido em cada perfil', () => {
  for (const comando of ['maketitle', 'imprimircapa', 'clearpage', 'cleardoublepage']) {
    const { texto: tex, faixas: blocos } = separarMarcadores('% meutemplate:bloco id=capa\n% ===== pré-textuais =====\nTítulo\n\\'
      + comando + '\nAbstract\n% meutemplate:fim id=capa\n\n\\chapter{Um}\nTexto');
    const [faixa] = dobrasDaPilha(tex, blocos, new Map(), true, false, false);
    assert.equal(tex.slice(faixa.from, faixa.to), '\nAbstract');
  }
});

test('sem referências o primeiro apêndice fica à vista', () => {
  const tex = '% ===== pós-textuais =====\n\\mtoapendice{A}\nTexto\n\\mtoanexo{B}\nFim\n\\end{document}';
  for (const refs of [true, false]) {
    const [f] = dobrasDaPilha(tex, [], new Map(), false, true, refs);
    assert.equal(tex.slice(f.from, f.to).includes('apendice'), refs);
    assert.ok(tex.slice(f.from, f.to).includes('anexo'));
    assert.equal(tex.slice(f.to), '\n\\end{document}');
  }
});
