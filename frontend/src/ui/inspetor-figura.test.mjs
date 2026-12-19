import assert from 'node:assert/strict';
import test from 'node:test';
import { criarControleFigura } from './inspetor-figura.mts';

test('busca única por equação em andamento e descarte de resposta do LaTeX anterior', async () => {
  const bloco = { id: 'a', dados: { latex: 'x' } };
  const caixa = {};
  const pedidos = [];
  const controle = criarControleFigura({
    elInspetor: { querySelector: () => caixa },
    estado: { blocoPorId: () => bloco },
    alvoDaFigura: () => bloco,
    consultar: latex => new Promise(resolve => pedidos.push({ latex, resolve })),
  });
  controle.buscarFigurasDaEquacao(bloco);
  controle.buscarFigurasDaEquacao(bloco);
  bloco.dados.latex = ' y ';
  controle.aoAlterarEquacao(bloco);
  assert.deepEqual(pedidos.map(p => p.latex), ['x', 'y']);
  pedidos[1].resolve({ erro: 'resposta atual' });
  await Promise.resolve();
  assert.match(caixa.outerHTML, /resposta atual/);
  pedidos[0].resolve({ erro: 'resposta antiga' });
  await Promise.resolve();
  controle.aoAlterarEquacao(bloco);
  assert.match(caixa.outerHTML, /resposta atual/);
  assert.equal(pedidos.length, 2);
});
