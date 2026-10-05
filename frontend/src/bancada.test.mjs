// filepath: web/src/bancada.test.mjs
// Testes da bancada (tema, painel e modo revista). Só o módulo puro:
// `bancada.mjs` não toca no DOM, então roda no Node sem dublê nenhum.
//
//   node --test web/bancada.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BANCADA_PADRAO,
  LARGURA_ESQ_FRACAO_MAX,
  LARGURA_ESQ_MIN,
  LARGURA_ESQ_PADRAO,
  PAINEL,
  REVISTA,
  TEMA,
  alternarPainel,
  alternarPainelEsq,
  alternarRevista,
  alternarTema,
  atributosDaBancada,
  letraDoBloco,
  limitesPainelEsq,
  normalizarBancada,
  painelRecolhido,
  painelEsqRecolhido,
  redimensionarPainelEsq,
  revistaLigada,
  rotuloDoTema,
  temaEscuro,
} from './bancada.mts';

test('padrão é a bancada clara, painéis abertos e revista desligada', () => {
  assert.deepEqual(BANCADA_PADRAO, {
    tema: TEMA.CLARO, painel: PAINEL.ABERTO, painelEsq: PAINEL.ABERTO,
    larguraEsq: LARGURA_ESQ_PADRAO, revista: REVISTA.NAO,
  });
});

test('lixo vira o padrão, sem estourar', () => {
  const padrao = { ...BANCADA_PADRAO };
  for (const entrada of [null, undefined, 0, '', 'nao e json', '{', [], true]) {
    assert.deepEqual(normalizarBancada(entrada), padrao, `entrada: ${String(entrada)}`);
  }
});

test('valor desconhecido cai no padrão, campo a campo', () => {
  const padrao = { painelEsq: PAINEL.ABERTO, larguraEsq: LARGURA_ESQ_PADRAO, revista: REVISTA.NAO };
  assert.deepEqual(
    normalizarBancada({ tema: 'azul', painel: 'recolhido' }),
    { tema: TEMA.CLARO, painel: PAINEL.RECOLHIDO, ...padrao },
  );
  assert.deepEqual(
    normalizarBancada({ tema: TEMA.ESCURO, painel: 'meio-aberto' }),
    { tema: TEMA.ESCURO, painel: PAINEL.ABERTO, ...padrao },
  );
  // Revista com valor inventado volta para desligado, sem derrubar o resto.
  assert.deepEqual(
    normalizarBancada({ tema: TEMA.ESCURO, painel: PAINEL.ABERTO, revista: 'mais-ou-menos' }),
    { tema: TEMA.ESCURO, painel: PAINEL.ABERTO, painelEsq: PAINEL.ABERTO, larguraEsq: LARGURA_ESQ_PADRAO, revista: REVISTA.NAO },
  );
});

test('o que foi salvo como JSON volta igual', () => {
  const estado = {
    tema: TEMA.ESCURO, painel: PAINEL.RECOLHIDO, painelEsq: PAINEL.RECOLHIDO,
    larguraEsq: 400, revista: REVISTA.SIM,
  };
  assert.deepEqual(normalizarBancada(JSON.stringify(estado)), estado);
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

test('painel esquerdo recolhe independentemente e o estado antigo abre por padrão', () => {
  const esquerdo = alternarPainelEsq(BANCADA_PADRAO);
  assert.equal(esquerdo.painelEsq, PAINEL.RECOLHIDO);
  assert.equal(esquerdo.painel, PAINEL.ABERTO);
  assert.equal(painelEsqRecolhido(esquerdo), true);
  assert.equal(alternarPainelEsq(esquerdo).painelEsq, PAINEL.ABERTO);
  assert.equal(normalizarBancada('{"painel":"recolhido"}').painelEsq, PAINEL.ABERTO);
});

test('alternar não muta o estado recebido', () => {
  const antes = { ...BANCADA_PADRAO };
  const copia = { ...antes };
  alternarTema(antes);
  alternarPainel(antes);
  alternarPainelEsq(antes);
  assert.deepEqual(antes, copia);
});

test('os dois eixos são independentes', () => {
  // Recolher o painel não pode mexer no tema — era o defeito do mockup, onde o
  // trilho era um "arranjo" e não um estado à parte.
  const estado = alternarPainel(alternarTema(BANCADA_PADRAO));
  assert.deepEqual(estado, {
    tema: TEMA.ESCURO, painel: PAINEL.RECOLHIDO, painelEsq: PAINEL.ABERTO,
    larguraEsq: LARGURA_ESQ_PADRAO, revista: REVISTA.NAO,
  });
  assert.equal(alternarTema(estado).painel, PAINEL.RECOLHIDO);
  assert.equal(alternarPainel(estado).tema, TEMA.ESCURO);
  assert.equal(alternarPainelEsq(estado).painel, PAINEL.RECOLHIDO);
});

test('os atalhos concordam com o estado', () => {
  assert.equal(temaEscuro(BANCADA_PADRAO), false);
  assert.equal(temaEscuro(alternarTema(BANCADA_PADRAO)), true);
  assert.equal(painelRecolhido(BANCADA_PADRAO), false);
  assert.equal(painelRecolhido(alternarPainel(BANCADA_PADRAO)), true);
  assert.equal(painelEsqRecolhido(BANCADA_PADRAO), false);
  assert.equal(revistaLigada(BANCADA_PADRAO), false);
  assert.equal(revistaLigada(alternarRevista(BANCADA_PADRAO)), true);
});

test('o modo revista vai e volta, e não mexe nos outros eixos', () => {
  const ligado = alternarRevista(alternarTema(BANCADA_PADRAO));
  assert.deepEqual(ligado, {
    tema: TEMA.ESCURO, painel: PAINEL.ABERTO, painelEsq: PAINEL.ABERTO,
    larguraEsq: LARGURA_ESQ_PADRAO, revista: REVISTA.SIM,
  });
  assert.equal(alternarRevista(ligado).revista, REVISTA.NAO, 'alternar duas vezes volta ao início');
  // Ligar a revista não pode mexer em tema nem painel.
  assert.equal(ligado.tema, TEMA.ESCURO);
  assert.equal(ligado.painel, PAINEL.ABERTO);
  assert.equal(alternarPainel(ligado).revista, REVISTA.SIM);
});

test('bancada salva por versão anterior ganha o modo revista desligado', () => {
  // A chave do localStorage é versionada, mas o campo novo tem de aparecer com
  // o padrão num estado antigo — senão `data-revista` sairia `undefined` e o
  // CSS do modo revista nunca casaria.
  const antigo = normalizarBancada(JSON.stringify({ tema: 'escuro', painel: 'recolhido' }));
  assert.equal(antigo.revista, REVISTA.NAO);
  assert.equal(antigo.tema, TEMA.ESCURO, 'e o resto do estado antigo é preservado');
});

test('o rótulo do botão diz para onde o clique leva', () => {
  assert.equal(rotuloDoTema(BANCADA_PADRAO), 'escuro');
  assert.equal(rotuloDoTema(alternarTema(BANCADA_PADRAO)), 'claro');
});

test('os atributos do <html> refletem os quatro estados da interface', () => {
  assert.deepEqual(atributosDaBancada(BANCADA_PADRAO), {
    'data-tema': 'claro',
    'data-painel': 'aberto',
    'data-painel-esq': 'aberto',
    'data-revista': 'nao',
  });
  assert.deepEqual(atributosDaBancada(alternarPainel(alternarTema(BANCADA_PADRAO))), {
    'data-tema': 'escuro',
    'data-painel': 'recolhido',
    'data-painel-esq': 'aberto',
    'data-revista': 'nao',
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

// --- largura do painel esquerdo (arrasto da borda) -------------------------

test('o teto do painel esquerdo é 25% do espaço horizontal', () => {
  assert.equal(limitesPainelEsq(1600).max, 400);
  assert.equal(LARGURA_ESQ_FRACAO_MAX, 0.25);
  assert.equal(limitesPainelEsq(1600).min, LARGURA_ESQ_MIN);
});

test('arrastar até o fim não passa de 25% da bancada', () => {
  const estado = redimensionarPainelEsq(BANCADA_PADRAO, 5000, 1600);
  assert.equal(estado.larguraEsq, 400);
  assert.equal(estado.larguraEsq, limitesPainelEsq(1600).max);
});

test('arrastar para trás não some com o painel', () => {
  assert.equal(redimensionarPainelEsq(BANCADA_PADRAO, 10, 1600).larguraEsq, LARGURA_ESQ_MIN);
  assert.equal(redimensionarPainelEsq(BANCADA_PADRAO, -800, 1600).larguraEsq, LARGURA_ESQ_MIN);
});

test('numa bancada estreita o mínimo cede ao teto de 25%', () => {
  // 800px de bancada: 25% = 200px, abaixo do mínimo de 232px. Sem esta regra o
  // painel (232) ficaria maior que o próprio limite (200).
  const { min, max } = limitesPainelEsq(800);
  assert.equal(max, 200);
  assert.equal(min, 200);
  assert.equal(redimensionarPainelEsq(BANCADA_PADRAO, 900, 800).larguraEsq, 200);
  assert.equal(redimensionarPainelEsq(BANCADA_PADRAO, 0, 800).larguraEsq, 200);
});

test('a largura pedida é preservada no meio da faixa, sem fração de pixel', () => {
  assert.equal(redimensionarPainelEsq(BANCADA_PADRAO, 333, 1600).larguraEsq, 333);
  assert.equal(redimensionarPainelEsq(BANCADA_PADRAO, 333.7, 1600).larguraEsq, 334);
});

test('largura inválida cai no padrão, e o arrasto não muta o estado', () => {
  const antes = { ...BANCADA_PADRAO };
  const copia = { ...antes };
  assert.equal(redimensionarPainelEsq(BANCADA_PADRAO, Number.NaN, 1600).larguraEsq, LARGURA_ESQ_PADRAO);
  assert.equal(redimensionarPainelEsq(BANCADA_PADRAO, 333, 1600).tema, TEMA.CLARO);
  redimensionarPainelEsq(BANCADA_PADRAO, 333, 1600);
  assert.deepEqual(antes, copia);
});

test('estado salvo por versão anterior ganha a largura padrão', () => {
  const antigo = normalizarBancada(JSON.stringify({ tema: 'escuro', painel: 'recolhido' }));
  assert.equal(antigo.larguraEsq, LARGURA_ESQ_PADRAO);
  assert.equal(antigo.tema, TEMA.ESCURO, 'e o resto do estado antigo é preservado');
});

test('largura salva como lixo volta ao padrão sem derrubar o resto', () => {
  for (const lixo of ['largo', {}, [], true, Number.NaN, Number.POSITIVE_INFINITY]) {
    const estado = normalizarBancada({ larguraEsq: lixo, tema: 'escuro' });
    assert.equal(estado.larguraEsq, LARGURA_ESQ_PADRAO, `largura: ${String(lixo)}`);
    assert.equal(estado.tema, TEMA.ESCURO);
  }
  // Número em JSON é o caso real: a chave guarda `larguraEsq: 400`.
  assert.equal(normalizarBancada({ larguraEsq: 400 }).larguraEsq, 400);
});
