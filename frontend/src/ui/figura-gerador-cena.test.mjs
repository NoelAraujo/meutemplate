// filepath: web/src/ui/figura-gerador-cena.test.mjs
//
// A projeção da cena 3D. É conta pura, e é justamente a conta que erra em
// silêncio: um sinal trocado no eixo Y vira uma peça de cabeça para baixo, e um
// sinal trocado no Z faz a esfera de trás tapar a da frente. Nada disso aparece
// no console — só no retrato que vai para o PDF.
//
// As fixtures são as cenas REAIS do serviço (cubo, metano, superfície), com as
// cores e os raios que `/3d/geometria` devolve.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  corDoServico,
  girarPonto,
  normalizar,
  projetarCena,
  rotacaoInicial,
} from './figura-gerador-cena.mts';
import { criarVisualizador3D } from './figura-gerador-cena.ts';

/** O cubo de `3d.solido`: 8 vértices, 12 arestas, 8 esferas. */
const CUBO = {
  titulo: 'Sólido — cubo',
  pontos: [
    [-1.5, -1.5, -1.5], [-1.5, -1.5, 1.5], [-1.5, 1.5, -1.5], [-1.5, 1.5, 1.5],
    [1.5, -1.5, -1.5], [1.5, -1.5, 1.5], [1.5, 1.5, -1.5], [1.5, 1.5, 1.5],
  ],
  esferas: [
    { i: 0, r: 0.1, cor: [239, 68, 68], rotulo: '' },
    { i: 7, r: 0.1, cor: [239, 68, 68], rotulo: '' },
  ],
  arestas: [{ de: 0, para: 1, cor: [59, 130, 246], largura: 4 }],
};

test('cor do serviço vira rgb e o que não serve cai no cinza-azulado', () => {
  assert.equal(corDoServico([239, 68, 68]), 'rgb(239,68,68)');
  assert.equal(corDoServico([999, -20, 3.6]), 'rgb(255,0,4)');
  assert.equal(corDoServico(null), '#8892b0');
  assert.equal(corDoServico(['a', 'b', 'c']), '#8892b0');
  assert.equal(corDoServico([1, 2]), '#8892b0');
});

test('sem rotação o ponto não se mexe, e girar não muda a distância à origem', () => {
  assert.deepEqual(girarPonto([1, 2, 3], [0, 0, 0]), [1, 2, 3]);
  const [x, y, z] = girarPonto([1, 2, 3], [37, 61, 19]);
  const antes = Math.hypot(1, 2, 3);
  const depois = Math.hypot(x, y, z);
  assert.ok(Math.abs(antes - depois) < 1e-9, `raio mudou: ${antes} → ${depois}`);
});

test('girar 90° em Z leva o eixo X para o Y', () => {
  const [x, y] = girarPonto([1, 0, 0], [0, 0, 90]);
  assert.ok(Math.abs(x) < 1e-9);
  assert.ok(Math.abs(y - 1) < 1e-9);
});

test('a normalização põe o centro na origem e o maior lado em 10 unidades', () => {
  const { centro, escala } = normalizar(CUBO);
  assert.deepEqual(centro, [0, 0, 0]);
  // O cubo tem lado 3: 10/3 é o fator.
  assert.ok(Math.abs(escala - 10 / 3) < 1e-9);
});

test('cena pequena e cena grande caem no mesmo enquadramento', () => {
  // É o que faz a mesma projeção servir ao cubo de lado 3 e à superfície 8×8.
  const pequena = {
    pontos: [[-0.5, -0.5, 0], [0.5, 0.5, 0]],
    esferas: [{ i: 0, r: 0.1, cor: [1, 2, 3] }],
    arestas: [],
  };
  const grande = {
    pontos: [[-500, -500, 0], [500, 500, 0]],
    esferas: [{ i: 0, r: 100, cor: [1, 2, 3] }],
    arestas: [],
  };
  const a = projetarCena(pequena, { largura: 600, altura: 400, rotacao: [0, 0, 0] });
  const b = projetarCena(grande, { largura: 600, altura: 400, rotacao: [0, 0, 0] });
  assert.ok(Math.abs(a.esferas[0].x - b.esferas[0].x) < 1e-6);
  assert.ok(Math.abs(a.esferas[0].r - b.esferas[0].r) < 1e-6);
});

test('a cena ocupa o quadro sem sair dele', () => {
  const tela = projetarCena(CUBO, { largura: 600, altura: 400, rotacao: [20, 30, 0] });
  for (const esfera of tela.esferas) {
    assert.ok(esfera.x > 0 && esfera.x < 600, `x fora do quadro: ${esfera.x}`);
    assert.ok(esfera.y > 0 && esfera.y < 400, `y fora do quadro: ${esfera.y}`);
  }
});

test('a ordem de pintura põe o que está LONGE primeiro', () => {
  // Câmera em +z: `z` menor está mais longe. Se esta ordem inverter, a esfera
  // de trás tapa a da frente e a cena fica sem profundidade.
  const cena = {
    pontos: [[0, 0, -5], [0, 0, 5]],
    esferas: [{ i: 0, r: 0.5, cor: [1, 1, 1] }, { i: 1, r: 0.5, cor: [2, 2, 2] }],
    arestas: [],
  };
  const tela = projetarCena(cena, { largura: 400, altura: 400, rotacao: [0, 0, 0] });
  assert.equal(tela.esferas[0].cor, 'rgb(1,1,1)');
  assert.equal(tela.esferas[1].cor, 'rgb(2,2,2)');
});

test('a esfera mais perto da câmera aparece maior', () => {
  const cena = {
    pontos: [[0, 0, -5], [0, 0, 5]],
    esferas: [{ i: 0, r: 0.5, cor: [1, 1, 1] }, { i: 1, r: 0.5, cor: [2, 2, 2] }],
    arestas: [],
  };
  const tela = projetarCena(cena, { largura: 400, altura: 400, rotacao: [0, 0, 0] });
  assert.ok(tela.esferas[1].r > tela.esferas[0].r, 'a perspectiva não está sendo aplicada');
});

test('o eixo Y da tela cresce para CIMA', () => {
  // Em coordenadas de tela o Y cresce para baixo; na cena, para cima. Sem a
  // inversão, o crânio do corpo humano aparece embaixo dos pés.
  const cena = { pontos: [[0, 5, 0], [0, -5, 0]], esferas: [{ i: 0, r: 0.2 }, { i: 1, r: 0.2 }], arestas: [] };
  const tela = projetarCena(cena, { largura: 400, altura: 400, rotacao: [0, 0, 0] });
  assert.ok(tela.esferas[0].y < tela.esferas[1].y, 'o topo da cena ficou embaixo');
});

test('a aresta sai com espessura utilizável, e a esfera com raio mínimo', () => {
  // Um raio de 0 vira um ponto invisível; uma espessura de 0, um fio que o PNG
  // do PDF não imprime.
  const cena = { pontos: [[0, 0, 0], [0, 0, 0.001]], esferas: [{ i: 0, r: 0 }], arestas: [{ de: 0, para: 1, largura: 0 }] };
  const tela = projetarCena(cena, { largura: 400, altura: 400 });
  assert.ok(tela.esferas[0].r >= 1.5);
  assert.ok(tela.arestas[0].largura >= 0.8);
});

test('cena sem pontos avisa em vez de fingir que desenhou', () => {
  assert.equal(projetarCena({ pontos: [] }, { largura: 400, altura: 400 }).temGeometria, false);
  assert.equal(projetarCena(null, { largura: 400, altura: 400 }).temGeometria, false);
  assert.equal(projetarCena(CUBO, { largura: 400, altura: 400 }).temGeometria, true);
});

test('índice de esfera ou aresta fora da lista é ignorado, não quebra', () => {
  const cena = { pontos: [[0, 0, 0]], esferas: [{ i: 9, r: 1 }], arestas: [{ de: 0, para: 9 }] };
  const tela = projetarCena(cena, { largura: 400, altura: 400 });
  assert.equal(tela.esferas.length, 0);
  assert.equal(tela.arestas.length, 0);
});

test('a rotação inicial sempre tem três números', () => {
  assert.deepEqual(rotacaoInicial([20, 30, 0]), [20, 30, 0]);
  assert.deepEqual(rotacaoInicial([12]), [12, 0, 0]);
  assert.deepEqual(rotacaoInicial(null), [0, 0, 0]);
  assert.deepEqual(rotacaoInicial(['a', 'b', 'c']), [0, 0, 0]);
});

/**
 * Um DOM mínimo para exercitar o ciclo de vida do visualizador no Node.
 *
 * Não há WebGL aqui: `criarPalcoWebGL` estoura e o caminho real é o fallback
 * de canvas 2D — que é justamente quem anexa ao contêiner. Contar os
 * elementos criados e os filhos do contêiner denuncia a criação tardia.
 */
function montarDomFalso() {
  const criados = [];
  const documento = {
    createElement(tag) {
      const elemento = {
        tagName: String(tag).toUpperCase(),
        style: {},
        children: [],
        pai: null,
        addEventListener() {},
        appendChild(filho) {
          this.children.push(filho);
          filho.pai = this;
        },
        remove() {
          const pai = this.pai;
          if (!pai) return;
          const i = pai.children.indexOf(this);
          if (i >= 0) pai.children.splice(i, 1);
          this.pai = null;
        },
        setPointerCapture() {},
        releasePointerCapture() {},
        clientWidth: 640,
        clientHeight: 340,
      };
      if (tag === 'canvas') {
        // Sem contexto 2D de verdade: `definir` só precisa não desenhar.
        elemento.getContext = () => null;
      }
      criados.push(elemento);
      return elemento;
    },
  };
  return { documento, criados };
}

test('destruir antes de o import resolver não cria nem anexa palco tardio', async () => {
  const { documento, criados } = montarDomFalso();
  const documentoAnterior = globalThis.document;
  globalThis.document = documento;
  try {
    const visualizador = criarVisualizador3D();
    assert.equal(visualizador.elemento.children.length, 0, 'o contêiner sai vazio na hora');
    visualizador.destruir();

    const criadosDepoisDeDestruir = criados.length;
    // `retrato()` espera o import dinâmico: aqui o callback tardio já rodou.
    assert.equal(await visualizador.retrato(), null);
    assert.equal(visualizador.elemento.children.length, 0, 'nenhum canvas foi anexado');
    assert.equal(criados.length, criadosDepoisDeDestruir, 'nada foi criado depois de destruir');
  } finally {
    globalThis.document = documentoAnterior;
  }
});

test('a criação normal devolve o contêiner na hora e liga o palco quando o import resolve', async () => {
  const { documento } = montarDomFalso();
  const documentoAnterior = globalThis.document;
  globalThis.document = documento;
  try {
    const visualizador = criarVisualizador3D();
    assert.equal(visualizador.elemento.children.length, 0, 'antes do import o contêiner está vazio');

    // Força a espera pelo import dinâmico e confirma que o palco assumiu.
    assert.equal(await visualizador.retrato(), null);
    assert.equal(visualizador.elemento.children.length, 1, 'o palco foi anexado');
    assert.deepEqual(visualizador.rotacao(), [0, 0, 0]);

    visualizador.destruir();
    assert.equal(visualizador.elemento.children.length, 0, 'destruir solta o palco');
  } finally {
    globalThis.document = documentoAnterior;
  }
});
