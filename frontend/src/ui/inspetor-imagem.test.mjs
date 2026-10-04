import test from 'node:test';
import assert from 'node:assert/strict';
import { criarCartaoDeImagem } from './inspetor-imagem.ts';

function criarElementosImagem({
  isConnected = true,
  complete = true,
  naturalWidth = 640,
  naturalHeight = 480,
} = {}) {
  const listeners = new Map();
  const meta = { textContent: 'Carregando dimensões e tamanho…' };
  const preview = {
    complete,
    naturalWidth,
    naturalHeight,
    addEventListener(tipo, callback) { listeners.set(tipo, callback); },
  };
  const cartao = {
    isConnected,
    querySelector(seletor) {
      if (seletor === '.inspetor-imagem-meta') return meta;
      if (seletor === 'img') return preview;
      return null;
    },
  };
  const elInspetor = {
    querySelector: (seletor) => seletor === '[data-imagem-cartao]' ? cartao : null,
  };
  return { elInspetor, cartao, meta, preview, listeners };
}

function resposta({ ok = true, bytes = null } = {}) {
  return {
    ok,
    headers: { get: (nome) => nome === 'Content-Length' ? bytes : null },
  };
}

test('cartão mostra preview e link só para URL HTTP(S), escapando valores HTML', () => {
  const { elInspetor } = criarElementosImagem();
  const cartao = criarCartaoDeImagem({ elInspetor, baseURI: () => 'https://artbook.test/editor' });
  const html = cartao.html('/imagem.png', 'linhas.x.figura.imagem" onerror="alert(1)');

  assert.match(html, /src="https:\/\/artbook\.test\/imagem\.png"/);
  assert.match(html, /target="_blank" rel="noopener noreferrer">Ver original/);
  assert.match(html, /data-upload-select="linhas\.x\.figura\.imagem&quot; onerror=&quot;alert\(1\)"/);
  assert.match(cartao.html('javascript:alert(1)', 'imagem'), /Caminho da imagem inválido/);
  assert.doesNotMatch(cartao.html('data:image\/png;base64,abc', 'imagem'), /<img|<a href=/);
});

test('metadados formatam dimensões e tamanho em KB com localidade pt-BR', async () => {
  const dom = criarElementosImagem();
  const cartao = criarCartaoDeImagem({
    elInspetor: dom.elInspetor,
    baseURI: () => 'https://artbook.test/',
    buscar: async (_url, init) => {
      assert.deepEqual(init, { method: 'HEAD' });
      return resposta({ bytes: '2048' });
    },
  });

  cartao.carregarMetadados('/figura.png', 2, () => 2);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(dom.meta.textContent, '640 × 480 px · 2 KB');
});

test('HTTP não-ok e falha de fetch preservam os textos de fallback', async (t) => {
  await t.test('resposta HTTP não-ok', async () => {
    const dom = criarElementosImagem();
    const cartao = criarCartaoDeImagem({
      elInspetor: dom.elInspetor,
      baseURI: () => 'https://artbook.test/',
      buscar: async () => resposta({ ok: false, bytes: '5000' }),
    });
    cartao.carregarMetadados('/figura.png', 1, () => 1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(dom.meta.textContent, '640 × 480 px · tamanho indisponível');
  });

  await t.test('erro de rede', async () => {
    const dom = criarElementosImagem();
    const cartao = criarCartaoDeImagem({
      elInspetor: dom.elInspetor,
      baseURI: () => 'https://artbook.test/',
      buscar: async () => { throw new Error('offline'); },
    });
    cartao.carregarMetadados('/figura.png', 1, () => 1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(dom.meta.textContent, '640 × 480 px · tamanho indisponível');
  });

  await t.test('imagem quebrada e Content-Length ausente', async () => {
    const dom = criarElementosImagem({ naturalWidth: 0, naturalHeight: 0 });
    const cartao = criarCartaoDeImagem({
      elInspetor: dom.elInspetor,
      baseURI: () => 'https://artbook.test/',
      buscar: async () => resposta(),
    });
    cartao.carregarMetadados('/figura.png', 1, () => 1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(dom.meta.textContent, 'imagem não encontrada · tamanho indisponível');
  });
});

test('resposta tardia não altera cartão de outra versão ou já desconectado', async (t) => {
  await t.test('a versão mudou', async () => {
    const dom = criarElementosImagem({ complete: false });
    let concluir;
    const cartao = criarCartaoDeImagem({
      elInspetor: dom.elInspetor,
      baseURI: () => 'https://artbook.test/',
      buscar: () => new Promise((resolve) => { concluir = resolve; }),
    });
    let versaoAtual = 4;
    cartao.carregarMetadados('/figura.png', 4, () => versaoAtual);
    versaoAtual = 5;
    concluir(resposta({ bytes: '1024' }));
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(dom.meta.textContent, 'Carregando dimensões e tamanho…');
  });

  await t.test('o cartão foi desconectado', async () => {
    const dom = criarElementosImagem({ complete: false });
    let concluir;
    const cartao = criarCartaoDeImagem({
      elInspetor: dom.elInspetor,
      baseURI: () => 'https://artbook.test/',
      buscar: () => new Promise((resolve) => { concluir = resolve; }),
    });
    cartao.carregarMetadados('/figura.png', 4, () => 4);
    dom.cartao.isConnected = false;
    concluir(resposta({ bytes: '1024' }));
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(dom.meta.textContent, 'Carregando dimensões e tamanho…');
  });
});

test('caminho inválido informa indisponibilidade sem fazer requisição', () => {
  const dom = criarElementosImagem();
  let requisicoes = 0;
  const cartao = criarCartaoDeImagem({
    elInspetor: dom.elInspetor,
    baseURI: () => 'https://artbook.test/',
    buscar: async () => { requisicoes += 1; return resposta(); },
  });
  cartao.carregarMetadados('javascript:alert(1)', 1, () => 1);
  assert.equal(dom.meta.textContent, 'Imagem indisponível');
  assert.equal(requisicoes, 0);
});
