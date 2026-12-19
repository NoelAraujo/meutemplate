// filepath: web/src/ui/figura-gerador-painel.test.mjs
//
// O ciclo de vida da URL de objeto da prévia de imagem. O painel em si é
// wiring e tem verificação de navegador; aqui provamos que trocar a prévia
// revoga a URL anterior e que limpar/fechar revoga a atual (antes o Blob URL
// ficava vivo até descarregar a página).
import test from 'node:test';
import assert from 'node:assert/strict';

import { criarUrlDaPrevia } from './figura-gerador-painel.ts';

function apiFalsa() {
  const criadas = [];
  const revogadas = [];
  return {
    criadas,
    revogadas,
    api: {
      createObjectURL(blob) {
        const url = `blob:teste/${criadas.length + 1}`;
        criadas.push({ url, blob });
        return url;
      },
      revokeObjectURL(url) { revogadas.push(url); },
    },
  };
}

test('trocar a prévia revoga a URL anterior', () => {
  const { api, revogadas } = apiFalsa();
  const previa = criarUrlDaPrevia(api);
  const primeira = previa.definir({ nome: 'primeira' });
  const segunda = previa.definir({ nome: 'segunda' });
  assert.equal(primeira, 'blob:teste/1');
  assert.equal(segunda, 'blob:teste/2');
  assert.deepEqual(revogadas, [primeira]);
});

test('limpar/voltar/fechar revoga a URL atual e não repete', () => {
  const { api, revogadas } = apiFalsa();
  const previa = criarUrlDaPrevia(api);
  const url = previa.definir({ nome: 'atual' });
  previa.revogar();
  assert.deepEqual(revogadas, [url]);
  previa.revogar();
  assert.deepEqual(revogadas, [url], 'revogar duas vezes não chama de novo');
});

test('revogar sem prévia não chama a API', () => {
  const { api, revogadas } = apiFalsa();
  criarUrlDaPrevia(api).revogar();
  assert.deepEqual(revogadas, []);
});
