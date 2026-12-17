/** O `.tex` exportado numera títulos e figuras compostas como a folha, em todos os perfis. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso, variaveisDoCss } from './test-dom.mts';

instalarDomFalso(variaveisDoCss());
const { gerarTeX } = await import('./exportar.ts');
const { numerarBlocos } = await import('./paginar/numeracao.ts');
const { pacoteDoPerfil, perfisComPacote } = await import('./perfis/exportacao-latex.mts');

const b = (id, tipo, dados) => ({ id, tipo, dados });
const imagem = { tipo: 'imagem', imagem: 'imagens/x.png', credito: '' };
const tex = (perfil, blocks) => {
  const doc = { blocks, literal: false, nocite: false, metadadosAcademicos: {}, estilo: { id: perfil, versao: 1 } };
  return gerarTeX(doc, numerarBlocos(doc).numeros, pacoteDoPerfil(perfil));
};
const titulos = [
  b('r', 'capitulo', { titulo: 'Resumo', semNumero: true }), b('c', 'capitulo', { titulo: 'Um' }),
  b('s', 'secao', { titulo: 'Dois' }), b('ss', 'subsecao', { titulo: 'Três' }),
  b('sss', 'subsubsecao', { titulo: 'Quatro' }), b('q', 'subsubsubsecao', { titulo: 'Cinco' }),
  b('x', 'secao', { titulo: 'Avulsa', semNumero: true }),
];
const composta = b('pr', 'prancha', {
  modelo: 'duas', noTexto: true, titulo: 'Composta', etiqueta: 'fig:comp',
  linhas: [{ id: 'a', figura: { ...imagem, legendaFigura: 'A' } }, { id: 'z', figura: { ...imagem, legendaFigura: 'B' } }],
});

for (const perfil of perfisComPacote().filter((id) => id !== 'artbook')) {
  test(`${perfil}: cada nível de título tem o próprio comando, e o sem número não conta`, () => {
    const saida = tex(perfil, titulos);
    assert.match(saida, /\\subheading\{1\.1\}\{Dois\}/u);
    assert.match(saida, /\\mtoSubtitulo\{3\}\{1\.1\.1\}\{Três\}/u);
    assert.match(saida, /\\mtoSubtitulo\{4\}\{1\.1\.1\.1\}\{Quatro\}/u);
    assert.match(saida, /\\mtoSubtitulo\{5\}\{1\.1\.1\.1\.1\}\{Cinco\}/u);
    assert.match(saida, /\\mtoSemNumero\{\\chapterhead\{\}\{Resumo\}/u);
    assert.match(saida, /\\mtoSemNumero\{\\subheading\{\}\{Avulsa\}/u);
  });
}

test('artbook: a classe só conhece \\subheading, e o título sem número sai sem ele', () => {
  const saida = tex('artbook', titulos);
  assert.doesNotMatch(saida, /mtoSubtitulo|mtoSemNumero/u);
  assert.match(saida, /\\subheading\{1\.1\.1\}\{Três\}/u);
  assert.match(saida, /\\chapterhead\{\}\{Resumo\}/u);
});

test('figura composta: a etiqueta do conjunto vai para o .tex e o contador das partes existe', () => {
  for (const perfil of perfisComPacote()) {
    const saida = tex(perfil, [composta, b('p', 'paragrafo', { texto: 'Ver \\ref{fig:comp}.' })]);
    assert.match(saida, /\\label\{fig:comp\}/u, perfil);
    assert.match(saida, /\\newcounter\{mtoSubfigura\}/u, perfil);
  }
});

test('perfis em XeLaTeX não carregam T1: nele aspas curvas e travessões somem do PDF', () => {
  for (const perfil of perfisComPacote().filter((id) => pacoteDoPerfil(id).motor === 'xelatex')) {
    assert.doesNotMatch(tex(perfil, titulos), /\[T1\]\{fontenc\}/u, perfil);
  }
});

test('capa fora do Nuwell-Report traz as cores e o TikZ que usa', () => {
  const capa = b('k', 'capa', { titulo: 'Título' });
  for (const perfil of ['artbook', 'tg-ita', 'pagina-limpa']) {
    const saida = tex(perfil, [capa]);
    assert.match(saida, /\\providecolor\{mar\}/u, perfil);
    assert.match(saida, /\\usepackage\{tikz\}/u, perfil);
  }
});

test('código que começa com # ou [ não é lido como argumento opcional', () => {
  const codigo = '# 1. compilar\nmake';
  assert.match(tex('tg-ita', [b('c', 'codigo', { codigo })]), /\\begin\{codigo\}\[\]\n# 1\. compilar/u);
  const prancha = { ...composta, dados: { ...composta.dados, linhas: [...composta.dados.linhas, { id: 'k', codigo: { codigo } }] } };
  assert.match(tex('tg-ita', [prancha]), /\\begin\{codigo\}\[\]\n# 1\. compilar/u);
});
