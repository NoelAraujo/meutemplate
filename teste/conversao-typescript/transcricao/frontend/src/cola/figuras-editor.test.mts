import test from 'node:test';
import assert from 'node:assert/strict';
import { caminhoFiguraP2P, criarResolutorFigurasP2P, hashDaFiguraP2P } from './figuras-editor.mts';

const hash = 'a'.repeat(64);

test('reconhece apenas caminhos P2P com SHA-256 hexadecimal', () => {
  assert.equal(hashDaFiguraP2P(caminhoFiguraP2P(hash)), hash);
  assert.equal(hashDaFiguraP2P('imagens/local.png'), null);
  assert.equal(hashDaFiguraP2P('artbook-p2p:curto'), null);
});

test('resolve figura e célula de prancha sem alterar o documento salvo', () => {
  const url = 'blob:artbook/figura';
  const resolver = criarResolutorFigurasP2P({ criarUrl: () => url, revogarUrl: () => {} });
  resolver.definir(hash, new Blob(['image']));
  const original = [
    { id: 'f', tipo: 'figura', dados: { imagem: caminhoFiguraP2P(hash) } },
    { id: 'p', tipo: 'prancha', dados: { linhas: [{ id: 'l', figura: { imagem: caminhoFiguraP2P(hash) } }] } },
  ];
  const renderizado = resolver.prepararBlocos(original);
  assert.equal(renderizado[0].dados.imagem, url);
  assert.equal(renderizado[1].dados.linhas[0].figura.imagem, url);
  assert.equal(original[0].dados.imagem, caminhoFiguraP2P(hash));
});

test('ao atualizar o blob revoga a URL anterior e fechar libera todas', () => {
  const criadas = [];
  const revogadas: string[] = [];
  const resolver = criarResolutorFigurasP2P({
    criarUrl: () => {
      const url = `blob:${criadas.length + 1}`;
      criadas.push(url);
      return url;
    },
    revogarUrl: (url) => revogadas.push(url),
  });
  resolver.definir(hash, new Blob(['one']));
  resolver.definir(hash, new Blob(['two']));
  assert.deepEqual(revogadas, ['blob:1']);
  resolver.fechar();
  assert.deepEqual(revogadas, ['blob:1', 'blob:2']);
});
