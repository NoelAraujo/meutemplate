// filepath: web/src/blocks/prancha.test.mjs
// Testes dos MODELOS da prancha. Módulo puro: nada de DOM aqui (a persistência
// e o paginador dependem disso), então a grade de cada mockup pode ser conferida
// no Node — inclusive a soma dos spans, que é o que o `.cls` valida ao compilar.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODELO, MODELOS, capacidadeDoModelo, gradeDoModelo, linhasComFigura, modeloPorId,
  normalizarPrancha, novaLinhaPrancha, recorteAtivo, repartirEmColunas,
} from './prancha.mjs';

const figura = (imagem) => ({ imagem, figuraLargura: '1', legendaFigura: '', credito: '', etiqueta: '' });
const linha = (id, imagem) => ({ id, figura: figura(imagem), codigo: null });

test('todo modelo de grade fecha as 12 colunas em cada linha', () => {
  for (const modelo of MODELOS.filter((m) => m.tipo === 'grade')) {
    modelo.grade.forEach((spans, i) => {
      const soma = spans.reduce((a, b) => a + b, 0);
      assert.equal(soma, 12, `${modelo.id}: a linha ${i} soma ${soma}, não 12`);
      assert.ok(spans.every((s) => s >= 1), `${modelo.id}: span inválido em ${spans}`);
    });
  }
});

test('a capacidade declarada é o número de slots do modelo', () => {
  for (const modelo of MODELOS.filter((m) => m.tipo === 'grade')) {
    const slots = modelo.grade.flat().length;
    assert.equal(modelo.capacidade, slots, `${modelo.id}: capacidade ≠ slots`);
  }
  // Os modelos de colunas desenham TODAS as figuras que couberem; a capacidade
  // é o teto que o aviso usa.
  assert.equal(capacidadeDoModelo(modeloPorId(MODELO.MOSAICO)), 5);
  assert.equal(capacidadeDoModelo(modeloPorId(MODELO.LIVRE)), null);
});

test('modelo desconhecido (documento antigo) cai no Livre, e o id válido é preservado', () => {
  assert.equal(modeloPorId('nao-existe').id, MODELO.LIVRE);
  assert.equal(modeloPorId(undefined).id, MODELO.LIVRE);
  assert.equal(modeloPorId(MODELO.GRADE_3X2).id, MODELO.GRADE_3X2);

  const antiga = { tipo: 'prancha', dados: { tema: 'claro', linhas: [linha('l1', 'a.png')] } };
  assert.equal(normalizarPrancha(antiga).dados.modelo, MODELO.LIVRE);

  const nova = { tipo: 'prancha', dados: { modelo: MODELO.MOSAICO, linhas: [linha('l1', 'a.png')] } };
  assert.equal(normalizarPrancha(nova).dados.modelo, MODELO.MOSAICO);
});

test('linhasComFigura pega só quem tem figura, na ordem', () => {
  const dados = { linhas: [linha('l1', 'a.png'), { id: 'l2', figura: null, codigo: {} }, linha('l3', 'b.png')] };
  assert.deepEqual(linhasComFigura(dados).map((l) => l.id), ['l1', 'l3']);
  assert.deepEqual(linhasComFigura({}), []);
});

test('o mosaico em faixas cresce: uma linha de largura inteira por figura', () => {
  const modelo = modeloPorId(MODELO.FAIXAS);
  assert.deepEqual(gradeDoModelo(modelo, 2), [[12], [12]]);
  assert.deepEqual(gradeDoModelo(modelo, 4), [[12], [12], [12], [12]]);
  assert.deepEqual(gradeDoModelo(modelo, 0), []);
  // Ele desenha TODAS as figuras: sem teto, sem aviso de capacidade.
  assert.equal(capacidadeDoModelo(modelo), null);
  assert.equal(recorteAtivo({ modelo: MODELO.FAIXAS, recorte: true }), true);
  // Os modelos de grade continuam com a grade fixa, mesmo com mais figuras.
  assert.deepEqual(gradeDoModelo(modeloPorId(MODELO.GRADE_2X2), 9), [[6, 6], [6, 6]]);
});

test('o mosaico deixa a primeira figura sozinha e empilha o resto na outra coluna', () => {
  const modelo = modeloPorId(MODELO.MOSAICO);
  const colunas = repartirEmColunas([1, 2, 3, 4, 5].map((n) => ({ n })), modelo);
  assert.deepEqual(colunas.map((c) => c.map((f) => f.n)), [[1], [2, 3, 4, 5]]);
});

test('sem destaque, as colunas recebem as figuras alternadas', () => {
  const modelo = modeloPorId(MODELO.COLUNA_DUPLA);
  const colunas = repartirEmColunas([1, 2, 3, 4, 5].map((n) => ({ n })), modelo);
  assert.deepEqual(colunas.map((c) => c.map((f) => f.n)), [[1, 3, 5], [2, 4]]);
});

test('novaLinhaPrancha cria a célula de figura com a etiqueta e a de código vazia', () => {
  const soFigura = novaLinhaPrancha('figura');
  assert.equal(soFigura.codigo, null);
  assert.equal(soFigura.figura.etiqueta, '');
  const soCodigo = novaLinhaPrancha('codigo');
  assert.equal(soCodigo.figura, null);
  assert.ok(soCodigo.codigo.linguagem);
});
