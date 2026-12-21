import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { foldable } from '@codemirror/language';
import { diagnosticar } from './latex-diagnosticos.mts';
import {
  definirProtegidas,
  externa,
  faixasProtegidas,
  faixasProtegidasDoModelo,
  linhaProtegida,
  modeloGerado,
  protecao,
} from './latex-protecao.mts';

const topo = '\\documentclass{article}\n\\begin{document}';
const doc = topo + '\nTexto\n\\end{document}';
test('protege a configuração gerada e libera a troca para arquivo importado', () => {
  const state = EditorState.create({ doc, extensions: protecao }).update({ effects: modeloGerado.of(true) }).state;
  assert.deepEqual(foldable(state, 0, state.doc.line(1).to), { from: 0, to: topo.length });
  for (const changes of [{from: 0, insert: 'abc'}, {from: 5, to: doc.length}])
    assert.equal(state.update({changes}).state.doc.toString(), doc);
  assert.ok(state.update({changes: {from: topo.length + 1, insert: 'Novo'}}).docChanged);
  const livre = state.update({ changes: {from: 0, to: doc.length, insert: doc}, effects: modeloGerado.of(false), annotations: externa.of(true) }).state;
  assert.ok(livre.update({changes: {from: 0, insert: 'abc'}}).docChanged);
});
test('distingue descarte de comando literal e respeita comentários', () => {
  const texto = topo + '\n% \\vspace{2cm}\nTexto \\xyzabc{oi} \\vspace{1cm}\n\\end{document}';
  const itens = diagnosticar(texto, true, []);
  assert.deepEqual(itens.map(d => texto.slice(d.de, d.ate)), ['\\xyzabc{oi}', '\\vspace{1cm}']);
  assert.match(itens[0].mensagem, /preservado/u);
  assert.match(itens[1].mensagem, /ignora/u);
  assert.deepEqual(diagnosticar(texto, false, [texto]), []);
});
test('considera os capítulos, duplicatas e pacotes de efeito global', () => {
  const fonte = '\\usepackage{multirow}\n\\usepackage{multirow}\n\\usepackage{hyperref}\n% \\multirow';
  assert.equal(diagnosticar(fonte, false, [fonte]).length, 2);
  const itens = diagnosticar(fonte, false, [fonte, '\\multirow{2}{*}{x}']);
  assert.equal(itens.length, 1);
  assert.match(itens[0].mensagem, /repetida/u);
  assert.ok(itens[0].remover);
});
test('não alerta sobre macros do modelo ao digitar em outra linha', () => {
  const original = topo + '\n\\gridend\n';
  const itens = diagnosticar(original + '\\naoConhecido{teste}', true, [], original);
  assert.equal(itens.length, 1);
  assert.equal(itens[0].de, original.length);
});
test('indica a chave ausente antes de outro comando', () => {
  const itens = diagnosticar('\\usepackage{float\n\\begin{document}', false, []);
  assert.equal(itens[0].tipo, 'erro');
});

test('protege linhas fixas dos pré-textuais do modelo e libera campos editáveis', () => {
  const pretextual = [
    '% ===== pré-textuais da UNIP =====',
    '\\mtoFrenteVerso',
    '\\begin{center}',
    '  {\\bfseries UNIVERSIDADE PAULISTA -- UNIP\\par}',
    '  \\vspace{30mm}',
    '  {\\bfseries\\MakeUppercase{Meu Trabalho}\\par}',
    '  \\vfill',
    '  {\\bfseries\\MakeUppercase{São Paulo}\\par}',
    '  {2026\\par}',
    '\\end{center}',
  ].join('\n');
  const fonte = `${topo}\n\n${pretextual}\n\nTexto do corpo.\n\\end{document}`;
  const inicioPre = fonte.indexOf(pretextual);
  const blocos = [{
    id: 'pre-1',
    tipo: 'pretextuais-unip',
    dados: { titulo: 'Meu Trabalho', cidade: 'São Paulo', ano: '2026' },
  }];
  const protegidas = faixasProtegidasDoModelo(
    fonte,
    [{ id: 'pre-1', de: inicioPre, ate: inicioPre + pretextual.length }],
    blocos,
  );
  const state = EditorState.create({ doc: fonte, extensions: protecao })
    .update({ effects: [modeloGerado.of(true), definirProtegidas.of(protegidas)] }).state;

  const bloqueada = (trecho) => {
    const pos = fonte.indexOf(trecho);
    const linha = state.doc.lineAt(pos);
    return linhaProtegida(state.field(faixasProtegidas), linha.from, linha.to);
  };
  assert.equal(bloqueada('UNIVERSIDADE PAULISTA -- UNIP'), true);
  assert.equal(bloqueada('\\mtoFrenteVerso'), true);
  assert.equal(bloqueada('\\vspace{30mm}'), true);
  assert.equal(bloqueada('{2026\\par}'), true);
  assert.equal(bloqueada('\\end{document}'), true);
  assert.equal(bloqueada('Meu Trabalho'), false);
  assert.equal(bloqueada('São Paulo'), false);
  assert.equal(bloqueada('Texto do corpo.'), false);

  // Tentar digitar na linha da universidade é bloqueado.
  const posUnip = fonte.indexOf('UNIP');
  assert.equal(state.update({ changes: { from: posUnip, insert: 'X' } }).state.doc.toString(), fonte);

  // Editar o título é permitido e mantém a linha da universidade bloqueada.
  const posTitulo = fonte.indexOf('Meu Trabalho');
  const editado = state.update({ changes: { from: posTitulo, to: posTitulo + 'Meu Trabalho'.length, insert: 'Outro Título' } }).state;
  assert.ok(editado.doc.toString().includes('Outro Título'));
  assert.equal(
    editado.update({ changes: { from: editado.doc.toString().indexOf('UNIP'), insert: 'X' } }).state.doc.toString(),
    editado.doc.toString(),
  );

  // Backspace no início da linha editável não pode fundir com a linha protegida anterior.
  const linhaTitulo = state.doc.lineAt(posTitulo);
  assert.equal(
    state.update({ changes: { from: linhaTitulo.from - 1, to: linhaTitulo.from } }).state.doc.toString(),
    fonte,
  );
});
