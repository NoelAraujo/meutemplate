// filepath: web/src/blocks/diagrama-cuda.test.mjs
// Revisão do bloco CUDA: numeração/etiqueta, legenda sem palavra repetida e
// `.tex` que compila nos perfis ABNT (sem `\sidecaption`, que só existe no
// artbook.cls). São os pontos que a folha e a exportação precisam concordar.

import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarDomFalso } from '../test-dom.mts';

instalarDomFalso();
// O registry guarda só o stub: o renderer do CUDA é um chunk opcional.
const { registrarRenderizadoresOpcionais } = await import('../test-registry.mts');
registrarRenderizadoresOpcionais();
const { blocks } = await import('./registry.ts');
const { numerarBlocos } = await import('../paginar/numeracao.ts');
const { CATALOGO } = await import('./catalogo.mts');

const bloco = (dados = {}) => ({
  id: 'cuda1', tipo: 'diagrama-cuda',
  dados: { ...CATALOGO.find((tipo) => tipo.tipo === 'diagrama-cuda').defaults, ...dados },
});

test('o diagrama é numerado como Diagrama e registra a etiqueta', () => {
  const documento = {
    estilo: { id: 'artbook', versao: 1 },
    blocks: [
      { id: 'cap', tipo: 'capitulo', dados: { numero: '', prefixo: '', titulo: 'Capítulo' } },
      bloco({ gridX: '2', blocoX: '4', etiqueta: 'fig:cuda' }),
    ],
  };
  const { numeros, rotulos } = numerarBlocos(documento);
  assert.equal(numeros.get('cuda1'), 'Diagrama 1');
  assert.equal(rotulos.get('fig:cuda')?.nome, 'Diagrama');
  assert.equal(rotulos.get('fig:cuda')?.numero, '1');
});

test('a legenda da folha não repete a palavra do número', () => {
  const def = blocks['diagrama-cuda'];
  const ctx = { numeros: new Map([['cuda1', 'Diagrama 1']]), perfil: 'artbook' };
  const html = def.fatias(bloco({ legenda: 'Threads do bloco' }), ctx)[0].html;
  assert.match(html, /Diagrama 1: Threads do bloco/u);
  assert.doesNotMatch(html, /Diagrama Diagrama/u);
  assert.doesNotMatch(html, /Diagrama Figura/u);
});

test('no perfil ABNT o .tex não usa \\sidecaption e mantém a etiqueta', () => {
  const def = blocks['diagrama-cuda'];
  const tex = def.toTeX(bloco({ legenda: 'Threads', etiqueta: 'fig:cuda', gridX: '2', blocoX: '4' }),
    { perfil: 'tg-ita', numeros: new Map([['cuda1', 'Diagrama 1']]) });
  assert.doesNotMatch(tex, /\\sidecaption/u, 'sidecaption só existe no artbook.cls');
  assert.match(tex, /\\label\{fig:cuda\}/u);
  assert.match(tex, /\\begin\{sidefigure\}/u);
  assert.match(tex, /Diagrama~?\\thefigure/u);
  assert.match(tex, /Threads/u);
});

test('no Artbook o .tex continua com o \\sidecaption da classe', () => {
  const def = blocks['diagrama-cuda'];
  const tex = def.toTeX(bloco({ legenda: 'Threads', etiqueta: 'fig:cuda' }),
    { perfil: 'artbook', numeros: new Map([['cuda1', 'Diagrama 1']]) });
  assert.match(tex, /\\sidecaption/u);
  assert.match(tex, /\\label\{fig:cuda\}/u);
});

test('configuração inválida não gera figura quebrada no .tex', () => {
  const def = blocks['diagrama-cuda'];
  const tex = def.toTeX(bloco({ gridX: '9', blocoX: '8' }), { perfil: 'tg-ita' });
  assert.doesNotMatch(tex, /\\begin\{sidefigure\}/u);
  assert.doesNotMatch(tex, /\\begin\{tikzpicture\}/u);
  assert.match(tex, /não gerado/u);
  // Na folha, o aviso ocupa o lugar do desenho.
  const html = def.fatias(bloco({ gridX: '9', blocoX: '8' }), { numeros: new Map() })[0].html;
  assert.match(html, /cuda-aviso/u);
  assert.doesNotMatch(html, /<svg class="cuda-svg"/u);
});

test('o SVG carrega descrição acessível e o título do autor', () => {
  const def = blocks['diagrama-cuda'];
  const html = def.fatias(bloco({
    titulo: 'Grid 1D', descricao: 'Dois blocos de quatro threads.', gridX: '2', blocoX: '4',
  }), { numeros: new Map([['cuda1', 'Diagrama 1']]) })[0].html;
  assert.match(html, /role="img"/u);
  assert.match(html, /<desc>Dois blocos de quatro threads\./u);
  assert.match(html, /<title>Grid 1D<\/title>/u);
});
