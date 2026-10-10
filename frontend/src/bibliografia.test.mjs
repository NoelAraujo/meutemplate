// Citação no texto — NBR 10520:2023.
//
// A edição de 2023 mudou a caixa da chamada: o sobrenome passa a ser grafado
// "em letras maiúsculas e minúsculas" dentro e fora dos parênteses. A sigla de
// instituição continua em caixa alta. Estes casos existem para que a regra
// antiga não volte por descuido: o perfil UNIP renderiza a lista de referências
// em caixa alta, e é fácil "consertar" a citação junto sem perceber.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autorNaCitacao, textoDaCitacao, autorNoTexto } from './bibliografia.ts';

const cita = (autor, ano = '2020') => textoDaCitacao({ autor, ano });

test('NBR 10520:2023 — sobrenome de pessoa em caixa de frase', () => {
  assert.equal(cita('SILVA, João da'), '(Silva, 2020)');
  assert.equal(cita('Silva, João da'), '(Silva, 2020)');
  assert.equal(cita('SILVA, João; SOUZA, Maria'), '(Silva; Souza, 2020)');
  assert.equal(cita('SILVA, João; SOUZA, Maria; LIMA, Ana'), '(Silva et al., 2020)');
});

test('NBR 10520:2023 — sigla de instituição continua em caixa alta', () => {
  assert.equal(cita('IBGE'), '(IBGE, 2020)');
  assert.equal(cita('FEAM'), '(FEAM, 2020)');
  
});

test('autor fora dos parênteses segue a mesma caixa', () => {
  assert.equal(autorNoTexto('SILVA, João da'), 'Silva');
  assert.equal(autorNoTexto('SILVA, João; SOUZA, Maria'), 'Silva; Souza');
  assert.equal(autorNoTexto('SILVA, João; SOUZA, Maria; LIMA, Ana'), 'Silva et al.');
  // Instituição (sem vírgula) sai como foi digitada, também no \citeonline.
  assert.equal(autorNoTexto('National Aeronautics and Space Administration'), 'National Aeronautics and Space Administration');
  assert.equal(autorNoTexto('IBGE'), 'IBGE');
});

test('sem autor, a chamada entra pelo título', () => {
  assert.equal(autorNaCitacao(''), '');
  assert.equal(textoDaCitacao({ titulo: 'Enciclopédia', ano: '1956' }), '(Enciclopédia, 1956)');
});

test('sem ano, a chamada usa s.d.', () => {
  assert.equal(textoDaCitacao({ autor: 'SILVA, João da' }), '(Silva, s.d.)');
});
