import test from 'node:test';
import assert from 'node:assert/strict';
import { criarTradutorBergamot, carregarArquivoModelo } from './traducao-bergamot.mts';

test('reutiliza pesos em cache sem repetir o download', async () => {
  const entries = new Map<string, Response>();
  const cache = { match: async (url: string) => entries.get(url)?.clone(), put: async (url: string, response: Response) => entries.set(url, response) };
  let downloads = 0;
  const options = { cache, baixar: async () => { downloads++; return new Uint8Array([1, 2, 3]).buffer; } };
  await carregarArquivoModelo('modelo', options);
  assert.deepEqual(new Uint8Array(await carregarArquivoModelo('modelo', options)), new Uint8Array([1, 2, 3]));
  assert.equal(downloads, 1);
});

test('cache indisponível não impede a tradução', async () => {
  const cache = { match: async () => { throw Error('storage bloqueado'); } };
  const result = await carregarArquivoModelo('modelo', { cache, baixar: async () => new Uint8Array([4]).buffer });
  assert.equal(new Uint8Array(result)[0], 4);
});

test('permite tentar novamente depois de falha no carregamento', async () => {
  let tentativas = 0;
  class Backing { async getTranslationModel() {} }
  class Translator {
    worker = Promise.resolve();
    async translate({ text }: { text: string }) { return { target: { text: `EN ${text}` } }; }
    async delete() {}
  }
  const traduzir = criarTradutorBergamot({ abrirCache: async () => null, carregarBiblioteca: async () => {
    if (++tentativas === 1) throw Error('rede');
    return { TranslatorBacking: Backing, LatencyOptimisedTranslator: Translator };
  } });
  await assert.rejects(traduzir('Texto'), /rede/);
  assert.equal(await traduzir('Texto'), 'EN Texto');
  assert.equal(await traduzir('Outro texto'), 'EN Outro texto');
  assert.equal(tentativas, 2);
});

test('serializa traduções para que um pedido não cancele outro no worker', async () => {
  let active = false;
  class Backing { async getTranslationModel() {} }
  class Translator {
    worker = Promise.resolve();
    async translate({ text }: { text: string }) {
      assert.equal(active, false);
      active = true;
      await new Promise(resolve => setTimeout(resolve, 5));
      active = false;
      return { target: { text } };
    }
    async delete() {}
  }
  const traduzir = criarTradutorBergamot({ abrirCache: async () => null, carregarBiblioteca: async () => ({ TranslatorBacking: Backing, LatencyOptimisedTranslator: Translator }) });
  assert.deepEqual(await Promise.all([traduzir('um'), traduzir('dois')]), ['um', 'dois']);
});
