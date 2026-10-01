// filepath: web/bancada.test.mjs
// Testes da bancada (tema e painel). Só o módulo puro: `bancada.mjs` não toca
// no DOM, então roda no Node sem dublê nenhum.
//
//   node --test web/bancada.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BANCADA_PADRAO,
  PAINEL,
  TEMA,
  alternarPainel,
  alternarTema,
  atributosDaBancada,
  letraDoBloco,
  normalizarBancada,
  painelRecolhido,
  rotuloDoTema,
  temaEscuro,
} from './bancada.mjs';

test('padrão é a bancada clara com o painel aberto', () => {
  assert.deepEqual(BANCADA_PADRAO, { tema: TEMA.CLARO, painel: PAINEL.ABERTO });
});

test('lixo vira o padrão, sem estourar', () => {
  const padrao = { ...BANCADA_PADRAO };
  for (const entrada of [null, undefined, 0, '', 'nao e json', '{', [], true]) {
    assert.deepEqual(normalizarBancada(entrada), padrao, `entrada: ${String(entrada)}`);
  }
});

test('valor desconhecido cai no padrão, campo a campo', () => {
  assert.deepEqual(
    normalizarBancada({ tema: 'azul', painel: 'recolhido' }),
    { tema: TEMA.CLARO, painel: PAINEL.RECOLHIDO },
  );
  assert.deepEqual(
    normalizarBancada({ tema: TEMA.ESCURO, painel: 'meio-aberto' }),
    { tema: TEMA.ESCURO, painel: PAINEL.ABERTO },
  );
});

test('o que foi salvo como JSON volta igual', () => {
  const salvo = JSON.stringify({ tema: TEMA.ESCURO, painel: PAINEL.RECOLHIDO });
  assert.deepEqual(normalizarBancada(salvo), { tema: TEMA.ESCURO, painel: PAINEL.RECOLHIDO });
});

test('alternar o tema vai e volta', () => {
  const escuro = alternarTema(BANCADA_PADRAO);
  assert.equal(escuro.tema, TEMA.ESCURO);
  assert.equal(alternarTema(escuro).tema, TEMA.CLARO);
});

test('alternar o painel vai e volta', () => {
  const recolhido = alternarPainel(BANCADA_PADRAO);
  assert.equal(recolhido.painel, PAINEL.RECOLHIDO);
  assert.equal(alternarPainel(recolhido).painel, PAINEL.ABERTO);
});

test('alternar não muta o estado recebido', () => {
  const antes = { ...BANCADA_PADRAO };
  const copia = { ...antes };
  alternarTema(antes);
  alternarPainel(antes);
  assert.deepEqual(antes, copia);
});

test('os dois eixos são independentes', () => {
  // Recolher o painel não pode mexer no tema — era o defeito do mockup, onde o
  // trilho era um "arranjo" e não um estado à parte.
  const estado = alternarPainel(alternarTema(BANCADA_PADRAO));
  assert.deepEqual(estado, { tema: TEMA.ESCURO, painel: PAINEL.RECOLHIDO });
  assert.equal(alternarTema(estado).painel, PAINEL.RECOLHIDO);
  assert.equal(alternarPainel(estado).tema, TEMA.ESCURO);
});

test('os atalhos concordam com o estado', () => {
  assert.equal(temaEscuro(BANCADA_PADRAO), false);
  assert.equal(temaEscuro(alternarTema(BANCADA_PADRAO)), true);
  assert.equal(painelRecolhido(BANCADA_PADRAO), false);
  assert.equal(painelRecolhido(alternarPainel(BANCADA_PADRAO)), true);
});

test('o rótulo do botão diz para onde o clique leva', () => {
  assert.equal(rotuloDoTema(BANCADA_PADRAO), 'escuro');
  assert.equal(rotuloDoTema(alternarTema(BANCADA_PADRAO)), 'claro');
});

test('os atributos do <html> são sempre estes dois', () => {
  assert.deepEqual(atributosDaBancada(BANCADA_PADRAO), {
    'data-tema': 'claro',
    'data-painel': 'aberto',
  });
  assert.deepEqual(atributosDaBancada(alternarPainel(alternarTema(BANCADA_PADRAO))), {
    'data-tema': 'escuro',
    'data-painel': 'recolhido',
  });
});

test('a letra do trilho vem do rótulo do bloco', () => {
  assert.equal(letraDoBloco('Código'), 'C');
  assert.equal(letraDoBloco('  parágrafo '), 'P');
  assert.equal(letraDoBloco(''), '');
  assert.equal(letraDoBloco(null), '');
  assert.equal(letraDoBloco(undefined), '');
});

test('a letra do trilho não parte caractere fora do BMP', () => {
  // `texto[0]` devolvia meio par substituto ('\ud83d'), que o navegador desenha
  // como � — o oposto do que a função promete ("para o trilho não mentir").
  assert.equal(letraDoBloco('🔬 Laboratório'), '🔬');
  assert.equal([...letraDoBloco('🔬 Laboratório')].length, 1,
    'a letra tem de ser UM ponto de código, não meia unidade UTF-16');
  assert.equal(letraDoBloco('𝔸lgebra'), '𝔸');
});
