import test from 'node:test';
import assert from 'node:assert/strict';
import * as state from '../state.ts';

test('trocar perfil e desfazer/refazer preserva os mesmos blocos e preferências', () => {
  const blocks = [{ id: 'p1', tipo: 'paragrafo', coluna: 'nota', dados: { texto: 'preservado', extra: { futuro: true } } }];
  state.carregarDocumento({ blocks: structuredClone(blocks), literal: true, estilo: { id: 'artbook', versao: 1 } });
  assert.equal(state.definirEstilo({ id: 'tg-ita', versao: 1 }), true);
  assert.deepEqual(state.doc.blocks, blocks);
  assert.equal(state.doc.literal, true);
  assert.equal(state.undo(), true);
  assert.equal(state.doc.estilo.id, 'artbook');
  assert.deepEqual(state.doc.blocks, blocks);
  assert.equal(state.redo(), true);
  assert.equal(state.doc.estilo.id, 'tg-ita');
  assert.deepEqual(state.doc.blocks, blocks);
});

test('metadados têm ação de histórico e não apagam campos institucionais desconhecidos', () => {
  state.carregarDocumento({ blocks: [], estilo: { id: 'tg-ita', versao: 1 }, metadadosAcademicos: { extensaoUfx: 'x' } });
  state.atualizarMetadadosAcademicos('titulo', 'Projeto');
  assert.deepEqual(state.doc.metadadosAcademicos, { extensaoUfx: 'x', titulo: 'Projeto' });
  state.checkpoint();
  state.atualizarMetadadosAcademicos('titulo', 'Alterado');
  state.undo();
  assert.equal(state.doc.metadadosAcademicos.titulo, 'Projeto');
  assert.equal(state.doc.metadadosAcademicos.extensaoUfx, 'x');
});

test('localStorage conserva o perfil e os campos acadêmicos entre carregamentos', () => {
  const anterior = globalThis.localStorage;
  const valores = new Map();
  globalThis.localStorage = {
    getItem: (chave) => valores.get(chave) ?? null,
    setItem: (chave, valor) => valores.set(chave, String(valor)),
  };
  try {
    state.carregarDocumento({ blocks: [{ id: 'p', tipo: 'paragrafo', dados: { texto: 'texto intacto' } }],
      estilo: { id: 'tg-ita', versao: 1 }, metadadosAcademicos: { titulo: 'TG teste' } });
    state.salvar();
    state.carregarDocumento({ blocks: [], estilo: { id: 'artbook', versao: 1 } });
    assert.equal(state.carregar({ paragrafo: {} }), true);
    assert.equal(state.doc.estilo.id, 'tg-ita');
    assert.deepEqual(state.doc.metadadosAcademicos, { titulo: 'TG teste' });
    assert.equal(state.doc.blocks[0].dados.texto, 'texto intacto');
  } finally {
    if (anterior === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = anterior;
  }
});

test('adiciona fonte TikZ em subfiguras antigas sem campo tikz', () => {
  state.carregarDocumento({ blocks: [{
    id: 'prancha-teste', tipo: 'prancha', dados: { linhas: [{
      id: 'linha-teste', figura: { tipo: 'tikz', imagem: 'imagens/desenho.png' }, codigo: null,
    }] },
  }], estilo: { id: 'fapesp', versao: 1 } });

  assert.equal(state.updateDados('prancha-teste', 'linhas.linha-teste.figura.tikz', '\\\\begin{tikzpicture}\\\\end{tikzpicture}'), true);
  assert.equal(state.lerDados(state.blocoPorId('prancha-teste'), 'linhas.linha-teste.figura.tikz'), '\\\\begin{tikzpicture}\\\\end{tikzpicture}');
});
