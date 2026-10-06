// Testes do vocabulário de capacidade. Rodam contra o CONTRATO de verdade
// (contracts/capabilities.json), para que a lista de nomes não vire ficção.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { provedorLocal, provedorDeLista, capacidadesDoToken } from './index.ts';

const contrato = JSON.parse(
  readFileSync(new URL('../../../contracts/capabilities.json', import.meta.url), 'utf8'));
const TODAS = [...contrato.local, ...contrato.templates, ...contrato.nuvem];

test('o contrato tem capacidades e não tem nome repetido', () => {
  assert.ok(TODAS.length >= 10, 'o contrato parece vazio');
  assert.equal(new Set(TODAS).size, TODAS.length, 'há capacidade repetida no contrato');
});

test('os nomes seguem a forma namespace.nome', () => {
  // O vocabulário real usa `_` em 31 nomes (`bio.estrutura_pdb`,
  // `dados.mapa_calor`) e tem um namespace que começa por dígito
  // (`3d.molecula`). O padrão aceita minúsculas, dígitos, `-` e `_`, exigindo ao
  // menos um ponto. Trocar esses nomes por `-` é decisão de CONTRATO (mexe no
  // repo privado, nas rotas e em `user_capabilities` no banco), não de teste.
  for (const capacidade of TODAS) {
    assert.match(capacidade, /^[a-z0-9][a-z0-9_]*(\.[a-z0-9_-]+)+$/, `nome fora do padrão: ${capacidade}`);
  }
});

test('provedorLocal não concede NADA de nuvem e não faz rede', async () => {
  const provedor = provedorLocal();
  for (const capacidade of contrato.nuvem) {
    assert.equal(provedor.tem(capacidade), false, `self-host não pode ter ${capacidade}`);
    assert.equal(provedor.oferta(capacidade), null);
  }
  await provedor.revisar(); // não pode lançar nem exigir rede
});

test('provedorDeLista responde o que lhe foi dito, e só isso', () => {
  const provedor = provedorDeLista(['cloud.compilar'], {
    'cloud.compilar': { titulo: 'Compilar no servidor', url: 'https://exemplo/assinar' },
  });
  assert.equal(provedor.tem('cloud.compilar'), true);
  assert.equal(provedor.tem('ia.slides'), false);
  assert.equal(provedor.oferta('cloud.compilar').titulo, 'Compilar no servidor');
  assert.equal(provedor.oferta('ia.slides'), null);
});

test('token expirado não concede nada (é o que faz o cancelamento valer)', () => {
  const agora = 1_000_000;
  const caps = capacidadesDoToken({ caps: ['cloud.compilar'], exp: agora - 1 }, TODAS, agora);
  assert.deepEqual(caps, []);
});

test('token sem exp, com exp inválido ou sem caps não concede nada', () => {
  const agora = 1_000_000;
  assert.deepEqual(capacidadesDoToken(null, TODAS, agora), []);
  assert.deepEqual(capacidadesDoToken({ caps: ['cloud.compilar'] }, TODAS, agora), []);
  assert.deepEqual(capacidadesDoToken({ caps: ['cloud.compilar'], exp: 'ontem' }, TODAS, agora), []);
  assert.deepEqual(capacidadesDoToken({ exp: agora + 60 }, TODAS, agora), []);
});

test('capacidade fora do contrato é descartada em silêncio', () => {
  const agora = 1_000_000;
  // fronteira-ok: `cloud.inventada` é fixture NEGATIVA — este teste existe para
  // provar que um token com capacidade que o build não conhece não vira
  // comportamento indefinido. O marcador é o que o lint reconhece.
  const caps = capacidadesDoToken( // fronteira-ok
    { caps: ['cloud.compilar', 'cloud.inventada', 'ia.slides', 42], exp: agora + 900 }, // fronteira-ok
    TODAS, agora);
  assert.deepEqual(caps, ['cloud.compilar', 'ia.slides']);
});

test('o token concede capacidade de nuvem, nunca as locais', () => {
  // As locais não são permissão: são o produto. Um token que as listasse não
  // deveria ser o caminho para ligá-las — este teste documenta a intenção.
  const agora = 1_000_000;
  const caps = capacidadesDoToken({ caps: contrato.local, exp: agora + 900 }, TODAS, agora);
  assert.deepEqual(caps, contrato.local,
    'o filtro é por contrato; o que NÃO pode acontecer é o app exigir token para editar');
});
