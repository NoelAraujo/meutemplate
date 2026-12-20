import test from 'node:test';
import assert from 'node:assert/strict';
import { codigoNaLinha, linhaNoCodigo, mapearLinhas } from './linhas-impressas.mts';

const principal = String.raw`\documentclass{book}
\title{Fora do corpo}
\begin{document}
\tableofcontents
\part{The First Part}
\chapter{Ondas}\label{ondas}
% The First Part, comentada
O arranjo irradia uma onda esférica e a soma das ondas define o padrão.
Depois, o arranjo irradia de novo.
\input{cap/dois}
\end{document}`;
const textos = new Map([['main.tex', principal], ['cap/dois.tex', '\\chapter{Antenas}\nO arranjo irradia uma terceira vez, com outra fase.\n'], ['fig.pdf', undefined]]);
const linhas = [
  ['sum1', 'The First Part'], ['sum2', 'Antenas 3'],
  ['parte', 'The First Part'], ['ondas', 'Ondas'],
  ['a', 'O arranjo irradia uma onda esférica e a soma das on-'], ['b', 'das define o padrão. Depois, o arranjo irradia'], ['c', 'de novo.'],
  ['cab', 'ONDAS'], ['antenas', 'Antenas'], ['d', 'O arranjo irradia uma terceira vez, com outra fase.'],
].map(([id, texto]) => ({ id, texto }));
const trecho = (mapa, id) => { const t = mapa.get(id); return t && textos.get(t.arquivo).slice(t.de, t.ate); };

test('cada linha impressa encontra o trecho dela, inclusive em arquivo incluído', () => {
  const mapa = mapearLinhas(linhas, textos, 'main.tex');
  assert.equal(trecho(mapa, 'parte'), 'The First Part');
  assert.ok(mapa.get('parte').de < principal.indexOf('% The First'));
  assert.match(trecho(mapa, 'a'), /^O arranjo irradia uma onda/u);
  assert.match(trecho(mapa, 'b'), /define o padrão\.\nDepois, o arranjo irradia$/u);
  assert.equal(trecho(mapa, 'd'), 'O arranjo irradia uma terceira vez, com outra fase');
  assert.equal(mapa.get('d').arquivo, 'cap/dois.tex');
});

test('frase repetida é trocada só no lugar de onde a linha veio', () => {
  const mapa = mapearLinhas(linhas, textos, 'main.tex');
  const r = linhaNoCodigo(textos, linhas[9].texto, linhas[9].texto.replace('arranjo', 'conjunto'), mapa.get('d'));
  assert.equal(r.arquivo, 'cap/dois.tex');
  const b = linhaNoCodigo(textos, linhas[5].texto, linhas[5].texto.replace('irradia', 'emite'), mapa.get('b'));
  assert.equal(principal.slice(b.de, b.ate), 'irradia');
  assert.ok(b.de > principal.indexOf('Depois'));
  const parte = linhaNoCodigo(textos, 'The First Part', 'The Primeira Part', mapa.get('parte'));
  assert.equal(principal.slice(0, parte.de) + parte.texto + principal.slice(parte.ate), principal.replace('First', 'Primeira'));
});

test('texto corrido mudado no código aparece na linha; comando espera a compilação', () => {
  const mapa = mapearLinhas(linhas, textos, 'main.tex');
  const impressas = new Map(linhas.map(({ id, texto }) => [id, texto]));
  const mudar = (de, para) => codigoNaLinha(principal, principal.replace(de, para), 'main.tex', mapa, impressas);
  assert.equal(mudar('onda esférica', 'onda plana')?.texto, 'O arranjo irradia uma onda plana e a soma das on-');
  assert.equal(mudar('The First Part}', 'The Last Part}')?.texto, 'The Last Part');
  assert.equal(mudar('onda esférica', 'onda \\emph{esférica}'), null);
});

test('escrever no começo do parágrafo não pula a linha em branco antes dele', () => {
  const fonte = '\\chapter*{Introduction}\n\nThis sample book discusses\nthe design.\n';
  let atual = fonte;
  let linha = 'This sample book discusses';
  for (const nova of [' sample book discusses', 'Esse sample book discusses', ' discusses', 'Esse livro é discusses', 'Esse livro é novo: discusses']) {
    const r = linhaNoCodigo(new Map([['m.tex', atual]]), linha, nova);
    assert.ok(r, nova);
    atual = atual.slice(0, r.de) + r.texto + atual.slice(r.ate);
    linha = nova;
  }
  assert.equal(atual.replace(/ +/gu, ' ').replace('\n ', '\n'), '\\chapter*{Introduction}\n\nEsse livro é novo: discusses\nthe design.\n');
});

test('com a origem dada pelo compilador, frases repetidas caem cada uma no seu lugar', async () => {
  const { deslocarFonte } = await import('./linhas-impressas.mts');
  const fonte = 'O feixe muda.\n\nO feixe muda.\n\nUma nota\\footnote{Texto da nota\ncontinuado aqui.} e demonstração.\n';
  const arquivos = new Map([['cap/a.tex', fonte], ['main.tex', '\\begin{document}\\input{cap/a}\\end{document}']]);
  const de = (id, texto, par, linhaDe, linhaAte, hifen) => ({ id, texto, par, fonte: ['./cap/a.tex', linhaDe, linhaAte], hifen });
  const mapa = mapearLinhas([de('2', 'O feixe muda.', 2, 3, 3), de('1', 'O feixe muda.', 1, 1, 1),
    de('3', 'Uma nota e demons', 3, 5, 6, true), de('4', 'tração.', 3, 6, 6), de('n', 'Texto da nota continuado aqui.', 4, 6, 6)], arquivos, 'main.tex');
  assert.equal(mapa.get('1').de, 0);
  assert.equal(mapa.get('2').de, fonte.lastIndexOf('O feixe'));
  assert.equal(fonte.slice(mapa.get('n').de, mapa.get('n').ate), 'Texto da nota\ncontinuado aqui');
  assert.ok(fonte.slice(mapa.get('3').de, mapa.get('3').ate).endsWith('demonstração'));
  assert.deepEqual(deslocarFonte(['./cap/a.tex', 5, 6], 'cap/a.tex', fonte, fonte.replace('\n\nO', '\n\nNova.\n\nO')), ['./cap/a.tex', 7, 8]);
  assert.deepEqual(deslocarFonte(['./cap/a.tex', 1, 1], 'cap/a.tex', fonte, fonte.replace('\n\nO', '\n\nNova.\n\nO')), ['./cap/a.tex', 1, 1]);
});

test('célula de tabela: valores repetidos casam pela ordem, nos dois sentidos, mesmo apagando antes de digitar', async () => {
  const { deslocarMapa, linhasDaFonte } = await import('./linhas-impressas.mts');
  const fonte = '\\begin{tabular}{lrrr}\nBlank & \\hangp{1} & \\hangp{1} & 1 \\\\\nFrontispiece\\footnotemark{} & \\hangp{2} & \\hangp{2} & \\hangp{2} \\\\\nEpigraph & -- & -- & 8 \\\\\n\\end{tabular}\n';
  const celula = (id, texto, n) => ({ id, texto, pagina: 14, y: 400 + n * 14, fonte: ['./main.tex', n, n] });
  const linhas = [celula('b', 'Blank', 2), celula('b1', '(1)', 2), celula('b2', '(1)', 2), celula('b3', '1', 2),
    celula('f', 'Frontispiece', 3), celula('f1', '(2)', 3), celula('f2', '(2)', 3), celula('f3', '(2)', 3), celula('e1', '–', 4), celula('e3', '8', 4)];
  const arquivos = new Map([['main.tex', fonte]]);
  const mapa = mapearLinhas(linhas, arquivos, 'main.tex');
  const dois = [...fonte.matchAll(/hangp\{2/gu)].map((m) => m.index + 6);
  assert.deepEqual(['f1', 'f2', 'f3'].map((id) => mapa.get(id).de), dois);
  const r = linhaNoCodigo(arquivos, '(2)', '(20)', mapa.get('f2'));
  assert.deepEqual([r.de, r.texto], [dois[1], '20']);
  assert.equal(fonte.slice(linhasDaFonte(['./main.tex', 4, 4], arquivos).de).slice(0, 8), 'Epigraph');

  const impressas = new Map(linhas.map(({ id, texto }) => [id, texto]));
  const trocar = (s, por) => s.slice(0, dois[1]) + por + s.slice(dois[1] + 1);
  assert.deepEqual(codigoNaLinha(fonte, trocar(fonte, '35'), 'main.tex', mapa, impressas), { id: 'f2', texto: '(35)' });
  const vazia = trocar(fonte, '');
  const apagou = codigoNaLinha(fonte, vazia, 'main.tex', mapa, impressas);
  assert.deepEqual(apagou, { id: 'f2', texto: '()', vazioEm: 1 });
  const depois = deslocarMapa(mapa, 'main.tex', fonte, vazia);
  depois.set('f2', { ...depois.get('f2'), vazioEm: 1 });
  assert.equal(depois.get('f3').de, dois[2] - 1);
  impressas.set('f2', '()');
  assert.deepEqual(codigoNaLinha(vazia, vazia.slice(0, dois[1]) + '7' + vazia.slice(dois[1]), 'main.tex', depois, impressas), { id: 'f2', texto: '(7)' });
});

test('célula que saiu na mesma peça que a vizinha acompanha o código, tecla a tecla', async () => {
  const { deslocarMapa } = await import('./linhas-impressas.mts');
  let fonte = '\\begin{tabular}{lrr}\nIntroduction & \\hangp{9} & \\hangp{9} & 9 \\\\\n\\end{tabular}\n';
  const celula = (id, texto) => ({ id, texto, pagina: 14, y: 551, fonte: ['./main.tex', 2, 2] });
  const linhas = [celula('i', 'Introduction'), celula('par', '(9) (9)'), celula('fim', '9')];
  let mapa = mapearLinhas(linhas, new Map([['main.tex', fonte]]), 'main.tex');
  const impressas = new Map(linhas.map(({ id, texto }) => [id, texto]));
  const escrever = (nova) => {
    const r = codigoNaLinha(fonte, nova, 'main.tex', mapa, impressas);
    mapa = deslocarMapa(mapa, 'main.tex', fonte, nova);
    fonte = nova;
    if (!r) return null;
    impressas.set(r.id, r.texto);
    mapa.set(r.id, { ...mapa.get(r.id), vazioEm: r.vazioEm });
    return r.texto;
  };
  const segunda = fonte.lastIndexOf('hangp{9') + 6;
  const com = (valor) => `${fonte.slice(0, segunda)}${valor}${fonte.slice(fonte.indexOf('}', segunda))}`;
  assert.deepEqual(['', '8', '80', '800'].map((v) => escrever(com(v))), ['(9) ()', '(9) (8)', '(9) (80)', '(9) (800)']);
  assert.equal(escrever(fonte.replace('{9}', '{12}')), '(12) (800)');
  assert.equal(impressas.get('fim'), '9');
  // Comando novo continua esperando a recompilação.
  assert.equal(escrever(com('\\emph{3}')), null);
});
