import test from 'node:test';
import assert from 'node:assert/strict';
import { desenhoCuda, modeloCuda } from './cuda.mts';

test('lineariza 2 blocos de 4 threads e aplica i < n', () => {
  const m = modeloCuda({ dimensao: '1D', gridX: '2', blocoX: '4', n: '6' });
  assert.deepEqual(m.threads.map(t => t.indice), [0,1,2,3,4,5,6,7]);
  assert.deepEqual(m.threads.map(t => t.valida), [true,true,true,true,true,true,false,false]);
});

test('calcula coordenadas row-major para domínios 2D e 3D', () => {
  const d2 = modeloCuda({ dimensao: '2D', gridX: '2', gridY: '1', blocoX: '2', blocoY: '2' });
  assert.deepEqual(d2.threads.map(t => [t.global[0], t.global[1], t.indice]), [[0,0,0],[1,0,1],[0,1,4],[1,1,5],[2,0,2],[3,0,3],[2,1,6],[3,1,7]]);
  const d3 = modeloCuda({ dimensao: '3D', gridX: '1', gridY: '1', gridZ: '2', blocoX: '2', blocoY: '2', blocoZ: '1' });
  assert.deepEqual(d3.threads.map(t => [t.global[0], t.global[1], t.global[2], t.indice]), [[0,0,0,0],[1,0,0,1],[0,1,0,2],[1,1,0,3],[0,0,1,4],[1,0,1,5],[0,1,1,6],[1,1,1,7]]);
});

test('avisa ao exceder limite sem omitir silenciosamente threads', () => {
  const m = desenhoCuda({ dimensao:'1D', gridX:'9', blocoX:'8' });
  assert.match(m.erro, /72 threads excede o limite visual de 64/);
  assert.equal(m.threads.length, 0);
  assert.match(m.erro, /nenhuma thread foi omitida/);
});

test('rejeita dimensão digitada inválida e eixos incompatíveis sem zerar dados', () => {
  assert.match(modeloCuda({ dimensao:'1D', gridX:'foo', blocoX:'4' }).erro, /inteiro entre 1 e 64/);
  assert.equal(modeloCuda({ dimGrid:'1D', dimBloco:'2D', gridY:'1', blocoX:'1', blocoY:'2' }).threads.length, 2);
  assert.match(modeloCuda({ dimGrid:'1D', dimBloco:'2D', gridY:'2', blocoY:'2' }).erro, /gridDim.y está configurado/);
});

// --- Revisão: as métricas são FONTE ÚNICA e as bordas do modelo são explícitas.
import { MEDIDAS_CUDA, proporcaoDoDesenho } from './cuda.mts';

test('as métricas do desenho alimentam a regra de proporção', () => {
  // 1 bloco de 1 thread: altura = topo + 1*(1*(altura+vaoY)+extra); largura = célula + 2*vaoX.
  const grid = [1, 1, 1];
  const bloco = [1, 1, 1];
  const esperado = (MEDIDAS_CUDA.topo + 1 * (1 * (MEDIDAS_CUDA.celulaAltura + MEDIDAS_CUDA.vaoY)
    + MEDIDAS_CUDA.alturaFatiaExtra)) / (MEDIDAS_CUDA.celulaLargura + 2 * MEDIDAS_CUDA.vaoX);
  assert.equal(proporcaoDoDesenho(grid, bloco), esperado);
  assert.ok(proporcaoDoDesenho([4, 1, 1], [4, 1, 1]) < proporcaoDoDesenho([1, 4, 1], [1, 4, 1]),
    'um desenho alto é mais desproporcional que um largo');
});

test('recusa n inválido e dimensão acima do máximo, com mensagem objetiva', () => {
  assert.match(modeloCuda({ dimensao: '1D', gridX: '2', blocoX: '2', n: 'abc' }).erro,
    /n deve ser um inteiro não negativo/u);
  assert.match(modeloCuda({ dimensao: '1D', gridX: '2', blocoX: '2', n: '-1' }).erro,
    /n deve ser um inteiro não negativo/u);
  assert.match(modeloCuda({ dimensao: '1D', gridX: '65', blocoX: '1' }).erro,
    new RegExp(`entre 1 e ${MEDIDAS_CUDA.dimensaoMaxima}`, 'u'));
  // n vazio remove a regra: todas as threads valem.
  assert.equal(modeloCuda({ dimensao: '1D', gridX: '2', blocoX: '4', n: '' }).threads.every((t) => t.valida), true);
});

test('os modos trocam o rótulo da célula, sem mudar as coordenadas', () => {
  const dados = { dimensao: '1D', gridX: '2', blocoX: '2', rotuloTrabalho: 'célula' };
  const indices = desenhoCuda({ ...dados, modo: 'indices' }).cells[3];
  const estrutura = desenhoCuda({ ...dados, modo: 'estrutura' }).cells[3];
  const trabalho = desenhoCuda({ ...dados, modo: 'trabalho' }).cells[3];
  assert.equal(indices.label, 'b1·t1\ni=3');
  assert.equal(estrutura.label, 'b1/t1');
  assert.equal(trabalho.label, 'célula 3');
  assert.deepEqual(estrutura.global, indices.global);
  assert.deepEqual(trabalho.block, indices.block);
});

test('3D separa uma fatia por camada z, e 1D/2D têm uma só', () => {
  assert.equal(desenhoCuda({ dimensao: '3D', gridZ: '2', blocoZ: '2' }).fatias.length, 4);
  assert.equal(desenhoCuda({ dimensao: '2D', gridX: '2', blocoX: '2' }).fatias.length, 1);
});

