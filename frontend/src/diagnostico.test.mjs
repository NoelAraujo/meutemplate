import test from 'node:test';
import assert from 'node:assert/strict';
import {
  exportarDiagnosticos,
  limparDiagnosticos,
  registrarDiagnostico,
  ultimosDiagnosticos,
} from './diagnostico.mts';

const CHAVE = 'artbook-diagnosticos-v1';

function comStorage(callback, valorInicial = null) {
  const anterior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const dados = new Map(valorInicial === null ? [] : [[CHAVE, valorInicial]]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (chave) => dados.get(chave) ?? null,
      setItem: (chave, valor) => dados.set(chave, String(valor)),
      removeItem: (chave) => dados.delete(chave),
    },
  });
  try {
    callback(dados);
  } finally {
    if (anterior) Object.defineProperty(globalThis, 'localStorage', anterior);
    else delete globalThis.localStorage;
  }
}

test('diagnóstico funciona sem localStorage e não interrompe a aplicação', () => {
  const anterior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  delete globalThis.localStorage;
  try {
    assert.equal(registrarDiagnostico('teste', 'evento').evento, 'evento');
    assert.deepEqual(ultimosDiagnosticos(), []);
    limparDiagnosticos();
  } finally {
    if (anterior) Object.defineProperty(globalThis, 'localStorage', anterior);
  }
});

test('ignora storage inválido e substitui o conteúdo ao registrar', () => {
  comStorage((dados) => {
    assert.deepEqual(ultimosDiagnosticos(), []);
    registrarDiagnostico('teste', 'evento', { tentativa: 1 });
    const registros = JSON.parse(dados.get(CHAVE));
    assert.equal(registros.length, 1);
    assert.equal(registros[0].tentativa, 1);
  }, '{inválido');
});

test('mantém no máximo 500 registros mais recentes', () => {
  const existentes = Array.from({ length: 500 }, (_, indice) => ({
    instante: new Date(indice).toISOString(), area: 'teste', evento: `evento-${indice}`,
  }));
  comStorage((dados) => {
    registrarDiagnostico('teste', 'novo');
    const registros = JSON.parse(dados.get(CHAVE));
    assert.equal(registros.length, 500);
    assert.equal(registros[0].evento, 'evento-1');
    assert.equal(registros.at(-1).evento, 'novo');
    assert.equal(ultimosDiagnosticos(2).length, 2);
    assert.equal(JSON.parse(exportarDiagnosticos()).length, 500);
    limparDiagnosticos();
    assert.equal(dados.has(CHAVE), false);
  }, JSON.stringify(existentes));
});
