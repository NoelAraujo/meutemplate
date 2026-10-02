// filepath: web/src/exportar.test.mjs
// Testes da exportação (.tex e .bib).
//
// A exportação saiu do `app.js` para `exportar.js` (Fase 3 do
// CLEAN_CODE_GUIDE.md) justamente para poder ser testada: lá ela não toca no
// DOM, e o documento entra por PARÂMETRO em vez de vir de `st.doc`.
//
// O `.tex` é o que o usuário compila com o `artbook.cls`. Um erro aqui não
// aparece na tela — aparece no LaTeX de quem baixou o arquivo. Por isso o
// primeiro teste fixa a saída inteira de um documento mínimo.

import { instalarDomFalso } from './test-dom.mjs';

instalarDomFalso();

import test from 'node:test';
import assert from 'node:assert/strict';

const { gerarTeX, gerarBib, referenciasCitadas } = await import('./exportar.js');

const b = (id, tipo, dados, coluna) => ({ id, tipo, dados, ...(coluna ? { coluna } : {}) });
const doc = (blocks, extra = {}) => ({ blocks, nocite: false, ...extra });

// --- o arquivo inteiro -------------------------------------------------------

test('documento mínimo: o .tex sai exatamente assim', () => {
  const d = doc([
    b('c1', 'capitulo', { numero: 'Aula 01', prefixo: '01', titulo: 'Título' }),
    b('n1', 'nota-lateral', { titulo: 'Margem', corpo: 'Nota.' }),
    b('t1', 'paragrafo', { texto: 'Um parágrafo.' }),
  ]);
  assert.equal(gerarTeX(d, new Map([['c1', 'Aula 01']])),
    '% Gerado pelo editor web/ do projeto. Compila com artbook.cls.\n'
    + '\\documentclass{artbook}\n'
    + '\n\\begin{document}\n\n'
    + '\\clearpage\n'
    + '\\chapterhead{Aula 01}{Título}\n'
    + '\n'
    + '\\gridstart\n'
    + '\\begin{sideblock}[Margem]\nNota.\n\\end{sideblock}\n'
    + '\n'
    + '\\gridmid\n'
    + 'Um parágrafo.\n'
    + '\n'
    + '\\gridend\n'
    + '\n'
    + '\\end{document}\n');
});

// --- preâmbulo ---------------------------------------------------------------

test('preâmbulo: os pacotes de tabela só entram quando há tabela', () => {
  const semTabela = gerarTeX(doc([b('t1', 'paragrafo', { texto: 'x' })]), new Map());
  assert.ok(!semTabela.includes('\\usepackage{array}'));

  const comTabela = gerarTeX(doc([
    b('tb1', 'tabela', { legenda: 'L', credito: 'X', tabela: { linhas: [['A'], ['1']] } }),
  ]), new Map());
  assert.ok(comTabela.includes('\\usepackage{array}'));
  assert.ok(comTabela.includes('\\usepackage{seqsplit}'));
  assert.ok(!comTabela.includes('\\usepackage{colortbl}'), 'sem listrada não precisa de colortbl');

  const listrada = gerarTeX(doc([
    b('tb1', 'tabela', { legenda: 'L', credito: 'X', listrada: true, tabela: { linhas: [['A'], ['1']] } }),
  ]), new Map());
  assert.ok(listrada.includes('\\usepackage{colortbl}'));
});

// --- estrutura da grade ------------------------------------------------------

test('a grade cerca o corpo do capítulo nas duas colunas', () => {
  // `\gridstart` abre; sem nota, sai sozinho. `\gridmid` separa, `\gridend` fecha.
  const d = doc([
    b('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Um' }),
    b('t1', 'paragrafo', { texto: 'Corpo.' }),
  ]);
  const tex = gerarTeX(d, new Map());
  assert.match(tex, /\\gridstart\n\\gridmid\nCorpo\.\n\n\\gridend\n/);
});

test('capítulo sem conteúdo não vira grade vazia', () => {
  const d = doc([
    b('c1', 'capitulo', { numero: '1', prefixo: '', titulo: 'Vazio' }),
    b('c2', 'capitulo', { numero: '2', prefixo: '', titulo: 'Cheio' }),
    b('t1', 'paragrafo', { texto: 'Corpo.' }),
  ]);
  const tex = gerarTeX(d, new Map());
  assert.equal((tex.match(/\\gridstart/g) || []).length, 1, 'só o capítulo com corpo gera grade');
  assert.equal((tex.match(/\\gridend/g) || []).length, 1);
});

// --- referências -------------------------------------------------------------

test('página de Referências só sai quando há referência para listar', () => {
  const semRefs = gerarTeX(doc([b('t1', 'paragrafo', { texto: 'x' })]), new Map());
  assert.ok(!semRefs.includes('\\referencias{referencias}'));

  const comRefs = gerarTeX(doc([
    b('r1', 'referencia', { chave: 'silva2020', autor: 'SILVA, A', titulo: 'T', ano: '2020', detalhes: 'D.' }),
    b('t1', 'paragrafo', { texto: 'Como diz \\cite{silva2020}.' }),
  ]), new Map());
  assert.ok(comRefs.includes('\\referencias{referencias}'));
  assert.ok(comRefs.includes('referencias.bib tem de estar ao lado'), 'o aviso do .bib ao lado');
});

test('nocite marca \\nocite{*} no topo da lista', () => {
  const d = doc([
    b('r1', 'referencia', { chave: 'x', autor: 'X, Y', titulo: 'T', ano: '2001', detalhes: 'D.' }),
    b('t1', 'paragrafo', { texto: 'Sem citação.' }),
  ], { nocite: true });
  assert.match(gerarTeX(d, new Map()), /\\nocite\{\*\}/);
});

test('referenciasCitadas: só as citadas, em ordem alfabética de sobrenome', () => {
  const d = doc([
    b('r1', 'referencia', { chave: 'silva2020', autor: 'SILVA, Ana', titulo: 'T', ano: '2020', detalhes: 'D.' }),
    b('r2', 'referencia', { chave: 'costa2019', autor: 'COSTA, Bento', titulo: 'T', ano: '2019', detalhes: 'D.' }),
    b('r3', 'referencia', { chave: 'ninguem', autor: 'ZEBRA, Zeca', titulo: 'T', ano: '2000', detalhes: 'D.' }),
    b('t1', 'paragrafo', { texto: 'Veja \\cite{silva2020} e \\cite{costa2019}.' }),
  ]);
  assert.deepEqual(referenciasCitadas(d).map((r) => r.chave), ['costa2019', 'silva2020']);

  // `\nocite{*}` entra tudo, inclusive a que ninguém citou.
  const todas = referenciasCitadas({ ...d, nocite: true });
  assert.deepEqual(todas.map((r) => r.chave), ['costa2019', 'silva2020', 'ninguem']);
});

test('gerarBib traz o cabeçalho de instruções e só as citadas', () => {
  const d = doc([
    b('r1', 'referencia', { chave: 'silva2020', autor: 'SILVA, Ana', titulo: 'T', ano: '2020', detalhes: 'D.' }),
    b('t1', 'paragrafo', { texto: 'Sem citação.' }),
  ]);
  const bib = gerarBib(d);
  assert.ok(bib.includes('\\cite{chave}'), 'o cabeçalho explica como citar');
  assert.ok(!bib.includes('silva2020'), 'referência não citada não entra no .bib');
});

// --- pranchas ----------------------------------------------------------------

test('prancha descarrega a fila do .cls (senão a prancha isolada não sai)', () => {
  const semPrancha = gerarTeX(doc([b('t1', 'paragrafo', { texto: 'x' })]), new Map());
  assert.ok(!semPrancha.includes('\\prancha@pendentes'));

  const comPrancha = gerarTeX(doc([
    b('p1', 'prancha', { tema: 'claro', linhas: [] }),
  ]), new Map());
  assert.ok(comPrancha.includes('\\prancha@pendentes'));
  assert.ok(comPrancha.includes('\\prancha@emitindotrue'));
});

test('figura de prancha com etiqueta sai com \\label (o \\ref do texto resolve)', () => {
  const tex = gerarTeX(doc([
    b('p1', 'prancha', {
      tema: 'claro',
      linhas: [{
        id: 'l1',
        figura: { imagem: 'figs/a.png', figuraLargura: '1', legendaFigura: 'A.', credito: '',
          etiqueta: 'fig:prancha' },
      }],
    }),
  ]), new Map());

  assert.ok(tex.includes('\\refstepcounter{figure}\\label{fig:prancha}'),
    'o contador e o label saem juntos, na mesma linha');
});
